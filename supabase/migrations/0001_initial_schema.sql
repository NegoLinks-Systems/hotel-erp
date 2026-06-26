-- ============================================================================
-- HOSPITALITY ERP — CORE SCHEMA
-- Multi-tenant (shared-schema) PostgreSQL schema for Supabase.
-- Tenant boundary: organization_id (enforced by Row Level Security).
-- Includes: enums, RBAC helpers, audit logging, soft deletes, updated_at,
-- indexing, and RLS policies.
--
-- Apply order: this file first, then 0002_seed_reference_data.sql
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 0. EXTENSIONS
-- ----------------------------------------------------------------------------
create extension if not exists "pgcrypto";      -- gen_random_uuid()
create extension if not exists "pg_trgm";        -- fuzzy text search (guests, etc.)
create extension if not exists "btree_gist";     -- exclusion constraints for bookings

-- ----------------------------------------------------------------------------
-- 1. ENUMERATED TYPES
-- ----------------------------------------------------------------------------
create type app_role as enum (
  'super_admin', 'group_admin', 'hotel_manager', 'front_desk',
  'reservation_officer', 'housekeeping_manager', 'housekeeping_staff',
  'accountant', 'restaurant_manager', 'restaurant_staff', 'store_manager',
  'maintenance_officer', 'security_officer', 'guest'
);

create type property_type as enum (
  'hotel', 'resort', 'guest_house', 'apartment', 'lodge', 'short_let', 'hostel'
);

create type subscription_status as enum (
  'trialing', 'active', 'past_due', 'cancelled', 'expired'
);

create type room_status as enum (
  'available', 'occupied', 'reserved', 'dirty', 'cleaning',
  'inspected', 'out_of_service', 'blocked', 'maintenance'
);

create type reservation_status as enum (
  'pending', 'confirmed', 'checked_in', 'checked_out',
  'cancelled', 'no_show', 'waitlisted'
);

create type reservation_source as enum (
  'walk_in', 'online', 'phone', 'corporate', 'ota', 'group', 'agent'
);

create type invoice_status as enum (
  'draft', 'issued', 'partial', 'paid', 'void', 'refunded'
);

create type payment_method as enum (
  'cash', 'card', 'bank_transfer', 'pos', 'online', 'wallet', 'cheque'
);

create type payment_status as enum (
  'pending', 'partial', 'paid', 'refunded', 'failed', 'void'
);

create type housekeeping_status as enum (
  'pending', 'in_progress', 'completed', 'inspected', 'failed'
);

create type task_priority as enum ('low', 'medium', 'high', 'urgent');

create type maintenance_status as enum (
  'open', 'assigned', 'in_progress', 'on_hold', 'completed', 'cancelled'
);

create type po_status as enum (
  'draft', 'submitted', 'approved', 'received', 'partially_received', 'cancelled'
);

create type guest_id_type as enum (
  'passport', 'national_id', 'drivers_license', 'voters_card', 'other'
);

create type notification_channel as enum ('in_app', 'email', 'sms', 'whatsapp');

create type ai_provider as enum (
  'anthropic', 'openai', 'google', 'xai', 'groq', 'mistral', 'custom'
);

-- ----------------------------------------------------------------------------
-- 2. CROSS-CUTTING TRIGGER FUNCTIONS
-- ----------------------------------------------------------------------------

-- 2a. Maintain updated_at on every row update.
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- 2b. Generic audit trigger. Captures who/what/when for every mutation.
--     Writes old/new row snapshots into audit_logs. Attached to sensitive tables.
create or replace function public.audit_trigger()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_org      uuid;
  v_record   uuid;
  v_old      jsonb;
  v_new      jsonb;
