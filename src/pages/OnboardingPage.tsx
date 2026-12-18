import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  BadgeCheck,
  Briefcase,
  Building2,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  Clapperboard,
  Cpu,
  GraduationCap,
  Home,
  ImagePlus,
  Loader2,
  LogOut,
  Move,
  Plane,
  RefreshCw,
  Rocket,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  TrendingUp,
  Trophy,
  Upload,
  UserCheck,
  UserPlus,
  Users,
  Utensils,
  Award,
  Globe2,
  ZoomIn,
  X,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { SyntoniaAppIcon } from '../components/auth/SyntoniaAppIcon';
import {
  AnimatedModal,
  EASE_SMOOTH,
  FormFeedbackBanner,
  SPRING_TACTILE,
} from '../components/common/MotionPrimitives';
import { useSyntonia } from '../context/SyntoniaContext';
import {
  DEMO_SUGGESTED_ACCOUNTS,
  ONBOARDING_INTEREST_TOPICS,
  OnboardingInterestTopic,
} from '../data/communityData';
import {
  checkUsernameAvailability,
  fetchEligibleCommunityAccounts,
  fetchFollowedProfileIds,
  isMissingPublicProfilesViewError,
  isValidUuid,
  rankSuggestedAccountsByInterests,
  readValidatedAvatarFile,
  renderCroppedAvatarDataUrl,
  validateUsernameFormat,
} from '../services/onboardingService';
import { OnboardingStep, SuggestedAccount } from '../types/syntonia';
import { supabase } from '../lib/supabase';
import { fetchCurrentSupabaseUser, isSupabaseAuthConfigured } from '../services/authService';
import { uploadMediaWithProgress } from '../services/mediaService';
import { calculateAgeFromDob } from '../utils/format';
import { VALIDATION_CONFIG } from '../config/validationConfig';

const BASE_STEP_ORDER: Exclude<OnboardingStep, 'completed' | 'dob'>[] = [
  'username',
  'avatar',
  'interests',
  'community',
];

const DOB_STEP_ORDER: Exclude<OnboardingStep, 'completed'>[] = [
  'dob',
  'username',
  'avatar',
  'interests',
  'community',
];

