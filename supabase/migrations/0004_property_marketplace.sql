-- =============================================================================
-- MIGRATION 0004: Property Marketplace, Requests & Partner Operations
-- Status: AUTHORITATIVE — Execute step 4 of 8 in supabase/migrations/
-- Monetary note: All prices, budgets, and rent amounts are stored as exact
--   whole-unit BIGINT integers (no floating-point types).
-- =============================================================================

-- 1. Property Categories Lookup + Canonical Seed
create table if not exists public.property_categories (
  slug text primary key check (slug in ('apartments', 'shortlets', 'offices', 'shops')),
  label text not null,
  default_duration text not null check (default_duration in ('per annum', 'per night', 'per month'))
);

insert into public.property_categories (slug, label, default_duration)
values
  ('apartments', 'Apartments', 'per annum'),
  ('shortlets', 'Shortlets', 'per night'),
  ('offices', 'Offices', 'per annum'),
  ('shops', 'Shops', 'per annum')
on conflict (slug) do update
set
  label = excluded.label,
  default_duration = excluded.default_duration;

-- 2. Property Listings (5–10 verified photos, concise non-filler text bounds, admin approval)
create table if not exists public.property_listings (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references public.profiles(id) on delete cascade,
  reference_id text not null unique,
  title text not null,
  category text not null references public.property_categories(slug),
  property_type text not null,
  description text not null,
  state text not null,
  city text not null,
  neighbourhood text not null,
  address_description text not null,
  latitude numeric(9,6),
  longitude numeric(9,6),
  price_naira bigint not null check (price_naira >= 1000 and price_naira <= 5000000000),
  duration text not null check (duration in ('per annum', 'per night', 'per month')),
  availability text not null default 'Available'
    check (availability in ('Available', 'Rented', 'Unavailable')),
  verified_by_syntonia boolean not null default false,
  bedrooms integer not null default 1 check (bedrooms between 0 and 50),
  bathrooms integer not null default 1 check (bathrooms between 0 and 50),
  toilets integer not null default 1 check (toilets between 0 and 50),
  parking_spaces integer not null default 0 check (parking_spaces between 0 and 100),
  furnishing text not null default 'Unfurnished'
    check (furnishing in ('Furnished', 'Semi-Furnished', 'Unfurnished')),
  electricity_info text not null default 'Prepaid meter',
  water_supply text not null default 'Treated borehole',
  security_info text not null default 'Gated estate security',
  facilities text[] not null default '{}',
  additional_info text,
  images jsonb not null default '[]'::jsonb,
  featured boolean not null default false,
  partner_role_label text not null
    check (partner_role_label in ('Landlord', 'Direct Caretaker', 'Direct Agent')),
  approval_status text not null default 'Pending Admin Review'
    check (approval_status in ('Pending Admin Review', 'Approved', 'Rejected', 'Suspended')),
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint listing_title_length check (char_length(btrim(title)) between 8 and 180),
  constraint listing_title_min_words check (public.syntonia_word_count(title) >= 2),
  constraint listing_description_length check (char_length(btrim(description)) between 30 and 3500),
  constraint listing_address_length check (char_length(btrim(address_description)) between 5 and 260),
  constraint listing_images_count check (
    jsonb_typeof(images) = 'array' and jsonb_array_length(images) between 5 and 10
  )
);

create index if not exists idx_property_listings_public_browse
  on public.property_listings (approval_status, availability, state, city, category, created_at desc);

create index if not exists idx_property_listings_partner
  on public.property_listings (partner_id, created_at desc);

create index if not exists idx_property_listings_category
  on public.property_listings (category, approval_status);

create index if not exists idx_property_listings_search_trgm
  on public.property_listings using gin ((title || ' ' || neighbourhood || ' ' || city || ' ' || state) gin_trgm_ops);

drop trigger if exists trg_property_listings_updated_at on public.property_listings;
create trigger trg_property_listings_updated_at
  before update on public.property_listings
  for each row execute function public.set_updated_at();

