-- ============================================================================
-- REVO Phase 1 - RLS, access helpers, grants, realtime, storage policies
-- (DRAFT FOR REVIEW)
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Access helper functions (SECURITY DEFINER; used inside RLS policies/RPCs)
-- ----------------------------------------------------------------------------
-- Semantic notes:
--   is_staff_of_restaurant : any active membership in the restaurant (any branch scope)
--   is_restaurant_wide_staff: active membership with branch_id IS NULL
--   is_staff_for_branch    : active membership covering that branch
--                            (restaurant-wide membership OR that exact branch)
create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select auth.uid() is not null
     and exists (
       select 1 from public.platform_admins pa
       where pa.user_id = auth.uid()
     );
$$;

create or replace function public.is_staff_of_restaurant(p_restaurant_id uuid, p_roles text[])
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select auth.uid() is not null
     and exists (
       select 1 from public.staff_memberships sm
       where sm.user_id = auth.uid()
         and sm.is_active
         and sm.restaurant_id = p_restaurant_id
         and sm.role = any(p_roles)
     );
$$;

create or replace function public.is_restaurant_wide_staff(p_restaurant_id uuid, p_roles text[])
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select auth.uid() is not null
     and exists (
       select 1 from public.staff_memberships sm
       where sm.user_id = auth.uid()
         and sm.is_active
         and sm.restaurant_id = p_restaurant_id
         and sm.branch_id is null
         and sm.role = any(p_roles)
     );
$$;

create or replace function public.is_staff_for_branch(p_restaurant_id uuid, p_branch_id uuid, p_roles text[])
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select auth.uid() is not null
     and exists (
       select 1 from public.staff_memberships sm
       where sm.user_id = auth.uid()
         and sm.is_active
         and sm.restaurant_id = p_restaurant_id
         and (sm.branch_id is null or sm.branch_id = p_branch_id)
         and sm.role = any(p_roles)
     );
$$;

-- Trigger/helper functions must not be callable as RPCs.
revoke execute on function public.set_updated_at() from public, anon, authenticated;
revoke execute on function public.handle_new_branch() from public, anon, authenticated;
revoke execute on function public.order_items_enforce_fulfillment() from public, anon, authenticated;

-- Access helpers are executable by authenticated staff (needed by RLS policies),
-- never by anon.
revoke execute on function public.is_platform_admin() from public, anon;
revoke execute on function public.is_staff_of_restaurant(uuid, text[]) from public, anon;
revoke execute on function public.is_restaurant_wide_staff(uuid, text[]) from public, anon;
revoke execute on function public.is_staff_for_branch(uuid, uuid, text[]) from public, anon;
grant execute on function public.is_platform_admin() to authenticated;
grant execute on function public.is_staff_of_restaurant(uuid, text[]) to authenticated;
grant execute on function public.is_restaurant_wide_staff(uuid, text[]) to authenticated;
grant execute on function public.is_staff_for_branch(uuid, uuid, text[]) to authenticated;


-- ----------------------------------------------------------------------------
-- 2. Enable RLS on every table (default deny)
-- ----------------------------------------------------------------------------
alter table public.restaurants enable row level security;
alter table public.branches enable row level security;
alter table public.branch_status enable row level security;
alter table public.branch_order_counters enable row level security;
alter table public.platform_admins enable row level security;
alter table public.staff_memberships enable row level security;
alter table public.menu_categories enable row level security;
alter table public.menu_items enable row level security;
alter table public.branch_menu_items enable row level security;
alter table public.menu_option_groups enable row level security;
alter table public.menu_options enable row level security;
alter table public.kds_stations enable row level security;
alter table public.station_categories enable row level security;
alter table public.station_items enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_cancellations enable row level security;
alter table public.payments enable row level security;


