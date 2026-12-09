-- =============================================================================
-- MIGRATION 0007: Complete Row Level Security (RLS) Policies & Privilege Hardening
-- Status: AUTHORITATIVE — Execute step 7 of 8 in supabase/migrations/
-- =============================================================================

-- Enable RLS on all 42 application tables
alter table public.profiles enable row level security;
alter table public.user_private_details enable row level security;
alter table public.interest_topics enable row level security;
alter table public.user_interests enable row level security;
alter table public.user_follows enable row level security;
alter table public.partner_applications enable row level security;

alter table public.social_posts enable row level security;
alter table public.hashtags enable row level security;
alter table public.post_hashtags enable row level security;
alter table public.post_comments enable row level security;
alter table public.post_likes enable row level security;
alter table public.post_reposts enable row level security;
alter table public.post_bookmarks enable row level security;
alter table public.comment_likes enable row level security;
alter table public.trending_topics enable row level security;
alter table public.opportunities enable row level security;
alter table public.opportunity_interests enable row level security;
alter table public.advertisers enable row level security;
alter table public.ad_enquiries enable row level security;
alter table public.featured_space_ads enable row level security;
alter table public.ad_campaign_metrics enable row level security;

alter table public.property_categories enable row level security;
alter table public.property_listings enable row level security;
alter table public.saved_properties enable row level security;
alter table public.property_requests enable row level security;
alter table public.property_request_responses enable row level security;
alter table public.property_request_updates enable row level security;
alter table public.partner_enquiries enable row level security;
alter table public.partner_rent_records enable row level security;
alter table public.partner_maintenance_items enable row level security;

alter table public.roommate_profiles enable row level security;
alter table public.roommate_interests enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_participants enable row level security;
alter table public.messages enable row level security;

alter table public.advocacy_complaints enable row level security;
alter table public.advocacy_action_logs enable row level security;
alter table public.pulse_balances enable row level security;
alter table public.pulse_ledger enable row level security;
alter table public.notifications enable row level security;
alter table public.user_reports enable row level security;
alter table public.admin_audit_logs enable row level security;

-- ---------------- A. USER MANAGEMENT ----------------
create policy "Public profiles readable by everyone"
  on public.profiles for select
  using (true);

create policy "Users update own active profile; admins update any"
  on public.profiles for update
  using ((auth.uid() = id and public.is_active_user()) or public.is_admin())
  with check ((auth.uid() = id and public.is_active_user()) or public.is_admin());

create policy "Private PII readable only by owner or admin"
  on public.user_private_details for select
  using (auth.uid() = user_id or public.is_admin());

create policy "Private PII updated only by owner in good standing or admin"
  on public.user_private_details for update
  using ((auth.uid() = user_id and public.is_account_in_good_standing()) or public.is_admin())
  with check ((auth.uid() = user_id and public.is_account_in_good_standing()) or public.is_admin());

create policy "Interest topics readable by everyone"
  on public.interest_topics for select
  using (is_active = true or public.is_admin());

create policy "Admins manage interest topics"
  on public.interest_topics for all
  using (public.is_admin())
  with check (public.is_admin());

create policy "User interests readable by owner or admin"
  on public.user_interests for select
  using (auth.uid() = user_id or public.is_admin());

create policy "Active users manage own interests"
  on public.user_interests for all
  using (auth.uid() = user_id and public.is_active_user())
  with check (auth.uid() = user_id and public.is_active_user());

create policy "Follow graph readable by everyone"
  on public.user_follows for select
  using (true);

create policy "Active users follow active targets as themselves"
  on public.user_follows for insert
  with check (
    auth.uid() = follower_id
    and public.is_active_user()
    and exists (
      select 1 from public.profiles p
      where p.id = user_follows.following_id
        and p.account_status <> 'banned'
    )
  );

create policy "Active users unfollow only their own follow edges"
  on public.user_follows for delete
  using ((auth.uid() = follower_id and public.is_active_user()) or public.is_admin());

create policy "Partner applications visible to applicant or admin"
  on public.partner_applications for select
  using (auth.uid() = user_id or public.is_admin());

create policy "Active users submit own partner application"
  on public.partner_applications for insert
  with check (auth.uid() = user_id and public.is_active_user() and status = 'Pending Review');

