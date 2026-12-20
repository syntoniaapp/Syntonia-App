import { isSupabaseConfigured, supabase } from '../lib/supabase';
import {
  AdvocacyAttachment,
  AdvocacyComplaint,
  AppNotification,
  ChatMessage,
  ComplaintCategory,
  ComplaintStatus,
  ConversationThread,
  RoommateProfile,
} from '../types/syntonia';
import { isValidUuid } from './onboardingService';

function computeInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return (parts[0] || 'SY').slice(0, 2).toUpperCase();
}

function formatRelativeTime(isoDate: string): string {
  const ts = new Date(isoDate).getTime();
  if (!Number.isFinite(ts)) return 'Recently';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return new Date(ts).toLocaleDateString('en-NG', {
    month: 'short',
    day: 'numeric',
  });
}

// ---------------- ROOMMATES ----------------

export async function fetchSupabaseRoommates(currentUserId?: string): Promise<RoommateProfile[]> {
  if (!isSupabaseConfigured() || !supabase) return [];

  const { data: rows, error } = await supabase
    .from('roommate_profiles')
    .select('*')
    .eq('is_active', true)
    .eq('moderation_status', 'active')
    .order('created_at', { ascending: false })
    .limit(50);

  if (error || !Array.isArray(rows) || rows.length === 0) return [];

  const userIds = Array.from(new Set(rows.map((r) => String(r.user_id)).filter(isValidUuid)));
  const profileIds = rows.map((r) => String(r.id)).filter(isValidUuid);

  const [profilesRes, interestsRes] = await Promise.all([
    userIds.length > 0
      ? supabase
          .from('public_profiles')
          .select('id, full_name, username, initials, pulse_score')
          .in('id', userIds)
      : Promise.resolve({ data: null, error: null }),
    currentUserId && profileIds.length > 0
      ? supabase
          .from('roommate_interests')
          .select('roommate_profile_id')
          .eq('sender_id', currentUserId)
          .in('roommate_profile_id', profileIds)
      : Promise.resolve({ data: null, error: null }),
  ]);

  const profMap = new Map<
    string,
    { fullName: string; username: string; initials: string; pulseScore: number }
  >();
  for (const p of profilesRes.data || []) {
    const clean = String(p.username || '').trim().replace(/^@+/, '');
    const fullName = String(p.full_name || '').trim() || (clean ? `@${clean}` : 'Syntonía Member');
    profMap.set(String(p.id), {
      fullName,
      username: clean ? `@${clean}` : '@member',
      initials: String(p.initials || '').trim() || computeInitials(fullName),
      pulseScore: Math.round(Number(p.pulse_score ?? 100)),
    });
  }

  const sentSet = new Set(
    Array.isArray(interestsRes.data)
      ? interestsRes.data.map((r: { roommate_profile_id: string }) => String(r.roommate_profile_id))
      : []
  );

  return rows.map((r): RoommateProfile => {
    const uid = String(r.user_id);
    const prof = profMap.get(uid);
    return {
      id: String(r.id),
      userId: uid,
      name: prof?.fullName || 'Syntonía Member',
      handle: prof?.username || '@member',
      initials: prof?.initials || 'SY',
      age: Number(r.age ?? 22),
      gender: r.gender === 'Female' ? 'Female' : 'Male',
      status: r.status === 'Student' ? 'Student' : 'Working Professional',
      occupationOrSchool: String(r.occupation_or_school || ''),
      state: String(r.state || 'Lagos'),
      preferredLocation: String(r.preferred_location || ''),
      preferredAccommodationType: String(r.preferred_accommodation_type || '2-Bedroom Flat'),
      hasAccommodation: Boolean(r.has_accommodation),
      budgetMinNaira: Number(r.budget_min_naira ?? 0),
      budgetMaxNaira: Number(r.budget_max_naira ?? 0),
      sharingCount: Number(r.sharing_count ?? 1),
      preferredAgeRange: String(r.preferred_age_range || '20-30'),
      genderPreference:
        r.gender_preference === 'Male Only' || r.gender_preference === 'Female Only'
          ? r.gender_preference
          : 'Any Gender',
      cleanliness:
        r.cleanliness === 'Very Tidy' || r.cleanliness === 'Flexible' ? r.cleanliness : 'Moderate',
      smoking:
        r.smoking === 'Outdoor Only' || r.smoking === 'No Preference' ? r.smoking : 'Non-Smoker',
      sleepingHabits:
        r.sleeping_habits === 'Early Bird' || r.sleeping_habits === 'Night Owl'
          ? r.sleeping_habits
          : 'Flexible',
      schedule: String(r.schedule || ''),
      lifestyleTags: Array.isArray(r.lifestyle_tags) ? r.lifestyle_tags.map(String) : [],
      bio: String(r.bio || ''),
      expectations: String(r.expectations || ''),
      compatibilityScore: 86,
      pulseScore: prof?.pulseScore ?? 100,
      isActive: Boolean(r.is_active),
      interestSent: sentSet.has(String(r.id)),
    };
  });
}

