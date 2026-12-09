-- =============================================================================
-- MIGRATION 0006: Tenant Advocacy, Non-Monetary Pulse System, Notifications & Admin
-- Status: AUTHORITATIVE — Execute step 6 of 8 in supabase/migrations/
-- =============================================================================

-- 1. Tenant Advocacy Complaints & Case Management Logs
create table if not exists public.advocacy_complaints (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  reference_id text not null unique,
  category text not null check (
    category in (
      'Unresolved Maintenance',
      'Electricity Problems',
      'Water Supply Problems',
      'Security Concerns',
      'Landlord / Caretaker Dispute',
      'Agent / Property Manager Issue',
      'Unfair Treatment',
      'Property Condition Issues',
      'Unfulfilled Rental Agreement',
      'Other Tenancy Issue'
    )
  ),
  property_reference text not null check (char_length(btrim(property_reference)) between 3 and 160),
  property_listing_id uuid references public.property_listings(id) on delete set null,
  description text not null,
  date_occurred date not null check (date_occurred <= current_date),
  attachments jsonb not null default '[]'::jsonb,
  status text not null default 'Submitted'
    check (status in ('Submitted', 'Under Review', 'In Progress', 'Resolved')),
  assigned_officer_id uuid references public.profiles(id) on delete set null,
  assigned_officer_label text not null default 'Syntonía Advocacy Desk',
  estimated_response text not null default '24-48 business hours',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint advocacy_description_length check (char_length(btrim(description)) between 20 and 4000),
  constraint advocacy_attachments_max check (
    jsonb_typeof(attachments) = 'array' and jsonb_array_length(attachments) <= 6
  )
);

create index if not exists idx_advocacy_complaints_user
  on public.advocacy_complaints (user_id, created_at desc);

create index if not exists idx_advocacy_complaints_status
  on public.advocacy_complaints (status, created_at desc);

create index if not exists idx_advocacy_complaints_officer
  on public.advocacy_complaints (assigned_officer_id, status);

create index if not exists idx_advocacy_complaints_listing
  on public.advocacy_complaints (property_listing_id)
  where property_listing_id is not null;

drop trigger if exists trg_advocacy_complaints_updated_at on public.advocacy_complaints;
create trigger trg_advocacy_complaints_updated_at
  before update on public.advocacy_complaints
  for each row execute function public.set_updated_at();