create policy "Rejected applicants resubmit or admins review partner applications"
  on public.partner_applications for update
  using (
    public.is_admin()
    or (auth.uid() = user_id and public.is_active_user() and status in ('Not Applied', 'Rejected'))
  )
  with check (
    public.is_admin()
    or (auth.uid() = user_id and public.is_active_user() and status = 'Pending Review')
  );

-- ---------------- B. SOCIAL COMMUNITY ----------------
create policy "Published active posts readable publicly; authors & admins read all"
  on public.social_posts for select
  using (
    (is_published = true and moderation_status = 'active')
    or auth.uid() = author_id
    or public.is_admin()
  );

create policy "Active authenticated users create own posts"
  on public.social_posts for insert
  with check (auth.uid() = author_id and public.is_active_user() and moderation_status = 'active');

create policy "Active authors update own posts; admins moderate any post"
  on public.social_posts for update
  using ((auth.uid() = author_id and public.is_active_user()) or public.is_admin())
  with check ((auth.uid() = author_id and public.is_active_user()) or public.is_admin());

create policy "Active authors delete own posts; admins delete any post"
  on public.social_posts for delete
  using ((auth.uid() = author_id and public.is_active_user()) or public.is_admin());

create policy "Hashtags readable publicly"
  on public.hashtags for select using (true);
create policy "Post hashtags readable publicly"
  on public.post_hashtags for select using (true);

create policy "Active comments readable publicly; authors & admins read moderated"
  on public.post_comments for select
  using (moderation_status = 'active' or auth.uid() = author_id or public.is_admin());

create policy "Active authenticated users create own comments"
  on public.post_comments for insert
  with check (auth.uid() = author_id and public.is_active_user() and moderation_status = 'active');

create policy "Active authors edit own comments; admins moderate"
  on public.post_comments for update
  using ((auth.uid() = author_id and public.is_active_user()) or public.is_admin())
  with check ((auth.uid() = author_id and public.is_active_user()) or public.is_admin());

create policy "Active authors or admins delete comments"
  on public.post_comments for delete
  using ((auth.uid() = author_id and public.is_active_user()) or public.is_admin());

create policy "Post likes visible if owner opted in or self/admin"
  on public.post_likes for select
  using (
    auth.uid() = user_id
    or public.is_admin()
    or exists (
      select 1 from public.profiles p
      where p.id = post_likes.user_id and p.show_liked_posts_publicly = true
    )
  );

create policy "Active users like active published posts"
  on public.post_likes for insert
  with check (
    auth.uid() = user_id
    and public.is_active_user()
    and exists (
      select 1 from public.social_posts sp
      where sp.id = post_likes.post_id and sp.is_published = true and sp.moderation_status = 'active'
    )
  );
create policy "Active users remove own post likes"
  on public.post_likes for delete
  using ((auth.uid() = user_id and public.is_active_user()) or public.is_admin());

create policy "Reposts readable publicly"
  on public.post_reposts for select using (true);
create policy "Active users repost active published posts"
  on public.post_reposts for insert
  with check (
    auth.uid() = user_id
    and public.is_active_user()
    and exists (
      select 1 from public.social_posts sp
      where sp.id = post_reposts.post_id and sp.is_published = true and sp.moderation_status = 'active'
    )
  );
create policy "Active users remove own reposts"
  on public.post_reposts for delete
  using ((auth.uid() = user_id and public.is_active_user()) or public.is_admin());

create policy "Bookmarks private to owner"
  on public.post_bookmarks for select using (auth.uid() = user_id);
create policy "Active users bookmark active published posts"
  on public.post_bookmarks for insert
  with check (
    auth.uid() = user_id
    and public.is_active_user()
    and exists (
      select 1 from public.social_posts sp
      where sp.id = post_bookmarks.post_id and sp.is_published = true and sp.moderation_status = 'active'
    )
  );
create policy "Active users delete own bookmarks"
  on public.post_bookmarks for delete
  using ((auth.uid() = user_id and public.is_active_user()) or public.is_admin());

create policy "Comment likes readable publicly"
  on public.comment_likes for select using (true);
create policy "Active users like active comments"
  on public.comment_likes for insert
  with check (
    auth.uid() = user_id
    and public.is_active_user()
    and exists (
      select 1 from public.post_comments pc
      where pc.id = comment_likes.comment_id and pc.moderation_status = 'active'
    )
  );
