-- =============================================================================
-- MIGRATION 0002: Users, Private PII, Interests, Follows & Partner Applications
-- Status: AUTHORITATIVE — Execute step 2 of 8 in supabase/migrations/
-- =============================================================================

-- 1. Public-facing profile table (no sensitive contact PII stored here)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  username text,
  initials text not null default '',
  bio text not null default '',
  state text not null default 'Lagos',
  city text not null default '',
  avatar_url text,
  account_type text not null default 'tenant'
    check (account_type in ('tenant', 'partner', 'admin')),
  account_status text not null default 'active'
    check (account_status in ('active', 'suspended', 'banned')),
  status_reason text,
  suspended_until timestamptz,
  is_official boolean not null default false,
  age_verified boolean not null default false,
  age_verified_at timestamptz,
  -- Non-monetary reputation & social standing score (fine-grained, unbounded upward)
  pulse_score numeric(14,4) not null default 100.0000
    check (pulse_score >= 0),
  followers_count integer not null default 0 check (followers_count >= 0),
  following_count integer not null default 0 check (following_count >= 0),
  roommate_search_active boolean not null default false,
  show_liked_posts_publicly boolean not null default false,
  onboarding_step text not null default 'dob'
    check (onboarding_step in ('dob', 'username', 'avatar', 'interests', 'community', 'completed')),
  onboarding_completed boolean not null default false,
  auth_provider text not null default 'email'
    check (auth_provider in ('email', 'google')),
  joined_date date not null default current_date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_full_name_length check (char_length(btrim(full_name)) between 2 and 120),
  constraint profiles_bio_length check (char_length(bio) <= 500),
  constraint profiles_banned_no_expiry check (
    account_status <> 'banned' or suspended_until is null
  ),
  constraint profiles_username_format check (
    username is null or (
      username ~ '^[a-z0-9_]{3,24}$'
      and lower(username) not in (
        'admin','administrator','syntonia','syntonia_official','support',
        'help','official','staff','moderator','security','null','undefined'
      )
    )
  ),
  constraint profiles_onboarding_requires_age check (
    onboarding_completed = false or age_verified = true
  ),
  constraint profiles_onboarding_requires_username check (
    onboarding_completed = false or username is not null
  )
);

create unique index if not exists idx_profiles_username_lower
  on public.profiles (lower(username))
  where username is not null;

create index if not exists idx_profiles_account_type_state
  on public.profiles (account_type, account_status, state);

create index if not exists idx_profiles_suspended_until
  on public.profiles (suspended_until)
  where account_status = 'suspended' and suspended_until is not null;

create index if not exists idx_profiles_pulse_rank
  on public.profiles (pulse_score desc, followers_count desc)
  where account_status = 'active' and age_verified = true;

create index if not exists idx_profiles_search_trgm
  on public.profiles using gin ((coalesce(full_name, '') || ' ' || coalesce(username, '')) gin_trgm_ops);

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- 2. Private user PII table (email, phone, DOB, promo code) — strict owner/admin RLS
create table if not exists public.user_private_details (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  email text,
  phone text,
  dob date,
  promo_code_used text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint user_private_min_age check (
    dob is null or (
      dob >= date '1900-01-01'
      and dob <= (current_date - interval '18 years')::date
    )
  )
);

create unique index if not exists idx_user_private_email_lower
  on public.user_private_details (lower(email))
  where email is not null and btrim(email) <> '';

create unique index if not exists idx_user_private_phone_unique
  on public.user_private_details (phone)
  where phone is not null and btrim(phone) <> '';

drop trigger if exists trg_user_private_updated_at on public.user_private_details;
create trigger trg_user_private_updated_at
  before update on public.user_private_details
  for each row execute function public.set_updated_at();

-- Prevent tampering/clearing verified DOB & enforce 18+ eligibility on user_private_details
create or replace function public.guard_user_private_details()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.dob is not null then
    if new.dob < date '1900-01-01' or new.dob > (current_date - interval '18 years')::date then
      raise exception 'Syntonía is strictly an 18+ platform. Provide a valid date of birth.';
    end if;
  end if;

  if tg_op = 'UPDATE' and current_user not in ('postgres', 'supabase_admin') and not public.is_admin() then
    new.user_id := old.user_id;
    if old.dob is not null and new.dob is null then
      raise exception 'Verified date of birth cannot be removed';
    end if;
    if old.dob is not null and new.dob is distinct from old.dob then
      raise exception 'Verified date of birth cannot be modified directly; contact Syntonía Support';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_user_private_details on public.user_private_details;