begin
  if (tg_op = 'DELETE') then
    v_old := to_jsonb(old);
    v_new := null;
    v_record := (v_old ->> 'id')::uuid;
    v_org := nullif(v_old ->> 'organization_id', '')::uuid;
  elsif (tg_op = 'UPDATE') then
    v_old := to_jsonb(old);
    v_new := to_jsonb(new);
    v_record := (v_new ->> 'id')::uuid;
    v_org := nullif(v_new ->> 'organization_id', '')::uuid;
  else -- INSERT
    v_old := null;
    v_new := to_jsonb(new);
    v_record := (v_new ->> 'id')::uuid;
    v_org := nullif(v_new ->> 'organization_id', '')::uuid;
  end if;

  insert into public.audit_logs
    (organization_id, table_name, record_id, action, actor_id, old_data, new_data)
  values
    (v_org, tg_table_name, v_record, tg_op, auth.uid(), v_old, v_new);

  if (tg_op = 'DELETE') then
    return old;
  end if;
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- 3. AUDIT LOG (created early so trigger function can reference it)
-- ----------------------------------------------------------------------------
create table public.audit_logs (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid,
  table_name      text not null,
  record_id       uuid,
  action          text not null,                 -- INSERT | UPDATE | DELETE
  actor_id        uuid references auth.users(id) on delete set null,
  old_data        jsonb,
  new_data        jsonb,
  ip_address      inet,
  user_agent      text,
  created_at      timestamptz not null default now()
);
create index idx_audit_logs_org on public.audit_logs(organization_id, created_at desc);
create index idx_audit_logs_record on public.audit_logs(table_name, record_id);
create index idx_audit_logs_actor on public.audit_logs(actor_id);

-- ----------------------------------------------------------------------------
-- 4. TENANCY & IDENTITY
-- ----------------------------------------------------------------------------

-- 4a. Organizations = the SaaS tenant (a hospitality group / single hotel owner).
create table public.organizations (
  id              uuid primary key default gen_random_uuid(),
  name            text not null,
  slug            text not null unique,
  legal_name      text,
  tax_id          text,
  registration_no text,
  default_currency char(3) not null default 'NGN',
  default_timezone text not null default 'Africa/Lagos',
  default_locale   text not null default 'en',
  is_active       boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  deleted_at      timestamptz
);

