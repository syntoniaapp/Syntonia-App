-- =============================================================================
-- MIGRATION 0008: Supabase Storage Buckets & Access Policies
-- Status: AUTHORITATIVE — Execute step 8 of 8 in supabase/migrations/
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  (
    'avatars',
    'avatars',
    true,
    8388608, -- 8 MB
    array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
  ),
  (
    'property-images',
    'property-images',
    true,
    10485760, -- 10 MB
    array['image/jpeg', 'image/png', 'image/webp']
  ),
  (
    'social-media',
    'social-media',
    true,
    10485760, -- 10 MB
    array['image/jpeg', 'image/png', 'image/webp']
  ),
  (
    'social-videos',
    'social-videos',
    true,
    104857600, -- 100 MB
    array['video/mp4', 'video/webm']
  ),
  (
    'advocacy-evidence',
    'advocacy-evidence',
    false, -- private bucket
    104857600, -- 100 MB (covers videos + PDFs + photos)
    array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm', 'application/pdf']
  ),
  (
    'partner-verification-docs',
    'partner-verification-docs',
    false, -- private bucket
    10485760, -- 10 MB
    array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
  )
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Helper: checks whether a storage object path in property-images is referenced by any Approved listing
-- Supports both JSON object entries ({ "id": ..., "url": ..., "storagePath": ... }) and plain URL/path strings
create or replace function public.is_property_image_used_in_approved_listing(p_object_name text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.property_listings pl,
         jsonb_array_elements(pl.images) as img(elem),
         lateral (
           values
             (case when jsonb_typeof(img.elem) = 'string' then img.elem #>> '{}' else coalesce(img.elem ->> 'url', '') end),
             (case when jsonb_typeof(img.elem) = 'object' then coalesce(img.elem ->> 'storagePath', '') else '' end)
         ) as ref(val)
    where pl.approval_status = 'Approved'
      and ref.val <> ''
      and (
        split_part(ref.val, '?', 1) = p_object_name
        or split_part(split_part(ref.val, '?', 1), '/property-images/', 2) = p_object_name
      )
  );
$$;

revoke all on function public.is_property_image_used_in_approved_listing(text) from public;
grant execute on function public.is_property_image_used_in_approved_listing(text) to authenticated;

-- 1. SELECT POLICIES
-- Public read access for public media buckets
create policy "Public read access for avatars, property-images, social-media, social-videos"
  on storage.objects for select
  using (bucket_id in ('avatars', 'property-images', 'social-media', 'social-videos'));

-- Private read access for advocacy evidence & partner verification IDs (owner or admin only)
create policy "Private read access for advocacy and partner verification buckets"
  on storage.objects for select
  using (
    bucket_id in ('advocacy-evidence', 'partner-verification-docs')
    and (
      (
        array_length(storage.foldername(name), 1) >= 1
        and (storage.foldername(name))[1] = auth.uid()::text
      )
      or public.is_admin()
    )
  );

-- 2. INSERT POLICIES
-- Active age-verified users upload strictly inside their own <uid>/... folder for avatars, social media, evidence & KYC docs
create policy "Active users upload own avatars, social media, advocacy & partner docs"
  on storage.objects for insert
  with check (
    auth.uid() is not null
    and auth.role() = 'authenticated'
    and public.is_active_user()
    and bucket_id in ('avatars', 'social-media', 'social-videos', 'advocacy-evidence', 'partner-verification-docs')
    and array_length(storage.foldername(name), 1) >= 1
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Only approved active partners (or active admins) upload property-images under <uid>/...
create policy "Only approved partners upload property images to own folder"
  on storage.objects for insert
  with check (
    auth.uid() is not null
    and auth.role() = 'authenticated'
    and bucket_id = 'property-images'
    and array_length(storage.foldername(name), 1) >= 1
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.is_approved_partner()
  );

-- 3. UPDATE POLICIES
-- Users may overwrite/upsert ONLY their own avatars & ordinary social media (NEVER evidence, verification docs, or property images)
create policy "Active users update own avatars and ordinary social media only"
  on storage.objects for update
  using (
    (
      auth.role() = 'authenticated'
      and public.is_active_user()
      and bucket_id in ('avatars', 'social-media', 'social-videos')
      and array_length(storage.foldername(name), 1) >= 1
      and (storage.foldername(name))[1] = auth.uid()::text
    )
    or public.is_admin()
  )
  with check (
    (
      auth.role() = 'authenticated'
      and public.is_active_user()
      and bucket_id in ('avatars', 'social-media', 'social-videos')
      and array_length(storage.foldername(name), 1) >= 1
      and (storage.foldername(name))[1] = auth.uid()::text
    )
    or public.is_admin()
  );

-- 4. DELETE POLICIES
-- Active users delete only their own avatars & ordinary social media uploads
create policy "Active users delete own avatars and social media"
  on storage.objects for delete
  using (
    auth.uid() is not null
    and auth.role() = 'authenticated'
    and public.is_active_user()
    and bucket_id in ('avatars', 'social-media', 'social-videos')
    and array_length(storage.foldername(name), 1) >= 1
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Approved partners may delete own property-images ONLY when NOT referenced by any Approved listing
create policy "Approved partners delete unused property images only"
  on storage.objects for delete
  using (
    auth.uid() is not null
    and auth.role() = 'authenticated'
    and public.is_approved_partner()
    and bucket_id = 'property-images'
    and array_length(storage.foldername(name), 1) >= 1
    and (storage.foldername(name))[1] = auth.uid()::text
    and not public.is_property_image_used_in_approved_listing(name)
  );

-- Advocacy evidence, partner verification docs, and moderated assets: only admins may delete
create policy "Admins manage and delete any storage object including evidence and KYC docs"
  on storage.objects for delete
  using (public.is_admin());