create policy "Active users delete own comment likes"
  on public.comment_likes for delete
  using ((auth.uid() = user_id and public.is_active_user()) or public.is_admin());

create policy "Trending topics readable publicly"
  on public.trending_topics for select using (is_active = true or public.is_admin());
create policy "Admins manage trending topics"
  on public.trending_topics for all using (public.is_admin()) with check (public.is_admin());

create policy "Active opportunities readable publicly"
  on public.opportunities for select using (is_active = true or public.is_admin());
create policy "Admins manage opportunities"
  on public.opportunities for all using (public.is_admin()) with check (public.is_admin());

create policy "Users manage own opportunity interests"
  on public.opportunity_interests for all
  using ((auth.uid() = user_id and public.is_active_user()) or public.is_admin())
  with check (auth.uid() = user_id and public.is_active_user());

-- Advertising Management Policies
create policy "Advertisers readable only by owner or admin"
  on public.advertisers for select
  using (auth.uid() = user_id or public.is_admin());

create policy "Active users register own advertiser profile"
  on public.advertisers for insert
  with check (auth.uid() = user_id and public.is_active_user() and status = 'Pending Review');

create policy "Rejected advertisers resubmit or admins manage advertisers"
  on public.advertisers for update
  using (
    public.is_admin()
    or (auth.uid() = user_id and public.is_active_user() and status = 'Rejected')
  )
  with check (
    public.is_admin()
    or (auth.uid() = user_id and public.is_active_user() and status = 'Pending Review')
  );

create policy "Ad enquiries readable only by submitter or admin"
  on public.ad_enquiries for select
  using ((user_id is not null and auth.uid() = user_id) or public.is_admin());

create policy "Admins manage ad enquiries"
  on public.ad_enquiries for all
  using (public.is_admin())
  with check (public.is_admin());

create policy "Active scheduled approved ads readable publicly; submitters & admins see own/all"
  on public.featured_space_ads for select
  using (
    (
      is_active = true
      and campaign_status = 'Approved'
      and (starts_at is null or starts_at <= now())
      and (ends_at is null or ends_at > now())
    )
    or auth.uid() = submitted_by
    or public.is_admin()
  );

create policy "Active approved advertisers submit Featured Space campaigns"
  on public.featured_space_ads for insert
  with check (
    public.is_admin()
    or (
      auth.uid() = submitted_by
      and public.is_active_user()
      and campaign_status in ('Draft', 'Pending Review')
      and is_active = false
      and (
        advertiser_id is null
        or exists (
          select 1 from public.advertisers a
          where a.id = featured_space_ads.advertiser_id
            and a.user_id = auth.uid()
            and a.status = 'Approved'
        )
      )
    )
  );

create policy "Advertisers edit own Draft/Pending/Rejected campaigns; admins manage all"
  on public.featured_space_ads for update
  using (
    public.is_admin()
    or (
      auth.uid() = submitted_by
      and public.is_active_user()
      and campaign_status in ('Draft', 'Pending Review', 'Rejected')
    )
  )
  with check (
    public.is_admin()
    or (
      auth.uid() = submitted_by
      and public.is_active_user()
      and campaign_status in ('Draft', 'Pending Review')
      and is_active = false
    )
  );

create policy "Advertisers delete own unpublished drafts; admins delete any campaign"
  on public.featured_space_ads for delete
  using (
    public.is_admin()
    or (
      auth.uid() = submitted_by
      and public.is_active_user()
      and campaign_status in ('Draft', 'Rejected')
    )
  );

create policy "Campaign daily metrics readable by campaign owner or admin"
  on public.ad_campaign_metrics for select
  using (
    public.is_admin()
    or exists (
      select 1 from public.featured_space_ads ad
      where ad.id = ad_campaign_metrics.ad_id
        and ad.submitted_by = auth.uid()
    )
  );

-- ---------------- C. PROPERTY MARKETPLACE ----------------
create policy "Property categories readable publicly"
  on public.property_categories for select using (true);

create policy "Approved listings readable publicly; partners see own; admins see all"
  on public.property_listings for select
  using (
    approval_status = 'Approved'
    or auth.uid() = partner_id
    or public.is_admin()
  );