async function hasActiveSupabaseSession(): Promise<string | null> {
  if (!isSupabaseAuthConfigured() || !supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.user?.id || null;
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [header, base64] = dataUrl.split(',');
  const mimeMatch = header?.match(/data:([^;]+)/);
  const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
  const binary = atob(base64 || '');
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

function renderInterestIcon(iconKey: OnboardingInterestTopic['iconKey'], selected: boolean) {
  const cls = `w-4 h-4 shrink-0 ${selected ? 'text-[#0509F9]' : 'text-slate-600'}`;
  switch (iconKey) {
    case 'real-estate':
      return <Building2 className={cls} />;
    case 'housing':
      return <Home className={cls} />;
    case 'education':
      return <GraduationCap className={cls} />;
    case 'technology':
      return <Cpu className={cls} />;
    case 'business':
      return <Briefcase className={cls} />;
    case 'jobs':
      return <Users className={cls} />;
    case 'scholarships':
      return <Award className={cls} />;
    case 'finance':
      return <TrendingUp className={cls} />;
    case 'lifestyle':
      return <Sparkles className={cls} />;
    case 'fashion':
      return <Sparkles className={cls} />;
    case 'food':
      return <Utensils className={cls} />;
    case 'entertainment':
      return <Clapperboard className={cls} />;
    case 'sports':
      return <Trophy className={cls} />;
    case 'travel':
      return <Plane className={cls} />;
    case 'startups':
      return <Rocket className={cls} />;
    case 'opportunities':
      return <Globe2 className={cls} />;
    case 'networking':
    default:
      return <Users className={cls} />;
  }
}

export const OnboardingPage: React.FC = () => {
  const { step } = useParams<{ step?: string }>();
  const navigate = useNavigate();
  const prefersReduced = useReducedMotion();
  const {
    user,
    followedAccountIds,
    followedHandles,
    syncAuthUser,
    logoutDemo,
  } = useSyntonia();

  const needsDobGate = user.ageVerified === false || user.onboardingStep === 'dob' || step === 'dob';
  const activeStepOrder: Exclude<OnboardingStep, 'completed'>[] = needsDobGate
    ? DOB_STEP_ORDER
    : BASE_STEP_ORDER;

  const currentStep = activeStepOrder.includes(step as Exclude<OnboardingStep, 'completed'>)
    ? (step as Exclude<OnboardingStep, 'completed'>)
    : null;

  // Step 0 (OAuth / unverified): DOB state
  const [dobInput, setDobInput] = useState('');
  const [dobSaving, setDobSaving] = useState(false);

  // Step 1: Username state
  const [usernameInput, setUsernameInput] = useState(user.username || '');
  const [usernameChecking, setUsernameChecking] = useState(false);
  const [usernameStatus, setUsernameStatus] = useState<{
    checkedFor: string;
    available: boolean;
    reason?: string;
    suggestions?: string[];
  } | null>(null);
  const [usernameSaving, setUsernameSaving] = useState(false);
  const [stepError, setStepError] = useState<string | null>(null);

  // Step 2: Avatar cropper & camera state
  const [rawAvatarSrc, setRawAvatarSrc] = useState<string>(user.avatarUrl || '');
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [isDraggingCrop, setIsDraggingCrop] = useState(false);
  const [avatarSaving, setAvatarSaving] = useState(false);
  const [cameraModalOpen, setCameraModalOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const dragStartRef = useRef<{
    clientX: number;
    clientY: number;
    startOffsetX: number;
    startOffsetY: number;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mobileCameraInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Step 3: Interests state
  const [selectedInterests, setSelectedInterests] = useState<string[]>(
    Array.isArray(user.interests) ? user.interests : []
  );
  const [interestsSaving, setInterestsSaving] = useState(false);

  // Step 4: Community follow selections (stored as profile UUIDs)
  const [communityAccounts, setCommunityAccounts] = useState<SuggestedAccount[]>(() =>
    isSupabaseAuthConfigured() ? [] : DEMO_SUGGESTED_ACCOUNTS
  );
  const [communityLoading, setCommunityLoading] = useState(false);
  const [communityLoadError, setCommunityLoadError] = useState<string | null>(null);
  const [selectedAccountIds, setSelectedAccountIds] = useState<string[]>([]);
  const [communitySaving, setCommunitySaving] = useState(false);

  useEffect(() => {
    setStepError(null);
  }, [currentStep]);

  useEffect(() => {
    if (user.username && !usernameInput) {
      setUsernameInput(user.username);
    }
  }, [user.username, usernameInput]);

  useEffect(() => {
    if (user.avatarUrl && !rawAvatarSrc) {
      setRawAvatarSrc(user.avatarUrl);
    }
  }, [user.avatarUrl, rawAvatarSrc]);

  useEffect(() => {
    if (Array.isArray(user.interests) && user.interests.length > 0 && selectedInterests.length === 0) {
      setSelectedInterests(user.interests);
    }
  }, [user.interests, selectedInterests.length]);

  // Debounced live username availability check
  useEffect(() => {
    if (currentStep !== 'username') return;
    const trimmed = usernameInput.trim().replace(/^@+/, '');
    if (!trimmed) {
      setUsernameStatus(null);
      setUsernameChecking(false);
      return;
    }

    const localCheck = validateUsernameFormat(trimmed);
    if (!localCheck.valid) {
      setUsernameChecking(false);
      setUsernameStatus({
        checkedFor: trimmed.toLowerCase(),
        available: false,
        reason: localCheck.error,
      });
      return;
    }

    let cancelled = false;
    setUsernameChecking(true);
    const timer = window.setTimeout(async () => {
      const result = await checkUsernameAvailability(localCheck.normalized);
      if (cancelled) return;
      setUsernameChecking(false);
      setUsernameStatus({
        checkedFor: result.normalized,
        available: result.available,
        reason: result.reason,
        suggestions: result.suggestions,
      });
    }, 240);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [usernameInput, currentStep]);

  // Stop camera stream cleanly on close/unmount
  const stopCameraStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraReady(false);
  };

  useEffect(() => {
    if (!cameraModalOpen) {
      stopCameraStream();
      return;
    }
    let active = true;
    setCameraError(null);
    setCameraReady(false);

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        'Live camera preview is unavailable in this browser. Use "Device Camera / Gallery" below.'
      );
      return;
    }

    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'user', width: { ideal: 720 }, height: { ideal: 720 } } })
      .then((stream) => {
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => {});
        }
        setCameraReady(true);
      })
      .catch(() => {
        if (!active) return;
        setCameraError(
          'Camera permission was declined or unavailable. You can upload a photo from your device instead.'
        );
      });

    return () => {
      active = false;
      stopCameraStream();
    };
  }, [cameraModalOpen]);

  const demoFollowedRef = useRef({ followedAccountIds, followedHandles });
  demoFollowedRef.current = { followedAccountIds, followedHandles };

  const loadCommunityProfiles = useCallback(async () => {
    setCommunityLoading(true);
    setCommunityLoadError(null);
    try {
      const uid = await hasActiveSupabaseSession();
      if (uid && supabase) {
        const [eligibleRes, followedRes] = await Promise.all([
          fetchEligibleCommunityAccounts(uid),
          fetchFollowedProfileIds(uid),
        ]);

        if (eligibleRes.error) {
          setCommunityAccounts([]);
          setCommunityLoadError(
            `${eligibleRes.error} You can retry loading accounts or finish onboarding without following anyone.`
          );
          return;
        }

        if (followedRes.error) {
          setStepError(
            `Unable to check existing follow relationships: ${followedRes.error}`
          );
        }

        const eligibleIds = new Set(eligibleRes.accounts.map((acc) => acc.id));
        const validExistingIds = followedRes.ids.filter((id) => eligibleIds.has(id));
        setCommunityAccounts(eligibleRes.accounts);
        setSelectedAccountIds((prev) => {
          const retained = prev.filter((id) => eligibleIds.has(id));
          return Array.from(new Set([...retained, ...validExistingIds]));
        });
        return;
      }

      if (isSupabaseAuthConfigured()) {
        setCommunityAccounts([]);
        setCommunityLoadError(
          'Your authentication session could not be verified. Please log in again or finish onboarding.'
        );
        return;
      }

      // Express preview fallback when Supabase Auth is not configured
      const { followedAccountIds: demoIdsState, followedHandles: demoHandlesState } =
        demoFollowedRef.current;
      setCommunityAccounts(DEMO_SUGGESTED_ACCOUNTS);
      const demoIds = DEMO_SUGGESTED_ACCOUNTS.filter(
        (acc) =>
          demoIdsState.includes(acc.id) ||
          demoHandlesState.includes(acc.handle.replace(/^@+/, '').toLowerCase())
      ).map((acc) => acc.id);
      setSelectedAccountIds((prev) => Array.from(new Set([...prev, ...demoIds])));
    } catch {
      setCommunityAccounts([]);
      setCommunityLoadError(
        'Unable to load community profiles right now. You can retry or continue without following anyone.'
      );
    } finally {
      setCommunityLoading(false);
    }
  }, []);

  useEffect(() => {
    if (currentStep !== 'community') return;
    void loadCommunityProfiles();
  }, [currentStep, loadCommunityProfiles]);

  const rankedCommunityAccounts = useMemo(
    () => rankSuggestedAccountsByInterests(communityAccounts, selectedInterests),
    [communityAccounts, selectedInterests]
  );

  // Route guards
  if (user.onboardingCompleted === true) {
    return <Navigate to="/" replace />;
  }

  if (!currentStep) {
    const fallbackStep =
      user.onboardingStep && user.onboardingStep !== 'completed'
        ? user.onboardingStep
        : user.ageVerified === false
        ? 'dob'
        : 'username';
    return <Navigate to={`/onboarding/${fallbackStep}`} replace />;
  }

  if (currentStep !== 'dob' && user.ageVerified === false) {
    return <Navigate to="/onboarding/dob" replace />;
  }
  if (currentStep === 'avatar' && !user.username) {
    return <Navigate to="/onboarding/username" replace />;
  }
  if (currentStep === 'interests' && !user.username) {
    return <Navigate to="/onboarding/username" replace />;
  }
  if (currentStep === 'interests' && !user.avatarUrl) {
    return <Navigate to="/onboarding/avatar" replace />;
  }
  if (currentStep === 'community' && !user.username) {
    return <Navigate to="/onboarding/username" replace />;
  }
  if (currentStep === 'community' && !user.avatarUrl) {
    return <Navigate to="/onboarding/avatar" replace />;
  }
  if (currentStep === 'community' && (user.interests?.length || 0) < 3) {
    return <Navigate to="/onboarding/interests" replace />;
  }

  const stepIndex = activeStepOrder.indexOf(currentStep);

  const handleBack = () => {
    if (stepIndex > 0) {
      navigate(`/onboarding/${activeStepOrder[stepIndex - 1]}`);
    }
  };

  // Step 0 (OAuth): Age Verification Submit
  const handleDobContinue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (dobSaving) return;
    setStepError(null);

    const age = calculateAgeFromDob(dobInput);
    if (age === null) {
      setStepError('Enter a valid date of birth.');
      return;
    }
    if (age < VALIDATION_CONFIG.account.minAgeYears) {
      setStepError(
        `You must be at least ${VALIDATION_CONFIG.account.minAgeYears} years old to use Syntonía.`
      );
      return;
    }

    setDobSaving(true);
    try {
      const uid = await hasActiveSupabaseSession();
      if (uid && supabase) {
        const { error } = await supabase.rpc('verify_user_age', { p_dob: dobInput });
        if (error) {
          setStepError(error.message || 'Unable to verify your age.');
          return;
        }
        const hydrated = await fetchCurrentSupabaseUser();
        if (hydrated.user) {
          await syncAuthUser(hydrated.user);
        }
        navigate('/onboarding/username');
        return;
      }

      await syncAuthUser({
        ...user,
        ageVerified: true,
        onboardingStep: 'username',
      });
      navigate('/onboarding/username');
    } catch {
      setStepError('Unable to verify your date of birth right now. Please try again.');
    } finally {
      setDobSaving(false);
    }
  };

  // Step 1 Submit
  const handleUsernameContinue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (usernameSaving) return;
    setStepError(null);

    const check = validateUsernameFormat(usernameInput);
    if (!check.valid) {
      setStepError(check.error || 'Choose a valid username.');
      return;
    }

    setUsernameSaving(true);
    try {
      const avail = await checkUsernameAvailability(check.normalized);
      if (!avail.available) {
        setUsernameStatus({
          checkedFor: avail.normalized,
          available: false,
          reason: avail.reason,
          suggestions: avail.suggestions,
        });
        setStepError(avail.reason || 'This username is not available.');
        return;
      }

      const nextStep: OnboardingStep = 'avatar';
      const uid = await hasActiveSupabaseSession();
      if (uid && supabase) {
        const { error } = await supabase
          .from('profiles')
          .update({
            username: check.normalized,
            onboarding_step: nextStep,
          })
          .eq('id', uid);

        if (error) {
          const lower = error.message.toLowerCase();
          setStepError(
            lower.includes('unique') || lower.includes('duplicate')
              ? `@${check.normalized} was just claimed. Try another username.`
              : error.message
          );
          return;
        }

        const hydrated = await fetchCurrentSupabaseUser();
        if (hydrated.user) {
          await syncAuthUser(hydrated.user);
        }
        navigate('/onboarding/avatar');
        return;
      }

      const res = await fetch('/api/auth/onboarding', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          username: check.normalized,
          onboardingStep: nextStep,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStepError(data?.error || 'Unable to save username.');
        return;
      }
      if (data?.user) {
        await syncAuthUser(data.user);
      }
      navigate('/onboarding/avatar');
    } catch {
      setStepError('Unable to save username right now. Please try again.');
    } finally {
      setUsernameSaving(false);
    }
  };

  // Step 2 File selection & cropper handlers
  const handleAvatarFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setStepError(null);
    const result = await readValidatedAvatarFile(file);
    if (result.error) {
      setStepError(result.error);
      return;
    }
    if (result.dataUrl) {
      setRawAvatarSrc(result.dataUrl);
      setOffsetX(0);
      setOffsetY(0);
      setZoom(1.08);
    }
  };

  const handleCaptureCameraPhoto = () => {
    if (!videoRef.current || !cameraReady) return;
    const video = videoRef.current;
    const width = video.videoWidth || 640;
    const height = video.videoHeight || 640;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, width, height);
    const captured = canvas.toDataURL('image/jpeg', 0.9);
    setRawAvatarSrc(captured);
    setOffsetX(0);
    setOffsetY(0);
    setZoom(1.08);
    setCameraModalOpen(false);
  };

  const handleCropPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!rawAvatarSrc) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDraggingCrop(true);
    dragStartRef.current = {
      clientX: e.clientX,
      clientY: e.clientY,
      startOffsetX: offsetX,
      startOffsetY: offsetY,
    };
  };

  const handleCropPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingCrop || !dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.clientX;
    const dy = e.clientY - dragStartRef.current.clientY;
    setOffsetX(Math.max(-100, Math.min(100, dragStartRef.current.startOffsetX + dx * 0.9)));
    setOffsetY(Math.max(-100, Math.min(100, dragStartRef.current.startOffsetY + dy * 0.9)));
  };

  const handleCropPointerUp = () => {
    setIsDraggingCrop(false);
    dragStartRef.current = null;
  };

  const handleAvatarContinue = async () => {
    if (!rawAvatarSrc || avatarSaving) return;
    setStepError(null);
    setAvatarSaving(true);
    try {
      const croppedDataUrl = await renderCroppedAvatarDataUrl(
        rawAvatarSrc,
        offsetX,
        offsetY,
        zoom
      );

      const uid = await hasActiveSupabaseSession();
      if (uid && supabase) {
        const blob = dataUrlToBlob(croppedDataUrl);
        const uploaded = await uploadMediaWithProgress(
          blob,
          'profile-avatar.jpg',
          blob.type || 'image/jpeg',
          'avatar-image'
        );

        const { error } = await supabase
          .from('profiles')
          .update({
            avatar_url: uploaded.url,
            onboarding_step: 'interests',
          })
          .eq('id', uid);

        if (error) {
          setStepError(error.message || 'Unable to save your profile picture.');
          return;
        }
        const hydrated = await fetchCurrentSupabaseUser();
        if (hydrated.user) {
          await syncAuthUser(hydrated.user);
        }
        navigate('/onboarding/interests');
        return;
      }

      const res = await fetch('/api/auth/onboarding', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          avatarUrl: croppedDataUrl,
          onboardingStep: 'interests',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStepError(data?.error || 'Unable to save your profile picture.');
        return;
      }
      if (data?.user) {
        await syncAuthUser(data.user);
      }
      navigate('/onboarding/interests');
    } catch {
      setStepError('Unable to process this profile picture. Please try another photo.');
    } finally {
      setAvatarSaving(false);
    }
  };

  // Step 3 Interests handlers
  const toggleInterest = (label: string) => {
    setStepError(null);
    setSelectedInterests((prev) =>
      prev.includes(label) ? prev.filter((item) => item !== label) : [...prev, label]
    );
  };

  const handleInterestsContinue = async () => {
    if (interestsSaving) return;
    if (selectedInterests.length < 3) {
      setStepError('Choose at least 3 interests to personalise your Syntonía feed.');
      return;
    }
    setStepError(null);
    setInterestsSaving(true);
    try {
      const uid = await hasActiveSupabaseSession();
      if (uid && supabase) {
        const labelToTopicId = new Map(
          ONBOARDING_INTEREST_TOPICS.map((t) => [t.label.toLowerCase(), t.id])
        );
        const topicIds = Array.from(
          new Set(
            selectedInterests
              .map((label) => labelToTopicId.get(label.toLowerCase()))
              .filter((id): id is string => Boolean(id))
          )
        );

        await supabase.from('user_interests').delete().eq('user_id', uid);
        if (topicIds.length > 0) {
          const { error: insErr } = await supabase
            .from('user_interests')
            .insert(topicIds.map((topicId) => ({ user_id: uid, topic_id: topicId })));
          if (insErr) {
            setStepError(insErr.message || 'Unable to save your selected interests.');
            return;
          }
        }

        const { error: profErr } = await supabase
          .from('profiles')
          .update({ onboarding_step: 'community' })
          .eq('id', uid);
        if (profErr) {
          setStepError(profErr.message || 'Unable to advance onboarding.');
          return;
        }

        const hydrated = await fetchCurrentSupabaseUser();
        if (hydrated.user) {
          await syncAuthUser(hydrated.user);
        }
        navigate('/onboarding/community');
        return;
      }

      const res = await fetch('/api/auth/onboarding', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          interests: selectedInterests,
          onboardingStep: 'community',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStepError(data?.error || 'Unable to save your selected interests.');
        return;
      }
      if (data?.user) {
        await syncAuthUser(data.user);
      }
      navigate('/onboarding/community');
    } catch {
      setStepError('Unable to save your interests right now. Please try again.');
    } finally {
      setInterestsSaving(false);
    }
  };

  // Step 4 Community handlers
  const toggleFollowSelection = (profileId: string) => {
    if (!profileId || profileId === user.id) return;
    setStepError(null);
    setSelectedAccountIds((prev) =>
      prev.includes(profileId)
        ? prev.filter((id) => id !== profileId)
        : [...prev, profileId]
    );
  };

  const handleCompleteOnboarding = async () => {
    if (communitySaving || communityLoading) return;
    setStepError(null);
    setCommunitySaving(true);
    try {
      const uid = await hasActiveSupabaseSession();
      if (uid && supabase) {
        const rawSelectedIds = Array.from(new Set(selectedAccountIds));
        const invalidOrSelfIds = rawSelectedIds.filter(
          (id) => !isValidUuid(id) || id === uid
        );
        if (invalidOrSelfIds.length > 0) {
          setSelectedAccountIds((prev) =>
            prev.filter((id) => isValidUuid(id) && id !== uid)
          );
          setStepError(
            'One or more invalid profile selections were removed. Please review your selections and try again.'
          );
          return;
        }

        const uniqueTargetIds = rawSelectedIds;

        if (uniqueTargetIds.length > 0) {
          let verifiedTargets: Array<{ id: string; username: string | null }> | null = null;
          let verifyErr: {
            code?: string | null;
            message?: string | null;
            details?: string | null;
            hint?: string | null;
          } | null = null;

          const viewRes = await supabase
            .from('public_profiles')
            .select('id, username')
            .in('id', uniqueTargetIds);

          if (viewRes.error && isMissingPublicProfilesViewError(viewRes.error)) {
            const legacyRes = await supabase
              .from('profiles')
              .select('id, username, account_status, age_verified, onboarding_completed')
              .in('id', uniqueTargetIds);
            verifyErr = legacyRes.error;
            verifiedTargets = Array.isArray(legacyRes.data)
              ? legacyRes.data
                  .filter(
                    (row) =>
                      row.account_status === 'active' &&
                      row.age_verified === true &&
                      row.onboarding_completed === true
                  )
                  .map((row) => ({ id: row.id, username: row.username }))
              : null;
          } else {
            verifiedTargets = viewRes.data;
            verifyErr = viewRes.error;
          }

          if (verifyErr) {
            console.error('[Syntonía Onboarding] Failed to verify selected community profiles:', {
              code: verifyErr.code ?? null,
              message: verifyErr.message ?? 'Unknown query error',
              details: verifyErr.details ?? null,
              hint: verifyErr.hint ?? null,
            });
            setStepError(
              `Unable to verify selected community accounts (${verifyErr.code || 'ERROR'}): ${verifyErr.message || 'Query failed'}`
            );
            return;
          }

          const eligibleIdSet = new Set(
            (verifiedTargets || [])
              .filter(
                (row) =>
                  Boolean(row.id) &&
                  row.id !== uid &&
                  typeof row.username === 'string' &&
                  row.username.trim().length > 0
              )
              .map((row) => row.id)
          );

          const unresolvedIds = uniqueTargetIds.filter((id) => !eligibleIdSet.has(id));
          if (unresolvedIds.length > 0) {
            setSelectedAccountIds((prev) => prev.filter((id) => eligibleIdSet.has(id)));
            setCommunityAccounts((prev) => prev.filter((acc) => eligibleIdSet.has(acc.id)));
            setStepError(
              unresolvedIds.length === 1
                ? 'One selected account could not be resolved or is no longer eligible to follow. It has been removed from your selection—please review and try again.'
                : `${unresolvedIds.length} selected accounts could not be resolved or are no longer eligible to follow. They have been removed from your selection—please review and try again.`
            );
            return;
          }

          const { data: existingFollows, error: existingErr } = await supabase
            .from('user_follows')
            .select('following_id')
            .eq('follower_id', uid)
            .in('following_id', uniqueTargetIds);

          if (existingErr) {
            console.error('[Syntonía Onboarding] Failed to check existing follows:', {
              code: existingErr.code ?? null,
              message: existingErr.message,
              details: existingErr.details ?? null,
              hint: existingErr.hint ?? null,
            });
            setStepError(
              `Unable to check existing follow relationships (${existingErr.code || 'ERROR'}): ${existingErr.message}`
            );
            return;
          }

          const alreadyFollowingSet = new Set(
            (existingFollows || []).map((row) => row.following_id)
          );
          const followRowsToInsert = uniqueTargetIds
            .filter((targetId) => targetId !== uid && !alreadyFollowingSet.has(targetId))
            .map((targetId) => ({
              follower_id: uid,
              following_id: targetId,
            }));

          if (followRowsToInsert.length > 0) {
            const { data: insertedRows, error: followInsertErr } = await supabase
              .from('user_follows')
              .insert(followRowsToInsert)
              .select('following_id');

            if (followInsertErr) {
              console.error('[Syntonía Onboarding] Failed to insert user_follows:', {
                code: followInsertErr.code ?? null,
                message: followInsertErr.message,
                details: followInsertErr.details ?? null,
                hint: followInsertErr.hint ?? null,
              });
              setStepError(
                `Unable to save your community follows (${followInsertErr.code || 'ERROR'}): ${followInsertErr.message}`
              );
              return;
            }

            if (!insertedRows || insertedRows.length < followRowsToInsert.length) {
              console.error('[Syntonía Onboarding] Incomplete user_follows insert confirmation:', {
                expectedCount: followRowsToInsert.length,
                insertedCount: insertedRows?.length ?? 0,
              });
              setStepError(
                'Not all follow relationships could be confirmed. Please try again.'
              );
              return;
            }
          }
        }

        const { error: profileErr } = await supabase
          .from('profiles')
          .update({
            onboarding_completed: true,
            onboarding_step: 'completed',
          })
          .eq('id', uid);

        if (profileErr) {
          console.error('[Syntonía Onboarding] Failed to complete profile onboarding:', {
            code: profileErr.code ?? null,
            message: profileErr.message,
            details: profileErr.details ?? null,
            hint: profileErr.hint ?? null,
          });
          setStepError(
            `Unable to complete onboarding (${profileErr.code || 'ERROR'}): ${profileErr.message}`
          );
          return;
        }

        const hydrated = await fetchCurrentSupabaseUser();
        if (!hydrated.user) {
          setStepError(
            hydrated.diagnosticError ||
              'Onboarding saved, but your profile could not be refreshed. Please reload and try again.'
          );
          return;
        }
        await syncAuthUser(hydrated.user);
        navigate('/', { replace: true });
        return;
      }

      if (isSupabaseAuthConfigured()) {
        setStepError(
          'Your Supabase session expired. Please log in again to finish onboarding.'
        );
        return;
      }

      const followedHandlesForDemo = communityAccounts
        .filter((acc) => selectedAccountIds.includes(acc.id))
        .map((acc) => acc.handle.replace(/^@+/, '').toLowerCase())
        .filter(Boolean);

      const res = await fetch('/api/auth/onboarding/complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          followedHandles: followedHandlesForDemo,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStepError(data?.error || 'Unable to complete onboarding.');
        return;
      }
      if (data?.user) {
        await syncAuthUser(data.user);
      }
      navigate('/', { replace: true });
    } catch (err) {
      console.error('[Syntonía Onboarding] Unexpected completion error:', err);
      setStepError('Unable to finish setup right now. Please try again.');
    } finally {
      setCommunitySaving(false);
    }
  };

  const normalizedInput = usernameInput.trim().replace(/^@+/, '').toLowerCase();
  const isUsernameAvailable =
    Boolean(usernameStatus) &&
    usernameStatus?.checkedFor === normalizedInput &&
    usernameStatus?.available === true;

  return (
    <div className="min-h-[100dvh] bg-white text-slate-900 flex flex-col">
      {/* Top Progress Header */}
      <header className="w-full border-b border-slate-100 bg-white/95 backdrop-blur-xs sticky top-0 z-20">
        <div
          className={`mx-auto px-5 sm:px-6 pt-3 pb-3.5 ${
            currentStep === 'interests' ? 'max-w-[680px]' : 'max-w-[540px]'
          }`}
        >
          <div className="flex items-center justify-between h-11">
            {stepIndex > 0 ? (
              <button
                type="button"
                onClick={handleBack}
                aria-label="Previous onboarding step"
                className="w-10 h-10 -ml-2 rounded-full flex items-center justify-center text-slate-700 hover:bg-slate-100 active:scale-95 transition-all cursor-pointer"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={async () => {
                  await logoutDemo();
                  navigate('/auth', { replace: true });
                }}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign out</span>
              </button>
            )}

            <SyntoniaAppIcon size="sm" />

            <span className="text-xs font-semibold text-slate-500 tabular-nums">
              Step {stepIndex + 1} of {activeStepOrder.length}
            </span>
          </div>

          <div
            className={`mt-2.5 grid gap-1.5 ${
              activeStepOrder.length === 5 ? 'grid-cols-5' : 'grid-cols-4'
            }`}
            role="progressbar"
            aria-valuenow={stepIndex + 1}
            aria-valuemin={1}
            aria-valuemax={activeStepOrder.length}
            aria-label={`Onboarding step ${stepIndex + 1} of ${activeStepOrder.length}`}
          >
            {activeStepOrder.map((item, idx) => {
              const filled = idx <= stepIndex;
              return (
                <div
                  key={item}
                  className="h-1.5 rounded-full bg-slate-100 overflow-hidden"
                >
                  <motion.div
                    initial={false}
                    animate={{ width: filled ? '100%' : '0%' }}
                    transition={{ duration: 0.28, ease: EASE_SMOOTH }}
                    className="h-full rounded-full bg-[#0509F9]"
                  />
                </div>
              );
            })}
          </div>
        </div>
      </header>

      {/* Active Onboarding Step */}
      <main
        className={`flex-1 w-full mx-auto px-5 sm:px-6 py-7 sm:py-10 flex flex-col ${
          currentStep === 'interests' ? 'max-w-[680px]' : 'max-w-[540px]'
        }`}
      >
        <AnimatePresence mode="wait">
          {currentStep === 'dob' && (
            <motion.section
              key="step-dob"
              initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 10 }}
              animate={prefersReduced ? { opacity: 1 } : { opacity: 1, y: 0 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -8 }}
              transition={{ duration: 0.2, ease: EASE_SMOOTH }}
              className="flex-1 flex flex-col justify-between gap-8"
            >
              <div>
                <h1 className="font-display font-bold text-2xl sm:text-[28px] text-slate-950 tracking-tight">
                  Confirm your date of birth
                </h1>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  Syntonía is strictly for adults aged 18 and above. Your date of birth stays private and is never shown on your profile.
                </p>

                <form
                  id="onboarding-dob-form"
                  onSubmit={handleDobContinue}
                  className="mt-7 space-y-4"
                >
                  {stepError && <FormFeedbackBanner type="error" message={stepError} />}

                  <div>
                    <label
                      htmlFor="onboarding-dob-input"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Date of Birth
                    </label>
                    <div className="relative flex items-center">
                      <Calendar className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
                      <input
                        id="onboarding-dob-input"
                        type="date"
                        required
                        value={dobInput}
                        onChange={(e) => {
                          setStepError(null);
                          setDobInput(e.target.value);
                        }}
                        className="w-full h-12 pl-10 pr-4 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-900 focus:outline-none focus:border-[#0509F9] focus:ring-2 focus:ring-[#0509F9]/15"
                      />
                    </div>
                  </div>
                </form>
              </div>

              <div className="pt-4">
                <motion.button
                  type="submit"
                  form="onboarding-dob-form"
                  disabled={!dobInput || dobSaving}
                  whileTap={{ scale: 0.985 }}
                  transition={SPRING_TACTILE}
                  className="w-full h-12 rounded-full bg-[#0509F9] hover:bg-[#0407d4] disabled:opacity-45 text-white font-semibold text-[15px] flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  {dobSaving ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Verifying eligibility...</span>
                    </>
                  ) : (
                    <span>Continue</span>
                  )}
                </motion.button>
              </div>
            </motion.section>
          )}

          {currentStep === 'username' && (
            <motion.section
              key="step-username"
              initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 10 }}
              animate={prefersReduced ? { opacity: 1 } : { opacity: 1, y: 0 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -8 }}
              transition={{ duration: 0.2, ease: EASE_SMOOTH }}
              className="flex-1 flex flex-col justify-between gap-8"
            >
              <div>
                <h1 className="font-display font-bold text-2xl sm:text-[28px] text-slate-950 tracking-tight">
                  Choose your username
                </h1>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  This is how people will find and recognise you on Syntonía.
                </p>

                <form
                  id="onboarding-username-form"
                  onSubmit={handleUsernameContinue}
                  className="mt-7 space-y-4"
                >
                  {stepError && <FormFeedbackBanner type="error" message={stepError} />}

                  <div>
                    <label
                      htmlFor="onboarding-username-input"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Username
                    </label>
                    <div className="relative flex items-center">
                      <span className="absolute left-3.5 text-sm font-semibold text-slate-400 select-none">
                        @
                      </span>
                      <input
                        id="onboarding-username-input"
                        type="text"
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        maxLength={24}
                        value={usernameInput}
                        onChange={(e) => {
                          setStepError(null);
                          setUsernameInput(e.target.value.replace(/^@+/, ''));
                        }}
                        placeholder="adaeze_chukwu"
                        className={`w-full h-12 pl-8 pr-11 rounded-xl border bg-white text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 transition-all ${
                          usernameStatus && usernameStatus.checkedFor === normalizedInput
                            ? usernameStatus.available
                              ? 'border-emerald-500 focus:border-emerald-600 focus:ring-emerald-500/15'
                              : 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/15'
                            : 'border-slate-200 focus:border-[#0509F9] focus:ring-[#0509F9]/15'
                        }`}
                      />
                      <div className="absolute right-3.5 flex items-center justify-center">
                        {usernameChecking ? (
                          <Loader2 className="w-4 h-4 text-[#0509F9] animate-spin" />
                        ) : isUsernameAvailable ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        ) : usernameStatus &&
                          usernameStatus.checkedFor === normalizedInput &&
                          !usernameStatus.available ? (
                          <ShieldAlert className="w-4 h-4 text-rose-500" />
                        ) : null}
                      </div>
                    </div>

                    <div className="mt-2 min-h-[20px]">
                      {usernameChecking ? (
                        <p className="text-xs text-slate-500">Checking username availability...</p>
                      ) : isUsernameAvailable ? (
                        <p className="text-xs font-medium text-emerald-700">
                          @{normalizedInput} is available.
                        </p>
                      ) : usernameStatus &&
                        usernameStatus.checkedFor === normalizedInput &&
                        usernameStatus.reason ? (
                        <p className="text-xs font-medium text-rose-600">
                          {usernameStatus.reason}
                        </p>
                      ) : null}
                    </div>

                    {usernameStatus?.suggestions && usernameStatus.suggestions.length > 0 && (
                      <div className="mt-3 pt-3 border-t border-slate-100">
                        <p className="text-xs font-medium text-slate-600 mb-2">
                          Available suggestions:
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {usernameStatus.suggestions.map((suggestion) => (
                            <button
                              key={suggestion}
                              type="button"
                              onClick={() => setUsernameInput(suggestion)}
                              className="px-3 py-1.5 rounded-full bg-[#EEF1FF] hover:bg-[#dfe5ff] text-[#0509F9] text-xs font-semibold transition-colors cursor-pointer"
                            >
                              @{suggestion}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </form>
              </div>

              <div className="pt-4">
                <motion.button
                  type="submit"
                  form="onboarding-username-form"
                  disabled={!isUsernameAvailable || usernameSaving || usernameChecking}
                  whileTap={{ scale: 0.985 }}
                  transition={SPRING_TACTILE}
                  className="w-full h-12 rounded-full bg-[#0509F9] hover:bg-[#0407d4] disabled:opacity-45 text-white font-semibold text-[15px] flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  {usernameSaving ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Saving username...</span>
                    </>
                  ) : (
                    <span>Continue</span>
                  )}
                </motion.button>
              </div>
            </motion.section>
          )}

          {currentStep === 'avatar' && (
            <motion.section
              key="step-avatar"
              initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 10 }}
              animate={prefersReduced ? { opacity: 1 } : { opacity: 1, y: 0 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -8 }}
              transition={{ duration: 0.2, ease: EASE_SMOOTH }}
              className="flex-1 flex flex-col justify-between gap-7"
            >
              <div>
                <h1 className="font-display font-bold text-2xl sm:text-[28px] text-slate-950 tracking-tight">
                  Add a profile picture
                </h1>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  Let people recognise you and put a face to your name.
                </p>

                {stepError && (
                  <div className="mt-4">
                    <FormFeedbackBanner type="error" message={stepError} />
                  </div>
                )}

                {/* Large Circular Preview + Interactive Drag Cropper */}
                <div className="mt-7 flex flex-col items-center">
                  <div
                    onPointerDown={handleCropPointerDown}
                    onPointerMove={handleCropPointerMove}
                    onPointerUp={handleCropPointerUp}
                    onPointerCancel={handleCropPointerUp}
                    className={`relative w-44 h-44 sm:w-52 sm:h-52 rounded-full overflow-hidden border-4 flex items-center justify-center select-none touch-none ${
                      rawAvatarSrc
                        ? 'border-[#0509F9] bg-slate-100 cursor-grab active:cursor-grabbing shadow-md shadow-[#0509F9]/15'
                        : 'border-dashed border-slate-300 bg-[#F6F7FB]'
                    }`}
                  >
                    {rawAvatarSrc ? (
                      <img
                        src={rawAvatarSrc}
                        alt="Profile picture preview"
                        draggable={false}
                        style={{
                          transform: `translate(${offsetX * 0.45}%, ${offsetY * 0.45}%) scale(${zoom})`,
                        }}
                        className="w-full h-full object-cover pointer-events-none transition-transform duration-75"
                      />
                    ) : (
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="flex flex-col items-center justify-center gap-2 text-slate-500 hover:text-[#0509F9] px-4 text-center cursor-pointer"
                      >
                        <div className="w-12 h-12 rounded-full bg-white border border-slate-200 flex items-center justify-center text-[#0509F9]">
                          <ImagePlus className="w-5 h-5" />
                        </div>
                        <span className="text-xs font-semibold">Tap to add photo</span>
                      </button>
                    )}
                  </div>

                  {rawAvatarSrc && (
                    <div className="w-full max-w-[320px] mt-5 space-y-3 bg-[#F6F7FB] border border-slate-200/80 rounded-2xl p-3.5">
                      <div className="flex items-center justify-between text-xs text-slate-600">
                        <span className="inline-flex items-center gap-1.5 font-medium">
                          <Move className="w-3.5 h-3.5 text-[#0509F9]" />
                          Drag photo to position
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setOffsetX(0);
                            setOffsetY(0);
                            setZoom(1.08);
                          }}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0509F9] hover:underline cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          Reset
                        </button>
                      </div>

                      <div className="flex items-center gap-2.5">
                        <ZoomIn className="w-4 h-4 text-slate-500 shrink-0" />
                        <input
                          type="range"
                          min={1}
                          max={2.4}
                          step={0.02}
                          aria-label="Zoom profile picture"
                          value={zoom}
                          onChange={(e) => setZoom(Number(e.target.value))}
                          className="w-full accent-[#0509F9] cursor-pointer"
                        />
                        <span className="text-[11px] font-mono text-slate-500 w-9 text-right">
                          {zoom.toFixed(1)}x
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Upload & Take Photo Actions */}
                  <div className="w-full max-w-[360px] mt-5 grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="h-11 px-3 rounded-full border border-slate-200 hover:border-[#0509F9] bg-white text-slate-800 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      {rawAvatarSrc ? (
                        <>
                          <RefreshCw className="w-4 h-4 text-[#0509F9]" />
                          <span>Replace Photo</span>
                        </>
                      ) : (
                        <>
                          <Upload className="w-4 h-4 text-[#0509F9]" />
                          <span>Choose Photo</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => setCameraModalOpen(true)}
                      className="h-11 px-3 rounded-full border border-[#0509F9]/30 bg-[#EEF1FF]/70 hover:bg-[#EEF1FF] text-[#0509F9] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <Camera className="w-4 h-4" />
                      <span>Take Photo</span>
                    </button>
                  </div>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    onChange={handleAvatarFileSelected}
                    className="hidden"
                  />
                  <input
                    ref={mobileCameraInputRef}
                    type="file"
                    accept="image/*"
                    capture="user"
                    onChange={handleAvatarFileSelected}
                    className="hidden"
                  />

                  <p className="mt-3 text-xs text-slate-500 text-center">
                    A profile picture helps community members and verified partners recognise you.
                  </p>
                </div>
              </div>

              <div className="pt-2">
                <motion.button
                  type="button"
                  disabled={!rawAvatarSrc || avatarSaving}
                  onClick={handleAvatarContinue}
                  whileTap={{ scale: 0.985 }}
                  transition={SPRING_TACTILE}
                  className="w-full h-12 rounded-full bg-[#0509F9] hover:bg-[#0407d4] disabled:opacity-45 text-white font-semibold text-[15px] flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  {avatarSaving ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Saving photo...</span>
                    </>
                  ) : (
                    <span>Continue</span>
                  )}
                </motion.button>
              </div>
            </motion.section>
          )}

          {currentStep === 'interests' && (
            <motion.section
              key="step-interests"
              initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 10 }}
              animate={prefersReduced ? { opacity: 1 } : { opacity: 1, y: 0 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -8 }}
              transition={{ duration: 0.2, ease: EASE_SMOOTH }}
              className="flex-1 flex flex-col justify-between gap-6"
            >
              <div>
                <div className="flex flex-wrap items-end justify-between gap-2">
                  <div>
                    <h1 className="font-display font-bold text-2xl sm:text-[28px] text-slate-950 tracking-tight">
                      What interests you?
                    </h1>
                    <p className="mt-2 text-sm text-slate-600 leading-relaxed max-w-[520px]">
                      Choose topics you enjoy. We&apos;ll use your interests to help personalise your Syntonía experience.
                    </p>
                  </div>
                  <span
                    className={`text-xs font-semibold px-3 py-1.5 rounded-full tabular-nums ${
                      selectedInterests.length >= 3
                        ? 'bg-[#EEF1FF] text-[#0509F9]'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {selectedInterests.length} selected · min 3
                  </span>
                </div>

                {stepError && (
                  <div className="mt-4">
                    <FormFeedbackBanner type="error" message={stepError} />
                  </div>
                )}

                <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3">
                  {ONBOARDING_INTEREST_TOPICS.map((topic) => {
                    const selected = selectedInterests.includes(topic.label);
                    return (
                      <motion.button
                        key={topic.id}
                        type="button"
                        whileTap={{ scale: 0.97 }}
                        transition={SPRING_TACTILE}
                        onClick={() => toggleInterest(topic.label)}
                        aria-pressed={selected}
                        className={`relative text-left p-3.5 rounded-2xl border transition-all cursor-pointer flex items-start justify-between gap-2 min-h-[64px] ${
                          selected
                            ? 'border-[#0509F9] bg-[#EEF1FF]/75 text-slate-950 ring-1 ring-[#0509F9]/25'
                            : 'border-slate-200 bg-white hover:border-[#0509F9]/50 text-slate-800'
                        }`}
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          <div
                            className={`mt-0.5 w-7 h-7 rounded-xl flex items-center justify-center shrink-0 ${
                              selected ? 'bg-white' : 'bg-[#F6F7FB]'
                            }`}
                          >
                            {renderInterestIcon(topic.iconKey, selected)}
                          </div>
                          <span className="text-xs sm:text-[13px] font-semibold leading-snug">
                            {topic.label}
                          </span>
                        </div>
                        {selected && (
                          <span className="w-5 h-5 rounded-full bg-[#0509F9] text-white flex items-center justify-center shrink-0">
                            <Check className="w-3 h-3" />
                          </span>
                        )}
                      </motion.button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-2 sticky bottom-0 bg-gradient-to-t from-white via-white to-white/80 pb-2">
                <motion.button
                  type="button"
                  disabled={selectedInterests.length < 3 || interestsSaving}
                  onClick={handleInterestsContinue}
                  whileTap={{ scale: 0.985 }}
                  transition={SPRING_TACTILE}
                  className="w-full h-12 rounded-full bg-[#0509F9] hover:bg-[#0407d4] disabled:opacity-45 text-white font-semibold text-[15px] flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  {interestsSaving ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Personalising your feed...</span>
                    </>
                  ) : (
                    <span>
                      {selectedInterests.length < 3
                        ? `Select ${3 - selectedInterests.length} more to continue`
                        : 'Continue'}
                    </span>
                  )}
                </motion.button>
              </div>
            </motion.section>
          )}

          {currentStep === 'community' && (
            <motion.section
              key="step-community"
              initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 10 }}
              animate={prefersReduced ? { opacity: 1 } : { opacity: 1, y: 0 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -8 }}
              transition={{ duration: 0.2, ease: EASE_SMOOTH }}
              className="flex-1 flex flex-col justify-between gap-6"
            >
              <div>
                <div className="flex flex-wrap items-end justify-between gap-2">
                  <div>
                    <h1 className="font-display font-bold text-2xl sm:text-[28px] text-slate-950 tracking-tight">
                      Find your community
                    </h1>
                    <p className="mt-2 text-sm text-slate-600 leading-relaxed max-w-[460px]">
                      Follow people and accounts that interest you. You can always discover more people later.
                    </p>
                  </div>
                  <span className="text-xs font-semibold px-3 py-1 rounded-full bg-[#F6F7FB] text-slate-600 tabular-nums">
                    {selectedAccountIds.length} following
                  </span>
                </div>

                {stepError && (
                  <div className="mt-4">
                    <FormFeedbackBanner type="error" message={stepError} />
                  </div>
                )}

                {communityLoading ? (
                  <div className="mt-6 bg-white border border-slate-200 rounded-2xl p-6 flex items-center justify-center gap-3 text-sm text-slate-600">
                    <Loader2 className="w-4 h-4 animate-spin text-[#0509F9]" />
                    <span>Loading eligible community profiles...</span>
                  </div>
                ) : communityLoadError ? (
                  <div className="mt-6 space-y-3">
                    <FormFeedbackBanner type="error" message={communityLoadError} />
                    <button
                      type="button"
                      onClick={() => void loadCommunityProfiles()}
                      className="h-9 px-4 rounded-full border border-slate-200 hover:border-[#0509F9] bg-white text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5 text-[#0509F9]" />
                      <span>Retry loading accounts</span>
                    </button>
                  </div>
                ) : rankedCommunityAccounts.length === 0 ? (
                  <div className="mt-6 bg-white border border-slate-200 rounded-2xl p-5 text-sm text-slate-600 leading-relaxed">
                    <p className="font-semibold text-slate-900">
                      No suggested accounts are available right now
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      There are no other eligible community profiles to follow yet. You can click{' '}
                      <span className="font-semibold text-slate-700">Finish &amp; Continue</span>{' '}
                      below to complete onboarding without following anyone.
                    </p>
                  </div>
                ) : (
                  <div className="mt-6 space-y-3">
                    {rankedCommunityAccounts.map((acc) => {
                      const isSelected = selectedAccountIds.includes(acc.id);
                      return (
                        <div
                          key={acc.id}
                          className="bg-white border border-slate-200 rounded-2xl p-4 flex items-start justify-between gap-3.5 transition-colors hover:border-slate-300"
                        >
                          <div className="flex items-start gap-3 min-w-0">
                            {acc.isOfficial ? (
                              <SyntoniaAppIcon size="sm" />
                            ) : acc.avatarUrl ? (
                              <img
                                src={acc.avatarUrl}
                                alt={acc.name}
                                className="w-10 h-10 rounded-full object-cover border border-slate-200 shrink-0"
                              />
                            ) : (
                              <div className="w-10 h-10 rounded-full bg-[#0B1238] text-white flex items-center justify-center text-xs font-bold shrink-0">
                                {acc.initials}
                              </div>
                            )}

                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <p className="text-sm font-semibold text-slate-950 truncate">
                                  {acc.name}
                                </p>
                                {acc.isOfficial && (
                                  <BadgeCheck className="w-4 h-4 text-[#0509F9] shrink-0" />
                                )}
                              </div>
                              <p className="text-xs text-slate-500 truncate">
                                {acc.handle}
                                {acc.categoryLabel ? ` · ${acc.categoryLabel}` : ''}
                              </p>
                              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                                {acc.bio}
                              </p>
                            </div>
                          </div>

                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.94 }}
                            transition={SPRING_TACTILE}
                            onClick={() => toggleFollowSelection(acc.id)}
                            className={`shrink-0 h-9 px-3.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                              isSelected
                                ? 'bg-slate-100 text-slate-800 hover:bg-slate-200'
                                : 'bg-[#0509F9] text-white hover:bg-[#0407d4]'
                            }`}
                          >
                            {isSelected ? (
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
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="pt-2 sticky bottom-0 bg-gradient-to-t from-white via-white to-white/80 pb-2">
                <motion.button
                  type="button"
                  disabled={communitySaving || communityLoading}
                  onClick={handleCompleteOnboarding}
                  whileTap={{ scale: 0.985 }}
                  transition={SPRING_TACTILE}
                  className="w-full h-12 rounded-full bg-[#0509F9] hover:bg-[#0407d4] disabled:opacity-55 text-white font-semibold text-[15px] flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  {communitySaving ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Entering Syntonía...</span>
                    </>
                  ) : (
                    <span>Finish &amp; Continue</span>
                  )}
                </motion.button>
              </div>
            </motion.section>
          )}
        </AnimatePresence>
      </main>

      {/* Live Camera Capture Modal */}
      <AnimatedModal
        isOpen={cameraModalOpen}
        onClose={() => setCameraModalOpen(false)}
        ariaLabelledBy="onboarding-camera-title"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 id="onboarding-camera-title" className="font-display font-bold text-lg text-slate-950">
            Take a Profile Photo
          </h2>
          <button
            type="button"
            onClick={() => setCameraModalOpen(false)}
            aria-label="Close camera modal"
            className="w-9 h-9 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {cameraError ? (
          <div className="space-y-4">
            <FormFeedbackBanner type="info" message={cameraError} />
            <div className="flex flex-wrap gap-2.5 justify-end">
              <button
                type="button"
                onClick={() => {
                  setCameraModalOpen(false);
                  mobileCameraInputRef.current?.click();
                }}
                className="px-4 h-10 rounded-full bg-[#0509F9] text-white text-xs font-semibold hover:bg-[#0407d4] cursor-pointer"
              >
                Device Camera / Gallery
              </button>
              <button
                type="button"
                onClick={() => setCameraModalOpen(false)}
                className="px-4 h-10 rounded-full border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="w-60 h-60 mx-auto rounded-full overflow-hidden bg-slate-900 border-4 border-[#0509F9]/25 relative flex items-center justify-center">
              <video
                ref={videoRef}
                playsInline
                muted
                autoPlay
                className="w-full h-full object-cover scale-x-[-1]"
              />
              {!cameraReady && (
                <div className="absolute inset-0 flex items-center justify-center bg-slate-900/60 text-white">
                  <Loader2 className="w-6 h-6 animate-spin" />
                </div>
              )}
            </div>

            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setCameraModalOpen(false)}
                className="px-4 h-10 rounded-full border border-slate-200 text-xs font-semibold text-slate-700 hover:border-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!cameraReady}
                onClick={handleCaptureCameraPhoto}
                className="px-6 h-10 rounded-full bg-[#0509F9] text-white text-xs font-semibold hover:bg-[#0407d4] disabled:opacity-50 inline-flex items-center gap-2 cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                <span>Capture Photo</span>
              </button>
            </div>
          </div>
        )}
      </AnimatedModal>
    </div>
  );
};