export async function upsertSupabaseRoommateProfile(
  userId: string,
  profile: Omit<RoommateProfile, 'id' | 'initials' | 'compatibilityScore' | 'pulseScore' | 'isActive'>
): Promise<{ roommate?: RoommateProfile; error?: string }> {
  if (!isSupabaseConfigured() || !supabase || !isValidUuid(userId)) {
    return { error: 'Authenticated Supabase session required to publish a roommate listing.' };
  }

  const minBudget = Math.max(1000, Math.round(profile.budgetMinNaira || 1000));
  const maxBudget = Math.max(minBudget, Math.round(profile.budgetMaxNaira || minBudget));

  const { data, error } = await supabase
    .from('roommate_profiles')
    .upsert(
      {
        user_id: userId,
        age: Math.min(99, Math.max(18, Math.round(profile.age || 22))),
        gender: profile.gender === 'Female' ? 'Female' : 'Male',
        status: profile.status === 'Student' ? 'Student' : 'Working Professional',
        occupation_or_school: profile.occupationOrSchool.trim(),
        state: profile.state.trim(),
        preferred_location: profile.preferredLocation.trim(),
        preferred_accommodation_type: profile.preferredAccommodationType.trim() || '2-Bedroom Flat',
        has_accommodation: Boolean(profile.hasAccommodation),
        budget_min_naira: minBudget,
        budget_max_naira: maxBudget,
        sharing_count: Math.min(10, Math.max(1, Math.round(profile.sharingCount || 1))),
        preferred_age_range: profile.preferredAgeRange.trim() || '20-30',
        gender_preference: profile.genderPreference,
        cleanliness: profile.cleanliness,
        smoking: profile.smoking,
        sleeping_habits: profile.sleepingHabits,
        schedule: profile.schedule.trim(),
        lifestyle_tags: profile.lifestyleTags || [],
        bio: profile.bio.trim(),
        expectations: profile.expectations.trim(),
        is_active: true,
      },
      { onConflict: 'user_id' }
    )
    .select('*')
    .single();

  if (error || !data) {
    return { error: error?.message || 'Unable to save roommate profile right now.' };
  }

  return {
    roommate: {
      ...profile,
      id: String(data.id),
      userId,
      initials: computeInitials(profile.name),
      compatibilityScore: 90,
      pulseScore: 100,
      isActive: true,
    },
  };
}