create policy "Only approved partners insert own listings"
  on public.property_listings for insert
  with check (auth.uid() = partner_id and public.is_approved_partner());

create policy "Partners update own listings; admins update any"
  on public.property_listings for update
  using ((auth.uid() = partner_id and public.is_approved_partner()) or public.is_admin())
  with check ((auth.uid() = partner_id and public.is_approved_partner()) or public.is_admin());

create policy "Partners delete own listings; admins delete any"
  on public.property_listings for delete
  using ((auth.uid() = partner_id and public.is_approved_partner()) or public.is_admin());

create policy "Saved properties private to owner"
  on public.saved_properties for select using (auth.uid() = user_id);
create policy "Active users save approved properties"
  on public.saved_properties for insert
  with check (
    auth.uid() = user_id
    and public.is_active_user()
    and exists (
      select 1 from public.property_listings pl
      where pl.id = saved_properties.property_id
        and (pl.approval_status = 'Approved' or pl.partner_id = auth.uid())
    )
  );
create policy "Active users unsave own properties"
  on public.saved_properties for delete
  using ((auth.uid() = user_id and public.is_active_user()) or public.is_admin());

create policy "Property requests readable only by requester or admin (partners use sanitized RPC)"
  on public.property_requests for select
  using (auth.uid() = requester_id or public.is_admin());

create policy "Active authenticated users submit own property requests"
  on public.property_requests for insert
  with check (auth.uid() = requester_id and public.is_active_user() and status = 'New Request');

create policy "Requesters cancel own open requests; admins update any"
  on public.property_requests for update
  using ((auth.uid() = requester_id and public.is_active_user()) or public.is_admin())
  with check (
    public.is_admin()
    or (auth.uid() = requester_id and public.is_active_user() and status = 'Cancelled')
  );

create policy "Request responses visible to submitting partner, admin, or requester once forwarded"
  on public.property_request_responses for select
  using (
    auth.uid() = partner_id
    or public.is_admin()
    or (
      forwarded_to_requester = true
      and exists (
        select 1 from public.property_requests r
        where r.id = property_request_responses.request_id
          and r.requester_id = auth.uid()
      )
    )
  );

create policy "Approved partners submit own request responses"
  on public.property_request_responses for insert
  with check (auth.uid() = partner_id and public.is_approved_partner());

create policy "Only admins update request response forwarding status"
  on public.property_request_responses for update
  using (public.is_admin())
  with check (public.is_admin());

create policy "Request updates visible to requester and admin"
  on public.property_request_updates for select
  using (
    public.is_admin()
    or exists (
      select 1 from public.property_requests r
      where r.id = property_request_updates.request_id
        and r.requester_id = auth.uid()
    )
  );

create policy "Only admins insert property request updates"
  on public.property_request_updates for insert
  with check (public.is_admin());

create policy "Partner enquiries visible to partner, requester, or admin"
  on public.partner_enquiries for select
  using (auth.uid() = partner_id or auth.uid() = requester_id or public.is_admin());

create policy "Approved partners or admins insert enquiries directly (tenants use submit_property_enquiry RPC)"
  on public.partner_enquiries for insert
  with check ((auth.uid() = partner_id and public.is_approved_partner()) or public.is_admin());

create policy "Approved partners or admins update enquiry status"
  on public.partner_enquiries for update
  using ((auth.uid() = partner_id and public.is_approved_partner()) or public.is_admin())
  with check ((auth.uid() = partner_id and public.is_approved_partner()) or public.is_admin());

create policy "Admins delete property enquiries"
  on public.partner_enquiries for delete
  using (public.is_admin());

create policy "Partner rent records visible to partner, tenant, or admin"
  on public.partner_rent_records for select
  using (auth.uid() = partner_id or auth.uid() = tenant_id or public.is_admin());

create policy "Partner rent records inserted by approved partner or admin"
  on public.partner_rent_records for insert
  with check ((auth.uid() = partner_id and public.is_approved_partner()) or public.is_admin());

create policy "Partner rent records updated by approved partner or admin"
  on public.partner_rent_records for update
  using ((auth.uid() = partner_id and public.is_approved_partner()) or public.is_admin())
  with check ((auth.uid() = partner_id and public.is_approved_partner()) or public.is_admin());

