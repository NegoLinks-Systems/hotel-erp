-- ============================================================================
-- 0003 — DEMO DATA MANAGEMENT  (NegoLinks Enterprise Standard §6)
--
-- Adds an `is_demo` tag to operational tables and three Super-Admin RPCs:
--   • load_demo_data(property_id, scenario)   — populate every module
--   • delete_demo_data(property_id)           — remove ONLY demo rows
--   • reload_demo_data(property_id, scenario) — fresh randomised set
--
-- Real business data (is_demo = false) is NEVER touched by delete/reload.
-- All three actions are guarded to Super Admins and written to audit_logs.
-- Safe to run once after 0001 + 0002.
-- ============================================================================

-- 1) Tag columns -------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array[
    'room_types','rooms','guests','reservations','reservation_rooms',
    'invoices','invoice_items','payments','employees','suppliers',
    'inventory_items','housekeeping_tasks','incidents','feedback'
  ] loop
    execute format('alter table public.%I add column if not exists is_demo boolean not null default false;', t);
    execute format('create index if not exists idx_%s_is_demo on public.%I(is_demo) where is_demo;', t, t);
  end loop;
end $$;

-- 2) DELETE demo data (FK-safe order) ---------------------------------------
create or replace function public.delete_demo_data(p_property_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare v_org uuid;
begin
  if not public.is_super_admin() then
    raise exception 'Only a super admin can manage demo data';
  end if;
  select organization_id into v_org from public.properties where id = p_property_id;

  delete from public.payments            where property_id = p_property_id and is_demo;
  delete from public.invoice_items       where is_demo and invoice_id in (select id from public.invoices where property_id = p_property_id);
  delete from public.invoices            where property_id = p_property_id and is_demo;
  delete from public.reservation_rooms   where is_demo and reservation_id in (select id from public.reservations where property_id = p_property_id);
  delete from public.reservations        where property_id = p_property_id and is_demo;
  delete from public.housekeeping_tasks  where property_id = p_property_id and is_demo;
  delete from public.feedback            where property_id = p_property_id and is_demo;
  delete from public.incidents           where property_id = p_property_id and is_demo;
  delete from public.rooms               where property_id = p_property_id and is_demo;
  delete from public.room_types          where property_id = p_property_id and is_demo;
  delete from public.inventory_items     where property_id = p_property_id and is_demo;
  delete from public.employees           where property_id = p_property_id and is_demo;
  delete from public.guests              where organization_id = v_org and is_demo;
  delete from public.suppliers           where organization_id = v_org and is_demo;

  insert into public.audit_logs (organization_id, actor_id, action, table_name, record_id)
  values (v_org, auth.uid(), 'demo.delete', 'property', p_property_id);
end $$;

-- 3) LOAD demo data ----------------------------------------------------------
create or replace function public.load_demo_data(p_property_id uuid, p_scenario text default 'medium')
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org uuid;
  v_n int;                       -- base volume
  v_rooms int; v_guests int; v_res int; v_staff int;
  first_names text[] := array['Adaeze','Chidi','Ngozi','Emeka','Fatima','Yusuf','Bola','Tunde','Amaka','Ifeanyi','Zainab','Musa','Grace','Peter','Blessing','Samuel','Aisha','David','Chioma','Kunle','Halima','John','Funke','Ibrahim','Esther','Uche','Maryam','Daniel','Nneka','Sadiq'];
  last_names  text[] := array['Okafor','Bello','Adeyemi','Okonkwo','Abubakar','Eze','Lawal','Nwosu','Mohammed','Obi','Danjuma','Balogun','Ugwu','Sani','Afolabi','Nwachukwu','Ibrahim','Adebayo','Chukwu','Aliyu','Onyeka','Yakubu','Okoro','Suleiman','Nnamdi'];
  rt_names   text[] := array['Standard Room','Deluxe Room','Twin Room','Executive Suite','Presidential Suite'];
  rt_rates   numeric[] := array[25000,45000,38000,85000,180000];
  rt_occ     int[] := array[2,2,2,3,4];
  rt_ids uuid[];
  room_ids uuid[];
  guest_ids uuid[];
  depts text[] := array['Front Office','Housekeeping','Food & Beverage','Maintenance','Security','Finance','Management'];
  titles text[] := array['Receptionist','Housekeeper','Chef','Waiter','Technician','Security Officer','Accountant','Manager','Supervisor','Concierge'];
  inv_cat text[] := array['food','beverage','linen','supplies','amenities'];
  inv_names text[] := array['Bottled Water','Bath Towels','Bed Sheets','Toilet Paper','Coffee Sachets','Wine Bottles','Cooking Oil','Rice (50kg)','Hand Soap','Shampoo Bottles','Toothpaste','Cleaning Detergent'];
  i int; j int; k int;
  v_rt_idx int; v_room uuid; v_guest uuid; v_type uuid;
  v_ci date; v_co date; v_nights int; v_rate numeric; v_total numeric; v_paid numeric;
  v_status reservation_status; v_res_id uuid; v_inv_id uuid; v_floor int;
  v_paidflag numeric;