export async function toggleSupabaseRoommateInterest(
  userId: string,
  roommateProfileId: string,
  currentlySent: boolean
): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured() || !supabase || !isValidUuid(userId) || !isValidUuid(roommateProfileId)) {
    return { ok: false, error: 'Sign in with a verified account to express roommate interest.' };
  }

  if (currentlySent) {
    const { error } = await supabase
      .from('roommate_interests')
      .delete()
      .eq('sender_id', userId)
      .eq('roommate_profile_id', roommateProfileId);
    return error ? { ok: false, error: error.message } : { ok: true };
  }

  const { error } = await supabase.from('roommate_interests').insert({
    sender_id: userId,
    roommate_profile_id: roommateProfileId,
    status: 'sent',
  });
  if (error && error.code !== '23505') {
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

// ---------------- MESSAGING ----------------

export async function fetchSupabaseConversations(
  currentUserId: string
): Promise<ConversationThread[]> {
  if (!isSupabaseConfigured() || !supabase || !isValidUuid(currentUserId)) return [];

  const { data: myPartRows, error: partErr } = await supabase
    .from('conversation_participants')
    .select('conversation_id, unread_count')
    .eq('user_id', currentUserId);

  if (partErr || !Array.isArray(myPartRows) || myPartRows.length === 0) return [];

  const convIds = Array.from(new Set(myPartRows.map((r) => String(r.conversation_id))));
  const unreadByConv = new Map<string, number>();
  for (const r of myPartRows) {
    unreadByConv.set(String(r.conversation_id), Number(r.unread_count ?? 0));
  }

  const [convsRes, allPartsRes, msgsRes] = await Promise.all([
    supabase
      .from('conversations')
      .select('id, context_label, last_message_at')
      .in('id', convIds)
      .order('last_message_at', { ascending: false }),
    supabase
      .from('conversation_participants')
      .select('conversation_id, user_id')
      .in('conversation_id', convIds),
    supabase
      .from('messages')
      .select('id, conversation_id, sender_id, body, created_at')
      .in('conversation_id', convIds)
      .is('deleted_at', null)
      .order('created_at', { ascending: true }),
  ]);

  const otherUserByConv = new Map<string, string>();
  const otherUserIds: string[] = [];
  for (const p of allPartsRes.data || []) {
    const cid = String(p.conversation_id);
    const uid = String(p.user_id);
    if (uid !== currentUserId && !otherUserByConv.has(cid)) {
      otherUserByConv.set(cid, uid);
      if (isValidUuid(uid)) otherUserIds.push(uid);
    }
  }

  const profMap = new Map<
    string,
    { fullName: string; username: string; initials: string; avatarUrl?: string }
  >();
  if (otherUserIds.length > 0) {
    const { data: profData } = await supabase
      .from('public_profiles')
      .select('id, full_name, username, initials, avatar_url')
      .in('id', Array.from(new Set(otherUserIds)));
    for (const p of profData || []) {
      const clean = String(p.username || '').trim().replace(/^@+/, '');
      const fullName = String(p.full_name || '').trim() || (clean ? `@${clean}` : 'Syntonía Member');
      const rawAvatar = typeof p.avatar_url === 'string' ? p.avatar_url.trim() : '';
      const avatarUrl =
        rawAvatar &&
        (rawAvatar.startsWith('https://') ||
          rawAvatar.startsWith('http://') ||
          rawAvatar.startsWith('/'))
          ? rawAvatar
          : undefined;
      profMap.set(String(p.id), {
        fullName,
        username: clean ? `@${clean}` : '@member',
        initials: String(p.initials || '').trim() || computeInitials(fullName),
        avatarUrl,
      });
    }
  }

  const msgsByConv = new Map<string, ChatMessage[]>();
  for (const m of msgsRes.data || []) {
    const cid = String(m.conversation_id);
    const list = msgsByConv.get(cid) || [];
    list.push({
      id: String(m.id),
      sender: String(m.sender_id) === currentUserId ? 'me' : 'them',
      text: String(m.body || ''),
      timestamp: formatRelativeTime(String(m.created_at || '')),
    });
    msgsByConv.set(cid, list);
  }

  return (convsRes.data || []).map((c): ConversationThread => {
    const cid = String(c.id);
    const otherUid = otherUserByConv.get(cid);
    const prof = otherUid ? profMap.get(otherUid) : undefined;
    return {
      id: cid,
      targetUserId: otherUid,
      participantName: prof?.fullName || String(c.context_label || 'Syntonía Member'),
      participantHandle: prof?.username || '@syntonia',
      participantInitials: prof?.initials || 'SY',
      participantAvatarUrl: prof?.avatarUrl,
      contextLabel: String(c.context_label || 'Direct Message'),
      unreadCount: unreadByConv.get(cid) ?? 0,
      lastTimestamp: formatRelativeTime(String(c.last_message_at || '')),
      messages: msgsByConv.get(cid) || [],
    };
  });
}

export async function startOrOpenSupabaseConversation(
  currentUserId: string,
  participant: {
    targetUserId?: string;
    name: string;
    handle: string;
    initials: string;
    contextLabel: string;
    roommateProfileId?: string;
  }
): Promise<{ conversationId?: string; error?: string }> {
  if (!isSupabaseConfigured() || !supabase || !isValidUuid(currentUserId)) {
    return { error: 'Sign in with a valid account to start a conversation.' };
  }

  const targetUid =
    participant.targetUserId && isValidUuid(participant.targetUserId)
      ? participant.targetUserId
      : undefined;

  if (!targetUid || targetUid === currentUserId) {
    return { error: 'This member cannot receive direct messages right now.' };
  }

  // Check if an active thread with this user already exists
  const existing = await fetchSupabaseConversations(currentUserId);
  const matched = existing.find(
    (c) =>
      c.targetUserId === targetUid ||
      c.participantHandle.toLowerCase() === participant.handle.toLowerCase()
  );
  if (matched) {
    return { conversationId: matched.id };
  }

  // Conversation creation must go through the SECURITY DEFINER RPC.
  // It validates active/age-verified participants and, for roommate chats,
  // requires an accepted roommate interest before creating the thread.
  const contextType = participant.roommateProfileId ? 'roommate' : 'direct';
  const roommateProfileId =
    participant.roommateProfileId && isValidUuid(participant.roommateProfileId)
      ? participant.roommateProfileId
      : null;

  if (contextType === 'roommate' && !roommateProfileId) {
    return { error: 'A valid roommate profile is required to start this conversation.' };
  }

  const { data: conversationId, error: conversationError } = await supabase.rpc(
    'create_conversation',
    {
      p_participant_ids: [currentUserId, targetUid],
      p_context_type: contextType,
      p_context_label: (participant.contextLabel || 'Direct Message').trim(),
      p_roommate_profile_id: roommateProfileId,
    }
  );

  if (conversationError || !conversationId) {
    return {
      error: conversationError?.message || 'Unable to start conversation right now.',
    };
  }

  const convId = String(conversationId);
  if (!isValidUuid(convId)) {
    return { error: 'The conversation service returned an invalid conversation ID.' };
  }

  return { conversationId: convId };
}

export async function sendSupabaseMessage(
  currentUserId: string,
  conversationId: string,
  body: string
): Promise<{ message?: ChatMessage; error?: string }> {
  if (!isSupabaseConfigured() || !supabase || !isValidUuid(currentUserId) || !isValidUuid(conversationId)) {
    return { error: 'Authenticated session required to send messages.' };
  }

  const { data, error } = await supabase
    .from('messages')
    .insert({
      conversation_id: conversationId,
      sender_id: currentUserId,
      body: body.trim(),
    })
    .select('id, body, created_at')
    .single();

  if (error || !data) {
    return { error: error?.message || 'Unable to send message right now.' };
  }

  return {
    message: {
      id: String(data.id),
      sender: 'me',
      text: String(data.body || body.trim()),
      timestamp: formatRelativeTime(String(data.created_at || new Date().toISOString())),
    },
  };
}

export async function markSupabaseThreadRead(
  currentUserId: string,
  conversationId: string
): Promise<void> {
  if (!isSupabaseConfigured() || !supabase || !isValidUuid(currentUserId) || !isValidUuid(conversationId)) {
    return;
  }
  await supabase
    .from('conversation_participants')
    .update({ unread_count: 0, last_read_at: new Date().toISOString() })
    .eq('conversation_id', conversationId)
    .eq('user_id', currentUserId);
}

// ---------------- TENANT ADVOCACY ----------------

export async function fetchSupabaseComplaints(userId: string): Promise<AdvocacyComplaint[]> {
  if (!isSupabaseConfigured() || !supabase || !isValidUuid(userId)) return [];

  const { data: rows, error } = await supabase
    .from('advocacy_complaints')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error || !Array.isArray(rows) || rows.length === 0) return [];

  const ids = rows.map((r) => String(r.id));
  const { data: logRows } = await supabase
    .from('advocacy_action_logs')
    .select('complaint_id, note, created_at')
    .in('complaint_id', ids)
    .eq('is_internal_note', false)
    .order('created_at', { ascending: true });

  const logsById = new Map<string, { date: string; note: string }[]>();
  for (const log of logRows || []) {
    const cid = String(log.complaint_id);
    const list = logsById.get(cid) || [];
    list.push({
      date: typeof log.created_at === 'string' ? log.created_at.slice(0, 10) : 'Today',
      note: String(log.note || ''),
    });
    logsById.set(cid, list);
  }

  return rows.map((row): AdvocacyComplaint => {
    const rawAttach = Array.isArray(row.attachments) ? (row.attachments as AdvocacyAttachment[]) : [];
    return {
      id: String(row.id),
      referenceId: String(row.reference_id || ''),
      category: String(row.category || 'Other Tenancy Issue') as ComplaintCategory,
      propertyReference: String(row.property_reference || ''),
      description: String(row.description || ''),
      dateOccurred: String(row.date_occurred || ''),
      submittedAt: typeof row.created_at === 'string' ? row.created_at.slice(0, 10) : '',
      status: String(row.status || 'Submitted') as ComplaintStatus,
      assignedOfficer: String(row.assigned_officer_label || 'Syntonía Advocacy Desk'),
      estimatedResponse: String(row.estimated_response || '24–48 business hours'),
      attachments: rawAttach.length > 0 ? rawAttach : undefined,
      actionsLog: logsById.get(String(row.id)) || [
        { date: 'Today', note: 'Complaint recorded in Syntonía Advocacy queue.' },
      ],
    };
  });
}

