import React, { useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  CalendarClock,
  Clock,
  Hash,
  Image as ImageIcon,
  Loader2,
  Send,
  Smile,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import { useSyntonia } from '../../context/SyntoniaContext';
import {
  normalizeProfilePictureUrl,
  useProfilePictureViewer,
} from '../../context/ProfilePictureViewerContext';
import { SocialPost } from '../../types/syntonia';
import { VALIDATION_CONFIG } from '../../config/validationConfig';
import { validateTextRule } from '../../utils/validation';
import {
  processAndUploadImage,
  processAndUploadVideo,
} from '../../services/mediaService';
import {
  CollapsePanel,
  FormFeedbackBanner,
  SPRING_TACTILE,
} from '../common/MotionPrimitives';

const QUICK_HASHTAGS = [
  '#Syntonia',
  '#RentInNigeria',
  '#LagosOpportunities',
  '#NaijaCreators',
  '#KemiDews',
  '#Scholarships',
  '#DanToTechChallenge',
];

const QUICK_EMOJIS = [
  '😊',
  '🔥',
  '👏',
  '🎉',
  '🙌',
  '💡',
  '🚀',
  '🏠',
  '❤️',
  '✨',
  '👀',
  '💼',
  '🎓',
  '🍽️',
  '⚡',
  '😂',
];

function inferCategoryFromText(text: string, tags: string[]): SocialPost['category'] {
  const joined = `${text} ${tags.join(' ')}`.toLowerCase();
  if (joined.includes('rent') || joined.includes('apartment') || joined.includes('landlord')) {
    return 'Housing';
  }
  if (joined.includes('scholarship') || joined.includes('unilag') || joined.includes('kemidews') || joined.includes('student')) {
    return 'Education';
  }
  if (joined.includes('tech') || joined.includes('startup') || joined.includes('dantotech')) {
    return 'Technology';
  }
  if (joined.includes('creator') || joined.includes('music') || joined.includes('entertain')) {
    return 'Entertainment';
  }
  if (joined.includes('business') || joined.includes('entrepreneur')) {
    return 'Business';
  }
  return 'Opportunities';
}

function getMinDateTimeLocal(): string {
  const d = new Date(Date.now() + 60 * 1000);
  const offset = d.getTimezoneOffset();
  const local = new Date(d.getTime() - offset * 60 * 1000);
  return local.toISOString().slice(0, 16);
}

export const HomePostComposer: React.FC = () => {
  const {
    user,
    scheduledPosts,
    createPost,
    schedulePost,
    publishScheduledNow,
    cancelScheduledPost,
  } = useSyntonia();
  const { openProfilePictureViewer } = useProfilePictureViewer();

  const [avatarFailedUrl, setAvatarFailedUrl] = useState<string | null>(null);
  const [content, setContent] = useState('');
  const [imagePreviews, setImagePreviews] = useState<string[]>([]);
  const [imageNames, setImageNames] = useState<string[]>([]);
  const [videoPreviewUrl, setVideoPreviewUrl] = useState<string | null>(null);
  const [videoName, setVideoName] = useState<string>('');
  const [videoThumbnail, setVideoThumbnail] = useState<string | undefined>(undefined);
  const [videoDurationSec, setVideoDurationSec] = useState<number | undefined>(undefined);
  const [videoDurationLabel, setVideoDurationLabel] = useState<string | undefined>(undefined);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  const [showHashtagPicker, setShowHashtagPicker] = useState(false);
  const [customHashtagInput, setCustomHashtagInput] = useState('');
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showScheduler, setShowScheduler] = useState(false);
  const [scheduledFor, setScheduledFor] = useState('');
  const [publishing, setPublishing] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);

  const userInitials = useMemo(() => {
    const parts = user.fullName.trim().split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
    }
    return (parts[0] || 'SY').slice(0, 2).toUpperCase();
  }, [user.fullName]);

  const ownAvatarUrl = normalizeProfilePictureUrl(user.avatarUrl);
  const showOwnAvatarImage = Boolean(ownAvatarUrl && avatarFailedUrl !== ownAvatarUrl);

  const insertAtCursor = (snippet: string) => {
    const textarea = textareaRef.current;
    if (!textarea) {
      setContent((prev) => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}${snippet}`);
      return;
    }
    const start = textarea.selectionStart ?? content.length;
    const end = textarea.selectionEnd ?? content.length;
    const before = content.slice(0, start);
    const after = content.slice(end);
    const needsLeadingSpace =
      snippet.startsWith('#') && before.length > 0 && !/\s$/.test(before);
    const inserted = `${needsLeadingSpace ? ' ' : ''}${snippet}`;
    const nextValue = `${before}${inserted}${after}`;
    setContent(nextValue);

    requestAnimationFrame(() => {
      textarea.focus();
      const pos = start + inserted.length;
      textarea.setSelectionRange(pos, pos);
    });
  };

  const handleImageSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const maxImages = VALIDATION_CONFIG.media.socialImage.maxCount;
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    const remaining = maxImages - imagePreviews.length;
    if (remaining <= 0) {
      setErrorMessage(`You can attach up to ${maxImages} images per post.`);
      return;
    }

    setErrorMessage(null);
    setVideoPreviewUrl(null);
    setVideoName('');
    setVideoThumbnail(undefined);
    setVideoDurationSec(undefined);
    setVideoDurationLabel(undefined);

    const toUpload = files.slice(0, remaining);
    if (files.length > remaining) {
      setErrorMessage(`Only ${maxImages} images can be attached to a post.`);
    }

    setUploadingMedia(true);
    setUploadProgress(5);
    const uploadedUrls: string[] = [];
    const uploadedNames: string[] = [];

    for (let i = 0; i < toUpload.length; i += 1) {
      const file = toUpload[i];
      try {
        const res = await processAndUploadImage(file, 'social-image', (pct) => {
          const base = (i / toUpload.length) * 100;
          setUploadProgress(Math.min(100, Math.round(base + pct / toUpload.length)));
        });
        uploadedUrls.push(res.url);
        uploadedNames.push(file.name);
      } catch (err: any) {
        setErrorMessage(err?.message || `Could not upload ${file.name}.`);
      }
    }

    if (uploadedUrls.length > 0) {
      setImagePreviews((prev) => [...prev, ...uploadedUrls].slice(0, maxImages));
      setImageNames((prev) => [...prev, ...uploadedNames].slice(0, maxImages));
    }
    setUploadingMedia(false);
    setUploadProgress(0);
  };

  const handleVideoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMessage(null);
    setImagePreviews([]);
    setImageNames([]);
    setUploadingMedia(true);
    setUploadProgress(5);

    try {
      const uploaded = await processAndUploadVideo(file, setUploadProgress);
      setVideoPreviewUrl(uploaded.url);
      setVideoName(uploaded.fileName);
      setVideoThumbnail(uploaded.thumbnailDataUrl || undefined);
      setVideoDurationSec(uploaded.durationSec);
      setVideoDurationLabel(uploaded.durationLabel);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Unable to upload selected video.');
    } finally {
      setUploadingMedia(false);
      setUploadProgress(0);
    }
  };

  const handleAddCustomHashtag = () => {
    const raw = customHashtagInput.trim().replace(/\s+/g, '');
    if (!raw) return;
    const formatted = raw.startsWith('#') ? raw : `#${raw}`;
    insertAtCursor(`${formatted} `);
    setCustomHashtagInput('');
  };

  const clearMedia = () => {
    setImagePreviews([]);
    setImageNames([]);
    setVideoPreviewUrl(null);
    setVideoName('');
    setVideoThumbnail(undefined);
    setVideoDurationSec(undefined);
    setVideoDurationLabel(undefined);
  };

  const extractHashtags = (text: string): string[] => {
    const matches = text.match(/#[A-Za-z0-9_]+/g) || [];
    const unique = Array.from(new Set(matches));
    return unique.length > 0 ? unique : ['#Syntonia'];
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (uploadingMedia || publishing) return;
    setErrorMessage(null);
    setFeedback(null);

    const postCheck = validateTextRule('socialPost', content);
    if (!postCheck.valid) {
      setErrorMessage(postCheck.error || 'Post must contain at least 3 words.');
      return;
    }

    const cleanedContent = postCheck.cleanedText || content.trim();
    const hashtags = extractHashtags(cleanedContent);
    const category = inferCategoryFromText(cleanedContent, hashtags);

    if (showScheduler && scheduledFor) {
      const targetTime = new Date(scheduledFor).getTime();
      if (Number.isNaN(targetTime) || targetTime <= Date.now()) {
        setErrorMessage('Please select a future date and time to schedule your post.');
        return;
      }

      schedulePost({
        content: cleanedContent,
        category,
        hashtags,
        mediaImage: imagePreviews.length === 1 ? imagePreviews[0] : undefined,
        mediaImages: imagePreviews.length > 1 ? imagePreviews : undefined,
        mediaVideoUrl: videoPreviewUrl || undefined,
        mediaVideoName: videoName || undefined,
        mediaVideoThumbnail: videoThumbnail,
        mediaVideoDurationSec: videoDurationSec,
        videoDuration: videoDurationLabel,
        scheduledFor,
      });

      setFeedback(
        `Post scheduled for ${new Date(scheduledFor).toLocaleString(undefined, {
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        })}. It will publish automatically when due.`
      );
      setScheduledFor('');
      setShowScheduler(false);
    } else {
      setPublishing(true);
      const result = await createPost({
        content: cleanedContent,
        category,
        hashtags,
        mediaImage: imagePreviews.length === 1 ? imagePreviews[0] : undefined,
        mediaImages: imagePreviews.length > 1 ? imagePreviews : undefined,
        mediaVideoUrl: videoPreviewUrl || undefined,
        mediaVideoName: videoName || undefined,
        mediaVideoThumbnail: videoThumbnail,
        mediaVideoDurationSec: videoDurationSec,
        videoDuration: videoDurationLabel,
      });
      setPublishing(false);
      if (!result.ok) {
        setErrorMessage(result.error || 'Unable to publish post right now. Please try again.');
        return;
      }
      setFeedback('Your post is now live in the Community Feed below.');
    }

    setContent('');
    clearMedia();
    setShowHashtagPicker(false);
    setShowEmojiPicker(false);
    setTimeout(() => setFeedback(null), 4000);
  };

  const canSubmit = !uploadingMedia && !publishing && Boolean(content.trim() || imagePreviews.length > 0 || videoPreviewUrl);

  return (
    <section aria-labelledby="create-post-heading" className="space-y-3">
      <div className="flex items-center justify-between">
        <h2
          id="create-post-heading"
          className="font-display font-bold text-lg text-[#0B1238]"
        >
          Create a Post
        </h2>
        <span className="text-xs text-slate-500">Supports #hashtags & @mentions</span>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3.5 shadow-xs"
      >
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

          <div className="flex-1 min-w-0 space-y-3">
            <textarea
              ref={textareaRef}
              rows={3}
              value={content}
              onChange={(e) => {
                setContent(e.target.value);
                if (errorMessage) setErrorMessage(null);
              }}
              placeholder="What's happening?"
              aria-label="Create a Post"
              className="w-full p-3 rounded-xl bg-[#F6F7FB] border border-slate-200 focus:bg-white focus:border-[#0509F9] focus:outline-none text-sm sm:text-[15px] text-slate-900 placeholder:text-slate-400 resize-y min-h-[96px]"
            />

            {uploadingMedia && (
              <div className="rounded-xl border border-slate-200 bg-[#F6F7FB] px-3 py-2">
                <div className="flex items-center justify-between text-xs font-semibold text-[#0B1238]">
                  <span className="inline-flex items-center gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0509F9]" />
                    Uploading media...
                  </span>
                  <span>{uploadProgress}%</span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full rounded-full bg-[#0509F9] transition-all duration-150"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            )}

            {/* Media Preview (Images or Video) */}
            <CollapsePanel isOpen={Boolean(imagePreviews.length > 0 || videoPreviewUrl)}>
              <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-50">
                <button
                  type="button"
                  onClick={clearMedia}
                  aria-label="Remove attached media"
                  className="absolute top-2.5 right-2.5 z-10 w-8 h-8 rounded-full bg-slate-900/75 text-white flex items-center justify-center hover:bg-slate-900 active:scale-95 transition-all cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>

                {imagePreviews.length === 1 && (
                  <img
                    src={imagePreviews[0]}
                    alt={imageNames[0] || 'Selected upload preview'}
                    className="w-full max-h-72 object-cover"
                  />
                )}

                {imagePreviews.length > 1 && (
                  <div className="grid grid-cols-2 gap-1 bg-white">
                    {imagePreviews.map((url, idx) => (
                      <img
                        key={idx}
                        src={url}
                        alt={imageNames[idx] || `Selected upload ${idx + 1}`}
                        className="w-full h-36 object-cover"
                      />
                    ))}
                  </div>
                )}

                {videoPreviewUrl && (
                  <video
                    src={videoPreviewUrl}
                    poster={videoThumbnail}
                    controls
                    playsInline
                    className="w-full max-h-72 bg-black"
                  />
                )}

                <p className="px-3 py-2 text-xs text-slate-600 border-t border-slate-200 truncate">
                  Attached: {imageNames.length > 0 ? imageNames.join(', ') : videoName}
                </p>
              </div>
            </CollapsePanel>

            {/* Hashtag Picker Panel */}
            <CollapsePanel isOpen={showHashtagPicker}>
              <div className="p-3 rounded-xl bg-[#F6F7FB] border border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700">Add Hashtags</span>
                  <button
                    type="button"
                    onClick={() => setShowHashtagPicker(false)}
                    className="text-slate-400 hover:text-slate-700 cursor-pointer"
                    aria-label="Close hashtag picker"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_HASHTAGS.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => insertAtCursor(`${tag} `)}
                      className="px-2.5 py-1 rounded-full bg-[#EEF1FF] text-[#0509F9] text-xs font-semibold hover:bg-[#dfe5ff] active:scale-95 transition-all cursor-pointer"
                    >
                      {tag}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={customHashtagInput}
                    onChange={(e) => setCustomHashtagInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddCustomHashtag();
                      }
                    }}
                    placeholder="Type custom hashtag (e.g. Lagos)"
                    className="flex-1 h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-xs focus:outline-none focus:border-[#0509F9]"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomHashtag}
                    className="h-8 px-3 rounded-lg bg-[#0B1238] text-white text-xs font-semibold active:scale-95 transition-transform cursor-pointer"
                  >
                    Insert
                  </button>
                </div>
              </div>
            </CollapsePanel>

            {/* Emoji Selector Panel */}
            <CollapsePanel isOpen={showEmojiPicker}>
              <div className="p-3 rounded-xl bg-[#F6F7FB] border border-slate-200 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700">Pick an Emoji</span>
                  <button
                    type="button"
                    onClick={() => setShowEmojiPicker(false)}
                    className="text-slate-400 hover:text-slate-700 cursor-pointer"
                    aria-label="Close emoji selector"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_EMOJIS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => insertAtCursor(emoji)}
                      className="w-9 h-9 rounded-lg bg-white border border-slate-200 hover:border-[#0509F9] active:scale-90 text-base flex items-center justify-center cursor-pointer transition-all"
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>
            </CollapsePanel>

            {/* Schedule Post Panel */}
            <CollapsePanel isOpen={showScheduler}>
              <div className="p-3 rounded-xl bg-[#EEF1FF]/70 border border-[#0509F9]/20 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs text-[#0B1238] font-medium">
                  <CalendarClock className="w-4 h-4 text-[#0509F9] shrink-0" />
                  <label htmlFor="schedule-post-datetime">Schedule publish date & time:</label>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    id="schedule-post-datetime"
                    type="datetime-local"
                    min={getMinDateTimeLocal()}
                    value={scheduledFor}
                    onChange={(e) => setScheduledFor(e.target.value)}
                    className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 focus:outline-none focus:border-[#0509F9]"
                  />
                  {scheduledFor && (
                    <button
                      type="button"
                      onClick={() => setScheduledFor('')}
                      className="text-xs font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
            </CollapsePanel>

            {/* Hidden File Inputs */}
            <input
              ref={imageInputRef}
              type="file"
              accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
              multiple
              onChange={(e) => void handleImageSelect(e)}
              className="hidden"
            />
            <input
              ref={videoInputRef}
              type="file"
              accept=".mp4,.webm,video/mp4,video/webm"
              onChange={(e) => void handleVideoSelect(e)}
              className="hidden"
            />

            {/* Feedback & Errors */}
            <FormFeedbackBanner type="error" message={errorMessage} />
            <FormFeedbackBanner type="success" message={feedback} />

            {/* Composer Toolbar + Post Button */}
            <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1 sm:gap-1.5">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.9 }}
                  transition={SPRING_TACTILE}
                  onClick={() => imageInputRef.current?.click()}
                  title="Upload Image"
                  aria-label="Upload Image"
                  className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                    imagePreviews.length > 0
                      ? 'bg-[#EEF1FF] text-[#0509F9]'
                      : 'text-[#0509F9] hover:bg-[#EEF1FF]'
                  }`}
                >
                  <ImageIcon className="w-[18px] h-[18px]" />
                </motion.button>

                <motion.button
                  type="button"
                  whileTap={{ scale: 0.9 }}
                  transition={SPRING_TACTILE}
                  onClick={() => videoInputRef.current?.click()}
                  title="Upload Video"
                  aria-label="Upload Video"
                  className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                    videoPreviewUrl
                      ? 'bg-[#EEF1FF] text-[#0509F9]'
                      : 'text-[#0509F9] hover:bg-[#EEF1FF]'
                  }`}
                >
                  <Video className="w-[18px] h-[18px]" />
                </motion.button>

                <motion.button
                  type="button"
                  whileTap={{ scale: 0.9 }}
                  transition={SPRING_TACTILE}
                  onClick={() => {
                    setShowHashtagPicker((v) => !v);
                    setShowEmojiPicker(false);
                  }}
                  title="Add Hashtag"
                  aria-label="Add Hashtag"
                  className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                    showHashtagPicker
                      ? 'bg-[#0509F9] text-white'
                      : 'text-[#0509F9] hover:bg-[#EEF1FF]'
                  }`}
                >
                  <Hash className="w-[18px] h-[18px]" />
                </motion.button>

                <motion.button
                  type="button"
                  whileTap={{ scale: 0.9 }}
                  transition={SPRING_TACTILE}
                  onClick={() => {
                    setShowEmojiPicker((v) => !v);
                    setShowHashtagPicker(false);
                  }}
                  title="Add Emoji"
                  aria-label="Add Emoji"
                  className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                    showEmojiPicker
                      ? 'bg-[#0509F9] text-white'
                      : 'text-[#0509F9] hover:bg-[#EEF1FF]'
                  }`}
                >
                  <Smile className="w-[18px] h-[18px]" />
                </motion.button>

                <motion.button
                  type="button"
                  whileTap={{ scale: 0.9 }}
                  transition={SPRING_TACTILE}
                  onClick={() => setShowScheduler((v) => !v)}
                  title="Schedule Post"
                  aria-label="Schedule Post"
                  className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                    showScheduler || scheduledFor
                      ? 'bg-[#0509F9] text-white'
                      : 'text-[#0509F9] hover:bg-[#EEF1FF]'
                  }`}
                >
                  <CalendarClock className="w-[18px] h-[18px]" />
                </motion.button>
              </div>

              <motion.button
                type="submit"
                whileTap={{ scale: 0.96 }}
                transition={SPRING_TACTILE}
                disabled={!canSubmit}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-[#0509F9] text-white text-xs sm:text-sm font-semibold hover:bg-[#0407d4] disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer shadow-xs"
              >
                {publishing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                <span>
                  {publishing
                    ? 'Posting...'
                    : showScheduler && scheduledFor
                      ? 'Schedule Post'
                      : 'Post'}
                </span>
              </motion.button>
            </div>
          </div>
        </div>
      </form>

      {/* Scheduled Posts Queue (shown when user has scheduled posts) */}
      <CollapsePanel isOpen={scheduledPosts.length > 0}>
        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2.5">
          <p className="text-xs font-bold text-[#0B1238] flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-[#0509F9]" />
            <span>Scheduled Posts ({scheduledPosts.length})</span>
          </p>
          <div className="divide-y divide-slate-100">
            {scheduledPosts.map((item) => (
              <div key={item.id} className="py-2.5 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#0509F9]">
                    Scheduled for{' '}
                    {new Date(item.scheduledFor).toLocaleString(undefined, {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </p>
                  <p className="text-xs text-slate-700 mt-0.5 line-clamp-2">{item.content}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => publishScheduledNow(item.id)}
                    className="px-2.5 py-1 rounded-full bg-[#EEF1FF] text-[#0509F9] text-[11px] font-semibold hover:bg-[#dfe5ff] cursor-pointer"
                  >
                    Post Now
                  </button>
                  <button
                    type="button"
                    onClick={() => cancelScheduledPost(item.id)}
                    aria-label="Cancel scheduled post"
                    className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </CollapsePanel>
    </section>
  );
};