create trigger trg_guard_user_private_details
  before insert or update on public.user_private_details
  for each row execute function public.guard_user_private_details();

-- Automatically sync verified 18+ DOB onto profiles.age_verified
create or replace function public.sync_user_age_verification()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.dob is not null
    and new.dob >= date '1900-01-01'
    and new.dob <= (current_date - interval '18 years')::date then
    perform set_config('syntonia.age_sync', '1', true);
    update public.profiles
    set age_verified = true,
        age_verified_at = coalesce(age_verified_at, now()),
        onboarding_step = case when onboarding_step = 'dob' then 'username' else onboarding_step end
    where id = new.user_id;
    perform set_config('syntonia.age_sync', '0', true);
  elsif current_user in ('postgres', 'supabase_admin') or public.is_admin() then
    if new.dob is null and (tg_op = 'INSERT' or old.dob is not null) then
      perform set_config('syntonia.age_sync', '1', true);
      update public.profiles
      set age_verified = false,
          age_verified_at = null,
          onboarding_completed = false,
          onboarding_step = 'dob'
      where id = new.user_id;
      perform set_config('syntonia.age_sync', '0', true);
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_sync_user_age_verification on public.user_private_details;
create trigger trg_sync_user_age_verification
  after insert or update of dob on public.user_private_details
  for each row execute function public.sync_user_age_verification();

-- 3. Interest Topics & User Interests (Onboarding Step 3 & Discovery personalisation)
create table if not exists public.interest_topics (
  id text primary key,
  label text not null unique,
  icon_key text not null,
  sort_order integer not null default 0,
  is_active boolean not null default true
);

-- Seed canonical interest topics from onboarding flow
insert into public.interest_topics (id, label, icon_key, sort_order, is_active)
values
  ('real-estate', 'Real Estate', 'real-estate', 1, true),
  ('housing-renting', 'Housing & Renting', 'housing', 2, true),
  ('education-campus', 'Education & Campus', 'education', 3, true),
  ('technology', 'Technology', 'technology', 4, true),
  ('business-entrepreneurship', 'Business & Entrepreneurship', 'business', 5, true),
  ('jobs-careers', 'Jobs & Careers', 'jobs', 6, true),
  ('scholarships-grants', 'Scholarships & Grants', 'scholarships', 7, true),
  ('finance-investment', 'Finance & Investment', 'finance', 8, true),
  ('lifestyle', 'Lifestyle', 'lifestyle', 9, true),
  ('fashion-beauty', 'Fashion & Beauty', 'fashion', 10, true),
  ('food-restaurants', 'Food & Restaurants', 'food', 11, true),
  ('entertainment', 'Entertainment', 'entertainment', 12, true),
  ('sports', 'Sports', 'sports', 13, true),
  ('travel', 'Travel', 'travel', 14, true),
  ('startups', 'Startups', 'startups', 15, true),
  ('nigerian-opportunities', 'Nigerian Opportunities', 'opportunities', 16, true),
  ('community-networking', 'Community & Networking', 'networking', 17, true)
on conflict (id) do update
set
  label = excluded.label,
  icon_key = excluded.icon_key,
  sort_order = excluded.sort_order,
  is_active = excluded.is_active;

create table if not exists public.user_interests (
  user_id uuid not null references public.profiles(id) on delete cascade,
  topic_id text not null references public.interest_topics(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, topic_id)
);

create index if not exists idx_user_interests_topic
  on public.user_interests (topic_id);

-- 4. Social Follow Graph
create table if not exists public.user_follows (
  follower_id uuid not null references public.profiles(id) on delete cascade,
  following_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, following_id),
  constraint user_follows_no_self check (follower_id <> following_id)
);

create index if not exists idx_user_follows_following
  on public.user_follows (following_id, created_at desc);

