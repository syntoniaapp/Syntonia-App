-- =============================================================================
-- MIGRATION 0003: Social Community, Posts, Comments, Engagement, Trends & Opportunities
-- Status: AUTHORITATIVE — Execute step 3 of 8 in supabase/migrations/
-- =============================================================================

-- 1. Social Posts (supports text, <=4 images, video, scheduled posts, moderation status)
create table if not exists public.social_posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  category text not null check (
    category in (
      'Education', 'Opportunities', 'Entertainment',
      'Technology', 'Business', 'News & Gists', 'Housing'
    )
  ),
  feed_scope text[] not null default array['for-you']::text[],
  author_state text not null default '',
  content text not null,
  hashtags text[] not null default '{}',
  mentions text[] not null default '{}',
  media_images jsonb not null default '[]'::jsonb,
  media_caption text,
  media_video_url text,
  media_video_thumbnail text,
  media_video_duration_sec integer check (
    media_video_duration_sec is null or (media_video_duration_sec >= 0 and media_video_duration_sec <= 300)
  ),
  media_video_mime_type text,
  scheduled_for timestamptz,
  is_published boolean not null default true,
  moderation_status text not null default 'active'
    check (moderation_status in ('active', 'flagged', 'removed')),
  likes_count integer not null default 0 check (likes_count >= 0),
  reposts_count integer not null default 0 check (reposts_count >= 0),
  shares_count integer not null default 0 check (shares_count >= 0),
  comments_count integer not null default 0 check (comments_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint social_post_non_empty check (char_length(btrim(content)) between 1 and 3000),
  constraint social_post_images_max check (
    jsonb_typeof(media_images) = 'array' and jsonb_array_length(media_images) <= 4
  )
);

create index if not exists idx_social_posts_feed
  on public.social_posts (is_published, moderation_status, created_at desc);

create index if not exists idx_social_posts_author
  on public.social_posts (author_id, created_at desc);

create index if not exists idx_social_posts_category
  on public.social_posts (category, created_at desc);

create index if not exists idx_social_posts_hashtags
  on public.social_posts using gin (hashtags);

create index if not exists idx_social_posts_feed_scope
  on public.social_posts using gin (feed_scope);

create index if not exists idx_social_posts_content_trgm
  on public.social_posts using gin (content gin_trgm_ops);

drop trigger if exists trg_social_posts_updated_at on public.social_posts;
create trigger trg_social_posts_updated_at
  before update on public.social_posts
  for each row execute function public.set_updated_at();

-- Prevent authors from forging engagement counters, moderation flags, or published state
create or replace function public.guard_social_post_protected_fields()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user not in ('postgres', 'supabase_admin') and not public.is_admin() then
    if tg_op = 'INSERT' then
      new.moderation_status := 'active';
      new.likes_count := 0;
      new.reposts_count := 0;
      new.shares_count := 0;
      new.comments_count := 0;
      if new.scheduled_for is not null and new.scheduled_for > now() then
        new.is_published := false;
      end if;
    elsif tg_op = 'UPDATE' then
      new.author_id := old.author_id;
      new.moderation_status := old.moderation_status;
      new.likes_count := old.likes_count;
      new.reposts_count := old.reposts_count;
      new.shares_count := old.shares_count;
      new.comments_count := old.comments_count;
      if new.scheduled_for is not null and new.scheduled_for > now() and old.is_published = false then
        new.is_published := false;
      end if;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_social_post_protected_fields on public.social_posts;
create trigger trg_guard_social_post_protected_fields
  before insert or update on public.social_posts
  for each row execute function public.guard_social_post_protected_fields();

-- 2. Normalized Hashtags Catalog (maintained automatically via trigger)
create table if not exists public.hashtags (
  tag text primary key,
  post_count integer not null default 0 check (post_count >= 0),
  last_used_at timestamptz not null default now()
);

create table if not exists public.post_hashtags (
  post_id uuid not null references public.social_posts(id) on delete cascade,
  tag text not null references public.hashtags(tag) on delete cascade,
  primary key (post_id, tag)
);

create index if not exists idx_post_hashtags_tag
  on public.post_hashtags (tag);

create or replace function public.sync_post_hashtags()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tag text;
  v_normalized text;
