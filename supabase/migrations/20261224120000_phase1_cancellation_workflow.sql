-- ============================================================================
-- REVO Phase 1 - Finalized cancellation workflow (DRAFT FOR REVIEW)
--
-- Forward migration over:
--   20261221000100_phase1_schema.sql
--   20261221000200_phase1_rls.sql
--   20261221000300_phase1_rpcs.sql
--
-- Finalized rules:
--   * single_kitchen: staff cancel the whole order via the single KDS.
--   * multi_station : staff cancel one item at a time via its station KDS;
--                     no staff whole-order cancellation.
--   * Customer tracking: token-authenticated item cancellation only while
--     pending; whole-order cancellation remains available while eligible.
--   * Collected items can never be cancelled.
--   * Every cancellation records actor, reason and timestamp.
--   * Orders keep total_amount as the original checkout snapshot; payable
--     totals exclude cancelled items. Payment is confirmed only after
--     operational collection completion and uses the payable total.
--   * Multi-station orders do not roll item progress up to orders.status.
--     If every item is cancelled, the order lifecycle closes as cancelled
--     (no KDS whole-order cancel action).
-- ============================================================================


-- ----------------------------------------------------------------------------
-- 1. Item-level cancellation audit + tenant-consistent FK support
-- ----------------------------------------------------------------------------
alter table public.order_items
  add constraint order_items_tenant_identity_key
  unique (id, order_id, restaurant_id, branch_id);

create table public.order_item_cancellations (
  id uuid primary key default gen_random_uuid(),
  order_item_id uuid not null,
  order_id uuid not null,
  restaurant_id uuid not null,
  branch_id uuid not null,
  previous_status text not null
    check (previous_status in ('pending', 'preparing', 'ready')),
  reason text not null
    check (char_length(btrim(reason)) between 1 and 500),
  actor_type text not null check (actor_type in ('customer', 'staff')),
  actor_user_id uuid references auth.users(id) on delete set null,
  cancelled_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint order_item_cancellations_item_key unique (order_item_id),
  constraint order_item_cancellations_item_fk
    foreign key (order_item_id, order_id, restaurant_id, branch_id)
    references public.order_items(id, order_id, restaurant_id, branch_id)
    on delete restrict,
  constraint order_item_cancellations_actor_check check (
    (actor_type = 'staff' and actor_user_id is not null)
    or
    (actor_type = 'customer' and actor_user_id is null)
  )
);

create index order_item_cancellations_order_idx
  on public.order_item_cancellations (order_id);
create index order_item_cancellations_branch_cancelled_idx
  on public.order_item_cancellations (branch_id, cancelled_at desc);

comment on table public.order_cancellations is
  'Whole-order cancellations only (staff single-kitchen cancel or customer whole-order cancel). Item cancellations live in order_item_cancellations.';
comment on table public.order_item_cancellations is
  'Immutable audit record for each individually cancelled multi-station item or customer-cancelled pending item. Collected items can never appear here.';
comment on column public.orders.total_amount is
  'Original checkout snapshot (all items at placement). Payable total excludes cancelled items and is derived from order_items.';

-- RLS: staff read-only; no direct writes (RPCs/service-role only).
revoke all on table public.order_item_cancellations from public, anon, authenticated;
grant select on table public.order_item_cancellations to authenticated;
alter table public.order_item_cancellations enable row level security;

create policy order_item_cancellations_select_staff
  on public.order_item_cancellations
  for select to authenticated
  using (
    public.is_platform_admin()
    or public.is_staff_for_branch(
      restaurant_id,
      branch_id,
      array['owner', 'manager', 'kitchen', 'sales']
    )
  );


-- ----------------------------------------------------------------------------
-- 2. Internal helpers (no client EXECUTE grants)
-- ----------------------------------------------------------------------------

-- Payable total: all non-cancelled item lines (includes collected and still
-- active items; after operational completion every non-cancelled line is
-- collected). total_amount remains the original order snapshot.
create or replace function public._order_payable_amount(p_order_id uuid)
returns numeric(12, 2)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(sum(oi.line_total), 0)::numeric(12, 2)
    from public.order_items oi
   where oi.order_id = p_order_id
     and oi.status <> 'cancelled';
$$;

