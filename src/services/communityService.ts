import { isSupabaseConfigured, supabase } from '../lib/supabase';
import {
  CommentReply,
  CommunityCategory,
  CommunityFeedTab,
  PostComment,
  SocialPost,
} from '../types/syntonia';
import {
  isMissingPublicProfilesViewError,
  isValidUuid,
} from './onboardingService';

interface PublicProfileLookupRow {
  id: string;
  username: string | null;
  full_name: string | null;
  initials: string | null;
  avatar_url: string | null;
  state: string | null;
  is_official: boolean | null;
  is_verified_partner?: boolean | null;
  pulse_score: number | null;
}

interface SocialPostDbRow {
  id: string;
  author_id: string;
  category: string;
  feed_scope: string[] | null;
  author_state: string | null;
  content: string;
  hashtags: string[] | null;
  media_images: unknown;
  media_caption: string | null;
  media_video_url: string | null;
  media_video_thumbnail: string | null;
  media_video_duration_sec: number | null;
  media_video_mime_type: string | null;
  likes_count: number | null;
  reposts_count: number | null;
  shares_count: number | null;
  comments_count: number | null;
  created_at: string;
}

interface PostCommentDbRow {
  id: string;
  post_id: string;
  parent_comment_id: string | null;
  author_id: string;
  content: string;
  media_image: string | null;
  likes_count: number | null;
  created_at: string;
}

const VALID_POST_CATEGORIES = new Set<Exclude<CommunityCategory, 'All'>>([
  'Education',
  'Opportunities',
  'Entertainment',
  'Technology',
  'Business',
  'News & Gists',
  'Housing',
]);

const VALID_FEED_SCOPES = new Set<CommunityFeedTab>([
  'for-you',
  'trending',
  'nigeria',
  'campus',
]);

function computeInitials(fullName?: string | null, username?: string | null): string {
  const cleaned = (fullName || '').trim();
  if (cleaned) {
    const parts = cleaned.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
    }
    return parts[0].slice(0, 2).toUpperCase();
  }
  const handle = (username || '').trim().replace(/^@+/, '');
  return handle ? handle.slice(0, 2).toUpperCase() : 'SY';
}