export async function createSupabaseComplaint(
  userId: string,
  input: {
    category: ComplaintCategory;
    propertyReference: string;
    description: string;
    dateOccurred: string;
    attachments?: AdvocacyAttachment[];
  }
): Promise<{ complaint?: AdvocacyComplaint; error?: string }> {
  if (!isSupabaseConfigured() || !supabase || !isValidUuid(userId)) {
    return { error: 'Authenticated Supabase session required to submit a complaint.' };
  }

  const refId = `ADV-2026-${Math.floor(100000 + Math.random() * 900000)}`;
  const today = new Date().toISOString().slice(0, 10);
  const safeDate =
    input.dateOccurred && input.dateOccurred <= today ? input.dateOccurred : today;

  const { data, error } = await supabase
    .from('advocacy_complaints')
    .insert({
      user_id: userId,
      reference_id: refId,
      category: input.category,
      property_reference: input.propertyReference.trim(),
      description: input.description.trim(),
      date_occurred: safeDate,
      attachments: (input.attachments || []).slice(0, 6),
      status: 'Submitted',
    })
    .select('*')
    .single();

  if (error || !data) {
    return { error: error?.message || 'Unable to submit advocacy complaint right now.' };
  }

  return {
    complaint: {
      id: String(data.id),
      referenceId: String(data.reference_id || refId),
      category: String(data.category || input.category) as ComplaintCategory,
      propertyReference: String(data.property_reference || input.propertyReference),
      description: String(data.description || input.description),
      dateOccurred: String(data.date_occurred || safeDate),
      submittedAt: typeof data.created_at === 'string' ? data.created_at.slice(0, 10) : today,
      status: 'Submitted',
      assignedOfficer: String(data.assigned_officer_label || 'Syntonía Advocacy Desk'),
      estimatedResponse: String(data.estimated_response || '24–48 business hours'),
      attachments: input.attachments && input.attachments.length > 0 ? input.attachments : undefined,
      actionsLog: [{ date: 'Today', note: 'Complaint recorded in Syntonía Advocacy queue.' }],
    },
  };
}

