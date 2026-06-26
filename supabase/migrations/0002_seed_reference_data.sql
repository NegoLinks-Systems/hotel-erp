-- ============================================================================
-- SEED — reference data only (NOT demo content).
-- Safe to run once after 0001_initial_schema.sql.
-- ============================================================================

-- Subscription tiers ---------------------------------------------------------
insert into public.subscription_plans
  (code, name, price_monthly, price_yearly, max_properties, max_rooms, max_users, ai_monthly_quota, features)
values
  ('starter',    'Starter',     25000,  270000,  1,    40,   10,   500,
     '{"reports":true,"online_booking":true,"ai_copilot":false}'::jsonb),
  ('growth',     'Growth',      65000,  702000,  3,    200,  50,   3000,
     '{"reports":true,"online_booking":true,"ai_copilot":true,"channel_manager":false}'::jsonb),
  ('enterprise', 'Enterprise',  180000, 1944000, null, null, null, 20000,
     '{"reports":true,"online_booking":true,"ai_copilot":true,"channel_manager":true,"api_access":true}'::jsonb)
on conflict (code) do nothing;

-- ============================================================================
-- BOOTSTRAP THE FIRST SUPER ADMIN
-- ----------------------------------------------------------------------------
-- 1. Create the user in the Supabase dashboard (Authentication → Users) or via
--    `supabase auth admin create-user`. Copy their UUID.
-- 2. Replace the placeholder below and run this block.
-- ----------------------------------------------------------------------------
-- insert into public.user_roles (user_id, role)
-- values ('00000000-0000-0000-0000-000000000000'::uuid, 'super_admin')
-- on conflict do nothing;
-- ============================================================================
