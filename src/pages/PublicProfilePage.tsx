import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  BadgeCheck,
  Calendar,
  Heart,
  Image as ImageIcon,
  MapPin,
  MessageCircle,
  UserCheck,
  UserPlus,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { useSyntonia } from '../context/SyntoniaContext';
import { useRestoreScrollOnReady } from '../context/NavigationHistoryContext';
import { PublicUserProfile, PublicUserSummary } from '../types/syntonia';
import { SocialPostCard } from '../components/community/SocialPostCard';
import {
  AnimatedModal,
  EASE_SMOOTH,
  FormFeedbackBanner,
  SPRING_TACTILE,
} from '../components/common/MotionPrimitives';
import { ProfileHeaderSkeleton } from '../components/common/Skeletons';
import { isSupabaseAuthConfigured } from '../services/authService';
import {
  fetchSupabaseFollowList,
  fetchSupabasePublicProfileByUsername,
} from '../services/communityService';
import { isValidUuid } from '../services/onboardingService';

type PublicTab = 'posts' | 'replies' | 'media' | 'liked';

export const PublicProfilePage: React.FC = () => {
  const { username = '' } = useParams<{ username: string }>();
  const navigate = useNavigate();
  const { user, toggleFollowByUsername, isFollowingHandle } = useSyntonia();

  const [profile, setProfile] = useState<PublicUserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [followError, setFollowError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<PublicTab>('posts');

  const [listModal, setListModal] = useState<'followers' | 'following' | null>(null);
  const [listUsers, setListUsers] = useState<PublicUserSummary[]>([]);
  const [listLoading, setListLoading] = useState(false);

  const cleanUsername = username.replace(/^@+/, '');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setFollowError(null);
    setActiveTab('posts');
    setListModal(null);

    if (isSupabaseAuthConfigured()) {
      fetchSupabasePublicProfileByUsername(
        cleanUsername,
        user.id && isValidUuid(user.id) ? user.id : undefined
      )
        .then((res) => {
          if (!active) return;
          if (res.error) {
            setError(res.error);
            setProfile(null);
          } else {
            setProfile(res.profile);
          }
        })
        .catch((err) => {
          if (!active) return;
          setError(err instanceof Error ? err.message : 'Unable to load profile.');
        })
        .finally(() => {
          if (active) setLoading(false);
        });
      return () => {
        active = false;
      };
    }

    fetch(`/api/users/${encodeURIComponent(cleanUsername)}`, { credentials: 'include' })
      .then(async (res) => {
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.error || 'User profile could not be found.');
        }
        return res.json();
      })
      .then((data) => {
        if (!active) return;
        setProfile(data.profile || null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load profile.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [cleanUsername, user.id]);

  useRestoreScrollOnReady(!loading && Boolean(profile));

  const handleToggleProfileFollow = async () => {
    if (!profile || profile.isSelf) return;
    setFollowError(null);
    const result = await toggleFollowByUsername(profile.username, {
      targetUserId: isValidUuid(profile.id) ? profile.id : undefined,
      onError: (msg) => setFollowError(msg),
    });
    if (result) {
      setProfile((prev) =>
        prev
          ? {
              ...prev,
              isFollowing: result.isFollowing,
              followersCount:
                typeof result.targetFollowersCount === 'number'
                  ? result.targetFollowersCount
                  : result.isFollowing
                    ? prev.followersCount + 1
                    : Math.max(0, prev.followersCount - 1),
            }
          : prev
      );
    }
  };

  const openFollowList = async (kind: 'followers' | 'following') => {
    if (!profile) return;
    setFollowError(null);
    setListModal(kind);
    setListLoading(true);
    try {
      if (isSupabaseAuthConfigured()) {
        const res = await fetchSupabaseFollowList(
          profile.id,
          kind,
          user.id && isValidUuid(user.id) ? user.id : undefined
        );
        setListUsers(res.accounts);
        if (res.error) setFollowError(res.error);
        return;
      }

      const res = await fetch(
        `/api/users/${encodeURIComponent(profile.username)}/${kind}`,
        { credentials: 'include' }
      );
      if (res.ok) {
        const data = await res.json();
        setListUsers(Array.isArray(data.users) ? data.users : []);
      } else {
        setListUsers([]);
      }
    } catch {
      setListUsers([]);
    } finally {
      setListLoading(false);
    }
  };

  const handleToggleListFollow = async (target: PublicUserSummary) => {
    setFollowError(null);
    const res = await toggleFollowByUsername(target.username, {
      targetUserId: isValidUuid(target.id) ? target.id : undefined,
      onError: (msg) => setFollowError(msg),
    });
    if (!res) return;
    setListUsers((prev) =>
      prev.map((u) =>
        u.username === target.username ? { ...u, isFollowing: res.isFollowing } : u
      )
    );
  };

  if (loading) {
    return <ProfileHeaderSkeleton />;
  }

  if (error || !profile) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-8 max-w-lg mx-auto text-center space-y-4">
        <h1 className="font-display font-bold text-xl text-[#0B1238]">
          Profile Not Found
        </h1>
        <p className="text-sm text-slate-600">
          {error || `We couldn't find @${cleanUsername} on Syntonía.`}
        </p>
        <Link
          to="/community"
          className="inline-flex items-center px-5 py-2.5 rounded-full bg-[#0509F9] text-white text-xs font-semibold"
        >
          Explore Community
        </Link>
      </div>
    );
  }

  const isOwn =
    profile.isSelf || profile.username.toLowerCase() === user.username.toLowerCase();
  const isFollowing = isFollowingHandle(profile.username) || profile.isFollowing;
  const canShowLiked = isOwn || profile.showLikedPostsPublicly;

  const tabs: { id: PublicTab; label: string; count: number }[] = [
    { id: 'posts', label: 'Posts', count: profile.posts.length },
    { id: 'replies', label: 'Replies', count: profile.replies.length },
    { id: 'media', label: 'Media', count: profile.mediaPosts.length },
    ...(canShowLiked ? [{ id: 'liked' as const, label: 'Liked', count: profile.likedPosts.length }] : []),
  ];

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Public Profile Banner & Header */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="bg-gradient-to-b from-[#081066] via-[#0718A8] to-[#0509F9] text-white px-5 pt-6 pb-8 text-center relative">
          <div className="w-20 h-20 rounded-full bg-white text-[#0B1238] border-4 border-white/80 mx-auto flex items-center justify-center font-display font-bold text-2xl shadow-md">
            {profile.initials}
          </div>

          <div className="mt-3 flex items-center justify-center gap-1.5">
            <h1 className="font-display font-bold text-xl sm:text-2xl">{profile.fullName}</h1>
            {profile.isOfficial && (
              <BadgeCheck className="w-5 h-5 text-blue-200 shrink-0" aria-label="Verified Account" />
            )}
          </div>
          <p className="text-xs text-blue-100">@{profile.username}</p>

          <div className="mt-3.5 inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#0B1238]/75 border border-amber-300/60 shadow-sm">
            <Zap className="w-4 h-4 text-amber-300 fill-amber-300" />
            <span className="font-display font-extrabold text-base tabular-nums text-white">
              {profile.pulseScore.toLocaleString()}
            </span>
            <span className="text-[10px] font-semibold uppercase tracking-wider text-blue-200">
              Pulse
            </span>
          </div>
        </div>

        {/* Metrics + Bio + Follow Action */}
        <div className="px-5 sm:px-8 py-5 space-y-5">
          <div className="grid grid-cols-3 text-center max-w-md mx-auto">
            <button
              type="button"
              onClick={() => setActiveTab('posts')}
              className="py-1 rounded-xl hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <p className="font-display font-bold text-lg text-slate-900 tabular-nums">
                {profile.postsCount}
              </p>
              <p className="text-xs text-slate-500">Posts</p>
            </button>
            <button
              type="button"
              onClick={() => void openFollowList('followers')}
              className="py-1 rounded-xl hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <p className="font-display font-bold text-lg text-slate-900 tabular-nums">
                {profile.followersCount.toLocaleString()}
              </p>
              <p className="text-xs text-[#0509F9] font-medium">Followers</p>
            </button>
            <button
              type="button"
              onClick={() => void openFollowList('following')}
              className="py-1 rounded-xl hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <p className="font-display font-bold text-lg text-slate-900 tabular-nums">
                {profile.followingCount.toLocaleString()}
              </p>
              <p className="text-xs text-[#0509F9] font-medium">Following</p>
            </button>
          </div>

          <div className="max-w-xl mx-auto text-center space-y-2">
            {profile.bio && (
              <p className="text-sm text-slate-700 leading-relaxed">{profile.bio}</p>
            )}
            <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-[#0509F9]" />
                {profile.city}, {profile.state}
              </span>
              <span className="inline-flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-[#0509F9]" />
                Joined {profile.joinedDate}
              </span>
              {profile.roommateSearchActive && (
                <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                  <Users className="w-3.5 h-3.5" />
                  Roommate Search Active
                </span>
              )}
            </div>
          </div>

          <div className="max-w-xs mx-auto space-y-2.5">
            {isOwn ? (
              <Link
                to="/profile"
                className="flex items-center justify-center w-full h-10 rounded-full border border-[#0509F9]/40 text-[#0509F9] text-sm font-semibold hover:bg-[#EEF1FF] transition-colors"
              >
                Manage My Profile
              </Link>
            ) : (
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                transition={SPRING_TACTILE}
                onClick={() => void handleToggleProfileFollow()}
                className={`w-full h-10 rounded-full text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  isFollowing
                    ? 'bg-slate-100 border border-slate-200 text-slate-800 hover:bg-slate-200'
                    : 'bg-[#0509F9] text-white hover:bg-[#0407d4]'
                }`}
              >
                <AnimatePresence mode="wait" initial={false}>
                  {isFollowing ? (
                    <motion.span
                      key="following"
                      initial={{ opacity: 0, scale: 0.92 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.92 }}
                      transition={{ duration: 0.14 }}
                      className="inline-flex items-center gap-1.5"
                    >
                      <UserCheck className="w-4 h-4" />
                      <span>Following</span>
                    </motion.span>
                  ) : (
                    <motion.span
                      key="follow"
                      initial={{ opacity: 0, scale: 0.92 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.92 }}
                      transition={{ duration: 0.14 }}
                      className="inline-flex items-center gap-1.5"
                    >
                      <UserPlus className="w-4 h-4" />
                      <span>Follow</span>
                    </motion.span>
                  )}
                </AnimatePresence>
              </motion.button>
            )}
            <FormFeedbackBanner type="error" message={followError} />
          </div>
        </div>

        {/* Profile Tabs */}
        <div className="border-t border-slate-100 px-4 flex items-center justify-around sm:justify-start sm:gap-8 overflow-x-auto">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative py-3 px-2 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'text-[#0509F9]'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                {tab.label} ({tab.count})
                {isActive && (
                  <motion.span
                    layoutId="public-profile-tab"
                    transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                    className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#0509F9] rounded-full"
                  />
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* Tab Content */}
      {activeTab === 'posts' && (
        <div className="space-y-3.5">
          {profile.posts.length > 0 ? (
            profile.posts.map((post) => (
              <SocialPostCard key={post.id} post={post} hideFollowButton />
            ))
          ) : (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
              No public posts published yet.
            </div>
          )}
        </div>
      )}

      {activeTab === 'replies' && (
        <div className="space-y-3">
          {profile.replies.length > 0 ? (
            profile.replies.map((reply) => (
              <div
                key={reply.id}
                role="button"
                tabIndex={0}
                onClick={() => navigate(`/post/${encodeURIComponent(reply.postId)}`)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    navigate(`/post/${encodeURIComponent(reply.postId)}`);
                  }
                }}
                className="bg-white border border-slate-200 hover:border-[#0509F9]/40 rounded-xl p-4 space-y-2 transition-colors cursor-pointer"
              >
                <div className="text-xs text-slate-500 flex items-center gap-1.5">
                  <MessageCircle className="w-3.5 h-3.5 text-[#0509F9]" />
                  <span>
                    Replied to{' '}
                    <Link
                      to={`/u/${encodeURIComponent(reply.postAuthorHandle.replace(/^@+/, ''))}`}
                      onClick={(e) => e.stopPropagation()}
                      className="font-semibold text-slate-700 hover:text-[#0509F9]"
                    >
                      {reply.postAuthorName}
                    </Link>
                  </span>
                  <span>· {reply.createdAt}</span>
                </div>
                <p className="text-xs text-slate-500 bg-slate-50 rounded-lg px-3 py-2 line-clamp-2">
                  "{reply.postExcerpt}"
                </p>
                <p className="text-sm text-slate-800">{reply.content}</p>
              </div>
            ))
          ) : (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
              No public replies yet.
            </div>
          )}
        </div>
      )}

      {activeTab === 'media' && (
        <div className="space-y-3.5">
          {profile.mediaPosts.length > 0 ? (
            profile.mediaPosts.map((post) => (
              <SocialPostCard key={post.id} post={post} hideFollowButton />
            ))
          ) : (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-2">
              <ImageIcon className="w-7 h-7 text-slate-300 mx-auto" />
              <p className="text-sm text-slate-500">No media posts shared yet.</p>
            </div>
          )}
        </div>
      )}

      {activeTab === 'liked' && canShowLiked && (
        <div className="space-y-3.5">
          {profile.likedPosts.length > 0 ? (
            profile.likedPosts.map((post) => <SocialPostCard key={post.id} post={post} />)
          ) : (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-2">
              <Heart className="w-7 h-7 text-slate-300 mx-auto" />
              <p className="text-sm text-slate-500">No liked posts to show yet.</p>
            </div>
          )}
        </div>
      )}

      {/* Followers / Following Modal */}
      <AnimatedModal
        isOpen={Boolean(listModal)}
        onClose={() => setListModal(null)}
        ariaLabelledBy="follow-list-modal-title"
        maxWidthClass="max-w-md"
        panelClassName="max-h-[80vh] flex flex-col overflow-hidden"
      >
        {listModal && (
          <>
            <div className="p-4 border-b border-slate-100 flex items-center justify-between">
              <h2 id="follow-list-modal-title" className="font-display font-bold text-base text-[#0B1238] capitalize">
                {profile.fullName}'s {listModal}
              </h2>
              <button
                type="button"
                onClick={() => setListModal(null)}
                aria-label="Close list"
                className="w-8 h-8 rounded-full bg-slate-100 text-slate-700 flex items-center justify-center hover:bg-slate-200 active:scale-95 transition-all cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-3">
              <FormFeedbackBanner type="error" message={followError} />
              {listLoading ? (
                <p className="text-xs text-slate-500 text-center py-6">Loading accounts...</p>
              ) : listUsers.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-6">
                  No public {listModal} connections recorded yet.
                </p>
              ) : (
                listUsers.map((item, idx) => {
                  const itemIsFollowing = isFollowingHandle(item.username) || item.isFollowing;
                  return (
                    <motion.div
                      key={item.id}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.16, delay: Math.min(idx * 0.02, 0.1), ease: EASE_SMOOTH }}
                      className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100 last:border-b-0 last:pb-0"
                    >
                      <Link
                        to={`/u/${encodeURIComponent(item.username)}`}
                        onClick={() => setListModal(null)}
                        className="flex items-center gap-2.5 min-w-0 group"
                      >
                        <div
                          className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                            item.isOfficial ? 'bg-[#0509F9] text-white' : 'bg-[#0B1238] text-white'
                          }`}
                        >
                          {item.initials}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 group-hover:text-[#0509F9] truncate">
                            {item.fullName}
                          </p>
                          <p className="text-xs text-slate-500 truncate">@{item.username}</p>
                        </div>
                      </Link>
                      {!item.isSelf && (
                        <button
                          type="button"
                          onClick={() => void handleToggleListFollow(item)}
                          className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold active:scale-95 transition-all cursor-pointer ${
                            itemIsFollowing
                              ? 'bg-slate-100 text-slate-800 hover:bg-slate-200'
                              : 'bg-[#0509F9] text-white hover:bg-[#0407d4]'
                          }`}
                        >
                          {itemIsFollowing ? 'Following' : 'Follow'}
                        </button>
                      )}
                    </motion.div>
                  );
                })
              )}
            </div>
          </>
        )}
      </AnimatedModal>
    </div>
  );
};
