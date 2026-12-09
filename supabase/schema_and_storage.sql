-- =============================================================================
-- OBSOLETE / SUPERSEDED DRAFT — DO NOT EXECUTE
-- =============================================================================
-- This early 5-table draft has been completely superseded by the authoritative
-- numbered migrations in supabase/migrations/0001 through 0008.
-- Do NOT run this file in Supabase SQL Editor or alongside 0001–0008: it stores
-- sensitive PII on public.profiles, omits age/suspension guards, permits
-- unsafe Storage deletions, and conflicts with the 42-table production schema.
-- =============================================================================

create extension if not exists "pgcrypto";

-- Helper: count meaningful alphanumeric words
create or replace function public.syntonia_word_count(input_text text)
returns integer
language sql
immutable
as $$
  select coalesce(
    array_length(
      regexp_split_to_array(
        trim(regexp_replace(coalesce(input_text, ''), '[^\w\s]+', ' ', 'g')),
        '\s+'
      ),
      1
    ),
    0
  );
$$;

-- =============================================================================
-- 1. PROFILES
-- =============================================================================
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  username text not null unique,
  email text not null unique,
  phone text not null,
  bio text not null default '',
  state text not null default 'Lagos',
  city text not null default '',
  avatar_url text,
  account_type text not null default 'tenant' check (account_type in ('tenant', 'partner', 'admin')),
  onboarding_completed boolean not null default false,
  created_at timestamptz not null default now(),
  constraint profiles_full_name_words check (public.syntonia_word_count(full_name) >= 2),
  constraint profiles_username_format check (username ~ '^[a-z0-9_]{3,24}$'),
  constraint profiles_bio_length check (char_length(bio) <= 500)
);

alter table public.profiles enable row level security;

create policy "Profiles readable by anyone"
  on public.profiles for select
  using (true);

create policy "Users insert own profile"
  on public.profiles for insert
  with check (auth.uid() = id);

create policy "Users update own profile"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- =============================================================================
-- 2. PROPERTY LISTINGS (5–10 images, >=5 title words, >=30 description words)
-- =============================================================================
create table if not exists public.property_listings (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references public.profiles(id) on delete cascade,
  reference_id text not null unique,
  title text not null,
  category text not null check (category in ('apartments', 'shortlets', 'offices', 'shops')),
  property_type text not null,
  description text not null,
  state text not null,
  city text not null,
  neighbourhood text not null,
  address_description text not null,
  price_naira bigint not null check (price_naira >= 1000 and price_naira <= 5000000000),
  duration text not null check (duration in ('per annum', 'per night', 'per month')),
  availability text not null default 'Available' check (availability in ('Available', 'Rented', 'Unavailable')),
  bedrooms integer not null default 1 check (bedrooms between 0 and 50),
  bathrooms integer not null default 1 check (bathrooms between 0 and 50),
  toilets integer not null default 1 check (toilets between 0 and 50),
  parking_spaces integer not null default 0 check (parking_spaces between 0 and 100),
  images jsonb not null default '[]'::jsonb,
  approval_status text not null default 'Pending Admin Review',
  created_at timestamptz not null default now(),
  constraint listing_title_words check (public.syntonia_word_count(title) >= 5),
  constraint listing_description_words check (public.syntonia_word_count(description) >= 30),
  constraint listing_images_count check (jsonb_typeof(images) = 'array' and jsonb_array_length(images) between 5 and 10)
);

alter table public.property_listings enable row level security;

create policy "Approved listings readable publicly; partners read own"
  on public.property_listings for select
  using (approval_status = 'Approved' or auth.uid() = partner_id);

create policy "Authenticated partners insert own listings"
  on public.property_listings for insert
  with check (auth.uid() = partner_id);

create policy "Partners update own listings"
  on public.property_listings for update
  using (auth.uid() = partner_id)
  with check (auth.uid() = partner_id);

-- =============================================================================
-- 3. SOCIAL POSTS & COMMENTS (>=10 post words, >=3 comment words)
-- =============================================================================
create table if not exists public.social_posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  category text not null,
  content text not null,
  hashtags text[] not null default '{}',
  media_images jsonb not null default '[]'::jsonb,
  media_video_url text,
  media_video_thumbnail text,
  created_at timestamptz not null default now(),
  constraint social_post_words check (public.syntonia_word_count(content) >= 10),
  constraint social_post_images_max check (jsonb_typeof(media_images) = 'array' and jsonb_array_length(media_images) <= 4)
);

