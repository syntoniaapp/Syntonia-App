import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  BadgeCheck,
  Bookmark,
  ChevronDown,
  ChevronUp,
  CornerDownRight,
  Heart,
  Image as ImageIcon,
  Maximize2,
  MessageCircle,
  Play,
  Repeat2,
  Send,
  Share2,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { useSyntonia } from '../context/SyntoniaContext';
import { useMediaViewer } from '../context/MediaViewerContext';
import { useRestoreScrollOnReady } from '../context/NavigationHistoryContext';
import { PostComment, SocialPost } from '../types/syntonia';
import { ImageWithFallback } from '../components/common/ImageWithFallback';
import { SocialPostSkeleton } from '../components/common/Skeletons';
import {
  CollapsePanel,
  EASE_SMOOTH,
  FormFeedbackBanner,
  SPRING_TACTILE,
} from '../components/common/MotionPrimitives';
import { validateTextRule } from '../utils/validation';
import { processAndUploadImage } from '../services/mediaService';
import { isSupabaseAuthConfigured } from '../services/authService';
import { isValidUuid } from '../services/onboardingService';

export const PostDetailPage: React.FC = () => {
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const {
    user,
    posts,
    followedAccountIds,
    fetchPostById,
    toggleLikePost,
    toggleRepostPost,
    toggleBookmarkPost,
    sharePost,
    addCommentToPost,
    toggleLikeComment,
    addReplyToComment,
    toggleLikeReply,
    toggleFollowByUsername,
    isFollowingHandle,
  } = useSyntonia();
  const { openMediaViewer } = useMediaViewer();

  const cachedPost = useMemo(() => posts.find((p) => p.id === id) || null, [id, posts]);
  const [fetchedPost, setFetchedPost] = useState<SocialPost | null>(null);
  const [loading, setLoading] = useState(!cachedPost);
  const [notFound, setNotFound] = useState(false);

  const post = cachedPost || fetchedPost;

  // Main comment composer state
  const [commentText, setCommentText] = useState('');
  const [commentImage, setCommentImage] = useState<string | undefined>(undefined);
  const [commentError, setCommentError] = useState<string | null>(null);
  const [submittingComment, setSubmittingComment] = useState(false);
  const [followError, setFollowError] = useState<string | null>(null);
  const [followPending, setFollowPending] = useState(false);
  const [shareFeedback, setShareFeedback] = useState(false);

  // Per-comment reply composer & expanded replies state
  const [activeReplyCommentId, setActiveReplyCommentId] = useState<string | null>(null);
  const [replyTexts, setReplyTexts] = useState<Record<string, string>>({});
  const [replyImages, setReplyImages] = useState<Record<string, string | undefined>>({});
  const [replyError, setReplyError] = useState<string | null>(null);
  const [submittingReplyId, setSubmittingReplyId] = useState<string | null>(null);
  const [collapsedRepliesMap, setCollapsedRepliesMap] = useState<Record<string, boolean>>({});

  const commentInputRef = useRef<HTMLTextAreaElement | null>(null);
  const commentImageInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let active = true;
    setNotFound(false);
    if (!cachedPost) setLoading(true);

    fetchPostById(id)
      .then((serverPost) => {
        if (!active) return;
        if (serverPost) {
          setFetchedPost(serverPost);
          setNotFound(false);
        } else if (!cachedPost) {
          setNotFound(true);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [cachedPost, fetchPostById, id]);

  useRestoreScrollOnReady(!loading && Boolean(post));

  if (loading && !post) {
    return (
      <div className="max-w-2xl mx-auto space-y-4">
        <SocialPostSkeleton />
      </div>
    );
  }

  if (notFound || !post) {
    return (
      <div className="max-w-2xl mx-auto bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-4">
        <h1 className="font-display font-bold text-xl text-[#0B1238]">Post Not Found</h1>
        <p className="text-sm text-slate-600">
          This post may have been removed or the link may be incorrect.
        </p>
        <div className="flex justify-center gap-3">
          <Link
            to="/"
            className="px-5 py-2.5 rounded-full bg-[#0509F9] text-white text-xs font-semibold hover:bg-[#0407d4]"
          >
            Back to Home
          </Link>
          <Link
            to="/community"
            className="px-5 py-2.5 rounded-full border border-slate-200 text-slate-700 text-xs font-semibold hover:border-slate-300"
          >
            Browse Community
          </Link>
        </div>
      </div>
    );
  }

  const cleanUsername = post.authorHandle.replace(/^@+/, '');
  const profilePath = `/u/${encodeURIComponent(cleanUsername)}`;
  const isOwnPost =
    cleanUsername.toLowerCase() === user.username.toLowerCase() ||
    post.authorId === user.id ||
    post.authorId === 'current-user';
  const hasValidAuthorUuid = isValidUuid(post.authorId);
  const canFollowAuthor =
    !isOwnPost &&
    (!isSupabaseAuthConfigured() || (hasValidAuthorUuid && post.authorResolvable !== false));
  const isFollowingAuthor =
    (hasValidAuthorUuid && followedAccountIds.includes(post.authorId)) ||
    isFollowingHandle(post.authorHandle) ||
    Boolean(post.isFollowingAuthor);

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
            onClick={() => navigate(`/discover?tag=${encodeURIComponent(part)}`)}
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
            className="text-[#0509F9] font-medium hover:underline"
          >
            {part}
          </Link>
        );
      }
      return <React.Fragment key={idx}>{part}</React.Fragment>;
    });
  };

  const handleShare = async () => {
    const shareUrl = `${window.location.origin}/post/${encodeURIComponent(post.id)}`;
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

  const handleSelectCommentImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setCommentError(null);
    try {
      const uploaded = await processAndUploadImage(file, 'comment-image');
      setCommentImage(uploaded.url);
    } catch (err: any) {
      setCommentError(err?.message || 'Unable to upload selected image.');
    }
  };

  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCommentError(null);
    const check = validateTextRule('comment', commentText);
    if (!check.valid) {
      setCommentError(check.error || 'Comment must contain at least 3 words.');
      return;
    }
    setSubmittingComment(true);
    try {
      await addCommentToPost(post.id, check.cleanedText || commentText.trim(), commentImage);
      setCommentText('');
      setCommentImage(undefined);
    } catch (err) {
      setCommentError(err instanceof Error ? err.message : 'Unable to post comment.');
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleSelectReplyImage = async (
    commentId: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setReplyError(null);
    try {
      const uploaded = await processAndUploadImage(file, 'comment-image');
      setReplyImages((prev) => ({ ...prev, [commentId]: uploaded.url }));
    } catch (err: any) {
      setReplyError(err?.message || 'Unable to upload selected image.');
    }
  };

  const handleReplySubmit = async (commentId: string, e: React.FormEvent) => {
    e.preventDefault();
    setReplyError(null);
    const rawReply = replyTexts[commentId] || '';
    const attachedImg = replyImages[commentId];
    const check = validateTextRule('comment', rawReply);
    if (!check.valid) {
      setReplyError(check.error || 'Reply must contain at least 3 words.');
      return;
    }
    setSubmittingReplyId(commentId);
    try {
      await addReplyToComment(post.id, commentId, check.cleanedText || rawReply.trim(), attachedImg);
      setReplyTexts((prev) => ({ ...prev, [commentId]: '' }));
      setReplyImages((prev) => ({ ...prev, [commentId]: undefined }));
      setCollapsedRepliesMap((prev) => ({ ...prev, [commentId]: false }));
      setActiveReplyCommentId(null);
    } catch (err) {
      setReplyError(err instanceof Error ? err.message : 'Unable to post reply.');
    } finally {
      setSubmittingReplyId(null);
    }
  };

  const renderCommentItem = (comment: PostComment) => {
    const commentHandle = comment.authorHandle.replace(/^@+/, '');
    const commentProfilePath = `/u/${encodeURIComponent(commentHandle)}`;
    const replies = comment.replies || [];
    const isRepliesCollapsed = Boolean(collapsedRepliesMap[comment.id]);
    const isReplyBoxOpen = activeReplyCommentId === comment.id;

    return (
      <div
        key={comment.id}
        className="p-4 sm:p-5 space-y-3 border-b border-slate-100 last:border-b-0"
      >
        <div className="flex items-start gap-3">
          <Link
            to={commentProfilePath}
            className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold shrink-0 hover:opacity-90 ${
              comment.isOfficial ? 'bg-[#0509F9] text-white' : 'bg-[#0B1238] text-white'
            }`}
          >
            {comment.authorInitials}
          </Link>

          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs">
              <Link
                to={commentProfilePath}
                className="font-display font-semibold text-sm text-slate-900 hover:text-[#0509F9]"
              >
                {comment.authorName}
              </Link>
              {comment.isOfficial && (
                <BadgeCheck className="w-3.5 h-3.5 text-[#0509F9] shrink-0" aria-label="Official Account" />
              )}
              <Link to={commentProfilePath} className="text-slate-500 hover:text-[#0509F9]">
                {comment.authorHandle}
              </Link>
              <span className="text-slate-400">·</span>
              <span className="text-slate-500">{comment.createdAt}</span>
            </div>

            {comment.content && (
              <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-line break-words">
                {renderInteractiveContent(comment.content)}
              </p>
            )}

            {comment.mediaImage && (
              <button
                type="button"
                onClick={() =>
                  openMediaViewer([
                    {
                      type: 'image',
                      url: comment.mediaImage,
                      title: comment.authorName,
                      caption: comment.content || 'Comment image attachment',
                    },
                  ])
                }
                className="mt-2 block rounded-xl overflow-hidden border border-slate-200 bg-slate-50 max-w-sm cursor-zoom-in"
              >
                <ImageWithFallback
                  src={comment.mediaImage}
                  alt="Comment attachment"
                  className="w-full max-h-64 object-cover"
                />
              </button>
            )}

            {/* Comment Actions */}
            <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-slate-500">
              <motion.button
                type="button"
                whileTap={{ scale: 0.9 }}
                onClick={() => void toggleLikeComment(post.id, comment.id)}
                className={`inline-flex items-center gap-1 py-1 px-2 rounded-lg transition-colors cursor-pointer ${
                  comment.isLiked
                    ? 'text-rose-600 bg-rose-50 font-semibold'
                    : 'hover:bg-slate-100 hover:text-slate-800'
                }`}
              >
                <Heart className="w-3.5 h-3.5" fill={comment.isLiked ? 'currentColor' : 'none'} />
                <span className="tabular-nums">{comment.likes ?? 0}</span>
              </motion.button>

              <button
                type="button"
                onClick={() => {
                  setReplyError(null);
                  setActiveReplyCommentId((prev) => (prev === comment.id ? null : comment.id));
                }}
                className={`inline-flex items-center gap-1 py-1 px-2 rounded-lg transition-colors cursor-pointer ${
                  isReplyBoxOpen
                    ? 'text-[#0509F9] bg-[#EEF1FF] font-semibold'
                    : 'hover:bg-slate-100 hover:text-slate-800'
                }`}
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>Reply</span>
              </button>

              {replies.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setCollapsedRepliesMap((prev) => ({
                      ...prev,
                      [comment.id]: !prev[comment.id],
                    }))
                  }
                  className="inline-flex items-center gap-1 py-1 px-2 rounded-lg text-[#0509F9] font-medium hover:bg-[#EEF1FF] transition-colors cursor-pointer"
                >
                  {isRepliesCollapsed ? (
                    <>
                      <ChevronDown className="w-3.5 h-3.5" />
                      <span>
                        View {replies.length} {replies.length === 1 ? 'reply' : 'replies'}
                      </span>
                    </>
                  ) : (
                    <>
                      <ChevronUp className="w-3.5 h-3.5" />
                      <span>Hide replies ({replies.length})</span>
                    </>
                  )}
                </button>
              )}
            </div>

            {/* Inline Reply Composer */}
            <CollapsePanel isOpen={isReplyBoxOpen}>
              <form
                onSubmit={(e) => void handleReplySubmit(comment.id, e)}
                className="mt-2.5 p-3 rounded-xl bg-[#F6F7FB] border border-slate-200 space-y-2.5"
              >
                <FormFeedbackBanner type="error" message={replyError} />
                <textarea
                  rows={2}
                  value={replyTexts[comment.id] || ''}
                  onChange={(e) => {
                    setReplyTexts((prev) => ({ ...prev, [comment.id]: e.target.value }));
                    if (replyError) setReplyError(null);
                  }}
                  placeholder={`Reply to ${comment.authorHandle}...`}
                  className="w-full p-2.5 rounded-lg bg-white border border-slate-200 text-xs sm:text-sm focus:outline-none focus:border-[#0509F9] resize-y"
                />
                {replyImages[comment.id] && (
                  <div className="relative inline-block rounded-lg overflow-hidden border border-slate-200 bg-white">
                    <img
                      src={replyImages[comment.id]}
                      alt="Reply preview"
                      className="max-h-36 object-cover"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setReplyImages((prev) => ({ ...prev, [comment.id]: undefined }))
                      }
                      aria-label="Remove reply image"
                      className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-slate-900/75 text-white flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
                <div className="flex items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-semibold text-[#0509F9] hover:bg-[#EEF1FF] cursor-pointer">
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>Add image</span>
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                      onChange={(e) => void handleSelectReplyImage(comment.id, e)}
                      className="hidden"
                    />
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveReplyCommentId(null)}
                      className="px-3 py-1.5 rounded-full border border-slate-200 bg-white text-xs font-semibold text-slate-600 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={submittingReplyId === comment.id}
                      className="inline-flex items-center gap-1 px-4 py-1.5 rounded-full bg-[#0509F9] text-white text-xs font-semibold hover:bg-[#0407d4] disabled:opacity-50 cursor-pointer"
                    >
                      <Send className="w-3 h-3" />
                      <span>{submittingReplyId === comment.id ? 'Sending...' : 'Reply'}</span>
                    </button>
                  </div>
                </div>
              </form>
            </CollapsePanel>

            {/* Nested Replies List */}
            {replies.length > 0 && !isRepliesCollapsed && (
              <div className="mt-3 pl-3 sm:pl-4 border-l-2 border-slate-200 space-y-3">
                {replies.map((reply) => {
                  const replyHandle = reply.authorHandle.replace(/^@+/, '');
                  const replyProfilePath = `/u/${encodeURIComponent(replyHandle)}`;
                  return (
                    <div key={reply.id} className="flex items-start gap-2.5">
                      <Link
                        to={replyProfilePath}
                        className={`w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 ${
                          reply.isOfficial
                            ? 'bg-[#0509F9] text-white'
                            : 'bg-slate-200 text-slate-800'
                        }`}
                      >
                        {reply.authorInitials}
                      </Link>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs">
                          <CornerDownRight className="w-3 h-3 text-slate-400 shrink-0" />
                          <Link
                            to={replyProfilePath}
                            className="font-semibold text-slate-900 hover:text-[#0509F9]"
                          >
                            {reply.authorName}
                          </Link>
                          {reply.isOfficial && (
                            <BadgeCheck className="w-3.5 h-3.5 text-[#0509F9] shrink-0" />
                          )}
                          <Link
                            to={replyProfilePath}
                            className="text-slate-500 hover:text-[#0509F9]"
                          >
                            {reply.authorHandle}
                          </Link>
                          <span className="text-slate-400">·</span>
                          <span className="text-slate-500">{reply.createdAt}</span>
                        </div>

                        {reply.content && (
                          <p className="text-xs sm:text-sm text-slate-700 leading-relaxed whitespace-pre-line break-words">
                            {renderInteractiveContent(reply.content)}
                          </p>
                        )}

                        {reply.mediaImage && (
                          <button
                            type="button"
                            onClick={() =>
                              openMediaViewer([
                                {
                                  type: 'image',
                                  url: reply.mediaImage,
                                  title: reply.authorName,
                                  caption: reply.content || 'Reply image attachment',
                                },
                              ])
                            }
                            className="mt-1 block rounded-lg overflow-hidden border border-slate-200 bg-slate-50 max-w-xs cursor-zoom-in"
                          >
                            <ImageWithFallback
                              src={reply.mediaImage}
                              alt="Reply attachment"
                              className="w-full max-h-48 object-cover"
                            />
                          </button>
                        )}

                        <div className="pt-0.5">
                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.9 }}
                            onClick={() => void toggleLikeReply(post.id, comment.id, reply.id)}
                            className={`inline-flex items-center gap-1 py-0.5 px-1.5 rounded-md text-[11px] transition-colors cursor-pointer ${
                              reply.isLiked
                                ? 'text-rose-600 bg-rose-50 font-semibold'
                                : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'
                            }`}
                          >
                            <Heart
                              className="w-3 h-3"
                              fill={reply.isLiked ? 'currentColor' : 'none'}
                            />
                            <span className="tabular-nums">{reply.likes}</span>
                          </motion.button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="max-w-2xl mx-auto space-y-4 sm:space-y-5">
      {/* Main Selected Post Card (X-style Individual Post View) */}
      <article className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4 overflow-hidden">
        {/* Post Author Row */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              to={profilePath}
              className={`w-11 h-11 rounded-full flex items-center justify-center text-sm font-bold shrink-0 hover:opacity-90 ${
                post.isOfficial ? 'bg-[#0509F9] text-white' : 'bg-[#0B1238] text-white'
              }`}
            >
              {post.authorInitials}
            </Link>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <Link
                  to={profilePath}
                  className="font-display font-bold text-base text-[#0B1238] hover:text-[#0509F9] truncate"
                >
                  {post.authorName}
                </Link>
                {post.isOfficial && (
                  <BadgeCheck className="w-4 h-4 text-[#0509F9] shrink-0" aria-label="Verified Account" />
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                <Link to={profilePath} className="hover:text-[#0509F9] truncate">
                  {post.authorHandle}
                </Link>
                <span>·</span>
                <span>{post.authorState}</span>
                <span>·</span>
                <span className="font-mono tabular-nums">Pulse {post.authorPulse.toLocaleString()}</span>
              </div>
            </div>
          </div>

          {canFollowAuthor && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              transition={SPRING_TACTILE}
              disabled={followPending}
              onClick={async () => {
                if (followPending) return;
                setFollowError(null);
                setFollowPending(true);
                try {
                  await toggleFollowByUsername(cleanUsername, {
                    targetUserId: hasValidAuthorUuid ? post.authorId : undefined,
                    onError: (message) => setFollowError(message),
                  });
                } finally {
                  setFollowPending(false);
                }
              }}
              className={`shrink-0 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60 ${
                isFollowingAuthor
                  ? 'bg-slate-100 text-slate-700 border border-slate-200 hover:bg-slate-200'
                  : 'bg-[#0509F9] text-white hover:bg-[#0407d4]'
              }`}
            >
              {isFollowingAuthor ? (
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
          )}
        </div>

        <FormFeedbackBanner type="error" message={followError} />

        {/* Full Post Text */}
        <p className="text-base sm:text-[17px] leading-relaxed text-slate-900 whitespace-pre-line break-words">
          {renderInteractiveContent(post.content)}
        </p>

        {/* Hashtag Chips */}
        {post.hashtags.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {post.hashtags.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => navigate(`/discover?tag=${encodeURIComponent(tag)}`)}
                className="px-2.5 py-1 rounded-full bg-[#EEF1FF] text-[#0509F9] text-xs font-medium hover:bg-[#dfe5ff] cursor-pointer"
              >
                {tag}
              </button>
            ))}
          </div>
        )}

        {/* Images */}
        {galleryImages.length > 0 && (
          <div className="rounded-2xl overflow-hidden border border-slate-200 bg-slate-100">
            {galleryImages.length === 1 ? (
              <button
                type="button"
                onClick={() =>
                  openMediaViewer(
                    galleryImages.map((url) => ({
                      type: 'image',
                      url,
                      caption: post.mediaCaption,
                      title: post.authorName,
                    })),
                    0
                  )
                }
                aria-label="View post image full-screen"
                className="block w-full cursor-zoom-in relative group"
              >
                <ImageWithFallback
                  src={galleryImages[0]}
                  alt={post.mediaCaption || post.content.slice(0, 60)}
                  className="w-full max-h-[460px] object-cover"
                />
                <span className="absolute bottom-3 right-3 w-8 h-8 rounded-full bg-slate-950/65 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                  <Maximize2 className="w-3.5 h-3.5" />
                </span>
              </button>
            ) : (
              <div className="grid grid-cols-2 gap-1 bg-white">
                {galleryImages.slice(0, 4).map((imgUrl, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() =>
                      openMediaViewer(
                        galleryImages.map((url) => ({
                          type: 'image',
                          url,
                          caption: post.mediaCaption,
                          title: post.authorName,
                        })),
                        idx
                      )
                    }
                    aria-label={`View post photo ${idx + 1} full-screen`}
                    className="aspect-[4/3] bg-slate-100 overflow-hidden cursor-zoom-in"
                  >
                    <ImageWithFallback
                      src={imgUrl}
                      alt={post.mediaCaption || `Post attachment ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
            {post.mediaCaption && (
              <p className="px-3.5 py-2 text-xs text-slate-500 bg-slate-50 border-t border-slate-100">
                {post.mediaCaption}
              </p>
            )}
          </div>
        )}

        {/* Uploaded Video Player */}
        {post.mediaVideoUrl && (
          <div className="rounded-2xl overflow-hidden border border-slate-200 bg-black relative">
            <video
              src={post.mediaVideoUrl}
              poster={post.mediaVideoThumbnail}
              controls
              playsInline
              className="w-full max-h-[460px]"
            />
            {post.mediaVideoName && (
              <p className="px-3.5 py-2 text-xs text-slate-300 bg-slate-900 border-t border-slate-800 truncate">
                {post.mediaVideoName}
              </p>
            )}
          </div>
        )}

        {/* Video Clip Preview Card */}
        {post.hasVideoPlaceholder && !post.mediaVideoUrl && (
          <button
            type="button"
            onClick={() =>
              openMediaViewer([
                {
                  type: 'video',
                  title: `${post.authorName} · Community Clip`,
                  caption: post.mediaCaption || post.content.slice(0, 90),
                  duration: post.videoDuration,
                },
              ])
            }
            className="w-full text-left rounded-2xl border border-slate-200 bg-[#0B1238] hover:bg-[#101A4F] text-white p-4 sm:p-5 flex items-center justify-between gap-3 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-11 h-11 rounded-full bg-[#0509F9] flex items-center justify-center shrink-0">
                <Play className="w-5 h-5 fill-white ml-0.5" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold truncate">Community Video Clip</p>
                <p className="text-xs text-slate-300 mt-0.5">
                  Tap to play preview · {post.videoDuration || '01:30'}
                </p>
              </div>
            </div>
            <Maximize2 className="w-4 h-4 text-slate-300 shrink-0" />
          </button>
        )}

        {/* Timestamp & Category Metadata */}
        <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>
            Posted {post.createdAt} · <strong className="text-slate-700">{post.category}</strong>
          </span>
          <div className="flex flex-wrap items-center gap-3 tabular-nums">
            <span>
              <strong className="text-slate-900">{post.likes}</strong> Likes
            </span>
            <span>
              <strong className="text-slate-900">{post.comments.length}</strong> Comments
            </span>
            <span>
              <strong className="text-slate-900">{post.reposts}</strong> Reposts
            </span>
            <span>
              <strong className="text-slate-900">{post.shares}</strong> Shares
            </span>
          </div>
        </div>

        {/* Engagement Actions Bar */}
        <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
          <motion.button
            type="button"
            whileTap={{ scale: 0.88 }}
            transition={SPRING_TACTILE}
            onClick={() => toggleLikePost(post.id)}
            className={`inline-flex items-center gap-1.5 py-1.5 px-2.5 rounded-lg transition-colors cursor-pointer ${
              post.isLiked
                ? 'text-rose-600 bg-rose-50 font-semibold'
                : 'hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Heart className="w-4 h-4" fill={post.isLiked ? 'currentColor' : 'none'} />
            <span className="tabular-nums">{post.likes}</span>
          </motion.button>

          <button
            type="button"
            onClick={() => commentInputRef.current?.focus()}
            className="inline-flex items-center gap-1.5 py-1.5 px-2.5 rounded-lg hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
          >
            <MessageCircle className="w-4 h-4" />
            <span className="tabular-nums">{post.comments.length}</span>
          </button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.88 }}
            transition={SPRING_TACTILE}
            onClick={() => toggleRepostPost(post.id)}
            className={`inline-flex items-center gap-1.5 py-1.5 px-2.5 rounded-lg transition-colors cursor-pointer ${
              post.isReposted
                ? 'text-[#0509F9] bg-[#0509F9]/10 font-semibold'
                : 'hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Repeat2 className="w-4 h-4" />
            <span className="tabular-nums">{post.reposts}</span>
          </motion.button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.88 }}
            transition={SPRING_TACTILE}
            onClick={() => toggleBookmarkPost(post.id)}
            aria-label="Bookmark post"
            className={`inline-flex items-center gap-1.5 py-1.5 px-2.5 rounded-lg transition-colors cursor-pointer ${
              post.isBookmarked
                ? 'text-[#0509F9] bg-[#0509F9]/10 font-semibold'
                : 'hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Bookmark className="w-4 h-4" fill={post.isBookmarked ? 'currentColor' : 'none'} />
          </motion.button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.9 }}
            onClick={() => void handleShare()}
            className="inline-flex items-center gap-1.5 py-1.5 px-2.5 rounded-lg hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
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
                <motion.span key="shares" className="tabular-nums">
                  {post.shares}
                </motion.span>
              )}
            </AnimatePresence>
          </motion.button>
        </div>
      </article>

      {/* Comment Composer + Dedicated Post Comments Section */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-100 space-y-3">
          <h2 className="font-display font-bold text-base text-[#0B1238]">
            Comments ({post.comments.length})
          </h2>

          <FormFeedbackBanner type="error" message={commentError} />

          <form onSubmit={(e) => void handleCommentSubmit(e)} className="space-y-3">
            <textarea
              ref={commentInputRef}
              rows={2}
              value={commentText}
              onChange={(e) => {
                setCommentText(e.target.value);
                if (commentError) setCommentError(null);
              }}
              placeholder="Write a comment..."
              className="w-full p-3 rounded-xl bg-[#F6F7FB] border border-slate-200 focus:bg-white focus:border-[#0509F9] focus:outline-none text-sm text-slate-900 placeholder:text-slate-400 resize-y"
            />

            {commentImage && (
              <div className="relative inline-block rounded-xl overflow-hidden border border-slate-200 bg-slate-50">
                <img
                  src={commentImage}
                  alt="Selected comment attachment preview"
                  className="max-h-48 object-cover"
                />
                <button
                  type="button"
                  onClick={() => setCommentImage(undefined)}
                  aria-label="Remove attached comment image"
                  className="absolute top-2 right-2 w-7 h-7 rounded-full bg-slate-900/75 text-white flex items-center justify-center hover:bg-slate-900 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            <input
              ref={commentImageInputRef}
              type="file"
              accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
              onChange={(e) => void handleSelectCommentImage(e)}
              className="hidden"
            />

            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => commentImageInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold text-[#0509F9] hover:bg-[#EEF1FF] transition-colors cursor-pointer"
              >
                <ImageIcon className="w-4 h-4" />
                <span>Add Photo</span>
              </button>

              <motion.button
                type="submit"
                whileTap={{ scale: 0.96 }}
                transition={SPRING_TACTILE}
                disabled={submittingComment || (!commentText.trim() && !commentImage)}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-[#0509F9] text-white text-xs sm:text-sm font-semibold hover:bg-[#0407d4] disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{submittingComment ? 'Posting...' : 'Comment'}</span>
              </motion.button>
            </div>
          </form>
        </div>

        {/* Dedicated Post Comments List */}
        {post.comments.length === 0 ? (
          <div className="p-8 text-center space-y-1.5">
            <MessageCircle className="w-7 h-7 text-slate-300 mx-auto" />
            <p className="text-sm font-medium text-slate-700">No comments yet</p>
            <p className="text-xs text-slate-500">
              Be the first to share a reply on this post.
            </p>
          </div>
        ) : (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.16, ease: EASE_SMOOTH }}
          >
            {post.comments.map((comment) => renderCommentItem(comment))}
          </motion.div>
        )}
      </section>
    </div>
  );
};
