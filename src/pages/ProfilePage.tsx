import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bookmark,
  Building2,
  Calendar,
  FileSearch,
  LogOut,
  MapPin,
  Settings,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { useSyntonia } from '../context/SyntoniaContext';
import { useProfilePictureViewer } from '../context/ProfilePictureViewerContext';
import { NIGERIAN_STATES } from '../utils/format';
import { PropertyCard } from '../components/properties/PropertyCard';
import { SocialPostCard } from '../components/community/SocialPostCard';
import {
  EASE_SMOOTH,
  FormFeedbackBanner,
  SPRING_TACTILE,
} from '../components/common/MotionPrimitives';
import { FieldError } from '../components/common/ValidationMessage';
import { validateFullName, validateTextRule } from '../utils/validation';
import { isSharedDemoAccount } from '../services/authService';

type ProfileTab = 'posts' | 'saved-posts' | 'saved-properties' | 'settings';

export const ProfilePage: React.FC = () => {
  const {
    user,
    isVerifiedAdmin,
    isDemoAuthenticated,
    partnerStatus,
    logoutDemo,
    updateProfile,
    posts,
    properties,
    savedPropertyIds,
    myPropertyRequests,
  } = useSyntonia();
  const { openProfilePictureViewer } = useProfilePictureViewer();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<ProfileTab>('posts');
  const [editName, setEditName] = useState(user.fullName);
  const [editBio, setEditBio] = useState(user.bio);
  const [editState, setEditState] = useState(user.state);
  const [editCity, setEditCity] = useState(user.city);
  const [savedNotice, setSavedNotice] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    fullName?: string;
    city?: string;
    bio?: string;
  }>({});
  const [avatarFailedUrl, setAvatarFailedUrl] = useState<string | null>(null);

  useEffect(() => {
    setEditName(user.fullName);
    setEditBio(user.bio);
    setEditState(user.state);
    setEditCity(user.city);
  }, [user.bio, user.city, user.fullName, user.state]);

  const userPosts = posts.filter(
    (p) =>
      p.authorId === 'current-user' ||
      p.authorId === user.id ||
      p.authorHandle.toLowerCase() === `@${user.username.toLowerCase()}`
  );
  const bookmarkedPosts = posts.filter((p) => p.isBookmarked);
  const savedProperties = properties.filter((p) => savedPropertyIds.includes(p.id));

  const initials = user.fullName
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavedNotice(false);
    setSettingsError(null);

    const nextErrors: { fullName?: string; city?: string; bio?: string } = {};
    const nameCheck = validateFullName(editName);
    if (!nameCheck.valid) nextErrors.fullName = nameCheck.error;

    const cityCheck = validateTextRule('locationText', editCity);
    if (!cityCheck.valid) nextErrors.city = cityCheck.error;

    const bioCheck = validateTextRule('profileBio', editBio);
    if (!bioCheck.valid) nextErrors.bio = bioCheck.error;

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setSavingSettings(true);
    try {
      await updateProfile({
        fullName: nameCheck.cleanedText || editName.trim(),
        bio: bioCheck.cleanedText ?? '',
        state: editState,
        city: cityCheck.cleanedText || editCity.trim(),
      });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2200);
    } catch (err: any) {
      setSettingsError(err?.message || 'Unable to save profile changes.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleTogglePreference = async (
    patch: Partial<Pick<typeof user, 'roommateSearchActive' | 'showLikedPostsPublicly'>>
  ) => {
    if (savingSettings) return;
    setSettingsError(null);
    setSavingSettings(true);
    try {
      await updateProfile(patch);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2200);
    } catch (err: any) {
      setSettingsError(err?.message || 'Unable to update privacy preference.');
    } finally {
      setSavingSettings(false);
    }
  };

  if (!isDemoAuthenticated) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-8 max-w-lg mx-auto text-center space-y-4">
        <h1 className="font-display font-bold text-xl text-slate-900">
          You are currently signed out
        </h1>
        <p className="text-sm text-slate-600">
          Sign in or register an account to view and manage your Syntonía profile.
        </p>
        <div className="flex justify-center gap-3">
          <Link
            to="/auth/login"
            className="px-5 py-2.5 rounded-full bg-[#0509F9] text-white text-sm font-semibold"
          >
            Log In
          </Link>
          <Link
            to="/auth"
            className="px-5 py-2.5 rounded-full border border-slate-200 text-slate-800 text-sm font-semibold"
          >
            Welcome Screen
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Profile Hero Card matching UI Reference */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="bg-gradient-to-b from-[#081066] via-[#0718A8] to-[#0509F9] text-white px-5 pt-6 pb-8 text-center relative">
          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            aria-label="Account settings"
            className="absolute top-4 right-4 w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center transition-colors cursor-pointer"
          >
            <Settings className="w-4 h-4 text-white" />
          </button>

          <button
            type="button"
            onClick={() => {
              openProfilePictureViewer({
                imageUrl:
                  user.avatarUrl && avatarFailedUrl !== user.avatarUrl
                    ? user.avatarUrl
                    : undefined,
                alt: user.fullName,
                ownerUserId: user.id,
                ownerUsername: user.username,
                isOwn: true,
                onAvatarUpdated: () => setAvatarFailedUrl(null),
                onAvatarRemoved: () => setAvatarFailedUrl(null),
              });
            }}
            aria-label={
              user.avatarUrl && avatarFailedUrl !== user.avatarUrl
                ? 'View profile picture'
                : 'Add profile picture'
            }
            className="w-20 h-20 rounded-full bg-white text-[#0B1238] border-4 border-white/80 mx-auto flex items-center justify-center font-display font-bold text-2xl shadow-md overflow-hidden cursor-pointer hover:opacity-95 transition-opacity"
          >
            {user.avatarUrl && avatarFailedUrl !== user.avatarUrl ? (
              <img
                src={user.avatarUrl}
                alt={user.fullName}
                onError={() => setAvatarFailedUrl(user.avatarUrl || null)}
                className="w-full h-full object-cover"
              />
            ) : (
              initials
            )}
          </button>

          <h1 className="mt-3 font-display font-bold text-xl sm:text-2xl">{user.fullName}</h1>
          <p className="text-xs text-blue-100">@{user.username}</p>
          {isSharedDemoAccount(user.email) && (
            <p className="mt-1 text-[11px] font-medium text-blue-100/90">
              Shared Demo Account · Investor Preview
            </p>
          )}

          {/* Elevated Pulse Pill matching UI reference */}
          <div className="mt-3.5 inline-block">
            <Link
              to="/pulse"
              className="inline-flex items-center gap-2.5 px-5 py-2 rounded-full bg-[#0B1238]/75 border border-amber-300/60 hover:border-amber-300 transition-colors shadow-sm"
            >
              <Zap className="w-4 h-4 text-amber-300 fill-amber-300" />
              <span className="font-display font-extrabold text-lg tabular-nums text-white">
                {user.pulseScore.toLocaleString()}
              </span>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-blue-200">
                Pulse
              </span>
            </Link>
          </div>
        </div>

        {/* Centered 3-Column Metrics + Bio + Edit Profile Button */}
        <div className="px-5 sm:px-8 py-5 space-y-5">
          <div className="grid grid-cols-3 text-center max-w-md mx-auto">
            <div>
              <p className="font-display font-bold text-lg text-slate-900 tabular-nums">
                {userPosts.length}
              </p>
              <p className="text-xs text-slate-500">Posts</p>
            </div>
            <div>
              <p className="font-display font-bold text-lg text-slate-900 tabular-nums">
                {user.followersCount}
              </p>
              <p className="text-xs text-slate-500">Followers</p>
            </div>
            <div>
              <p className="font-display font-bold text-lg text-slate-900 tabular-nums">
                {user.followingCount}
              </p>
              <p className="text-xs text-slate-500">Following</p>
            </div>
          </div>

          <div className="max-w-xl mx-auto text-center space-y-2">
            <p className="text-sm text-slate-700 leading-relaxed">{user.bio}</p>
            <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-[#0509F9]" />
                {user.city}, {user.state}
              </span>
              <span className="inline-flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-[#0509F9]" />
                Joined {user.joinedDate}
              </span>
              <span>
                Roommate Search: <strong>{user.roommateSearchActive ? 'Active' : 'Paused'}</strong>
              </span>
            </div>
            {user.interests && user.interests.length > 0 && (
              <div className="flex flex-wrap items-center justify-center gap-1.5 pt-2">
                {user.interests.map((interest) => (
                  <span
                    key={interest}
                    className="px-2.5 py-0.5 rounded-full bg-[#EEF1FF] text-[#0509F9] text-[11px] font-semibold"
                  >
                    {interest}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="max-w-md mx-auto flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className="flex-1 min-w-[140px] h-10 rounded-full border border-[#0509F9]/40 text-[#0509F9] text-sm font-semibold hover:bg-[#EEF1FF] transition-colors cursor-pointer"
            >
              Edit Profile
            </button>
            <Link
              to="/my-requests"
              className="inline-flex items-center justify-center gap-1.5 px-4 h-10 rounded-full bg-[#EEF1FF] text-[#0509F9] text-xs font-semibold hover:bg-[#dfe5ff] transition-colors"
            >
              <FileSearch className="w-3.5 h-3.5" />
              <span>My Requests ({myPropertyRequests.length})</span>
            </Link>
            <Link
              to={`/u/${user.username}`}
              className="inline-flex items-center justify-center px-4 h-10 rounded-full border border-slate-200 text-slate-700 text-xs font-semibold hover:border-[#0509F9] hover:text-[#0509F9] transition-colors"
            >
              Public View
            </Link>
          </div>
        </div>

        {/* Clean Underline Tabs matching UI reference */}
        <div className="border-t border-slate-100 px-4 flex items-center justify-around sm:justify-start sm:gap-8 overflow-x-auto">
          {[
            { id: 'posts', label: 'Posts' },
            { id: 'saved-posts', label: `Saved Posts (${bookmarkedPosts.length})` },
            { id: 'saved-properties', label: `Saved Properties (${savedProperties.length})` },
            { id: 'settings', label: 'Settings' },
          ].map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as ProfileTab)}
                className={`relative py-3 px-2 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'text-[#0509F9]'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                {tab.label}
                {isActive && (
                  <motion.span
                    layoutId="profile-tab-underline"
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
      <AnimatePresence mode="wait">
      {activeTab === 'posts' && (
        <motion.div
          key="tab-posts"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.16, ease: EASE_SMOOTH }}
          className="space-y-4"
        >
          {userPosts.length > 0 ? (
            userPosts.map((post) => <SocialPostCard key={post.id} post={post} />)
          ) : (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3">
              <p className="text-sm font-semibold text-slate-900">
                You have not published any posts yet
              </p>
              <Link
                to="/create"
                className="inline-block px-5 py-2 rounded-full bg-[#0509F9] text-white text-xs font-semibold"
              >
                Create First Post
              </Link>
            </div>
          )}
        </motion.div>
      )}

      {activeTab === 'saved-posts' && (
        <motion.div
          key="tab-saved-posts"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.16, ease: EASE_SMOOTH }}
          className="space-y-4"
        >
          {bookmarkedPosts.length > 0 ? (
            bookmarkedPosts.map((post) => <SocialPostCard key={post.id} post={post} />)
          ) : (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-2">
              <Bookmark className="w-7 h-7 text-slate-300 mx-auto" />
              <p className="text-sm font-semibold text-slate-900">No saved community posts</p>
              <p className="text-xs text-slate-500">
                Bookmark threads in Community to revisit them here.
              </p>
            </div>
          )}
        </motion.div>
      )}

      {activeTab === 'saved-properties' && (
        <motion.div
          key="tab-saved-props"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.16, ease: EASE_SMOOTH }}
        >
          {savedProperties.length > 0 ? (
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4 sm:gap-5">
              {savedProperties.map((prop) => (
                <PropertyCard key={prop.id} property={prop} />
              ))}
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-2">
              <Building2 className="w-7 h-7 text-slate-300 mx-auto" />
              <p className="text-sm font-semibold text-slate-900">No saved properties</p>
              <Link to="/properties" className="text-xs font-semibold text-[#0509F9] hover:underline">
                Browse Property Marketplace
              </Link>
            </div>
          )}
        </motion.div>
      )}

      {activeTab === 'settings' && (
        <motion.div
          key="tab-settings"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.16, ease: EASE_SMOOTH }}
          className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
        >
          <form
            onSubmit={handleSaveSettings}
            className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4 text-xs"
          >
            <h2 className="font-display font-bold text-lg text-slate-900">
              Profile & Privacy Settings
            </h2>

            <FormFeedbackBanner
              type={settingsError ? 'error' : 'success'}
              message={
                settingsError ||
                (savedNotice ? 'Profile details updated successfully.' : null)
              }
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Display Name</label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => {
                    setEditName(e.target.value);
                    if (fieldErrors.fullName) setFieldErrors((p) => ({ ...p, fullName: undefined }));
                  }}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
                />
                <FieldError message={fieldErrors.fullName} />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Email (Unique)</label>
                <input
                  type="email"
                  disabled
                  value={user.email}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-slate-50 text-slate-500 text-sm"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">State</label>
                <select
                  value={editState}
                  onChange={(e) => setEditState(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm"
                >
                  {NIGERIAN_STATES.map((st) => (
                    <option key={st} value={st}>{st}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">City / Neighbourhood</label>
                <input
                  type="text"
                  value={editCity}
                  onChange={(e) => {
                    setEditCity(e.target.value);
                    if (fieldErrors.city) setFieldErrors((p) => ({ ...p, city: undefined }));
                  }}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
                />
                <FieldError message={fieldErrors.city} />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Biography</label>
              <textarea
                rows={3}
                value={editBio}
                onChange={(e) => {
                  setEditBio(e.target.value);
                  if (fieldErrors.bio) setFieldErrors((p) => ({ ...p, bio: undefined }));
                }}
                className="w-full p-3 rounded-lg border border-slate-200 text-sm"
              />
              <FieldError message={fieldErrors.bio} />
            </div>

            <div className="space-y-2.5 pt-1">
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={savingSettings}
                  checked={user.roommateSearchActive}
                  onChange={(e) =>
                    void handleTogglePreference({ roommateSearchActive: e.target.checked })
                  }
                />
                <span>Display my active roommate search status on my profile</span>
              </label>
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={savingSettings}
                  checked={user.showLikedPostsPublicly}
                  onChange={(e) =>
                    void handleTogglePreference({ showLikedPostsPublicly: e.target.checked })
                  }
                />
                <span>Allow other members to view my liked posts</span>
              </label>
            </div>

            <motion.button
              type="submit"
              disabled={savingSettings}
              whileTap={{ scale: 0.96 }}
              transition={SPRING_TACTILE}
              className="px-5 h-10 rounded-full bg-[#0509F9] text-white text-xs font-semibold hover:bg-[#0407d4] disabled:opacity-50 transition-colors cursor-pointer"
            >
              {savingSettings ? 'Saving...' : 'Save Profile Changes'}
            </motion.button>
          </form>

          <aside className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 space-y-4 text-xs">
            <h3 className="font-display font-bold text-base text-slate-900">
              Account & Security Controls
            </h3>
            <p className="text-slate-600">
              Referral Code Recorded: <span className="font-mono font-semibold text-slate-900">{user.promoCodeUsed}</span>
            </p>
            <p className="text-slate-600">
              Partner Status: <span className="font-semibold text-[#0509F9]">{partnerStatus}</span>
            </p>

            <div className="space-y-2.5 pt-1">
              {isVerifiedAdmin && (
                <Link
                  to="/admin"
                  className="flex items-center justify-center gap-1.5 w-full text-center py-2.5 px-4 rounded-full bg-[#0B1238] font-semibold text-white hover:bg-slate-800"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>Open Admin Dashboard</span>
                </Link>
              )}
              {partnerStatus === 'Approved' ? (
                <Link
                  to="/partner-space"
                  className="block w-full text-center py-2.5 px-4 rounded-full bg-[#0509F9] font-semibold text-white hover:bg-[#0407d4]"
                >
                  Open Partner Space
                </Link>
              ) : (
                <Link
                  to="/partner"
                  className="block w-full text-center py-2.5 px-4 rounded-full border border-[#0509F9]/40 font-semibold text-[#0509F9] hover:bg-[#EEF1FF]"
                >
                  Become a Partner
                </Link>
              )}
              <Link
                to="/my-requests"
                className="block w-full text-center py-2.5 px-4 rounded-full border border-slate-200 font-semibold text-slate-800 hover:border-[#0509F9]"
              >
                My Property Requests
              </Link>
              <Link
                to="/auth"
                className="block w-full text-center py-2.5 px-4 rounded-full border border-slate-200 font-semibold text-slate-800 hover:border-[#0509F9]"
              >
                Preview Auth & Registration Screens
              </Link>
              <button
                type="button"
                onClick={async () => {
                  await logoutDemo();
                  navigate('/auth', { replace: true });
                }}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-full bg-slate-100 hover:bg-slate-200 active:scale-98 font-semibold text-slate-800 transition-all cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Log Out</span>
              </button>
            </div>
            <p className="text-[11px] text-slate-500 pt-2 border-t border-slate-100">
              Partner Space endpoints enforce approval checks on the server as well as the UI.
            </p>
          </aside>
        </motion.div>
      )}
      </AnimatePresence>
    </div>
  );
};
