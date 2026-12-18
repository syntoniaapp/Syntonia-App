-- =============================================================================
-- MIGRATION 0009: Public Profile Privacy Hardening & Sanitized Public View
-- Status: AUTHORITATIVE — Execute step 9 of 9 in supabase/migrations/
-- =============================================================================
-- Objective:
--   1. Restrict direct SELECT access on public.profiles to the profile owner
--      (auth.uid() = id) and verified active administrators (public.is_admin()).
--   2. Preserve cross-table RLS checks (user_follows INSERT, post_likes SELECT,
--      conversation_participants INSERT) via narrowly scoped SECURITY DEFINER
--      helper functions.
--   3. Expose safe, pre-filtered public profile fields via public.public_profiles
--      without leaking account_type ('admin'), account_status, status_reason,
--      suspended_until, age_verified, onboarding_step, onboarding_completed,
--      or auth_provider.
-- =============================================================================

-- 1. Narrowly scoped SECURITY DEFINER helpers for cross-table RLS evaluation
create or replace function public.can_interact_with_profile(p_target_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select
    auth.uid() is not null
    and public.is_active_user()
    and p_target_user_id is not null
    and exists (
      select 1
      from public.profiles p
      where p.id = p_target_user_id
        and p.account_status <> 'banned'
    );
$$;

revoke all on function public.can_interact_with_profile(uuid) from public, anon;
grant execute on function public.can_interact_with_profile(uuid) to authenticated;

create or replace function public.profile_shows_liked_posts(p_target_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select
    p_target_user_id is not null
    and exists (
      select 1
      from public.profiles p
      where p.id = p_target_user_id
        and p.account_status = 'active'
        and p.age_verified = true
        and p.onboarding_completed = true
        and p.show_liked_posts_publicly = true
    );
$$;

revoke all on function public.profile_shows_liked_posts(uuid) from public;
grant execute on function public.profile_shows_liked_posts(uuid) to anon, authenticated;

-- 2. Lock down public.profiles SELECT policy to owner or administrator
drop policy if exists "Public profiles readable by everyone" on public.profiles;
drop policy if exists "Profiles readable only by owner or admin" on public.profiles;

create policy "Profiles readable only by owner or admin"
  on public.profiles for select
  using (auth.uid() = id or public.is_admin());

-- 3. Update dependent cross-table RLS policies to avoid direct caller SELECT on public.profiles
drop policy if exists "Active users follow active targets as themselves" on public.user_follows;
create policy "Active users follow active targets as themselves"
  on public.user_follows for insert
  with check (
    auth.uid() = follower_id
    and public.is_active_user()
    and public.can_interact_with_profile(user_follows.following_id)
  );

drop policy if exists "Post likes visible if owner opted in or self/admin" on public.post_likes;
create policy "Post likes visible if owner opted in or self/admin"
  on public.post_likes for select
  using (
    auth.uid() = user_id
    or public.is_admin()
    or public.profile_shows_liked_posts(post_likes.user_id)
  );

drop policy if exists "Only conversation creator or admin adds participants" on public.conversation_participants;
create policy "Only conversation creator or admin adds participants"
  on public.conversation_participants for insert
  with check (
    public.is_admin()
    or (
      public.is_active_user()
      and exists (
        select 1
        from public.conversations c
        where c.id = conversation_id
          and c.created_by = auth.uid()
      )
      and public.can_interact_with_profile(conversation_participants.user_id)
    )
  );

-- 4. Sanitized public profile projection (owner-context view with security_barrier)
-- Note: Intentionally runs without security_invoker so anon & authenticated users
-- can query safe public discovery fields even while direct public.profiles SELECT
-- is locked to owner/admin. Admin account types are never exposed.
drop view if exists public.public_profiles;

create view public.public_profiles
with (security_barrier = true) as
select
  p.id,
  p.username,
  p.full_name,
  p.initials,
  p.avatar_url,
  p.bio,
  p.state,
  p.city,
  p.is_official,
  exists (
    select 1
    from public.partner_applications pa
    where pa.user_id = p.id
      and pa.status = 'Approved'
      and pa.kyc_verification_status = 'verified'
  ) as is_verified_partner,
  p.pulse_score,
  p.followers_count,
  p.following_count,
  p.roommate_search_active,
  p.show_liked_posts_publicly,
  p.joined_date
from public.profiles p
where p.account_status = 'active'
  and p.age_verified = true
  and p.onboarding_completed = true
  and p.username is not null
  and pg_catalog.btrim(p.username) <> '';

revoke all on public.public_profiles from public, anon, authenticated;
grant select on public.public_profiles to anon, authenticated;

-- Reload PostgREST schema cache immediately after applying migration
notify pgrst, 'reload schema';