create index if not exists idx_user_follows_follower
  on public.user_follows (follower_id, created_at desc);

-- 5. Partner Applications & Verification (Owner + Admin private verification records)
create table if not exists public.partner_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  partner_role text not null
    check (partner_role in ('Landlord', 'Direct Caretaker', 'Direct Agent')),
  status text not null default 'Pending Review'
    check (status in ('Not Applied', 'Pending Review', 'Under Verification', 'Approved', 'Rejected')),
  full_legal_name text not null,
  contact_email text not null,
  contact_phone text not null,
  business_or_agency_name text not null default '',
  years_experience text not null default '',
  residential_address text not null,
  state text not null,
  areas_of_operation text not null default '',
  properties_managed_estimate text not null default '',
  id_type text not null,
  id_number_last4 text not null check (char_length(btrim(id_number_last4)) between 2 and 8),
  id_document_path text,
  direct_relationship_explanation text not null,
  direct_auth_confirmed boolean not null default false check (direct_auth_confirmed = true),
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  rejection_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint partner_app_legal_name_words check (public.syntonia_word_count(full_legal_name) >= 2),
  constraint partner_app_address_length check (char_length(btrim(residential_address)) between 5 and 300),
  constraint partner_app_relationship_length check (
    char_length(btrim(direct_relationship_explanation)) between 15 and 2000
  )
);

create index if not exists idx_partner_applications_status
  on public.partner_applications (status, created_at desc);

create index if not exists idx_partner_applications_reviewed_by
  on public.partner_applications (reviewed_by)
  where reviewed_by is not null;

drop trigger if exists trg_partner_applications_updated_at on public.partner_applications;
create trigger trg_partner_applications_updated_at
  before update on public.partner_applications
  for each row execute function public.set_updated_at();

-- Account standing helper (active OR temporary suspension whose expiry has elapsed; permanent bans NEVER expire)
create or replace function public.is_account_in_good_standing()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and (
        p.account_status = 'active'
        or (
          p.account_status = 'suspended'
          and p.suspended_until is not null
          and p.suspended_until <= now()
        )
      )
  );
$$;

-- Age verification helper (strictly enforces verified 18+ DOB on backend)
create or replace function public.is_age_verified()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    join public.user_private_details upd on upd.user_id = p.id
    where p.id = auth.uid()
      and p.age_verified = true
      and upd.dob is not null
      and upd.dob >= date '1900-01-01'
      and upd.dob <= (current_date - interval '18 years')::date
  );
$$;

-- Helper role & status functions (consistent across tenants, approved partners, and admins)
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.account_type = 'admin'
      and p.age_verified = true
      and (
        p.account_status = 'active'
        or (
          p.account_status = 'suspended'
          and p.suspended_until is not null
          and p.suspended_until <= now()
        )
      )
  );
$$;

create or replace function public.is_active_user()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.age_verified = true
      and (
        p.account_status = 'active'
        or (
          p.account_status = 'suspended'
          and p.suspended_until is not null
          and p.suspended_until <= now()
        )
      )
  );
$$;

create or replace function public.is_approved_partner()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.age_verified = true
      and (
        p.account_status = 'active'
        or (
          p.account_status = 'suspended'
          and p.suspended_until is not null
          and p.suspended_until <= now()
        )
      )
      and (
        p.account_type = 'admin'
        or (
          p.account_type = 'partner'
          and exists (
            select 1
            from public.partner_applications pa
            where pa.user_id = p.id
              and pa.status = 'Approved'
          )
        )
      )
  );
$$;