-- Prevent partners from self-approving listings or modifying partner_id / verified flags
create or replace function public.guard_listing_approval_fields()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user not in ('postgres', 'supabase_admin') and not public.is_admin() then
    if tg_op = 'INSERT' then
      new.approval_status := 'Pending Admin Review';
      new.verified_by_syntonia := false;
      new.featured := false;
      new.reviewed_by := null;
      new.reviewed_at := null;
    elsif tg_op = 'UPDATE' then
      new.partner_id := old.partner_id;
      new.approval_status := old.approval_status;
      new.verified_by_syntonia := old.verified_by_syntonia;
      new.featured := old.featured;
      new.reviewed_by := old.reviewed_by;
      new.reviewed_at := old.reviewed_at;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_listing_approval_fields on public.property_listings;
create trigger trg_guard_listing_approval_fields
  before insert or update on public.property_listings
  for each row execute function public.guard_listing_approval_fields();

-- 3. Saved / Bookmarked Properties
create table if not exists public.saved_properties (
  user_id uuid not null references public.profiles(id) on delete cascade,
  property_id uuid not null references public.property_listings(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, property_id)
);

create index if not exists idx_saved_properties_user
  on public.saved_properties (user_id, created_at desc);

create index if not exists idx_saved_properties_property
  on public.saved_properties (property_id);