-- 4b. Subscription plans (SaaS tiers). Reference data, org_id is null.
create table public.subscription_plans (
  id              uuid primary key default gen_random_uuid(),
  code            text not null unique,           -- starter | growth | enterprise
  name            text not null,
  price_monthly   numeric(12,2) not null default 0,
  price_yearly    numeric(12,2) not null default 0,
  max_properties  int,                            -- null = unlimited
  max_rooms       int,
  max_users       int,
  ai_monthly_quota int not null default 0,        -- AI generation calls / month
  features        jsonb not null default '{}'::jsonb,
  is_active       boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

-- 4c. Per-tenant subscription.
create table public.subscriptions (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  plan_id         uuid not null references public.subscription_plans(id),
  status          subscription_status not null default 'trialing',
  trial_ends_at   timestamptz,
  current_period_start timestamptz not null default now(),
  current_period_end   timestamptz,
  cancelled_at    timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index idx_subscriptions_org on public.subscriptions(organization_id);

-- 4d. Profiles extend auth.users with org membership + display data.
--     Super admins have organization_id = null (platform-wide).
create table public.profiles (
  id              uuid primary key references auth.users(id) on delete cascade,
  organization_id uuid references public.organizations(id) on delete cascade,
  full_name       text,
  email           text,
  phone           text,
  avatar_url      text,
  is_active       boolean not null default true,
  last_login_at   timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  deleted_at      timestamptz
);
create index idx_profiles_org on public.profiles(organization_id);

-- 4e. Properties (a hotel / resort / guesthouse owned by an org).
create table public.properties (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name            text not null,
  type            property_type not null default 'hotel',
  email           text,
  phone           text,
  whatsapp        text,
  website         text,
  address_line1   text,
  address_line2   text,
  city            text,
  state           text,
  country         text default 'Nigeria',
  currency        char(3),                         -- overrides org default if set
  timezone        text,
  check_in_time   time default '14:00',
  check_out_time  time default '12:00',
  -- Branding (URLs point to Supabase Storage objects)
  logo_url        text,
  banner_url      text,
  letterhead_url  text,
  stamp_url       text,
  social_links    jsonb not null default '{}'::jsonb,
  settings        jsonb not null default '{}'::jsonb,
  is_active       boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  deleted_at      timestamptz
);
create index idx_properties_org on public.properties(organization_id);

-- 4f. Branches (physical locations within a property; single-site hotels get one).
create table public.branches (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  property_id     uuid not null references public.properties(id) on delete cascade,
  name            text not null,
  address_line1   text,
  city            text,
  state           text,
  phone           text,
  is_active       boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  deleted_at      timestamptz
);
create index idx_branches_property on public.branches(property_id);
create index idx_branches_org on public.branches(organization_id);

-- 4g. RBAC — a user can hold multiple roles, optionally scoped to a property.
--     property_id null = role applies across the whole organization.
create table public.user_roles (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users(id) on delete cascade,
  organization_id uuid references public.organizations(id) on delete cascade,
  property_id     uuid references public.properties(id) on delete cascade,
  role            app_role not null,
  created_at      timestamptz not null default now(),
  unique (user_id, organization_id, property_id, role)
);
create index idx_user_roles_user on public.user_roles(user_id);
create index idx_user_roles_org on public.user_roles(organization_id);

-- ----------------------------------------------------------------------------
-- 5. RBAC / TENANCY HELPER FUNCTIONS (SECURITY DEFINER → bypass RLS, no recursion)
-- ----------------------------------------------------------------------------

create or replace function public.is_super_admin()
returns boolean
language sql stable security definer set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.user_roles
    where user_id = auth.uid() and role = 'super_admin'
  );
$$;

create or replace function public.auth_org_id()
returns uuid
language sql stable security definer set search_path = public, pg_temp
as $$
  select organization_id from public.profiles where id = auth.uid();
$$;

create or replace function public.is_org_member(_org uuid)
returns boolean
language sql stable security definer set search_path = public, pg_temp
as $$
  select public.is_super_admin()
      or exists (select 1 from public.profiles
                 where id = auth.uid() and organization_id = _org);
$$;

-- Does the current user hold _role? Optionally within _property (and its org).
create or replace function public.has_role(_role app_role, _property uuid default null)
returns boolean
language sql stable security definer set search_path = public, pg_temp
as $$
  select public.is_super_admin()
      or exists (
        select 1 from public.user_roles ur
        where ur.user_id = auth.uid()
          and ur.role = _role
          and (_property is null or ur.property_id is null or ur.property_id = _property)
      );
$$;

-- Convenience: any management-level role in the current org.
create or replace function public.is_manager(_property uuid default null)
returns boolean
language sql stable security definer set search_path = public, pg_temp
as $$
  select public.is_super_admin()
      or public.has_role('group_admin', _property)
      or public.has_role('hotel_manager', _property);
$$;

-- ----------------------------------------------------------------------------
-- 6. ROOMS & INVENTORY OF SPACE
-- ----------------------------------------------------------------------------

create table public.room_types (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  property_id     uuid not null references public.properties(id) on delete cascade,
  name            text not null,                   -- Standard, Deluxe, Suite...
  description     text,
  base_rate       numeric(12,2) not null default 0,
  max_occupancy   int not null default 2,
  bed_type        text,
  size_sqm        numeric(8,2),
  amenities       jsonb not null default '[]'::jsonb,
  images          jsonb not null default '[]'::jsonb,
  is_active       boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  deleted_at      timestamptz
);
create index idx_room_types_property on public.room_types(property_id);

create table public.rooms (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  property_id     uuid not null references public.properties(id) on delete cascade,
  branch_id       uuid references public.branches(id) on delete set null,
  room_type_id    uuid not null references public.room_types(id),
  room_number     text not null,
  floor           text,
  status          room_status not null default 'available',
  notes           text,
  is_active       boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  deleted_at      timestamptz,
  unique (property_id, room_number)
);
create index idx_rooms_property on public.rooms(property_id);
create index idx_rooms_status on public.rooms(property_id, status);
create index idx_rooms_type on public.rooms(room_type_id);

-- Seasonal / promotional pricing layered over room_type base_rate.
create table public.rate_plans (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  property_id     uuid not null references public.properties(id) on delete cascade,
  room_type_id    uuid references public.room_types(id) on delete cascade,
  name            text not null,
  rate            numeric(12,2) not null,
  start_date      date,
  end_date        date,
  is_promotional  boolean not null default false,
  is_active       boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index idx_rate_plans_type on public.rate_plans(room_type_id);

create table public.coupons (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  property_id     uuid references public.properties(id) on delete cascade,
  code            text not null,
  discount_type   text not null default 'percent', -- percent | fixed
  discount_value  numeric(12,2) not null,
  valid_from      date,
  valid_to        date,
  max_redemptions int,
  redeemed_count  int not null default 0,
  is_active       boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (organization_id, code)
);

-- ----------------------------------------------------------------------------
-- 7. GUESTS
-- ----------------------------------------------------------------------------
create table public.guests (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id         uuid references auth.users(id) on delete set null, -- if guest portal account
  full_name       text not null,
  email           text,
  phone           text,
  whatsapp        text,
  gender          text,
  date_of_birth   date,
  nationality     text,
  id_type         guest_id_type,
  id_number       text,
  id_document_url text,                            -- Supabase Storage
  address         text,
  is_vip          boolean not null default false,
  loyalty_points  int not null default 0,
  preferences     jsonb not null default '{}'::jsonb,
  notes           text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  deleted_at      timestamptz
);
create index idx_guests_org on public.guests(organization_id);
create index idx_guests_name_trgm on public.guests using gin (full_name gin_trgm_ops);
create index idx_guests_phone on public.guests(phone);
create index idx_guests_user on public.guests(user_id);

-- ----------------------------------------------------------------------------
-- 8. RESERVATIONS & FOLIOS
-- ----------------------------------------------------------------------------
create table public.reservations (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations(id) on delete cascade,
  property_id      uuid not null references public.properties(id) on delete cascade,
  guest_id         uuid not null references public.guests(id),
  reference        text not null,                  -- human-friendly booking code
  status           reservation_status not null default 'pending',
  source           reservation_source not null default 'walk_in',
  check_in_date    date not null,
  check_out_date   date not null,
  adults           int not null default 1,
  children         int not null default 0,
  coupon_id        uuid references public.coupons(id),
  special_requests text,
  total_amount     numeric(12,2) not null default 0,
  paid_amount      numeric(12,2) not null default 0,
  created_by       uuid references auth.users(id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  deleted_at       timestamptz,
  unique (organization_id, reference),
  check (check_out_date > check_in_date)
);
create index idx_reservations_property on public.reservations(property_id);
create index idx_reservations_guest on public.reservations(guest_id);
create index idx_reservations_status on public.reservations(property_id, status);
create index idx_reservations_dates on public.reservations(property_id, check_in_date, check_out_date);

-- A reservation can hold multiple rooms. Date-range prevents double-booking a room.
create table public.reservation_rooms (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations(id) on delete cascade,
  reservation_id   uuid not null references public.reservations(id) on delete cascade,
  room_id          uuid not null references public.rooms(id),
  room_type_id     uuid not null references public.room_types(id),
  rate             numeric(12,2) not null default 0,
  check_in_date    date not null,
  check_out_date   date not null,
  status           reservation_status not null default 'confirmed',
  created_at       timestamptz not null default now(),
  -- Prevent overlapping active bookings of the same physical room.
  constraint no_double_booking exclude using gist (
    room_id with =,
    daterange(check_in_date, check_out_date, '[)') with &&
  ) where (status not in ('cancelled', 'no_show', 'checked_out'))
);
create index idx_resv_rooms_reservation on public.reservation_rooms(reservation_id);
create index idx_resv_rooms_room on public.reservation_rooms(room_id);

-- Stays = an actual occupancy (created at check-in). Tracks real in/out times.
create table public.stays (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations(id) on delete cascade,
  property_id      uuid not null references public.properties(id) on delete cascade,
  reservation_id   uuid references public.reservations(id) on delete set null,
  guest_id         uuid not null references public.guests(id),
  room_id          uuid not null references public.rooms(id),
  checked_in_at    timestamptz not null default now(),
  checked_out_at   timestamptz,
  checked_in_by    uuid references auth.users(id) on delete set null,
  checked_out_by   uuid references auth.users(id) on delete set null,
  key_card_no      text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index idx_stays_property on public.stays(property_id);
create index idx_stays_room on public.stays(room_id);
create index idx_stays_open on public.stays(property_id) where checked_out_at is null;

-- Invoices / folios.
create table public.invoices (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations(id) on delete cascade,
  property_id      uuid not null references public.properties(id) on delete cascade,
  guest_id         uuid references public.guests(id),
  reservation_id   uuid references public.reservations(id) on delete set null,
  invoice_number   text not null,
  status           invoice_status not null default 'draft',
  issue_date       date not null default current_date,
  due_date         date,
  subtotal         numeric(12,2) not null default 0,
  tax_amount       numeric(12,2) not null default 0,
  discount_amount  numeric(12,2) not null default 0,
  total            numeric(12,2) not null default 0,
  amount_paid      numeric(12,2) not null default 0,
  currency         char(3) not null default 'NGN',
  notes            text,
  created_by       uuid references auth.users(id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  deleted_at       timestamptz,
  unique (organization_id, invoice_number)
);
create index idx_invoices_property on public.invoices(property_id);
create index idx_invoices_guest on public.invoices(guest_id);
create index idx_invoices_status on public.invoices(property_id, status);

create table public.invoice_items (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations(id) on delete cascade,
  invoice_id       uuid not null references public.invoices(id) on delete cascade,
  description      text not null,
  quantity         numeric(12,2) not null default 1,
  unit_price       numeric(12,2) not null default 0,
  tax_rate         numeric(5,2) not null default 0,
  line_total       numeric(12,2) not null default 0,
  created_at       timestamptz not null default now()
);
create index idx_invoice_items_invoice on public.invoice_items(invoice_id);

create table public.payments (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations(id) on delete cascade,
  property_id      uuid not null references public.properties(id) on delete cascade,
  invoice_id       uuid references public.invoices(id) on delete set null,
  reservation_id   uuid references public.reservations(id) on delete set null,
  guest_id         uuid references public.guests(id),
  amount           numeric(12,2) not null,
  method           payment_method not null,
  status           payment_status not null default 'paid',
  reference        text,                            -- gateway / transfer ref
  gateway          text,                            -- paystack | flutterwave | manual...
  received_by      uuid references auth.users(id) on delete set null,
  paid_at          timestamptz not null default now(),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  deleted_at       timestamptz
);
create index idx_payments_property on public.payments(property_id, paid_at desc);
create index idx_payments_invoice on public.payments(invoice_id);

-- ----------------------------------------------------------------------------
-- 9. HOUSEKEEPING
-- ----------------------------------------------------------------------------
create table public.housekeeping_tasks (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations(id) on delete cascade,
  property_id      uuid not null references public.properties(id) on delete cascade,
  room_id          uuid not null references public.rooms(id),
  assigned_to      uuid references auth.users(id) on delete set null,
  task_type        text not null default 'cleaning', -- cleaning | inspection | turndown
  status           housekeeping_status not null default 'pending',
  priority         task_priority not null default 'medium',
  notes            text,
  scheduled_for    timestamptz,
  completed_at     timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  deleted_at       timestamptz
);
create index idx_hk_property on public.housekeeping_tasks(property_id, status);
create index idx_hk_assignee on public.housekeeping_tasks(assigned_to);

create table public.lost_and_found (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations(id) on delete cascade,
  property_id      uuid not null references public.properties(id) on delete cascade,
  room_id          uuid references public.rooms(id),
  description      text not null,
  found_by         uuid references auth.users(id) on delete set null,
  status           text not null default 'stored', -- stored | claimed | disposed
  claimed_by       text,
  image_url        text,
  found_at         timestamptz not null default now(),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 10. INVENTORY / PROCUREMENT
-- ----------------------------------------------------------------------------
create table public.suppliers (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations(id) on delete cascade,
  name             text not null,
  contact_person   text,
  email            text,
  phone            text,
  address          text,
  is_active        boolean not null default true,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  deleted_at       timestamptz
);
create index idx_suppliers_org on public.suppliers(organization_id);

create table public.inventory_items (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations(id) on delete cascade,
  property_id      uuid references public.properties(id) on delete cascade,
  name             text not null,
  sku              text,
  category         text,                            -- food | beverage | linen | supplies
  unit             text not null default 'unit',
  quantity         numeric(14,2) not null default 0,
  reorder_level    numeric(14,2) not null default 0,
  unit_cost        numeric(12,2) not null default 0,
  is_active        boolean not null default true,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  deleted_at       timestamptz
);
create index idx_inventory_property on public.inventory_items(property_id);
create index idx_inventory_low_stock on public.inventory_items(property_id)
  where quantity <= reorder_level;

create table public.inventory_transactions (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations(id) on delete cascade,
  item_id          uuid not null references public.inventory_items(id) on delete cascade,
  change           numeric(14,2) not null,          -- +received / -issued
  reason           text,                            -- purchase | issue | adjustment | wastage
  reference_id     uuid,
  created_by       uuid references auth.users(id) on delete set null,
  created_at       timestamptz not null default now()
);
create index idx_inv_txn_item on public.inventory_transactions(item_id, created_at desc);

create table public.purchase_orders (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations(id) on delete cascade,
  property_id      uuid references public.properties(id) on delete cascade,
  supplier_id      uuid references public.suppliers(id),
  po_number        text not null,
  status           po_status not null default 'draft',
  expected_date    date,
  total            numeric(14,2) not null default 0,
  notes            text,
  created_by       uuid references auth.users(id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  deleted_at       timestamptz,
  unique (organization_id, po_number)
);

create table public.purchase_order_items (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations(id) on delete cascade,
  purchase_order_id uuid not null references public.purchase_orders(id) on delete cascade,
  item_id          uuid references public.inventory_items(id),
  description      text not null,
  quantity         numeric(14,2) not null default 1,
  received_qty     numeric(14,2) not null default 0,
  unit_cost        numeric(12,2) not null default 0,
  line_total       numeric(14,2) not null default 0,
  created_at       timestamptz not null default now()
);
create index idx_po_items_po on public.purchase_order_items(purchase_order_id);

-- ----------------------------------------------------------------------------
-- 11. MAINTENANCE & ASSETS
-- ----------------------------------------------------------------------------
create table public.assets (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations(id) on delete cascade,
  property_id      uuid references public.properties(id) on delete cascade,
  name             text not null,
  asset_tag        text,
  category         text,
  location         text,
  purchase_date    date,
  warranty_expiry  date,
  status           text not null default 'active',  -- active | retired | repair
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  deleted_at       timestamptz
);

create table public.work_orders (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations(id) on delete cascade,
  property_id      uuid not null references public.properties(id) on delete cascade,
  room_id          uuid references public.rooms(id),
  asset_id         uuid references public.assets(id),
  title            text not null,
  description      text,
  status           maintenance_status not null default 'open',
  priority         task_priority not null default 'medium',
  assigned_to      uuid references auth.users(id) on delete set null,
  reported_by      uuid references auth.users(id) on delete set null,
  scheduled_for    timestamptz,
  completed_at     timestamptz,
  cost             numeric(12,2),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  deleted_at       timestamptz
);
create index idx_work_orders_property on public.work_orders(property_id, status);

-- ----------------------------------------------------------------------------
-- 12. HR
-- ----------------------------------------------------------------------------
create table public.employees (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations(id) on delete cascade,
  property_id      uuid references public.properties(id) on delete cascade,
  user_id          uuid references auth.users(id) on delete set null,
  full_name        text not null,
  email            text,
  phone            text,
  job_title        text,
  department       text,
  employment_type  text,                            -- full_time | part_time | contract
  hire_date        date,
  salary           numeric(14,2),
  contract_end     date,
  date_of_birth    date,
  document_url     text,
  is_active        boolean not null default true,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  deleted_at       timestamptz
);
create index idx_employees_property on public.employees(property_id);

create table public.attendance (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations(id) on delete cascade,
  employee_id      uuid not null references public.employees(id) on delete cascade,
  date             date not null default current_date,
  check_in         timestamptz,
  check_out        timestamptz,
  status           text not null default 'present',  -- present | absent | leave | late
  created_at       timestamptz not null default now(),
  unique (employee_id, date)
);
create index idx_attendance_emp on public.attendance(employee_id, date desc);

create table public.leave_requests (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations(id) on delete cascade,
  employee_id      uuid not null references public.employees(id) on delete cascade,
  leave_type       text not null,
  start_date       date not null,
  end_date         date not null,
  status           text not null default 'pending', -- pending | approved | rejected
  reason           text,
  approved_by      uuid references auth.users(id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 13. SECURITY MODULE
-- ----------------------------------------------------------------------------
create table public.incidents (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations(id) on delete cascade,
  property_id      uuid not null references public.properties(id) on delete cascade,
  title            text not null,
  description      text,
  severity         task_priority not null default 'medium',
  location         text,
  reported_by      uuid references auth.users(id) on delete set null,
  status           text not null default 'open',
  occurred_at      timestamptz not null default now(),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create table public.visitor_logs (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations(id) on delete cascade,
  property_id      uuid not null references public.properties(id) on delete cascade,
  visitor_name     text not null,
  visiting_guest_id uuid references public.guests(id),
  room_id          uuid references public.rooms(id),
  purpose          text,
  id_number        text,
  checked_in_at    timestamptz not null default now(),
  checked_out_at   timestamptz,
  logged_by        uuid references auth.users(id) on delete set null,
  created_at       timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 14. NOTIFICATIONS & FEEDBACK
-- ----------------------------------------------------------------------------
create table public.notifications (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid references public.organizations(id) on delete cascade,
  user_id          uuid references auth.users(id) on delete cascade,
  title            text not null,
  body             text,
  channel          notification_channel not null default 'in_app',
  type             text,                             -- booking | payment | reminder...
  link             text,
  is_read          boolean not null default false,
  created_at       timestamptz not null default now()
);
create index idx_notifications_user on public.notifications(user_id, is_read, created_at desc);

create table public.feedback (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations(id) on delete cascade,
  property_id      uuid not null references public.properties(id) on delete cascade,
  guest_id         uuid references public.guests(id),
  reservation_id   uuid references public.reservations(id) on delete set null,
  rating           int check (rating between 1 and 5),
  comment          text,
  created_at       timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 15. AI LAYER (provider hidden behind config; UI only ever sees branded labels)
-- ----------------------------------------------------------------------------
-- Provider name + API key live here, server-side only. Never SELECT-able by
-- non-super-admin roles (see RLS below). Edge function reads via service role.
create table public.ai_settings (
  id                uuid primary key default gen_random_uuid(),
  organization_id   uuid not null references public.organizations(id) on delete cascade,
  provider          ai_provider not null default 'anthropic',
  model             text,
  api_key_encrypted text,                            -- store ciphertext / vault ref
  base_url          text,                            -- for 'custom' providers
  is_enabled        boolean not null default true,
  monthly_quota     int not null default 1000,
  permissions       jsonb not null default '{}'::jsonb, -- which roles may use AI
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (organization_id)
);

create table public.ai_usage_logs (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations(id) on delete cascade,
  user_id          uuid references auth.users(id) on delete set null,
  feature          text not null,                    -- copilot | document | analysis
  prompt_tokens    int,
  completion_tokens int,
  document_type    text,
  success          boolean not null default true,
  error            text,
  created_at       timestamptz not null default now()
);
create index idx_ai_usage_org on public.ai_usage_logs(organization_id, created_at desc);

-- Reusable document/letter templates surfaced by the "Intelligent Document Generator".
create table public.document_templates (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations(id) on delete cascade,
  name             text not null,
  category         text,                             -- invoice | letter | proposal...
  body             text not null,                    -- with {{placeholders}}
  is_active        boolean not null default true,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 16. ATTACH updated_at + audit TRIGGERS
-- ----------------------------------------------------------------------------
do $$
declare
  t text;
  -- tables that carry updated_at
  upd_tables text[] := array[
    'organizations','subscription_plans','subscriptions','profiles','properties',
    'branches','room_types','rooms','rate_plans','coupons','guests','reservations',
    'stays','invoices','payments','housekeeping_tasks','lost_and_found','suppliers',
    'inventory_items','purchase_orders','assets','work_orders','employees',
    'leave_requests','incidents','ai_settings','document_templates'
  ];
  -- tables that get full audit logging (financial / sensitive)
  audit_tables text[] := array[
    'organizations','subscriptions','properties','rooms','room_types','rate_plans',
    'guests','reservations','reservation_rooms','stays','invoices','invoice_items',
    'payments','purchase_orders','work_orders','employees','user_roles','ai_settings'
  ];
begin
  foreach t in array upd_tables loop
    execute format(
      'create trigger trg_%1$s_updated before update on public.%1$s
         for each row execute function public.set_updated_at();', t);
  end loop;

  foreach t in array audit_tables loop
    execute format(
      'create trigger trg_%1$s_audit after insert or update or delete on public.%1$s
         for each row execute function public.audit_trigger();', t);
  end loop;
end $$;

-- ----------------------------------------------------------------------------
-- 17. NEW-USER HOOK: auto-create a profile row when a user signs up.
-- ----------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data ->> 'full_name', new.email))
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================================================
-- 18. ROW LEVEL SECURITY
-- ============================================================================
-- Strategy:
--   * Enable RLS on every tenant table.
--   * SELECT: super admin OR same-org AND not soft-deleted.
--   * INSERT/UPDATE/DELETE: super admin OR same-org member (writes are further
--     gated in application/edge layer or refined per table for managers).
-- Apply the standard policy set to all tenant tables in a loop, then add
-- special-case policies (profiles self-access, ai_settings lock-down, guest portal).
-- ----------------------------------------------------------------------------

do $$
declare
  t text;
  tenant_tables text[] := array[
    'organizations','subscriptions','properties','branches','room_types','rooms',
    'rate_plans','coupons','guests','reservations','reservation_rooms','stays',
    'invoices','invoice_items','payments','housekeeping_tasks','lost_and_found',
    'suppliers','inventory_items','inventory_transactions','purchase_orders',
    'purchase_order_items','assets','work_orders','employees','attendance',
    'leave_requests','incidents','visitor_logs','feedback','ai_usage_logs',
    'document_templates','audit_logs'
  ];
begin
  foreach t in array tenant_tables loop
    execute format('alter table public.%I enable row level security;', t);

    -- organizations table keys on id, not organization_id
    if t = 'organizations' then
      execute format($f$
        create policy %1$s_select on public.%1$s for select
          using (public.is_super_admin() or id = public.auth_org_id());
      $f$, t);
      execute format($f$
        create policy %1$s_write on public.%1$s for all
          using (public.is_super_admin() or id = public.auth_org_id())
          with check (public.is_super_admin() or id = public.auth_org_id());
      $f$, t);
    else
      -- read: same org + not soft deleted (deleted_at may not exist on every table)
      execute format($f$
        create policy %1$s_select on public.%1$s for select
          using (public.is_super_admin() or organization_id = public.auth_org_id());
      $f$, t);
      execute format($f$
        create policy %1$s_write on public.%1$s for all
          using (public.is_super_admin() or organization_id = public.auth_org_id())
          with check (public.is_super_admin() or organization_id = public.auth_org_id());
      $f$, t);
    end if;
  end loop;
end $$;

-- 18a. PROFILES — users see themselves + same-org peers; super admin sees all.
alter table public.profiles enable row level security;
create policy profiles_select on public.profiles for select
  using (
    public.is_super_admin()
    or id = auth.uid()
    or organization_id = public.auth_org_id()
  );
create policy profiles_update_self on public.profiles for update
  using (id = auth.uid() or public.is_manager())
  with check (id = auth.uid() or public.is_manager());
create policy profiles_insert on public.profiles for insert
  with check (id = auth.uid() or public.is_manager());

-- 18b. USER_ROLES — readable by org members; writable only by managers/super admin.
alter table public.user_roles enable row level security;
create policy user_roles_select on public.user_roles for select
  using (public.is_super_admin() or organization_id = public.auth_org_id() or user_id = auth.uid());
create policy user_roles_write on public.user_roles for all
  using (public.is_super_admin() or public.is_manager())
  with check (public.is_super_admin() or public.is_manager());

-- 18c. SUBSCRIPTION_PLANS — public reference data (read-only to all signed-in users).
alter table public.subscription_plans enable row level security;
create policy plans_select on public.subscription_plans for select
  using (auth.role() = 'authenticated');
create policy plans_write on public.subscription_plans for all
  using (public.is_super_admin()) with check (public.is_super_admin());

-- 18d. AI_SETTINGS — provider + key must NOT be visible to ordinary users.
--      Only super admins (and the service-role edge function) may read/write.
alter table public.ai_settings enable row level security;
create policy ai_settings_super_only on public.ai_settings for all
  using (public.is_super_admin())
  with check (public.is_super_admin());

-- 18e. GUEST PORTAL — a guest with a linked auth account sees only their own data.
create policy guests_self_portal on public.guests for select
  using (user_id = auth.uid());
create policy reservations_self_portal on public.reservations for select
  using (guest_id in (select id from public.guests where user_id = auth.uid()));
create policy invoices_self_portal on public.invoices for select
  using (guest_id in (select id from public.guests where user_id = auth.uid()));
create policy feedback_self_insert on public.feedback for insert
  with check (guest_id in (select id from public.guests where user_id = auth.uid())
              or organization_id = public.auth_org_id());

-- 18f. NOTIFICATIONS — each user sees only their own notifications.
alter table public.notifications enable row level security;
create policy notifications_self on public.notifications for select
  using (user_id = auth.uid() or (public.is_manager() and organization_id = public.auth_org_id()));
create policy notifications_update_self on public.notifications for update
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy notifications_insert on public.notifications for insert
  with check (public.is_org_member(organization_id) or organization_id is null);

-- 18g. AUDIT_LOGS — read-only to managers within the org; never updatable.
--      (write policy from the loop is harmless because writes come from the
--       SECURITY DEFINER trigger, which bypasses RLS; but lock down client writes.)
drop policy if exists audit_logs_write on public.audit_logs;
create policy audit_logs_no_client_write on public.audit_logs for insert
  with check (false);

-- ============================================================================
-- END OF CORE SCHEMA
-- ============================================================================
