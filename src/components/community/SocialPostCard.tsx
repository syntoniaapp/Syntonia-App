import React, { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  BadgeCheck,
  Bookmark,
  Heart,
  Maximize2,
  MessageCircle,
  Play,
  Repeat2,
  Share2,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { SocialPost } from '../../types/syntonia';
import { useSyntonia } from '../../context/SyntoniaContext';
import { useMediaViewer } from '../../context/MediaViewerContext';
import {
  normalizeProfilePictureUrl,
  useProfilePictureViewer,
} from '../../context/ProfilePictureViewerContext';
import { useNavigationHistory } from '../../context/NavigationHistoryContext';
import { ImageWithFallback } from '../common/ImageWithFallback';
import { CollapsePanel, EASE_SMOOTH, SPRING_TACTILE } from '../common/MotionPrimitives';
import { FieldError } from '../common/ValidationMessage';
import { validateTextRule } from '../../utils/validation';
import { isSupabaseAuthConfigured } from '../../services/authService';
import { isValidUuid } from '../../services/onboardingService';

interface SocialPostCardProps {
  post: SocialPost;
  onSelectHashtag?: (tag: string) => void;
  hideFollowButton?: boolean;
}

function getAuthorInitials(fullName?: string, fallback?: string): string {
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

export const SocialPostCard: React.FC<SocialPostCardProps> = ({
  post,
  onSelectHashtag,
  hideFollowButton = false,
}) => {
  const {
    user,
    followedAccountIds,
    toggleLikePost,
    toggleRepostPost,
    toggleBookmarkPost,
    sharePost,
    addCommentToPost,
    toggleFollowByUsername,
    isFollowingHandle,
  } = useSyntonia();
  const { openMediaViewer } = useMediaViewer();
  const { openProfilePictureViewer } = useProfilePictureViewer();
  const { captureHomeAnchor } = useNavigationHistory();
  const articleRef = useRef<HTMLElement | null>(null);
  const [showComments, setShowComments] = useState(false);
  const [commentInput, setCommentInput] = useState('');
  const [commentError, setCommentError] = useState('');
  const [followError, setFollowError] = useState<string | null>(null);
  const [followPending, setFollowPending] = useState(false);
  const [shareFeedback, setShareFeedback] = useState(false);
  const [failedAvatarUrls, setFailedAvatarUrls] = useState<string[]>([]);
  const navigate = useNavigate();

  const cleanUsername = post.authorHandle.replace(/^@+/, '');
  const isOwnPost =
    cleanUsername.toLowerCase() === user.username.toLowerCase() ||
    post.authorId === user.id ||
    post.authorId === 'current-user';
  const hasValidAuthorUuid = isValidUuid(post.authorId);
  const canFollowAuthor =
    !hideFollowButton &&
    !isOwnPost &&
    (!isSupabaseAuthConfigured() || (hasValidAuthorUuid && post.authorResolvable !== false));
  const isFollowingAuthor =
    (hasValidAuthorUuid && followedAccountIds.includes(post.authorId)) ||
    isFollowingHandle(post.authorHandle) ||
    Boolean(post.isFollowingAuthor);
  const profilePath = `/u/${encodeURIComponent(cleanUsername)}`;
  const postDetailPath = `/post/${encodeURIComponent(post.id)}`;
  const isSignedInAuthor =
    Boolean(user.id && post.authorId === user.id) ||
    post.authorId === 'current-user' ||
    Boolean(user.username && cleanUsername.toLowerCase() === user.username.toLowerCase());
  const avatarCandidates = isSignedInAuthor
    ? [
        normalizeProfilePictureUrl(user.avatarUrl),
        normalizeProfilePictureUrl(post.authorAvatarUrl),
      ]
    : [normalizeProfilePictureUrl(post.authorAvatarUrl)];
  const authorAvatarUrl = avatarCandidates.find(
    (url): url is string => Boolean(url && !failedAvatarUrls.includes(url))
  );
  const showAuthorAvatarImage = Boolean(authorAvatarUrl);
  const resolvedOwnerUserId = isValidUuid(post.authorId)
    ? post.authorId
    : isSignedInAuthor && user.id
      ? user.id
      : undefined;
  const authorInitials = getAuthorInitials(post.authorName, post.authorInitials);

  const openPostDetail = () => {
    const selectedText = window.getSelection?.()?.toString();
    if (selectedText) return;
    captureHomeAnchor(post.id, articleRef.current);
    navigate(postDetailPath);
  };

  const handleCardClick = (e: React.MouseEvent<HTMLElement>) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('a, button, input, textarea, form, [data-no-post-nav="true"]')) {
      return;
    }
    openPostDetail();
  };

  const handleHashtagClick = (tag: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (onSelectHashtag) {
      onSelectHashtag(tag);
    } else {
      navigate(`/discover?tag=${encodeURIComponent(tag)}`);
    }
  };

  const handleShare = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const shareUrl = `${window.location.origin}${postDetailPath}`;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
      }
    } catch {
      // Clipboard may be restricted in non-HTTPS iframe previews; still record share
    }
    await sharePost(post.id);
    setShareFeedback(true);
    setTimeout(() => setShareFeedback(false), 1800);
  };

  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateTextRule('comment', commentInput);
    if (!check.valid) {
      setCommentError(check.error || 'Comment must contain at least 3 words.');
      return;
    }
    setCommentError('');
    try {
      await addCommentToPost(post.id, check.cleanedText || commentInput.trim());
      setCommentInput('');
    } catch (err: any) {
      setCommentError(err?.message || 'Unable to post comment.');
    }
  };

  const galleryImages =
    post.mediaImages && post.mediaImages.length > 0
      ? post.mediaImages
      : post.mediaImage
        ? [post.mediaImage]
        : [];

  const renderInteractiveContent = (text: string) => {
    const parts = text.split(/(#[A-Za-z0-9_]+|@[A-Za-z0-9_]+)/g);
    return parts.map((part, idx) => {
      if (part.startsWith('#') && part.length > 1) {
        return (
          <button
            key={idx}
            type="button"
            onClick={(e) => handleHashtagClick(part, e)}
            className="text-[#0509F9] font-medium hover:underline cursor-pointer"
          >
            {part}
          </button>
        );
      }
      if (part.startsWith('@') && part.length > 1) {
        const mentionUsername = part.replace(/^@+/, '');
        return (
          <Link
            key={idx}
            to={`/u/${encodeURIComponent(mentionUsername)}`}
            onClick={(e) => e.stopPropagation()}
            className="text-[#0509F9] font-medium hover:underline"
          >
            {part}
          </Link>
        );
      }
      return <React.Fragment key={idx}>{part}</React.Fragment>;
    });
  };

  return (
    <article
      ref={articleRef}
      onClick={handleCardClick}
      className="bg-white border border-slate-200 hover:border-slate-300 rounded-xl p-3.5 sm:p-5 overflow-hidden cursor-pointer transition-colors"
    >
      <div className="flex items-start gap-2.5 sm:gap-3">
        <Link
          to={profilePath}
          onClick={(e) => {
            if (showAuthorAvatarImage && authorAvatarUrl) {
              e.preventDefault();
              e.stopPropagation();
              openProfilePictureViewer({
                imageUrl: authorAvatarUrl,
                alt: post.authorName,
                ownerUserId: resolvedOwnerUserId,
                ownerUsername: cleanUsername,
                isOwn: isSignedInAuthor,
              });
              return;
            }
            e.stopPropagation();
            captureHomeAnchor(post.id, articleRef.current);
          }}
          aria-label={
            showAuthorAvatarImage
              ? `View ${post.authorName} profile picture`
              : `View ${post.authorName} profile`
          }
          className={`w-9 h-9 sm:w-10 sm:h-10 rounded-full overflow-hidden flex items-center justify-center text-xs font-bold shrink-0 hover:opacity-90 transition-opacity ${
            post.isOfficial ? 'bg-[#0509F9] text-white' : 'bg-[#0B1238] text-white'
          }`}
        >
          {showAuthorAvatarImage ? (
            <img
              src={authorAvatarUrl}
              alt={post.authorName}
              onError={() => {
                if (authorAvatarUrl) {
                  setFailedAvatarUrls((prev) =>
                    prev.includes(authorAvatarUrl) ? prev : [...prev, authorAvatarUrl]
                  );
                }
              }}
              className="w-full h-full object-cover"
            />
          ) : (
            authorInitials
          )}
        </Link>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                <Link
                  to={profilePath}
                  onClick={(e) => {
                    e.stopPropagation();
                    captureHomeAnchor(post.id, articleRef.current);
                  }}
                  className="font-display font-semibold text-sm text-slate-900 hover:text-[#0509F9] truncate max-w-full"
                >
                  {post.authorName}
                </Link>
                {post.isOfficial && (
                  <BadgeCheck className="w-4 h-4 text-[#0509F9] shrink-0" aria-label="Official Account" />
                )}
                <Link
                  to={profilePath}
                  onClick={(e) => {
                    e.stopPropagation();
                    captureHomeAnchor(post.id, articleRef.current);
                  }}
                  className="text-xs text-slate-500 hover:text-[#0509F9] truncate"
                >
                  {post.authorHandle}
                </Link>
                <span className="text-xs text-slate-400" aria-hidden="true">·</span>
                <Link
                  to={postDetailPath}
                  onClick={() => captureHomeAnchor(post.id, articleRef.current)}
                  className="text-xs text-slate-500 hover:text-[#0509F9] hover:underline shrink-0"
                >
                  {post.createdAt}
                </Link>
              </div>

              <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5 truncate">
                {post.category} · {post.authorState} · Pulse{' '}
                <span className="font-mono tabular-nums">{post.authorPulse.toLocaleString()}</span>
              </p>
            </div>

            {canFollowAuthor && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.93 }}
                transition={SPRING_TACTILE}
                disabled={followPending}
                onClick={async (e) => {
                  e.stopPropagation();
                  if (followPending) return;
                  setFollowError(null);
                  setFollowPending(true);
                  try {
                    await toggleFollowByUsername(cleanUsername, {
                      targetUserId: hasValidAuthorUuid ? post.authorId : undefined,
                      onError: (message) => {
                        setFollowError(message);
                        window.setTimeout(() => {
                          setFollowError((prev) => (prev === message ? null : prev));
                        }, 4500);
                      },
                    });
                  } finally {
                    setFollowPending(false);
                  }
                }}
                className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-60 ${
                  isFollowingAuthor
                    ? 'bg-slate-100 text-slate-700 border border-slate-200 hover:bg-slate-200'
                    : 'bg-[#0509F9] text-white hover:bg-[#0407d4]'
                }`}
              >
                <AnimatePresence mode="wait" initial={false}>
                  {isFollowingAuthor ? (
                    <motion.span
                      key="following"
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.9 }}
                      transition={{ duration: 0.14 }}
                      className="inline-flex items-center gap-1"
                    >
                      <UserCheck className="w-3 h-3" />
                      <span>Following</span>
                    </motion.span>
                  ) : (
                    <motion.span
                      key="follow"
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.9 }}
                      transition={{ duration: 0.14 }}
                      className="inline-flex items-center gap-1"
                    >
                      <UserPlus className="w-3 h-3" />
                      <span>Follow</span>
                    </motion.span>
                  )}
                </AnimatePresence>
              </motion.button>
            )}
          </div>

          {followError && (
            <p
              role="alert"
              data-no-post-nav="true"
              onClick={(e) => e.stopPropagation()}
              className="mt-1.5 text-[11px] font-medium text-rose-600"
            >
              {followError}
            </p>
          )}

          <p className="mt-2 text-sm sm:text-[15px] leading-relaxed text-slate-800 whitespace-pre-line break-words">
            {renderInteractiveContent(post.content)}
          </p>

          {post.hashtags.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-x-2.5 gap-y-1">
              {post.hashtags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={(e) => handleHashtagClick(tag, e)}
                  className="text-xs font-medium text-[#0509F9] hover:underline cursor-pointer"
                >
                  {tag}
                </button>
              ))}
            </div>
          )}

          {galleryImages.length > 0 && (
            <div className="mt-3 rounded-xl overflow-hidden border border-slate-200 bg-slate-100 relative group">
              {galleryImages.length === 1 ? (
                <div className="relative">
                  <ImageWithFallback
                    src={galleryImages[0]}
                    alt={post.mediaCaption || post.content.slice(0, 60)}
                    className="w-full max-h-72 object-cover group-hover:scale-[1.015] transition-transform duration-300"
                  />
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      openMediaViewer(
                        galleryImages.map((url) => ({
                          type: 'image',
                          url,
                          caption: post.mediaCaption,
                          title: post.authorName,
                        })),
                        0
                      );
                    }}
                    aria-label="View post image full-screen"
                    className="absolute bottom-2.5 right-2.5 w-8 h-8 rounded-full bg-slate-950/65 hover:bg-slate-950 text-white flex items-center justify-center opacity-80 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity cursor-pointer"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-1 bg-white relative">
                  {galleryImages.slice(0, 4).map((imgUrl, idx) => (
                    <div
                      key={idx}
                      className="aspect-[4/3] bg-slate-100 overflow-hidden relative"
                    >
                      <ImageWithFallback
                        src={imgUrl}
                        alt={post.mediaCaption || `Post attachment ${idx + 1}`}
                        className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                      />
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      openMediaViewer(
                        galleryImages.map((url) => ({
                          type: 'image',
                          url,
                          caption: post.mediaCaption,
                          title: post.authorName,
                        })),
                        0
                      );
                    }}
                    aria-label="View post photos full-screen"
                    className="absolute bottom-2.5 right-2.5 w-8 h-8 rounded-full bg-slate-950/65 hover:bg-slate-950 text-white flex items-center justify-center opacity-80 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity cursor-pointer"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
              {post.mediaCaption && (
                <p className="px-3 py-2 text-xs text-slate-500 bg-slate-50 border-t border-slate-100">
                  {post.mediaCaption}
                </p>
              )}
            </div>
          )}

          {post.mediaVideoUrl && (
            <div className="mt-3 rounded-xl overflow-hidden border border-slate-200 bg-black relative group">
              <video
                src={post.mediaVideoUrl}
                poster={post.mediaVideoThumbnail}
                preload="metadata"
                muted
                playsInline
                className="w-full max-h-80 object-cover pointer-events-none"
              />
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <div className="w-12 h-12 rounded-full bg-[#0509F9]/90 text-white flex items-center justify-center shadow-md">
                  <Play className="w-5 h-5 fill-white ml-0.5" />
                </div>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  openMediaViewer([
                    {
                      type: 'video',
                      url: post.mediaVideoUrl,
                      title: post.authorName,
                      caption: post.mediaVideoName || post.mediaCaption,
                    },
                  ]);
                }}
                aria-label="Open video full-screen"
                className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-slate-950/75 hover:bg-slate-950 text-white flex items-center justify-center transition-opacity cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
              {post.mediaVideoName && (
                <p className="px-3 py-1.5 text-xs text-slate-300 bg-slate-900 border-t border-slate-800 truncate">
                  {post.mediaVideoName}
                </p>
              )}
            </div>
          )}

          {post.hasVideoPlaceholder && !post.mediaVideoUrl && (
            <div className="mt-3 w-full text-left rounded-xl border border-slate-200 bg-[#0B1238] hover:bg-[#101A4F] text-white p-3.5 sm:p-5 flex items-center justify-between gap-3 transition-colors">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-[#0509F9] flex items-center justify-center shrink-0 shadow-sm">
                  <Play className="w-4 h-4 sm:w-5 sm:h-5 fill-white ml-0.5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-semibold truncate">Community Video Clip</p>
                  <p className="text-[11px] sm:text-xs text-slate-300 mt-0.5 line-clamp-2">
                    Tap to open post & watch · {post.videoDuration}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  openMediaViewer([
                    {
                      type: 'video',
                      title: `${post.authorName} · Community Clip`,
                      caption: post.mediaCaption || post.content.slice(0, 90),
                      duration: post.videoDuration,
                    },
                  ]);
                }}
                aria-label="Preview video clip"
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0 cursor-pointer"
              >
                <Maximize2 className="w-4 h-4 text-slate-200" />
              </button>
            </div>
          )}

          {/* Engagement Bar */}
          <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <motion.button
              type="button"
              whileTap={{ scale: 0.88 }}
              transition={SPRING_TACTILE}
              onClick={(e) => {
                e.stopPropagation();
                toggleLikePost(post.id);
              }}
              className={`inline-flex items-center gap-1 sm:gap-1.5 py-1 px-1.5 sm:px-2 rounded-lg transition-colors cursor-pointer ${
                post.isLiked
                  ? 'text-rose-600 bg-rose-50 font-semibold'
                  : 'hover:bg-slate-100 hover:text-slate-800'
              }`}
            >
              <motion.span
                animate={{ scale: post.isLiked ? [1, 1.38, 0.94, 1] : 1 }}
                transition={{ duration: 0.28, ease: EASE_SMOOTH }}
                className="flex items-center justify-center"
              >
                <Heart className="w-4 h-4" fill={post.isLiked ? 'currentColor' : 'none'} />
              </motion.span>
              <span className="tabular-nums">{post.likes}</span>
            </motion.button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.9 }}
              onClick={(e) => {
                e.stopPropagation();
                setShowComments((v) => !v);
              }}
              aria-expanded={showComments}
              className={`inline-flex items-center gap-1 sm:gap-1.5 py-1 px-1.5 sm:px-2 rounded-lg transition-colors cursor-pointer ${
                showComments
                  ? 'text-[#0509F9] bg-[#EEF1FF] font-semibold'
                  : 'hover:bg-slate-100 hover:text-slate-800'
              }`}
            >
              <MessageCircle className="w-4 h-4" />
              <span className="tabular-nums">{post.comments.length}</span>
            </motion.button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.88 }}
              transition={SPRING_TACTILE}
              onClick={(e) => {
                e.stopPropagation();
                toggleRepostPost(post.id);
              }}
              className={`inline-flex items-center gap-1 sm:gap-1.5 py-1 px-1.5 sm:px-2 rounded-lg transition-colors cursor-pointer ${
                post.isReposted
                  ? 'text-[#0509F9] bg-[#0509F9]/10 font-semibold'
                  : 'hover:bg-slate-100 hover:text-slate-800'
              }`}
            >
              <motion.span
                animate={{
                  rotate: post.isReposted ? 180 : 0,
                  scale: post.isReposted ? [1, 1.22, 1] : 1,
                }}
                transition={{ duration: 0.28, ease: EASE_SMOOTH }}
                className="flex items-center justify-center"
              >
                <Repeat2 className="w-4 h-4" />
              </motion.span>
              <span className="tabular-nums">{post.reposts}</span>
            </motion.button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.88 }}
              transition={SPRING_TACTILE}
              onClick={(e) => {
                e.stopPropagation();
                toggleBookmarkPost(post.id);
              }}
              aria-label="Bookmark post"
              className={`inline-flex items-center gap-1 sm:gap-1.5 py-1 px-1.5 sm:px-2 rounded-lg transition-colors cursor-pointer ${
                post.isBookmarked
                  ? 'text-[#0509F9] bg-[#0509F9]/10 font-semibold'
                  : 'hover:bg-slate-100 hover:text-slate-800'
              }`}
            >
              <motion.span
                animate={{ scale: post.isBookmarked ? [1, 1.3, 1] : 1 }}
                transition={{ duration: 0.24, ease: EASE_SMOOTH }}
                className="flex items-center justify-center"
              >
                <Bookmark className="w-4 h-4" fill={post.isBookmarked ? 'currentColor' : 'none'} />
              </motion.span>
            </motion.button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.9 }}
              onClick={(e) => void handleShare(e)}
              className="inline-flex items-center gap-1 sm:gap-1.5 py-1 px-1.5 sm:px-2 rounded-lg hover:bg-slate-100 hover:text-slate-800 transition-colors cursor-pointer"
            >
              <Share2 className="w-4 h-4" />
              <AnimatePresence mode="wait" initial={false}>
                {shareFeedback ? (
                  <motion.span
                    key="copied"
                    initial={{ opacity: 0, y: -3 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 3 }}
                    transition={{ duration: 0.14 }}
                    className="text-[#0509F9] font-semibold"
                  >
                    Copied
                  </motion.span>
                ) : (
                  <motion.span
                    key="shares"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.12 }}
                    className="tabular-nums"
                  >
                    {post.shares}
                  </motion.span>
                )}
              </AnimatePresence>
            </motion.button>
          </div>

          <CollapsePanel isOpen={showComments}>
            <div
              data-no-post-nav="true"
              onClick={(e) => e.stopPropagation()}
              className="mt-3 pt-3 border-t border-slate-100 space-y-3 cursor-default"
            >
              {post.comments.length > 0 ? (
                <div className="space-y-2.5">
                  {post.comments.map((comment) => {
                    const commentHandle = comment.authorHandle.replace(/^@+/, '');
                    return (
                      <motion.div
                        key={comment.id}
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.16, ease: EASE_SMOOTH }}
                        className="flex items-start gap-2.5 text-xs"
                      >
                        <Link
                          to={`/u/${encodeURIComponent(commentHandle)}`}
                          className="w-7 h-7 rounded-full bg-slate-200 text-slate-800 font-bold flex items-center justify-center shrink-0 hover:bg-slate-300"
                        >
                          {comment.authorInitials}
                        </Link>
                        <div className="flex-1 min-w-0 bg-slate-50 rounded-lg px-3 py-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Link
                              to={`/u/${encodeURIComponent(commentHandle)}`}
                              className="font-semibold text-slate-900 hover:text-[#0509F9]"
                            >
                              {comment.authorName}
                            </Link>
                            <Link
                              to={`/u/${encodeURIComponent(commentHandle)}`}
                              className="text-slate-400 hover:text-[#0509F9]"
                            >
                              {comment.authorHandle}
                            </Link>
                            <span className="text-slate-400">· {comment.createdAt}</span>
                          </div>
                          <p className="mt-1 text-slate-700 leading-relaxed break-words">
                            {comment.content || (comment.mediaImage ? '[Image attachment]' : '')}
                          </p>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-slate-500">No comments yet. Start the discussion.</p>
              )}

              <div className="flex items-center justify-between gap-2">
                <Link
                  to={postDetailPath}
                  className="text-xs font-semibold text-[#0509F9] hover:underline"
                >
                  Open full post & comment thread →
                </Link>
              </div>

              <form onSubmit={(e) => void handleCommentSubmit(e)} className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={commentInput}
                    onChange={(e) => {
                      setCommentInput(e.target.value);
                      if (commentError) setCommentError('');
                    }}
                    placeholder="Write a helpful reply..."
                    className="flex-1 min-w-0 h-9 px-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-[#0509F9] transition-colors"
                  />
                  <button
                    type="submit"
                    className="h-9 px-3.5 rounded-lg bg-[#0509F9] text-white text-xs font-semibold hover:bg-[#0407d4] active:scale-95 transition-all cursor-pointer shrink-0"
                  >
                    Reply
                  </button>
                </div>
                <FieldError message={commentError} />
              </form>
            </div>
          </CollapsePanel>
        </div>
      </div>
    </article>
  );
};