begin
  if not public.is_super_admin() then
    raise exception 'Only a super admin can manage demo data';
  end if;
  select organization_id into v_org from public.properties where id = p_property_id;
  if v_org is null then raise exception 'Property not found'; end if;

  -- Clear any existing demo data first so counts stay sane
  perform public.delete_demo_data(p_property_id);

  v_n := case lower(p_scenario)
           when 'small' then 40 when 'large' then 300 else 120 end;
  v_rooms  := least(v_n, 220);
  v_guests := v_n;
  v_res    := (v_n * 1.3)::int;
  v_staff  := greatest(6, (v_n * 0.25)::int);

  -- 3a) Room types
  for i in 1..array_length(rt_names,1) loop
    insert into public.room_types(organization_id, property_id, name, base_rate, max_occupancy, bed_type, is_active, is_demo)
    values (v_org, p_property_id, rt_names[i], rt_rates[i], rt_occ[i],
            (array['King','Queen','Twin','King','King'])[i], true, true);
  end loop;
  select array_agg(id order by base_rate) into rt_ids from public.room_types where property_id = p_property_id and is_demo;

  -- 3b) Rooms
  for i in 1..v_rooms loop
    v_rt_idx := 1 + (i % array_length(rt_ids,1));
    v_floor := 1 + (i / 20);
    insert into public.rooms(organization_id, property_id, room_type_id, room_number, floor, status, is_active, is_demo)
    values (v_org, p_property_id, rt_ids[v_rt_idx],
            (v_floor*100 + (i % 20) + 1)::text, v_floor::text,
            (array['available','available','available','occupied','dirty','cleaning','maintenance']::room_status[])[1 + (i % 7)],
            true, true);
  end loop;
  select array_agg(id) into room_ids from public.rooms where property_id = p_property_id and is_demo;

  -- 3c) Guests
  for i in 1..v_guests loop
    insert into public.guests(organization_id, full_name, email, phone, nationality, is_vip, is_demo)
    values (v_org,
      first_names[1+(i % array_length(first_names,1))] || ' ' || last_names[1+((i*3) % array_length(last_names,1))],
      'guest' || i || '@demo-hotel.test',
      '+23480' || lpad((10000000 + (i*7919) % 89999999)::text, 8, '0'),
      'Nigeria', (i % 11 = 0), true);
  end loop;
  select array_agg(id) into guest_ids from public.guests where organization_id = v_org and is_demo;

  -- 3d) Reservations + rooms + invoices + payments
  for i in 1..v_res loop
    v_guest := guest_ids[1+(i % array_length(guest_ids,1))];
    v_room  := room_ids[1+((i*13) % array_length(room_ids,1))];
    select room_type_id, base_rate into v_type, v_rate
      from public.room_types rt join public.rooms r on r.room_type_id = rt.id
      where r.id = v_room;

    -- spread across past / present / future
    v_ci := current_date + ((i % 60) - 30);
    v_nights := 1 + (i % 5);
    v_co := v_ci + v_nights;
    v_total := v_rate * v_nights;

    v_status := case
      when v_co < current_date then 'checked_out'
      when v_ci <= current_date and v_co >= current_date then 'checked_in'
      when i % 9 = 0 then 'cancelled'
      else 'confirmed' end::reservation_status;

    -- payment realism: checked_out mostly paid, others mixed
    v_paidflag := case
      when v_status = 'checked_out' then (case when i % 8 = 0 then 0.5 else 1 end)
      when v_status = 'cancelled' then 0
      when v_status = 'checked_in' then (array[0,0.5,1])[1+(i%3)]
      else (array[0,0,0.5])[1+(i%3)] end;
    v_paid := round(v_total * v_paidflag);

    insert into public.reservations(organization_id, property_id, guest_id, reference, status, source,
      check_in_date, check_out_date, adults, children, total_amount, paid_amount, is_demo)
    values (v_org, p_property_id, v_guest, 'DEMO-' || upper(to_hex(i*104729)),
      v_status, (array['walk_in','online','phone','corporate','ota']::reservation_source[])[1+(i%5)],
      v_ci, v_co, 1+(i%3), (i%3), v_total, v_paid, true)
    returning id into v_res_id;

    insert into public.reservation_rooms(organization_id, reservation_id, room_id, room_type_id, rate,
      check_in_date, check_out_date, status, is_demo)
    values (v_org, v_res_id, v_room, v_type, v_rate, v_ci, v_co, v_status, true);

    -- invoice for non-cancelled
    if v_status <> 'cancelled' then
      insert into public.invoices(organization_id, property_id, guest_id, reservation_id, invoice_number,
        status, issue_date, subtotal, tax_amount, total, amount_paid, is_demo)
      values (v_org, p_property_id, v_guest, v_res_id, 'INV-D' || upper(to_hex(i*15485863)),
        (case when v_paid >= v_total then 'paid' when v_paid > 0 then 'partial' else 'issued' end)::invoice_status,
        v_ci, v_total, 0, v_total, v_paid, true)
      returning id into v_inv_id;

      insert into public.invoice_items(organization_id, invoice_id, description, quantity, unit_price, line_total, is_demo)
      values (v_org, v_inv_id, 'Room charge — ' || v_nights || ' night(s)', v_nights, v_rate, v_total, true);

      if v_paid > 0 then
        insert into public.payments(organization_id, property_id, invoice_id, reservation_id, guest_id,
          amount, method, status, gateway, paid_at, is_demo)
        values (v_org, p_property_id, v_inv_id, v_res_id, v_guest, v_paid,
          (array['cash','card','pos','online','bank_transfer']::payment_method[])[1+(i%5)],
          'paid', 'manual', (v_ci::timestamptz + interval '14 hours'), true);
      end if;
    end if;
  end loop;

  -- 3e) Housekeeping tasks (subset of rooms)
  for i in 1..least(v_rooms, 40) loop
    insert into public.housekeeping_tasks(organization_id, property_id, room_id, task_type, status, priority, is_demo)
    values (v_org, p_property_id, room_ids[1+((i*7) % array_length(room_ids,1))],
      (array['cleaning','inspection','turndown'])[1+(i%3)],
      (array['pending','in_progress','completed','inspected']::housekeeping_status[])[1+(i%4)],
      (array['low','medium','high','urgent']::task_priority[])[1+(i%4)], true);
  end loop;

  -- 3f) Employees
  for i in 1..v_staff loop
    insert into public.employees(organization_id, property_id, full_name, email, phone, job_title, department,
      employment_type, hire_date, salary, is_active, is_demo)
    values (v_org, p_property_id,
      first_names[1+((i*5) % array_length(first_names,1))] || ' ' || last_names[1+((i*2) % array_length(last_names,1))],
      'staff' || i || '@demo-hotel.test',
      '+23470' || lpad((20000000 + (i*6271) % 79999999)::text, 8, '0'),
      titles[1+(i % array_length(titles,1))], depts[1+(i % array_length(depts,1))],
      (array['full_time','part_time','contract'])[1+(i%3)],
      current_date - ((i*37) % 1500), 80000 + (i % 20)*15000, true, true);
  end loop;

  -- 3g) Suppliers + inventory
  for i in 1..8 loop
    insert into public.suppliers(organization_id, name, contact_person, email, phone, is_active, is_demo)
    values (v_org, (array['FreshMart Supplies','Linen World','AquaPure Ltd','Gourmet Foods','CleanCo','HotelPro Ltd','BevMax','Comfort Textiles'])[i],
      first_names[1+(i % array_length(first_names,1))] || ' ' || last_names[1+(i % array_length(last_names,1))],
      'vendor' || i || '@demo-hotel.test', '+23481' || lpad((30000000+i*104729)::text,8,'0'), true, true);
  end loop;

  for i in 1..array_length(inv_names,1) loop
    insert into public.inventory_items(organization_id, property_id, name, sku, category, unit, quantity, reorder_level, unit_cost, is_active, is_demo)
    values (v_org, p_property_id, inv_names[i], 'SKU-D' || lpad(i::text,4,'0'),
      inv_cat[1+(i % array_length(inv_cat,1))], (array['unit','pack','bottle','box','kg'])[1+(i%5)],
      50 + (i*17 % 200), 20, 500 + (i*250 % 5000), true, true);
  end loop;

  -- 3h) Incidents + feedback
  for i in 1..6 loop
    insert into public.incidents(organization_id, property_id, title, description, severity, status, occurred_at, is_demo)
    values (v_org, p_property_id,
      (array['Noise complaint','Lost key card','Minor water leak','Guest dispute','Power fluctuation','Slippery floor'])[i],
      'Demo incident record for demonstration purposes.',
      (array['low','medium','high','urgent']::task_priority[])[1+(i%4)],
      (array['open','investigating','resolved','closed'])[1+(i%4)],
      now() - (i || ' days')::interval, true);
  end loop;

  for i in 1..least(array_length(guest_ids,1), 25) loop
    insert into public.feedback(organization_id, property_id, guest_id, rating, comment, is_demo)
    values (v_org, p_property_id, guest_ids[i], 3 + (i % 3),
      (array['Lovely stay, will return!','Great service.','Room was clean and comfortable.','Staff were very helpful.','Good value for money.'])[1+(i%5)], true);
  end loop;

  insert into public.audit_logs (organization_id, actor_id, action, table_name, record_id)
  values (v_org, auth.uid(), 'demo.load', 'property', p_property_id);
end $$;

-- 4) RELOAD ------------------------------------------------------------------
create or replace function public.reload_demo_data(p_property_id uuid, p_scenario text default 'medium')
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_super_admin() then
    raise exception 'Only a super admin can manage demo data';
  end if;
  perform public.load_demo_data(p_property_id, p_scenario);  -- load clears first
end $$;

-- 5) STATUS ------------------------------------------------------------------
create or replace function public.demo_data_status(p_property_id uuid)
returns int language sql security definer set search_path = public as $$
  select count(*)::int from public.guests g
  where g.is_demo and g.organization_id = (select organization_id from public.properties where id = p_property_id);
$$;

grant execute on function public.load_demo_data(uuid, text)   to authenticated;
grant execute on function public.delete_demo_data(uuid)       to authenticated;
grant execute on function public.reload_demo_data(uuid, text) to authenticated;
grant execute on function public.demo_data_status(uuid)       to authenticated;