// ---------------- NOTIFICATIONS ----------------

export async function fetchSupabaseNotifications(
  userId: string,
  isAdmin: boolean
): Promise<AppNotification[]> {
  if (!isSupabaseConfigured() || !supabase || !isValidUuid(userId)) return [];

  let query = supabase
    .from('notifications')
    .select('id, type, title, description, link_to, is_read, created_at')
    .order('created_at', { ascending: false })
    .limit(50);

  if (isAdmin) {
    query = query.or(`and(target_role.eq.user,recipient_id.eq.${userId}),target_role.eq.admin`);
  } else {
    query = query.eq('target_role', 'user').eq('recipient_id', userId);
  }

  const { data, error } = await query;
  if (error || !Array.isArray(data)) return [];

  return data.map((row): AppNotification => ({
    id: String(row.id),
    type: String(row.type || 'security') as AppNotification['type'],
    title: String(row.title || 'Syntonía Update'),
    description: String(row.description || ''),
    timestamp: formatRelativeTime(String(row.created_at || '')),
    isRead: Boolean(row.is_read),
    linkTo: typeof row.link_to === 'string' ? row.link_to : '/',
  }));
}

export async function markSupabaseNotificationRead(notificationId: string): Promise<void> {
  if (!isSupabaseConfigured() || !supabase || !isValidUuid(notificationId)) return;
  await supabase
    .from('notifications')
    .update({ is_read: true, read_at: new Date().toISOString() })
    .eq('id', notificationId);
}