-- Authenticated user RPC to complete 18+ age verification (required for Google OAuth onboarding)
create or replace function public.verify_user_age(p_dob date)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_existing_dob date;
begin
  if v_user_id is null or not public.is_account_in_good_standing() then
    raise exception 'Active authenticated session required';
  end if;

  if p_dob is null or p_dob < date '1900-01-01' then
    raise exception 'Enter a valid date of birth';
  end if;

  if p_dob > (current_date - interval '18 years')::date then
    raise exception 'You must be at least 18 years old to use Syntonía';
  end if;

  select dob into v_existing_dob
  from public.user_private_details
  where user_id = v_user_id
  for update;

  if v_existing_dob is not null and v_existing_dob is distinct from p_dob then
    raise exception 'Your date of birth has already been verified';
  end if;

  insert into public.user_private_details (user_id, dob)
  values (v_user_id, p_dob)
  on conflict (user_id) do update
    set dob = coalesce(public.user_private_details.dob, excluded.dob);

  perform set_config('syntonia.age_sync', '1', true);
  update public.profiles
  set age_verified = true,
      age_verified_at = coalesce(age_verified_at, now()),
      onboarding_step = case when onboarding_step = 'dob' then 'username' else onboarding_step end
  where id = v_user_id;
  perform set_config('syntonia.age_sync', '0', true);

  return true;
end;
$$;

revoke all on function public.verify_user_age(date) from public, anon;
grant execute on function public.verify_user_age(date) to authenticated;

-- Reconcile expired temporary suspension back to active status without altering role or permanent bans
create or replace function public.refresh_my_suspension_status()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_status text;
begin
  if v_user_id is null then
    raise exception 'Authenticated session required';
  end if;

  update public.profiles
  set account_status = 'active',
      status_reason = null,
      suspended_until = null
  where id = v_user_id
    and account_status = 'suspended'
    and suspended_until is not null
    and suspended_until <= now();

  select account_status into v_status
  from public.profiles
  where id = v_user_id;

  return coalesce(v_status, 'active');
end;
$$;

revoke all on function public.refresh_my_suspension_status() from public, anon;
grant execute on function public.refresh_my_suspension_status() to authenticated;