create table if not exists public.advocacy_action_logs (
  id uuid primary key default gen_random_uuid(),
  complaint_id uuid not null references public.advocacy_complaints(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  actor_label text not null,
  status_snapshot text,
  note text not null,
  is_internal_note boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_advocacy_action_logs_complaint
  on public.advocacy_action_logs (complaint_id, created_at desc);

alter table public.conversations
  add column if not exists complaint_id uuid references public.advocacy_complaints(id) on delete set null;

create index if not exists idx_conversations_complaint
  on public.conversations (complaint_id)
  where complaint_id is not null;

-- Prevent reporters from spoofing officer assignment or initial complaint status
create or replace function public.guard_advocacy_complaint_insert()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user not in ('postgres', 'supabase_admin') and not public.is_admin() then
    new.status := 'Submitted';
    new.assigned_officer_id := null;
    new.assigned_officer_label := 'Syntonía Advocacy Desk';
    new.estimated_response := '24-48 business hours';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_advocacy_complaint_insert on public.advocacy_complaints;
create trigger trg_guard_advocacy_complaint_insert
  before insert on public.advocacy_complaints
  for each row execute function public.guard_advocacy_complaint_insert();

-- Automatically log complaint creation in action logs and notify admin queue
create or replace function public.handle_advocacy_complaint_created()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.advocacy_action_logs (
    complaint_id, actor_id, actor_label, status_snapshot, note, is_internal_note
  ) values (
    new.id, new.user_id, 'Syntonía Advocacy Desk', 'Submitted',
    'Complaint recorded in Syntonía Advocacy queue.', false
  );

  insert into public.notifications (
    recipient_id, actor_id, target_role, type, title, description, link_to, metadata
  ) values (
    null, new.user_id, 'admin', 'complaint',
    'New Advocacy Complaint ' || new.reference_id,
    new.category || ' · ' || new.property_reference,
    '/admin',
    jsonb_build_object('complaint_id', new.id, 'reference_id', new.reference_id, 'category', new.category)
  );

  return new;
end;
$$;

drop trigger if exists trg_handle_advocacy_complaint_created on public.advocacy_complaints;
create trigger trg_handle_advocacy_complaint_created
  after insert on public.advocacy_complaints
  for each row execute function public.handle_advocacy_complaint_created();

-- =============================================================================
-- 2. Non-Monetary Pulse Reputation System
-- IMPORTANT: Pulse is a fine-grained, non-monetary social standing score.
--   • It is NOT a 0–5 star rating and has NO upper cap.
--   • It is NOT money, wallet credit, or a rent discount voucher.
--   • Supports 4-decimal precision (e.g. +0.2500, +1.0000, -5.0000) >= 0 floor.
-- =============================================================================
create table if not exists public.pulse_balances (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  score numeric(14,4) not null default 100.0000 check (score >= 0),
  total_increases numeric(16,4) not null default 0 check (total_increases >= 0),
  total_decreases numeric(16,4) not null default 0 check (total_decreases >= 0),
  is_frozen boolean not null default false,
  freeze_reason text,
  frozen_by uuid references public.profiles(id) on delete set null,
  frozen_at timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists public.pulse_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  event_type text not null,
  category text not null,
  delta numeric(14,4) not null check (delta <> 0),
  effective_delta numeric(14,4) not null,
  balance_after numeric(14,4) not null check (balance_after >= 0),
  reason text not null check (char_length(btrim(reason)) >= 5),
  source_table text,
  source_id uuid,
  idempotency_key text,
  status text not null default 'applied' check (status in ('applied', 'reversed', 'pending')),
  reversed_entry_id uuid references public.pulse_ledger(id) on delete set null,
  is_admin_adjustment boolean not null default false,
  admin_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

-- Anti-manipulation: same actor/event/target idempotency key can only reward once
create unique index if not exists idx_pulse_ledger_idempotency
  on public.pulse_ledger (idempotency_key)
  where idempotency_key is not null;

create index if not exists idx_pulse_ledger_user_history
  on public.pulse_ledger (user_id, created_at desc);

create index if not exists idx_pulse_ledger_daily_cap
  on public.pulse_ledger (user_id, created_at)
  where effective_delta > 0 and is_admin_adjustment = false and status = 'applied';

create index if not exists idx_pulse_ledger_source
  on public.pulse_ledger (source_table, source_id)
  where source_id is not null;

-- Enforce ledger append-only integrity (deletes forbidden; only status='applied'->'reversed' allowed internally)
create or replace function public.guard_pulse_ledger_immutability()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Pulse ledger rows cannot be deleted';
  end if;

  if tg_op = 'UPDATE' then
    if current_setting('syntonia.pulse_internal', true) = '1'
      and old.status = 'applied'
      and new.status = 'reversed'
      and new.user_id = old.user_id
      and new.delta = old.delta
      and new.effective_delta = old.effective_delta
      and new.balance_after = old.balance_after then
      return new;
    end if;
    raise exception 'Pulse ledger entries are immutable once recorded';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_pulse_ledger_immutability on public.pulse_ledger;
create trigger trg_guard_pulse_ledger_immutability
  before update or delete on public.pulse_ledger
  for each row execute function public.guard_pulse_ledger_immutability();

-- Auto-create pulse_balances row for every new profile
create or replace function public.init_user_pulse_balance()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.pulse_balances (user_id, score)
  values (new.id, new.pulse_score)
  on conflict (user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists trg_init_user_pulse_balance on public.profiles;
create trigger trg_init_user_pulse_balance
  after insert on public.profiles
  for each row execute function public.init_user_pulse_balance();

-- Authoritative internal-only Pulse adjustment engine (fine-grained, unbounded upward, anti-manipulation)
create or replace function public.apply_pulse_event(
  p_user_id uuid,
  p_actor_id uuid,
  p_event_type text,
  p_category text,
  p_delta numeric,
  p_reason text,
  p_source_table text default null,
  p_source_id uuid default null,
  p_idempotency_key text default null,
  p_is_admin_adjustment boolean default false,
  p_admin_id uuid default null
)
returns numeric
language plpgsql
security definer
set search_path = public
as $$
declare
  v_current numeric(14,4);
  v_next numeric(14,4);
  v_requested numeric(14,4);
  v_applied_delta numeric(14,4);
  v_effective_delta numeric(14,4);
  v_frozen boolean;
  v_account_status text;
  v_suspended_until timestamptz;
  v_age_verified boolean;
  v_is_effectively_active boolean;
  v_daily_positive numeric(14,4);
  v_daily_cap constant numeric(14,4) := 50.0000;
  v_remaining_cap numeric(14,4);
begin
  v_requested := round(coalesce(p_delta, 0), 4);
  if v_requested = 0 then
    select score into v_current from public.pulse_balances where user_id = p_user_id;
    return coalesce(v_current, 100.0000);
  end if;

  if not p_is_admin_adjustment and abs(v_requested) > 100.0000 then
    raise exception 'Organic Pulse delta exceeds per-event safeguard bound';
  end if;

  if p_is_admin_adjustment and abs(v_requested) > 1000000.0000 then
    raise exception 'Admin Pulse adjustment exceeds single-operation bound';
  end if;

  -- Anti-manipulation: users never earn organic Pulse from self-interactions
  if not p_is_admin_adjustment and p_actor_id is not null and p_actor_id = p_user_id then
    select score into v_current from public.pulse_balances where user_id = p_user_id;
    return coalesce(v_current, 100.0000);
  end if;

  -- Idempotency check (blocks repeated like/unlike or follow/unfollow farming)
  if p_idempotency_key is not null and exists (
    select 1 from public.pulse_ledger where idempotency_key = p_idempotency_key
  ) then
    select score into v_current from public.pulse_balances where user_id = p_user_id;
    return coalesce(v_current, 100.0000);
  end if;

  insert into public.pulse_balances (user_id, score)
  values (p_user_id, 100.0000)
  on conflict (user_id) do nothing;

  select pb.score, pb.is_frozen, p.account_status, p.suspended_until, p.age_verified
  into v_current, v_frozen, v_account_status, v_suspended_until, v_age_verified
  from public.pulse_balances pb
  join public.profiles p on p.id = pb.user_id
  where pb.user_id = p_user_id
  for update of pb;

  v_is_effectively_active := v_age_verified = true and (
    v_account_status = 'active'
    or (v_account_status = 'suspended' and v_suspended_until is not null and v_suspended_until <= now())
  );

  if not p_is_admin_adjustment then
    if v_frozen then
      return v_current;
    end if;
    if v_requested > 0 and not v_is_effectively_active then
      return v_current;
    end if;
  end if;

  -- Daily positive cap for organic activity (prevents coordinated/bot farming while supporting unbounded cumulative growth)
  v_applied_delta := v_requested;
  if not p_is_admin_adjustment and v_applied_delta > 0 then
    select coalesce(sum(effective_delta), 0)
    into v_daily_positive
    from public.pulse_ledger
    where user_id = p_user_id
      and effective_delta > 0
      and is_admin_adjustment = false
      and status = 'applied'
      and created_at >= (date_trunc('day', timezone('UTC', now())) at time zone 'UTC');

    v_remaining_cap := greatest(0.0000, v_daily_cap - v_daily_positive);
    if v_remaining_cap <= 0 then
      return v_current;
    end if;
    v_applied_delta := least(v_applied_delta, v_remaining_cap);
  end if;

  -- Unbounded upward reputation with non-negative 0.0000 floor
  v_next := greatest(0.0000, round(v_current + v_applied_delta, 4));
  v_effective_delta := v_next - v_current;

  -- Skip no-op deductions when already at floor 0.0000 (unless admin)
  if v_effective_delta = 0 then
    return v_current;
  end if;

  update public.pulse_balances
  set score = v_next,
      total_increases = total_increases + case when v_effective_delta > 0 then v_effective_delta else 0 end,
      total_decreases = total_decreases + case when v_effective_delta < 0 then abs(v_effective_delta) else 0 end,
      updated_at = now()
  where user_id = p_user_id;

  update public.profiles
  set pulse_score = v_next
  where id = p_user_id;

  insert into public.pulse_ledger (
    user_id, actor_id, event_type, category, delta, effective_delta, balance_after,
    reason, source_table, source_id, idempotency_key,
    is_admin_adjustment, admin_id
  ) values (
    p_user_id, p_actor_id, p_event_type, p_category, v_applied_delta, v_effective_delta, v_next,
    p_reason, p_source_table, p_source_id, p_idempotency_key,
    p_is_admin_adjustment, p_admin_id
  );

  return v_next;
end;
$$;

revoke all on function public.apply_pulse_event(uuid,uuid,text,text,numeric,text,text,uuid,text,boolean,uuid)
  from public, anon, authenticated;

-- Internal reversal helper (cleanly rolls back previously applied Pulse when an action is undone/deleted)
create or replace function public.reverse_pulse_event_by_key(
  p_idempotency_key text,
  p_reason text default 'Engagement action reversed'
)
returns numeric
language plpgsql
security definer
set search_path = public
as $$
declare
  v_entry record;
  v_current numeric(14,4);
  v_next numeric(14,4);
  v_rev_delta numeric(14,4);
begin
  if p_idempotency_key is null then
    return null;
  end if;

  select * into v_entry
  from public.pulse_ledger
  where idempotency_key = p_idempotency_key
    and status = 'applied'
  for update;

  if not found then
    return null;
  end if;

  select score into v_current
  from public.pulse_balances
  where user_id = v_entry.user_id
  for update;

  v_rev_delta := -v_entry.effective_delta;
  v_next := greatest(0.0000, round(coalesce(v_current, 100.0000) + v_rev_delta, 4));
  v_rev_delta := v_next - coalesce(v_current, 100.0000);

  perform set_config('syntonia.pulse_internal', '1', true);
  update public.pulse_ledger
  set status = 'reversed'
  where id = v_entry.id;
  perform set_config('syntonia.pulse_internal', '0', true);

  if v_rev_delta <> 0 then
    update public.pulse_balances
    set score = v_next,
        total_increases = total_increases + case when v_rev_delta > 0 then v_rev_delta else 0 end,
        total_decreases = total_decreases + case when v_rev_delta < 0 then abs(v_rev_delta) else 0 end,
        updated_at = now()
    where user_id = v_entry.user_id;

    update public.profiles
    set pulse_score = v_next
    where id = v_entry.user_id;

    insert into public.pulse_ledger (
      user_id, actor_id, event_type, category, delta, effective_delta, balance_after,
      reason, source_table, source_id, reversed_entry_id, is_admin_adjustment
    ) values (
      v_entry.user_id,
      v_entry.actor_id,
      v_entry.event_type || '.reversed',
      v_entry.category,
      v_rev_delta,
      v_rev_delta,
      v_next,
      p_reason,
      v_entry.source_table,
      v_entry.source_id,
      v_entry.id,
      v_entry.is_admin_adjustment
    );
  end if;

  return v_next;
end;
$$;

revoke all on function public.reverse_pulse_event_by_key(text,text)
  from public, anon, authenticated;

-- Automatic Organic Pulse Triggers on Social & Graph Interactions
create or replace function public.handle_pulse_social_triggers()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_author_id uuid;
begin
  if tg_table_name = 'post_likes' then
    select author_id into v_author_id from public.social_posts where id = coalesce(new.post_id, old.post_id);
    if tg_op = 'INSERT' and v_author_id is not null then
      perform public.apply_pulse_event(
        v_author_id, new.user_id, 'post_liked', 'Community Contribution',
        0.2500, 'Unique member liked your community post',
        'post_likes', new.post_id,
        'post_like:' || new.user_id::text || ':' || new.post_id::text
      );
    elsif tg_op = 'DELETE' then
      perform public.reverse_pulse_event_by_key(
        'post_like:' || old.user_id::text || ':' || old.post_id::text,
        'Post like removed'
      );
    end if;

  elsif tg_table_name = 'post_reposts' then
    select author_id into v_author_id from public.social_posts where id = coalesce(new.post_id, old.post_id);
    if tg_op = 'INSERT' and v_author_id is not null then
      perform public.apply_pulse_event(
        v_author_id, new.user_id, 'post_reposted', 'Community Contribution',
        0.5000, 'Unique member reposted your community post',
        'post_reposts', new.post_id,
        'post_repost:' || new.user_id::text || ':' || new.post_id::text
      );
    elsif tg_op = 'DELETE' then
      perform public.reverse_pulse_event_by_key(
        'post_repost:' || old.user_id::text || ':' || old.post_id::text,
        'Post repost removed'
      );
    end if;

  elsif tg_table_name = 'post_comments' then
    select author_id into v_author_id from public.social_posts where id = coalesce(new.post_id, old.post_id);
    if tg_op = 'INSERT' and v_author_id is not null then
      perform public.apply_pulse_event(
        v_author_id, new.author_id, 'post_commented', 'Helpful Discussion',
        0.3500, 'Member replied to your community post',
        'post_comments', new.post_id,
        'post_comment:' || new.author_id::text || ':' || new.post_id::text
      );
    elsif tg_op = 'DELETE' and not exists (
      select 1 from public.post_comments pc
      where pc.post_id = old.post_id and pc.author_id = old.author_id
    ) then
      perform public.reverse_pulse_event_by_key(
        'post_comment:' || old.author_id::text || ':' || old.post_id::text,
        'Post comment removed'
      );
    end if;

  elsif tg_table_name = 'user_follows' then
    if tg_op = 'INSERT' then
      perform public.apply_pulse_event(
        new.following_id, new.follower_id, 'new_follower', 'Account Trust',
        1.0000, 'New member followed your account',
        'user_follows', new.follower_id,
        'follow:' || new.follower_id::text || ':' || new.following_id::text
      );
    elsif tg_op = 'DELETE' then
      perform public.reverse_pulse_event_by_key(
        'follow:' || old.follower_id::text || ':' || old.following_id::text,
        'Account unfollowed'
      );
    end if;
  end if;

  return coalesce(new, old);
end;
$$;

drop trigger if exists trg_pulse_post_likes on public.post_likes;
create trigger trg_pulse_post_likes
  after insert or delete on public.post_likes
  for each row execute function public.handle_pulse_social_triggers();

drop trigger if exists trg_pulse_post_reposts on public.post_reposts;
create trigger trg_pulse_post_reposts
  after insert or delete on public.post_reposts
  for each row execute function public.handle_pulse_social_triggers();

drop trigger if exists trg_pulse_post_comments on public.post_comments;
create trigger trg_pulse_post_comments
  after insert or delete on public.post_comments
  for each row execute function public.handle_pulse_social_triggers();

drop trigger if exists trg_pulse_user_follows on public.user_follows;
create trigger trg_pulse_user_follows
  after insert or delete on public.user_follows
  for each row execute function public.handle_pulse_social_triggers();

-- 3. Notifications (Personal + Admin Queue)
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid references public.profiles(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  target_role text not null default 'user' check (target_role in ('user', 'admin')),
  type text not null check (
    type in (
      'follower', 'like', 'comment', 'repost', 'roommate',
      'complaint', 'property', 'security', 'property_request',
      'partner_response', 'request_update', 'partner_application', 'pulse',
      'advertising'
    )
  ),
  title text not null,
  description text not null,
  link_to text not null default '/',
  metadata jsonb not null default '{}'::jsonb,
  is_read boolean not null default false,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  constraint notifications_recipient_or_admin check (
    (target_role = 'user' and recipient_id is not null) or target_role = 'admin'
  )
);

create index if not exists idx_notifications_user_unread
  on public.notifications (recipient_id, is_read, created_at desc)
  where target_role = 'user';

create index if not exists idx_notifications_recipient_all
  on public.notifications (recipient_id, created_at desc)
  where target_role = 'user';

create index if not exists idx_notifications_admin_queue
  on public.notifications (target_role, is_read, created_at desc)
  where target_role = 'admin';

create or replace function public.guard_notification_update()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user not in ('postgres', 'supabase_admin') and not public.is_admin() then
    new.recipient_id := old.recipient_id;
    new.actor_id := old.actor_id;
    new.target_role := old.target_role;
    new.type := old.type;
    new.title := old.title;
    new.description := old.description;
    new.link_to := old.link_to;
    new.metadata := old.metadata;
    new.created_at := old.created_at;
  end if;
  if new.is_read = true and old.is_read = false and new.read_at is null then
    new.read_at := now();
  elsif new.is_read = false then
    new.read_at := null;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_notification_update on public.notifications;
create trigger trg_guard_notification_update
  before update on public.notifications
  for each row execute function public.guard_notification_update();

-- Notify Admins when a user submits or resubmits a Partner Application
create or replace function public.notify_admins_on_partner_application()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'Pending Review' and (tg_op = 'INSERT' or old.status is distinct from 'Pending Review') then
    insert into public.notifications (
      recipient_id, actor_id, target_role, type, title, description, link_to, metadata
    ) values (
      null,
      new.user_id,
      'admin',
      'partner_application',
      'New Partner Application Submitted',
      new.full_legal_name || ' applied as a ' || new.partner_role || ' in ' || new.state || '.',
      '/admin',
      jsonb_build_object('application_id', new.id, 'user_id', new.user_id, 'partner_role', new.partner_role)
    );
  end if;
  return new;
end;
$$;

drop trigger if exists trg_notify_admins_partner_application on public.partner_applications;
create trigger trg_notify_admins_partner_application
  after insert or update on public.partner_applications
  for each row execute function public.notify_admins_on_partner_application();

-- Notify Syntonía Admins + Eligible Approved Partners on new Property Request (NO requester PII exposed to partners)
create or replace function public.notify_on_property_request_created()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_partner_ids uuid[] := '{}';
  v_rec record;
begin
  -- 1. Notify Admin Queue
  insert into public.notifications (
    recipient_id, actor_id, target_role, type, title, description, link_to, metadata
  ) values (
    null,
    new.requester_id,
    'admin',
    'property_request',
    'New Property Request ' || new.reference_id,
    new.property_type || ' requested in ' || new.preferred_area || ', ' || new.preferred_city || ', ' || new.preferred_state || '.',
    '/admin',
    jsonb_build_object(
      'request_id', new.id,
      'reference_id', new.reference_id,
      'property_type', new.property_type,
      'preferred_state', new.preferred_state,
      'preferred_city', new.preferred_city
    )
  );

  -- 2. Notify all eligible active approved partners (sanitized payload, actor_id = null to protect requester identity)
  for v_rec in
    select
      p.id as partner_id,
      case
        when lower(trim(pa.state)) = lower(trim(new.preferred_state))
          or exists (
            select 1 from public.property_listings pl
            where pl.partner_id = p.id
              and pl.approval_status = 'Approved'
              and lower(trim(pl.state)) = lower(trim(new.preferred_state))
          )
        then 'Matched'
        else 'General'
      end as match_priority
    from public.profiles p
    join public.partner_applications pa on pa.user_id = p.id
    where p.id <> new.requester_id
      and p.account_type = 'partner'
      and p.age_verified = true
      and pa.status = 'Approved'
      and (
        p.account_status = 'active'
        or (
          p.account_status = 'suspended'
          and p.suspended_until is not null
          and p.suspended_until <= now()
        )
      )
  loop
    v_partner_ids := array_append(v_partner_ids, v_rec.partner_id);

    insert into public.notifications (
      recipient_id, actor_id, target_role, type, title, description, link_to, metadata
    ) values (
      v_rec.partner_id,
      null,
      'user',
      'property_request',
      case
        when v_rec.match_priority = 'Matched'
          then 'Matched ' || new.property_type || ' Request in ' || new.preferred_state
        else 'New ' || new.property_type || ' Request (' || new.preferred_state || ')'
      end,
      new.reference_id || ' · ' || new.preferred_area || ', ' || new.preferred_city || ' (' || new.currency || ' ' || new.budget_min::text || '–' || new.budget_max::text || '). Submit a match in Partner Space.',
      '/partner-space',
      jsonb_build_object(
        'request_id', new.id,
        'reference_id', new.reference_id,
        'property_type', new.property_type,
        'preferred_state', new.preferred_state,
        'preferred_city', new.preferred_city,
        'preferred_area', new.preferred_area,
        'match_priority', v_rec.match_priority
      )
    );
  end loop;

  if coalesce(array_length(v_partner_ids, 1), 0) > 0 then
    perform set_config('syntonia.internal_trigger', '1', true);
    update public.property_requests
    set notified_partner_ids = v_partner_ids
    where id = new.id;
    perform set_config('syntonia.internal_trigger', '0', true);
  end if;

  return new;
end;
$$;

drop trigger if exists trg_notify_property_request_created on public.property_requests;
create trigger trg_notify_property_request_created
  after insert on public.property_requests
  for each row execute function public.notify_on_property_request_created();

-- Notify Admins when an approved partner submits a Property Request match response
create or replace function public.notify_admins_on_partner_request_response()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.notifications (
    recipient_id, actor_id, target_role, type, title, description, link_to, metadata
  ) values (
    null,
    new.partner_id,
    'admin',
    'partner_response',
    'New Partner Match Submitted',
    new.property_title || ' (' || new.neighbourhood || ', ' || new.city || ') submitted for review and forwarding.',
    '/admin',
    jsonb_build_object(
      'response_id', new.id,
      'request_id', new.request_id,
      'partner_id', new.partner_id,
      'submission_mode', new.submission_mode
    )
  );
  return new;
end;
$$;

drop trigger if exists trg_notify_admins_partner_request_response on public.property_request_responses;
create trigger trg_notify_admins_partner_request_response
  after insert on public.property_request_responses
  for each row execute function public.notify_admins_on_partner_request_response();

-- Notify Admins when an advertiser registers, submits an enquiry, or submits a Featured Space campaign
create or replace function public.notify_admins_on_ad_submission()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_table_name = 'ad_enquiries' then
    insert into public.notifications (
      recipient_id, actor_id, target_role, type, title, description, link_to, metadata
    ) values (
      null, new.user_id, 'admin', 'advertising',
      'New Advertising Enquiry',
      new.business_name || ' (' || new.business_category || ') enquired about Featured Space advertising.',
      '/admin',
      jsonb_build_object('enquiry_id', new.id, 'business_name', new.business_name)
    );
  elsif tg_table_name = 'advertisers' and new.status = 'Pending Review'
    and (tg_op = 'INSERT' or old.status is distinct from 'Pending Review') then
    insert into public.notifications (
      recipient_id, actor_id, target_role, type, title, description, link_to, metadata
    ) values (
      null, new.user_id, 'admin', 'advertising',
      'New Advertiser Registration',
      new.business_name || ' (' || new.business_category || ') awaits advertiser verification.',
      '/admin',
      jsonb_build_object('advertiser_id', new.id, 'business_name', new.business_name)
    );
  elsif tg_table_name = 'featured_space_ads' and new.campaign_status = 'Pending Review'
    and (tg_op = 'INSERT' or old.campaign_status is distinct from 'Pending Review') then
    insert into public.notifications (
      recipient_id, actor_id, target_role, type, title, description, link_to, metadata
    ) values (
      null, new.submitted_by, 'admin', 'advertising',
      'New Featured Space Campaign Submitted',
      new.business_name || ' — "' || new.headline || '" awaits campaign review.',
      '/admin',
      jsonb_build_object('ad_id', new.id, 'advertiser_id', new.advertiser_id)
    );
  end if;
  return new;
end;
$$;

drop trigger if exists trg_notify_admins_ad_enquiries on public.ad_enquiries;
create trigger trg_notify_admins_ad_enquiries
  after insert on public.ad_enquiries
  for each row execute function public.notify_admins_on_ad_submission();

drop trigger if exists trg_notify_admins_advertisers on public.advertisers;
create trigger trg_notify_admins_advertisers
  after insert or update on public.advertisers
  for each row execute function public.notify_admins_on_ad_submission();

drop trigger if exists trg_notify_admins_featured_ads on public.featured_space_ads;
create trigger trg_notify_admins_featured_ads
  after insert or update on public.featured_space_ads
  for each row execute function public.notify_admins_on_ad_submission();

-- Notify members on follows, post likes, comments/replies, and reposts (never self-notify)
create or replace function public.notify_on_social_interaction()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor_name text;
  v_post_author uuid;
  v_parent_author uuid;
begin
  if tg_table_name = 'user_follows' then
    select full_name into v_actor_name from public.profiles where id = new.follower_id;
    insert into public.notifications (
      recipient_id, actor_id, target_role, type, title, description, link_to, metadata
    ) values (
      new.following_id, new.follower_id, 'user', 'follower',
      coalesce(v_actor_name, 'A Syntonía member') || ' followed you',
      'View their profile or follow back in your community network.',
      '/notifications',
      jsonb_build_object('follower_id', new.follower_id)
    );

  elsif tg_table_name = 'post_likes' then
    select author_id into v_post_author from public.social_posts where id = new.post_id;
    if v_post_author is not null and v_post_author <> new.user_id then
      select full_name into v_actor_name from public.profiles where id = new.user_id;
      insert into public.notifications (
        recipient_id, actor_id, target_role, type, title, description, link_to, metadata
      ) values (
        v_post_author, new.user_id, 'user', 'like',
        coalesce(v_actor_name, 'Someone') || ' liked your post',
        'Your community post received new positive engagement.',
        '/post/' || new.post_id::text,
        jsonb_build_object('post_id', new.post_id)
      );
    end if;

  elsif tg_table_name = 'post_reposts' then
    select author_id into v_post_author from public.social_posts where id = new.post_id;
    if v_post_author is not null and v_post_author <> new.user_id then
      select full_name into v_actor_name from public.profiles where id = new.user_id;
      insert into public.notifications (
        recipient_id, actor_id, target_role, type, title, description, link_to, metadata
      ) values (
        v_post_author, new.user_id, 'user', 'repost',
        coalesce(v_actor_name, 'Someone') || ' reposted your post',
        'Your post was shared with their followers.',
        '/post/' || new.post_id::text,
        jsonb_build_object('post_id', new.post_id)
      );
    end if;

  elsif tg_table_name = 'post_comments' then
    select author_id into v_post_author from public.social_posts where id = new.post_id;
    select full_name into v_actor_name from public.profiles where id = new.author_id;

    if v_post_author is not null and v_post_author <> new.author_id then
      insert into public.notifications (
        recipient_id, actor_id, target_role, type, title, description, link_to, metadata
      ) values (
        v_post_author, new.author_id, 'user', 'comment',
        coalesce(v_actor_name, 'Someone') || ' commented on your post',
        left(new.content, 160),
        '/post/' || new.post_id::text,
        jsonb_build_object('post_id', new.post_id, 'comment_id', new.id)
      );
    end if;

    if new.parent_comment_id is not null then
      select author_id into v_parent_author from public.post_comments where id = new.parent_comment_id;
      if v_parent_author is not null and v_parent_author <> new.author_id and v_parent_author is distinct from v_post_author then
        insert into public.notifications (
          recipient_id, actor_id, target_role, type, title, description, link_to, metadata
        ) values (
          v_parent_author, new.author_id, 'user', 'comment',
          coalesce(v_actor_name, 'Someone') || ' replied to your comment',
          left(new.content, 160),
          '/post/' || new.post_id::text,
          jsonb_build_object('post_id', new.post_id, 'comment_id', new.id)
        );
      end if;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_notify_user_follows on public.user_follows;
create trigger trg_notify_user_follows
  after insert on public.user_follows
  for each row execute function public.notify_on_social_interaction();

drop trigger if exists trg_notify_post_likes on public.post_likes;
create trigger trg_notify_post_likes
  after insert on public.post_likes
  for each row execute function public.notify_on_social_interaction();

drop trigger if exists trg_notify_post_reposts on public.post_reposts;
create trigger trg_notify_post_reposts
  after insert on public.post_reposts
  for each row execute function public.notify_on_social_interaction();

drop trigger if exists trg_notify_post_comments on public.post_comments;
create trigger trg_notify_post_comments
  after insert on public.post_comments
  for each row execute function public.notify_on_social_interaction();

-- Notify target or sender on Roommate interest & responses
create or replace function public.notify_on_roommate_interest()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_target_user uuid;
  v_sender_name text;
  v_target_name text;
begin
  select user_id into v_target_user from public.roommate_profiles where id = new.roommate_profile_id;
  if v_target_user is null then
    return new;
  end if;

  if tg_op = 'INSERT' and new.status = 'sent' then
    select full_name into v_sender_name from public.profiles where id = new.sender_id;
    insert into public.notifications (
      recipient_id, actor_id, target_role, type, title, description, link_to, metadata
    ) values (
      v_target_user, new.sender_id, 'user', 'roommate',
      'New Roommate Match Interest',
      coalesce(v_sender_name, 'A Syntonía member') || ' expressed interest in connecting as a roommate.',
      '/roommates',
      jsonb_build_object('roommate_profile_id', new.roommate_profile_id, 'sender_id', new.sender_id)
    );
  elsif tg_op = 'UPDATE' and new.status is distinct from old.status and new.status in ('accepted', 'declined') then
    select full_name into v_target_name from public.profiles where id = v_target_user;
    insert into public.notifications (
      recipient_id, actor_id, target_role, type, title, description, link_to, metadata
    ) values (
      new.sender_id, v_target_user, 'user', 'roommate',
      'Roommate Interest ' || initcap(new.status),
      coalesce(v_target_name, 'Member') || ' ' || new.status || ' your roommate match request.',
      '/roommates',
      jsonb_build_object('roommate_profile_id', new.roommate_profile_id, 'status', new.status)
    );
  end if;

  return new;
end;
$$;

drop trigger if exists trg_notify_roommate_interest on public.roommate_interests;
create trigger trg_notify_roommate_interest
  after insert or update of status on public.roommate_interests
  for each row execute function public.notify_on_roommate_interest();

-- Notify Admins when a partner submits a new Property Listing for approval
create or replace function public.notify_admins_on_listing_submitted()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.approval_status = 'Pending Admin Review' then
    insert into public.notifications (
      recipient_id, actor_id, target_role, type, title, description, link_to, metadata
    ) values (
      null, new.partner_id, 'admin', 'property',
      'New Property Listing Pending Review · ' || new.reference_id,
      new.title || ' in ' || new.neighbourhood || ', ' || new.state || '.',
      '/admin',
      jsonb_build_object('listing_id', new.id, 'reference_id', new.reference_id)
    );
  end if;
  return new;
end;
$$;

drop trigger if exists trg_notify_admins_listing_submitted on public.property_listings;
create trigger trg_notify_admins_listing_submitted
  after insert on public.property_listings
  for each row execute function public.notify_admins_on_listing_submitted();

-- 4. User Content & Safety Reports + Immutable Admin Audit Logs
create table if not exists public.user_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  target_type text not null check (
    target_type in ('post', 'comment', 'listing', 'roommate_profile', 'user', 'message')
  ),
  target_id uuid not null,
  target_user_id uuid references public.profiles(id) on delete set null,
  reason text not null check (
    reason in (
      'Spam or Scam',
      'Misleading Listing / Fake Property',
      'Intermediary Agent Violation',
      'Harassment or Abuse',
      'Inappropriate Content',
      'Safety Concern',
      'Other'
    )
  ),
  details text not null default '',
  status text not null default 'Open'
    check (status in ('Open', 'Under Review', 'Action Taken', 'Dismissed')),
  reviewed_by uuid references public.profiles(id) on delete set null,
  resolution_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists idx_user_reports_unique_per_target
  on public.user_reports (reporter_id, target_type, target_id);

create index if not exists idx_user_reports_status
  on public.user_reports (status, created_at desc);

create index if not exists idx_user_reports_target_user
  on public.user_reports (target_user_id)
  where target_user_id is not null;

drop trigger if exists trg_user_reports_updated_at on public.user_reports;
create trigger trg_user_reports_updated_at
  before update on public.user_reports
  for each row execute function public.set_updated_at();

create table if not exists public.admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null references public.profiles(id) on delete restrict,
  action text not null,
  target_type text not null,
  target_id uuid,
  reason text not null default '',
  before_state jsonb,
  after_state jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_admin_audit_logs_time
  on public.admin_audit_logs (created_at desc);

create index if not exists idx_admin_audit_logs_target
  on public.admin_audit_logs (target_type, target_id, created_at desc);

create index if not exists idx_admin_audit_logs_admin
  on public.admin_audit_logs (admin_id, created_at desc);

drop trigger if exists trg_admin_audit_logs_immutable on public.admin_audit_logs;
create trigger trg_admin_audit_logs_immutable
  before update or delete on public.admin_audit_logs
  for each row execute function public.reject_mutation_append_only();

-- =============================================================================
-- 5. Authoritative Admin Operations RPCs (All guarded by is_admin() & audit-logged)
-- =============================================================================

-- 5a. Admin Pulse Adjustment
create or replace function public.admin_adjust_pulse(
  p_target_user_id uuid,
  p_delta numeric,
  p_reason text
)
returns numeric
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin_id uuid := auth.uid();
  v_before numeric(14,4);
  v_after numeric(14,4);
begin
  if not public.is_admin() then
    raise exception 'Forbidden: Admin permissions required';
  end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 5 then
    raise exception 'A clear moderation reason (at least 5 characters) is required';
  end if;

  select score into v_before from public.pulse_balances where user_id = p_target_user_id;

  v_after := public.apply_pulse_event(
    p_user_id => p_target_user_id,
    p_actor_id => v_admin_id,
    p_event_type => 'admin_adjustment',
    p_category => 'Administration',
    p_delta => p_delta,
    p_reason => btrim(p_reason),
    p_source_table => 'profiles',
    p_source_id => p_target_user_id,
    p_idempotency_key => null,
    p_is_admin_adjustment => true,
    p_admin_id => v_admin_id
  );

  insert into public.admin_audit_logs (
    admin_id, action, target_type, target_id, reason, before_state, after_state
  ) values (
    v_admin_id, 'pulse.adjusted', 'profile', p_target_user_id, btrim(p_reason),
    jsonb_build_object('pulse_score', v_before),
    jsonb_build_object('pulse_score', v_after)
  );

  insert into public.notifications (
    recipient_id, actor_id, target_role, type, title, description, link_to, metadata
  ) values (
    p_target_user_id, v_admin_id, 'user', 'pulse',
    'Pulse standing updated',
    btrim(p_reason),
    '/pulse',
    jsonb_build_object('before', v_before, 'after', v_after)
  );

  return v_after;
end;
$$;

revoke all on function public.admin_adjust_pulse(uuid,numeric,text) from public, anon;
grant execute on function public.admin_adjust_pulse(uuid,numeric,text) to authenticated;

-- 5b. Admin Freeze / Unfreeze Pulse
create or replace function public.admin_set_pulse_freeze(
  p_target_user_id uuid,
  p_frozen boolean,
  p_reason text default ''
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin_id uuid := auth.uid();
  v_before boolean;
begin
  if not public.is_admin() then
    raise exception 'Forbidden: Admin permissions required';
  end if;

  insert into public.pulse_balances (user_id, score)
  values (p_target_user_id, 100.0000)
  on conflict (user_id) do nothing;

  select is_frozen into v_before from public.pulse_balances where user_id = p_target_user_id;

  update public.pulse_balances
  set is_frozen = p_frozen,
      freeze_reason = case when p_frozen then nullif(btrim(p_reason), '') else null end,
      frozen_by = case when p_frozen then v_admin_id else null end,
      frozen_at = case when p_frozen then now() else null end,
      updated_at = now()
  where user_id = p_target_user_id;

  insert into public.admin_audit_logs (
    admin_id, action, target_type, target_id, reason, before_state, after_state
  ) values (
    v_admin_id,
    case when p_frozen then 'pulse.frozen' else 'pulse.unfrozen' end,
    'profile', p_target_user_id, coalesce(btrim(p_reason), ''),
    jsonb_build_object('is_frozen', v_before),
    jsonb_build_object('is_frozen', p_frozen)
  );

  return p_frozen;
end;
$$;

revoke all on function public.admin_set_pulse_freeze(uuid,boolean,text) from public, anon;
grant execute on function public.admin_set_pulse_freeze(uuid,boolean,text) to authenticated;

-- 5c. Admin Review Partner Application
create or replace function public.admin_review_partner_application(
  p_application_id uuid,
  p_status text,
  p_rejection_reason text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin_id uuid := auth.uid();
  v_app public.partner_applications%rowtype;
begin
  if not public.is_admin() then
    raise exception 'Forbidden: Admin permissions required';
  end if;
  if p_status not in ('Under Verification', 'Approved', 'Rejected') then
    raise exception 'Invalid partner review status: %', p_status;
  end if;
  if p_status = 'Rejected' and char_length(btrim(coalesce(p_rejection_reason, ''))) < 5 then
    raise exception 'Rejection reason is required when rejecting a partner application';
  end if;

  select * into v_app from public.partner_applications where id = p_application_id for update;
  if not found then
    raise exception 'Partner application not found';
  end if;

  update public.partner_applications
  set status = p_status,
      reviewed_by = v_admin_id,
      reviewed_at = now(),
      rejection_reason = case when p_status = 'Rejected' then btrim(p_rejection_reason) else null end
  where id = p_application_id;

  insert into public.admin_audit_logs (
    admin_id, action, target_type, target_id, reason, before_state, after_state
  ) values (
    v_admin_id, 'partner_application.' || lower(replace(p_status, ' ', '_')),
    'partner_application', p_application_id,
    coalesce(btrim(p_rejection_reason), 'Partner review decision'),
    jsonb_build_object('status', v_app.status),
    jsonb_build_object('status', p_status)
  );

  insert into public.notifications (
    recipient_id, actor_id, target_role, type, title, description, link_to, metadata
  ) values (
    v_app.user_id, v_admin_id, 'user', 'partner_application',
    'Partner application ' || lower(p_status),
    case
      when p_status = 'Approved' then 'Your Syntonía Partner account is approved. You can now manage listings in Partner Space.'
      when p_status = 'Rejected' then 'Partner verification update: ' || btrim(p_rejection_reason)
      else 'Your partner verification documents are currently under review.'
    end,
    case when p_status = 'Approved' then '/partner-space' else '/partner' end,
    jsonb_build_object('application_id', p_application_id, 'status', p_status)
  );

  return p_application_id;
end;
$$;

revoke all on function public.admin_review_partner_application(uuid,text,text) from public, anon;
grant execute on function public.admin_review_partner_application(uuid,text,text) to authenticated;

-- 5d. Admin Review Property Listing
create or replace function public.admin_review_property_listing(
  p_listing_id uuid,
  p_approval_status text,
  p_verified_by_syntonia boolean default null,
  p_featured boolean default null,
  p_reason text default ''
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin_id uuid := auth.uid();
  v_listing public.property_listings%rowtype;
begin
  if not public.is_admin() then
    raise exception 'Forbidden: Admin permissions required';
  end if;
  if p_approval_status not in ('Pending Admin Review', 'Approved', 'Rejected', 'Suspended') then
    raise exception 'Invalid approval_status: %', p_approval_status;
  end if;

  select * into v_listing from public.property_listings where id = p_listing_id for update;
  if not found then
    raise exception 'Property listing not found';
  end if;

  update public.property_listings
  set approval_status = p_approval_status,
      verified_by_syntonia = coalesce(p_verified_by_syntonia, verified_by_syntonia),
      featured = coalesce(p_featured, featured),
      reviewed_by = v_admin_id,
      reviewed_at = now()
  where id = p_listing_id;

  insert into public.admin_audit_logs (
    admin_id, action, target_type, target_id, reason, before_state, after_state
  ) values (
    v_admin_id, 'property_listing.reviewed', 'property_listing', p_listing_id,
    coalesce(btrim(p_reason), ''),
    jsonb_build_object('approval_status', v_listing.approval_status, 'verified', v_listing.verified_by_syntonia),
    jsonb_build_object('approval_status', p_approval_status, 'verified', coalesce(p_verified_by_syntonia, v_listing.verified_by_syntonia))
  );

  insert into public.notifications (
    recipient_id, actor_id, target_role, type, title, description, link_to, metadata
  ) values (
    v_listing.partner_id, v_admin_id, 'user', 'property',
    'Listing ' || v_listing.reference_id || ': ' || p_approval_status,
    coalesce(nullif(btrim(p_reason), ''), 'Admin updated the review status of your property listing.'),
    '/partner-space',
    jsonb_build_object('listing_id', p_listing_id, 'approval_status', p_approval_status)
  );

  return p_listing_id;
end;
$$;

revoke all on function public.admin_review_property_listing(uuid,text,boolean,boolean,text) from public, anon;
grant execute on function public.admin_review_property_listing(uuid,text,boolean,boolean,text) to authenticated;

-- 5e. Admin Update Property Request & Forward Partner Match
create or replace function public.admin_update_property_request(
  p_request_id uuid,
  p_status text,
  p_message text default null,
  p_forward_response_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin_id uuid := auth.uid();
  v_req public.property_requests%rowtype;
  v_update_msg text;
begin
  if not public.is_admin() then
    raise exception 'Forbidden: Admin permissions required';
  end if;
  if p_status not in ('New Request','Sourcing in Progress','Property Found','Contacted','Fulfilled','Closed','Cancelled') then
    raise exception 'Invalid property request status: %', p_status;
  end if;

  select * into v_req from public.property_requests where id = p_request_id for update;
  if not found then
    raise exception 'Property request not found';
  end if;

  update public.property_requests
  set status = p_status
  where id = p_request_id;

  if p_forward_response_id is not null then
    update public.property_request_responses
    set forwarded_to_requester = true
    where id = p_forward_response_id
      and request_id = p_request_id;

    if not found then
      raise exception 'Partner response not found for this property request';
    end if;
  end if;

  v_update_msg := coalesce(
    nullif(btrim(p_message), ''),
    case
      when p_forward_response_id is not null then 'Syntonía Administration forwarded a verified matching property option to you.'
      else 'Request status updated to ' || p_status || '.'
    end
  );

  insert into public.property_request_updates (
    request_id, author_id, author_label, message, status_snapshot, forwarded_response_id
  ) values (
    p_request_id, v_admin_id, 'Syntonía Administration', v_update_msg, p_status, p_forward_response_id
  );

  insert into public.admin_audit_logs (
    admin_id, action, target_type, target_id, reason, before_state, after_state
  ) values (
    v_admin_id, 'property_request.updated', 'property_request', p_request_id, v_update_msg,
    jsonb_build_object('status', v_req.status),
    jsonb_build_object('status', p_status, 'forwarded_response_id', p_forward_response_id)
  );

  insert into public.notifications (
    recipient_id, actor_id, target_role, type, title, description, link_to, metadata
  ) values (
    v_req.requester_id, v_admin_id, 'user', 'request_update',
    'Property request ' || v_req.reference_id || ' updated',
    v_update_msg,
    '/my-requests',
    jsonb_build_object('request_id', p_request_id, 'status', p_status)
  );

  return p_request_id;
end;
$$;

revoke all on function public.admin_update_property_request(uuid,text,text,uuid) from public, anon;
grant execute on function public.admin_update_property_request(uuid,text,text,uuid) to authenticated;

-- 5f. Admin Resolve User Report & Apply Moderation Action
create or replace function public.admin_resolve_user_report(
  p_report_id uuid,
  p_status text,
  p_moderation_action text default 'none',
  p_resolution_note text default ''
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin_id uuid := auth.uid();
  v_report public.user_reports%rowtype;
begin
  if not public.is_admin() then
    raise exception 'Forbidden: Admin permissions required';
  end if;
  if p_status not in ('Under Review', 'Action Taken', 'Dismissed') then
    raise exception 'Invalid report status: %', p_status;
  end if;
  if p_moderation_action not in ('none', 'flag', 'remove') then
    raise exception 'Invalid moderation action: %', p_moderation_action;
  end if;

  select * into v_report from public.user_reports where id = p_report_id for update;
  if not found then
    raise exception 'Report not found';
  end if;

  update public.user_reports
  set status = p_status,
      reviewed_by = v_admin_id,
      resolution_note = nullif(btrim(p_resolution_note), '')
  where id = p_report_id;

  if p_moderation_action in ('flag', 'remove') then
    if v_report.target_type = 'post' then
      update public.social_posts
      set moderation_status = case when p_moderation_action = 'remove' then 'removed' else 'flagged' end
      where id = v_report.target_id;
    elsif v_report.target_type = 'comment' then
      update public.post_comments
      set moderation_status = case when p_moderation_action = 'remove' then 'removed' else 'flagged' end
      where id = v_report.target_id;
    elsif v_report.target_type = 'roommate_profile' then
      update public.roommate_profiles
      set moderation_status = case when p_moderation_action = 'remove' then 'removed' else 'flagged' end
      where id = v_report.target_id;
    elsif v_report.target_type = 'listing' and p_moderation_action = 'remove' then
      update public.property_listings
      set approval_status = 'Suspended', reviewed_by = v_admin_id, reviewed_at = now()
      where id = v_report.target_id;
    end if;
  end if;

  insert into public.admin_audit_logs (
    admin_id, action, target_type, target_id, reason, before_state, after_state
  ) values (
    v_admin_id, 'user_report.resolved', 'user_report', p_report_id,
    coalesce(btrim(p_resolution_note), p_moderation_action),
    jsonb_build_object('status', v_report.status),
    jsonb_build_object('status', p_status, 'moderation_action', p_moderation_action)
  );

  return p_report_id;
end;
$$;

revoke all on function public.admin_resolve_user_report(uuid,text,text,text) from public, anon;
grant execute on function public.admin_resolve_user_report(uuid,text,text,text) to authenticated;

-- 5g. Admin Update Advocacy Complaint & Append Case Log
create or replace function public.admin_update_advocacy_complaint(
  p_complaint_id uuid,
  p_status text,
  p_assigned_officer_id uuid default null,
  p_assigned_officer_label text default null,
  p_note text default '',
  p_is_internal_note boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin_id uuid := auth.uid();
  v_case public.advocacy_complaints%rowtype;
  v_officer_label text;
begin
  if not public.is_admin() then
    raise exception 'Forbidden: Admin permissions required';
  end if;
  if p_status not in ('Submitted', 'Under Review', 'In Progress', 'Resolved') then
    raise exception 'Invalid advocacy status: %', p_status;
  end if;

  select * into v_case from public.advocacy_complaints where id = p_complaint_id for update;
  if not found then
    raise exception 'Advocacy complaint not found';
  end if;

  v_officer_label := coalesce(nullif(btrim(p_assigned_officer_label), ''), v_case.assigned_officer_label);

  update public.advocacy_complaints
  set status = p_status,
      assigned_officer_id = coalesce(p_assigned_officer_id, assigned_officer_id),
      assigned_officer_label = v_officer_label
  where id = p_complaint_id;

  if char_length(btrim(coalesce(p_note, ''))) > 0 then
    insert into public.advocacy_action_logs (
      complaint_id, actor_id, actor_label, status_snapshot, note, is_internal_note
    ) values (
      p_complaint_id, v_admin_id, v_officer_label, p_status, btrim(p_note), p_is_internal_note
    );
  end if;

  insert into public.admin_audit_logs (
    admin_id, action, target_type, target_id, reason, before_state, after_state
  ) values (
    v_admin_id, 'advocacy_complaint.updated', 'advocacy_complaint', p_complaint_id,
    coalesce(nullif(btrim(p_note), ''), 'Status updated to ' || p_status),
    jsonb_build_object('status', v_case.status, 'officer', v_case.assigned_officer_label),
    jsonb_build_object('status', p_status, 'officer', v_officer_label)
  );

  if not p_is_internal_note then
    insert into public.notifications (
      recipient_id, actor_id, target_role, type, title, description, link_to, metadata
    ) values (
      v_case.user_id, v_admin_id, 'user', 'complaint',
      'Advocacy case ' || v_case.reference_id || ' updated',
      coalesce(nullif(btrim(p_note), ''), 'Status moved to ' || p_status || '.'),
      '/advocacy',
      jsonb_build_object('complaint_id', p_complaint_id, 'status', p_status)
    );
  end if;

  return p_complaint_id;
end;
$$;

revoke all on function public.admin_update_advocacy_complaint(uuid,text,uuid,text,text,boolean) from public, anon;
grant execute on function public.admin_update_advocacy_complaint(uuid,text,uuid,text,text,boolean) to authenticated;

-- 5h. Admin User Management (Roles, Official Verification, Suspension / Banning)
create or replace function public.admin_manage_user(
  p_target_user_id uuid,
  p_account_type text default null,
  p_account_status text default null,
  p_is_official boolean default null,
  p_reason text default '',
  p_suspended_until timestamptz default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin_id uuid := auth.uid();
  v_user public.profiles%rowtype;
  v_next_type text;
  v_next_status text;
  v_next_official boolean;
begin
  if not public.is_admin() then
    raise exception 'Forbidden: Admin permissions required';
  end if;

  select * into v_user from public.profiles where id = p_target_user_id for update;
  if not found then
    raise exception 'Target user profile not found';
  end if;

  v_next_type := coalesce(p_account_type, v_user.account_type);
  v_next_status := coalesce(p_account_status, v_user.account_status);
  v_next_official := coalesce(p_is_official, v_user.is_official);

  if v_next_type not in ('tenant', 'partner', 'admin') then
    raise exception 'Invalid account_type: %', v_next_type;
  end if;
  if v_next_status not in ('active', 'suspended', 'banned') then
    raise exception 'Invalid account_status: %', v_next_status;
  end if;
  if v_next_status = 'suspended' and p_suspended_until is not null and p_suspended_until <= now() then
    raise exception 'Suspension expiry timestamp must be in the future';
  end if;

  if p_target_user_id = v_admin_id and (v_next_type <> 'admin' or v_next_status <> 'active') then
    raise exception 'Administrators cannot demote or suspend their own active admin session';
  end if;

  update public.profiles
  set account_type = v_next_type,
      account_status = v_next_status,
      status_reason = case when v_next_status = 'active' then null else nullif(btrim(p_reason), '') end,
      suspended_until = case when v_next_status = 'suspended' then p_suspended_until else null end,
      is_official = v_next_official
  where id = p_target_user_id;

  insert into public.admin_audit_logs (
    admin_id, action, target_type, target_id, reason, before_state, after_state
  ) values (
    v_admin_id, 'user.managed', 'profile', p_target_user_id,
    coalesce(btrim(p_reason), 'User account management update'),
    jsonb_build_object(
      'account_type', v_user.account_type,
      'account_status', v_user.account_status,
      'suspended_until', v_user.suspended_until,
      'is_official', v_user.is_official
    ),
    jsonb_build_object(
      'account_type', v_next_type,
      'account_status', v_next_status,
      'suspended_until', case when v_next_status = 'suspended' then p_suspended_until else null end,
      'is_official', v_next_official
    )
  );

  if v_next_status <> v_user.account_status then
    insert into public.notifications (
      recipient_id, actor_id, target_role, type, title, description, link_to
    ) values (
      p_target_user_id, v_admin_id, 'user', 'security',
      'Account status updated to ' || v_next_status,
      coalesce(nullif(btrim(p_reason), ''), 'Please contact Syntonía Support for assistance.'),
      '/profile'
    );
  end if;

  return p_target_user_id;
end;
$$;

revoke all on function public.admin_manage_user(uuid,text,text,boolean,text,timestamptz) from public, anon;
grant execute on function public.admin_manage_user(uuid,text,text,boolean,text,timestamptz) to authenticated;

-- 5i. Admin Review Advertiser Profile
create or replace function public.admin_review_advertiser(
  p_advertiser_id uuid,
  p_status text,
  p_admin_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin_id uuid := auth.uid();
  v_adv public.advertisers%rowtype;
begin
  if not public.is_admin() then
    raise exception 'Forbidden: Admin permissions required';
  end if;
  if p_status not in ('Approved', 'Rejected', 'Suspended', 'Pending Review') then
    raise exception 'Invalid advertiser status: %', p_status;
  end if;

  select * into v_adv from public.advertisers where id = p_advertiser_id for update;
  if not found then
    raise exception 'Advertiser not found';
  end if;

  update public.advertisers
  set status = p_status,
      admin_notes = coalesce(nullif(btrim(p_admin_notes), ''), admin_notes),
      reviewed_by = v_admin_id,
      reviewed_at = now()
  where id = p_advertiser_id;

  insert into public.admin_audit_logs (
    admin_id, action, target_type, target_id, reason, before_state, after_state
  ) values (
    v_admin_id, 'advertiser.reviewed', 'advertiser', p_advertiser_id,
    coalesce(btrim(p_admin_notes), 'Advertiser status updated to ' || p_status),
    jsonb_build_object('status', v_adv.status),
    jsonb_build_object('status', p_status)
  );

  if v_adv.user_id is not null then
    insert into public.notifications (
      recipient_id, actor_id, target_role, type, title, description, link_to, metadata
    ) values (
      v_adv.user_id, v_admin_id, 'user', 'advertising',
      'Advertiser profile ' || lower(p_status),
      coalesce(nullif(btrim(p_admin_notes), ''), 'Your Syntonía advertiser profile status is now ' || p_status || '.'),
      '/explore',
      jsonb_build_object('advertiser_id', p_advertiser_id, 'status', p_status)
    );
  end if;

  return p_advertiser_id;
end;
$$;

revoke all on function public.admin_review_advertiser(uuid,text,text) from public, anon;
grant execute on function public.admin_review_advertiser(uuid,text,text) to authenticated;

-- 5j. Admin Review Featured Space Ad Campaign
create or replace function public.admin_review_ad_campaign(
  p_ad_id uuid,
  p_campaign_status text,
  p_starts_at timestamptz default null,
  p_ends_at timestamptz default null,
  p_is_active boolean default null,
  p_rejection_reason text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin_id uuid := auth.uid();
  v_ad public.featured_space_ads%rowtype;
  v_next_start timestamptz;
  v_next_end timestamptz;
  v_next_active boolean;
begin
  if not public.is_admin() then
    raise exception 'Forbidden: Admin permissions required';
  end if;
  if p_campaign_status not in ('Draft', 'Pending Review', 'Approved', 'Rejected', 'Paused', 'Expired') then
    raise exception 'Invalid campaign_status: %', p_campaign_status;
  end if;
  if p_campaign_status = 'Rejected' and char_length(btrim(coalesce(p_rejection_reason, ''))) < 5 then
    raise exception 'Rejection reason is required when rejecting a campaign';
  end if;

  select * into v_ad from public.featured_space_ads where id = p_ad_id for update;
  if not found then
    raise exception 'Featured Space campaign not found';
  end if;

  v_next_start := coalesce(p_starts_at, v_ad.starts_at);
  v_next_end := coalesce(p_ends_at, v_ad.ends_at);
  if v_next_start is not null and v_next_end is not null and v_next_end <= v_next_start then
    raise exception 'Campaign end date must be after start date';
  end if;

  v_next_active := coalesce(p_is_active, p_campaign_status = 'Approved');
  if p_campaign_status <> 'Approved' then
    v_next_active := false;
  end if;

  update public.featured_space_ads
  set campaign_status = p_campaign_status,
      starts_at = v_next_start,
      ends_at = v_next_end,
      is_active = v_next_active,
      rejection_reason = case when p_campaign_status = 'Rejected' then btrim(p_rejection_reason) else null end,
      reviewed_by = v_admin_id,
      reviewed_at = now()
  where id = p_ad_id;

  insert into public.admin_audit_logs (
    admin_id, action, target_type, target_id, reason, before_state, after_state
  ) values (
    v_admin_id, 'ad_campaign.reviewed', 'featured_space_ad', p_ad_id,
    coalesce(btrim(p_rejection_reason), 'Campaign status updated to ' || p_campaign_status),
    jsonb_build_object('campaign_status', v_ad.campaign_status, 'is_active', v_ad.is_active),
    jsonb_build_object('campaign_status', p_campaign_status, 'is_active', v_next_active, 'starts_at', v_next_start, 'ends_at', v_next_end)
  );

  if v_ad.submitted_by is not null then
    insert into public.notifications (
      recipient_id, actor_id, target_role, type, title, description, link_to, metadata
    ) values (
      v_ad.submitted_by, v_admin_id, 'user', 'advertising',
      'Ad campaign "' || v_ad.headline || '": ' || p_campaign_status,
      coalesce(nullif(btrim(p_rejection_reason), ''), 'Your Featured Space campaign status is now ' || p_campaign_status || '.'),
      '/explore',
      jsonb_build_object('ad_id', p_ad_id, 'campaign_status', p_campaign_status)
    );
  end if;

  return p_ad_id;
end;
$$;

revoke all on function public.admin_review_ad_campaign(uuid,text,timestamptz,timestamptz,boolean,text) from public, anon;
grant execute on function public.admin_review_ad_campaign(uuid,text,timestamptz,timestamptz,boolean,text) to authenticated;

-- 5k. Admin Update Advertising Enquiry
create or replace function public.admin_update_ad_enquiry(
  p_enquiry_id uuid,
  p_status text,
  p_admin_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin_id uuid := auth.uid();
  v_enq public.ad_enquiries%rowtype;
begin
  if not public.is_admin() then
    raise exception 'Forbidden: Admin permissions required';
  end if;
  if p_status not in ('New', 'Contacted', 'Converted', 'Closed') then
    raise exception 'Invalid ad enquiry status: %', p_status;
  end if;

  select * into v_enq from public.ad_enquiries where id = p_enquiry_id for update;
  if not found then
    raise exception 'Advertising enquiry not found';
  end if;

  update public.ad_enquiries
  set status = p_status,
      admin_notes = coalesce(nullif(btrim(p_admin_notes), ''), admin_notes),
      handled_by = v_admin_id,
      handled_at = now()
  where id = p_enquiry_id;

  insert into public.admin_audit_logs (
    admin_id, action, target_type, target_id, reason, before_state, after_state
  ) values (
    v_admin_id, 'ad_enquiry.updated', 'ad_enquiry', p_enquiry_id,
    coalesce(btrim(p_admin_notes), 'Enquiry status updated to ' || p_status),
    jsonb_build_object('status', v_enq.status),
    jsonb_build_object('status', p_status)
  );

  return p_enquiry_id;
end;
$$;

revoke all on function public.admin_update_ad_enquiry(uuid,text,text) from public, anon;
grant execute on function public.admin_update_ad_enquiry(uuid,text,text) to authenticated;
