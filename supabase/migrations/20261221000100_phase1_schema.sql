-- ============================================================================
-- REVO Phase 1 - Core multi-tenant schema (DRAFT FOR REVIEW)
-- Target: clean-slate Supabase project (PostgreSQL 15+; verified PG 17.12)
-- Design source: E:\writing-block.md master product specification
--
-- Scope of this file: tables, relationships, constraints, indexes, triggers.
-- RLS/policies are in 20261221000200_phase1_rls.sql
-- Workflow RPCs are in 20261221000300_phase1_rpcs.sql
-- ============================================================================


-- ----------------------------------------------------------------------------
-- 0. Shared helpers
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;


-- ----------------------------------------------------------------------------
-- 1. Tenancy: restaurants / branches / runtime state
-- ----------------------------------------------------------------------------
create table public.restaurants (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 120),
  slug text not null unique check (slug ~ '^[a-z0-9]([a-z0-9-]{0,48}[a-z0-9])?$'),
  description text check (description is null or char_length(description) <= 2000),
  logo_url text check (logo_url is null or char_length(logo_url) <= 1000),
  phone text check (phone is null or char_length(phone) <= 30),
  address text check (address is null or char_length(address) <= 500),
  timezone text not null default 'Asia/Kolkata' check (char_length(timezone) between 1 and 64),
  currency text not null default 'INR' check (currency ~ '^[A-Z]{3}$'),
  -- Part 2: restaurant-level fulfilment mode. Existing orders snapshot this value.
  fulfillment_mode text not null default 'single_kitchen'
    check (fulfillment_mode in ('single_kitchen', 'multi_station')),
  -- Part 2: self-service or waiter service. Waiter app itself is excluded (Part 13).
  service_mode text not null default 'self_service'
    check (service_mode in ('self_service', 'waiter_service')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.branches (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 120),
  slug text not null check (slug ~ '^[a-z0-9]([a-z0-9-]{0,48}[a-z0-9])?$'),
  address text check (address is null or char_length(address) <= 500),
  phone text check (phone is null or char_length(phone) <= 30),
  opening_time time,
  closing_time time,
  operating_days smallint[] not null default '{0,1,2,3,4,5,6}'::smallint[]
    check (cardinality(operating_days) > 0
           and operating_days <@ array[0,1,2,3,4,5,6]::smallint[]),
  -- Part 8: configured, safe condition for customer self-cancellation.
  allow_customer_cancel boolean not null default true,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint branches_restaurant_slug_key unique (restaurant_id, slug),
  constraint branches_id_restaurant_key unique (id, restaurant_id)
);

-- Live open/closed state per branch (Part 1: each branch has own operating status).
-- session is the active order session: 0 until first open, +1 on every reopen.
-- Public customer screens read this through API RPC only (no anon table access).
create table public.branch_status (
  branch_id uuid primary key,
  restaurant_id uuid not null,
  status text not null default 'closed' check (status in ('open', 'closed')),
  is_open boolean generated always as (status = 'open') stored,
  session integer not null default 0 check (session >= 0),
  status_changed_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  constraint branch_status_branch_fk
    foreign key (branch_id, restaurant_id)
    references public.branches(id, restaurant_id) on delete cascade
);

-- Per-branch, per-session order numbering state. A new row is created each
-- time a branch opens (order_session = branch_status.session). Existing rows
-- are never reset or reused; they preserve each session's numbering history.
create table public.branch_order_counters (
  branch_id uuid not null,
  restaurant_id uuid not null,
  order_session integer not null check (order_session >= 1),
  next_number integer not null default 1 check (next_number >= 1),
  updated_at timestamptz not null default now(),
  primary key (branch_id, order_session),
  constraint branch_order_counters_branch_fk
    foreign key (branch_id, restaurant_id)
    references public.branches(id, restaurant_id) on delete cascade
);


