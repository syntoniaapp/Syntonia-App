-- =============================================================================
-- MIGRATION 0005: Roommates, Preferences, Matching & Private Messaging
-- Status: AUTHORITATIVE — Execute step 5 of 8 in supabase/migrations/
-- =============================================================================

-- 1. Roommate Profiles & Lifestyle Preferences
create table if not exists public.roommate_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  age integer not null check (age between 18 and 99),
  gender text not null check (gender in ('Male', 'Female')),
  status text not null check (status in ('Student', 'Working Professional')),
  occupation_or_school text not null,
  state text not null,
  preferred_location text not null,
  preferred_accommodation_type text not null default '2-Bedroom Flat',
  has_accommodation boolean not null default false,
  budget_min_naira bigint not null check (budget_min_naira >= 1000 and budget_min_naira <= 5000000000),
  budget_max_naira bigint not null check (budget_max_naira >= budget_min_naira and budget_max_naira <= 5000000000),
  sharing_count integer not null default 1 check (sharing_count between 1 and 10),
  preferred_age_range text not null default '20-30',
  gender_preference text not null default 'Any Gender'
    check (gender_preference in ('Male Only', 'Female Only', 'Any Gender')),
  cleanliness text not null default 'Moderate'
    check (cleanliness in ('Very Tidy', 'Moderate', 'Flexible')),
  smoking text not null default 'Non-Smoker'
    check (smoking in ('Non-Smoker', 'Outdoor Only', 'No Preference')),
  sleeping_habits text not null default 'Flexible'
    check (sleeping_habits in ('Early Bird', 'Night Owl', 'Flexible')),
  schedule text not null default '',
  lifestyle_tags text[] not null default '{}',
  bio text not null,
  expectations text not null default '',
  is_active boolean not null default true,
  moderation_status text not null default 'active'
    check (moderation_status in ('active', 'flagged', 'removed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint roommate_bio_length check (char_length(btrim(bio)) between 20 and 2500),
  constraint roommate_expectations_chars check (char_length(expectations) <= 1200)
);

create index if not exists idx_roommate_profiles_browse
  on public.roommate_profiles (is_active, moderation_status, state, status, gender, budget_min_naira);

drop trigger if exists trg_roommate_profiles_updated_at on public.roommate_profiles;
create trigger trg_roommate_profiles_updated_at
  before update on public.roommate_profiles
  for each row execute function public.set_updated_at();

create or replace function public.guard_roommate_profile_fields()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user not in ('postgres', 'supabase_admin') and not public.is_admin() then
    new.user_id := old.user_id;
    new.moderation_status := old.moderation_status;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_roommate_profile_fields on public.roommate_profiles;
create trigger trg_guard_roommate_profile_fields
  before update on public.roommate_profiles
  for each row execute function public.guard_roommate_profile_fields();

-- 2. Roommate Match / Interest Expressions
create table if not exists public.roommate_interests (
  sender_id uuid not null references public.profiles(id) on delete cascade,
  roommate_profile_id uuid not null references public.roommate_profiles(id) on delete cascade,
  status text not null default 'sent' check (status in ('sent', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (sender_id, roommate_profile_id)
);

create index if not exists idx_roommate_interests_target
  on public.roommate_interests (roommate_profile_id, created_at desc);

drop trigger if exists trg_roommate_interests_updated_at on public.roommate_interests;
create trigger trg_roommate_interests_updated_at
  before update on public.roommate_interests
  for each row execute function public.set_updated_at();

create or replace function public.validate_roommate_interest()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_target_user_id uuid;
  v_is_active boolean;
  v_mod_status text;
begin
  select user_id, is_active, moderation_status
  into v_target_user_id, v_is_active, v_mod_status
  from public.roommate_profiles
  where id = new.roommate_profile_id;

  if v_target_user_id is null then
    raise exception 'Target roommate profile not found';
  end if;

  if tg_op = 'INSERT' then
    if not v_is_active or v_mod_status <> 'active' then
      raise exception 'Cannot express interest in an inactive roommate profile';
    end if;
    if v_target_user_id = new.sender_id then
      raise exception 'Users cannot send roommate interest to their own profile';
    end if;
  end if;

  if tg_op = 'UPDATE' and current_user not in ('postgres', 'supabase_admin') and not public.is_admin() then
    -- Only the target roommate profile owner may accept or decline
    if auth.uid() <> v_target_user_id then
      raise exception 'Only the recipient of a roommate interest may accept or decline it';
    end if;
    new.sender_id := old.sender_id;
    new.roommate_profile_id := old.roommate_profile_id;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_validate_roommate_interest on public.roommate_interests;
create trigger trg_validate_roommate_interest
  before insert or update on public.roommate_interests
  for each row execute function public.validate_roommate_interest();

-- 3. Private Conversations & Messaging (Roommates, Advocacy, Direct)
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references public.profiles(id) on delete cascade,
  context_type text not null default 'direct'
    check (context_type in ('roommate', 'advocacy', 'property', 'direct')),
  context_label text not null default 'Direct Message',
  roommate_profile_id uuid references public.roommate_profiles(id) on delete set null,
  last_message_preview text not null default '',
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists idx_conversations_last_message
  on public.conversations (last_message_at desc);

create index if not exists idx_conversations_created_by
  on public.conversations (created_by);

create index if not exists idx_conversations_roommate_profile
  on public.conversations (roommate_profile_id)
  where roommate_profile_id is not null;

create table if not exists public.conversation_participants (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  unread_count integer not null default 0 check (unread_count >= 0),
  last_read_at timestamptz,
  joined_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);

create index if not exists idx_conversation_participants_user
  on public.conversation_participants (user_id, conversation_id);

create or replace function public.guard_conversation_participant_update()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user not in ('postgres', 'supabase_admin') and not public.is_admin() then
    new.conversation_id := old.conversation_id;
    new.user_id := old.user_id;
    new.joined_at := old.joined_at;
    if new.unread_count > old.unread_count then
      new.unread_count := old.unread_count;
    end if;
    if new.unread_count = 0 and old.unread_count > 0 and new.last_read_at is null then
      new.last_read_at := now();
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_conversation_participant_update on public.conversation_participants;
create trigger trg_guard_conversation_participant_update
  before update on public.conversation_participants
  for each row execute function public.guard_conversation_participant_update();

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  deleted_at timestamptz,
  constraint message_body_length check (char_length(btrim(body)) between 1 and 2000)
);

create index if not exists idx_messages_conversation_time
  on public.messages (conversation_id, created_at asc);

create index if not exists idx_messages_sender
  on public.messages (sender_id, created_at desc);

create or replace function public.guard_message_update()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user not in ('postgres', 'supabase_admin') and not public.is_admin() then
    new.conversation_id := old.conversation_id;
    new.sender_id := old.sender_id;
    new.created_at := old.created_at;
    if new.body is distinct from old.body and new.edited_at is null then
      new.edited_at := now();
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_message_update on public.messages;
create trigger trg_guard_message_update
  before update on public.messages
  for each row execute function public.guard_message_update();

-- Helper for non-recursive participant RLS
create or replace function public.is_conversation_participant(target_conversation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.conversation_participants cp
    where cp.conversation_id = target_conversation_id
      and cp.user_id = auth.uid()
  );
$$;

-- Update conversation timestamp & recipient unread counters on new message
create or replace function public.handle_new_message()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.conversations
  set last_message_preview = left(new.body, 160),
      last_message_at = new.created_at
  where id = new.conversation_id;

  update public.conversation_participants
  set unread_count = unread_count + 1
  where conversation_id = new.conversation_id
    and user_id <> new.sender_id;

  return new;
end;
$$;

drop trigger if exists trg_handle_new_message on public.messages;
create trigger trg_handle_new_message
  after insert on public.messages
  for each row execute function public.handle_new_message();