-- Real-time username availability check for onboarding & registration
create or replace function public.is_username_available(candidate text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    candidate is not null
    and lower(trim(candidate)) ~ '^[a-z0-9_]{3,24}$'
    and lower(trim(candidate)) not in (
      'admin','administrator','syntonia','syntonia_official','support',
      'help','official','staff','moderator','security','null','undefined'
    )
    and not exists (
      select 1
      from public.profiles p
      where lower(p.username) = lower(trim(candidate))
    );
$$;

revoke all on function public.is_username_available(text) from public, anon;
grant execute on function public.is_username_available(text) to authenticated;

-- Guard sensitive profile columns against non-admin self-escalation & enforce 18+ gate on onboarding
create or replace function public.guard_profile_sensitive_columns()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user not in ('postgres', 'supabase_admin') and not public.is_admin() then
    new.account_type := old.account_type;
    new.account_status := old.account_status;
    new.status_reason := old.status_reason;
    new.suspended_until := old.suspended_until;
    new.is_official := old.is_official;
    new.pulse_score := old.pulse_score;
    new.followers_count := old.followers_count;
    new.following_count := old.following_count;

    if current_setting('syntonia.age_sync', true) <> '1' then
      new.age_verified := old.age_verified;
      new.age_verified_at := old.age_verified_at;
    end if;

    if new.age_verified = false and (
      new.onboarding_completed = true
      or new.onboarding_step in ('username', 'avatar', 'interests', 'community', 'completed')
    ) then
      raise exception 'Age verification (18+) must be completed before accessing onboarding or Syntonía';
    end if;

    -- Prevent changing username back to null after onboarding is completed
    if old.onboarding_completed = true and new.username is null then
      new.username := old.username;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_profile_sensitive_columns on public.profiles;
create trigger trg_guard_profile_sensitive_columns
  before update on public.profiles
  for each row execute function public.guard_profile_sensitive_columns();

-- Guard partner application edits: applicants may only resubmit Rejected/Not Applied rows as Pending Review
create or replace function public.guard_partner_application_update()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user not in ('postgres', 'supabase_admin') and not public.is_admin() then
    if old.status not in ('Not Applied', 'Rejected') then
      raise exception 'Only pending or rejected applications can be resubmitted by the applicant';
    end if;
    new.user_id := old.user_id;
    new.status := 'Pending Review';
    new.reviewed_by := null;
    new.reviewed_at := null;
    new.rejection_reason := null;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_partner_application_update on public.partner_applications;
create trigger trg_guard_partner_application_update
  before update on public.partner_applications
  for each row execute function public.guard_partner_application_update();

-- Sync partner approval -> profiles.account_type
create or replace function public.sync_partner_approval_to_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'Approved' then
    update public.profiles
      set account_type = case when account_type = 'admin' then 'admin' else 'partner' end
    where id = new.user_id;
  elsif tg_op = 'UPDATE' and old.status = 'Approved' and new.status <> 'Approved' then
    update public.profiles
      set account_type = case when account_type = 'admin' then 'admin' else 'tenant' end
    where id = new.user_id;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_sync_partner_approval on public.partner_applications;
create trigger trg_sync_partner_approval
  after insert or update of status on public.partner_applications
  for each row execute function public.sync_partner_approval_to_profile();

-- Maintain follower/following counts
create or replace function public.maintain_follow_counts()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    update public.profiles set following_count = following_count + 1 where id = new.follower_id;
    update public.profiles set followers_count = followers_count + 1 where id = new.following_id;
    return new;
  elsif tg_op = 'DELETE' then
    update public.profiles set following_count = greatest(0, following_count - 1) where id = old.follower_id;
    update public.profiles set followers_count = greatest(0, followers_count - 1) where id = old.following_id;
    return old;
  end if;
  return null;
end;
$$;

drop trigger if exists trg_maintain_follow_counts on public.user_follows;
create trigger trg_maintain_follow_counts
  after insert or delete on public.user_follows
  for each row execute function public.maintain_follow_counts();

-- Auto-create profile + private details on Supabase Auth sign-up (18+ DOB enforced)
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  raw_name text;
  words text[];
  computed_initials text;
  provider text;
  raw_dob_text text;
  parsed_dob date;
  v_age_verified boolean := false;
begin
  raw_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
    nullif(trim(concat_ws(' ', new.raw_user_meta_data ->> 'first_name', new.raw_user_meta_data ->> 'last_name')), ''),
    'Syntonía Member'
  );

  words := regexp_split_to_array(trim(raw_name), '\s+');
  computed_initials := upper(
    left(coalesce(words[1], 'S'), 1) ||
    coalesce(nullif(left(words[2], 1), ''), nullif(substring(coalesce(words[1], 'SY') from 2 for 1), ''), 'Y')
  );
  provider := case when (new.raw_app_meta_data ->> 'provider') = 'google' then 'google' else 'email' end;

  -- Strictly validate provided DOB (rejects invalid format or under-18 immediately)
  -- Missing DOB (e.g. Google OAuth) starts at 'dob' onboarding step with age_verified = false
  raw_dob_text := nullif(trim(new.raw_user_meta_data ->> 'dob'), '');
  if raw_dob_text is not null then
    if raw_dob_text !~ '^\d{4}-\d{2}-\d{2}$' then
      raise exception 'Invalid date of birth format. Expected YYYY-MM-DD.';
    end if;

    begin
      parsed_dob := raw_dob_text::date;
    exception when others then
      raise exception 'Invalid calendar date of birth provided.';
    end;

    if parsed_dob < date '1900-01-01' or parsed_dob > (current_date - interval '18 years')::date then
      raise exception 'Syntonía is strictly an 18+ platform. You must be at least 18 years old.';
    end if;

    v_age_verified := true;
  else
    parsed_dob := null;
    v_age_verified := false;
  end if;

  insert into public.profiles (
    id, full_name, initials, avatar_url, account_type, account_status,
    age_verified, age_verified_at,
    onboarding_step, onboarding_completed, auth_provider
  ) values (
    new.id,
    left(raw_name, 120),
    computed_initials,
    coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'avatar_url'), ''),
      nullif(trim(new.raw_user_meta_data ->> 'picture'), '')
    ),
    'tenant',
    'active',
    v_age_verified,
    case when v_age_verified then now() else null end,
    case when v_age_verified then 'username' else 'dob' end,
    false,
    provider
  ) on conflict (id) do nothing;

  insert into public.user_private_details (
    user_id, email, phone, dob, promo_code_used
  ) values (
    new.id,
    nullif(lower(trim(coalesce(new.email, ''))), ''),
    nullif(trim(new.raw_user_meta_data ->> 'phone'), ''),
    parsed_dob,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'promo_code'), ''), '')
  ) on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();