export async function markAllSupabaseNotificationsRead(
  userId: string,
  isAdmin: boolean
): Promise<void> {
  if (!isSupabaseConfigured() || !supabase || !isValidUuid(userId)) return;
  let query = supabase
    .from('notifications')
    .update({ is_read: true, read_at: new Date().toISOString() })
    .eq('is_read', false);

  if (isAdmin) {
    query = query.or(`and(target_role.eq.user,recipient_id.eq.${userId}),target_role.eq.admin`);
  } else {
    query = query.eq('target_role', 'user').eq('recipient_id', userId);
  }
  await query;
}

// ---------------- SAFETY (USER BLOCKING & REPORTING) ----------------

export type SafetyReportReason =
  | 'Spam or Scam'
  | 'Misleading Listing / Fake Property'
  | 'Intermediary Agent Violation'
  | 'Harassment or Abuse'
  | 'Inappropriate Content'
  | 'Safety Concern'
  | 'Other';

export interface BlockRelationshipStatus {
  isBlocked: boolean;
  blockedByMe: boolean;
  blockedMe: boolean;
  error?: string;
}

export interface SafetyReportResult {
  ok: boolean;
  reportId?: string;
  error?: string;
}

export async function blockSupabaseUser(
  blockerId: string,
  blockedUserId: string
): Promise<{ ok: boolean; error?: string }> {
  if (
    !isSupabaseConfigured() ||
    !supabase ||
    !isValidUuid(blockerId) ||
    !isValidUuid(blockedUserId)
  ) {
    return { ok: false, error: 'Authenticated Supabase session required to block a user.' };
  }

  if (blockerId === blockedUserId) {
    return { ok: false, error: 'You cannot block your own account.' };
  }

  const { error } = await supabase.from('user_blocks').insert({
    blocker_id: blockerId,
    blocked_user_id: blockedUserId,
  });

  if (error && error.code !== '23505') {
    return { ok: false, error: error.message || 'Unable to block this user right now.' };
  }

  return { ok: true };
}

