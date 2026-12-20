import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  CheckCircle2,
  Flag,
  MapPin,
  MessageSquare,
  Search,
  Sparkles,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useSyntonia } from '../context/SyntoniaContext';
import { RoommateProfile } from '../types/syntonia';
import { formatNaira, NIGERIAN_STATES } from '../utils/format';
import {
  AnimatedModal,
  EASE_SMOOTH,
  FormFeedbackBanner,
  SPRING_TACTILE,
} from '../components/common/MotionPrimitives';
import {
  sanitizeNumericInput,
  validateNumberRule,
  validateTextRule,
} from '../utils/validation';
import { FieldError } from '../components/common/ValidationMessage';

export const RoommatesPage: React.FC = () => {
  const {
    user,
    roommates,
    toggleRoommateInterest,
    addRoommateProfile,
    startOrOpenThread,
  } = useSyntonia();
  const navigate = useNavigate();

  const [locationQuery, setLocationQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | 'Student' | 'Working Professional'>('All');
  const [genderFilter, setGenderFilter] = useState<'All' | 'Male' | 'Female'>('All');
  const [maxBudget, setMaxBudget] = useState('');
  const [hasPlaceFilter, setHasPlaceFilter] = useState<'all' | 'has-place' | 'searching'>('all');

  const [selectedProfile, setSelectedProfile] = useState<RoommateProfile | null>(null);
  const [reportedIds, setReportedIds] = useState<string[]>([]);
  const [showCreateModal, setShowCreateModal] = useState(false);

  const [createError, setCreateError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{
    age?: string;
    preferredLocation?: string;
    occupationOrSchool?: string;
    budget?: string;
    bio?: string;
    expectations?: string;
  }>({});

  const [formState, setFormState] = useState({
    age: '24',
    gender: 'Female' as 'Female' | 'Male',
    preferredLocation: 'Yaba / Surulere',
    state: user.state || 'Lagos',
    preferredAccommodationType: '2-Bedroom Flat',
    hasAccommodation: false,
    budgetMinNaira: '600000',
    budgetMaxNaira: '1000000',
    sharingCount: 1,
    preferredAgeRange: '21–28',
    genderPreference: 'Any Gender' as RoommateProfile['genderPreference'],
    status: 'Working Professional' as RoommateProfile['status'],
    occupationOrSchool: '',
    cleanliness: 'Very Tidy' as RoommateProfile['cleanliness'],
    smoking: 'Non-Smoker' as RoommateProfile['smoking'],
    sleepingHabits: 'Flexible' as RoommateProfile['sleepingHabits'],
    schedule: 'Standard weekday work/study hours',
    bio: '',
    expectations: '',
  });

  const clearFieldError = (key: keyof typeof fieldErrors) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
    if (createError) setCreateError(null);
  };

  const filteredRoommates = useMemo(() => {
    const q = locationQuery.trim().toLowerCase();
    const maxNum = maxBudget ? Number(maxBudget) : null;

    return roommates.filter((rm) => {
      if (reportedIds.includes(rm.id)) return false;
      if (statusFilter !== 'All' && rm.status !== statusFilter) return false;
      if (genderFilter !== 'All' && rm.gender !== genderFilter) return false;
      if (hasPlaceFilter === 'has-place' && !rm.hasAccommodation) return false;
      if (hasPlaceFilter === 'searching' && rm.hasAccommodation) return false;
      if (maxNum && !Number.isNaN(maxNum) && rm.budgetMinNaira > maxNum) return false;
      if (q) {
        const hay = `${rm.preferredLocation} ${rm.state} ${rm.occupationOrSchool} ${rm.lifestyleTags.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [genderFilter, hasPlaceFilter, locationQuery, maxBudget, reportedIds, roommates, statusFilter]);

  const handleOpenChat = async (rm: RoommateProfile) => {
    setActionError(null);
    try {
      const conversationId = await startOrOpenThread({
        targetUserId: rm.userId,
        roommateProfileId: rm.id,
        name: rm.name,
        handle: rm.handle,
        initials: rm.initials,
        contextLabel: `Roommate Match · ${rm.preferredLocation}`,
      });
      navigate(`/messages?thread=${encodeURIComponent(conversationId)}`, {
        state: { openConversationId: conversationId },
      });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to start chat right now.');
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);

    const nextErrors: typeof fieldErrors = {};

    const ageCheck = validateNumberRule('roommateAge', formState.age);
    if (!ageCheck.valid) {
      nextErrors.age = ageCheck.error;
    }

    const locCheck = validateTextRule('locationText', formState.preferredLocation);
    if (!locCheck.valid) {
      nextErrors.preferredLocation = 'Enter your preferred area or neighbourhood.';
    }

    const occCheck = validateTextRule('locationText', formState.occupationOrSchool);
    if (!occCheck.valid) {
      nextErrors.occupationOrSchool = 'Enter your occupation or school.';
    }

    const minCheck = validateNumberRule('budget', formState.budgetMinNaira, {
      customLabel: 'Minimum budget',
    });
    const maxCheck = validateNumberRule('budget', formState.budgetMaxNaira, {
      customLabel: 'Maximum budget',
    });
    if (!minCheck.valid) {
      nextErrors.budget = minCheck.error;
    } else if (!maxCheck.valid) {
      nextErrors.budget = maxCheck.error;
    } else if ((minCheck.value ?? 0) > (maxCheck.value ?? 0)) {
      nextErrors.budget = 'Minimum budget cannot exceed maximum budget.';
    }

    const bioCheck = validateTextRule('roommateDescription', formState.bio);
    if (!bioCheck.valid) {
      nextErrors.bio = bioCheck.error;
    }

    const expCheck = validateTextRule('roommateExpectations', formState.expectations);
    if (!expCheck.valid) {
      nextErrors.expectations = expCheck.error;
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    const ageNum = ageCheck.value ?? 24;
    const minNum = minCheck.value ?? 0;
    const maxNum = maxCheck.value ?? 0;

    setSubmitting(true);
    try {
      await addRoommateProfile({
        name: user.fullName,
        handle: `@${user.username}`,
        age: ageNum,
        gender: formState.gender,
        status: formState.status,
        occupationOrSchool: occCheck.cleanedText || formState.occupationOrSchool.trim(),
        state: formState.state,
        preferredLocation: locCheck.cleanedText || formState.preferredLocation.trim(),
        preferredAccommodationType: formState.preferredAccommodationType,
        hasAccommodation: formState.hasAccommodation,
        budgetMinNaira: minNum,
        budgetMaxNaira: maxNum,
        sharingCount: Number(formState.sharingCount),
        preferredAgeRange: formState.preferredAgeRange,
        genderPreference: formState.genderPreference,
        cleanliness: formState.cleanliness,
        smoking: formState.smoking,
        sleepingHabits: formState.sleepingHabits,
        schedule: formState.schedule,
        lifestyleTags: [formState.smoking, formState.cleanliness, formState.sleepingHabits],
        bio: bioCheck.cleanedText || formState.bio.trim(),
        expectations:
          expCheck.cleanedText || 'Clean shared spaces and transparent bill splitting.',
      });
      setShowCreateModal(false);
    } catch (err) {
      setCreateError(
        err instanceof Error
          ? err.message
          : 'Could not publish roommate profile. Check your entries.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Hero Banner matching UI Reference ("Find Your Perfect Roommate") */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 flex flex-col md:flex-row items-center justify-between gap-6">
        <div className="flex items-center gap-5">
          <div className="w-20 h-20 rounded-full bg-[#EEF1FF] border border-[#0509F9]/20 flex items-center justify-center shrink-0">
            <Users className="w-9 h-9 text-[#0509F9]" />
          </div>
          <div className="space-y-1.5">
            <h1 className="font-display font-bold text-2xl sm:text-3xl text-[#0B1238]">
              Find Your Perfect Roommate
            </h1>
            <p className="text-sm text-slate-600">
              Share your space or find someone compatible based on budget, location, and daily habits.
            </p>
            <div className="pt-2 flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-slate-500 mr-1">Popular Preferences:</span>
              <button
                type="button"
                onClick={() => setLocationQuery(locationQuery === 'Lagos' ? '' : 'Lagos')}
                className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
                  locationQuery === 'Lagos'
                    ? 'bg-[#0509F9] text-white'
                    : 'bg-[#EEF1FF] text-[#0509F9]'
                }`}
              >
                Lagos
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter(statusFilter === 'Student' ? 'All' : 'Student')}
                className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
                  statusFilter === 'Student'
                    ? 'bg-[#0509F9] text-white'
                    : 'bg-[#EEF1FF] text-[#0509F9]'
                }`}
              >
                Student
              </button>
              <button
                type="button"
                onClick={() =>
                  setStatusFilter(statusFilter === 'Working Professional' ? 'All' : 'Working Professional')
                }
                className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
                  statusFilter === 'Working Professional'
                    ? 'bg-[#0509F9] text-white'
                    : 'bg-[#EEF1FF] text-[#0509F9]'
                }`}
              >
                Young Professional
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row md:flex-col gap-2.5 w-full md:w-auto shrink-0">
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            transition={SPRING_TACTILE}
            onClick={() => setShowCreateModal(true)}
            className="h-11 px-6 rounded-full bg-[#0509F9] text-white text-sm font-semibold hover:bg-[#0407d4] transition-colors cursor-pointer whitespace-nowrap"
          >
            I’m Looking for a Roommate
          </motion.button>
          <a
            href="#roommate-directory"
            className="h-10 px-6 rounded-full border border-[#0509F9]/40 text-[#0509F9] text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-[#EEF1FF] transition-colors whitespace-nowrap"
          >
            <span>Browse Roommates</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </a>
        </div>
      </section>

      {/* Filters */}
      <section
        id="roommate-directory"
        className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3"
      >
        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
            Preferred Location
          </label>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={locationQuery}
              onChange={(e) => setLocationQuery(e.target.value)}
              placeholder="Yaba, Lekki, Utako..."
              className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#0509F9]"
            />
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
            Occupation / Status
          </label>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
            className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#0509F9]"
          >
            <option value="All">Students & Professionals</option>
            <option value="Working Professional">Working Professional</option>
            <option value="Student">Student</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">Gender</label>
          <select
            value={genderFilter}
            onChange={(e) => setGenderFilter(e.target.value as typeof genderFilter)}
            className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#0509F9]"
          >
            <option value="All">Any Gender</option>
            <option value="Female">Female</option>
            <option value="Male">Male</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
            Accommodation Status
          </label>
          <select
            value={hasPlaceFilter}
            onChange={(e) => setHasPlaceFilter(e.target.value as typeof hasPlaceFilter)}
            className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#0509F9]"
          >
            <option value="all">Both Options</option>
            <option value="has-place">Already Has Apartment</option>
            <option value="searching">Searching Together</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
            Max Annual Share (₦)
          </label>
          <input
            type="text"
            inputMode="numeric"
            value={maxBudget}
            onChange={(e) => setMaxBudget(sanitizeNumericInput(e.target.value))}
            placeholder="e.g. 1200000"
            className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm tabular-nums focus:outline-none focus:border-[#0509F9]"
          />
        </div>
      </section>

      <FormFeedbackBanner type="error" message={actionError} />

      {/* Roommate Profile Cards */}
      {filteredRoommates.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-2">
          <Users className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="font-display font-semibold text-base text-slate-900">
            No roommate profiles match your filters
          </p>
          <p className="text-xs text-slate-500">
            Adjust your budget, location, or preferences, or publish your own roommate profile.
          </p>
        </div>
      ) : (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {filteredRoommates.map((rm, idx) => (
          <motion.article
            key={rm.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: 0.22,
              delay: Math.min(idx * 0.03, 0.16),
              ease: EASE_SMOOTH,
            }}
            whileHover={{ y: -2 }}
            className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-4 hover:border-[#0509F9]/40 transition-colors"
          >
            <div>
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-full bg-[#0B1238] text-white flex items-center justify-center text-sm font-bold shrink-0">
                    {rm.initials}
                  </div>
                  <div>
                    <h2 className="font-display font-bold text-base text-slate-900">
                      {rm.name} · {rm.age}
                    </h2>
                    <p className="text-xs text-slate-500">
                      {rm.status} · {rm.occupationOrSchool}
                    </p>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0509F9] tabular-nums">
                    <Sparkles className="w-3.5 h-3.5" />
                    {rm.compatibilityScore}% Match
                  </span>
                  <p className="text-[11px] text-slate-500 font-mono">Pulse {rm.pulseScore}</p>
                </div>
              </div>

              <div className="mt-3.5 grid grid-cols-2 gap-2.5 text-xs bg-[#F6F7FB] border border-slate-200 rounded-xl p-3">
                <div>
                  <span className="text-slate-500 flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-[#0509F9]" /> Preferred Area
                  </span>
                  <p className="font-semibold text-slate-900 mt-0.5">{rm.preferredLocation}</p>
                </div>
                <div>
                  <span className="text-slate-500">Annual Budget Share</span>
                  <p className="font-semibold text-[#0509F9] mt-0.5 tabular-nums">
                    {formatNaira(rm.budgetMinNaira)} – {formatNaira(rm.budgetMaxNaira)}
                  </p>
                </div>
              </div>

              <p className="mt-3 text-xs text-slate-600 leading-relaxed line-clamp-2">{rm.bio}</p>

              <p className="mt-2.5 text-xs text-slate-500">
                {rm.hasAccommodation ? 'Already has accommodation' : 'Searching together'} ·{' '}
                {rm.cleanliness} · {rm.smoking} · {rm.sleepingHabits}
              </p>
            </div>

            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedProfile(rm)}
                  className="px-3.5 py-2 rounded-full border border-slate-200 text-xs font-semibold text-slate-700 hover:border-[#0509F9] hover:text-[#0509F9] active:scale-95 transition-all cursor-pointer"
                >
                  View Profile
                </button>
                <button
                  type="button"
                  onClick={() => void handleOpenChat(rm)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-slate-200 text-xs font-semibold text-slate-700 hover:border-[#0509F9] active:scale-95 transition-all cursor-pointer"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Message</span>
                </button>
              </div>

              <motion.button
                type="button"
                whileTap={{ scale: 0.94 }}
                transition={SPRING_TACTILE}
                onClick={async () => {
                  setActionError(null);
                  try {
                    await toggleRoommateInterest(rm.id);
                  } catch (err) {
                    setActionError(
                      err instanceof Error ? err.message : 'Unable to update roommate interest.'
                    );
                  }
                }}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                  rm.interestSent
                    ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                    : 'bg-[#0509F9] text-white hover:bg-[#0407d4]'
                }`}
              >
                <AnimatePresence mode="wait" initial={false}>
                  {rm.interestSent ? (
                    <motion.span
                      key="sent"
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.9 }}
                      transition={{ duration: 0.14 }}
                      className="inline-flex items-center gap-1.5"
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      <span>Interest Sent</span>
                    </motion.span>
                  ) : (
                    <motion.span
                      key="express"
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.9 }}
                      transition={{ duration: 0.14 }}
                      className="inline-flex items-center gap-1.5"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Express Interest</span>
                    </motion.span>
                  )}
                </AnimatePresence>
              </motion.button>
            </div>
          </motion.article>
        ))}
      </div>
      )}

      {/* Roommate Detail Modal */}
      <AnimatedModal
        isOpen={Boolean(selectedProfile)}
        onClose={() => setSelectedProfile(null)}
        ariaLabelledBy="roommate-detail-title"
        maxWidthClass="max-w-lg"
        panelClassName="p-6 space-y-4 max-h-[90vh] overflow-y-auto"
      >
        {selectedProfile && (
          <>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="roommate-detail-title" className="font-display font-bold text-xl text-slate-900">
                  {selectedProfile.name} ({selectedProfile.age})
                </h2>
                <p className="text-xs text-slate-500">
                  {selectedProfile.handle} · {selectedProfile.occupationOrSchool}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedProfile(null)}
                aria-label="Close profile modal"
                className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs text-slate-700">
              <div className="p-3.5 rounded-xl bg-[#F6F7FB] border border-slate-200 space-y-1.5">
                <p><strong>Location:</strong> {selectedProfile.preferredLocation}, {selectedProfile.state}</p>
                <p><strong>Target Space:</strong> {selectedProfile.preferredAccommodationType} (Sharing with {selectedProfile.sharingCount})</p>
                <p><strong>Preferred Age / Gender:</strong> {selectedProfile.preferredAgeRange} · {selectedProfile.genderPreference}</p>
                <p><strong>Schedule:</strong> {selectedProfile.schedule}</p>
              </div>

              <div>
                <p className="font-semibold text-slate-900 mb-1">About</p>
                <p className="leading-relaxed">{selectedProfile.bio}</p>
              </div>

              <div>
                <p className="font-semibold text-slate-900 mb-1">Roommate Expectations</p>
                <p className="leading-relaxed">{selectedProfile.expectations}</p>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  setReportedIds((prev) => [...prev, selectedProfile.id]);
                  setSelectedProfile(null);
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-700 hover:underline cursor-pointer"
              >
                <Flag className="w-3.5 h-3.5" />
                <span>Block & Report Profile</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  void handleOpenChat(selectedProfile);
                  setSelectedProfile(null);
                }}
                className="px-4 py-2 rounded-full bg-[#0509F9] text-white text-xs font-semibold active:scale-95 transition-transform cursor-pointer"
              >
                Initiate Chat
              </button>
            </div>
          </>
        )}
      </AnimatedModal>

      {/* Create Roommate Profile Modal */}
      <AnimatedModal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        ariaLabelledBy="roommate-create-title"
        maxWidthClass="max-w-xl"
        panelClassName="p-6 max-h-[90vh] overflow-y-auto"
      >
        <form onSubmit={handleCreateSubmit} noValidate className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 id="roommate-create-title" className="font-display font-bold text-lg text-slate-900">
              Create Roommate Search Profile
            </h2>
            <button
              type="button"
              onClick={() => setShowCreateModal(false)}
              className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <FormFeedbackBanner type="error" message={createError} />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Your Age *</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={formState.age}
                  onChange={(e) => {
                    setFormState({ ...formState, age: sanitizeNumericInput(e.target.value) });
                    clearFieldError('age');
                  }}
                  className={`w-full h-9 px-3 rounded-lg border ${
                    fieldErrors.age ? 'border-rose-400' : 'border-slate-200'
                  }`}
                />
                <FieldError message={fieldErrors.age} />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Gender</label>
                <select
                  value={formState.gender}
                  onChange={(e) =>
                    setFormState({ ...formState, gender: e.target.value as 'Female' | 'Male' })
                  }
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white"
                >
                  <option value="Female">Female</option>
                  <option value="Male">Male</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">State</label>
                <select
                  value={formState.state}
                  onChange={(e) => setFormState({ ...formState, state: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white"
                >
                  {NIGERIAN_STATES.map((st) => (
                    <option key={st} value={st}>{st}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Preferred Area *</label>
                <input
                  type="text"
                  value={formState.preferredLocation}
                  onChange={(e) => {
                    setFormState({ ...formState, preferredLocation: e.target.value });
                    clearFieldError('preferredLocation');
                  }}
                  className={`w-full h-9 px-3 rounded-lg border ${
                    fieldErrors.preferredLocation ? 'border-rose-400' : 'border-slate-200'
                  }`}
                />
                <FieldError message={fieldErrors.preferredLocation} />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Status</label>
                <select
                  value={formState.status}
                  onChange={(e) =>
                    setFormState({ ...formState, status: e.target.value as RoommateProfile['status'] })
                  }
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white"
                >
                  <option value="Working Professional">Working Professional</option>
                  <option value="Student">Student</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Occupation / School *</label>
                <input
                  type="text"
                  value={formState.occupationOrSchool}
                  onChange={(e) => {
                    setFormState({ ...formState, occupationOrSchool: e.target.value });
                    clearFieldError('occupationOrSchool');
                  }}
                  placeholder="e.g. UNILAG 300L or Data Analyst"
                  className={`w-full h-9 px-3 rounded-lg border ${
                    fieldErrors.occupationOrSchool ? 'border-rose-400' : 'border-slate-200'
                  }`}
                />
                <FieldError message={fieldErrors.occupationOrSchool} />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Min Budget (₦/yr)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={formState.budgetMinNaira}
                  onChange={(e) => {
                    setFormState({
                      ...formState,
                      budgetMinNaira: sanitizeNumericInput(e.target.value),
                    });
                    clearFieldError('budget');
                  }}
                  className={`w-full h-9 px-3 rounded-lg border tabular-nums ${
                    fieldErrors.budget ? 'border-rose-400' : 'border-slate-200'
                  }`}
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Max Budget (₦/yr)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={formState.budgetMaxNaira}
                  onChange={(e) => {
                    setFormState({
                      ...formState,
                      budgetMaxNaira: sanitizeNumericInput(e.target.value),
                    });
                    clearFieldError('budget');
                  }}
                  className={`w-full h-9 px-3 rounded-lg border tabular-nums ${
                    fieldErrors.budget ? 'border-rose-400' : 'border-slate-200'
                  }`}
                />
              </div>
            </div>
            <FieldError message={fieldErrors.budget} />

            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={formState.hasAccommodation}
                onChange={(e) => setFormState({ ...formState, hasAccommodation: e.target.checked })}
              />
              <span>I already have accommodation and need a roommate to share it</span>
            </label>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Personal Description *</label>
                <textarea
                  rows={2}
                  value={formState.bio}
                  onChange={(e) => {
                    setFormState({ ...formState, bio: e.target.value });
                    clearFieldError('bio');
                  }}
                  placeholder="Briefly describe your lifestyle, work/study rhythm, and location target..."
                  className={`w-full p-2.5 rounded-lg border ${
                    fieldErrors.bio ? 'border-rose-400' : 'border-slate-200'
                  }`}
                />
                <FieldError message={fieldErrors.bio} />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Expectations</label>
                <input
                  type="text"
                  value={formState.expectations}
                  onChange={(e) => {
                    setFormState({ ...formState, expectations: e.target.value });
                    clearFieldError('expectations');
                  }}
                  placeholder="Cleanliness, quiet hours, shared expenses..."
                  className={`w-full h-9 px-3 rounded-lg border ${
                    fieldErrors.expectations ? 'border-rose-400' : 'border-slate-200'
                  }`}
                />
                <FieldError message={fieldErrors.expectations} />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="px-4 py-2 rounded-full border border-slate-200 text-xs font-semibold active:scale-95 transition-transform cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2 rounded-full bg-[#0509F9] text-white text-xs font-semibold disabled:opacity-60 active:scale-95 transition-transform cursor-pointer"
              >
                {submitting ? 'Publishing...' : 'Publish Roommate Profile'}
              </button>
            </div>
          </form>
      </AnimatedModal>
    </div>
  );
};