begin
  if tg_op in ('UPDATE', 'DELETE') then
    update public.hashtags h
      set post_count = greatest(0, h.post_count - 1)
    from public.post_hashtags ph
    where ph.post_id = old.id
      and h.tag = ph.tag;

    delete from public.post_hashtags where post_id = old.id;
  end if;

  if tg_op in ('INSERT', 'UPDATE') and new.is_published = true and new.moderation_status = 'active' then
    foreach v_tag in array coalesce(new.hashtags, '{}'::text[]) loop
      v_normalized := lower(regexp_replace(btrim(v_tag), '^#+', ''));
      if v_normalized <> '' and char_length(v_normalized) <= 64 then
        v_normalized := '#' || v_normalized;

        insert into public.hashtags (tag, post_count, last_used_at)
        values (v_normalized, 1, now())
        on conflict (tag) do update
          set post_count = public.hashtags.post_count + 1,
              last_used_at = now();

        insert into public.post_hashtags (post_id, tag)
        values (new.id, v_normalized)
        on conflict (post_id, tag) do nothing;
      end if;
    end loop;
  end if;

  return coalesce(new, old);
end;
$$;

drop trigger if exists trg_sync_post_hashtags on public.social_posts;
create trigger trg_sync_post_hashtags
  after insert or update of hashtags, is_published, moderation_status or delete on public.social_posts
  for each row execute function public.sync_post_hashtags();

