# NegoLinks Hotel Management ERP

A multi-tenant SaaS hotel & hospitality management platform.
**Stack:** React 19 · TypeScript · Vite · Tailwind · React Query · React Hook Form · Zod · Supabase (Postgres + Auth + Storage + Edge Functions + RLS) · PWA.

---

## ⚠️ Read this first — what this repository is

This is a **production-grade foundation**, not a finished commercial product. A complete hospitality ERP with every module in the brief fully built out is a multi-developer, multi-month effort. What is included here is the hard, architecture-defining core — done properly, not stubbed — plus every module wired end-to-end (Reservations, Rooms, Guests, Housekeeping, Front Desk, Finance, POS, Inventory/Procurement, Maintenance, HR, Security, the branding/settings center, the guest-facing Guest Portal, the public Online Booking Engine, plus the branded Executive Copilot and the super-admin AI Settings screen). The whole project type-checks and builds for production (`npm run build` passes).

### Built and working (real, not placeholders)
- **Complete database schema** — 40+ tables covering every module in the brief: tenancy, properties, branches, rooms, room types, rate plans, coupons, guests, reservations (with double-booking prevention), stays/check-ins, invoices, payments, housekeeping, inventory, procurement, maintenance, assets, HR, security, notifications, feedback, audit logs, and the AI layer. See `supabase/migrations/0001_initial_schema.sql`.
- **Multi-tenant isolation via Row Level Security** on every table, with `SECURITY DEFINER` helper functions (`auth_org_id`, `is_super_admin`, `has_role`, `is_manager`) that avoid the classic RLS recursion trap.
- **Audit logging** — a generic trigger captures who/what/when (old + new row snapshots) on all financial and sensitive tables. Immutable from the client.
- **Soft deletes** (`deleted_at`) and **`updated_at`** triggers wired across tables.
- **RBAC** — all 14 roles, a permission matrix (`src/lib/rbac.ts`) mirrored by the RLS policies, surfaced through a `can()` helper.
- **Auth** — Supabase email/password, profile auto-provisioning on signup, session handling (`src/contexts/AuthContext.tsx`).
- **White-labelled AI engine** — the provider name and API key live **only** server-side in an Edge Function (`supabase/functions/ai-generate`). The browser bundle contains no provider name; the UI imports branded labels from `src/lib/ai/branding.ts` ("Hospitality Intelligence", "Executive Copilot", etc.). Multi-provider, quota-enforced, usage-logged.
- **Executive Dashboard** with live KPIs (occupancy, available rooms, checked-in guests, arrivals, revenue today/month) computed from real queries.
- **Reservations module** end-to-end (list, filter, status transitions, check-in/out) — the template every other module follows.
- **Rooms module** — live status board (9 operational states), inline status changes that feed the dashboard, room creation, and room-type/rate management (`src/hooks/useRooms.ts`, `src/pages/rooms/`).
- **Guests module** — searchable registry (trigram-indexed name/phone/email search), VIP flagging, guest creation (`src/hooks/useGuests.ts`, `src/pages/guests/`).
- **Housekeeping module** — task board with priority, status workflow (pending → in progress → done → inspected), and task transitions that automatically move the linked room's status (e.g. passing inspection frees the room) (`src/hooks/useHousekeeping.ts`, `src/pages/housekeeping/`).
- **Front Desk module** — the operational hub: arrivals due, in-house guests, and departures-today. Check-in assigns a room, creates a real `stays` occupancy record, advances the reservation to `checked_in`, and flips the room to `occupied`. Check-out closes the stay, marks the room `dirty`, and auto-queues a housekeeping task so the room only re-enters the sellable pool once cleaned and inspected (`src/hooks/useFrontDesk.ts`, `src/pages/frontdesk/`).
- **Finance module** — invoices/folios with editable multi-line items, live subtotal/tax/discount/total math, and per-invoice payment recording across seven payment methods. Invoice status is derived from amounts paid (issued → partial → paid); summary cards show outstanding, collected, and overdue. Recorded payments land in the `payments` table that the Executive Dashboard reads, so collections update the dashboard's revenue live (`src/hooks/useFinance.ts`, `src/pages/finance/`).
- **POS module** — a charge terminal. Build a cart from a tap-to-add quick-items palette (persisted in the property's settings JSON, editable inline) or custom lines, then check out two ways: *charge to room* posts the cart to an in-house guest's folio as an issued invoice they settle at check-out, or *pay now* creates a paid invoice plus a payment in one step. Both run through the same invoices/payments tables as Finance, so POS sales appear in the dashboard revenue and on the guest's folio automatically (`src/hooks/usePos.ts`, `src/pages/pos/`).
- **Inventory & Procurement module** — three tabs. *Stock*: items with reorder levels, low-stock highlighting, and an append-only transaction ledger — every stock-in/out/wastage/adjustment writes a transaction and updates the running quantity together. *Suppliers*: directory with create. *Purchase Orders*: multi-line POs against a supplier (lines can link to stock items and auto-fill cost), with a "receive order" action that bumps on-hand stock for linked items, writes purchase transactions, and closes the PO — so procurement feeds straight back into stock (`src/hooks/useInventory.ts`, `src/pages/inventory/`).
- **Maintenance module** — two tabs. *Work Orders*: raise against a room or an asset, with priority and a status workflow (open → assigned → in progress → on hold → completed/cancelled); raising one against a room can take it out of service and completing it (with optional cost) can return it to the sellable pool — so maintenance and the room board stay in sync. *Assets*: register with categories, locations, and warranty-expiry flagging (`src/hooks/useMaintenance.ts`, `src/pages/maintenance/`).
- **HR module** — three tabs. *Staff*: employee register with role, department, employment type, and active state. *Attendance*: a per-day sheet for active staff with status (present/late/absent/leave) and clock in/out, stored one row per employee per day (upsert on the unique constraint). *Leave*: requests with a pending → approved/rejected lifecycle and inline approve/reject (`src/hooks/useHr.ts`, `src/pages/hr/`).
- **Executive Copilot + AI Settings** — the white-labelled AI engine, now usable from the UI. The Copilot is a chat surface branded purely as *Hospitality Intelligence*, grounded in the property's live snapshot (occupancy, arrivals, revenue, outstanding receivables) so answers are about *your* data; it fails gracefully with a branded message if no engine is configured. The super-admin-only AI Settings screen configures the real provider, model, API key (write-only), and monthly quota, with a live usage meter — and is the **only** place a provider name appears, gated to match the `ai_settings` RLS. No provider name is rendered to standard users anywhere (`src/hooks/useAi.ts`, `src/pages/copilot/`, `src/pages/settings/`).
- **Security module** — two tabs. *Incidents*: a log with severity and a status lifecycle (open → investigating → resolved → closed), changeable inline, filterable by status. *Visitors*: an on-site sign-in/out register — sign a visitor in (optionally linked to the guest they're visiting and a room), see who's currently on the property, and sign them out with a timestamp (`src/hooks/useSecurity.ts`, `src/pages/security/`).
- **Settings / branding center** — three tabs. *Property*: the hotel's profile (name, type, contact, address, currency, timezone, check-in/out times). *Branding*: logo, banner, letterhead, and stamp — each with file upload to the `hotel-media` Storage bucket *or* a pasted URL, plus social links; these brand the sidebar, login screen, and generated documents. *Templates*: reusable document templates with `{{placeholders}}` and active toggles (`src/hooks/useSettings.ts`, `src/pages/settings/SettingsPage.tsx`).
- **Guest Portal** — the guest-facing side, a separate experience from the staff console. A guest signs in with the same login and is routed (by absence of a staff role) into their own portal — *My stays* (their bookings with dates, status, and balance), *My folio* (their invoice summaries and total outstanding), and a star-rating *feedback* form tied to a specific stay. Every query is the guest's own data only, enforced by the self-access RLS policies (`guests.user_id = auth.uid()`); invoice line items are deliberately not exposed, and a friendly dead-end handles accounts not yet linked to a guest profile (`src/hooks/useGuestPortal.ts`, `src/pages/portal/`).
- **Online Booking Engine** — the public, unauthenticated booking flow for the hotel's website (`/book?p=<property-id>`). A visitor searches by dates and party size, sees available room types with live availability and rates, enters their details, and books — receiving a confirmation reference. Rather than open anonymous read/write RLS, the whole flow runs through a **public edge function** (`supabase/functions/book/`) that executes with the service role, validates every input server-side, computes real availability against overlapping bookings, and creates the guest + reservation + room assignment. It's the only path by which an anonymous visitor touches the database (`src/pages/booking/`).
- **Multi-property switching** — an organisation can own several properties; the header carries a switcher (persisted per user) and every module reads the active property from a shared context. Single-property orgs just see the property name (`src/contexts/PropertyContext.tsx`).
- **Notifications** — a header bell with an unread badge and dropdown, polling each user's own in-app notifications (self-access RLS) with mark-as-read (`src/hooks/useNotifications.ts`).
- **Reports** — a read-only analytics screen over any date range: reservations, room nights, revenue, ADR, and occupancy, with reservations-by-status and revenue-by-method breakdowns and one-click CSV export — all derived from existing tables (`src/hooks/useReports.ts`, `src/pages/reports/`).
- **Online payments** — guests settle folio balances from the portal via Paystack. A `pay` edge function (service-role) starts the transaction and, on return, idempotently records the payment and updates the folio; the secret key stays server-side and the button degrades gracefully if it isn't configured (`supabase/functions/pay/`).
- **PWA** config (offline shell + network-first API caching), dark/light mode.

### Scaffolded structure, not yet implemented (your build-out)
### Everything on the map is built

Every screen on the original module map is implemented end-to-end — staff console,
super-admin AI configuration, the guest self-service portal, and the public booking
engine — plus the operational layer on top of it: **multi-property switching**,
**notifications**, **reporting with CSV export**, and **online payment capture**
(Paystack). The map below is the index of where each piece lives. See
**GET_ONLINE.md** for the clean, step-by-step path to a live deployment on your
own domain.

This honesty is deliberate: the brief explicitly forbids placeholder/"coming soon" pages, so rather than ship 200 empty screens claiming completeness, this gives you a real spine to extend.

---

## Architecture decisions

**Tenancy model — shared schema + RLS.** Every tenant table carries `organization_id`; RLS enforces `organization_id = auth_org_id()` (or super-admin bypass). This scales to thousands of tenants on one database and migrates cleanly to dedicated infra later (the boundary column never changes). Hierarchy: `organizations → properties → branches → rooms`.

**Why the AI provider is hidden in an Edge Function.** If the key or provider name were in the frontend, anyone could read them in the browser. Instead the browser calls `ai-generate` with a *branded feature name + prompt*; the function reads the provider/key from the `ai_settings` table (which only super admins can SELECT) and calls the model server-side. Swap providers by changing one DB row — no redeploy, no frontend change. The response is labelled `Hospitality Intelligence`.

**Security is server-enforced.** The `can()` checks in React are for UX (hiding buttons). The real boundary is RLS + the Edge Function. A malicious client cannot read another tenant's data even with a forged UI.

---

## Local setup

```bash
# 1. Install deps
npm install

# 2. Create a Supabase project (supabase.com), then link the CLI
npm i -g supabase
supabase login
supabase link --project-ref YOUR_PROJECT_REF

# 3. Apply migrations
supabase db push          # runs files in supabase/migrations/

# 4. Generate exact DB types from your schema (overwrites the stub)
npm run types

# 5. Deploy the edge functions
supabase functions deploy ai-generate
supabase functions deploy book   # public booking engine (callable with the anon key)
supabase functions deploy pay    # online payments (set PAYSTACK_SECRET_KEY first)

# 6. Configure env
cp .env.example .env       # fill VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY

# 7. Run
npm run dev
```

### Create the first super admin
1. Authentication → Users → add a user; copy the UUID.
2. In the SQL editor:
   ```sql
   insert into public.user_roles (user_id, role)
   values ('PASTE-UUID', 'super_admin');
   ```
3. Sign in. Then create an organization + property, and assign org-scoped roles to other users.

---

## Module build-out map

Each screen follows the reservations reference exactly: a hook in `src/hooks/` (React Query over the existing tables) + a page in `src/pages/`. The schema and RLS are already in place for all of them.

| Module | Tables (ready) | Hook | Page | Status |
|---|---|---|---|---|
| Reservations | `reservations`, `reservation_rooms` | `useReservations.ts` | `pages/reservations/` | ✅ Built |
| Rooms / status board | `rooms`, `room_types` | `useRooms.ts` | `pages/rooms/` | ✅ Built |
| Housekeeping | `housekeeping_tasks`, `lost_and_found` | `useHousekeeping.ts` | `pages/housekeeping/` | ✅ Built |
| Guests / CRM | `guests`, `feedback` | `useGuests.ts` | `pages/guests/` | ✅ Built |
| Front desk / check-in | `stays`, `reservations` | `useFrontDesk.ts` | `pages/frontdesk/` | ✅ Built |
| Finance / invoicing | `invoices`, `invoice_items`, `payments` | `useFinance.ts` | `pages/finance/` | ✅ Built |
| POS | `invoices`, `invoice_items`, `payments` (+ `properties.settings` for the palette) | `usePos.ts` | `pages/pos/` | ✅ Built |
| Inventory / procurement | `inventory_items`, `inventory_transactions`, `suppliers`, `purchase_orders`, `purchase_order_items` | `useInventory.ts` | `pages/inventory/` | ✅ Built |
| Maintenance | `work_orders`, `assets` | `useMaintenance.ts` | `pages/maintenance/` | ✅ Built |
| HR | `employees`, `attendance`, `leave_requests` | `useHr.ts` | `pages/hr/` | ✅ Built |
| Security | `incidents`, `visitor_logs` | `useSecurity.ts` | `pages/security/` | ✅ Built |
| Settings / branding | `properties`, `document_templates` | `useSettings.ts` | `pages/settings/SettingsPage.tsx` | ✅ Built |
| Guest Portal | `guests`, `reservations`, `invoices`, `feedback` (self-access RLS) | `useGuestPortal.ts` | `pages/portal/` | ✅ Built |
| Online Booking Engine | `room_types`, `rate_plans`, `reservations`, `reservation_rooms`, `guests` (public edge fn) | `pages/booking/` + `functions/book/` | `pages/booking/` | ✅ Built |
| Multi-property switch | `properties` | `contexts/PropertyContext.tsx` | header `PropertySwitcher` | ✅ Built |
| Notifications | `notifications` (self-access RLS) | `useNotifications.ts` | header `NotificationBell` | ✅ Built |
| Reports | `reservations`, `payments`, `rooms` | `useReports.ts` | `pages/reports/` | ✅ Built |
| Online payments | `invoices`, `payments` (Paystack edge fn) | `functions/pay/` | Guest Portal folio | ✅ Built |
| Online booking engine | `rooms`, `room_types`, `rate_plans`, `coupons`, `reservations` | `useBooking.ts` | `pages/booking/` (public route) |
| Guest portal | self-RLS on `guests`/`reservations`/`invoices` | `usePortal.ts` | `pages/portal/` |
| Executive Copilot UI | `ai_usage_logs` + `ai-generate` fn | uses `src/lib/ai/client.ts` | `pages/copilot/` | ✅ Built |
| AI Settings (engine) | `ai_settings`, `ai_usage_logs` | `useAi.ts` | `pages/settings/` | ✅ Built |

See `DEPLOYMENT.md` for Vercel + Supabase + Cloudflare deployment, and the AI/branding notes.