create policy "Partner maintenance visible to partner, reporter, or admin"
  on public.partner_maintenance_items for select
  using (auth.uid() = partner_id or auth.uid() = reported_by_user_id or public.is_admin());

create policy "Partner maintenance managed by approved partner or admin"
  on public.partner_maintenance_items for all
  using ((auth.uid() = partner_id and public.is_approved_partner()) or public.is_admin())
  with check ((auth.uid() = partner_id and public.is_approved_partner()) or public.is_admin());

-- ---------------- D. ROOMMATES & PRIVATE MESSAGING ----------------
create policy "Active roommate profiles readable by age-verified active users"
  on public.roommate_profiles for select
  using (
    (public.is_active_user() and is_active = true and moderation_status = 'active')
    or auth.uid() = user_id
    or public.is_admin()
  );

create policy "Active users manage own roommate profile"
  on public.roommate_profiles for all
  using ((auth.uid() = user_id and public.is_active_user()) or public.is_admin())
  with check ((auth.uid() = user_id and public.is_active_user()) or public.is_admin());

create policy "Roommate interests visible to sender, target owner, or admin"
  on public.roommate_interests for select
  using (
    auth.uid() = sender_id
    or public.is_admin()
    or exists (
      select 1 from public.roommate_profiles rp
      where rp.id = roommate_interests.roommate_profile_id and rp.user_id = auth.uid()
    )
  );

create policy "Active users send roommate interests as themselves"
  on public.roommate_interests for insert
  with check (auth.uid() = sender_id and public.is_active_user() and status = 'sent');

create policy "Target roommate profile owner responds to roommate interest"
  on public.roommate_interests for update
  using (
    public.is_admin()
    or (
      public.is_active_user()
      and exists (
        select 1 from public.roommate_profiles rp
        where rp.id = roommate_interests.roommate_profile_id and rp.user_id = auth.uid()
      )
    )
  )
  with check (
    public.is_admin()
    or (
      public.is_active_user()
      and exists (
        select 1 from public.roommate_profiles rp
        where rp.id = roommate_interests.roommate_profile_id and rp.user_id = auth.uid()
      )
    )
  );

create policy "Active senders withdraw own roommate interest; admins delete any"
  on public.roommate_interests for delete
  using ((auth.uid() = sender_id and public.is_active_user()) or public.is_admin());

create policy "Conversations visible only to participants or admin"
  on public.conversations for select
  using (
    public.is_conversation_participant(id)
    or auth.uid() = created_by
    or public.is_admin()
  );

create policy "Active authenticated users create conversations"
  on public.conversations for insert
  with check (auth.uid() = created_by and public.is_active_user());

create policy "Participants read conversation membership"
  on public.conversation_participants for select
  using (
    public.is_conversation_participant(conversation_id)
    or public.is_admin()
  );

-- Only the conversation creator or an admin may add participants (prevents unauthorized self-joining)
create policy "Only conversation creator or admin adds participants"
  on public.conversation_participants for insert
  with check (
    public.is_admin()
    or (
      public.is_active_user()
      and exists (
        select 1 from public.conversations c
        where c.id = conversation_id and c.created_by = auth.uid()
      )
      and exists (
        select 1 from public.profiles p
        where p.id = conversation_participants.user_id
          and p.account_status <> 'banned'
      )
    )
  );

create policy "Participants update own read status"
  on public.conversation_participants for update
  using (auth.uid() = user_id and public.is_active_user())
  with check (auth.uid() = user_id and public.is_active_user());

create policy "Messages readable only by conversation participants or admin"
  on public.messages for select
  using (public.is_conversation_participant(conversation_id) or public.is_admin());

create policy "Active participants send messages as themselves"
  on public.messages for insert
  with check (
    auth.uid() = sender_id
    and public.is_active_user()
    and public.is_conversation_participant(conversation_id)
  );

create policy "Active senders edit or soft-delete own messages; admins moderate"
  on public.messages for update
  using (
    (auth.uid() = sender_id and public.is_active_user() and public.is_conversation_participant(conversation_id))
    or public.is_admin()
  )
  with check (
    (auth.uid() = sender_id and public.is_active_user() and public.is_conversation_participant(conversation_id))
    or public.is_admin()
  );