alter table public.social_posts enable row level security;

create policy "Social posts readable by all"
  on public.social_posts for select
  using (true);

create policy "Users create own social posts"
  on public.social_posts for insert
  with check (auth.uid() = author_id);

create policy "Users delete own social posts"
  on public.social_posts for delete
  using (auth.uid() = author_id);

create table if not exists public.post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.social_posts(id) on delete cascade,
  parent_comment_id uuid references public.post_comments(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  content text not null,
  media_image text,
  created_at timestamptz not null default now(),
  constraint comment_words check (public.syntonia_word_count(content) >= 3)
);

alter table public.post_comments enable row level security;

create policy "Comments readable by all"
  on public.post_comments for select
  using (true);

create policy "Authenticated users create own comments"
  on public.post_comments for insert
  with check (auth.uid() = author_id);

-- =============================================================================
-- 4. TENANT ADVOCACY COMPLAINTS (>=20 description words) & ROOMMATES
-- =============================================================================
create table if not exists public.advocacy_complaints (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  reference_id text not null unique,
  category text not null,
  property_reference text not null check (char_length(trim(property_reference)) >= 3),
  description text not null,
  date_occurred date not null,
  attachments jsonb not null default '[]'::jsonb,
  status text not null default 'Submitted',
  created_at timestamptz not null default now(),
  constraint advocacy_description_words check (public.syntonia_word_count(description) >= 20),
  constraint advocacy_attachments_max check (jsonb_typeof(attachments) = 'array' and jsonb_array_length(attachments) <= 6)
);

alter table public.advocacy_complaints enable row level security;

create policy "Users view own complaints"
  on public.advocacy_complaints for select
  using (auth.uid() = user_id);

create policy "Users create own complaints"
  on public.advocacy_complaints for insert
  with check (auth.uid() = user_id);

create table if not exists public.roommate_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  age integer not null check (age between 18 and 99),
  budget_min_naira bigint not null check (budget_min_naira >= 1000),
  budget_max_naira bigint not null check (budget_max_naira >= budget_min_naira),
  sharing_count integer not null default 1 check (sharing_count between 1 and 10),
  bio text not null,
  expectations text not null default '',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint roommate_bio_words check (public.syntonia_word_count(bio) >= 20)
);

alter table public.roommate_profiles enable row level security;

create policy "Active roommate profiles readable by authenticated users"
  on public.roommate_profiles for select
  using (auth.role() = 'authenticated');

create policy "Users manage own roommate profiles"
  on public.roommate_profiles for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- =============================================================================
-- 5. SUPABASE STORAGE BUCKETS & OWNER-SCOPED RLS POLICIES
-- =============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('property-images', 'property-images', true, 10485760, array['image/jpeg', 'image/png', 'image/webp']),
  ('social-media', 'social-media', true, 10485760, array['image/jpeg', 'image/png', 'image/webp']),
  ('social-videos', 'social-videos', true, 104857600, array['video/mp4', 'video/webm']),
  ('avatars', 'avatars', true, 8388608, array['image/jpeg', 'image/png', 'image/webp', 'image/gif']),
  ('advocacy-evidence', 'advocacy-evidence', false, 104857600, array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm', 'application/pdf'])
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Public media buckets allow public reads and owner-scoped writes under <uid>/...
create policy "Public read access for property, social, and avatar buckets"
  on storage.objects for select
  using (bucket_id in ('property-images', 'social-media', 'social-videos', 'avatars'));

create policy "Authenticated users upload only to own folder"
  on storage.objects for insert
  with check (
    auth.role() = 'authenticated'
    and bucket_id in ('property-images', 'social-media', 'social-videos', 'avatars', 'advocacy-evidence')
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "Users read own private advocacy files"
  on storage.objects for select
  using (
    bucket_id = 'advocacy-evidence'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "Users delete only own uploaded media"
  on storage.objects for delete
  using (
    auth.role() = 'authenticated'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
