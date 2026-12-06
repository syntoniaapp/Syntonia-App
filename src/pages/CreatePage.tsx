import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Briefcase,
  MessageSquarePlus,
  Send,
  ShieldAlert,
  Users,
  Video,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useSyntonia } from '../context/SyntoniaContext';
import { CommunityCategory } from '../types/syntonia';
import { FormFeedbackBanner, SPRING_TACTILE } from '../components/common/MotionPrimitives';

export const CreatePage: React.FC = () => {
  const { createPost } = useSyntonia();
  const navigate = useNavigate();

  const [content, setContent] = useState('');
  const [category, setCategory] = useState<Exclude<CommunityCategory, 'All'>>('Opportunities');
  const [hashtags, setHashtags] = useState('#Syntonia #Lagos');
  const [hasVideoPlaceholder, setHasVideoPlaceholder] = useState(false);
  const [publishedToast, setPublishedToast] = useState(false);

  const handlePublish = (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) return;
    const parsedTags = hashtags
      .split(/\s+/)
      .map((t) => (t ? (t.startsWith('#') ? t : `#${t}`) : ''))
      .filter(Boolean);

    createPost({
      content,
      category,
      hashtags: parsedTags,
      hasVideoPlaceholder,
    });
    setPublishedToast(true);
    setContent('');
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
              ? 'Post added to your demonstration feed! Opening Community...'
              : null
          }
        />

        <form onSubmit={handlePublish} className="space-y-4">
          <textarea
            rows={4}
            required
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Share a job opening, campus tip, housing experience, tech breakdown, or opinion..."
            className="w-full p-3.5 rounded-xl bg-[#F6F7FB] border border-slate-200 focus:bg-white focus:border-[#0509F9] focus:outline-none text-sm"
          />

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

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              transition={SPRING_TACTILE}
              onClick={() => setHasVideoPlaceholder((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold cursor-pointer ${
                hasVideoPlaceholder
                  ? 'border-[#0509F9] bg-[#0509F9]/10 text-[#0509F9]'
                  : 'border-slate-200 text-slate-600'
              }`}
            >
              <Video className="w-4 h-4" />
              <span>{hasVideoPlaceholder ? 'Video Clip Attached (Preview)' : 'Add Video Placeholder'}</span>
            </motion.button>

            <motion.button
              type="submit"
              whileTap={{ scale: 0.97 }}
              transition={SPRING_TACTILE}
              className="inline-flex items-center gap-2 px-5 h-10 rounded-xl bg-[#0509F9] text-white text-sm font-semibold hover:bg-[#0407d4] transition-colors cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>Publish Post</span>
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
