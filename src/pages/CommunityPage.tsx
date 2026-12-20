import React, { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  Flame,
  Hash,
  Send,
  UserCheck,
  UserPlus,
  Video,
} from 'lucide-react';
import { useSyntonia } from '../context/SyntoniaContext';
import {
  normalizeProfilePictureUrl,
  useProfilePictureViewer,
} from '../context/ProfilePictureViewerContext';
import { DEMO_TRENDING_TOPICS } from '../data/communityData';
import { CommunityCategory, CommunityFeedTab } from '../types/syntonia';
import { SocialPostCard } from '../components/community/SocialPostCard';
import { EASE_SMOOTH, FormFeedbackBanner, SPRING_TACTILE } from '../components/common/MotionPrimitives';
import { SocialPostSkeleton } from '../components/common/Skeletons';
import { validateTextRule } from '../utils/validation';

const FEED_TABS: { id: CommunityFeedTab; label: string }[] = [
  { id: 'for-you', label: 'For You' },
  { id: 'trending', label: 'Trending' },
  { id: 'nigeria', label: 'Nigeria' },
  { id: 'campus', label: 'Campus' },
];

const TOPIC_FILTERS: CommunityCategory[] = [
  'All',
  'Education',
  'Opportunities',
  'Entertainment',
  'Technology',
  'Business',
  'News & Gists',
  'Housing',
];