-- ----------------------------------------------------------------------------
-- 2. Platform admins (private founder Config Panel access) + staff memberships
-- ----------------------------------------------------------------------------
create table public.platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- Replaces legacy user_roles. A row grants `role` for:
--   branch_id IS NULL -> all branches of the restaurant (restaurant-wide)
--   branch_id NOT NULL -> that single branch only
-- Roles:
--   owner   : full operations + restaurant-wide menu structure + sales
--   manager : orders, quick orders, cancellation, payments, menu availability,
--             branch open/closed, KDS, sales
--   kitchen : KDS only (view + status updates)
--   sales   : sales dashboard + CSV export (read-only)
create table public.staff_memberships (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  branch_id uuid,
  role text not null check (role in ('owner', 'manager', 'kitchen', 'sales')),
  display_name text check (display_name is null or char_length(display_name) <= 120),
  is_active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint staff_memberships_scope_key
    unique nulls not distinct (user_id, restaurant_id, branch_id),
  constraint staff_memberships_branch_fk
    foreign key (branch_id, restaurant_id)
    references public.branches(id, restaurant_id) on delete cascade
);

create index staff_memberships_restaurant_idx on public.staff_memberships (restaurant_id, branch_id);
create index staff_memberships_user_idx on public.staff_memberships (user_id) where is_active;


-- ----------------------------------------------------------------------------
-- 3. Menu (restaurant-level structure, branch-level availability)
-- ----------------------------------------------------------------------------
create table public.menu_categories (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 80),
  description text check (description is null or char_length(description) <= 1000),
  display_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint menu_categories_id_restaurant_key unique (id, restaurant_id)
);

create unique index menu_categories_restaurant_name_key
  on public.menu_categories (restaurant_id, lower(name));

create table public.menu_items (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  category_id uuid not null,
  name text not null check (char_length(trim(name)) between 1 and 120),
  description text check (description is null or char_length(description) <= 2000),
  price numeric(10, 2) not null check (price >= 0),
  image_url text check (image_url is null or char_length(image_url) <= 1000),
  is_active boolean not null default true,
  display_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint menu_items_id_restaurant_key unique (id, restaurant_id),
  constraint menu_items_category_fk
    foreign key (category_id, restaurant_id)
    references public.menu_categories(id, restaurant_id) on delete restrict
);

create index menu_items_restaurant_category_idx
  on public.menu_items (restaurant_id, category_id, display_order);

-- Branch-level availability. Absence of a row = available (default true).
create table public.branch_menu_items (
  branch_id uuid not null,
  restaurant_id uuid not null,
  menu_item_id uuid not null,
  is_available boolean not null default true,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (branch_id, menu_item_id),
  constraint branch_menu_items_branch_fk
    foreign key (branch_id, restaurant_id)
    references public.branches(id, restaurant_id) on delete cascade,
  constraint branch_menu_items_item_fk
    foreign key (menu_item_id, restaurant_id)
    references public.menu_items(id, restaurant_id) on delete cascade
);

-- Customization groups/options (Part 3 "available customizations", Part 6 "required customizations")
create table public.menu_option_groups (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  menu_item_id uuid not null,
  name text not null check (char_length(trim(name)) between 1 and 80),
  is_required boolean not null default false,
  min_select integer not null default 0 check (min_select >= 0),
  max_select integer not null default 1 check (max_select >= 1),
  display_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint menu_option_groups_id_restaurant_key unique (id, restaurant_id),
  constraint menu_option_groups_item_fk
    foreign key (menu_item_id, restaurant_id)
    references public.menu_items(id, restaurant_id) on delete cascade,
  constraint menu_option_groups_select_bounds check (min_select <= max_select),
  constraint menu_option_groups_required_min check (not is_required or min_select >= 1)
);

create index menu_option_groups_item_idx
  on public.menu_option_groups (menu_item_id, display_order);

create table public.menu_options (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  group_id uuid not null,
  name text not null check (char_length(trim(name)) between 1 and 80),
  price_delta numeric(10, 2) not null default 0 check (price_delta >= 0),
  is_available boolean not null default true,
  is_active boolean not null default true,
  display_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint menu_options_group_fk
    foreign key (group_id, restaurant_id)
    references public.menu_option_groups(id, restaurant_id) on delete cascade
);

create index menu_options_group_idx
  on public.menu_options (group_id, display_order);


-- ----------------------------------------------------------------------------
-- 4. Kitchen stations (per branch) + deterministic routing maps
-- ----------------------------------------------------------------------------
create table public.kds_stations (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  branch_id uuid not null,
  name text not null check (char_length(trim(name)) between 1 and 80),
  slug text not null check (slug ~ '^[a-z0-9]([a-z0-9-]{0,48}[a-z0-9])?$'),
  display_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint kds_stations_branch_slug_key unique (branch_id, slug),
  constraint kds_stations_id_branch_restaurant_key unique (id, branch_id, restaurant_id),
  constraint kds_stations_branch_fk
    foreign key (branch_id, restaurant_id)
    references public.branches(id, restaurant_id) on delete cascade
);