function normalizeAvatarUrl(value: unknown): string | undefined {
  const raw = typeof value === 'string' ? value.trim() : '';
  if (
    raw &&
    (raw.startsWith('https://') || raw.startsWith('http://') || raw.startsWith('/'))
  ) {
    return raw;
  }
  return undefined;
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

function formatDurationLabel(seconds: number | null | undefined): string | undefined {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds <= 0) {
    return undefined;
  }
  const total = Math.round(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function parseMediaImageUrls(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const urls: string[] = [];
  for (const item of raw) {
    if (typeof item === 'string' && item.trim()) {
      urls.push(item.trim());
    } else if (
      item &&
      typeof item === 'object' &&
      'url' in item &&
      typeof (item as { url?: unknown }).url === 'string'
    ) {
      const url = (item as { url: string }).url.trim();
      if (url) urls.push(url);
    }
  }
  return urls.slice(0, 4);
}

async function fetchPublicProfilesByIds(
  profileIds: string[]
): Promise<Map<string, PublicProfileLookupRow>> {
  const map = new Map<string, PublicProfileLookupRow>();
  if (!isSupabaseConfigured() || !supabase) return map;

  const uniqueIds = Array.from(new Set(profileIds.filter((id) => isValidUuid(id))));
  if (uniqueIds.length === 0) return map;

  let rows: PublicProfileLookupRow[] | null = null;
  const viewRes = await supabase
    .from('public_profiles')
    .select(
      'id, username, full_name, initials, avatar_url, state, is_official, is_verified_partner, pulse_score'
    )
    .in('id', uniqueIds);

  if (viewRes.error && isMissingPublicProfilesViewError(viewRes.error)) {
    const legacyRes = await supabase
      .from('profiles')
      .select('id, username, full_name, initials, avatar_url, state, account_type, is_official, pulse_score')
      .in('id', uniqueIds)
      .eq('account_status', 'active')
      .eq('age_verified', true)
      .eq('onboarding_completed', true)
      .not('username', 'is', null)
      .neq('username', '');

    if (!legacyRes.error && Array.isArray(legacyRes.data)) {
      rows = legacyRes.data.map((r) => ({
        id: r.id,
        username: r.username,
        full_name: r.full_name,
        initials: r.initials,
        avatar_url: r.avatar_url,
        state: r.state,
        is_official: r.is_official,
        is_verified_partner: r.account_type === 'partner',
        pulse_score: r.pulse_score,
      }));
    }
  } else if (!viewRes.error && Array.isArray(viewRes.data)) {
    rows = viewRes.data as PublicProfileLookupRow[];
  }

  for (const row of rows || []) {
    if (row.id && row.username && row.username.trim()) {
      map.set(row.id, row);
    }
  }

  return map;
}

function mapDbPostsToSocialPosts(params: {
  postRows: SocialPostDbRow[];
  commentRows: PostCommentDbRow[];
  profileMap: Map<string, PublicProfileLookupRow>;
  likedPostIds: Set<string>;
  repostedPostIds: Set<string>;
  bookmarkedPostIds: Set<string>;
  likedCommentIds: Set<string>;
  currentUserId?: string;
}): SocialPost[] {
  const {
    postRows,
    commentRows,
    profileMap,
    likedPostIds,
    repostedPostIds,
    bookmarkedPostIds,
    likedCommentIds,
    currentUserId,
  } = params;

  const commentsByPostId = new Map<string, PostCommentDbRow[]>();
  const repliesByParentId = new Map<string, PostCommentDbRow[]>();

  for (const comment of commentRows) {
    if (comment.parent_comment_id) {
      const list = repliesByParentId.get(comment.parent_comment_id) || [];
      list.push(comment);
      repliesByParentId.set(comment.parent_comment_id, list);
    } else {
      const list = commentsByPostId.get(comment.post_id) || [];
      list.push(comment);
      commentsByPostId.set(comment.post_id, list);
    }
  }

  const mapped: SocialPost[] = [];

  for (const row of postRows) {
    const profile = profileMap.get(row.author_id);
    const isSelf = Boolean(currentUserId && row.author_id === currentUserId);
    if (!profile && !isSelf) {
      continue;
    }

    const cleanUsername = (profile?.username || '').trim().replace(/^@+/, '');
    if (!cleanUsername && !isSelf) {
      continue;
    }

    const fullName = (profile?.full_name || '').trim() || (cleanUsername ? `@${cleanUsername}` : 'Syntonía Member');
    const authorHandle = cleanUsername ? `@${cleanUsername}` : '@member';
    const authorInitials =
      (profile?.initials || '').trim() || computeInitials(profile?.full_name, cleanUsername);
    const authorState = (row.author_state || profile?.state || 'Nigeria').trim() || 'Nigeria';
    const category = VALID_POST_CATEGORIES.has(row.category as Exclude<CommunityCategory, 'All'>)
      ? (row.category as Exclude<CommunityCategory, 'All'>)
      : 'Housing';
    const rawScopes = Array.isArray(row.feed_scope) ? row.feed_scope : [];
    const feedScope = rawScopes.filter((s): s is CommunityFeedTab =>
      VALID_FEED_SCOPES.has(s as CommunityFeedTab)
    );
    if (feedScope.length === 0) feedScope.push('for-you');

    const mediaUrls = parseMediaImageUrls(row.media_images);
    const topLevelComments = (commentsByPostId.get(row.id) || []).map((c): PostComment => {
      const cProf = profileMap.get(c.author_id);
      const cUsername = (cProf?.username || '').trim().replace(/^@+/, '');
      const cName = (cProf?.full_name || '').trim() || (cUsername ? `@${cUsername}` : 'Member');
      const replies = (repliesByParentId.get(c.id) || []).map((r): CommentReply => {
        const rProf = profileMap.get(r.author_id);
        const rUsername = (rProf?.username || '').trim().replace(/^@+/, '');
        const rName = (rProf?.full_name || '').trim() || (rUsername ? `@${rUsername}` : 'Member');
        return {
          id: r.id,
          authorName: rName,
          authorHandle: rUsername ? `@${rUsername}` : '@member',
          authorInitials:
            (rProf?.initials || '').trim() || computeInitials(rProf?.full_name, rUsername),
          isOfficial: Boolean(rProf?.is_official),
          content: r.content,
          mediaImage: r.media_image || undefined,
          createdAt: formatRelativeTime(r.created_at),
          likes: Math.max(0, Number(r.likes_count ?? 0)),
          isLiked: likedCommentIds.has(r.id),
        };
      });

      return {
        id: c.id,
        authorName: cName,
        authorHandle: cUsername ? `@${cUsername}` : '@member',
        authorInitials:
          (cProf?.initials || '').trim() || computeInitials(cProf?.full_name, cUsername),
        isOfficial: Boolean(cProf?.is_official),
        content: c.content,
        mediaImage: c.media_image || undefined,
        createdAt: formatRelativeTime(c.created_at),
        likes: Math.max(0, Number(c.likes_count ?? 0)),
        isLiked: likedCommentIds.has(c.id),
        replies,
      };
    });

    const authorRole = profile?.is_official
      ? 'Official Platform Account'
      : profile?.is_verified_partner
        ? `Verified Partner · ${authorState}`
        : `Member · ${authorState}`;

    mapped.push({
      id: row.id,
      authorId: row.author_id,
      authorName: fullName,
      authorHandle,
      authorInitials,
      authorAvatarUrl: normalizeAvatarUrl(profile?.avatar_url),
      authorRole,
      authorState,
      authorPulse: Math.round(Number(profile?.pulse_score ?? 100)),
      isOfficial: Boolean(profile?.is_official),
      authorResolvable: Boolean(profile),
      category,
      feedScope,
      content: row.content,
      hashtags: Array.isArray(row.hashtags) && row.hashtags.length > 0 ? row.hashtags : ['#Syntonia'],
      mediaImage: mediaUrls.length === 1 ? mediaUrls[0] : undefined,
      mediaImages: mediaUrls.length > 1 ? mediaUrls : undefined,
      mediaCaption: row.media_caption || undefined,
      mediaVideoUrl: row.media_video_url || undefined,
      mediaVideoThumbnail: row.media_video_thumbnail || undefined,
      mediaVideoDurationSec:
        typeof row.media_video_duration_sec === 'number' ? row.media_video_duration_sec : undefined,
      mediaVideoMimeType: row.media_video_mime_type || undefined,
      videoDuration: formatDurationLabel(row.media_video_duration_sec),
      createdAt: formatRelativeTime(row.created_at),
      likes: Math.max(0, Number(row.likes_count ?? 0)),
      reposts: Math.max(0, Number(row.reposts_count ?? 0)),
      shares: Math.max(0, Number(row.shares_count ?? 0)),
      comments: topLevelComments,
      isLiked: likedPostIds.has(row.id),
      isReposted: repostedPostIds.has(row.id),
      isBookmarked: bookmarkedPostIds.has(row.id),
    });
  }

  return mapped;
}

async function fetchLikedCommentIds(
  commentIds: string[],
  currentUserId?: string
): Promise<Set<string>> {
  const liked = new Set<string>();
  if (!isSupabaseConfigured() || !supabase || !currentUserId || commentIds.length === 0) {
    return liked;
  }
  const { data, error } = await supabase
    .from('comment_likes')
    .select('comment_id')
    .eq('user_id', currentUserId)
    .in('comment_id', commentIds);
  if (!error && Array.isArray(data)) {
    for (const row of data as { comment_id: string }[]) {
      if (row.comment_id) liked.add(row.comment_id);
    }
  }
  return liked;
}

export async function fetchSupabaseHomeFeedPosts(
  currentUserId?: string,
  limit = 40
): Promise<{ posts: SocialPost[]; error?: string }> {
  if (!isSupabaseConfigured() || !supabase) {
    return { posts: [] };
  }

  const { data: postData, error: postsError } = await supabase
    .from('social_posts')
    .select(
      'id, author_id, category, feed_scope, author_state, content, hashtags, media_images, media_caption, media_video_url, media_video_thumbnail, media_video_duration_sec, media_video_mime_type, likes_count, reposts_count, shares_count, comments_count, created_at'
    )
    .eq('is_published', true)
    .eq('moderation_status', 'active')
    .order('created_at', { ascending: false })
    .limit(limit);

  if (postsError) {
    console.error('[Syntonía Feed] Failed to fetch Supabase social_posts:', {
      code: postsError.code ?? null,
      message: postsError.message,
    });
    return { posts: [], error: postsError.message };
  }

  const postRows = (postData || []) as SocialPostDbRow[];
  if (postRows.length === 0) {
    return { posts: [] };
  }

  const postIds = postRows.map((p) => p.id);

  const [commentsRes, likesRes, repostsRes, bookmarksRes] = await Promise.all([
    supabase
      .from('post_comments')
      .select('id, post_id, parent_comment_id, author_id, content, media_image, likes_count, created_at')
      .in('post_id', postIds)
      .eq('moderation_status', 'active')
      .order('created_at', { ascending: true }),
    currentUserId
      ? supabase
          .from('post_likes')
          .select('post_id')
          .eq('user_id', currentUserId)
          .in('post_id', postIds)
      : Promise.resolve({ data: null, error: null }),
    currentUserId
      ? supabase
          .from('post_reposts')
          .select('post_id')
          .eq('user_id', currentUserId)
          .in('post_id', postIds)
      : Promise.resolve({ data: null, error: null }),
    currentUserId
      ? supabase
          .from('post_bookmarks')
          .select('post_id')
          .eq('user_id', currentUserId)
          .in('post_id', postIds)
      : Promise.resolve({ data: null, error: null }),
  ]);

  const commentRows = (!commentsRes.error && Array.isArray(commentsRes.data)
    ? commentsRes.data
    : []) as PostCommentDbRow[];

  const allAuthorIds = [
    ...postRows.map((p) => p.author_id),
    ...commentRows.map((c) => c.author_id),
  ];
  const [profileMap, likedCommentIds] = await Promise.all([
    fetchPublicProfilesByIds(allAuthorIds),
    fetchLikedCommentIds(
      commentRows.map((c) => c.id),
      currentUserId
    ),
  ]);

  const likedPostIds = new Set<string>(
    Array.isArray(likesRes.data) ? likesRes.data.map((r: { post_id: string }) => r.post_id) : []
  );
  const repostedPostIds = new Set<string>(
    Array.isArray(repostsRes.data) ? repostsRes.data.map((r: { post_id: string }) => r.post_id) : []
  );
  const bookmarkedPostIds = new Set<string>(
    Array.isArray(bookmarksRes.data)
      ? bookmarksRes.data.map((r: { post_id: string }) => r.post_id)
      : []
  );

  return {
    posts: mapDbPostsToSocialPosts({
      postRows,
      commentRows,
      profileMap,
      likedPostIds,
      repostedPostIds,
      bookmarkedPostIds,
      likedCommentIds,
      currentUserId,
    }),
  };
}

export async function fetchSupabasePostById(
  postId: string,
  currentUserId?: string
): Promise<SocialPost | null> {
  if (!isSupabaseConfigured() || !supabase || !isValidUuid(postId)) {
    return null;
  }

  const { data: postRow, error } = await supabase
    .from('social_posts')
    .select(
      'id, author_id, category, feed_scope, author_state, content, hashtags, media_images, media_caption, media_video_url, media_video_thumbnail, media_video_duration_sec, media_video_mime_type, likes_count, reposts_count, shares_count, comments_count, created_at'
    )
    .eq('id', postId)
    .maybeSingle();

  if (error || !postRow) {
    return null;
  }

  const row = postRow as SocialPostDbRow;
  const [commentsRes, likesRes, repostsRes, bookmarksRes] = await Promise.all([
    supabase
      .from('post_comments')
      .select('id, post_id, parent_comment_id, author_id, content, media_image, likes_count, created_at')
      .eq('post_id', row.id)
      .eq('moderation_status', 'active')
      .order('created_at', { ascending: true }),
    currentUserId
      ? supabase
          .from('post_likes')
          .select('post_id')
          .eq('user_id', currentUserId)
          .eq('post_id', row.id)
      : Promise.resolve({ data: null, error: null }),
    currentUserId
      ? supabase
          .from('post_reposts')
          .select('post_id')
          .eq('user_id', currentUserId)
          .eq('post_id', row.id)
      : Promise.resolve({ data: null, error: null }),
    currentUserId
      ? supabase
          .from('post_bookmarks')
          .select('post_id')
          .eq('user_id', currentUserId)
          .eq('post_id', row.id)
      : Promise.resolve({ data: null, error: null }),
  ]);

  const commentRows = (!commentsRes.error && Array.isArray(commentsRes.data)
    ? commentsRes.data
    : []) as PostCommentDbRow[];

  const [profileMap, likedCommentIds] = await Promise.all([
    fetchPublicProfilesByIds([row.author_id, ...commentRows.map((c) => c.author_id)]),
    fetchLikedCommentIds(
      commentRows.map((c) => c.id),
      currentUserId
    ),
  ]);

  const mapped = mapDbPostsToSocialPosts({
    postRows: [row],
    commentRows,
    profileMap,
    likedPostIds: new Set(
      Array.isArray(likesRes.data) ? likesRes.data.map((r: { post_id: string }) => r.post_id) : []
    ),
    repostedPostIds: new Set(
      Array.isArray(repostsRes.data) ? repostsRes.data.map((r: { post_id: string }) => r.post_id) : []
    ),
    bookmarkedPostIds: new Set(
      Array.isArray(bookmarksRes.data)
        ? bookmarksRes.data.map((r: { post_id: string }) => r.post_id)
        : []
    ),
    likedCommentIds,
    currentUserId,
  });

  return mapped[0] || null;
}

export async function createSupabaseSocialPost(params: {
  authorId: string;
  authorState: string;
  content: string;
  category: Exclude<CommunityCategory, 'All'>;
  hashtags: string[];
  mediaImage?: string;
  mediaImages?: string[];
  mediaVideoUrl?: string;
  mediaVideoThumbnail?: string;
  mediaVideoDurationSec?: number;
}): Promise<{ post?: SocialPost; error?: string }> {
  if (!isSupabaseConfigured() || !supabase || !isValidUuid(params.authorId)) {
    return { error: 'Authenticated Supabase session required to publish posts.' };
  }

  const imageList =
    params.mediaImages && params.mediaImages.length > 0
      ? params.mediaImages.slice(0, 4)
      : params.mediaImage
        ? [params.mediaImage]
        : [];

  const { data, error } = await supabase
    .from('social_posts')
    .insert({
      author_id: params.authorId,
      category: params.category,
      feed_scope: ['for-you', 'nigeria'],
      author_state: params.authorState || 'Nigeria',
      content: params.content.trim(),
      hashtags: params.hashtags.length > 0 ? params.hashtags : ['#Syntonia'],
      media_images: imageList,
      media_video_url: params.mediaVideoUrl || null,
      media_video_thumbnail: params.mediaVideoThumbnail || null,
      media_video_duration_sec:
        typeof params.mediaVideoDurationSec === 'number'
          ? Math.max(0, Math.round(params.mediaVideoDurationSec))
          : null,
      is_published: true,
    })
    .select('id')
    .single();

  if (error || !data?.id) {
    console.error('[Syntonía Feed] Failed to create Supabase post:', {
      code: error?.code ?? null,
      message: error?.message ?? 'Insert failed',
    });
    return { error: error?.message || 'Unable to publish post right now.' };
  }

  const hydrated = await fetchSupabasePostById(data.id, params.authorId);
  return hydrated ? { post: hydrated } : { error: 'Post published, refresh to view.' };
}

export async function toggleSupabasePostLike(
  userId: string,
  postId: string,
  currentlyLiked: boolean
): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured() || !supabase || !isValidUuid(userId) || !isValidUuid(postId)) {
    return { ok: false, error: 'Sign in with a verified account to like posts.' };
  }
  if (currentlyLiked) {
    const { error } = await supabase
      .from('post_likes')
      .delete()
      .eq('user_id', userId)
      .eq('post_id', postId);
    return error ? { ok: false, error: error.message } : { ok: true };
  }
  const { error } = await supabase.from('post_likes').insert({ user_id: userId, post_id: postId });
  if (error && error.code !== '23505') {
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

export async function toggleSupabasePostRepost(
  userId: string,
  postId: string,
  currentlyReposted: boolean
): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured() || !supabase || !isValidUuid(userId) || !isValidUuid(postId)) {
    return { ok: false, error: 'Sign in with a verified account to repost.' };
  }
  if (currentlyReposted) {
    const { error } = await supabase
      .from('post_reposts')
      .delete()
      .eq('user_id', userId)
      .eq('post_id', postId);
    return error ? { ok: false, error: error.message } : { ok: true };
  }
  const { error } = await supabase.from('post_reposts').insert({ user_id: userId, post_id: postId });
  if (error && error.code !== '23505') {
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

export async function toggleSupabasePostBookmark(
  userId: string,
  postId: string,
  currentlyBookmarked: boolean
): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured() || !supabase || !isValidUuid(userId) || !isValidUuid(postId)) {
    return { ok: false, error: 'Sign in to save bookmarks.' };
  }
  if (currentlyBookmarked) {
    const { error } = await supabase
      .from('post_bookmarks')
      .delete()
      .eq('user_id', userId)
      .eq('post_id', postId);
    return error ? { ok: false, error: error.message } : { ok: true };
  }
  const { error } = await supabase
    .from('post_bookmarks')
    .insert({ user_id: userId, post_id: postId });
  if (error && error.code !== '23505') {
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

export async function incrementSupabasePostShare(postId: string): Promise<void> {
  if (!isSupabaseConfigured() || !supabase || !isValidUuid(postId)) return;
  await supabase.rpc('increment_post_share', { p_post_id: postId });
}

export async function createSupabasePostComment(params: {
  postId: string;
  authorId: string;
  content: string;
  mediaImage?: string;
  parentCommentId?: string;
}): Promise<{ post?: SocialPost; error?: string }> {
  if (
    !isSupabaseConfigured() ||
    !supabase ||
    !isValidUuid(params.authorId) ||
    !isValidUuid(params.postId)
  ) {
    return { error: 'Authenticated Supabase session required to comment.' };
  }

  const { error } = await supabase.from('post_comments').insert({
    post_id: params.postId,
    parent_comment_id: params.parentCommentId || null,
    author_id: params.authorId,
    content: params.content.trim(),
    media_image: params.mediaImage || null,
  });

  if (error) {
    return { error: error.message || 'Unable to post comment right now.' };
  }

  const refreshed = await fetchSupabasePostById(params.postId, params.authorId);
  return refreshed ? { post: refreshed } : {};
}

export async function toggleSupabaseCommentLike(
  userId: string,
  commentId: string,
  currentlyLiked: boolean
): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured() || !supabase || !isValidUuid(userId) || !isValidUuid(commentId)) {
    return { ok: false, error: 'Sign in to like comments.' };
  }
  if (currentlyLiked) {
    const { error } = await supabase
      .from('comment_likes')
      .delete()
      .eq('user_id', userId)
      .eq('comment_id', commentId);
    return error ? { ok: false, error: error.message } : { ok: true };
  }
  const { error } = await supabase
    .from('comment_likes')
    .insert({ user_id: userId, comment_id: commentId });
  if (error && error.code !== '23505') {
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

export async function updateSupabaseProfile(
  userId: string,
  patch: {
    fullName?: string;
    bio?: string;
    state?: string;
    city?: string;
    phone?: string;
    avatarUrl?: string | null;
    roommateSearchActive?: boolean;
    showLikedPostsPublicly?: boolean;
  }
): Promise<{ error?: string }> {
  if (!isSupabaseConfigured() || !supabase || !isValidUuid(userId)) {
    return { error: 'Authenticated Supabase session required.' };
  }

  const profilePatch: Record<string, unknown> = {};
  if (typeof patch.fullName === 'string' && patch.fullName.trim()) {
    profilePatch.full_name = patch.fullName.trim();
    profilePatch.initials = computeInitials(patch.fullName);
  }
  if (typeof patch.bio === 'string') profilePatch.bio = patch.bio.trim();
  if (typeof patch.state === 'string' && patch.state.trim()) profilePatch.state = patch.state.trim();
  if (typeof patch.city === 'string') profilePatch.city = patch.city.trim();
  if (patch.avatarUrl === null) {
    profilePatch.avatar_url = null;
  } else if (typeof patch.avatarUrl === 'string') {
    profilePatch.avatar_url = patch.avatarUrl.trim() || null;
  }
  if (typeof patch.roommateSearchActive === 'boolean') {
    profilePatch.roommate_search_active = patch.roommateSearchActive;
  }
  if (typeof patch.showLikedPostsPublicly === 'boolean') {
    profilePatch.show_liked_posts_publicly = patch.showLikedPostsPublicly;
  }

  if (Object.keys(profilePatch).length > 0) {
    const { error } = await supabase.from('profiles').update(profilePatch).eq('id', userId);
    if (error) {
      return { error: error.message || 'Unable to update profile settings.' };
    }
  }

  if (typeof patch.phone === 'string') {
    const { error: phoneErr } = await supabase
      .from('user_private_details')
      .update({ phone: patch.phone.trim() })
      .eq('user_id', userId);
    if (phoneErr) {
      return { error: phoneErr.message || 'Unable to update private phone number.' };
    }
  }

  return {};
}

export async function fetchSupabasePublicProfileByUsername(
  username: string,
  currentUserId?: string
): Promise<{
  profile: import('../types/syntonia').PublicUserProfile | null;
  error?: string;
}> {
  if (!isSupabaseConfigured() || !supabase) {
    return { profile: null };
  }
  const clean = username.trim().replace(/^@+/, '').toLowerCase();
  if (!clean) return { profile: null };

  const { data: row, error } = await supabase
    .from('public_profiles')
    .select(
      'id, username, full_name, initials, avatar_url, bio, state, city, is_official, is_verified_partner, pulse_score, followers_count, following_count, roommate_search_active, show_liked_posts_publicly, joined_date'
    )
    .ilike('username', clean)
    .maybeSingle();

  if (error) {
    return { profile: null, error: error.message };
  }
  if (!row) {
    return { profile: null };
  }

  const targetId = row.id as string;
  const isSelf = Boolean(currentUserId && currentUserId === targetId);
  const canViewLikes = Boolean(row.show_liked_posts_publicly) || isSelf;

  const [followEdgeRes, authoredRes, commentsRes, likedIdsRes] = await Promise.all([
    currentUserId && !isSelf
      ? supabase
          .from('user_follows')
          .select('follower_id')
          .eq('follower_id', currentUserId)
          .eq('following_id', targetId)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    supabase
      .from('social_posts')
      .select(
        'id, author_id, category, feed_scope, author_state, content, hashtags, media_images, media_caption, media_video_url, media_video_thumbnail, media_video_duration_sec, media_video_mime_type, likes_count, reposts_count, shares_count, comments_count, created_at'
      )
      .eq('author_id', targetId)
      .eq('is_published', true)
      .eq('moderation_status', 'active')
      .order('created_at', { ascending: false })
      .limit(40),
    supabase
      .from('post_comments')
      .select('id, post_id, content, created_at')
      .eq('author_id', targetId)
      .eq('moderation_status', 'active')
      .order('created_at', { ascending: false })
      .limit(30),
    canViewLikes
      ? supabase
          .from('post_likes')
          .select('post_id')
          .eq('user_id', targetId)
          .order('created_at', { ascending: false })
          .limit(30)
      : Promise.resolve({ data: null, error: null }),
  ]);

  const authoredRows = (!authoredRes.error && Array.isArray(authoredRes.data)
    ? authoredRes.data
    : []) as SocialPostDbRow[];

  const likedPostIdList = Array.isArray(likedIdsRes.data)
    ? likedIdsRes.data.map((r: { post_id: string }) => r.post_id).filter(Boolean)
    : [];

  let likedRows: SocialPostDbRow[] = [];
  if (likedPostIdList.length > 0) {
    const { data: lpData } = await supabase
      .from('social_posts')
      .select(
        'id, author_id, category, feed_scope, author_state, content, hashtags, media_images, media_caption, media_video_url, media_video_thumbnail, media_video_duration_sec, media_video_mime_type, likes_count, reposts_count, shares_count, comments_count, created_at'
      )
      .in('id', likedPostIdList)
      .eq('is_published', true)
      .eq('moderation_status', 'active');
    likedRows = (lpData || []) as SocialPostDbRow[];
  }

  const allPostRows = [...authoredRows, ...likedRows];
  const allPostIds = Array.from(new Set(allPostRows.map((p) => p.id)));

  const [postCommentsRes, myLikesRes, myRepostsRes, myBookmarksRes] =
    allPostIds.length > 0
      ? await Promise.all([
          supabase
            .from('post_comments')
            .select(
              'id, post_id, parent_comment_id, author_id, content, media_image, likes_count, created_at'
            )
            .in('post_id', allPostIds)
            .eq('moderation_status', 'active')
            .order('created_at', { ascending: true }),
          currentUserId
            ? supabase
                .from('post_likes')
                .select('post_id')
                .eq('user_id', currentUserId)
                .in('post_id', allPostIds)
            : Promise.resolve({ data: null, error: null }),
          currentUserId
            ? supabase
                .from('post_reposts')
                .select('post_id')
                .eq('user_id', currentUserId)
                .in('post_id', allPostIds)
            : Promise.resolve({ data: null, error: null }),
          currentUserId
            ? supabase
                .from('post_bookmarks')
                .select('post_id')
                .eq('user_id', currentUserId)
                .in('post_id', allPostIds)
            : Promise.resolve({ data: null, error: null }),
        ])
      : [
          { data: null, error: null },
          { data: null, error: null },
          { data: null, error: null },
          { data: null, error: null },
        ];

  const commentRows = (!postCommentsRes.error && Array.isArray(postCommentsRes.data)
    ? postCommentsRes.data
    : []) as PostCommentDbRow[];

  const profileMap = await fetchPublicProfilesByIds([
    targetId,
    ...allPostRows.map((p) => p.author_id),
    ...commentRows.map((c) => c.author_id),
  ]);
  const likedCommentIds = await fetchLikedCommentIds(
    commentRows.map((c) => c.id),
    currentUserId
  );

  const likedPostSet = new Set(
    Array.isArray(myLikesRes.data) ? myLikesRes.data.map((r: { post_id: string }) => r.post_id) : []
  );
  const repostedPostSet = new Set(
    Array.isArray(myRepostsRes.data)
      ? myRepostsRes.data.map((r: { post_id: string }) => r.post_id)
      : []
  );
  const bookmarkedPostSet = new Set(
    Array.isArray(myBookmarksRes.data)
      ? myBookmarksRes.data.map((r: { post_id: string }) => r.post_id)
      : []
  );

  const authoredPosts = mapDbPostsToSocialPosts({
    postRows: authoredRows,
    commentRows,
    profileMap,
    likedPostIds: likedPostSet,
    repostedPostIds: repostedPostSet,
    bookmarkedPostIds: bookmarkedPostSet,
    likedCommentIds,
    currentUserId,
  });

  const likedPosts = mapDbPostsToSocialPosts({
    postRows: likedRows,
    commentRows,
    profileMap,
    likedPostIds: likedPostSet,
    repostedPostIds: repostedPostSet,
    bookmarkedPostIds: bookmarkedPostSet,
    likedCommentIds,
    currentUserId,
  });

  const userCommentRows = (!commentsRes.error && Array.isArray(commentsRes.data)
    ? commentsRes.data
    : []) as Array<{ id: string; post_id: string; content: string; created_at: string }>;

  const replyPostMap = new Map<string, { authorName: string; authorHandle: string; content: string }>();
  if (userCommentRows.length > 0) {
    const replyPostIds = Array.from(new Set(userCommentRows.map((c) => c.post_id)));
    const { data: rpData } = await supabase
      .from('social_posts')
      .select('id, author_id, content')
      .in('id', replyPostIds)
      .eq('is_published', true)
      .eq('moderation_status', 'active');
    const rpRows = (rpData || []) as Array<{ id: string; author_id: string; content: string }>;
    const rpAuthorProfiles = await fetchPublicProfilesByIds(rpRows.map((r) => r.author_id));
    for (const rp of rpRows) {
      const aProf = rpAuthorProfiles.get(rp.author_id);
      const handle = aProf?.username ? `@${aProf.username}` : '@member';
      replyPostMap.set(rp.id, {
        authorName: aProf?.full_name || handle,
        authorHandle: handle,
        content: rp.content,
      });
    }
  }

  const replies = userCommentRows.map((c) => {
    const postInfo = replyPostMap.get(c.post_id);
    return {
      id: c.id,
      postId: c.post_id,
      postAuthorName: postInfo?.authorName || 'Syntonía Member',
      postAuthorHandle: postInfo?.authorHandle || '@member',
      postExcerpt: (postInfo?.content || '').slice(0, 120),
      content: c.content,
      createdAt: formatRelativeTime(c.created_at),
    };
  });

  const cleanUsername = (row.username || clean).trim().replace(/^@+/, '');

  return {
    profile: {
      id: targetId,
      fullName: (row.full_name || '').trim() || `@${cleanUsername}`,
      username: cleanUsername,
      initials: (row.initials || '').trim() || computeInitials(row.full_name, cleanUsername),
      avatarUrl: normalizeAvatarUrl(row.avatar_url),
      bio: row.bio || '',
      state: row.state || 'Nigeria',
      city: row.city || '',
      pulseScore: Math.round(Number(row.pulse_score ?? 100)),
      isOfficial: Boolean(row.is_official),
      followersCount: Number(row.followers_count ?? 0),
      followingCount: Number(row.following_count ?? 0),
      isFollowing: Boolean(followEdgeRes.data),
      isSelf,
      joinedDate: row.joined_date || 'Member',
      roommateSearchActive: Boolean(row.roommate_search_active),
      showLikedPostsPublicly: Boolean(row.show_liked_posts_publicly),
      postsCount: authoredPosts.length,
      posts: authoredPosts,
      replies,
      mediaPosts: authoredPosts.filter(
        (p) =>
          Boolean(p.mediaImage) ||
          Boolean(p.mediaImages && p.mediaImages.length > 0) ||
          Boolean(p.mediaVideoUrl)
      ),
      likedPosts,
    },
  };
}

export async function fetchSupabaseFollowList(
  profileId: string,
  kind: 'followers' | 'following',
  currentUserId?: string
): Promise<{
  accounts: import('../types/syntonia').PublicUserSummary[];
  error?: string;
}> {
  if (!isSupabaseConfigured() || !supabase || !isValidUuid(profileId)) {
    return { accounts: [] };
  }

  const filterCol = kind === 'followers' ? 'following_id' : 'follower_id';
  const selectCol = kind === 'followers' ? 'follower_id' : 'following_id';

  const { data: edges, error } = await supabase
    .from('user_follows')
    .select(selectCol)
    .eq(filterCol, profileId)
    .order('created_at', { ascending: false })
    .limit(100);

  if (error) {
    return { accounts: [], error: error.message };
  }

  const targetIds = Array.from(
    new Set(
      (edges || [])
        .map((e: Record<string, string>) => e[selectCol])
        .filter((id): id is string => isValidUuid(id))
    )
  );
  if (targetIds.length === 0) return { accounts: [] };

  const [{ data: profilesData, error: profErr }, myFollowsRes] = await Promise.all([
    supabase
      .from('public_profiles')
      .select(
        'id, username, full_name, initials, bio, state, city, is_official, pulse_score, followers_count, following_count'
      )
      .in('id', targetIds),
    currentUserId
      ? supabase
          .from('user_follows')
          .select('following_id')
          .eq('follower_id', currentUserId)
          .in('following_id', targetIds)
      : Promise.resolve({ data: null, error: null }),
  ]);

  if (profErr) {
    return { accounts: [], error: profErr.message };
  }

  const myFollowedSet = new Set(
    Array.isArray(myFollowsRes.data)
      ? myFollowsRes.data.map((r: { following_id: string }) => r.following_id)
      : []
  );

  const accounts = (profilesData || []).map((row) => {
    const clean = (row.username || '').trim().replace(/^@+/, '');
    return {
      id: row.id as string,
      fullName: (row.full_name || '').trim() || `@${clean}`,
      username: clean,
      initials: (row.initials || '').trim() || computeInitials(row.full_name, clean),
      bio: (row.bio || '') as string,
      state: (row.state || 'Nigeria') as string,
      city: (row.city || '') as string,
      pulseScore: Math.round(Number(row.pulse_score ?? 100)),
      isOfficial: Boolean(row.is_official),
      followersCount: Number(row.followers_count ?? 0),
      followingCount: Number(row.following_count ?? 0),
      isFollowing: myFollowedSet.has(row.id as string),
      isSelf: Boolean(currentUserId && currentUserId === row.id),
    };
  });

  return { accounts };
}