-- Operational completion (query-time only; never a stored parent rollup):
--   single_kitchen: orders.status = 'collected'
--   multi_station : at least one collected item and no item in
--                   pending/preparing/ready (cancelled items ignored)
create or replace function public._order_is_operationally_complete(p_order_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
      from public.orders o
     where o.id = p_order_id
       and (
         (o.fulfillment_mode = 'single_kitchen' and o.status = 'collected')
         or (
           o.fulfillment_mode = 'multi_station'
           and exists (
             select 1 from public.order_items oi
              where oi.order_id = o.id and oi.status = 'collected'
           )
           and not exists (
             select 1 from public.order_items oi
              where oi.order_id = o.id
                and oi.status not in ('collected', 'cancelled')
           )
         )
       )
  );
$$;

-- When the final non-cancelled item is cancelled, close the order lifecycle.
-- This is a database closure from the item cancellation, never a whole-order
-- KDS action. It also handles single-kitchen all-pending items being
-- cancelled individually by the customer. Collected items block this path.
create or replace function public._finalize_all_cancelled_order(
  p_order_id uuid,
  p_actor_type text,
  p_actor_user_id uuid,
  p_reason text
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_order record;
begin
  select o.* into v_order
    from public.orders o
   where o.id = p_order_id
     for update;

  if v_order.id is null or v_order.status = 'cancelled' then
    return false;
  end if;

  if v_order.status not in ('pending', 'preparing', 'ready') then
    return false;
  end if;

  if exists (
    select 1 from public.order_items oi
     where oi.order_id = p_order_id
       and oi.status <> 'cancelled'
  ) then
    return false;
  end if;

  insert into public.order_cancellations (
    order_id, restaurant_id, branch_id, previous_status,
    reason, actor_type, actor_user_id
  ) values (
    v_order.id, v_order.restaurant_id, v_order.branch_id, v_order.status,
    p_reason, p_actor_type, p_actor_user_id
  )
  on conflict (order_id) do nothing;

  update public.orders
     set status = 'cancelled',
         status_updated_at = now()
   where id = v_order.id;

  return true;
end;
$$;


-- Canonical order payload. Additive over the Phase 1 contract:
--   * order-level payable_amount (non-cancelled line_total sum; total_amount
--     stays the original order snapshot)
--   * each item gains cancellation metadata when individually cancelled:
--     {reason, previous_status, actor_type, cancelled_at}; null otherwise
-- Public payload still strips internal routing, PII, payment method and IDs.
create or replace function public._order_payload(p_order_id uuid, p_public boolean default true)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
      'id', o.id,
      'restaurant_id', o.restaurant_id,
      'restaurant_name', r.name,
      'restaurant_slug', r.slug,
      'branch_id', o.branch_id,
      'branch_name', b.name,
      'branch_slug', b.slug,
      'order_session', o.order_session,
      'order_number', o.order_number::text,
      'verification_code', o.verification_code,
      'order_type', o.order_type,
      'fulfillment_mode', o.fulfillment_mode,
      'status', case
                  when not p_public
                    or o.fulfillment_mode = 'single_kitchen'
                    or o.status = 'cancelled'
                  then o.status
                  else null
                end,
      'is_cancelled', (o.status = 'cancelled'),
      'payment_status', o.payment_status,
      'total_amount', o.total_amount,
      'payable_amount', public._order_payable_amount(o.id),
      'source', o.source,
      'created_at', o.created_at,
      'updated_at', o.updated_at,
      'items', coalesce((
        select jsonb_agg(
            case
              when p_public then jsonb_build_object(
                'id', oi.id,
                'line_no', oi.line_no,
                'menu_item_name', oi.menu_item_name,
                'quantity', oi.quantity,
                'unit_price', oi.unit_price,
                'line_total', oi.line_total,
                'notes', oi.notes,
                'customizations', oi.customizations,
                'status', oi.status,
                'cancellation', (
                  select jsonb_build_object(
                    'reason', oic.reason,
                    'previous_status', oic.previous_status,
                    'actor_type', oic.actor_type,
                    'cancelled_at', oic.cancelled_at
                  )
                    from public.order_item_cancellations oic
                   where oic.order_item_id = oi.id
                )
              )
              else jsonb_build_object(
                'id', oi.id,
                'line_no', oi.line_no,
                'menu_item_id', oi.menu_item_id,
                'menu_item_name', oi.menu_item_name,
                'category_id', oi.category_id,
                'category_name', oi.category_name,
                'station_id', oi.station_id,
                'station_name', s.name,
                'quantity', oi.quantity,
                'base_price', oi.base_price,
                'unit_price', oi.unit_price,
                'line_total', oi.line_total,
                'notes', oi.notes,
                'customizations', oi.customizations,
                'status', oi.status,
                'cancellation', (
                  select jsonb_build_object(
                    'reason', oic.reason,
                    'previous_status', oic.previous_status,
                    'actor_type', oic.actor_type,
                    'cancelled_at', oic.cancelled_at
                  )
                    from public.order_item_cancellations oic
                   where oic.order_item_id = oi.id
                ),
                'created_at', oi.created_at,
                'updated_at', oi.updated_at
              )
            end
            order by oi.line_no
          )
        from public.order_items oi
        left join public.kds_stations s on s.id = oi.station_id
        where oi.order_id = o.id
      ), '[]'::jsonb),
      'cancellation', (
        select jsonb_build_object(
          'reason', oc.reason,
          'previous_status', oc.previous_status,
          'actor_type', oc.actor_type,
          'cancelled_at', oc.cancelled_at
        )
        from public.order_cancellations oc
        where oc.order_id = o.id
      )
    )
    || case
         when p_public then '{}'::jsonb
         else jsonb_build_object(
           'customer_name', o.customer_name,
           'customer_phone', o.customer_phone,
           'payment_method', o.payment_method,
           'paid_at', o.paid_at,
           'idempotency_key', o.idempotency_key,
           'customer_session_id', o.customer_session_id,
           'created_by_user_id', o.created_by_user_id
         )
       end
  from public.orders o
  join public.restaurants r on r.id = o.restaurant_id
  join public.branches b on b.id = o.branch_id
  where o.id = p_order_id;