export const CommunityPage: React.FC = () => {
  const {
    user,
    posts,
    suggestedAccounts,
    isInitialFeedLoading,
    createPost,
    toggleFollowAccount,
  } = useSyntonia();
  const { openProfilePictureViewer } = useProfilePictureViewer();
  const [avatarFailedUrl, setAvatarFailedUrl] = useState<string | null>(null);

  const [searchParams, setSearchParams] = useSearchParams();
  const paramTab = searchParams.get('tab') as CommunityFeedTab | null;
  const feedTab: CommunityFeedTab =
    paramTab && FEED_TABS.some((t) => t.id === paramTab) ? paramTab : 'for-you';
  const paramTopic = searchParams.get('topic') as CommunityCategory | null;
  const topicFilter: CommunityCategory =
    paramTopic && TOPIC_FILTERS.includes(paramTopic) ? paramTopic : 'All';
  const activeHashtag = searchParams.get('tag') || '';

  const updateFilterParam = (key: string, value: string, defaultValue = '') => {
    const next = new URLSearchParams(searchParams);
    if (!value || value === defaultValue) {
      next.delete(key);
    } else {
      next.set(key, value);
    }
    setSearchParams(next, { replace: true });
  };

  // Quick composer state
  const [draftText, setDraftText] = useState('');
  const [draftCategory, setDraftCategory] = useState<Exclude<CommunityCategory, 'All'>>('Education');
  const [draftHashtags, setDraftHashtags] = useState('#Syntonia');
  const [attachVideoPlaceholder, setAttachVideoPlaceholder] = useState(false);
  const [posting, setPosting] = useState(false);
  const [postError, setPostError] = useState<string | null>(null);
  const [followError, setFollowError] = useState<string | null>(null);

  const visiblePosts = useMemo(() => {
    return posts.filter((post) => {
      if (feedTab === 'trending') {
        if (!post.feedScope.includes('trending') && post.likes < 150) return false;
      } else if (!post.feedScope.includes(feedTab)) {
        return false;
      }
      if (topicFilter !== 'All' && post.category !== topicFilter) return false;
      if (activeHashtag) {
        const matchesTag = post.hashtags.some(
          (t) => t.toLowerCase() === activeHashtag.toLowerCase()
        );
        if (!matchesTag) return false;
      }
      return true;
    });
  }, [activeHashtag, feedTab, posts, topicFilter]);

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (posting) return;
    setPostError(null);

    const check = validateTextRule('socialPost', draftText);
    if (!check.valid) {
      setPostError(check.error || 'Post must contain at least 3 words.');
      return;
    }

    const parsedTags = draftHashtags
      .split(/\s+/)
      .map((t) => (t ? (t.startsWith('#') ? t : `#${t}`) : ''))
      .filter(Boolean);

    setPosting(true);
    const result = await createPost({
      content: check.cleanedText || draftText.trim(),
      category: draftCategory,
      hashtags: parsedTags,
      hasVideoPlaceholder: attachVideoPlaceholder,
    });
    setPosting(false);

    if (!result.ok) {
      setPostError(result.error || 'Unable to publish post right now. Please try again.');
      return;
    }

    setDraftText('');
    setAttachVideoPlaceholder(false);
    setSearchParams({}, { replace: true });
  };

  const userInitials = (() => {
    const parts = user.fullName.trim().split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
    }
    return (parts[0] || 'SY').slice(0, 2).toUpperCase();
  })();

  const ownAvatarUrl = normalizeProfilePictureUrl(user.avatarUrl);
  const showOwnAvatarImage = Boolean(ownAvatarUrl && avatarFailedUrl !== ownAvatarUrl);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Main Feed Column */}
      <div className="lg:col-span-8 space-y-5">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <div>
              <h1 className="font-display font-bold text-2xl text-[#0B1238]">
                Syntonía Community
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Discussions, opportunities, campus conversations, tech, and housing insights.
              </p>
            </div>

            <div className="flex items-center gap-1.5 self-start flex-wrap">
              {FEED_TABS.map((tab) => {
                const isActive = feedTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => updateFilterParam('tab', tab.id, 'for-you')}
                    className={`relative px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap active:scale-95 ${
                      isActive
                        ? 'text-white'
                        : 'bg-[#F2F4F8] text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="community-feed-tab"
                        transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                        className="absolute inset-0 rounded-full bg-[#0509F9]"
                      />
                    )}
                    <span className="relative z-10">{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Inline Social Composer */}
          <form onSubmit={handlePublish} className="pt-4 space-y-3">
            <div className="flex items-start gap-3">
              <button
                type="button"
                onClick={() =>
                  openProfilePictureViewer({
                    imageUrl: showOwnAvatarImage ? ownAvatarUrl : undefined,
                    alt: user.fullName,
                    ownerUserId: user.id,
                    ownerUsername: user.username,
                    isOwn: true,
                    onAvatarUpdated: () => setAvatarFailedUrl(null),
                    onAvatarRemoved: () => setAvatarFailedUrl(null),
                  })
                }
                aria-label={showOwnAvatarImage ? 'View profile picture' : 'Add profile picture'}
                className="w-10 h-10 rounded-full overflow-hidden bg-[#0B1238] text-white flex items-center justify-center text-xs font-bold shrink-0 cursor-pointer hover:opacity-90 transition-opacity"
              >
                {showOwnAvatarImage && ownAvatarUrl ? (
                  <img
                    src={ownAvatarUrl}
                    alt={user.fullName}
                    onError={() => setAvatarFailedUrl(ownAvatarUrl)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  userInitials
                )}
              </button>
              <textarea
                rows={3}
                value={draftText}
                onChange={(e) => {
                  setDraftText(e.target.value);
                  if (postError) setPostError(null);
                }}
                placeholder="Share an opportunity, campus update, opinion, or housing tip..."
                className="w-full p-3 rounded-xl bg-[#F6F7FB] border border-slate-200 focus:bg-white focus:border-[#0509F9] focus:outline-none text-sm resize-none"
              />
            </div>

            <FormFeedbackBanner type="error" message={postError} />

            <div className="flex flex-wrap items-center justify-between gap-3 pl-0 sm:pl-13">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={draftCategory}
                  onChange={(e) =>
                    setDraftCategory(e.target.value as Exclude<CommunityCategory, 'All'>)
                  }
                  className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-medium focus:outline-none focus:border-[#0509F9]"
                >
                  {TOPIC_FILTERS.filter((t) => t !== 'All').map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>

                <input
                  type="text"
                  value={draftHashtags}
                  onChange={(e) => setDraftHashtags(e.target.value)}
                  placeholder="#Hashtags"
                  aria-label="Hashtags"
                  className="h-8 w-36 px-2.5 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-[#0509F9]"
                />

                <button
                  type="button"
                  onClick={() => setAttachVideoPlaceholder((v) => !v)}
                  className={`inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                    attachVideoPlaceholder
                      ? 'bg-[#0509F9]/10 border-[#0509F9] text-[#0509F9]'
                      : 'border-slate-200 text-slate-600 hover:border-slate-300'
                  }`}
                >
                  <Video className="w-3.5 h-3.5" />
                  <span>Video Placeholder</span>
                </button>
              </div>

              <motion.button
                type="submit"
                whileTap={{ scale: 0.96 }}
                transition={SPRING_TACTILE}
                disabled={!draftText.trim() || posting}
                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-[#0509F9] text-white text-xs font-semibold hover:bg-[#0407d4] disabled:opacity-50 transition-colors cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{posting ? 'Posting...' : 'Post'}</span>
              </motion.button>
            </div>
          </form>
        </div>

        {/* Topic Category Strip */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {TOPIC_FILTERS.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => updateFilterParam('topic', cat, 'All')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 active:scale-95 transition-all cursor-pointer ${
                topicFilter === cat
                  ? 'bg-[#0B1238] text-white'
                  : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <AnimatePresence>
          {activeHashtag && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16, ease: EASE_SMOOTH }}
              className="flex items-center justify-between px-4 py-2.5 rounded-xl bg-[#0509F9]/8 border border-[#0509F9]/25 text-xs"
            >
              <span className="font-medium text-slate-800">
                Filtering feed by hashtag <strong className="text-[#0509F9]">{activeHashtag}</strong>
              </span>
              <button
                type="button"
                onClick={() => updateFilterParam('tag', '')}
                className="font-semibold text-[#0509F9] hover:underline cursor-pointer"
              >
                Clear filter
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Feed Stream */}
        <div className="space-y-4">
          {isInitialFeedLoading && posts.length === 0 ? (
            <>
              <SocialPostSkeleton />
              <SocialPostSkeleton />
            </>
          ) : visiblePosts.length > 0 ? (
            visiblePosts.map((post, idx) => (
              <motion.div
                key={post.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.22,
                  delay: Math.min(idx * 0.03, 0.15),
                  ease: EASE_SMOOTH,
                }}
              >
                <SocialPostCard
                  post={post}
                  onSelectHashtag={(tag) => updateFilterParam('tag', tag)}
                />
              </motion.div>
            ))
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
              <p className="text-sm font-semibold text-slate-900">
                No posts match this feed & topic filter yet
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Try switching back to For You or clearing the topic filter.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Right Discovery Sidebar */}
      <aside className="lg:col-span-4 space-y-5 lg:sticky lg:top-24">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-base text-slate-900 flex items-center gap-2">
              <Flame className="w-4 h-4 text-[#0509F9]" />
              <span>Trending Topics</span>
            </h2>
            <Link to="/discover" className="text-xs font-semibold text-[#0509F9] hover:underline">
              Explore all
            </Link>
          </div>

          <div className="space-y-3">
            {DEMO_TRENDING_TOPICS.map((topic) => (
              <button
                key={topic.id}
                type="button"
                onClick={() =>
                  updateFilterParam('tag', activeHashtag === topic.tag ? '' : topic.tag)
                }
                className="w-full text-left p-2.5 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span>{topic.category}</span>
                  <span className="font-mono tabular-nums">
                    {topic.uniqueParticipants.toLocaleString()} participants
                  </span>
                </div>
                <p className="font-semibold text-sm text-[#0509F9] mt-0.5 flex items-center gap-1">
                  <Hash className="w-3.5 h-3.5" />
                  <span>{topic.tag.replace(/^#/, '')}</span>
                </p>
              </button>
            ))}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3.5">
          <h2 className="font-display font-bold text-base text-slate-900">
            Suggested Accounts
          </h2>
          <FormFeedbackBanner type="error" message={followError} />
          <div className="space-y-3">
            {suggestedAccounts.map((acc) => (
              <div
                key={acc.id}
                className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100 last:border-b-0 last:pb-0"
              >
                <Link
                  to={`/u/${encodeURIComponent(acc.handle.replace(/^@+/, ''))}`}
                  className="flex items-center gap-2.5 min-w-0 group"
                >
                  <div
                    className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                      acc.isOfficial ? 'bg-[#0509F9] text-white' : 'bg-[#0B1238] text-white'
                    }`}
                  >
                    {acc.initials}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 group-hover:text-[#0509F9] truncate">{acc.name}</p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {acc.handle} · {acc.state}
                    </p>
                  </div>
                </Link>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.94 }}
                  transition={SPRING_TACTILE}
                  onClick={() => {
                    setFollowError(null);
                    void toggleFollowAccount(acc.id, (msg) => setFollowError(msg));
                  }}
                  className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    acc.isFollowing
                      ? 'bg-slate-100 text-slate-800 hover:bg-slate-200'
                      : 'bg-[#0509F9] text-white hover:bg-[#0407d4]'
                  }`}
                >
                  {acc.isFollowing ? (
                    <>
                      <UserCheck className="w-3.5 h-3.5" />
                      <span>Following</span>
                    </>
                  ) : (
                    <>
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>Follow</span>
                    </>
                  )}
                </motion.button>
              </div>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
};
