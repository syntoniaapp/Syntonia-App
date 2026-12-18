import React, { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Briefcase,
  Image as ImageIcon,
  Loader2,
  MessageSquarePlus,
  Send,
  ShieldAlert,
  Users,
  Video,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useSyntonia } from '../context/SyntoniaContext';
import { CommunityCategory } from '../types/syntonia';
import { FormFeedbackBanner, SPRING_TACTILE } from '../components/common/MotionPrimitives';
import { FieldError } from '../components/common/ValidationMessage';
import { VALIDATION_CONFIG } from '../config/validationConfig';
import { validateTextRule } from '../utils/validation';
import { processAndUploadImage, processAndUploadVideo } from '../services/mediaService';

export const CreatePage: React.FC = () => {
  const { createPost } = useSyntonia();
  const navigate = useNavigate();

  const [content, setContent] = useState('');
  const [category, setCategory] = useState<Exclude<CommunityCategory, 'All'>>('Opportunities');
  const [hashtags, setHashtags] = useState('#Syntonia #Lagos');
  const [imageUrls, setImageUrls] = useState<string[]>([]);
  const [videoUrl, setVideoUrl] = useState<string | undefined>(undefined);
  const [videoName, setVideoName] = useState<string | undefined>(undefined);
  const [videoThumb, setVideoThumb] = useState<string | undefined>(undefined);
  const [videoDurationSec, setVideoDurationSec] = useState<number | undefined>(undefined);
  const [videoDurationLabel, setVideoDurationLabel] = useState<string | undefined>(undefined);
  const [uploading, setUploading] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [publishedToast, setPublishedToast] = useState(false);

  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);

  const handleSelectImages = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    const maxImages = VALIDATION_CONFIG.media.socialImage.maxCount;
    const remaining = maxImages - imageUrls.length;
    if (remaining <= 0) {
      setErrorMsg(`You can attach up to ${maxImages} images per post.`);
      return;
    }

    setErrorMsg('');
    setVideoUrl(undefined);
    setVideoName(undefined);
    setVideoThumb(undefined);
    setUploading(true);
    setUploadProgress(5);

    const toUpload = files.slice(0, remaining);
    const added: string[] = [];
    for (let i = 0; i < toUpload.length; i += 1) {
      try {
        const res = await processAndUploadImage(toUpload[i], 'social-image', (pct) => {
          const base = (i / toUpload.length) * 100;
          setUploadProgress(Math.min(100, Math.round(base + pct / toUpload.length)));
        });
        added.push(res.url);
      } catch (err: any) {
        setErrorMsg(err?.message || 'Unable to upload selected image.');
      }
    }
    if (added.length > 0) {
      setImageUrls((prev) => [...prev, ...added].slice(0, maxImages));
    }
    setUploading(false);
    setUploadProgress(0);
  };

  const handleSelectVideo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg('');
    setImageUrls([]);
    setUploading(true);
    setUploadProgress(5);

    try {
      const uploaded = await processAndUploadVideo(file, setUploadProgress);
      setVideoUrl(uploaded.url);
      setVideoName(uploaded.fileName);
      setVideoThumb(uploaded.thumbnailDataUrl || undefined);
      setVideoDurationSec(uploaded.durationSec);
      setVideoDurationLabel(uploaded.durationLabel);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to upload selected video.');
    } finally {
      setUploading(false);
      setUploadProgress(0);
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (uploading || publishing) return;
    setErrorMsg('');

    const postCheck = validateTextRule('socialPost', content);
    if (!postCheck.valid) {
      setErrorMsg(postCheck.error || 'Post must contain at least 3 words.');
      return;
    }

    const parsedTags = hashtags
      .split(/\s+/)
      .map((t) => (t ? (t.startsWith('#') ? t : `#${t}`) : ''))
      .filter(Boolean);

    setPublishing(true);
    const result = await createPost({
      content: postCheck.cleanedText || content.trim(),
      category,
      hashtags: parsedTags,
      mediaImage: imageUrls.length === 1 ? imageUrls[0] : undefined,
      mediaImages: imageUrls.length > 1 ? imageUrls : undefined,
      mediaVideoUrl: videoUrl,
      mediaVideoName: videoName,
      mediaVideoThumbnail: videoThumb,
      mediaVideoDurationSec: videoDurationSec,
      videoDuration: videoDurationLabel,
    });
    setPublishing(false);

    if (!result.ok) {
      setErrorMsg(result.error || 'Unable to publish post right now. Please try again.');
      return;
    }

    setPublishedToast(true);
    setContent('');
    setImageUrls([]);
    setVideoUrl(undefined);
    setVideoName(undefined);
    setVideoThumb(undefined);
    setTimeout(() => {
      navigate('/community');
    }, 650);
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="font-display font-bold text-2xl sm:text-3xl text-[#0B1238]">
          Create on Syntonía
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Publish a community post, launch a roommate search, report a tenancy issue, or apply as a property partner.
        </p>
      </div>

      {/* Primary Community Post Composer */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2 text-sm font-display font-bold text-slate-900">
          <MessageSquarePlus className="w-4 h-4 text-[#0509F9]" />
          <span>Publish a Community Post</span>
        </div>

        <FormFeedbackBanner
          type="success"
          message={
            publishedToast
              ? 'Your post is now live! Opening Community...'
              : null
          }
        />

        <form onSubmit={handlePublish} noValidate className="space-y-4">
          <div>
            <textarea
              rows={4}
              value={content}
              onChange={(e) => {
                setContent(e.target.value);
                if (errorMsg) setErrorMsg('');
              }}
              placeholder="Share a job opening, campus tip, housing experience, tech breakdown, or opinion..."
              className="w-full p-3.5 rounded-xl bg-[#F6F7FB] border border-slate-200 focus:bg-white focus:border-[#0509F9] focus:outline-none text-sm"
            />
            <FieldError message={errorMsg} />
          </div>

          {uploading && (
            <div className="rounded-xl border border-slate-200 bg-[#F6F7FB] px-3.5 py-2.5">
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

          {(imageUrls.length > 0 || videoUrl) && (
            <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-50">
              <button
                type="button"
                onClick={() => {
                  setImageUrls([]);
                  setVideoUrl(undefined);
                  setVideoName(undefined);
                  setVideoThumb(undefined);
                }}
                aria-label="Remove attached media"
                className="absolute top-2.5 right-2.5 z-10 w-8 h-8 rounded-full bg-slate-900/75 text-white flex items-center justify-center hover:bg-slate-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
              {imageUrls.length > 0 && (
                <div className={`grid gap-1 ${imageUrls.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
                  {imageUrls.map((url, idx) => (
                    <img key={idx} src={url} alt={`Post media ${idx + 1}`} className="w-full max-h-56 object-cover" />
                  ))}
                </div>
              )}
              {videoUrl && (
                <video
                  src={videoUrl}
                  poster={videoThumb}
                  controls
                  playsInline
                  className="w-full max-h-64 bg-black"
                />
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Topic Category</label>
              <select
                value={category}
                onChange={(e) =>
                  setCategory(e.target.value as Exclude<CommunityCategory, 'All'>)
                }
                className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm"
              >
                {[
                  'Opportunities',
                  'Education',
                  'Housing',
                  'Technology',
                  'Business',
                  'Entertainment',
                  'News & Gists',
                ].map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Hashtags</label>
              <input
                type="text"
                value={hashtags}
                onChange={(e) => setHashtags(e.target.value)}
                placeholder="#Syntonia #Opportunities"
                className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
              />
            </div>
          </div>

          <input
            ref={imageInputRef}
            type="file"
            accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
            multiple
            className="hidden"
            onChange={(e) => void handleSelectImages(e)}
          />
          <input
            ref={videoInputRef}
            type="file"
            accept=".mp4,.webm,video/mp4,video/webm"
            className="hidden"
            onChange={(e) => void handleSelectVideo(e)}
          />

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <div className="flex flex-wrap items-center gap-2">
              <motion.button
                type="button"
                disabled={uploading}
                whileTap={{ scale: 0.96 }}
                transition={SPRING_TACTILE}
                onClick={() => imageInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:border-[#0509F9] hover:text-[#0509F9] disabled:opacity-50 cursor-pointer"
              >
                <ImageIcon className="w-4 h-4" />
                <span>Add Photos</span>
              </motion.button>

              <motion.button
                type="button"
                disabled={uploading}
                whileTap={{ scale: 0.96 }}
                transition={SPRING_TACTILE}
                onClick={() => videoInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:border-[#0509F9] hover:text-[#0509F9] disabled:opacity-50 cursor-pointer"
              >
                <Video className="w-4 h-4" />
                <span>Upload Video</span>
              </motion.button>
            </div>

            <motion.button
              type="submit"
              disabled={uploading || publishing}
              whileTap={{ scale: 0.97 }}
              transition={SPRING_TACTILE}
              className="inline-flex items-center gap-2 px-5 h-10 rounded-xl bg-[#0509F9] text-white text-sm font-semibold hover:bg-[#0407d4] disabled:opacity-50 transition-colors cursor-pointer"
            >
              {publishing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              <span>{publishing ? 'Publishing...' : 'Publish Post'}</span>
            </motion.button>
          </div>
        </form>
      </section>

      {/* Secondary Creation Actions */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <motion.div whileHover={{ y: -2 }} whileTap={{ scale: 0.985 }} transition={SPRING_TACTILE}>
          <Link
            to="/roommates"
            className="block h-full bg-white border border-slate-200 rounded-xl p-4 hover:border-[#0509F9] transition-colors space-y-1.5"
          >
            <Users className="w-5 h-5 text-[#0509F9]" />
            <p className="font-display font-semibold text-sm text-slate-900">Find a Roommate</p>
            <p className="text-xs text-slate-500">Create a roommate search profile with budget & lifestyle preferences.</p>
          </Link>
        </motion.div>

        <motion.div whileHover={{ y: -2 }} whileTap={{ scale: 0.985 }} transition={SPRING_TACTILE}>
          <Link
            to="/advocacy"
            className="block h-full bg-white border border-slate-200 rounded-xl p-4 hover:border-[#0509F9] transition-colors space-y-1.5"
          >
            <ShieldAlert className="w-5 h-5 text-[#0509F9]" />
            <p className="font-display font-semibold text-sm text-slate-900">Report Tenancy Issue</p>
            <p className="text-xs text-slate-500">Submit a maintenance, utility, or landlord complaint for review.</p>
          </Link>
        </motion.div>

        <motion.div whileHover={{ y: -2 }} whileTap={{ scale: 0.985 }} transition={SPRING_TACTILE}>
          <Link
            to="/partner"
            className="block h-full bg-white border border-slate-200 rounded-xl p-4 hover:border-[#0509F9] transition-colors space-y-1.5"
          >
            <Briefcase className="w-5 h-5 text-[#0509F9]" />
            <p className="font-display font-semibold text-sm text-slate-900">List a Property</p>
            <p className="text-xs text-slate-500">Access Partner Portal (requires approved partner verification).</p>
          </Link>
        </motion.div>
      </div>
    </div>
  );
};