-- A category can route to at most ONE station per branch (unambiguous routing).
create table public.station_categories (
  branch_id uuid not null,
  restaurant_id uuid not null,
  station_id uuid not null,
  category_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (station_id, category_id),
  constraint station_categories_branch_category_key unique (branch_id, category_id),
  constraint station_categories_station_fk
    foreign key (station_id, branch_id, restaurant_id)
    references public.kds_stations(id, branch_id, restaurant_id) on delete cascade,
  constraint station_categories_category_fk
    foreign key (category_id, restaurant_id)
    references public.menu_categories(id, restaurant_id) on delete cascade,
  constraint station_categories_branch_fk
    foreign key (branch_id, restaurant_id)
    references public.branches(id, restaurant_id) on delete cascade
);

-- Explicit per-item station override; takes precedence over category routing.
-- An item can route to at most ONE station per branch.
create table public.station_items (
  branch_id uuid not null,
  restaurant_id uuid not null,
  station_id uuid not null,
  menu_item_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (station_id, menu_item_id),
  constraint station_items_branch_item_key unique (branch_id, menu_item_id),
  constraint station_items_station_fk
    foreign key (station_id, branch_id, restaurant_id)
    references public.kds_stations(id, branch_id, restaurant_id) on delete cascade,
  constraint station_items_item_fk
    foreign key (menu_item_id, restaurant_id)
    references public.menu_items(id, restaurant_id) on delete cascade,
  constraint station_items_branch_fk
    foreign key (branch_id, restaurant_id)
    references public.branches(id, restaurant_id) on delete cascade
);