-- 4. Property Requests (Private requester contact info protected by RLS + sanitized RPC for partners)
create table if not exists public.property_requests (
  id uuid primary key default gen_random_uuid(),
  reference_id text not null unique,
  requester_id uuid not null references public.profiles(id) on delete cascade,
  requester_email text not null,
  requester_phone text not null,
  preferred_contact_method text not null default 'Through my Syntonía account'
    check (preferred_contact_method in ('Through my Syntonía account', 'Phone call', 'WhatsApp')),
  property_type text not null
    check (property_type in ('Apartment', 'Shortlet', 'Office', 'Shop', 'Other')),
  preferred_state text not null,
  preferred_city text not null,
  preferred_area text not null,
  preferred_streets_or_landmarks text,
  budget_min bigint not null check (budget_min >= 0),
  budget_max bigint not null check (budget_max >= budget_min and budget_max > 0),
  currency text not null default 'NGN' check (currency in ('NGN', 'USD', 'GBP')),
  payment_period text not null default 'yearly'
    check (payment_period in ('yearly', 'monthly', 'daily', 'other')),
  specifications jsonb not null default '{}'::jsonb,
  additional_requirements text not null default '',
  status text not null default 'New Request'
    check (status in ('New Request','Sourcing in Progress','Property Found','Contacted','Fulfilled','Closed','Cancelled')),
  notified_partner_ids uuid[] not null default '{}',
  failed_partner_ids uuid[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_property_requests_requester
  on public.property_requests (requester_id, created_at desc);

create index if not exists idx_property_requests_status_location
  on public.property_requests (status, preferred_state, preferred_city, created_at desc);

drop trigger if exists trg_property_requests_updated_at on public.property_requests;
create trigger trg_property_requests_updated_at
  before update on public.property_requests
  for each row execute function public.set_updated_at();

create or replace function public.guard_property_request_update()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user not in ('postgres', 'supabase_admin')
    and current_setting('syntonia.internal_trigger', true) <> '1'
    and not public.is_admin() then
    if old.status in ('Fulfilled', 'Closed') then
      raise exception 'Completed or closed property requests cannot be modified';
    end if;
    new.requester_id := old.requester_id;
    new.reference_id := old.reference_id;
    new.notified_partner_ids := old.notified_partner_ids;
    new.failed_partner_ids := old.failed_partner_ids;
    new.status := 'Cancelled';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_property_request_update on public.property_requests;
create trigger trg_guard_property_request_update
  before update on public.property_requests
  for each row execute function public.guard_property_request_update();

-- Partner responses to property requests
create table if not exists public.property_request_responses (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.property_requests(id) on delete cascade,
  partner_id uuid not null references public.profiles(id) on delete cascade,
  partner_role text not null
    check (partner_role in ('Landlord', 'Direct Caretaker', 'Direct Agent')),
  submission_mode text not null check (submission_mode in ('existing-listing', 'new-property')),
  existing_listing_id uuid references public.property_listings(id) on delete set null,
  property_title text not null,
  property_category text not null references public.property_categories(slug),
  state text not null,
  city text not null,
  neighbourhood text not null,
  price_naira bigint not null check (price_naira >= 1000),
  duration text not null check (duration in ('per annum', 'per night', 'per month')),
  description text not null,
  notes_to_admin text,
  images jsonb not null default '[]'::jsonb,
  forwarded_to_requester boolean not null default false,
  created_at timestamptz not null default now(),
  constraint req_resp_title_length check (char_length(btrim(property_title)) between 8 and 180),
  constraint req_resp_desc_length check (char_length(btrim(description)) between 30 and 3500),
  constraint req_resp_images_count check (
    jsonb_typeof(images) = 'array' and jsonb_array_length(images) between 1 and 10
  )
);

create index if not exists idx_property_request_responses_request
  on public.property_request_responses (request_id, created_at desc);

create index if not exists idx_property_request_responses_partner
  on public.property_request_responses (partner_id, created_at desc);

create unique index if not exists idx_unique_partner_existing_listing_response
  on public.property_request_responses (request_id, partner_id, existing_listing_id)
  where existing_listing_id is not null;

create index if not exists idx_property_request_responses_listing
  on public.property_request_responses (existing_listing_id)
  where existing_listing_id is not null;

-- SECURITY DEFINER allows approved partners to validate request status & listing ownership without opening SELECT on property_requests
create or replace function public.validate_property_request_response()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_req_status text;
  v_requester_id uuid;
  v_listing_owner uuid;
begin
  select status, requester_id into v_req_status, v_requester_id
  from public.property_requests
  where id = new.request_id;

  if v_req_status is null or v_req_status in ('Cancelled', 'Closed', 'Fulfilled') then
    raise exception 'Cannot submit a match for an inactive property request';
  end if;

  if v_requester_id = new.partner_id then
    raise exception 'Partners cannot submit a property match to their own request';
  end if;

  if new.submission_mode = 'existing-listing' then
    if new.existing_listing_id is null then
      raise exception 'existing_listing_id is required when submission_mode is existing-listing';
    end if;

    select partner_id into v_listing_owner
    from public.property_listings
    where id = new.existing_listing_id;

    if v_listing_owner is null or v_listing_owner <> new.partner_id then
      raise exception 'Partners can only reference their own existing property listings';
    end if;
  end if;

  if current_user not in ('postgres', 'supabase_admin') and not public.is_admin() then
    new.forwarded_to_requester := false;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_validate_property_request_response on public.property_request_responses;
create trigger trg_validate_property_request_response
  before insert or update on public.property_request_responses
  for each row execute function public.validate_property_request_response();

create table if not exists public.property_request_updates (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.property_requests(id) on delete cascade,
  author_id uuid references public.profiles(id) on delete set null,
  author_label text not null,
  message text not null,
  status_snapshot text,
  forwarded_response_id uuid references public.property_request_responses(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_property_request_updates_req
  on public.property_request_updates (request_id, created_at asc);

-- Sanitized partner discovery RPC (hides requester_id, email, phone, and preferred_contact_method)
create or replace function public.get_partner_open_property_requests()
returns table (
  id uuid,
  reference_id text,
  property_type text,
  preferred_state text,
  preferred_city text,
  preferred_area text,
  preferred_streets_or_landmarks text,
  budget_min bigint,
  budget_max bigint,
  currency text,
  payment_period text,
  specifications jsonb,
  additional_requirements text,
  status text,
  match_priority text,
  has_partner_responded boolean,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  with partner_ctx as (
    select
      pa.state as app_state
    from public.partner_applications pa
    where pa.user_id = auth.uid()
      and pa.status = 'Approved'
    limit 1
  )
  select
    r.id,
    r.reference_id,
    r.property_type,
    r.preferred_state,
    r.preferred_city,
    r.preferred_area,
    r.preferred_streets_or_landmarks,
    r.budget_min,
    r.budget_max,
    r.currency,
    r.payment_period,
    r.specifications,
    r.additional_requirements,
    r.status,
    case
      when exists (
        select 1 from partner_ctx pc
        where lower(trim(pc.app_state)) = lower(trim(r.preferred_state))
      )
      or exists (
        select 1 from public.property_listings pl
        where pl.partner_id = auth.uid()
          and pl.approval_status = 'Approved'
          and lower(trim(pl.state)) = lower(trim(r.preferred_state))
      )
      then 'Matched'
      else 'General'
    end as match_priority,
    exists (
      select 1 from public.property_request_responses prr
      where prr.request_id = r.id and prr.partner_id = auth.uid()
    ) as has_partner_responded,
    r.created_at
  from public.property_requests r
  where public.is_approved_partner()
    and r.requester_id <> auth.uid()
    and r.status not in ('Cancelled', 'Closed', 'Fulfilled')
  order by
    case
      when exists (
        select 1 from partner_ctx pc
        where lower(trim(pc.app_state)) = lower(trim(r.preferred_state))
      )
      or exists (
        select 1 from public.property_listings pl
        where pl.partner_id = auth.uid()
          and pl.approval_status = 'Approved'
          and lower(trim(pl.state)) = lower(trim(r.preferred_state))
      )
      then 0 else 1
    end asc,
    r.created_at desc;
$$;

revoke all on function public.get_partner_open_property_requests() from public, anon;
grant execute on function public.get_partner_open_property_requests() to authenticated;

-- 5. Partner Workspace Operational Tables (Enquiries, Rent Records, Maintenance)
create table if not exists public.partner_enquiries (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references public.profiles(id) on delete restrict,
  property_id uuid not null references public.property_listings(id) on delete restrict,
  requester_id uuid references public.profiles(id) on delete set null,
  prospect_name text not null,
  channel text not null default 'Syntonía Official Desk',
  message text not null default '',
  preferred_inspection_date date,
  status text not null default 'Awaiting Response'
    check (status in ('Inspection Scheduled', 'Availability Confirmed', 'Awaiting Response', 'Closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_partner_enquiries_partner
  on public.partner_enquiries (partner_id, created_at desc);

create index if not exists idx_partner_enquiries_property
  on public.partner_enquiries (property_id, created_at desc);

create index if not exists idx_partner_enquiries_requester
  on public.partner_enquiries (requester_id, created_at desc);

drop trigger if exists trg_partner_enquiries_updated_at on public.partner_enquiries;
create trigger trg_partner_enquiries_updated_at
  before update on public.partner_enquiries
  for each row execute function public.set_updated_at();

-- Authenticated users submit enquiries without needing direct partner_id lookup or phone exposure
create or replace function public.submit_property_enquiry(
  p_property_id uuid,
  p_channel text default 'Syntonía Official Desk',
  p_message text default '',
  p_preferred_inspection_date date default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_partner_id uuid;
  v_prospect_name text;
  v_enquiry_id uuid;
begin
  if v_user_id is null or not public.is_active_user() then
    raise exception 'Active authenticated session required';
  end if;

  select partner_id into v_partner_id
  from public.property_listings
  where id = p_property_id
    and approval_status = 'Approved';

  if v_partner_id is null then
    raise exception 'Property listing not found or not available for enquiry';
  end if;

  if v_partner_id = v_user_id then
    raise exception 'Partners cannot submit tenant enquiries on their own listing';
  end if;

  select full_name into v_prospect_name
  from public.profiles
  where id = v_user_id;

  insert into public.partner_enquiries (
    partner_id, property_id, requester_id, prospect_name,
    channel, message, preferred_inspection_date, status
  ) values (
    v_partner_id,
    p_property_id,
    v_user_id,
    coalesce(v_prospect_name, 'Syntonía Member'),
    coalesce(nullif(btrim(p_channel), ''), 'Syntonía Official Desk'),
    left(coalesce(btrim(p_message), ''), 1000),
    p_preferred_inspection_date,
    'Awaiting Response'
  )
  returning id into v_enquiry_id;

  return v_enquiry_id;
end;
$$;

revoke all on function public.submit_property_enquiry(uuid,text,text,date) from public, anon;
grant execute on function public.submit_property_enquiry(uuid,text,text,date) to authenticated;

create table if not exists public.partner_rent_records (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references public.profiles(id) on delete restrict,
  property_id uuid not null references public.property_listings(id) on delete restrict,
  tenant_id uuid references public.profiles(id) on delete set null,
  tenant_name text not null,
  -- Exact whole-unit Naira amount (100 kobo = 1 Naira; zero floating-point types)
  amount_naira bigint not null check (amount_naira >= 1000),
  due_date date not null,
  status text not null default 'Awaiting Remittance'
    check (status in ('Settled via Syntonía', 'Awaiting Remittance', 'Overdue')),
  receipt_no text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_partner_rent_records_partner
  on public.partner_rent_records (partner_id, due_date desc);

create index if not exists idx_partner_rent_records_tenant
  on public.partner_rent_records (tenant_id, due_date desc);

create index if not exists idx_partner_rent_records_property
  on public.partner_rent_records (property_id);

drop trigger if exists trg_partner_rent_records_updated_at on public.partner_rent_records;
create trigger trg_partner_rent_records_updated_at
  before update on public.partner_rent_records
  for each row execute function public.set_updated_at();

create table if not exists public.partner_maintenance_items (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references public.profiles(id) on delete restrict,
  property_id uuid not null references public.property_listings(id) on delete restrict,
  reported_by_user_id uuid references public.profiles(id) on delete set null,
  reported_by_label text not null,
  issue text not null,
  priority text not null default 'Standard' check (priority in ('Standard', 'Urgent')),
  status text not null default 'Open' check (status in ('Open', 'Technician Assigned', 'Completed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_partner_maintenance_partner
  on public.partner_maintenance_items (partner_id, status, created_at desc);

create index if not exists idx_partner_maintenance_property
  on public.partner_maintenance_items (property_id);

create index if not exists idx_partner_maintenance_reporter
  on public.partner_maintenance_items (reported_by_user_id)
  where reported_by_user_id is not null;

drop trigger if exists trg_partner_maintenance_items_updated_at on public.partner_maintenance_items;
create trigger trg_partner_maintenance_items_updated_at
  before update on public.partner_maintenance_items
  for each row execute function public.set_updated_at();

-- Ensure partners cannot reassign enquiry/rent/maintenance foreign ownership after creation
create or replace function public.guard_partner_operational_updates()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user not in ('postgres', 'supabase_admin') and not public.is_admin() then
    new.partner_id := old.partner_id;
    new.property_id := old.property_id;
    if tg_table_name = 'partner_enquiries' then
      new.requester_id := old.requester_id;
    elsif tg_table_name = 'partner_maintenance_items' then
      new.reported_by_user_id := old.reported_by_user_id;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_partner_enquiries_update on public.partner_enquiries;
create trigger trg_guard_partner_enquiries_update
  before update on public.partner_enquiries
  for each row execute function public.guard_partner_operational_updates();

drop trigger if exists trg_guard_partner_rent_update on public.partner_rent_records;
create trigger trg_guard_partner_rent_update
  before update on public.partner_rent_records
  for each row execute function public.guard_partner_operational_updates();

drop trigger if exists trg_guard_partner_maintenance_update on public.partner_maintenance_items;
create trigger trg_guard_partner_maintenance_update
  before update on public.partner_maintenance_items
  for each row execute function public.guard_partner_operational_updates();