-- 3. Post Comments & Nested Replies
create table if not exists public.post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.social_posts(id) on delete cascade,
  parent_comment_id uuid references public.post_comments(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  content text not null,
  media_image text,
  moderation_status text not null default 'active'
    check (moderation_status in ('active', 'flagged', 'removed')),
  likes_count integer not null default 0 check (likes_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint comment_non_empty check (char_length(btrim(content)) between 1 and 1200)
);

create index if not exists idx_post_comments_thread
  on public.post_comments (post_id, parent_comment_id, created_at asc);

create index if not exists idx_post_comments_parent
  on public.post_comments (parent_comment_id)
  where parent_comment_id is not null;

create index if not exists idx_post_comments_author
  on public.post_comments (author_id, created_at desc);

drop trigger if exists trg_post_comments_updated_at on public.post_comments;
create trigger trg_post_comments_updated_at
  before update on public.post_comments
  for each row execute function public.set_updated_at();

create or replace function public.validate_and_guard_post_comment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_parent_post_id uuid;
  v_parent_status text;
  v_post_ok boolean;
begin
  if tg_op = 'INSERT' then
    select exists (
      select 1 from public.social_posts sp
      where sp.id = new.post_id
        and sp.is_published = true
        and sp.moderation_status = 'active'
    ) into v_post_ok;

    if not v_post_ok then
      raise exception 'Cannot comment on an unpublished or removed post';
    end if;

    if new.parent_comment_id is not null then
      select post_id, moderation_status into v_parent_post_id, v_parent_status
      from public.post_comments
      where id = new.parent_comment_id;

      if v_parent_post_id is null or v_parent_post_id <> new.post_id then
        raise exception 'parent_comment_id must belong to the same post_id';
      end if;
      if v_parent_status = 'removed' then
        raise exception 'Cannot reply to a removed comment';
      end if;
    end if;
    if current_user not in ('postgres', 'supabase_admin') and not public.is_admin() then
      new.moderation_status := 'active';
      new.likes_count := 0;
    end if;
  elsif tg_op = 'UPDATE' then
    if current_user not in ('postgres', 'supabase_admin') and not public.is_admin() then
      new.post_id := old.post_id;
      new.parent_comment_id := old.parent_comment_id;
      new.author_id := old.author_id;
      new.moderation_status := old.moderation_status;
      new.likes_count := old.likes_count;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_validate_and_guard_post_comment on public.post_comments;
create trigger trg_validate_and_guard_post_comment
  before insert or update on public.post_comments
  for each row execute function public.validate_and_guard_post_comment();

-- 4. Engagement Tables (Unique per user per item — prevents duplicate likes/reposts/saves)
create table if not exists public.post_likes (
  user_id uuid not null references public.profiles(id) on delete cascade,
  post_id uuid not null references public.social_posts(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);

create table if not exists public.post_reposts (
  user_id uuid not null references public.profiles(id) on delete cascade,
  post_id uuid not null references public.social_posts(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);

create table if not exists public.post_bookmarks (
  user_id uuid not null references public.profiles(id) on delete cascade,
  post_id uuid not null references public.social_posts(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);

create table if not exists public.comment_likes (
  user_id uuid not null references public.profiles(id) on delete cascade,
  comment_id uuid not null references public.post_comments(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, comment_id)
);

create index if not exists idx_post_likes_post on public.post_likes (post_id);
create index if not exists idx_post_reposts_post on public.post_reposts (post_id);
create index if not exists idx_post_bookmarks_user on public.post_bookmarks (user_id, created_at desc);
create index if not exists idx_post_bookmarks_post on public.post_bookmarks (post_id);
create index if not exists idx_comment_likes_comment on public.comment_likes (comment_id);

-- Counter maintenance triggers
create or replace function public.maintain_post_engagement_counts()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_table_name = 'post_likes' then
    if tg_op = 'INSERT' then
      update public.social_posts set likes_count = likes_count + 1 where id = new.post_id;
    elsif tg_op = 'DELETE' then
      update public.social_posts set likes_count = greatest(0, likes_count - 1) where id = old.post_id;
    end if;
  elsif tg_table_name = 'post_reposts' then
    if tg_op = 'INSERT' then
      update public.social_posts set reposts_count = reposts_count + 1 where id = new.post_id;
    elsif tg_op = 'DELETE' then
      update public.social_posts set reposts_count = greatest(0, reposts_count - 1) where id = old.post_id;
    end if;
  elsif tg_table_name = 'post_comments' then
    if tg_op = 'INSERT' then
      update public.social_posts set comments_count = comments_count + 1 where id = new.post_id;
    elsif tg_op = 'DELETE' then
      update public.social_posts set comments_count = greatest(0, comments_count - 1) where id = old.post_id;
    end if;
  elsif tg_table_name = 'comment_likes' then
    if tg_op = 'INSERT' then
      update public.post_comments set likes_count = likes_count + 1 where id = new.comment_id;
    elsif tg_op = 'DELETE' then
      update public.post_comments set likes_count = greatest(0, likes_count - 1) where id = old.comment_id;
    end if;
  end if;
  return coalesce(new, old);
end;
$$;

drop trigger if exists trg_post_likes_count on public.post_likes;
create trigger trg_post_likes_count after insert or delete on public.post_likes
  for each row execute function public.maintain_post_engagement_counts();

drop trigger if exists trg_post_reposts_count on public.post_reposts;
create trigger trg_post_reposts_count after insert or delete on public.post_reposts
  for each row execute function public.maintain_post_engagement_counts();

drop trigger if exists trg_post_comments_count on public.post_comments;
create trigger trg_post_comments_count after insert or delete on public.post_comments
  for each row execute function public.maintain_post_engagement_counts();

drop trigger if exists trg_comment_likes_count on public.comment_likes;
create trigger trg_comment_likes_count after insert or delete on public.comment_likes
  for each row execute function public.maintain_post_engagement_counts();

-- Safe RPC for incrementing shares_count without opening broad UPDATE on social_posts
create or replace function public.increment_post_share(p_post_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_shares integer;
begin
  if auth.uid() is null or not public.is_active_user() then
    raise exception 'Active authenticated session required';
  end if;

  update public.social_posts
    set shares_count = shares_count + 1
  where id = p_post_id
    and is_published = true
    and moderation_status = 'active'
  returning shares_count into v_shares;

  return coalesce(v_shares, 0);
end;
$$;

revoke all on function public.increment_post_share(uuid) from public, anon;
grant execute on function public.increment_post_share(uuid) to authenticated;

-- 5. Trending Topics, Opportunities & Featured Space Ads (Discover + Home)
create table if not exists public.trending_topics (
  id uuid primary key default gen_random_uuid(),
  headline text not null,
  tag text not null,
  category text not null,
  unique_participants integer not null default 0 check (unique_participants >= 0),
  summary text not null default '',
  thumbnail_url text not null default '',
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_trending_topics_updated_at on public.trending_topics;
create trigger trg_trending_topics_updated_at
  before update on public.trending_topics
  for each row execute function public.set_updated_at();

create table if not exists public.opportunities (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  category text not null check (
    category in (
      'Job', 'Scholarship', 'Internship', 'Grant', 'Business Opportunity',
      'Startup Funding', 'Event', 'Educational Programme',
      'Community Announcement', 'Remote Work'
    )
  ),
  location_scope text not null check (
    location_scope in ('Lagos', 'Ogun State', 'Abuja', 'Nationwide', 'International')
  ),
  organization text not null,
  deadline text not null,
  eligibility text not null default '',
  summary text not null,
  external_url text,
  is_active boolean not null default true,
  published_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles(id) on delete set null
);

create index if not exists idx_opportunities_active_published
  on public.opportunities (is_active, location_scope, category, published_at desc);

create index if not exists idx_opportunities_created_by
  on public.opportunities (created_by)
  where created_by is not null;

drop trigger if exists trg_opportunities_updated_at on public.opportunities;
create trigger trg_opportunities_updated_at
  before update on public.opportunities
  for each row execute function public.set_updated_at();

create table if not exists public.opportunity_interests (
  user_id uuid not null references public.profiles(id) on delete cascade,
  opportunity_id uuid not null references public.opportunities(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, opportunity_id)
);

create index if not exists idx_opportunity_interests_opp
  on public.opportunity_interests (opportunity_id);

-- 6. Advertising Management (Advertisers, Enquiries, Featured Space Campaigns & Metrics)
-- Note: Contact PII lives strictly in advertisers & ad_enquiries (owner/admin RLS only).
create table if not exists public.advertisers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  business_name text not null check (char_length(btrim(business_name)) between 2 and 120),
  business_category text not null check (char_length(btrim(business_category)) between 2 and 80),
  contact_name text not null check (char_length(btrim(contact_name)) between 2 and 120),
  contact_email text not null check (char_length(btrim(contact_email)) between 5 and 160),
  contact_phone text not null check (char_length(btrim(contact_phone)) between 7 and 32),
  website_url text check (website_url is null or website_url ~ '^https?://'),
  location text not null default '',
  status text not null default 'Pending Review'
    check (status in ('Pending Review', 'Approved', 'Rejected', 'Suspended')),
  admin_notes text,
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_advertisers_user
  on public.advertisers (user_id)
  where user_id is not null;

create index if not exists idx_advertisers_status
  on public.advertisers (status, created_at desc);

drop trigger if exists trg_advertisers_updated_at on public.advertisers;
create trigger trg_advertisers_updated_at
  before update on public.advertisers
  for each row execute function public.set_updated_at();

create or replace function public.guard_advertiser_fields()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user not in ('postgres', 'supabase_admin') and not public.is_admin() then
    if tg_op = 'INSERT' then
      new.status := 'Pending Review';
      new.admin_notes := null;
      new.reviewed_by := null;
      new.reviewed_at := null;
    elsif tg_op = 'UPDATE' then
      new.user_id := old.user_id;
      new.status := case when old.status = 'Rejected' then 'Pending Review' else old.status end;
      new.admin_notes := old.admin_notes;
      new.reviewed_by := old.reviewed_by;
      new.reviewed_at := old.reviewed_at;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_advertiser_fields on public.advertisers;
create trigger trg_guard_advertiser_fields
  before insert or update on public.advertisers
  for each row execute function public.guard_advertiser_fields();

create table if not exists public.ad_enquiries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  business_name text not null check (char_length(btrim(business_name)) between 2 and 120),
  business_category text not null check (char_length(btrim(business_category)) between 2 and 80),
  contact_name text not null check (char_length(btrim(contact_name)) between 2 and 120),
  contact_email text not null check (char_length(btrim(contact_email)) between 5 and 160),
  contact_phone text not null check (char_length(btrim(contact_phone)) between 7 and 32),
  destination_url text check (destination_url is null or destination_url ~ '^https?://'),
  target_location text not null default '',
  campaign_summary text not null default '',
  preferred_start_date date,
  preferred_end_date date,
  status text not null default 'New'
    check (status in ('New', 'Contacted', 'Converted', 'Closed')),
  admin_notes text,
  handled_by uuid references public.profiles(id) on delete set null,
  handled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ad_enquiries_dates_valid check (
    preferred_end_date is null or preferred_start_date is null or preferred_end_date >= preferred_start_date
  )
);

create index if not exists idx_ad_enquiries_status
  on public.ad_enquiries (status, created_at desc);

create index if not exists idx_ad_enquiries_user
  on public.ad_enquiries (user_id, created_at desc)
  where user_id is not null;

drop trigger if exists trg_ad_enquiries_updated_at on public.ad_enquiries;
create trigger trg_ad_enquiries_updated_at
  before update on public.ad_enquiries
  for each row execute function public.set_updated_at();

create or replace function public.submit_ad_enquiry(
  p_business_name text,
  p_business_category text,
  p_contact_name text,
  p_contact_email text,
  p_contact_phone text,
  p_destination_url text default null,
  p_target_location text default '',
  p_campaign_summary text default '',
  p_preferred_start_date date default null,
  p_preferred_end_date date default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if p_preferred_start_date is not null and p_preferred_end_date is not null and p_preferred_end_date < p_preferred_start_date then
    raise exception 'Preferred end date must be on or after start date';
  end if;

  insert into public.ad_enquiries (
    user_id, business_name, business_category, contact_name,
    contact_email, contact_phone, destination_url, target_location,
    campaign_summary, preferred_start_date, preferred_end_date, status
  ) values (
    auth.uid(),
    btrim(p_business_name),
    btrim(p_business_category),
    btrim(p_contact_name),
    lower(btrim(p_contact_email)),
    btrim(p_contact_phone),
    nullif(btrim(coalesce(p_destination_url, '')), ''),
    coalesce(btrim(p_target_location), ''),
    left(coalesce(btrim(p_campaign_summary), ''), 2000),
    p_preferred_start_date,
    p_preferred_end_date,
    'New'
  )
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.submit_ad_enquiry(text,text,text,text,text,text,text,text,date,date) from public;
grant execute on function public.submit_ad_enquiry(text,text,text,text,text,text,text,text,date,date) to anon, authenticated;

create table if not exists public.featured_space_ads (
  id uuid primary key default gen_random_uuid(),
  advertiser_id uuid references public.advertisers(id) on delete set null,
  submitted_by uuid references public.profiles(id) on delete set null,
  business_name text not null,
  business_category text not null,
  headline text not null,
  description text not null,
  cta_label text not null,
  destination_url text not null default '',
  image_url text not null,
  location text not null,
  hours text not null default '',
  highlight text not null default '',
  campaign_status text not null default 'Pending Review'
    check (campaign_status in ('Draft', 'Pending Review', 'Approved', 'Rejected', 'Paused', 'Expired')),
  starts_at timestamptz,
  ends_at timestamptz,
  is_active boolean not null default false,
  impressions_count bigint not null default 0 check (impressions_count >= 0),
  clicks_count bigint not null default 0 check (clicks_count >= 0),
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  rejection_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint featured_ads_destination_url_valid check (
    destination_url = '' or destination_url ~ '^https?://'
  ),
  constraint featured_ads_schedule_valid check (
    ends_at is null or starts_at is null or ends_at > starts_at
  )
);

create index if not exists idx_featured_ads_active_window
  on public.featured_space_ads (campaign_status, is_active, starts_at, ends_at);

create index if not exists idx_featured_ads_advertiser
  on public.featured_space_ads (advertiser_id)
  where advertiser_id is not null;

create index if not exists idx_featured_ads_submitted_by
  on public.featured_space_ads (submitted_by)
  where submitted_by is not null;

drop trigger if exists trg_featured_space_ads_updated_at on public.featured_space_ads;
create trigger trg_featured_space_ads_updated_at
  before update on public.featured_space_ads
  for each row execute function public.set_updated_at();

-- Prevent non-admin campaign tampering, self-approval, or advertiser hijacking
create or replace function public.guard_featured_space_ad_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_adv_owner uuid;
begin
  if current_user not in ('postgres', 'supabase_admin') and not public.is_admin() then
    if new.advertiser_id is not null then
      select user_id into v_adv_owner
      from public.advertisers
      where id = new.advertiser_id;

      if v_adv_owner is distinct from auth.uid() then
        raise exception 'You can only attach campaigns to your own advertiser profile';
      end if;
    end if;

    if tg_op = 'INSERT' then
      new.submitted_by := auth.uid();
      new.campaign_status := case when new.campaign_status = 'Draft' then 'Draft' else 'Pending Review' end;
      new.is_active := false;
      new.impressions_count := 0;
      new.clicks_count := 0;
      new.reviewed_by := null;
      new.reviewed_at := null;
      new.rejection_reason := null;
    elsif tg_op = 'UPDATE' then
      if old.campaign_status not in ('Draft', 'Rejected', 'Pending Review') then
        raise exception 'Approved or active campaigns cannot be edited directly by the advertiser';
      end if;
      new.submitted_by := old.submitted_by;
      new.advertiser_id := old.advertiser_id;
      new.campaign_status := case when new.campaign_status = 'Draft' then 'Draft' else 'Pending Review' end;
      new.is_active := false;
      new.impressions_count := old.impressions_count;
      new.clicks_count := old.clicks_count;
      new.reviewed_by := null;
      new.reviewed_at := null;
      new.rejection_reason := null;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_featured_space_ad_fields on public.featured_space_ads;
create trigger trg_guard_featured_space_ad_fields
  before insert or update on public.featured_space_ads
  for each row execute function public.guard_featured_space_ad_fields();

create table if not exists public.ad_campaign_metrics (
  ad_id uuid not null references public.featured_space_ads(id) on delete cascade,
  metric_date date not null default (timezone('UTC', now()))::date,
  impressions_count integer not null default 0 check (impressions_count >= 0),
  clicks_count integer not null default 0 check (clicks_count >= 0),
  primary key (ad_id, metric_date)
);

-- Atomic campaign impression/click tracking without granting UPDATE on featured_space_ads
create or replace function public.record_ad_campaign_event(
  p_ad_id uuid,
  p_event_type text
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_today date := (timezone('UTC', now()))::date;
  v_updated uuid;
begin
  if p_event_type not in ('impression', 'click') then
    raise exception 'Invalid ad event type: %', p_event_type;
  end if;

  update public.featured_space_ads
  set impressions_count = impressions_count + case when p_event_type = 'impression' then 1 else 0 end,
      clicks_count = clicks_count + case when p_event_type = 'click' then 1 else 0 end
  where id = p_ad_id
    and is_active = true
    and campaign_status = 'Approved'
    and (starts_at is null or starts_at <= now())
    and (ends_at is null or ends_at > now())
  returning id into v_updated;

  if v_updated is null then
    return false;
  end if;

  insert into public.ad_campaign_metrics (ad_id, metric_date, impressions_count, clicks_count)
  values (
    p_ad_id,
    v_today,
    case when p_event_type = 'impression' then 1 else 0 end,
    case when p_event_type = 'click' then 1 else 0 end
  )
  on conflict (ad_id, metric_date) do update
    set impressions_count = public.ad_campaign_metrics.impressions_count + excluded.impressions_count,
        clicks_count = public.ad_campaign_metrics.clicks_count + excluded.clicks_count;

  return true;
end;
$$;

revoke all on function public.record_ad_campaign_event(uuid,text) from public;
grant execute on function public.record_ad_campaign_event(uuid,text) to anon, authenticated;

-- Scheduled / internal helper to transition elapsed approved campaigns to Expired
create or replace function public.expire_elapsed_ad_campaigns()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer := 0;
begin
  update public.featured_space_ads
  set campaign_status = 'Expired',
      is_active = false
  where campaign_status = 'Approved'
    and ends_at is not null
    and ends_at <= now();

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.expire_elapsed_ad_campaigns() from public, anon, authenticated;

-- Scheduled / internal helper to publish due scheduled social posts
create or replace function public.publish_due_scheduled_posts()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer := 0;
begin
  update public.social_posts
  set is_published = true
  where is_published = false
    and moderation_status = 'active'
    and scheduled_for is not null
    and scheduled_for <= now();

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.publish_due_scheduled_posts() from public, anon, authenticated;