export async function unblockSupabaseUser(
  blockerId: string,
  blockedUserId: string
): Promise<{ ok: boolean; error?: string }> {
  if (
    !isSupabaseConfigured() ||
    !supabase ||
    !isValidUuid(blockerId) ||
    !isValidUuid(blockedUserId)
  ) {
    return { ok: false, error: 'Authenticated Supabase session required to unblock a user.' };
  }

  if (blockerId === blockedUserId) {
    return { ok: false, error: 'Invalid user selected to unblock.' };
  }

  const { error } = await supabase
    .from('user_blocks')
    .delete()
    .eq('blocker_id', blockerId)
    .eq('blocked_user_id', blockedUserId);

  if (error) {
    return { ok: false, error: error.message || 'Unable to unblock this user right now.' };
  }

  return { ok: true };
}

export async function fetchSupabaseBlockStatus(
  currentUserId: string,
  targetUserId: string
): Promise<BlockRelationshipStatus> {
  if (
    !isSupabaseConfigured() ||
    !supabase ||
    !isValidUuid(currentUserId) ||
    !isValidUuid(targetUserId)
  ) {
    return {
      isBlocked: false,
      blockedByMe: false,
      blockedMe: false,
      error: 'Valid authenticated and target user IDs are required to check block status.',
    };
  }

  if (currentUserId === targetUserId) {
    return { isBlocked: false, blockedByMe: false, blockedMe: false };
  }

  const { data, error } = await supabase.rpc('get_user_block_status', {
    p_target_user_id: targetUserId,
  });

  if (error) {
    return {
      isBlocked: false,
      blockedByMe: false,
      blockedMe: false,
      error: error.message || 'Unable to verify block status right now.',
    };
  }

  const result = Array.isArray(data) ? data[0] : data;
  if (!result || typeof result !== 'object') {
    return {
      isBlocked: false,
      blockedByMe: false,
      blockedMe: false,
      error: 'Unable to verify block status right now.',
    };
  }

  const row = result as { blocked_by_me?: unknown; blocked_me?: unknown };
  const blockedByMe = Boolean(row.blocked_by_me);
  const blockedMe = Boolean(row.blocked_me);

  return {
    isBlocked: blockedByMe || blockedMe,
    blockedByMe,
    blockedMe,
  };
}

async function submitSupabaseSafetyReport(
  targetType: 'user' | 'message',
  targetId: string,
  reason: SafetyReportReason,
  details = ''
): Promise<SafetyReportResult> {
  if (!isSupabaseConfigured() || !supabase) {
    return { ok: false, error: 'Authenticated Supabase session required to submit a report.' };
  }

  if (!isValidUuid(targetId)) {
    return { ok: false, error: 'A valid target ID is required to submit a report.' };
  }

  const cleanedReason = reason.trim();
  if (!cleanedReason) {
    return { ok: false, error: 'Please select a reason for this report.' };
  }

  const { data, error } = await supabase.rpc('submit_safety_report', {
    p_target_type: targetType,
    p_target_id: targetId,
    p_reason: cleanedReason,
    p_details: details.trim(),
  });

  if (error) {
    return { ok: false, error: error.message || 'Unable to submit report right now.' };
  }

  let reportId: string | undefined;
  if (typeof data === 'string' && isValidUuid(data)) {
    reportId = data;
  } else if (
    data &&
    typeof data === 'object' &&
    'id' in data &&
    typeof (data as { id?: unknown }).id === 'string' &&
    isValidUuid((data as { id: string }).id)
  ) {
    reportId = (data as { id: string }).id;
  }

  return reportId ? { ok: true, reportId } : { ok: true };
}

export async function submitSupabaseUserReport(
  targetUserId: string,
  reason: SafetyReportReason,
  details = ''
): Promise<SafetyReportResult> {
  return submitSupabaseSafetyReport('user', targetUserId, reason, details);
}

export async function submitSupabaseMessageReport(
  messageId: string,
  reason: SafetyReportReason,
  details = ''
): Promise<SafetyReportResult> {
  return submitSupabaseSafetyReport('message', messageId, reason, details);
}

