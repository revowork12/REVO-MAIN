-- ============================================================================
-- REVO Phase 1 - Workflow RPCs (DRAFT FOR REVIEW)
-- All multi-row / invariant-critical operations live here (single DB tx each).
--
-- Access model (decision #7):
--   * Public customer RPCs: EXECUTE granted to anon + authenticated. Inputs
--     are strictly validated inside; tracking/cancel are authenticated by the
--     order's tracking token. The service-role key is never used client-side.
--   * Staff RPCs: EXECUTE granted to authenticated. They check auth.uid()
--     membership + role + branch inside, and are called with the user's JWT.
--   * Internal helpers: no grants (owner-only, called by other functions).
-- ============================================================================


-- ----------------------------------------------------------------------------
-- Internal helpers
-- ----------------------------------------------------------------------------
create or replace function public._safe_uuid(p_text text)
returns uuid
language plpgsql
immutable
set search_path = public, pg_temp
as $$
begin
  if p_text is null then
    return null;
  end if;
  return p_text::uuid;
exception when others then
  return null;
end;
$$;

-- Allowed status transitions: adjacent forward steps + adjacent undo steps.
-- collected is terminal; cancellation is handled exclusively by cancel RPCs.
create or replace function public._is_valid_transition(p_from text, p_to text)
returns boolean
language sql
immutable
set search_path = public, pg_temp
as $$
  select (p_from, p_to) in (
    ('pending', 'preparing'),
    ('preparing', 'ready'),
    ('preparing', 'pending'),
    ('ready', 'collected'),
    ('ready', 'preparing')
  );
$$;

-- Deterministic station routing:
--   1. explicit item -> station mapping (station_items)
--   2. category -> station mapping (station_categories)
-- Only ACTIVE stations are considered; returns NULL when unmapped.
create or replace function public._resolve_station(
  p_branch_id uuid,
  p_category_id uuid,
  p_menu_item_id uuid
)
returns uuid
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(
    (
      select si.station_id
        from public.station_items si
        join public.kds_stations s
          on s.id = si.station_id
         and s.branch_id = si.branch_id
         and s.restaurant_id = si.restaurant_id
         and s.is_active
       where si.branch_id = p_branch_id
         and si.menu_item_id = p_menu_item_id
       limit 1
    ),
    (
      select sc.station_id
        from public.station_categories sc
        join public.kds_stations s
          on s.id = sc.station_id
         and s.branch_id = sc.branch_id
         and s.restaurant_id = sc.restaurant_id
         and s.is_active
       where sc.branch_id = p_branch_id
         and sc.category_id = p_category_id
       limit 1
    )
  );
$$;

-- Canonical order payload. p_public = true strips internal fields (station and
-- category routing, customer PII, payment method) for customer tracking /
-- receipts; item names + item-level statuses are always included. In
-- multi_station mode the public payload omits the order-level status (decision
-- #1: items are the progress signal); cancellation still surfaces.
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
                'status', oi.status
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
-- Order creation core: validation + canonical checkout hash + session-scoped
-- idempotency (advisory xact lock + unique constraint backstop) + pricing +
-- station routing snapshot + tracking token hash + atomic insert.
-- ----------------------------------------------------------------------------
create or replace function public._place_order_core(
  p_branch_id uuid,
  p_idempotency_key text,
  p_tracking_token text,
  p_order_type text,
  p_items jsonb,
  p_customer_name text,
  p_customer_phone text,
  p_customer_session_id text,
  p_source text,
  p_created_by uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_lock_key bigint;
  v_existing_id uuid;
  v_existing_hash text;
  v_existing_expires timestamptz;
  v_existing_token_hash text;
  v_branch record;
  v_status text;
  v_session integer;
  v_number integer;
  v_code text;
  v_attempt integer := 0;
  v_total numeric(12, 2) := 0;
  v_rows jsonb := '[]'::jsonb;
  v_hash_lines jsonb := '[]'::jsonb;
  v_checkout_hash text;
  v_token text;
  v_tracking_hash text;
  v_tracking_expires timestamptz;
  v_line integer := 0;
  v_item jsonb;
  v_mid uuid;
  v_qty_num numeric;
  v_qty integer;
  v_notes text;
  v_opt_ids jsonb;
  v_opt_el jsonb;
  v_opt_id uuid;
  v_canon_opts jsonb;
  v_mi record;
  v_branch_avail boolean;
  v_station_id uuid;
  v_group record;
  v_group_count integer;
  v_opt record;
  v_unit_price numeric(10, 2);
  v_customizations jsonb;
  v_seen uuid[];
  v_order_id uuid;
  v_row jsonb;
begin
  -- 1. Primitive input validation ------------------------------------------
  if p_idempotency_key is null
     or char_length(btrim(p_idempotency_key)) < 8
     or char_length(p_idempotency_key) > 128 then
    raise exception 'INVALID_IDEMPOTENCY_KEY: idempotency key must be 8-128 characters' using errcode = '22023';
  end if;

  if p_order_type is null or p_order_type not in ('dine_in', 'take_away') then
    raise exception 'INVALID_ORDER_TYPE: order type must be dine_in or take_away' using errcode = '22023';
  end if;

  if p_source is null or p_source not in ('customer', 'quick_order') then
    raise exception 'INVALID_ORDER_SOURCE' using errcode = '22023';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception 'INVALID_ITEMS: items must be an array' using errcode = '22023';
  end if;

  if jsonb_array_length(p_items) = 0 then
    raise exception 'EMPTY_ORDER: order must contain at least one item' using errcode = '22023';
  end if;

  if jsonb_array_length(p_items) > 50 then
    raise exception 'TOO_MANY_ITEMS: maximum 50 lines per order' using errcode = '22023';
  end if;

  -- 2. Tracking token (decision #6): client-generated 256-bit lowercase hex;
  --    only the SHA-256 hash is stored. Required for customer orders; staff
  --    quick orders may omit it and get a random server-side hash so the
  --    column stays NOT NULL.
  if p_source = 'customer' and p_tracking_token is null then
    raise exception 'INVALID_TRACKING_TOKEN: tracking token is required for customer orders' using errcode = '22023';
  end if;

  if p_tracking_token is not null then
    if p_tracking_token !~ '^[0-9a-f]{64}$' then
      raise exception 'INVALID_TRACKING_TOKEN: tracking token must be 64 lowercase hex characters' using errcode = '22023';
    end if;
    v_token := p_tracking_token;
  else
    v_token := encode(extensions.gen_random_bytes(32), 'hex');
  end if;
  v_tracking_hash := encode(extensions.digest(v_token, 'sha256'), 'hex');
  v_tracking_expires := now() + interval '7 days';

  -- 3. Canonical checkout hash (decision #2). Built from raw input before
  --    live-menu validation so a retry still matches if the menu changed.
  for v_item in select value from jsonb_array_elements(p_items) loop
    v_line := v_line + 1;

    if jsonb_typeof(v_item) is distinct from 'object' then
      raise exception 'INVALID_ITEM: line % must be an object', v_line using errcode = '22023';
    end if;

    if jsonb_typeof(v_item -> 'menu_item_id') is distinct from 'string' then
      raise exception 'INVALID_MENU_ITEM: line % is missing menu_item_id', v_line using errcode = '22023';
    end if;
    v_mid := public._safe_uuid(v_item ->> 'menu_item_id');
    if v_mid is null then
      raise exception 'INVALID_MENU_ITEM: line % has an invalid menu_item_id', v_line using errcode = '22023';
    end if;

    if jsonb_typeof(v_item -> 'quantity') is distinct from 'number' then
      raise exception 'INVALID_QUANTITY: line % quantity must be a number', v_line using errcode = '22023';
    end if;
    v_qty_num := (v_item ->> 'quantity')::numeric;
    if v_qty_num <> trunc(v_qty_num) or v_qty_num < 1 or v_qty_num > 100 then
      raise exception 'INVALID_QUANTITY: line % quantity must be a whole number between 1 and 100', v_line using errcode = '22023';
    end if;
    v_qty := v_qty_num::integer;

    if (v_item ? 'notes') and jsonb_typeof(v_item -> 'notes') not in ('string', 'null') then
      raise exception 'INVALID_NOTES: line % notes must be text', v_line using errcode = '22023';
    end if;
    v_notes := nullif(btrim(coalesce(v_item ->> 'notes', '')), '');
    if v_notes is not null and char_length(v_notes) > 500 then
      raise exception 'NOTES_TOO_LONG: line % notes exceed 500 characters', v_line using errcode = '22023';
    end if;

    v_opt_ids := coalesce(v_item -> 'option_ids', '[]'::jsonb);
    if jsonb_typeof(v_opt_ids) <> 'array' then
      raise exception 'INVALID_OPTIONS: line % option_ids must be an array', v_line using errcode = '22023';
    end if;
    if jsonb_array_length(v_opt_ids) > 20 then
      raise exception 'TOO_MANY_OPTIONS: line % has too many selected options', v_line using errcode = '22023';
    end if;

    v_canon_opts := '[]'::jsonb;
    for v_opt_el in select value from jsonb_array_elements(v_opt_ids) loop
      if jsonb_typeof(v_opt_el) is distinct from 'string' then
        raise exception 'INVALID_OPTION: line % has an invalid option selection', v_line using errcode = '22023';
      end if;
      v_opt_id := public._safe_uuid(v_opt_el #>> '{}');
      if v_opt_id is null then
        raise exception 'INVALID_OPTION: line % has an invalid option id', v_line using errcode = '22023';
      end if;
      v_canon_opts := v_canon_opts || to_jsonb(v_opt_id::text);
    end loop;
    select coalesce(jsonb_agg(e order by e), '[]'::jsonb)
      into v_canon_opts
      from jsonb_array_elements(v_canon_opts) e;

    v_hash_lines := v_hash_lines || jsonb_build_array(jsonb_build_object(
      'menu_item_id', v_mid::text,
      'quantity', v_qty,
      'option_ids', v_canon_opts,
      'notes', v_notes
    ));
  end loop;

  v_checkout_hash := encode(
    extensions.digest(
      jsonb_build_object('order_type', p_order_type, 'items', v_hash_lines)::text,
      'sha256'
    ),
    'hex'
  );

  -- 4. Serialize concurrent requests that reuse the same idempotency key -----
  v_lock_key := hashtextextended('revo-order:' || p_branch_id::text || ':' || p_idempotency_key, 0);
  perform pg_advisory_xact_lock(v_lock_key);

  -- 5. Lock branch status (serializes against open/close) and read session ---
  select bs.status, bs.session
    into v_status, v_session
    from public.branch_status bs
   where bs.branch_id = p_branch_id
     for share;

  if v_status is null then
    raise exception 'BRANCH_NOT_FOUND: branch has no runtime status row' using errcode = 'P0002';
  end if;

  -- 6. Idempotent replay scoped to the active session (decision #2) ----------
  select o.id, o.checkout_hash, o.tracking_token_expires_at, o.tracking_token_hash
    into v_existing_id, v_existing_hash, v_existing_expires, v_existing_token_hash
    from public.orders o
   where o.branch_id = p_branch_id
     and o.order_session = v_session
     and o.idempotency_key = p_idempotency_key;

  if v_existing_id is not null then
    if v_existing_hash is distinct from v_checkout_hash then
      raise exception 'IDEMPOTENCY_PAYLOAD_MISMATCH: this idempotency key was already used for a different cart' using errcode = 'P0001';
    end if;
    -- The raw token is not stored, so replay can only echo p_tracking_token;
    -- it must be the token that created the existing order.
    if p_tracking_token is not null
       and encode(extensions.digest(p_tracking_token, 'sha256'), 'hex') is distinct from v_existing_token_hash then
      raise exception 'IDEMPOTENCY_PAYLOAD_MISMATCH: this idempotency key was already used with a different tracking token' using errcode = 'P0001';
    end if;
    return public._order_payload(v_existing_id, (p_source = 'customer'))
           || jsonb_build_object('reused', true)
           || case
                when p_tracking_token is not null then jsonb_build_object(
                  'tracking_token', p_tracking_token,
                  'tracking_token_expires_at', v_existing_expires
                )
                else '{}'::jsonb
              end;
  end if;

  -- 7. Branch + restaurant config -------------------------------------------
  select b.id,
         b.restaurant_id,
         b.name as branch_name,
         b.is_active as branch_active,
         r.name as restaurant_name,
         r.fulfillment_mode,
         r.is_active as restaurant_active
    into v_branch
    from public.branches b
    join public.restaurants r on r.id = b.restaurant_id
   where b.id = p_branch_id;

  if not found or not v_branch.branch_active or not v_branch.restaurant_active then
    raise exception 'BRANCH_NOT_FOUND: branch is not active' using errcode = 'P0002';
  end if;

  -- 8. Branch must be open ---------------------------------------------------
  if v_status is distinct from 'open' then
    raise exception 'BRANCH_CLOSED: this branch is currently closed' using errcode = 'P0001';
  end if;

  -- 9. Validate every line against live DB menu/options; price server-side ---
  v_line := 0;
  for v_item in select value from jsonb_array_elements(p_items) loop
    v_line := v_line + 1;

    if jsonb_typeof(v_item) is distinct from 'object' then
      raise exception 'INVALID_ITEM: line % must be an object', v_line using errcode = '22023';
    end if;

    if jsonb_typeof(v_item -> 'menu_item_id') is distinct from 'string' then
      raise exception 'INVALID_MENU_ITEM: line % is missing menu_item_id', v_line using errcode = '22023';
    end if;
    v_mid := public._safe_uuid(v_item ->> 'menu_item_id');
    if v_mid is null then
      raise exception 'INVALID_MENU_ITEM: line % has an invalid menu_item_id', v_line using errcode = '22023';
    end if;

    if jsonb_typeof(v_item -> 'quantity') is distinct from 'number' then
      raise exception 'INVALID_QUANTITY: line % quantity must be a number', v_line using errcode = '22023';
    end if;
    v_qty_num := (v_item ->> 'quantity')::numeric;
    if v_qty_num <> trunc(v_qty_num) or v_qty_num < 1 or v_qty_num > 100 then
      raise exception 'INVALID_QUANTITY: line % quantity must be a whole number between 1 and 100', v_line using errcode = '22023';
    end if;
    v_qty := v_qty_num::integer;

    if (v_item ? 'notes') and jsonb_typeof(v_item -> 'notes') not in ('string', 'null') then
      raise exception 'INVALID_NOTES: line % notes must be text', v_line using errcode = '22023';
    end if;
    v_notes := nullif(btrim(coalesce(v_item ->> 'notes', '')), '');
    if v_notes is not null and char_length(v_notes) > 500 then
      raise exception 'NOTES_TOO_LONG: line % notes exceed 500 characters', v_line using errcode = '22023';
    end if;

    v_opt_ids := coalesce(v_item -> 'option_ids', '[]'::jsonb);
    if jsonb_typeof(v_opt_ids) <> 'array' then
      raise exception 'INVALID_OPTIONS: line % option_ids must be an array', v_line using errcode = '22023';
    end if;
    if jsonb_array_length(v_opt_ids) > 20 then
      raise exception 'TOO_MANY_OPTIONS: line % has too many selected options', v_line using errcode = '22023';
    end if;

    -- Live menu item + category check (must belong to the branch's restaurant)
    select mi.id,
           mi.name,
           mi.price,
           mi.category_id,
           mi.is_active,
           mc.name as category_name,
           mc.is_active as category_active
      into v_mi
      from public.menu_items mi
      join public.menu_categories mc
        on mc.id = mi.category_id
       and mc.restaurant_id = mi.restaurant_id
     where mi.id = v_mid
       and mi.restaurant_id = v_branch.restaurant_id;

    if not found or not v_mi.is_active or not v_mi.category_active then
      raise exception 'ITEM_UNAVAILABLE: line % item is not available', v_line using errcode = 'P0001';
    end if;

    -- Branch-level availability override (absent row = available)
    select bmi.is_available into v_branch_avail
      from public.branch_menu_items bmi
     where bmi.branch_id = p_branch_id
       and bmi.menu_item_id = v_mid;

    if found and not v_branch_avail then
      raise exception 'ITEM_UNAVAILABLE: "%s" is unavailable at this branch', v_mi.name using errcode = 'P0001';
    end if;

    -- Options: validate availability, no duplicates, group min/max rules
    v_seen := array[]::uuid[];
    v_customizations := '[]'::jsonb;
    v_unit_price := v_mi.price;

    for v_opt_el in select value from jsonb_array_elements(v_opt_ids) loop
      if jsonb_typeof(v_opt_el) is distinct from 'string' then
        raise exception 'INVALID_OPTION: "%s" has an invalid option selection', v_mi.name using errcode = '22023';
      end if;
      v_opt_id := public._safe_uuid(v_opt_el #>> '{}');
      if v_opt_id is null then
        raise exception 'INVALID_OPTION: "%s" has an invalid option id', v_mi.name using errcode = '22023';
      end if;
      if v_opt_id = any(v_seen) then
        raise exception 'DUPLICATE_OPTION: "%s" has a duplicate option selection', v_mi.name using errcode = '22023';
      end if;
      v_seen := array_append(v_seen, v_opt_id);

      select o.id,
             o.name,
             o.price_delta,
             g.id as group_id,
             g.name as group_name
        into v_opt
        from public.menu_options o
        join public.menu_option_groups g
          on g.id = o.group_id
         and g.restaurant_id = o.restaurant_id
       where o.id = v_opt_id
         and o.restaurant_id = v_branch.restaurant_id
         and g.menu_item_id = v_mi.id
         and o.is_active
         and o.is_available
         and g.is_active;

      if not found then
        raise exception 'OPTION_UNAVAILABLE: "%s" has an unavailable option selected', v_mi.name using errcode = 'P0001';
      end if;

      v_unit_price := v_unit_price + v_opt.price_delta;
      v_customizations := v_customizations || jsonb_build_array(jsonb_build_object(
        'group_id', v_opt.group_id,
        'group_name', v_opt.group_name,
        'option_id', v_opt.id,
        'option_name', v_opt.name,
        'price_delta', v_opt.price_delta
      ));
    end loop;

    for v_group in
      select g.id, g.name, g.is_required, g.min_select, g.max_select
        from public.menu_option_groups g
       where g.menu_item_id = v_mi.id
         and g.is_active
    loop
      select count(*)
        into v_group_count
        from jsonb_array_elements(v_customizations) as e(elem)
       where (e.elem ->> 'group_id')::uuid = v_group.id;

      if v_group_count < v_group.min_select then
        if v_group.is_required then
          raise exception 'REQUIRED_OPTION_MISSING: "%s" requires a choice for "%s"', v_mi.name, v_group.name using errcode = 'P0001';
        else
          raise exception 'OPTION_MIN_SELECT: "%s" requires at least %s selection(s) for "%s"', v_mi.name, v_group.min_select, v_group.name using errcode = 'P0001';
        end if;
      end if;

      if v_group_count > v_group.max_select then
        raise exception 'TOO_MANY_OPTIONS: "%s" allows at most %s selection(s) for "%s"', v_mi.name, v_group.max_select, v_group.name using errcode = 'P0001';
      end if;
    end loop;

    -- Station routing for multi-station restaurants
    v_station_id := null;
    if v_branch.fulfillment_mode = 'multi_station' then
      v_station_id := public._resolve_station(p_branch_id, v_mi.category_id, v_mi.id);
      if v_station_id is null then
        raise exception 'NO_STATION_ASSIGNED: "%s" is not assigned to an active kitchen station', v_mi.name using errcode = 'P0001';
      end if;
    end if;

    v_rows := v_rows || jsonb_build_array(jsonb_build_object(
      'line_no', v_line,
      'menu_item_id', v_mi.id,
      'category_id', v_mi.category_id,
      'station_id', v_station_id,
      'menu_item_name', v_mi.name,
      'category_name', v_mi.category_name,
      'base_price', v_mi.price,
      'unit_price', v_unit_price,
      'quantity', v_qty,
      'notes', v_notes,
      'customizations', v_customizations
    ));

    v_total := v_total + (v_unit_price * v_qty);
  end loop;

  -- 10. Allocate order number atomically for the active session -------------
  select c.next_number
    into v_number
    from public.branch_order_counters c
   where c.branch_id = p_branch_id
     and c.order_session = v_session
     for update;

  if not found then
    raise exception 'BRANCH_COUNTER_MISSING: order counter is missing for the active session' using errcode = 'P0001';
  end if;

  update public.branch_order_counters
     set next_number = next_number + 1,
         updated_at = now()
   where branch_id = p_branch_id
     and order_session = v_session;

  -- 11. Unguessable 4-digit verification code (staff pickup confirmation only),
  --     unique per branch+order_number --------------------------------------
  loop
    v_attempt := v_attempt + 1;
    v_code := (
      1000 + (
        (hashtextextended(gen_random_uuid()::text, 0) & 9223372036854775807::bigint) % 9000
      )
    )::text;

    exit when not exists (
      select 1
        from public.orders o
       where o.branch_id = p_branch_id
         and o.order_number = v_number
         and o.verification_code = v_code
    );

    if v_attempt >= 50 then
      raise exception 'VERIFICATION_CODE_GENERATION_FAILED' using errcode = 'P0001';
    end if;
  end loop;

  -- 12. Insert order (unique constraint is the final duplicate backstop) -----
  insert into public.orders (
    restaurant_id, branch_id, order_session, order_number, verification_code,
    idempotency_key, checkout_hash, tracking_token_hash, tracking_token_expires_at,
    order_type, fulfillment_mode, status, payment_status,
    total_amount, customer_name, customer_phone, customer_session_id,
    source, created_by_user_id
  ) values (
    v_branch.restaurant_id, p_branch_id, v_session, v_number, v_code,
    p_idempotency_key, v_checkout_hash, v_tracking_hash, v_tracking_expires,
    p_order_type, v_branch.fulfillment_mode, 'pending', 'unpaid',
    v_total,
    nullif(btrim(coalesce(p_customer_name, '')), ''),
    nullif(btrim(coalesce(p_customer_phone, '')), ''),
    nullif(btrim(coalesce(p_customer_session_id, '')), ''),
    p_source, p_created_by
  )
  on conflict (branch_id, order_session, idempotency_key) do nothing
  returning id into v_order_id;

  if v_order_id is null then
    select o.id, o.checkout_hash, o.tracking_token_expires_at, o.tracking_token_hash
      into v_existing_id, v_existing_hash, v_existing_expires, v_existing_token_hash
      from public.orders o
     where o.branch_id = p_branch_id
       and o.order_session = v_session
       and o.idempotency_key = p_idempotency_key;

    if v_existing_hash is distinct from v_checkout_hash then
      raise exception 'IDEMPOTENCY_PAYLOAD_MISMATCH: this idempotency key was already used for a different cart' using errcode = 'P0001';
    end if;

    if p_tracking_token is not null
       and encode(extensions.digest(p_tracking_token, 'sha256'), 'hex') is distinct from v_existing_token_hash then
      raise exception 'IDEMPOTENCY_PAYLOAD_MISMATCH: this idempotency key was already used with a different tracking token' using errcode = 'P0001';
    end if;

    return public._order_payload(v_existing_id, (p_source = 'customer'))
           || jsonb_build_object('reused', true)
           || case
                when p_tracking_token is not null then jsonb_build_object(
                  'tracking_token', p_tracking_token,
                  'tracking_token_expires_at', v_existing_expires
                )
                else '{}'::jsonb
              end;
  end if;

  -- 13. Insert immutable item snapshots --------------------------------------
  for v_row in select value from jsonb_array_elements(v_rows) loop
    insert into public.order_items (
      order_id, restaurant_id, branch_id, line_no,
      menu_item_id, category_id, station_id,
      menu_item_name, category_name,
      base_price, unit_price, quantity, notes, customizations, status
    ) values (
      v_order_id, v_branch.restaurant_id, p_branch_id,
      (v_row ->> 'line_no')::integer,
      (v_row ->> 'menu_item_id')::uuid,
      (v_row ->> 'category_id')::uuid,
      (v_row ->> 'station_id')::uuid,
      v_row ->> 'menu_item_name',
      v_row ->> 'category_name',
      (v_row ->> 'base_price')::numeric,
      (v_row ->> 'unit_price')::numeric,
      (v_row ->> 'quantity')::integer,
      v_row ->> 'notes',
      coalesce(v_row -> 'customizations', '[]'::jsonb),
      'pending'
    );
  end loop;

  return public._order_payload(v_order_id, (p_source = 'customer'))
         || jsonb_build_object('reused', false)
         || case
              when p_tracking_token is not null then jsonb_build_object(
                'tracking_token', p_tracking_token,
                'tracking_token_expires_at', v_tracking_expires
              )
              else '{}'::jsonb
            end;
end;
$$;


-- ----------------------------------------------------------------------------
-- Public (customer) RPCs - execute granted to anon + authenticated (decision #7)
-- ----------------------------------------------------------------------------

-- Atomic, idempotent order placement. Client sends menu_item_id + quantity +
-- option_ids only; names/prices/totals are computed from live DB rows.
create or replace function public.place_order(
  p_branch_id uuid,
  p_idempotency_key text,
  p_tracking_token text,
  p_order_type text,
  p_items jsonb,
  p_customer_name text default null,
  p_customer_phone text default null,
  p_customer_session_id text default null
)
returns jsonb
language sql
security definer
set search_path = public, pg_temp
as $$
  select public._place_order_core(
    p_branch_id, p_idempotency_key, p_tracking_token, p_order_type, p_items,
    p_customer_name, p_customer_phone, p_customer_session_id,
    'customer', null
  );
$$;

create or replace function public.get_public_branch(
  p_restaurant_slug text,
  p_branch_slug text
)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'restaurant', jsonb_build_object(
      'id', r.id,
      'name', r.name,
      'slug', r.slug,
      'logo_url', r.logo_url,
      'description', r.description,
      'phone', r.phone,
      'address', r.address,
      'timezone', r.timezone,
      'currency', r.currency,
      'fulfillment_mode', r.fulfillment_mode,
      'service_mode', r.service_mode
    ),
    'branch', jsonb_build_object(
      'id', b.id,
      'restaurant_id', b.restaurant_id,
      'name', b.name,
      'slug', b.slug,
      'address', b.address,
      'phone', b.phone,
      'opening_time', b.opening_time,
      'closing_time', b.closing_time,
      'operating_days', b.operating_days,
      'allow_customer_cancel', b.allow_customer_cancel,
      'status', bs.status,
      'is_open', (bs.status = 'open'),
      'status_changed_at', bs.status_changed_at
    )
  )
  from public.branches b
  join public.restaurants r on r.id = b.restaurant_id
  join public.branch_status bs on bs.branch_id = b.id
  where r.slug = p_restaurant_slug
    and b.slug = p_branch_slug
    and r.is_active
    and b.is_active;
$$;

-- Public menu with branch-effective availability + customization options.
create or replace function public.get_public_menu(
  p_restaurant_slug text,
  p_branch_slug text
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_ctx record;
  v_categories jsonb;
begin
  select r.id as restaurant_id,
         r.name as restaurant_name,
         r.slug as restaurant_slug,
         r.logo_url,
         r.fulfillment_mode,
         r.service_mode,
         r.currency,
         r.timezone,
         b.id as branch_id,
         b.name as branch_name,
         b.slug as branch_slug
    into v_ctx
    from public.restaurants r
    join public.branches b on b.restaurant_id = r.id
   where r.slug = p_restaurant_slug
     and b.slug = p_branch_slug
     and r.is_active
     and b.is_active;

  if not found then
    return null;
  end if;

  select coalesce(
      jsonb_agg(
        jsonb_build_object(
          'id', c.id,
          'name', c.name,
          'description', c.description,
          'display_order', c.display_order,
          'items', coalesce(cat_items.items, '[]'::jsonb)
        )
        order by c.display_order, c.name
      ),
      '[]'::jsonb
    )
    into v_categories
    from public.menu_categories c
    left join lateral (
      select jsonb_agg(
          jsonb_build_object(
            'id', mi.id,
            'name', mi.name,
            'description', mi.description,
            'price', mi.price,
            'image_url', mi.image_url,
            'display_order', mi.display_order,
            'is_available', (mi.is_active and coalesce(bmi.is_available, true)),
            'option_groups', coalesce((
              select jsonb_agg(
                  jsonb_build_object(
                    'id', g.id,
                    'name', g.name,
                    'is_required', g.is_required,
                    'min_select', g.min_select,
                    'max_select', g.max_select,
                    'display_order', g.display_order,
                    'options', coalesce((
                      select jsonb_agg(
                          jsonb_build_object(
                            'id', o.id,
                            'name', o.name,
                            'price_delta', o.price_delta,
                            'is_available', o.is_available,
                            'display_order', o.display_order
                          )
                          order by o.display_order, o.name
                        )
                        from public.menu_options o
                       where o.group_id = g.id
                         and o.is_active
                    ), '[]'::jsonb)
                  )
                  order by g.display_order, g.name
                )
                from public.menu_option_groups g
               where g.menu_item_id = mi.id
                 and g.is_active
            ), '[]'::jsonb)
          )
          order by mi.display_order, mi.name
        ) as items
      from public.menu_items mi
      left join public.branch_menu_items bmi
        on bmi.menu_item_id = mi.id
       and bmi.branch_id = v_ctx.branch_id
     where mi.category_id = c.id
       and mi.restaurant_id = v_ctx.restaurant_id
       and mi.is_active
    ) cat_items on true
   where c.restaurant_id = v_ctx.restaurant_id
     and c.is_active;

  return jsonb_build_object(
    'restaurant', jsonb_build_object(
      'id', v_ctx.restaurant_id,
      'name', v_ctx.restaurant_name,
      'slug', v_ctx.restaurant_slug,
      'logo_url', v_ctx.logo_url,
      'fulfillment_mode', v_ctx.fulfillment_mode,
      'service_mode', v_ctx.service_mode,
      'currency', v_ctx.currency,
      'timezone', v_ctx.timezone
    ),
    'branch', jsonb_build_object(
      'id', v_ctx.branch_id,
      'name', v_ctx.branch_name,
      'slug', v_ctx.branch_slug
    ),
    'categories', v_categories
  );
end;
$$;

-- Public order tracking: branch slugs + order number + the client-generated
-- tracking token (decision #6). Invalid or expired tokens return the same
-- ORDER_NOT_FOUND as a missing order (no enumeration hint). The 4-digit
-- verification code is NOT accepted here; it is only for staff pickup checks.
create or replace function public.get_order_tracking(
  p_restaurant_slug text,
  p_branch_slug text,
  p_order_number integer,
  p_tracking_token text
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_order_id uuid;
  v_hash text;
begin
  if p_order_number is null
     or p_order_number < 1
     or p_tracking_token is null
     or p_tracking_token !~ '^[0-9a-f]{64}$' then
    raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002';
  end if;

  v_hash := encode(extensions.digest(p_tracking_token, 'sha256'), 'hex');

  select o.id
    into v_order_id
    from public.orders o
    join public.branches b on b.id = o.branch_id
    join public.restaurants r on r.id = o.restaurant_id
   where r.slug = p_restaurant_slug
     and b.slug = p_branch_slug
     and o.order_number = p_order_number
     and o.tracking_token_hash = v_hash
     and o.tracking_token_expires_at > now()
   limit 1;

  if v_order_id is null then
    raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002';
  end if;

  return public._order_payload(v_order_id, true);
end;
$$;

-- Customer self-cancellation, authenticated by the tracking token (decision
-- #6/#7). Allowed only when configured + order untouched; idempotent on
-- already-cancelled orders (returns existing record unchanged).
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

  select count(*)
    into v_started
    from public.order_items oi
   where oi.order_id = v_order.id
     and oi.status <> 'pending';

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
    v_order.id, v_order.restaurant_id, v_order.branch_id, 'pending', v_reason, 'customer', null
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


-- ----------------------------------------------------------------------------
-- Staff RPCs - execute granted to authenticated (auth.uid() checks inside)
-- ----------------------------------------------------------------------------

-- Quick order (admin places order on behalf of customer); same backend +
-- validation as customer orders. Appears in the correct KDS automatically.
create or replace function public.place_order_staff(
  p_branch_id uuid,
  p_idempotency_key text,
  p_order_type text,
  p_items jsonb,
  p_customer_name text default null,
  p_customer_phone text default null,
  p_tracking_token text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_restaurant_id uuid;
begin
  if auth.uid() is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;

  select b.restaurant_id into v_restaurant_id
    from public.branches b
   where b.id = p_branch_id;

  if v_restaurant_id is null then
    raise exception 'BRANCH_NOT_FOUND' using errcode = 'P0002';
  end if;

  if not (
    public.is_platform_admin()
    or public.is_staff_for_branch(v_restaurant_id, p_branch_id, array['owner', 'manager'])
  ) then
    raise exception 'FORBIDDEN: you cannot create quick orders for this branch' using errcode = '42501';
  end if;

  return public._place_order_core(
    p_branch_id, p_idempotency_key, p_tracking_token, p_order_type, p_items,
    p_customer_name, p_customer_phone, null,
    'quick_order', auth.uid()
  );
end;
$$;

-- Single-kitchen order-level status change.
-- Expected-status compare-and-swap prevents blind overwrites; repeats are
-- idempotent when the order is already in the requested state.
create or replace function public.update_order_status(
  p_order_id uuid,
  p_expected_status text,
  p_new_status text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_order record;
begin
  if auth.uid() is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;

  select o.* into v_order
    from public.orders o
   where o.id = p_order_id
     for update;

  if v_order.id is null then
    raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002';
  end if;

  if not (
    public.is_platform_admin()
    or public.is_staff_for_branch(v_order.restaurant_id, v_order.branch_id, array['owner', 'manager', 'kitchen'])
  ) then
    raise exception 'FORBIDDEN: you cannot update this order' using errcode = '42501';
  end if;

  if v_order.fulfillment_mode <> 'single_kitchen' then
    raise exception 'USE_ITEM_STATUS_RPC: multi-station orders are updated item by item' using errcode = 'P0001';
  end if;

  if v_order.status = 'cancelled' then
    raise exception 'ORDER_CANCELLED' using errcode = 'P0001';
  end if;

  if p_new_status is null or p_new_status not in ('pending', 'preparing', 'ready', 'collected') then
    raise exception 'INVALID_STATUS: status must be pending, preparing, ready or collected' using errcode = '22023';
  end if;

  -- Idempotent repeat (e.g. retry/double request) returns current state
  if v_order.status = p_new_status then
    return public._order_payload(v_order.id, false);
  end if;

  if v_order.status is distinct from p_expected_status then
    raise exception 'STATUS_CONFLICT: order is currently "%s", expected "%s"', v_order.status, coalesce(p_expected_status, '') using errcode = '40001';
  end if;

  if not public._is_valid_transition(v_order.status, p_new_status) then
    raise exception 'INVALID_STATUS_TRANSITION: cannot change order from "%s" to "%s"', v_order.status, p_new_status using errcode = 'P0001';
  end if;

  update public.orders
     set status = p_new_status,
         status_updated_at = now()
   where id = v_order.id;

  -- Keep item statuses mirrored in single-kitchen mode (no UI item workflow)
  update public.order_items
     set status = p_new_status,
         status_updated_at = now()
   where order_id = v_order.id
     and status <> 'cancelled';

  return public._order_payload(v_order.id, false);
end;
$$;

-- Multi-station item-level status change. One station's update only touches
-- its own item. No order-level status is derived (decision #1): orders.status
-- stays 'pending' until cancelled; item statuses are the progress signal.
create or replace function public.update_order_item_status(
  p_order_item_id uuid,
  p_expected_status text,
  p_new_status text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_order_id uuid;
  v_order record;
  v_item record;
begin
  if auth.uid() is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;

  select oi.order_id into v_order_id
    from public.order_items oi
   where oi.id = p_order_item_id;

  if v_order_id is null then
    raise exception 'ORDER_ITEM_NOT_FOUND' using errcode = 'P0002';
  end if;

  -- Lock order first, then item (consistent lock order prevents deadlocks)
  select o.* into v_order
    from public.orders o
   where o.id = v_order_id
     for update;

  select oi.* into v_item
    from public.order_items oi
   where oi.id = p_order_item_id
     for update;

  if v_item.id is null then
    raise exception 'ORDER_ITEM_NOT_FOUND' using errcode = 'P0002';
  end if;

  if not (
    public.is_platform_admin()
    or public.is_staff_for_branch(v_order.restaurant_id, v_order.branch_id, array['owner', 'manager', 'kitchen'])
  ) then
    raise exception 'FORBIDDEN: you cannot update this order item' using errcode = '42501';
  end if;

  if v_order.fulfillment_mode <> 'multi_station' then
    raise exception 'USE_ORDER_STATUS_RPC: single-kitchen orders are updated at order level' using errcode = 'P0001';
  end if;

  if v_order.status = 'cancelled' or v_item.status = 'cancelled' then
    raise exception 'ORDER_CANCELLED' using errcode = 'P0001';
  end if;

  if p_new_status is null or p_new_status not in ('pending', 'preparing', 'ready', 'collected') then
    raise exception 'INVALID_STATUS: status must be pending, preparing, ready or collected' using errcode = '22023';
  end if;

  if v_item.status = p_new_status then
    return public._order_payload(v_order.id, false);
  end if;

  if v_item.status is distinct from p_expected_status then
    raise exception 'STATUS_CONFLICT: item is currently "%s", expected "%s"', v_item.status, coalesce(p_expected_status, '') using errcode = '40001';
  end if;

  if not public._is_valid_transition(v_item.status, p_new_status) then
    raise exception 'INVALID_STATUS_TRANSITION: cannot change item from "%s" to "%s"', v_item.status, p_new_status using errcode = 'P0001';
  end if;

  update public.order_items
     set status = p_new_status,
         status_updated_at = now()
   where id = p_order_item_id;

  return public._order_payload(v_order.id, false);
end;
$$;

-- Staff cancellation (owner/manager). Allowed pending/preparing/ready;
-- forbidden once collected; idempotent once cancelled.
create or replace function public.cancel_order_staff(
  p_order_id uuid,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_order record;
  v_reason text;
begin
  if auth.uid() is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;

  select o.* into v_order
    from public.orders o
   where o.id = p_order_id
     for update;

  if v_order.id is null then
    raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002';
  end if;

  if not (
    public.is_platform_admin()
    or public.is_staff_for_branch(v_order.restaurant_id, v_order.branch_id, array['owner', 'manager'])
  ) then
    raise exception 'FORBIDDEN: you cannot cancel this order' using errcode = '42501';
  end if;

  if v_order.status = 'cancelled' then
    return public._order_payload(v_order.id, false)
           || jsonb_build_object('already_cancelled', true);
  end if;

  if v_order.status = 'collected' then
    raise exception 'ORDER_ALREADY_COLLECTED: collected orders cannot be cancelled' using errcode = 'P0001';
  end if;

  -- Multi-station completion is derived (decision #1): all items collected and
  -- none still in progress means the order is completed and cannot be cancelled.
  if v_order.fulfillment_mode = 'multi_station'
     and exists (
       select 1 from public.order_items oi
       where oi.order_id = v_order.id and oi.status = 'collected'
     )
     and not exists (
       select 1 from public.order_items oi
       where oi.order_id = v_order.id and oi.status in ('pending', 'preparing', 'ready')
     ) then
    raise exception 'ORDER_ALREADY_COLLECTED: collected orders cannot be cancelled' using errcode = 'P0001';
  end if;

  v_reason := nullif(btrim(coalesce(p_reason, '')), '');
  if v_reason is null then
    raise exception 'CANCEL_REASON_REQUIRED: a cancellation reason is required' using errcode = '22023';
  end if;
  if char_length(v_reason) > 500 then
    raise exception 'CANCEL_REASON_TOO_LONG: reason must be 500 characters or fewer' using errcode = '22023';
  end if;

  insert into public.order_cancellations (
    order_id, restaurant_id, branch_id, previous_status, reason, actor_type, actor_user_id
  ) values (
    v_order.id, v_order.restaurant_id, v_order.branch_id, v_order.status, v_reason, 'staff', auth.uid()
  );

  -- Cancel all not-yet-collected items; already-collected items stay recorded.
  update public.order_items
     set status = 'cancelled',
         status_updated_at = now()
   where order_id = v_order.id
     and status in ('pending', 'preparing', 'ready');

  update public.orders
     set status = 'cancelled',
         status_updated_at = now()
   where id = v_order.id;

  return public._order_payload(v_order.id, false)
         || jsonb_build_object('already_cancelled', false);
end;
$$;

-- Manual payment confirmation (owner/manager). One paid record per order;
-- duplicate confirmations return the existing payment without creating a row.
create or replace function public.confirm_payment(
  p_order_id uuid,
  p_method text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_order record;
  v_pay record;
begin
  if auth.uid() is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;

  if p_method is null or p_method not in ('cash', 'card', 'upi') then
    raise exception 'INVALID_PAYMENT_METHOD: method must be cash, card or upi' using errcode = '22023';
  end if;

  select o.* into v_order
    from public.orders o
   where o.id = p_order_id
     for update;

  if v_order.id is null then
    raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002';
  end if;

  if not (
    public.is_platform_admin()
    or public.is_staff_for_branch(v_order.restaurant_id, v_order.branch_id, array['owner', 'manager'])
  ) then
    raise exception 'FORBIDDEN: you cannot confirm payments for this order' using errcode = '42501';
  end if;

  if v_order.status = 'cancelled' then
    raise exception 'ORDER_CANCELLED: cancelled orders cannot be paid' using errcode = 'P0001';
  end if;

  select p.* into v_pay
    from public.payments p
   where p.order_id = v_order.id
     and p.status = 'paid';

  if v_pay.id is not null then
    return jsonb_build_object(
      'payment', jsonb_build_object(
        'id', v_pay.id, 'order_id', v_pay.order_id, 'amount', v_pay.amount,
        'method', v_pay.method, 'status', v_pay.status, 'provider', v_pay.provider,
        'recorded_by', v_pay.recorded_by, 'paid_at', v_pay.paid_at
      ),
      'already_paid', true,
      'order', public._order_payload(v_order.id, false)
    );
  end if;

  insert into public.payments (
    order_id, restaurant_id, branch_id, amount, method, status, provider, recorded_by, paid_at
  ) values (
    v_order.id, v_order.restaurant_id, v_order.branch_id, v_order.total_amount,
    p_method, 'paid', 'manual', auth.uid(), now()
  )
  returning * into v_pay;

  update public.orders
     set payment_status = 'paid',
         payment_method = p_method,
         paid_at = v_pay.paid_at
   where id = v_order.id;

  return jsonb_build_object(
    'payment', jsonb_build_object(
      'id', v_pay.id, 'order_id', v_pay.order_id, 'amount', v_pay.amount,
      'method', v_pay.method, 'status', v_pay.status, 'provider', v_pay.provider,
      'recorded_by', v_pay.recorded_by, 'paid_at', v_pay.paid_at
    ),
    'already_paid', false,
    'order', public._order_payload(v_order.id, false)
  );
end;
$$;

-- Branch open/close. Closing blocks new orders. Re-opening increments the
-- active session and inserts a fresh counter row starting at 1 (decision #3);
-- existing session counters are never reset or reused.
create or replace function public.set_branch_status(
  p_branch_id uuid,
  p_status text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_branch record;
  v_old text;
  v_old_session integer;
  v_session integer;
begin
  if auth.uid() is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;

  if p_status is null or p_status not in ('open', 'closed') then
    raise exception 'INVALID_BRANCH_STATUS: status must be open or closed' using errcode = '22023';
  end if;

  select b.id, b.restaurant_id into v_branch
    from public.branches b
   where b.id = p_branch_id;

  if v_branch.id is null then
    raise exception 'BRANCH_NOT_FOUND' using errcode = 'P0002';
  end if;

  if not (
    public.is_platform_admin()
    or public.is_staff_for_branch(v_branch.restaurant_id, p_branch_id, array['owner', 'manager'])
  ) then
    raise exception 'FORBIDDEN: you cannot change this branch status' using errcode = '42501';
  end if;

  select bs.status, bs.session
    into v_old, v_old_session
    from public.branch_status bs
   where bs.branch_id = p_branch_id
     for update;

  if v_old is null then
    raise exception 'BRANCH_STATUS_MISSING: branch has no runtime status row' using errcode = 'P0002';
  end if;

  v_session := v_old_session;

  if v_old is distinct from p_status then
    if p_status = 'open' then
      v_session := v_old_session + 1;

      update public.branch_status
         set status = 'open',
             session = v_session,
             status_changed_at = now(),
             updated_by = auth.uid()
       where branch_id = p_branch_id;

      insert into public.branch_order_counters (
        branch_id, restaurant_id, order_session, next_number
      ) values (
        p_branch_id, v_branch.restaurant_id, v_session, 1
      )
      on conflict (branch_id, order_session) do nothing;
    else
      update public.branch_status
         set status = 'closed',
             status_changed_at = now(),
             updated_by = auth.uid()
       where branch_id = p_branch_id;
    end if;
  end if;

  return jsonb_build_object(
    'branch_id', p_branch_id,
    'status', p_status,
    'is_open', (p_status = 'open'),
    'previous_status', v_old,
    'changed', (v_old is distinct from p_status),
    'sequence_reset', (v_old is distinct from p_status and p_status = 'open'),
    'session', v_session
  );
end;
$$;

-- Logged-in context for the app: user id, founder flag, active memberships.
create or replace function public.get_my_context()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'user_id', auth.uid(),
    'is_platform_admin', public.is_platform_admin(),
    'memberships', coalesce((
      select jsonb_agg(
          jsonb_build_object(
            'id', sm.id,
            'restaurant_id', sm.restaurant_id,
            'restaurant_name', r.name,
            'restaurant_slug', r.slug,
            'branch_id', sm.branch_id,
            'branch_name', b.name,
            'branch_slug', b.slug,
            'role', sm.role
          )
          order by r.name, b.name nulls first, sm.role
        )
        from public.staff_memberships sm
        join public.restaurants r on r.id = sm.restaurant_id
        left join public.branches b on b.id = sm.branch_id
       where sm.user_id = auth.uid()
         and sm.is_active
    ), '[]'::jsonb)
  );
$$;


-- ----------------------------------------------------------------------------
-- Sales reporting RPCs (owner/manager/sales; branch or restaurant scope)
-- Post-collection payment workflow: operational completion and paid-sale
-- completion are separate concepts.
--   Operational completion (derived at query time; no stored rollup):
--     single_kitchen -> orders.status = 'collected'
--     multi_station  -> at least one item is 'collected' and no item is left
--                       in pending/preparing/ready (cancelled items ignored;
--                       an all-cancelled order never completes; orders.status
--                       is ignored, so a multi-station order cancelled after
--                       partial collection still counts as operationally
--                       completed)
--   Completed paid sale -> operational completion AND payment_status = 'paid'
--                          AND orders.status <> 'cancelled'. Cancelled orders
--                          never count as completed paid sales or revenue.
-- Paid revenue/items/hour metrics come from completed paid sales only.
-- Completed-but-unpaid orders are reported separately (unpaid_collected_*)
-- and excluded from paid revenue.
-- ----------------------------------------------------------------------------
create or replace function public._sales_context(
  p_restaurant_id uuid,
  p_branch_id uuid,
  p_from_date date,
  p_to_date date
)
returns text
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_tz text;
begin
  if auth.uid() is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;

  if p_restaurant_id is null or p_from_date is null or p_to_date is null then
    raise exception 'INVALID_ARGUMENTS: restaurant and date range are required' using errcode = '22023';
  end if;

  if p_to_date < p_from_date then
    raise exception 'INVALID_DATE_RANGE: end date must be on or after start date' using errcode = '22023';
  end if;

  if (p_to_date - p_from_date) > 3660 then
    raise exception 'DATE_RANGE_TOO_LARGE: maximum range is 10 years' using errcode = '22023';
  end if;

  if p_branch_id is not null then
    if not exists (
      select 1 from public.branches b
      where b.id = p_branch_id and b.restaurant_id = p_restaurant_id
    ) then
      raise exception 'BRANCH_NOT_FOUND' using errcode = 'P0002';
    end if;

    if not (
      public.is_platform_admin()
      or public.is_staff_for_branch(p_restaurant_id, p_branch_id, array['owner', 'manager', 'sales'])
    ) then
      raise exception 'FORBIDDEN: you cannot view sales for this branch' using errcode = '42501';
    end if;
  else
    if not (
      public.is_platform_admin()
      or public.is_restaurant_wide_staff(p_restaurant_id, array['owner', 'manager', 'sales'])
    ) then
      raise exception 'FORBIDDEN: you cannot view restaurant-wide sales' using errcode = '42501';
    end if;
  end if;

  select r.timezone into v_tz
    from public.restaurants r
   where r.id = p_restaurant_id;

  if v_tz is null then
    raise exception 'RESTAURANT_NOT_FOUND' using errcode = 'P0002';
  end if;

  return v_tz;
end;
$$;

create or replace function public.get_sales_summary(
  p_restaurant_id uuid,
  p_branch_id uuid,
  p_from_date date,
  p_to_date date
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_tz text;
  v_from_ts timestamptz;
  v_to_ts timestamptz;
  v_result jsonb;
begin
  v_tz := public._sales_context(p_restaurant_id, p_branch_id, p_from_date, p_to_date);
  v_from_ts := (p_from_date::timestamp at time zone v_tz);
  v_to_ts := ((p_to_date + 1)::timestamp at time zone v_tz);

  with operationally_completed as (
    select o.id, o.order_type, o.total_amount, o.created_at,
           o.payment_status, o.status as order_status
      from public.orders o
     where o.restaurant_id = p_restaurant_id
       and (p_branch_id is null or o.branch_id = p_branch_id)
       and o.created_at >= v_from_ts
       and o.created_at < v_to_ts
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
  ),
  -- Completed paid sale: operationally completed AND paid AND order not cancelled.
  paid as (
    select c.id, c.order_type, c.total_amount, c.created_at
      from operationally_completed c
     where c.payment_status = 'paid'
       and c.order_status <> 'cancelled'
  ),
  -- Operationally completed but unpaid: operational reporting only.
  unpaid_collected as (
    select c.id, c.total_amount
      from operationally_completed c
     where c.payment_status = 'unpaid'
  ),
  cancelled as (
    select o.id
      from public.orders o
     where o.restaurant_id = p_restaurant_id
       and (p_branch_id is null or o.branch_id = p_branch_id)
       and o.status = 'cancelled'
       and o.created_at >= v_from_ts
       and o.created_at < v_to_ts
  ),
  paid_items as (
    select oi.menu_item_name, oi.quantity, oi.line_total, oi.order_id
      from public.order_items oi
      join paid p on p.id = oi.order_id
     where oi.status <> 'cancelled'
  ),
  item_counts as (
    select i.menu_item_name,
           sum(i.quantity)::integer as quantity_sold,
           sum(i.line_total)::numeric(12, 2) as revenue,
           count(distinct i.order_id)::integer as order_count
      from paid_items i
     group by i.menu_item_name
  ),
  by_hour as (
    select extract(hour from (p.created_at at time zone v_tz))::integer as hour,
           count(*)::integer as order_count,
           sum(p.total_amount)::numeric(12, 2) as revenue
      from paid p
     group by 1
  ),
  totals as (
    select coalesce(sum(p.total_amount), 0)::numeric(12, 2) as revenue,
           count(*)::integer as order_count,
           count(*) filter (where p.order_type = 'dine_in')::integer as dine_in_count,
           count(*) filter (where p.order_type = 'take_away')::integer as take_away_count
      from paid p
  )
  select jsonb_build_object(
      'restaurant_id', p_restaurant_id,
      'branch_id', p_branch_id,
      'from_date', p_from_date,
      'to_date', p_to_date,
      'timezone', v_tz,
      'currency', (select r.currency from public.restaurants r where r.id = p_restaurant_id),
      'paid_revenue', t.revenue,
      'paid_order_count', t.order_count,
      'average_order_value',
        case when t.order_count > 0 then round(t.revenue / t.order_count, 2) else 0 end,
      'dine_in_count', t.dine_in_count,
      'take_away_count', t.take_away_count,
      'items_sold', coalesce((select sum(i.quantity)::integer from paid_items i), 0),
      'unpaid_collected_count', (select count(*)::integer from unpaid_collected),
      'unpaid_collected_amount',
        coalesce((select sum(u.total_amount)::numeric(12, 2) from unpaid_collected u), 0),
      'cancelled_count', (select count(*)::integer from cancelled),
      'most_sold_item', (
        select ic.menu_item_name
          from item_counts ic
         order by ic.quantity_sold desc, ic.menu_item_name
         limit 1
      ),
      'item_counts', coalesce((
        select jsonb_agg(
            jsonb_build_object(
              'menu_item_name', ic.menu_item_name,
              'quantity_sold', ic.quantity_sold,
              'revenue', ic.revenue,
              'order_count', ic.order_count
            )
            order by ic.quantity_sold desc, ic.menu_item_name
          )
          from item_counts ic
      ), '[]'::jsonb),
      'orders_by_hour', coalesce((
        select jsonb_agg(
            jsonb_build_object(
              'hour', bh.hour,
              'order_count', bh.order_count,
              'revenue', bh.revenue
            )
            order by bh.hour
          )
          from by_hour bh
      ), '[]'::jsonb)
    )
    into v_result
    from totals t;

  return v_result;
end;
$$;

create or replace function public.get_sales_orders(
  p_restaurant_id uuid,
  p_branch_id uuid,
  p_from_date date,
  p_to_date date,
  p_limit integer default 200,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_tz text;
  v_from_ts timestamptz;
  v_to_ts timestamptz;
  v_limit integer;
  v_offset integer;
  v_total integer;
  v_orders jsonb;
begin
  v_tz := public._sales_context(p_restaurant_id, p_branch_id, p_from_date, p_to_date);
  v_from_ts := (p_from_date::timestamp at time zone v_tz);
  v_to_ts := ((p_to_date + 1)::timestamp at time zone v_tz);
  v_limit := least(greatest(coalesce(p_limit, 200), 1), 5000);
  v_offset := greatest(coalesce(p_offset, 0), 0);

  select count(*)::integer into v_total
    from public.orders o
   where o.restaurant_id = p_restaurant_id
     and (p_branch_id is null or o.branch_id = p_branch_id)
     and o.payment_status = 'paid'
     and o.status <> 'cancelled'
     and o.created_at >= v_from_ts
     and o.created_at < v_to_ts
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
     );

  select coalesce(
      jsonb_agg(
        jsonb_build_object(
          'id', x.id,
          'order_number', x.order_number::text,
          'order_type', x.order_type,
          'total_amount', x.total_amount,
          'payment_method', x.payment_method,
          'paid_at', x.paid_at,
          'created_at', x.created_at,
          'restaurant_id', x.restaurant_id,
          'branch_id', x.branch_id,
          'branch_name', x.branch_name,
          'customer_name', x.customer_name,
          'items', x.items
        )
        order by x.created_at desc, x.id
      ),
      '[]'::jsonb
    )
    into v_orders
    from (
      select o.id,
             o.order_number,
             o.order_type,
             o.total_amount,
             o.payment_method,
             o.paid_at,
             o.created_at,
             o.restaurant_id,
             o.branch_id,
             b.name as branch_name,
             o.customer_name,
             coalesce((
               select jsonb_agg(
                   jsonb_build_object(
                     'id', oi.id,
                     'menu_item_name', oi.menu_item_name,
                     'category_name', oi.category_name,
                     'quantity', oi.quantity,
                     'unit_price', oi.unit_price,
                     'line_total', oi.line_total,
                     'customizations', oi.customizations,
                     'notes', oi.notes,
                     'status', oi.status
                   )
                   order by oi.line_no
                 )
                 from public.order_items oi
                where oi.order_id = o.id
                  and oi.status <> 'cancelled'
             ), '[]'::jsonb) as items
        from public.orders o
        join public.branches b on b.id = o.branch_id
       where o.restaurant_id = p_restaurant_id
         and (p_branch_id is null or o.branch_id = p_branch_id)
         and o.payment_status = 'paid'
         and o.status <> 'cancelled'
         and o.created_at >= v_from_ts
         and o.created_at < v_to_ts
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
       order by o.created_at desc, o.id
       limit v_limit
      offset v_offset
    ) x;

  return jsonb_build_object(
    'total_count', v_total,
    'limit', v_limit,
    'offset', v_offset,
    'orders', v_orders
  );
end;
$$;


-- ----------------------------------------------------------------------------
-- Function privileges (explicit; default PUBLIC execute revoked)
-- ----------------------------------------------------------------------------
revoke execute on function public._safe_uuid(text) from public, anon, authenticated;
revoke execute on function public._is_valid_transition(text, text) from public, anon, authenticated;
revoke execute on function public._resolve_station(uuid, uuid, uuid) from public, anon, authenticated;
revoke execute on function public._order_payload(uuid, boolean) from public, anon, authenticated;
revoke execute on function public._place_order_core(uuid, text, text, text, jsonb, text, text, text, text, uuid) from public, anon, authenticated;
revoke execute on function public._sales_context(uuid, uuid, date, date) from public, anon, authenticated;

-- Public customer RPCs: anon + authenticated (decision #7). The service-role
-- key is never required client-side; validation and token checks live inside.
revoke execute on function public.place_order(uuid, text, text, text, jsonb, text, text, text) from public, anon, authenticated, service_role;
revoke execute on function public.get_public_branch(text, text) from public, anon, authenticated, service_role;
revoke execute on function public.get_public_menu(text, text) from public, anon, authenticated, service_role;
revoke execute on function public.get_order_tracking(text, text, integer, text) from public, anon, authenticated, service_role;
revoke execute on function public.cancel_order_customer(text, text, integer, text, text) from public, anon, authenticated, service_role;

grant execute on function public.place_order(uuid, text, text, text, jsonb, text, text, text) to anon, authenticated;
grant execute on function public.get_public_branch(text, text) to anon, authenticated;
grant execute on function public.get_public_menu(text, text) to anon, authenticated;
grant execute on function public.get_order_tracking(text, text, integer, text) to anon, authenticated;
grant execute on function public.cancel_order_customer(text, text, integer, text, text) to anon, authenticated;

-- Staff RPCs: authenticated only (auth.uid() enforced inside each function)
revoke execute on function public.place_order_staff(uuid, text, text, jsonb, text, text, text) from public, anon, authenticated;
revoke execute on function public.update_order_status(uuid, text, text) from public, anon, authenticated;
revoke execute on function public.update_order_item_status(uuid, text, text) from public, anon, authenticated;
revoke execute on function public.cancel_order_staff(uuid, text) from public, anon, authenticated;
revoke execute on function public.confirm_payment(uuid, text) from public, anon, authenticated;
revoke execute on function public.set_branch_status(uuid, text) from public, anon, authenticated;
revoke execute on function public.get_my_context() from public, anon, authenticated;
revoke execute on function public.get_sales_summary(uuid, uuid, date, date) from public, anon, authenticated;
revoke execute on function public.get_sales_orders(uuid, uuid, date, date, integer, integer) from public, anon, authenticated;

grant execute on function public.place_order_staff(uuid, text, text, jsonb, text, text, text) to authenticated;
grant execute on function public.update_order_status(uuid, text, text) to authenticated;
grant execute on function public.update_order_item_status(uuid, text, text) to authenticated;
grant execute on function public.cancel_order_staff(uuid, text) to authenticated;
grant execute on function public.confirm_payment(uuid, text) to authenticated;
grant execute on function public.set_branch_status(uuid, text) to authenticated;
grant execute on function public.get_my_context() to authenticated;
grant execute on function public.get_sales_summary(uuid, uuid, date, date) to authenticated;
grant execute on function public.get_sales_orders(uuid, uuid, date, date, integer, integer) to authenticated;
