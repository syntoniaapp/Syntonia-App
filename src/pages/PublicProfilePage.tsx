import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  BadgeCheck,
  Ban,
  Calendar,
  Flag,
  Heart,
  Image as ImageIcon,
  Loader2,
  MapPin,
  MessageCircle,
  ShieldAlert,
  UserCheck,
  UserPlus,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { useSyntonia } from '../context/SyntoniaContext';
import { useProfilePictureViewer } from '../context/ProfilePictureViewerContext';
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
import {
  type BlockRelationshipStatus,
  type SafetyReportReason,
} from '../services/memberOperationsService';
import { isValidUuid } from '../services/onboardingService';

type PublicTab = 'posts' | 'replies' | 'media' | 'liked';

const SAFETY_REPORT_REASONS: SafetyReportReason[] = [
  'Spam or Scam',
  'Misleading Listing / Fake Property',
  'Intermediary Agent Violation',
  'Harassment or Abuse',
  'Inappropriate Content',
  'Safety Concern',
  'Other',
];

const INITIAL_BLOCK_STATUS: BlockRelationshipStatus = {
  isBlocked: false,
  blockedByMe: false,
  blockedMe: false,
};

function getProfileInitials(fullName?: string, fallback?: string): string {
  const parts = (fullName || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  if (parts.length === 1 && parts[0].length > 0) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  const fb = (fallback || '').trim();
  return fb ? fb.slice(0, 2).toUpperCase() : 'SY';
}

export const PublicProfilePage: React.FC = () => {
  const { username = '' } = useParams<{ username: string }>();
  const navigate = useNavigate();
  const {
    user,
    toggleFollowByUsername,
    isFollowingHandle,
    startOrOpenThread,
    blockUser,
    unblockUser,
    getBlockStatus,
    reportUser,
  } = useSyntonia();
  const { openProfilePictureViewer } = useProfilePictureViewer();

  const [profile, setProfile] = useState<PublicUserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [followError, setFollowError] = useState<string | null>(null);
  const [messageError, setMessageError] = useState<string | null>(null);
  const [startingMessage, setStartingMessage] = useState(false);
  const [activeTab, setActiveTab] = useState<PublicTab>('posts');

  const [listModal, setListModal] = useState<'followers' | 'following' | null>(null);
  const [listUsers, setListUsers] = useState<PublicUserSummary[]>([]);
  const [listLoading, setListLoading] = useState(false);

  const [blockStatus, setBlockStatus] = useState<BlockRelationshipStatus>(INITIAL_BLOCK_STATUS);
  const [blockStatusVerified, setBlockStatusVerified] = useState(false);
  const [blockLoading, setBlockLoading] = useState(false);
  const [blockStatusError, setBlockStatusError] = useState<string | null>(null);
  const [blockCheckAttempt, setBlockCheckAttempt] = useState(0);
  const [blockSubmitting, setBlockSubmitting] = useState(false);
  const [showBlockConfirm, setShowBlockConfirm] = useState(false);
  const [blockModalError, setBlockModalError] = useState<string | null>(null);

  const [showReportModal, setShowReportModal] = useState(false);
  const [reportReason, setReportReason] = useState<SafetyReportReason>('Harassment or Abuse');
  const [reportDetails, setReportDetails] = useState('');
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);

  const [safetyError, setSafetyError] = useState<string | null>(null);
  const [safetySuccess, setSafetySuccess] = useState<string | null>(null);
  const [avatarFailedUrl, setAvatarFailedUrl] = useState<string | null>(null);

  const isMountedRef = useRef(true);
  const profileIdRef = useRef<string | null>(null);
  const loadedUsernameRef = useRef<string | null>(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const isTargetStillActive = (targetId: string) =>
    isMountedRef.current && profileIdRef.current === targetId;

  const cleanUsername = username.replace(/^@+/, '');

  useEffect(() => {
    let active = true;
    profileIdRef.current = null;
    loadedUsernameRef.current = null;
    setProfile(null);
    setLoading(true);
    setError(null);
    setFollowError(null);
    setMessageError(null);
    setStartingMessage(false);
    setActiveTab('posts');
    setListModal(null);
    setBlockStatus(INITIAL_BLOCK_STATUS);
    setBlockStatusVerified(false);
    setBlockLoading(false);
    setBlockStatusError(null);
    setBlockSubmitting(false);
    setShowBlockConfirm(false);
    setBlockModalError(null);
    setShowReportModal(false);
    setReportReason('Harassment or Abuse');
    setReportDetails('');
    setReportSubmitting(false);
    setReportError(null);
    setSafetyError(null);
    setSafetySuccess(null);
    setAvatarFailedUrl(null);

    if (isSupabaseAuthConfigured()) {
      fetchSupabasePublicProfileByUsername(
        cleanUsername,
        user.id && isValidUuid(user.id) ? user.id : undefined
      )
        .then((res) => {
          if (!active) return;
          if (res.error) {
            profileIdRef.current = null;
            loadedUsernameRef.current = null;
            setError(res.error);
            setProfile(null);
          } else {
            profileIdRef.current = res.profile?.id ?? null;
            loadedUsernameRef.current = cleanUsername;
            setProfile(res.profile);
          }
        })
        .catch((err) => {
          if (!active) return;
          profileIdRef.current = null;
          loadedUsernameRef.current = null;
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
        const nextProfile = data.profile || null;
        profileIdRef.current = nextProfile?.id ?? null;
        loadedUsernameRef.current = cleanUsername;
        setProfile(nextProfile);
      })
      .catch((err) => {
        if (!active) return;
        profileIdRef.current = null;
        loadedUsernameRef.current = null;
        setError(err instanceof Error ? err.message : 'Unable to load profile.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [cleanUsername, user.id]);

  const profileId = profile?.id ?? null;
  const viewedIsOwn = profile
    ? profile.isSelf || profile.username.toLowerCase() === user.username.toLowerCase()
    : false;
  const viewedHasValidUuid = profileId ? isValidUuid(profileId) : false;
  const currentUserId = user.id && isValidUuid(user.id) ? user.id : null;
  const requiresBlockCheck =
    Boolean(profileId) &&
    !viewedIsOwn &&
    isSupabaseAuthConfigured() &&
    viewedHasValidUuid &&
    Boolean(currentUserId);

  useEffect(() => {
    if (
      loading ||
      !profileId ||
      loadedUsernameRef.current !== cleanUsername ||
      profileIdRef.current !== profileId ||
      viewedIsOwn ||
      !isSupabaseAuthConfigured() ||
      !viewedHasValidUuid ||
      !currentUserId
    ) {
      setBlockStatus(INITIAL_BLOCK_STATUS);
      setBlockStatusVerified(false);
      setBlockLoading(false);
      setBlockStatusError(null);
      return;
    }

    let active = true;
    setBlockLoading(true);
    setBlockStatusError(null);
    setBlockStatusVerified(false);

    getBlockStatus(profileId)
      .then((res) => {
        if (!active) return;
        if (res.error) {
          setBlockStatus(INITIAL_BLOCK_STATUS);
          setBlockStatusVerified(false);
          setBlockStatusError(res.error);
          return;
        }
        setBlockStatus({
          isBlocked: Boolean(res.isBlocked),
          blockedByMe: Boolean(res.blockedByMe),
          blockedMe: Boolean(res.blockedMe),
        });
        setBlockStatusVerified(true);
      })
      .catch((err) => {
        if (!active) return;
        setBlockStatus(INITIAL_BLOCK_STATUS);
        setBlockStatusVerified(false);
        setBlockStatusError(
          err instanceof Error ? err.message : 'Unable to verify block status right now.'
        );
      })
      .finally(() => {
        if (active) setBlockLoading(false);
      });

    return () => {
      active = false;
    };
  }, [
    blockCheckAttempt,
    cleanUsername,
    currentUserId,
    getBlockStatus,
    loading,
    profileId,
    viewedHasValidUuid,
    viewedIsOwn,
  ]);

  useRestoreScrollOnReady(!loading && Boolean(profile));

  const isInteractionRestricted =
    requiresBlockCheck && (blockLoading || !blockStatusVerified || blockStatus.isBlocked);

  const handleToggleProfileFollow = async () => {
    if (!profile || viewedIsOwn) return;
    setFollowError(null);
    if (isInteractionRestricted) {
      setFollowError(
        blockStatus.blockedByMe
          ? 'Unblock this user before following them.'
          : blockStatus.blockedMe
            ? 'Interactions with this profile are currently restricted.'
            : 'Please wait until interaction status is verified.'
      );
      return;
    }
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

  const handleStartMessage = async () => {
    if (!profile || startingMessage) return;
    const isSelfProfile =
      profile.isSelf || profile.username.toLowerCase() === user.username.toLowerCase();
    if (isSelfProfile) return;

    const targetId = profile.id;
    const targetName = profile.fullName;
    const targetInitials = profile.initials;
    const targetHasValidUuid = isValidUuid(targetId);
    if (isSupabaseAuthConfigured() && !targetHasValidUuid) {
      setMessageError(
        'Direct messaging is unavailable because this profile does not have a valid Supabase user ID.'
      );
      return;
    }

    if (requiresBlockCheck && (blockLoading || !blockStatusVerified || blockStatus.isBlocked)) {
      setMessageError(
        blockStatus.blockedByMe
          ? 'Unblock this user before starting a conversation.'
          : blockStatus.blockedMe
            ? 'You cannot message this user because interactions are restricted.'
            : 'Unable to start a conversation until interaction status is verified.'
      );
      return;
    }

    const normalizedHandle = `@${profile.username.trim().replace(/^@+/, '')}`;
    setMessageError(null);
    setStartingMessage(true);
    try {
      if (requiresBlockCheck) {
        const latestStatus = await getBlockStatus(targetId);
        if (!isTargetStillActive(targetId)) return;
        if (latestStatus.error) {
          setBlockStatus(INITIAL_BLOCK_STATUS);
          setBlockStatusVerified(false);
          setBlockStatusError(latestStatus.error);
          setMessageError(
            'Unable to verify interaction status right now. Please try again shortly.'
          );
          return;
        }
        const normalizedStatus: BlockRelationshipStatus = {
          isBlocked: Boolean(latestStatus.isBlocked),
          blockedByMe: Boolean(latestStatus.blockedByMe),
          blockedMe: Boolean(latestStatus.blockedMe),
        };
        setBlockStatus(normalizedStatus);
        setBlockStatusVerified(true);
        setBlockStatusError(null);
        if (normalizedStatus.isBlocked) {
          setMessageError(
            normalizedStatus.blockedByMe
              ? 'Unblock this user before starting a conversation.'
              : 'You cannot message this user because interactions are restricted.'
          );
          return;
        }
      }

      const conversationId = await startOrOpenThread({
        targetUserId: targetHasValidUuid ? targetId : undefined,
        name: targetName,
        handle: normalizedHandle,
        initials: targetInitials,
        contextLabel: 'Direct Message',
      });
      if (!isTargetStillActive(targetId)) return;
      navigate(`/messages?thread=${encodeURIComponent(conversationId)}`, {
        state: { openConversationId: conversationId },
      });
    } catch (err) {
      if (!isTargetStillActive(targetId)) return;
      setMessageError(
        err instanceof Error
          ? err.message
          : 'Unable to start a conversation right now. Please try again.'
      );
    } finally {
      if (isTargetStillActive(targetId)) {
        setStartingMessage(false);
      }
    }
  };

  const handleConfirmBlock = async () => {
    if (!profile || viewedIsOwn || blockSubmitting || !isValidUuid(profile.id)) return;
    const targetId = profile.id;
    const targetName = profile.fullName;
    setBlockModalError(null);
    setSafetyError(null);
    setSafetySuccess(null);
    setBlockSubmitting(true);
    try {
      const res = await blockUser(targetId);
      if (!isTargetStillActive(targetId)) return;
      if (!res.ok) {
        setBlockModalError(res.error || 'Unable to block this user right now.');
        return;
      }
      setBlockStatus((prev) => ({
        isBlocked: true,
        blockedByMe: true,
        blockedMe: prev.blockedMe,
      }));
      setBlockStatusVerified(true);
      setBlockStatusError(null);
      setFollowError(null);
      setMessageError(null);
      setShowBlockConfirm(false);
      setBlockModalError(null);
      setSafetySuccess(`You blocked ${targetName}.`);
    } catch (err) {
      if (!isTargetStillActive(targetId)) return;
      setBlockModalError(err instanceof Error ? err.message : 'Unable to block this user right now.');
    } finally {
      if (isTargetStillActive(targetId)) {
        setBlockSubmitting(false);
      }
    }
  };

  const handleUnblock = async () => {
    if (!profile || viewedIsOwn || blockSubmitting || !isValidUuid(profile.id)) return;
    const targetId = profile.id;
    const targetName = profile.fullName;
    setSafetyError(null);
    setSafetySuccess(null);
    setBlockSubmitting(true);
    try {
      const res = await unblockUser(targetId);
      if (!isTargetStillActive(targetId)) return;
      if (!res.ok) {
        setSafetyError(res.error || 'Unable to unblock this user right now.');
        return;
      }

      const freshStatus = await getBlockStatus(targetId);
      if (!isTargetStillActive(targetId)) return;

      if (!freshStatus.error) {
        const nextBlockedMe = Boolean(freshStatus.blockedMe);
        const nextBlockedByMe = Boolean(freshStatus.blockedByMe);
        setBlockStatus({
          isBlocked: nextBlockedByMe || nextBlockedMe,
          blockedByMe: nextBlockedByMe,
          blockedMe: nextBlockedMe,
        });
        setBlockStatusVerified(true);
        setBlockStatusError(null);
        setSafetySuccess(
          nextBlockedMe
            ? `You unblocked ${targetName}, though interactions remain restricted by them.`
            : `You unblocked ${targetName}.`
        );
      } else {
        setBlockStatus((prev) => ({
          isBlocked: prev.blockedMe,
          blockedByMe: false,
          blockedMe: prev.blockedMe,
        }));
        setBlockStatusVerified(false);
        setBlockStatusError(freshStatus.error);
        setSafetySuccess(
          `You unblocked ${targetName}. Please retry verification to confirm current interaction status.`
        );
      }
    } catch (err) {
      if (!isTargetStillActive(targetId)) return;
      setSafetyError(err instanceof Error ? err.message : 'Unable to unblock this user right now.');
    } finally {
      if (isTargetStillActive(targetId)) {
        setBlockSubmitting(false);
      }
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || viewedIsOwn || reportSubmitting || !isValidUuid(profile.id)) return;
    const targetId = profile.id;
    setReportError(null);
    setSafetyError(null);
    setSafetySuccess(null);
    setReportSubmitting(true);
    try {
      const res = await reportUser(targetId, reportReason, reportDetails);
      if (!isTargetStillActive(targetId)) return;
      if (!res.ok) {
        setReportError(res.error || 'Unable to submit your report right now.');
        return;
      }
      setShowReportModal(false);
      setReportReason('Harassment or Abuse');
      setReportDetails('');
      setSafetySuccess(
        'Your report has been submitted for safety review. Thank you for helping keep Syntonía safe.'
      );
    } catch (err) {
      if (!isTargetStillActive(targetId)) return;
      setReportError(
        err instanceof Error ? err.message : 'Unable to submit your report right now.'
      );
    } finally {
      if (isTargetStillActive(targetId)) {
        setReportSubmitting(false);
      }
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
  const hasValidTargetUuid = isValidUuid(profile.id);
  const messageUnavailableInSupabase = isSupabaseAuthConfigured() && !hasValidTargetUuid;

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
          {(profile.avatarUrl && avatarFailedUrl !== profile.avatarUrl) || isOwn ? (
            <button
              type="button"
              onClick={() => {
                const targetId = profile.id;
                openProfilePictureViewer({
                  imageUrl:
                    profile.avatarUrl && avatarFailedUrl !== profile.avatarUrl
                      ? profile.avatarUrl
                      : undefined,
                  alt: profile.fullName,
                  ownerUserId: profile.id,
                  ownerUsername: profile.username,
                  isOwn,
                  onAvatarUpdated: (newUrl) => {
                    if (!isTargetStillActive(targetId)) return;
                    setAvatarFailedUrl(null);
                    setProfile((prev) =>
                      prev && prev.id === targetId ? { ...prev, avatarUrl: newUrl } : prev
                    );
                  },
                  onAvatarRemoved: () => {
                    if (!isTargetStillActive(targetId)) return;
                    setAvatarFailedUrl(null);
                    setProfile((prev) =>
                      prev && prev.id === targetId ? { ...prev, avatarUrl: undefined } : prev
                    );
                  },
                });
              }}
              aria-label={
                profile.avatarUrl && avatarFailedUrl !== profile.avatarUrl
                  ? `View ${profile.fullName} profile picture`
                  : 'Add profile picture'
              }
              className="w-20 h-20 rounded-full overflow-hidden bg-white text-[#0B1238] border-4 border-white/80 mx-auto flex items-center justify-center font-display font-bold text-2xl shadow-md cursor-pointer hover:opacity-95 transition-opacity"
            >
              {profile.avatarUrl && avatarFailedUrl !== profile.avatarUrl ? (
                <img
                  src={profile.avatarUrl}
                  alt={profile.fullName}
                  onError={() => setAvatarFailedUrl(profile.avatarUrl || null)}
                  className="w-full h-full object-cover"
                />
              ) : (
                getProfileInitials(profile.fullName, profile.initials)
              )}
            </button>
          ) : (
            <div className="w-20 h-20 rounded-full overflow-hidden bg-white text-[#0B1238] border-4 border-white/80 mx-auto flex items-center justify-center font-display font-bold text-2xl shadow-md">
              {getProfileInitials(profile.fullName, profile.initials)}
            </div>
          )}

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

          <div className="max-w-sm mx-auto space-y-2.5">
            {isOwn ? (
              <Link
                to="/profile"
                className="flex items-center justify-center w-full h-10 rounded-full border border-[#0509F9]/40 text-[#0509F9] text-sm font-semibold hover:bg-[#EEF1FF] transition-colors"
              >
                Manage My Profile
              </Link>
            ) : (
              <>
                {blockStatus.isBlocked && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50/80 px-3.5 py-2.5 text-xs text-rose-800 flex items-start gap-2.5">
                    <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                    <div className="min-w-0 flex-1 space-y-1">
                      {blockStatus.blockedByMe ? (
                        <p>
                          You blocked {profile.fullName}. Direct interactions are disabled in both
                          directions.
                        </p>
                      ) : (
                        <p>{profile.fullName} blocked you.</p>
                      )}
                      {blockStatus.blockedByMe && (
                        <button
                          type="button"
                          disabled={blockSubmitting}
                          onClick={() => void handleUnblock()}
                          className="font-semibold text-rose-700 hover:underline disabled:opacity-60 cursor-pointer"
                        >
                          {blockSubmitting ? 'Unblocking...' : 'Unblock User'}
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {!blockStatus.isBlocked && requiresBlockCheck && blockStatusError && !blockLoading && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-900 flex items-start gap-2.5">
                    <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                    <div className="min-w-0 flex-1 space-y-1">
                      <p>
                        Unable to verify interaction status right now. Follow and Message are
                        disabled until verification succeeds.
                      </p>
                      <button
                        type="button"
                        onClick={() => setBlockCheckAttempt((n) => n + 1)}
                        className="font-semibold text-amber-800 hover:underline cursor-pointer"
                      >
                        Retry verification
                      </button>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2.5">
                  <motion.button
                    type="button"
                    whileTap={{ scale: isInteractionRestricted ? 1 : 0.96 }}
                    transition={SPRING_TACTILE}
                    disabled={isInteractionRestricted}
                    aria-disabled={isInteractionRestricted}
                    title={
                      blockStatus.isBlocked
                        ? 'Follow is unavailable while a block is active.'
                        : requiresBlockCheck && !blockStatusVerified
                          ? 'Follow is disabled until interaction status is verified.'
                          : undefined
                    }
                    onClick={() => void handleToggleProfileFollow()}
                    className={`w-full h-10 rounded-full text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                      isFollowing
                        ? 'bg-slate-100 border border-slate-200 text-slate-800 hover:bg-slate-200 disabled:hover:bg-slate-100'
                        : 'bg-[#0509F9] text-white hover:bg-[#0407d4] disabled:hover:bg-[#0509F9]'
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

                  <motion.button
                    type="button"
                    whileTap={{
                      scale:
                        startingMessage || messageUnavailableInSupabase || isInteractionRestricted
                          ? 1
                          : 0.96,
                    }}
                    transition={SPRING_TACTILE}
                    disabled={
                      startingMessage || messageUnavailableInSupabase || isInteractionRestricted
                    }
                    aria-disabled={
                      startingMessage || messageUnavailableInSupabase || isInteractionRestricted
                    }
                    title={
                      messageUnavailableInSupabase
                        ? 'Messaging is unavailable because this profile does not have a valid user ID.'
                        : blockStatus.isBlocked
                          ? 'Messaging is unavailable while a block is active.'
                          : requiresBlockCheck && !blockStatusVerified
                            ? 'Messaging is disabled until interaction status is verified.'
                            : `Send a direct message to ${profile.fullName}`
                    }
                    onClick={() => void handleStartMessage()}
                    className="w-full h-10 rounded-full border border-[#0509F9]/40 bg-white text-[#0509F9] text-sm font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#EEF1FF] disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-white transition-colors cursor-pointer"
                  >
                    {startingMessage ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Opening...</span>
                      </>
                    ) : (
                      <>
                        <MessageCircle className="w-4 h-4" />
                        <span>Message</span>
                      </>
                    )}
                  </motion.button>
                </div>

                {messageUnavailableInSupabase && (
                  <p className="text-[11px] text-slate-500 text-center">
                    Direct messaging is unavailable because this profile does not have a valid Supabase user ID.
                  </p>
                )}

                <div className="pt-1 flex items-center justify-center gap-4 text-xs">
                  {!blockStatus.blockedByMe && (
                    <>
                      <button
                        type="button"
                        disabled={blockSubmitting || !hasValidTargetUuid}
                        title={
                          !hasValidTargetUuid
                            ? 'Blocking is unavailable because this profile does not have a valid user ID.'
                            : undefined
                        }
                        onClick={() => {
                          setBlockModalError(null);
                          setSafetyError(null);
                          setSafetySuccess(null);
                          setShowBlockConfirm(true);
                        }}
                        className="inline-flex items-center gap-1 font-medium text-slate-500 hover:text-rose-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
                      >
                        <Ban className="w-3.5 h-3.5" />
                        <span>Block User</span>
                      </button>

                      <span className="text-slate-300" aria-hidden="true">
                        ·
                      </span>
                    </>
                  )}

                  <button
                    type="button"
                    disabled={!hasValidTargetUuid}
                    title={
                      !hasValidTargetUuid
                        ? 'Reporting is unavailable because this profile does not have a valid user ID.'
                        : undefined
                    }
                    onClick={() => {
                      setReportError(null);
                      setSafetyError(null);
                      setSafetySuccess(null);
                      setShowReportModal(true);
                    }}
                    className="inline-flex items-center gap-1 font-medium text-slate-500 hover:text-rose-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  >
                    <Flag className="w-3.5 h-3.5" />
                    <span>Report User</span>
                  </button>
                </div>
              </>
            )}
            <FormFeedbackBanner type="error" message={followError} />
            <FormFeedbackBanner type="error" message={messageError} />
            <FormFeedbackBanner type="error" message={safetyError} />
            <FormFeedbackBanner type="success" message={safetySuccess} />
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

      {/* Block User Confirmation Modal */}
      {!isOwn && (
        <AnimatedModal
          isOpen={showBlockConfirm}
          onClose={() => {
            if (!blockSubmitting) {
              setBlockModalError(null);
              setShowBlockConfirm(false);
            }
          }}
          ariaLabelledBy="block-user-modal-title"
          maxWidthClass="max-w-md"
          panelClassName="p-5 space-y-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                <Ban className="w-4 h-4" />
              </div>
              <div>
                <h2
                  id="block-user-modal-title"
                  className="font-display font-bold text-base text-[#0B1238]"
                >
                  Block {profile.fullName}?
                </h2>
                <p className="text-xs text-slate-500">@{profile.username}</p>
              </div>
            </div>
            <button
              type="button"
              disabled={blockSubmitting}
              onClick={() => {
                setBlockModalError(null);
                setShowBlockConfirm(false);
              }}
              aria-label="Close block confirmation"
              className="w-8 h-8 rounded-full bg-slate-100 text-slate-700 flex items-center justify-center hover:bg-slate-200 disabled:opacity-50 transition-all cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <p className="text-xs text-slate-600 leading-relaxed">
            Blocking prevents direct interaction in both directions—neither of you will be able to
            follow each other or send new messages. Existing conversations and message history are
            preserved.
          </p>

          <FormFeedbackBanner type="error" message={blockModalError} />

          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              disabled={blockSubmitting}
              onClick={() => {
                setBlockModalError(null);
                setShowBlockConfirm(false);
              }}
              className="h-9 px-4 rounded-full border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={blockSubmitting}
              onClick={() => void handleConfirmBlock()}
              className="h-9 px-4 rounded-full bg-rose-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-rose-700 disabled:opacity-60 transition-colors cursor-pointer"
            >
              {blockSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{blockSubmitting ? 'Blocking...' : 'Confirm Block'}</span>
            </button>
          </div>
        </AnimatedModal>
      )}

      {/* Report User Modal */}
      {!isOwn && (
        <AnimatedModal
          isOpen={showReportModal}
          onClose={() => {
            if (!reportSubmitting) setShowReportModal(false);
          }}
          ariaLabelledBy="report-user-modal-title"
          maxWidthClass="max-w-md"
          panelClassName="p-5 space-y-4"
        >
          <form onSubmit={handleSubmitReport} className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
                  <Flag className="w-4 h-4" />
                </div>
                <div>
                  <h2
                    id="report-user-modal-title"
                    className="font-display font-bold text-base text-[#0B1238]"
                  >
                    Report {profile.fullName}
                  </h2>
                  <p className="text-xs text-slate-500">@{profile.username}</p>
                </div>
              </div>
              <button
                type="button"
                disabled={reportSubmitting}
                onClick={() => setShowReportModal(false)}
                aria-label="Close report modal"
                className="w-8 h-8 rounded-full bg-slate-100 text-slate-700 flex items-center justify-center hover:bg-slate-200 disabled:opacity-50 transition-all cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <label
                  htmlFor="public-profile-report-reason"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Reason
                </label>
                <select
                  id="public-profile-report-reason"
                  value={reportReason}
                  disabled={reportSubmitting}
                  onChange={(e) => {
                    setReportReason(e.target.value as SafetyReportReason);
                    if (reportError) setReportError(null);
                  }}
                  className="w-full h-10 px-3 rounded-xl bg-[#F6F7FB] border border-slate-200 text-sm text-slate-800 focus:bg-white focus:border-[#0509F9] focus:outline-none disabled:opacity-60"
                >
                  {SAFETY_REPORT_REASONS.map((reasonOption) => (
                    <option key={reasonOption} value={reasonOption}>
                      {reasonOption}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="public-profile-report-details"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Additional details <span className="font-normal text-slate-400">(optional)</span>
                </label>
                <textarea
                  id="public-profile-report-details"
                  rows={3}
                  maxLength={1000}
                  value={reportDetails}
                  disabled={reportSubmitting}
                  onChange={(e) => {
                    setReportDetails(e.target.value);
                    if (reportError) setReportError(null);
                  }}
                  placeholder="Share context that helps our safety team review this report..."
                  className="w-full px-3 py-2.5 rounded-xl bg-[#F6F7FB] border border-slate-200 text-sm text-slate-800 focus:bg-white focus:border-[#0509F9] focus:outline-none resize-none disabled:opacity-60"
                />
              </div>
            </div>

            <p className="text-[11px] text-slate-500">
              Submitting a report sends it to the safety review queue and does not automatically
              block this account.
            </p>

            <FormFeedbackBanner type="error" message={reportError} />

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                disabled={reportSubmitting}
                onClick={() => setShowReportModal(false)}
                className="h-9 px-4 rounded-full border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={reportSubmitting}
                className="h-9 px-4 rounded-full bg-[#0509F9] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#0407d4] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {reportSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{reportSubmitting ? 'Submitting...' : 'Submit Report'}</span>
              </button>
            </div>
          </form>
        </AnimatedModal>
      )}
    </div>
  );
};