$$;


-- ----------------------------------------------------------------------------
-- 3. Customer cancellation RPCs (public, authenticated by tracking token)
-- ----------------------------------------------------------------------------

-- Whole-order customer cancellation. Existing signature/return contract is
-- preserved. New eligibility rule: every non-cancelled item is still pending
-- (already individually cancelled items do not block cancellation).
create or replace function public.cancel_order_customer(
  p_restaurant_slug text,
  p_branch_slug text,
  p_order_number integer,
  p_tracking_token text,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_order record;
  v_allow boolean;
  v_started integer;
  v_reason text;
  v_hash text;
begin
  if p_order_number is null
     or p_order_number < 1
     or p_tracking_token is null
     or p_tracking_token !~ '^[0-9a-f]{64}$' then
    raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002';
  end if;

  v_hash := encode(extensions.digest(p_tracking_token, 'sha256'), 'hex');

  select o.*
    into v_order
    from public.orders o
    join public.branches b on b.id = o.branch_id
    join public.restaurants r on r.id = o.restaurant_id
   where r.slug = p_restaurant_slug
     and b.slug = p_branch_slug
     and o.order_number = p_order_number
     and o.tracking_token_hash = v_hash
     and o.tracking_token_expires_at > now()
   for update of o;

  if v_order.id is null then
    raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002';
  end if;

  if v_order.status = 'cancelled' then
    return public._order_payload(v_order.id, true)
           || jsonb_build_object('already_cancelled', true);
  end if;

  if v_order.status <> 'pending' then
    raise exception 'CUSTOMER_CANCEL_NOT_ALLOWED: the kitchen has already started this order' using errcode = 'P0001';
  end if;

  select b.allow_customer_cancel into v_allow
    from public.branches b
   where b.id = v_order.branch_id;

  if not coalesce(v_allow, false) then
    raise exception 'CUSTOMER_CANCEL_DISABLED: customer cancellation is disabled for this branch' using errcode = 'P0001';
  end if;

  -- Any started or collected non-cancelled item blocks whole-order cancellation.
  select count(*)
    into v_started
    from public.order_items oi
   where oi.order_id = v_order.id
     and oi.status in ('preparing', 'ready', 'collected');

  if v_started > 0 then
    raise exception 'CUSTOMER_CANCEL_NOT_ALLOWED: the kitchen has already started this order' using errcode = 'P0001';
  end if;

  v_reason := coalesce(nullif(btrim(coalesce(p_reason, '')), ''), 'Cancelled by customer');
  if char_length(v_reason) > 500 then
    v_reason := left(v_reason, 500);
  end if;

  insert into public.order_cancellations (
    order_id, restaurant_id, branch_id, previous_status, reason, actor_type, actor_user_id
  ) values (
    v_order.id, v_order.restaurant_id, v_order.branch_id, v_order.status,
    v_reason, 'customer', null
  );

  update public.order_items
     set status = 'cancelled',
         status_updated_at = now()
   where order_id = v_order.id
     and status = 'pending';

  update public.orders
     set status = 'cancelled',
         status_updated_at = now()
   where id = v_order.id;

  return public._order_payload(v_order.id, true)
         || jsonb_build_object('already_cancelled', false);
end;
$$;

-- Individual customer item cancellation. Allowed only while the item is
-- pending, the order is pending, branch allows customer cancellation, and the
-- token/slug/number tuple is valid. Confirmation is a UI requirement; this RPC
-- is the explicit confirmed write. Idempotent if the item is already cancelled.
create or replace function public.cancel_order_item_customer(
  p_restaurant_slug text,
  p_branch_slug text,
  p_order_number integer,
  p_tracking_token text,
  p_order_item_id uuid,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_order record;
  v_item record;
  v_allow boolean;
  v_reason text;
  v_hash text;
begin
  if p_order_number is null
     or p_order_number < 1
     or p_tracking_token is null
     or p_tracking_token !~ '^[0-9a-f]{64}$' then
    raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002';
  end if;

  v_hash := encode(extensions.digest(p_tracking_token, 'sha256'), 'hex');

  select o.*
    into v_order
    from public.orders o
    join public.branches b on b.id = o.branch_id
    join public.restaurants r on r.id = o.restaurant_id
   where r.slug = p_restaurant_slug
     and b.slug = p_branch_slug
     and o.order_number = p_order_number
     and o.tracking_token_hash = v_hash
     and o.tracking_token_expires_at > now()
   for update of o;

  if v_order.id is null then
    raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002';
  end if;

  if p_order_item_id is null then
    raise exception 'ORDER_ITEM_NOT_FOUND' using errcode = 'P0002';
  end if;

  select oi.*
    into v_item
    from public.order_items oi
   where oi.id = p_order_item_id
     and oi.order_id = v_order.id
     for update;

  if v_item.id is null then
    raise exception 'ORDER_ITEM_NOT_FOUND' using errcode = 'P0002';
  end if;

  -- Idempotent repeat, including items cancelled by a whole-order cancellation.
  if v_item.status = 'cancelled' then
    return public._order_payload(v_order.id, true)
           || jsonb_build_object(
             'already_cancelled', true,
             'item_id', v_item.id
           );
  end if;

  if v_order.status = 'cancelled' then
    raise exception 'ORDER_CANCELLED' using errcode = 'P0001';
  end if;

  if v_item.status = 'collected' then
    raise exception 'ITEM_ALREADY_COLLECTED: collected items cannot be cancelled' using errcode = 'P0001';
  end if;

  if v_item.status <> 'pending' then
    raise exception 'CUSTOMER_CANCEL_NOT_ALLOWED: the kitchen has already started this item' using errcode = 'P0001';
  end if;

  if v_order.status <> 'pending' then
    raise exception 'CUSTOMER_CANCEL_NOT_ALLOWED: the kitchen has already started this order' using errcode = 'P0001';
  end if;

  select b.allow_customer_cancel into v_allow
    from public.branches b
   where b.id = v_order.branch_id;

  if not coalesce(v_allow, false) then
    raise exception 'CUSTOMER_CANCEL_DISABLED: customer cancellation is disabled for this branch' using errcode = 'P0001';
  end if;

  v_reason := coalesce(nullif(btrim(coalesce(p_reason, '')), ''), 'Cancelled by customer');
  if char_length(v_reason) > 500 then
    v_reason := left(v_reason, 500);
  end if;

  insert into public.order_item_cancellations (
    order_item_id, order_id, restaurant_id, branch_id,
    previous_status, reason, actor_type, actor_user_id
  ) values (
    v_item.id, v_order.id, v_order.restaurant_id, v_order.branch_id,
    'pending', v_reason, 'customer', null
  );

  update public.order_items
     set status = 'cancelled',
         status_updated_at = now()
   where id = v_item.id;

  perform public._finalize_all_cancelled_order(
    v_order.id, 'customer', null, v_reason
  );

  return public._order_payload(v_order.id, true)
         || jsonb_build_object(
           'already_cancelled', false,
           'item_id', v_item.id
         );
end;
$$;