-- ---------------- E. ADVOCACY, PULSE, NOTIFICATIONS & ADMIN ----------------
create policy "Complaints readable by owner or admin"
  on public.advocacy_complaints for select
  using (auth.uid() = user_id or public.is_admin());

create policy "Active users submit own advocacy complaints"
  on public.advocacy_complaints for insert
  with check (auth.uid() = user_id and public.is_active_user() and status = 'Submitted');

create policy "Only admins update complaint status and assignments"
  on public.advocacy_complaints for update
  using (public.is_admin())
  with check (public.is_admin());

create policy "Advocacy logs visible to complaint owner (non-internal) or admin"
  on public.advocacy_action_logs for select
  using (
    public.is_admin()
    or (
      is_internal_note = false
      and exists (
        select 1 from public.advocacy_complaints c
        where c.id = advocacy_action_logs.complaint_id and c.user_id = auth.uid()
      )
    )
  );

create policy "Only admins append or edit advocacy case logs"
  on public.advocacy_action_logs for insert
  with check (public.is_admin());

create policy "Only admins update advocacy case logs"
  on public.advocacy_action_logs for update
  using (public.is_admin())
  with check (public.is_admin());

-- Pulse: strictly read-only to users; ALL mutations go through SECURITY DEFINER engine & admin RPCs
create policy "Pulse balances readable by owner or admin"
  on public.pulse_balances for select
  using (auth.uid() = user_id or public.is_admin());

create policy "Pulse ledger readable by owner or admin"
  on public.pulse_ledger for select
  using (auth.uid() = user_id or public.is_admin());

create policy "Notifications readable by recipient or admin"
  on public.notifications for select
  using (
    (target_role = 'user' and auth.uid() = recipient_id)
    or (target_role = 'admin' and public.is_admin())
  );

create policy "Recipients mark own notifications read"
  on public.notifications for update
  using (
    (target_role = 'user' and auth.uid() = recipient_id)
    or (target_role = 'admin' and public.is_admin())
  )
  with check (
    (target_role = 'user' and auth.uid() = recipient_id)
    or (target_role = 'admin' and public.is_admin())
  );

create policy "Recipients dismiss own notifications"
  on public.notifications for delete
  using (
    (target_role = 'user' and auth.uid() = recipient_id)
    or (target_role = 'admin' and public.is_admin())
  );

create policy "Active users create reports as themselves"
  on public.user_reports for insert
  with check (auth.uid() = reporter_id and public.is_active_user() and status = 'Open');

create policy "Reporters view own reports; admins view all"
  on public.user_reports for select
  using (auth.uid() = reporter_id or public.is_admin());

create policy "Only admins update report moderation status"
  on public.user_reports for update
  using (public.is_admin())
  with check (public.is_admin());

create policy "Only admins read audit logs"
  on public.admin_audit_logs for select
  using (public.is_admin());

-- =============================================================================
-- DEFENSE-IN-DEPTH TABLE PRIVILEGE HARDENING (REVOKE / GRANT)
-- =============================================================================
-- Anonymous visitors may never INSERT/UPDATE/DELETE any public table directly
-- (public ad enquiries & impressions use explicit validated SECURITY DEFINER RPCs).
revoke insert, update, delete, truncate on all tables in schema public from anon;

-- Strict append-only / server-calculated / lookup tables: forbid direct writes from authenticated too
revoke insert, update, delete, truncate on
  public.pulse_balances,
  public.pulse_ledger,
  public.admin_audit_logs,
  public.hashtags,
  public.post_hashtags,
  public.ad_campaign_metrics,
  public.property_categories
from anon, authenticated;

-- Tables where authenticated users (or admins via authenticated JWT) may never DELETE rows
revoke delete on
  public.profiles,
  public.user_private_details,
  public.partner_applications,
  public.property_requests,
  public.property_request_responses,
  public.property_request_updates,
  public.partner_rent_records,
  public.conversations,
  public.conversation_participants,
  public.messages,
  public.advocacy_complaints,
  public.advocacy_action_logs,
  public.user_reports
from anon, authenticated;

-- Tables where direct INSERT is handled strictly by auth/system triggers or RPCs
revoke insert on
  public.profiles,
  public.user_private_details,
  public.notifications
from anon, authenticated;