-- ----------------------------------------------------------------------------
-- 3. Table grants: authenticated staff may SELECT (RLS filters rows).
--    No INSERT/UPDATE/DELETE grants: all writes go through RPCs or RLS-scoped
--    config/menu CRUD policies below (still requires matching write policies).
--    anon gets NO table privileges at all; customer access is via SECURITY
--    DEFINER RPCs granted to anon/authenticated (decision #7), never through
--    direct table access and never by exposing the service-role key.
-- ----------------------------------------------------------------------------
revoke all on all tables in schema public from anon, authenticated;

grant select on table
  public.restaurants,
  public.branches,
  public.branch_status,
  public.staff_memberships,
  public.menu_categories,
  public.menu_items,
  public.branch_menu_items,
  public.menu_option_groups,
  public.menu_options,
  public.kds_stations,
  public.station_categories,
  public.station_items,
  public.orders,
  public.order_items,
  public.order_cancellations,
  public.payments
to authenticated;

-- Direct config/menu CRUD is allowed only on tables with explicit write policies.
grant insert, update, delete on table
  public.restaurants,
  public.branches,
  public.staff_memberships,
  public.menu_categories,
  public.menu_items,
  public.branch_menu_items,
  public.menu_option_groups,
  public.menu_options,
  public.kds_stations,
  public.station_categories,
  public.station_items
to authenticated;


-- ----------------------------------------------------------------------------
-- 4. RLS Policies
-- ----------------------------------------------------------------------------

-- restaurants (founder-only config; staff read own restaurant)
create policy restaurants_select_staff on public.restaurants
  for select to authenticated
  using (
    public.is_platform_admin()
    or public.is_staff_of_restaurant(id, array['owner', 'manager', 'kitchen', 'sales'])
  );
create policy restaurants_insert_founder on public.restaurants
  for insert to authenticated with check (public.is_platform_admin());
create policy restaurants_update_founder on public.restaurants
  for update to authenticated
  using (public.is_platform_admin()) with check (public.is_platform_admin());
create policy restaurants_delete_founder on public.restaurants
  for delete to authenticated using (public.is_platform_admin());

-- branches (founder-only config; staff read only branches they cover)
create policy branches_select_staff on public.branches
  for select to authenticated
  using (
    public.is_platform_admin()
    or public.is_staff_for_branch(restaurant_id, id, array['owner', 'manager', 'kitchen', 'sales'])
  );
create policy branches_insert_founder on public.branches
  for insert to authenticated with check (public.is_platform_admin());
create policy branches_update_founder on public.branches
  for update to authenticated
  using (public.is_platform_admin()) with check (public.is_platform_admin());
create policy branches_delete_founder on public.branches
  for delete to authenticated using (public.is_platform_admin());

-- branch_status (read staff; writes only through set_branch_status RPC)
create policy branch_status_select_staff on public.branch_status
  for select to authenticated
  using (
    public.is_platform_admin()
    or public.is_staff_for_branch(restaurant_id, branch_id, array['owner', 'manager', 'kitchen', 'sales'])
  );

-- staff_memberships (user sees own memberships; founder manages all)
create policy staff_memberships_select_self_or_founder on public.staff_memberships
  for select to authenticated
  using (public.is_platform_admin() or user_id = auth.uid());
create policy staff_memberships_insert_founder on public.staff_memberships
  for insert to authenticated with check (public.is_platform_admin());
create policy staff_memberships_update_founder on public.staff_memberships
  for update to authenticated
  using (public.is_platform_admin()) with check (public.is_platform_admin());
create policy staff_memberships_delete_founder on public.staff_memberships
  for delete to authenticated using (public.is_platform_admin());

-- menu_categories (staff read; founder or restaurant-wide owner writes)
create policy menu_categories_select_staff on public.menu_categories
  for select to authenticated
  using (
    public.is_platform_admin()
    or public.is_staff_of_restaurant(restaurant_id, array['owner', 'manager', 'kitchen', 'sales'])
  );
create policy menu_categories_insert_owner on public.menu_categories
  for insert to authenticated
  with check (
    public.is_platform_admin()
    or public.is_restaurant_wide_staff(restaurant_id, array['owner'])
  );
create policy menu_categories_update_owner on public.menu_categories
  for update to authenticated
  using (
    public.is_platform_admin()
    or public.is_restaurant_wide_staff(restaurant_id, array['owner'])
  )
  with check (
    public.is_platform_admin()
    or public.is_restaurant_wide_staff(restaurant_id, array['owner'])
  );
create policy menu_categories_delete_owner on public.menu_categories
  for delete to authenticated
  using (
    public.is_platform_admin()
    or public.is_restaurant_wide_staff(restaurant_id, array['owner'])
  );

-- menu_items
create policy menu_items_select_staff on public.menu_items
  for select to authenticated
  using (
    public.is_platform_admin()
    or public.is_staff_of_restaurant(restaurant_id, array['owner', 'manager', 'kitchen', 'sales'])
  );
create policy menu_items_insert_owner on public.menu_items
  for insert to authenticated
  with check (
    public.is_platform_admin()
    or public.is_restaurant_wide_staff(restaurant_id, array['owner'])
  );
create policy menu_items_update_owner on public.menu_items
  for update to authenticated
  using (
    public.is_platform_admin()
    or public.is_restaurant_wide_staff(restaurant_id, array['owner'])
  )
  with check (
    public.is_platform_admin()
    or public.is_restaurant_wide_staff(restaurant_id, array['owner'])
  );
create policy menu_items_delete_owner on public.menu_items
  for delete to authenticated
  using (
    public.is_platform_admin()
    or public.is_restaurant_wide_staff(restaurant_id, array['owner'])
  );

-- branch_menu_items (branch-level availability; owner/manager may toggle)
create policy branch_menu_items_select_staff on public.branch_menu_items
  for select to authenticated
  using (
    public.is_platform_admin()
    or public.is_staff_for_branch(restaurant_id, branch_id, array['owner', 'manager', 'kitchen', 'sales'])
  );
create policy branch_menu_items_insert_manager on public.branch_menu_items
  for insert to authenticated
  with check (
    public.is_platform_admin()
    or public.is_staff_for_branch(restaurant_id, branch_id, array['owner', 'manager'])
  );
create policy branch_menu_items_update_manager on public.branch_menu_items
  for update to authenticated
  using (
    public.is_platform_admin()
    or public.is_staff_for_branch(restaurant_id, branch_id, array['owner', 'manager'])
  )
  with check (
    public.is_platform_admin()
    or public.is_staff_for_branch(restaurant_id, branch_id, array['owner', 'manager'])
  );
create policy branch_menu_items_delete_manager on public.branch_menu_items
  for delete to authenticated
  using (
    public.is_platform_admin()
    or public.is_staff_for_branch(restaurant_id, branch_id, array['owner', 'manager'])
  );

-- menu_option_groups
create policy menu_option_groups_select_staff on public.menu_option_groups
  for select to authenticated
  using (
    public.is_platform_admin()
    or public.is_staff_of_restaurant(restaurant_id, array['owner', 'manager', 'kitchen', 'sales'])
  );
create policy menu_option_groups_insert_owner on public.menu_option_groups
  for insert to authenticated
  with check (
    public.is_platform_admin()
    or public.is_restaurant_wide_staff(restaurant_id, array['owner'])
  );
create policy menu_option_groups_update_owner on public.menu_option_groups
  for update to authenticated
  using (
    public.is_platform_admin()
    or public.is_restaurant_wide_staff(restaurant_id, array['owner'])
  )
  with check (
    public.is_platform_admin()
    or public.is_restaurant_wide_staff(restaurant_id, array['owner'])
  );
create policy menu_option_groups_delete_owner on public.menu_option_groups
  for delete to authenticated
  using (
    public.is_platform_admin()
    or public.is_restaurant_wide_staff(restaurant_id, array['owner'])
  );

-- menu_options
create policy menu_options_select_staff on public.menu_options
  for select to authenticated
  using (
    public.is_platform_admin()
    or public.is_staff_of_restaurant(restaurant_id, array['owner', 'manager', 'kitchen', 'sales'])
  );
create policy menu_options_insert_owner on public.menu_options
  for insert to authenticated
  with check (
    public.is_platform_admin()
    or public.is_restaurant_wide_staff(restaurant_id, array['owner'])
  );
create policy menu_options_update_owner on public.menu_options
  for update to authenticated
  using (
    public.is_platform_admin()
    or public.is_restaurant_wide_staff(restaurant_id, array['owner'])
  )
  with check (
    public.is_platform_admin()
    or public.is_restaurant_wide_staff(restaurant_id, array['owner'])
  );
create policy menu_options_delete_owner on public.menu_options
  for delete to authenticated
  using (
    public.is_platform_admin()
    or public.is_restaurant_wide_staff(restaurant_id, array['owner'])
  );

-- kds_stations (branch staff read; founder or branch-covering owner writes)
create policy kds_stations_select_staff on public.kds_stations
  for select to authenticated
  using (
    public.is_platform_admin()
    or public.is_staff_for_branch(restaurant_id, branch_id, array['owner', 'manager', 'kitchen', 'sales'])
  );
create policy kds_stations_insert_owner on public.kds_stations
  for insert to authenticated
  with check (
    public.is_platform_admin()
    or public.is_staff_for_branch(restaurant_id, branch_id, array['owner'])
  );
create policy kds_stations_update_owner on public.kds_stations
  for update to authenticated
  using (
    public.is_platform_admin()
    or public.is_staff_for_branch(restaurant_id, branch_id, array['owner'])
  )
  with check (
    public.is_platform_admin()
    or public.is_staff_for_branch(restaurant_id, branch_id, array['owner'])
  );
create policy kds_stations_delete_owner on public.kds_stations
  for delete to authenticated
  using (
    public.is_platform_admin()
    or public.is_staff_for_branch(restaurant_id, branch_id, array['owner'])
  );

-- station_categories
create policy station_categories_select_staff on public.station_categories
  for select to authenticated
  using (
    public.is_platform_admin()
    or public.is_staff_for_branch(restaurant_id, branch_id, array['owner', 'manager', 'kitchen', 'sales'])
  );
create policy station_categories_insert_owner on public.station_categories
  for insert to authenticated
  with check (
    public.is_platform_admin()
    or public.is_staff_for_branch(restaurant_id, branch_id, array['owner'])
  );
create policy station_categories_update_owner on public.station_categories
  for update to authenticated
  using (
    public.is_platform_admin()
    or public.is_staff_for_branch(restaurant_id, branch_id, array['owner'])
  )
  with check (
    public.is_platform_admin()
    or public.is_staff_for_branch(restaurant_id, branch_id, array['owner'])
  );
create policy station_categories_delete_owner on public.station_categories
  for delete to authenticated
  using (
    public.is_platform_admin()
    or public.is_staff_for_branch(restaurant_id, branch_id, array['owner'])
  );

-- station_items
create policy station_items_select_staff on public.station_items
  for select to authenticated
  using (
    public.is_platform_admin()
    or public.is_staff_for_branch(restaurant_id, branch_id, array['owner', 'manager', 'kitchen', 'sales'])
  );
create policy station_items_insert_owner on public.station_items
  for insert to authenticated
  with check (
    public.is_platform_admin()
    or public.is_staff_for_branch(restaurant_id, branch_id, array['owner'])
  );
create policy station_items_update_owner on public.station_items
  for update to authenticated
  using (
    public.is_platform_admin()
    or public.is_staff_for_branch(restaurant_id, branch_id, array['owner'])
  )
  with check (
    public.is_platform_admin()
    or public.is_staff_for_branch(restaurant_id, branch_id, array['owner'])
  );
create policy station_items_delete_owner on public.station_items
  for delete to authenticated
  using (
    public.is_platform_admin()
    or public.is_staff_for_branch(restaurant_id, branch_id, array['owner'])
  );

-- orders (read-only for staff; all writes through RPCs)
create policy orders_select_staff on public.orders
  for select to authenticated
  using (
    public.is_platform_admin()
    or public.is_staff_for_branch(restaurant_id, branch_id, array['owner', 'manager', 'kitchen', 'sales'])
  );

-- order_items (read-only for staff; all writes through RPCs)
create policy order_items_select_staff on public.order_items
  for select to authenticated
  using (
    public.is_platform_admin()
    or public.is_staff_for_branch(restaurant_id, branch_id, array['owner', 'manager', 'kitchen', 'sales'])
  );

-- order_cancellations (read-only for staff)
create policy order_cancellations_select_staff on public.order_cancellations
  for select to authenticated
  using (
    public.is_platform_admin()
    or public.is_staff_for_branch(restaurant_id, branch_id, array['owner', 'manager', 'sales'])
  );

-- payments (read-only for staff)
create policy payments_select_staff on public.payments
  for select to authenticated
  using (
    public.is_platform_admin()
    or public.is_staff_for_branch(restaurant_id, branch_id, array['owner', 'manager', 'sales'])
  );

-- No policies at all (deny-all, RPC/service-role only) on:
--   platform_admins, branch_order_counters


-- ----------------------------------------------------------------------------
-- 5. Realtime (staff screens subscribe with their Supabase Auth session; RLS applies)
-- ----------------------------------------------------------------------------
alter table public.orders replica identity full;
alter table public.order_items replica identity full;
alter table public.branch_status replica identity full;

alter publication supabase_realtime add table
  public.orders,
  public.order_items,
  public.branch_status;


-- ----------------------------------------------------------------------------
-- 6. Storage: public-read bucket for restaurant logos / menu images.
--    Only the founder (Config Panel) may upload/modify/delete.
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'restaurant-assets',
  'restaurant-assets',
  true,
  5242880,
  array['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']
)
on conflict (id) do nothing;

create policy restaurant_assets_founder_select on storage.objects
  for select to authenticated
  using (bucket_id = 'restaurant-assets' and public.is_platform_admin());

create policy restaurant_assets_founder_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'restaurant-assets' and public.is_platform_admin());

create policy restaurant_assets_founder_update on storage.objects
  for update to authenticated
  using (bucket_id = 'restaurant-assets' and public.is_platform_admin())
  with check (bucket_id = 'restaurant-assets' and public.is_platform_admin());

create policy restaurant_assets_founder_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'restaurant-assets' and public.is_platform_admin());