-- ----------------------------------------------------------------------------
-- 5. Orders (idempotent, atomic, snapshotted, branch-scoped)
-- ----------------------------------------------------------------------------
-- Status model (decision #1):
--   single_kitchen: pending -> preparing -> ready -> collected (adjacent undo
--     allowed; DB-enforced in update_order_status).
--   multi_station : orders.status is lifecycle-only ('pending' until
--     'cancelled'). Item statuses are the ONLY progress signal; no unified
--     order status is derived from items.
--   pending/preparing/ready -> cancelled (via cancellation RPC only)
-- verification_code is a staff pickup-confirmation code; it does NOT
-- authenticate public tracking (tracking_token_hash does, decision #6).
-- Cancelled orders are excluded from KDS and from completed paid sales; a
-- multi-station order cancelled after partial collection still qualifies as
-- operationally completed through its item statuses (never a paid sale).
-- Orders are NEVER deleted.
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null,
  branch_id uuid not null,
  order_session integer not null check (order_session >= 1),
  order_number integer not null check (order_number >= 1),
  verification_code text not null check (verification_code ~ '^[0-9]{4,6}$'),
  idempotency_key text not null check (char_length(idempotency_key) between 8 and 128),
  -- SHA-256 of the normalized checkout (order_type + lines): same key + same
  -- session + different cart is rejected, not answered with an unrelated order.
  checkout_hash text not null check (checkout_hash ~ '^[0-9a-f]{64}$'),
  -- Public tracking auth (decision #6): only the hash of the client-generated
  -- 256-bit token is stored; the raw token never touches the database.
  tracking_token_hash text not null check (tracking_token_hash ~ '^[0-9a-f]{64}$'),
  tracking_token_expires_at timestamptz not null,
  order_type text not null check (order_type in ('dine_in', 'take_away')),
  -- Snapshot of restaurant.fulfillment_mode at order time so in-flight orders
  -- are not broken if the restaurant switches kitchen mode later.
  fulfillment_mode text not null
    check (fulfillment_mode in ('single_kitchen', 'multi_station')),
  status text not null default 'pending'
    check (status in ('pending', 'preparing', 'ready', 'collected', 'cancelled')),
  payment_status text not null default 'unpaid'
    check (payment_status in ('unpaid', 'paid')),
  payment_method text check (payment_method in ('cash', 'card', 'upi')),
  paid_at timestamptz,
  total_amount numeric(12, 2) not null default 0 check (total_amount >= 0),
  customer_name text check (customer_name is null or char_length(customer_name) <= 120),
  customer_phone text check (customer_phone is null or char_length(customer_phone) <= 20),
  customer_session_id text check (customer_session_id is null or char_length(customer_session_id) <= 128),
  source text not null default 'customer' check (source in ('customer', 'quick_order')),
  created_by_user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  status_updated_at timestamptz not null default now(),
  constraint orders_tenant_key unique (id, restaurant_id, branch_id),
  constraint orders_branch_session_idempotency_key unique (branch_id, order_session, idempotency_key),
  constraint orders_branch_session_number_key unique (branch_id, order_session, order_number),
  constraint orders_branch_number_code_key unique (branch_id, order_number, verification_code),
  constraint orders_branch_fk
    foreign key (branch_id, restaurant_id)
    references public.branches(id, restaurant_id) on delete restrict,
  constraint orders_payment_fields_consistent check (
    (payment_status = 'unpaid' and payment_method is null and paid_at is null)
    or
    (payment_status = 'paid' and payment_method is not null and paid_at is not null)
  )
);

create index orders_branch_status_created_idx
  on public.orders (branch_id, status, created_at);
create index orders_branch_created_idx
  on public.orders (branch_id, created_at desc);
create index orders_restaurant_branch_created_idx
  on public.orders (restaurant_id, branch_id, created_at desc);
create index orders_branch_payment_status_idx
  on public.orders (branch_id, payment_status, status, created_at desc);
create index orders_customer_session_idx
  on public.orders (customer_session_id) where customer_session_id is not null;
create unique index orders_tracking_token_hash_key
  on public.orders (tracking_token_hash);


-- Order items hold immutable snapshots of name, price and customizations.
-- menu_item_id/category_id are RESTRICT: rows referenced by order history
-- cannot be physically deleted (soft-delete via is_active instead, decision
-- #8A). station_id is snapshotted at placement and also RESTRICT.
create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null,
  restaurant_id uuid not null,
  branch_id uuid not null,
  line_no integer not null check (line_no >= 1),
  menu_item_id uuid references public.menu_items(id) on delete restrict,
  category_id uuid references public.menu_categories(id) on delete restrict,
  station_id uuid,
  menu_item_name text not null check (char_length(trim(menu_item_name)) between 1 and 120),
  category_name text check (category_name is null or char_length(category_name) <= 80),
  base_price numeric(10, 2) not null check (base_price >= 0),
  unit_price numeric(10, 2) not null check (unit_price >= 0),
  quantity integer not null check (quantity between 1 and 100),
  line_total numeric(12, 2) generated always as (unit_price * quantity) stored,
  notes text check (notes is null or char_length(notes) <= 500),
  customizations jsonb not null default '[]'::jsonb
    check (jsonb_typeof(customizations) = 'array'),
  status text not null default 'pending'
    check (status in ('pending', 'preparing', 'ready', 'collected', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  status_updated_at timestamptz not null default now(),
  constraint order_items_order_line_key unique (order_id, line_no),
  constraint order_items_order_fk
    foreign key (order_id, restaurant_id, branch_id)
    references public.orders(id, restaurant_id, branch_id) on delete restrict,
  constraint order_items_branch_fk
    foreign key (branch_id, restaurant_id)
    references public.branches(id, restaurant_id) on delete restrict,
  constraint order_items_station_fk
    foreign key (station_id, branch_id, restaurant_id)
    references public.kds_stations(id, branch_id, restaurant_id) on delete restrict
);

create index order_items_order_idx
  on public.order_items (order_id);
create index order_items_active_queue_idx
  on public.order_items (branch_id, station_id, status, created_at)
  where status in ('pending', 'preparing', 'ready');
create index order_items_branch_status_idx
  on public.order_items (branch_id, status);
create index order_items_menu_item_idx
  on public.order_items (menu_item_id);


-- ----------------------------------------------------------------------------
-- 6. Cancellation audit (one cancellation per order, never deleted)
-- ----------------------------------------------------------------------------
create table public.order_cancellations (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique,
  restaurant_id uuid not null,
  branch_id uuid not null,
  previous_status text not null check (previous_status in ('pending', 'preparing', 'ready')),
  reason text not null check (char_length(trim(reason)) between 1 and 500),
  actor_type text not null check (actor_type in ('customer', 'staff')),
  actor_user_id uuid references auth.users(id) on delete set null,
  cancelled_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint order_cancellations_order_fk
    foreign key (order_id, restaurant_id, branch_id)
    references public.orders(id, restaurant_id, branch_id) on delete restrict,
  constraint order_cancellations_actor_check check (
    (actor_type = 'staff' and actor_user_id is not null)
    or
    (actor_type = 'customer' and actor_user_id is null)
  )
);

create index order_cancellations_branch_cancelled_idx
  on public.order_cancellations (branch_id, cancelled_at desc);


-- ----------------------------------------------------------------------------
-- 7. Payments (manual confirmation now; additive UPI later without redesign)
-- ----------------------------------------------------------------------------
-- Multiple pending/failed attempts are allowed for future gateways, but at
-- most ONE paid record per order (partial unique index below).
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null,
  restaurant_id uuid not null,
  branch_id uuid not null,
  amount numeric(12, 2) not null check (amount >= 0),
  method text not null check (method in ('cash', 'card', 'upi')),
  status text not null default 'paid' check (status in ('pending', 'paid', 'failed')),
  provider text not null default 'manual' check (provider in ('manual', 'upi_gateway')),
  recorded_by uuid references auth.users(id) on delete set null,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  constraint payments_order_fk
    foreign key (order_id, restaurant_id, branch_id)
    references public.orders(id, restaurant_id, branch_id) on delete restrict,
  constraint payments_paid_requires_timestamp check (status <> 'paid' or paid_at is not null)
);

create unique index payments_one_paid_per_order_key
  on public.payments (order_id) where status = 'paid';
create index payments_branch_created_idx
  on public.payments (branch_id, created_at desc);


-- ----------------------------------------------------------------------------
-- 8. Triggers
-- ----------------------------------------------------------------------------

-- Auto-create the runtime status row when a branch is created. Session counter
-- rows are created when the branch is opened (decision #3).
create or replace function public.handle_new_branch()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.branch_status (branch_id, restaurant_id)
  values (new.id, new.restaurant_id)
  on conflict (branch_id) do nothing;

  return new;
end;
$$;

create trigger branches_create_runtime_rows
after insert on public.branches
for each row execute function public.handle_new_branch();

-- Enforce kitchen-mode / station consistency at the item level.
create or replace function public.order_items_enforce_fulfillment()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_mode text;
begin
  select o.fulfillment_mode into v_mode
    from public.orders o
   where o.id = new.order_id;

  if v_mode is null then
    raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002';
  end if;

  if v_mode = 'multi_station' and new.station_id is null then
    raise exception 'STATION_REQUIRED' using errcode = '23514';
  end if;

  if v_mode = 'single_kitchen' and new.station_id is not null then
    raise exception 'STATION_NOT_ALLOWED_IN_SINGLE_KITCHEN' using errcode = '23514';
  end if;

  return new;
end;
$$;

create trigger order_items_fulfillment_guard
before insert or update of station_id, order_id on public.order_items
for each row execute function public.order_items_enforce_fulfillment();

-- updated_at maintenance
create trigger restaurants_set_updated_at before update on public.restaurants
  for each row execute function public.set_updated_at();
create trigger branches_set_updated_at before update on public.branches
  for each row execute function public.set_updated_at();
create trigger branch_status_set_updated_at before update on public.branch_status
  for each row execute function public.set_updated_at();
create trigger branch_menu_items_set_updated_at before update on public.branch_menu_items
  for each row execute function public.set_updated_at();
create trigger staff_memberships_set_updated_at before update on public.staff_memberships
  for each row execute function public.set_updated_at();
create trigger menu_categories_set_updated_at before update on public.menu_categories
  for each row execute function public.set_updated_at();
create trigger menu_items_set_updated_at before update on public.menu_items
  for each row execute function public.set_updated_at();
create trigger menu_option_groups_set_updated_at before update on public.menu_option_groups
  for each row execute function public.set_updated_at();
create trigger menu_options_set_updated_at before update on public.menu_options
  for each row execute function public.set_updated_at();
create trigger kds_stations_set_updated_at before update on public.kds_stations
  for each row execute function public.set_updated_at();
create trigger orders_set_updated_at before update on public.orders
  for each row execute function public.set_updated_at();
create trigger order_items_set_updated_at before update on public.order_items
  for each row execute function public.set_updated_at();
