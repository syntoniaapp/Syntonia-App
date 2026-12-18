import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Compass,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  X,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useSyntonia } from '../context/SyntoniaContext';
import { SyntoniaAppIcon } from '../components/auth/SyntoniaAppIcon';
import {
  AuthSignUpFieldErrors,
  completeEmailVerificationCallback,
  initiateGoogleOAuth,
  isDemoAuthAllowed,
  isSupabaseAuthConfigured,
  resendVerificationEmail,
  resolvePostAuthDestination,
  submitDemoLogin,
  submitLogin,
  submitPasswordReset,
  submitSignUp,
  validateSignUpFieldErrors,
} from '../services/authService';
import {
  AnimatedModal,
  EASE_SMOOTH,
  FormFeedbackBanner,
  SPRING_TACTILE,
} from '../components/common/MotionPrimitives';
import { FieldError } from '../components/common/ValidationMessage';

type AuthScreenMode = 'welcome' | 'register' | 'login' | 'forgot-password' | 'verify-email';

type VerifyEmailLocationState = {
  email?: string;
  info?: string;
} | null;

export const AuthPage: React.FC = () => {
  const { mode } = useParams<{ mode?: string }>();
  const location = useLocation();
  const isVerifyEmailPath = location.pathname.replace(/\/+$/, '') === '/auth/verify-email';
  const activeMode: AuthScreenMode = isVerifyEmailPath
    ? 'verify-email'
    : mode === 'register' ||
      mode === 'login' ||
      mode === 'forgot-password' ||
      mode === 'verify-email'
    ? mode
    : 'welcome';

  const navigate = useNavigate();
  const prefersReduced = useReducedMotion();
  const { isDemoAuthenticated, switchDemoAccount, syncAuthUser, user } = useSyntonia();

  // Sign-Up state
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [dob, setDob] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [showTermsModal, setShowTermsModal] = useState(false);
  const [regSubmitting, setRegSubmitting] = useState(false);
  const [regErrors, setRegErrors] = useState<AuthSignUpFieldErrors>({});
  const [regFeedback, setRegFeedback] = useState<{
    type: 'error' | 'info' | 'success';
    message: string;
  } | null>(null);

  // Welcome & Log-In state
  const [welcomeFeedback, setWelcomeFeedback] = useState<{
    type: 'error' | 'info' | 'success';
    message: string;
  } | null>(null);
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [loginSubmitting, setLoginSubmitting] = useState(false);
  const [demoLoginSubmitting, setDemoLoginSubmitting] = useState(false);
  const [demoSwitching, setDemoSwitching] = useState<string | null>(null);
  const [loginFeedback, setLoginFeedback] = useState<{
    type: 'error' | 'info' | 'success';
    message: string;
  } | null>(null);

  // Forgot Password state
  const [resetEmail, setResetEmail] = useState('');
  const [resetSubmitting, setResetSubmitting] = useState(false);
  const [resetFeedback, setResetFeedback] = useState<{
    type: 'error' | 'info' | 'success';
    message: string;
  } | null>(null);

  // Email Verification callback & resend state
  const verifyState = (location.state as VerifyEmailLocationState) ?? null;
  const [verifyStatus, setVerifyStatus] = useState<'pending' | 'verifying' | 'verified' | 'error'>(
    'pending'
  );
  const [verifyFeedback, setVerifyFeedback] = useState<{
    type: 'error' | 'info' | 'success';
    message: string;
  } | null>(
    verifyState?.info
      ? { type: 'info', message: verifyState.info }
      : null
  );
  const [resendEmailInput, setResendEmailInput] = useState(verifyState?.email || '');
  const [pendingVerifyTarget, setPendingVerifyTarget] = useState<{
    email: string;
    source: 'signup' | 'resend';
  } | null>(verifyState?.email ? { email: verifyState.email, source: 'signup' } : null);
  const [resendSubmitting, setResendSubmitting] = useState(false);
  const handledVerifyCallbackRef = useRef<string | null>(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    setWelcomeFeedback(null);
    setLoginFeedback(null);
  }, [activeMode]);

  useEffect(() => {
    if (verifyState?.email) {
      setResendEmailInput((prev) => prev || verifyState.email || '');
      setPendingVerifyTarget((prev) =>
        prev || { email: verifyState.email!, source: 'signup' }
      );
    }
  }, [verifyState?.email]);

  useEffect(() => {
    if (activeMode !== 'verify-email') {
      handledVerifyCallbackRef.current = null;
      return;
    }

    const search = location.search;
    const hash = location.hash;
    const searchParams = new URLSearchParams(search);
    const hashParams = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);
    const hasCallbackParams = Boolean(
      searchParams.get('token_hash')?.trim() ||
        searchParams.get('code')?.trim() ||
        searchParams.get('error')?.trim() ||
        hashParams.get('error')?.trim()
    );

    if (!hasCallbackParams) {
      if (isDemoAuthenticated && verifyStatus === 'pending') {
        navigate(resolvePostAuthDestination(user), { replace: true });
      }
      return;
    }

    if (!isSupabaseAuthConfigured()) {
      setVerifyStatus('pending');
      return;
    }

    const callbackSignature = `${search}|${hash}`;
    if (handledVerifyCallbackRef.current === callbackSignature) {
      return;
    }
    handledVerifyCallbackRef.current = callbackSignature;

    setVerifyStatus('verifying');
    setVerifyFeedback({
      type: 'info',
      message: 'Confirming your email verification link and signing you in...',
    });

    const clearSensitiveVerificationParamsFromUrl = () => {
      if (typeof window === 'undefined') return;
      if (window.location.pathname.replace(/\/+$/, '') !== '/auth/verify-email') return;
      try {
        const currentUrl = new URL(window.location.href);
        const sensitiveKeys = [
          'token_hash',
          'type',
          'code',
          'token',
          'access_token',
          'refresh_token',
          'error',
          'error_code',
          'error_description',
        ];
        let mutated = false;
        for (const key of sensitiveKeys) {
          if (currentUrl.searchParams.has(key)) {
            currentUrl.searchParams.delete(key);
            mutated = true;
          }
        }
        if (currentUrl.hash) {
          currentUrl.hash = '';
          mutated = true;
        }
        if (mutated) {
          window.history.replaceState(
            window.history.state,
            '',
            `${currentUrl.pathname}${currentUrl.search}`
          );
        }
      } catch {
        window.history.replaceState(window.history.state, '', '/auth/verify-email');
      }
    };

    void (async () => {
      try {
        const result = await completeEmailVerificationCallback(search, hash);
        clearSensitiveVerificationParamsFromUrl();
        if (!isMountedRef.current) return;

        if (result.status === 'verified' && result.user) {
          setVerifyStatus('verified');
          setVerifyFeedback({
            type: 'success',
            message: 'Email verified! Redirecting you into Syntonía...',
          });
          await syncAuthUser(result.user);
          if (isMountedRef.current) {
            navigate(result.destination || resolvePostAuthDestination(result.user), {
              replace: true,
            });
          }
          return;
        }

        if (result.status === 'error') {
          setVerifyStatus('error');
          setVerifyFeedback({
            type: 'error',
            message:
              result.error ||
              'We could not verify your email link. Request a new verification email or log in.',
          });
          return;
        }

        setVerifyStatus('pending');
      } catch {
        clearSensitiveVerificationParamsFromUrl();
        if (!isMountedRef.current) return;
        setVerifyStatus('error');
        setVerifyFeedback({
          type: 'error',
          message:
            'We could not verify your email link. Request a new verification email or log in.',
        });
      }
    })();
  }, [
    activeMode,
    isDemoAuthenticated,
    location.hash,
    location.search,
    navigate,
    syncAuthUser,
    user,
    verifyStatus,
  ]);

  const handleResendVerificationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (resendSubmitting) return;
    setVerifyFeedback(null);
    setResendSubmitting(true);
    const submittedEmail = resendEmailInput.trim().toLowerCase();
    try {
      const result = await resendVerificationEmail(resendEmailInput);
      if (!isMountedRef.current) return;
      if (result.error) {
        setVerifyFeedback({ type: 'error', message: result.error });
        return;
      }
      if (result.ok) {
        if (submittedEmail) {
          setPendingVerifyTarget({ email: submittedEmail, source: 'resend' });
        }
        setVerifyFeedback({
          type: 'info',
          message:
            result.info ||
            'If an unverified account exists for this email address, a new verification link has been requested. Please check your inbox and spam folder. If your account is already verified, try signing in.',
        });
        return;
      }
      if (result.info) {
        setVerifyFeedback({ type: 'info', message: result.info });
      }
    } finally {
      if (isMountedRef.current) {
        setResendSubmitting(false);
      }
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (regSubmitting) return;
    setRegFeedback(null);

    const fieldErrors = validateSignUpFieldErrors({
      firstName,
      lastName,
      email,
      phone,
      password,
      confirmPassword,
      dob,
      acceptedTerms,
    });
    if (Object.keys(fieldErrors).length > 0) {
      setRegErrors(fieldErrors);
      return;
    }

    setRegErrors({});
    setRegSubmitting(true);

    try {
      const result = await submitSignUp({
        firstName,
        lastName,
        email,
        phone,
        password,
        confirmPassword,
        dob,
        acceptedTerms,
      });

      if (result.error) {
        setRegFeedback({ type: 'error', message: result.error });
        return;
      }
      if (result.ok && result.user) {
        await syncAuthUser(result.user);
        navigate(result.destination || '/onboarding/username', { replace: true });
        return;
      }
      if (result.requiresVerification) {
        navigate('/auth/verify-email', {
          state: {
            email: email.trim().toLowerCase(),
            info: result.info,
          },
        });
        return;
      }
      if (result.info) {
        setRegFeedback({ type: 'info', message: result.info });
      }
    } finally {
      setRegSubmitting(false);
    }
  };

  const handleGoogleContinue = async () => {
    setRegFeedback(null);
    const result = await initiateGoogleOAuth();
    if (result.ok && result.user) {
      await syncAuthUser(result.user);
      navigate(result.destination || '/', { replace: true });
      return;
    }
    if (result.error) {
      setRegFeedback({ type: 'error', message: result.error });
      return;
    }
    if (result.info) {
      setRegFeedback({ type: 'info', message: result.info });
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loginSubmitting || demoLoginSubmitting) return;
    setLoginFeedback(null);
    setLoginSubmitting(true);

    try {
      const result = await submitLogin({
        identifier: loginIdentifier,
        password: loginPassword,
      });

      if (result.error) {
        setLoginFeedback({ type: 'error', message: result.error });
        return;
      }
      if (result.ok && result.user) {
        await syncAuthUser(result.user);
        navigate(result.destination || '/', { replace: true });
        return;
      }
      if (result.info) {
        setLoginFeedback({ type: 'info', message: result.info });
      }
    } finally {
      setLoginSubmitting(false);
    }
  };

  const handleExploreDemoLogin = async (source: 'welcome' | 'login' = 'login') => {
    if (loginSubmitting || demoLoginSubmitting) return;
    const setTargetFeedback = source === 'welcome' ? setWelcomeFeedback : setLoginFeedback;
    setTargetFeedback(null);
    setDemoLoginSubmitting(true);

    try {
      const result = await submitDemoLogin();
      if (!isMountedRef.current) return;

      if (result.error) {
        setTargetFeedback({ type: 'error', message: result.error });
        return;
      }
      if (result.ok && result.user) {
        await syncAuthUser(result.user);
        if (isMountedRef.current) {
          navigate(result.destination || '/', { replace: true });
        }
        return;
      }
      if (result.info) {
        setTargetFeedback({ type: 'info', message: result.info });
      }
    } catch {
      if (isMountedRef.current) {
        setTargetFeedback({
          type: 'error',
          message: 'Unable to sign in to the shared demo account right now. Please try again.',
        });
      }
    } finally {
      if (isMountedRef.current) {
        setDemoLoginSubmitting(false);
      }
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (resetSubmitting) return;
    setResetFeedback(null);
    setResetSubmitting(true);

    try {
      const result = await submitPasswordReset(resetEmail);
      if (result.error) {
        setResetFeedback({ type: 'error', message: result.error });
        return;
      }
      if (result.ok) {
        setResetFeedback({
          type: 'success',
          message:
            result.info ||
            'A password recovery link has been sent to your registered email address.',
        });
        return;
      }
      if (result.info) {
        setResetFeedback({ type: 'info', message: result.info });
      }
    } finally {
      setResetSubmitting(false);
    }
  };

  const handleDemoEnter = async (
    modeKey: 'tenant' | 'new-onboarding',
    targetPath: string
  ) => {
    if (!isDemoAuthAllowed() || demoSwitching) return;
    setDemoSwitching(modeKey);
    try {
      await switchDemoAccount(modeKey);
      navigate(targetPath, { replace: true });
    } finally {
      setDemoSwitching(null);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-white text-slate-900 flex flex-col">
      <AnimatePresence mode="wait">
        {activeMode === 'welcome' && (
          <motion.main
            key="welcome"
            initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 10 }}
            animate={prefersReduced ? { opacity: 1 } : { opacity: 1, y: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -8 }}
            transition={{ duration: 0.22, ease: EASE_SMOOTH }}
            className="flex-1 flex flex-col justify-between w-full max-w-[440px] mx-auto px-6 py-8 sm:py-12"
          >
            {/* Top spacer to keep center hero optically balanced on mobile */}
            <div className="h-6 sm:h-8" aria-hidden="true" />

            <div className="flex flex-col items-center text-center">
              <SyntoniaAppIcon size="lg" />

              <img
                src="/assets/Syntonia_Blue_Logo_Mark.png"
                alt="Syntonía"
                className="mt-5 h-7 sm:h-8 w-auto object-contain select-none"
              />

              <p className="mt-4 text-[15px] text-slate-600 leading-relaxed max-w-[330px]">
                Find your space. Connect with people. Rent with confidence.
              </p>

              <div className="w-full mt-9 space-y-3">
                {welcomeFeedback && (
                  <div className="text-left">
                    <FormFeedbackBanner
                      type={welcomeFeedback.type}
                      message={welcomeFeedback.message}
                    />
                  </div>
                )}

                <motion.button
                  type="button"
                  disabled={demoLoginSubmitting}
                  onClick={() => handleExploreDemoLogin('welcome')}
                  whileTap={{ scale: 0.985 }}
                  transition={SPRING_TACTILE}
                  className="w-full h-12 rounded-full bg-[#0509F9] hover:bg-[#0407d4] disabled:opacity-60 text-white font-semibold text-[15px] flex items-center justify-center gap-2 transition-colors shadow-sm shadow-[#0509F9]/20 cursor-pointer"
                >
                  {demoLoginSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Signing into demo...</span>
                    </>
                  ) : (
                    <>
                      <Compass className="w-4 h-4" />
                      <span>Explore Demo</span>
                    </>
                  )}
                </motion.button>

                <p className="text-[11px] text-slate-500 pb-1">
                  Shared preview member account · No registration required
                </p>

                <motion.div whileTap={{ scale: 0.985 }} transition={SPRING_TACTILE}>
                  <Link
                    to="/auth/register"
                    className="w-full h-12 rounded-full bg-white border border-[#0509F9] hover:bg-[#EEF1FF]/50 text-[#0509F9] font-semibold text-[15px] flex items-center justify-center transition-colors"
                  >
                    Create New Account
                  </Link>
                </motion.div>

                <motion.div whileTap={{ scale: 0.985 }} transition={SPRING_TACTILE}>
                  <Link
                    to="/auth/login"
                    className="w-full h-12 rounded-full bg-white border border-slate-200 hover:border-[#0509F9] hover:bg-[#EEF1FF]/30 text-slate-800 hover:text-[#0509F9] font-semibold text-[15px] flex items-center justify-center transition-colors"
                  >
                    Log In
                  </Link>
                </motion.div>
              </div>
            </div>

            <footer className="pt-6 text-center">
              <p className="text-xs font-medium text-[#0509F9]/80 tracking-tight">
                The Smarter Way to Rent.
              </p>
            </footer>
          </motion.main>
        )}

        {activeMode === 'register' && (
          <motion.div
            key="register"
            initial={prefersReduced ? { opacity: 0 } : { opacity: 0, x: 14 }}
            animate={prefersReduced ? { opacity: 1 } : { opacity: 1, x: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, x: -12 }}
            transition={{ duration: 0.22, ease: EASE_SMOOTH }}
            className="flex-1 flex flex-col w-full max-w-[460px] mx-auto px-5 sm:px-6 pb-10"
          >
            <header className="h-14 flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => navigate('/auth')}
                aria-label="Back to Welcome"
                className="w-11 h-11 -ml-2 rounded-full flex items-center justify-center text-slate-700 hover:bg-slate-100 active:scale-95 transition-all cursor-pointer"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <SyntoniaAppIcon size="sm" />
              <div className="w-11" aria-hidden="true" />
            </header>

            <div className="mt-3 mb-5">
              <h1 className="font-display font-bold text-2xl text-slate-950 tracking-tight">
                Create New Account
              </h1>
            </div>

            <form onSubmit={handleRegisterSubmit} noValidate className="space-y-4">
              {regFeedback && (
                <FormFeedbackBanner
                  type={regFeedback.type}
                  message={regFeedback.message}
                />
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="reg-first-name"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    First name
                  </label>
                  <input
                    id="reg-first-name"
                    type="text"
                    autoComplete="given-name"
                    required
                    value={firstName}
                    onChange={(e) => {
                      setFirstName(e.target.value);
                      if (regErrors.firstName) setRegErrors((prev) => ({ ...prev, firstName: undefined }));
                    }}
                    placeholder="First name"
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0509F9] focus:ring-2 focus:ring-[#0509F9]/15 transition-all"
                  />
                  <FieldError message={regErrors.firstName} />
                </div>
                <div>
                  <label
                    htmlFor="reg-last-name"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Last name
                  </label>
                  <input
                    id="reg-last-name"
                    type="text"
                    autoComplete="family-name"
                    required
                    value={lastName}
                    onChange={(e) => {
                      setLastName(e.target.value);
                      if (regErrors.lastName) setRegErrors((prev) => ({ ...prev, lastName: undefined }));
                    }}
                    placeholder="Last name"
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0509F9] focus:ring-2 focus:ring-[#0509F9]/15 transition-all"
                  />
                  <FieldError message={regErrors.lastName} />
                </div>
              </div>

              <div>
                <label
                  htmlFor="reg-email"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Email address
                </label>
                <input
                  id="reg-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (regErrors.email) setRegErrors((prev) => ({ ...prev, email: undefined }));
                  }}
                  placeholder="you@example.com"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0509F9] focus:ring-2 focus:ring-[#0509F9]/15 transition-all"
                />
                <FieldError message={regErrors.email} />
              </div>

              <div>
                <label
                  htmlFor="reg-phone"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Phone number
                </label>
                <input
                  id="reg-phone"
                  type="tel"
                  autoComplete="tel"
                  inputMode="tel"
                  required
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value.replace(/[^0-9+\s()-]/g, ''));
                    if (regErrors.phone) setRegErrors((prev) => ({ ...prev, phone: undefined }));
                  }}
                  placeholder="0801 234 5678"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0509F9] focus:ring-2 focus:ring-[#0509F9]/15 transition-all"
                />
                <FieldError message={regErrors.phone} />
              </div>

              <div>
                <label
                  htmlFor="reg-dob"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Date of birth
                </label>
                <input
                  id="reg-dob"
                  type="date"
                  autoComplete="bday"
                  required
                  value={dob}
                  onChange={(e) => {
                    setDob(e.target.value);
                    if (regErrors.dob) setRegErrors((prev) => ({ ...prev, dob: undefined }));
                  }}
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-[#0509F9] focus:ring-2 focus:ring-[#0509F9]/15 transition-all"
                />
                <FieldError message={regErrors.dob} />
              </div>

              <div>
                <label
                  htmlFor="reg-password"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    id="reg-password"
                    type={showRegPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (regErrors.password) setRegErrors((prev) => ({ ...prev, password: undefined }));
                    }}
                    placeholder="Create a password"
                    className="w-full h-11 pl-3.5 pr-12 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0509F9] focus:ring-2 focus:ring-[#0509F9]/15 transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowRegPassword((v) => !v)}
                    aria-label={showRegPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-0 top-0 h-11 w-11 flex items-center justify-center text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    {showRegPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <FieldError message={regErrors.password} />
              </div>

              <div>
                <label
                  htmlFor="reg-confirm-password"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Confirm password
                </label>
                <div className="relative">
                  <input
                    id="reg-confirm-password"
                    type={showConfirmPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      if (regErrors.confirmPassword) {
                        setRegErrors((prev) => ({ ...prev, confirmPassword: undefined }));
                      }
                    }}
                    placeholder="Re-enter your password"
                    className="w-full h-11 pl-3.5 pr-12 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0509F9] focus:ring-2 focus:ring-[#0509F9]/15 transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((v) => !v)}
                    aria-label={
                      showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'
                    }
                    className="absolute right-0 top-0 h-11 w-11 flex items-center justify-center text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    {showConfirmPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
                <FieldError message={regErrors.confirmPassword} />
              </div>

              <div className="pt-1">
                <label className="flex items-start gap-3 text-xs text-slate-700 leading-relaxed cursor-pointer">
                  <input
                    type="checkbox"
                    checked={acceptedTerms}
                    onChange={(e) => {
                      setAcceptedTerms(e.target.checked);
                      if (regErrors.acceptedTerms) {
                        setRegErrors((prev) => ({ ...prev, acceptedTerms: undefined }));
                      }
                    }}
                    className="mt-0.5 w-4 h-4 rounded border-slate-300 text-[#0509F9] focus:ring-[#0509F9] shrink-0"
                  />
                  <span>
                    I confirm I am at least 18 years old and agree to Syntonía&apos;s{' '}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        setShowTermsModal(true);
                      }}
                      className="font-semibold text-[#0509F9] hover:underline cursor-pointer"
                    >
                      Terms of Service and Privacy Policy
                    </button>
                    .
                  </span>
                </label>
                <FieldError message={regErrors.acceptedTerms} />
              </div>

              <motion.button
                type="submit"
                disabled={regSubmitting}
                whileTap={{ scale: 0.985 }}
                transition={SPRING_TACTILE}
                className="w-full h-12 rounded-full bg-[#0509F9] hover:bg-[#0407d4] disabled:opacity-60 text-white font-semibold text-[15px] flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {regSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Creating account...</span>
                  </>
                ) : (
                  <span>Create Account</span>
                )}
              </motion.button>
            </form>

            <div className="my-4 flex items-center gap-3">
              <div className="h-px flex-1 bg-slate-200" />
              <span className="text-xs font-medium text-slate-400 uppercase tracking-wider">
                or
              </span>
              <div className="h-px flex-1 bg-slate-200" />
            </div>

            <motion.button
              type="button"
              onClick={handleGoogleContinue}
              whileTap={{ scale: 0.985 }}
              transition={SPRING_TACTILE}
              className="w-full h-12 rounded-full bg-white border border-slate-200 hover:border-slate-300 hover:bg-slate-50 text-slate-800 font-semibold text-[15px] flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
              <span>Continue with Google</span>
            </motion.button>

            <div className="mt-6 text-center text-sm text-slate-600">
              Already have an account?{' '}
              <Link to="/auth/login" className="font-semibold text-[#0509F9] hover:underline">
                Log In
              </Link>
            </div>
          </motion.div>
        )}

        {activeMode === 'login' && (
          <motion.div
            key="login"
            initial={prefersReduced ? { opacity: 0 } : { opacity: 0, x: 14 }}
            animate={prefersReduced ? { opacity: 1 } : { opacity: 1, x: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, x: -12 }}
            transition={{ duration: 0.22, ease: EASE_SMOOTH }}
            className="flex-1 flex flex-col w-full max-w-[440px] mx-auto px-5 sm:px-6 pb-10"
          >
            <header className="h-14 flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => navigate('/auth')}
                aria-label="Back to Welcome"
                className="w-11 h-11 -ml-2 rounded-full flex items-center justify-center text-slate-700 hover:bg-slate-100 active:scale-95 transition-all cursor-pointer"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <div className="w-11" aria-hidden="true" />
            </header>

            <div className="mt-2 mb-7 flex flex-col items-center text-center">
              <SyntoniaAppIcon size="md" />
              <h1 className="mt-4 font-display font-bold text-2xl text-slate-950 tracking-tight">
                Log in to Syntonía
              </h1>
            </div>

            <form onSubmit={handleLoginSubmit} noValidate className="space-y-4">
              {loginFeedback && (
                <FormFeedbackBanner
                  type={loginFeedback.type}
                  message={loginFeedback.message}
                />
              )}

              <div>
                <label
                  htmlFor="login-identifier"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Email address or phone number
                </label>
                <input
                  id="login-identifier"
                  type="text"
                  autoComplete="username"
                  required
                  value={loginIdentifier}
                  onChange={(e) => setLoginIdentifier(e.target.value)}
                  placeholder="Email address or phone number"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0509F9] focus:ring-2 focus:ring-[#0509F9]/15 transition-all"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="login-password"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Password
                  </label>
                  <Link
                    to="/auth/forgot-password"
                    className="text-xs font-semibold text-[#0509F9] hover:underline"
                  >
                    Forgot Password?
                  </Link>
                </div>
                <div className="relative">
                  <input
                    id="login-password"
                    type={showLoginPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full h-11 pl-3.5 pr-12 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0509F9] focus:ring-2 focus:ring-[#0509F9]/15 transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPassword((v) => !v)}
                    aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-0 top-0 h-11 w-11 flex items-center justify-center text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    {showLoginPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <motion.button
                type="submit"
                disabled={loginSubmitting || demoLoginSubmitting}
                whileTap={{ scale: 0.985 }}
                transition={SPRING_TACTILE}
                className="w-full h-12 rounded-full bg-[#0509F9] hover:bg-[#0407d4] disabled:opacity-60 text-white font-semibold text-[15px] flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {loginSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Checking credentials...</span>
                  </>
                ) : (
                  <span>Log In</span>
                )}
              </motion.button>
            </form>

            <div className="mt-5 text-center text-sm text-slate-600">
              Don&apos;t have an account?{' '}
              <Link to="/auth/register" className="font-semibold text-[#0509F9] hover:underline">
                Create New Account
              </Link>
            </div>

            {isSupabaseAuthConfigured() && (
              <div className="mt-7 pt-6 border-t border-slate-100">
                <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                  <div className="space-y-1">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#0509F9]">
                      Investor Preview · Shared Demo Account
                    </p>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Preview Syntonía immediately using our shared demonstration member account with sample data—no sign-up or email verification required.
                    </p>
                  </div>

                  <motion.button
                    type="button"
                    disabled={loginSubmitting || demoLoginSubmitting}
                    onClick={() => handleExploreDemoLogin('login')}
                    whileTap={{ scale: 0.985 }}
                    transition={SPRING_TACTILE}
                    className="w-full h-11 rounded-full bg-white border border-[#0509F9] hover:bg-[#EEF1FF] disabled:opacity-60 text-[#0509F9] font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    {demoLoginSubmitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Signing into demo...</span>
                      </>
                    ) : (
                      <>
                        <Compass className="w-4 h-4" />
                        <span>Explore Demo</span>
                      </>
                    )}
                  </motion.button>
                </div>
              </div>
            )}

            {/* Development-only Preview Demo Access when explicitly opted in */}
            {isDemoAuthAllowed() && (
              <div className="mt-8 pt-6 border-t border-slate-100">
                <div className="flex items-center justify-between mb-3">
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    Preview Demo Access
                  </p>
                  <span className="text-[11px] text-slate-400">Development preview</span>
                </div>

                <div className="space-y-2">
                  <button
                    type="button"
                    disabled={Boolean(demoSwitching)}
                    onClick={() => handleDemoEnter('tenant', '/')}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 hover:border-[#0509F9] bg-white flex items-center justify-between text-left transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <div>
                      <p className="text-xs font-semibold text-slate-900">Ordinary Tenant</p>
                      <p className="text-[11px] text-slate-500">adaeze.chukwu@example.ng</p>
                    </div>
                    {demoSwitching === 'tenant' ? (
                      <Loader2 className="w-4 h-4 text-[#0509F9] animate-spin" />
                    ) : (
                      <span className="text-xs font-semibold text-[#0509F9]">Enter</span>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={Boolean(demoSwitching)}
                    onClick={() => handleDemoEnter('new-onboarding', '/onboarding/username')}
                    className="w-full px-4 py-2.5 rounded-xl border border-dashed border-slate-300 hover:border-[#0509F9] bg-white flex items-center justify-between text-left transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <div>
                      <p className="text-xs font-semibold text-slate-800">
                        Preview 4-Step Onboarding
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Starts fresh at Step 1 (Username → Avatar → Interests → Community)
                      </p>
                    </div>
                    {demoSwitching === 'new-onboarding' ? (
                      <Loader2 className="w-4 h-4 text-[#0509F9] animate-spin" />
                    ) : (
                      <span className="text-xs font-semibold text-[#0509F9]">Start</span>
                    )}
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        )}

        {activeMode === 'forgot-password' && (
          <motion.div
            key="forgot-password"
            initial={prefersReduced ? { opacity: 0 } : { opacity: 0, x: 14 }}
            animate={prefersReduced ? { opacity: 1 } : { opacity: 1, x: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, x: -12 }}
            transition={{ duration: 0.22, ease: EASE_SMOOTH }}
            className="flex-1 flex flex-col w-full max-w-[440px] mx-auto px-5 sm:px-6 pb-10"
          >
            <header className="h-14 flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => navigate('/auth/login')}
                aria-label="Back to Log In"
                className="w-11 h-11 -ml-2 rounded-full flex items-center justify-center text-slate-700 hover:bg-slate-100 active:scale-95 transition-all cursor-pointer"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <SyntoniaAppIcon size="sm" />
              <div className="w-11" aria-hidden="true" />
            </header>

            <div className="mt-6 mb-6">
              <div className="w-12 h-12 rounded-2xl bg-[#EEF1FF] flex items-center justify-center text-[#0509F9] mb-4">
                <Lock className="w-5 h-5" />
              </div>
              <h1 className="font-display font-bold text-2xl text-slate-950 tracking-tight">
                Forgot Password
              </h1>
              <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                Enter the email address associated with your Syntonía account to initiate password recovery.
              </p>
            </div>

            <form onSubmit={handleForgotSubmit} noValidate className="space-y-4">
              {resetFeedback && (
                <FormFeedbackBanner
                  type={resetFeedback.type}
                  message={resetFeedback.message}
                />
              )}

              <div>
                <label
                  htmlFor="reset-email"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Email address
                </label>
                <input
                  id="reset-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0509F9] focus:ring-2 focus:ring-[#0509F9]/15 transition-all"
                />
              </div>

              <motion.button
                type="submit"
                disabled={resetSubmitting}
                whileTap={{ scale: 0.985 }}
                transition={SPRING_TACTILE}
                className="w-full h-12 rounded-full bg-[#0509F9] hover:bg-[#0407d4] disabled:opacity-60 text-white font-semibold text-[15px] flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {resetSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Validating email...</span>
                  </>
                ) : (
                  <span>Send Recovery Link</span>
                )}
              </motion.button>
            </form>

            <div className="mt-6 text-center">
              <Link
                to="/auth/login"
                className="text-sm font-semibold text-[#0509F9] hover:underline"
              >
                Return to Log In
              </Link>
            </div>
          </motion.div>
        )}

        {activeMode === 'verify-email' && (
          <motion.div
            key="verify-email"
            initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 10 }}
            animate={prefersReduced ? { opacity: 1 } : { opacity: 1, y: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -8 }}
            transition={{ duration: 0.22, ease: EASE_SMOOTH }}
            className="flex-1 flex flex-col w-full max-w-[440px] mx-auto px-5 sm:px-6 pb-10"
          >
            <header className="h-14 flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => navigate('/auth')}
                aria-label="Back to Welcome"
                className="w-11 h-11 -ml-2 rounded-full flex items-center justify-center text-slate-700 hover:bg-slate-100 active:scale-95 transition-all cursor-pointer"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <SyntoniaAppIcon size="sm" />
              <div className="w-11" aria-hidden="true" />
            </header>

            <div className="mt-8 space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-[#EEF1FF] flex items-center justify-center text-[#0509F9]">
                {verifyStatus === 'verifying' ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : verifyStatus === 'verified' ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                ) : (
                  <Mail className="w-5 h-5" />
                )}
              </div>

              <h1 className="font-display font-bold text-2xl text-slate-950 tracking-tight">
                {verifyStatus === 'verifying'
                  ? 'Verifying your email...'
                  : verifyStatus === 'verified'
                  ? 'Email verified'
                  : verifyStatus === 'error'
                  ? 'Verification could not be completed'
                  : 'Check your email inbox'}
              </h1>

              <p className="text-sm text-slate-600 leading-relaxed">
                {verifyStatus === 'verifying'
                  ? 'Please wait while we confirm your email link and prepare your Syntonía session.'
                  : verifyStatus === 'verified'
                  ? 'Your email address is confirmed. Taking you into Syntonía now.'
                  : verifyStatus === 'error'
                  ? 'Your verification link may have expired, already been used, or become invalid. You can request a fresh link below or sign in if your account is already confirmed.'
                  : pendingVerifyTarget?.source === 'signup'
                  ? `Check the inbox for ${pendingVerifyTarget.email} and open your confirmation link to verify your email and continue into Syntonía.`
                  : pendingVerifyTarget?.source === 'resend'
                  ? `A verification link was requested for ${pendingVerifyTarget.email}. Open the link once it arrives to verify your account and continue into Syntonía.`
                  : 'Open the confirmation link from your email to verify your account, or enter your registered email address below to request a new verification link.'}
              </p>

              {verifyFeedback ? (
                <FormFeedbackBanner
                  type={verifyFeedback.type}
                  message={verifyFeedback.message}
                />
              ) : !isSupabaseAuthConfigured() ? (
                <FormFeedbackBanner
                  type="info"
                  message="Email verification completes automatically once Supabase Auth is configured."
                />
              ) : null}

              {isSupabaseAuthConfigured() &&
                verifyStatus !== 'verifying' &&
                verifyStatus !== 'verified' && (
                  <form
                    onSubmit={handleResendVerificationSubmit}
                    noValidate
                    className="pt-2 space-y-3 border-t border-slate-100"
                  >
                    <div>
                      <label
                        htmlFor="resend-verify-email"
                        className="block text-xs font-semibold text-slate-700 mb-1.5"
                      >
                        Didn&apos;t receive the email or link expired?
                      </label>
                      <input
                        id="resend-verify-email"
                        type="email"
                        autoComplete="email"
                        required
                        value={resendEmailInput}
                        onChange={(e) => setResendEmailInput(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0509F9] focus:ring-2 focus:ring-[#0509F9]/15 transition-all"
                      />
                    </div>
                    <motion.button
                      type="submit"
                      disabled={resendSubmitting}
                      whileTap={{ scale: 0.985 }}
                      transition={SPRING_TACTILE}
                      className="w-full h-11 rounded-full border border-[#0509F9] text-[#0509F9] hover:bg-[#EEF1FF]/50 disabled:opacity-60 font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      {resendSubmitting ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Sending verification email...</span>
                        </>
                      ) : (
                        <span>Resend Verification Email</span>
                      )}
                    </motion.button>
                  </form>
                )}

              <div className="pt-2 space-y-3">
                <Link
                  to="/auth/login"
                  className="w-full h-12 rounded-full bg-[#0509F9] hover:bg-[#0407d4] text-white font-semibold text-[15px] flex items-center justify-center transition-colors"
                >
                  Return to Log In
                </Link>
                <Link
                  to="/auth"
                  className="w-full h-11 rounded-full border border-slate-200 text-slate-700 font-semibold text-sm flex items-center justify-center hover:border-[#0509F9] transition-colors"
                >
                  Back to Welcome
                </Link>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Terms of Service & Privacy Policy Modal */}
      <AnimatedModal
        isOpen={showTermsModal}
        onClose={() => setShowTermsModal(false)}
        ariaLabelledBy="terms-modal-title"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 id="terms-modal-title" className="font-display font-bold text-lg text-slate-950">
            Terms of Service &amp; Privacy Policy
          </h2>
          <button
            type="button"
            onClick={() => setShowTermsModal(false)}
            aria-label="Close Terms modal"
            className="w-9 h-9 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3 text-xs text-slate-600 leading-relaxed">
          <p>
            <strong className="text-slate-900">1. Eligibility &amp; Account Integrity:</strong>{' '}
            Syntonía accounts are restricted to adults aged 18 years and older. Each email address may hold one individual account.
          </p>
          <p>
            <strong className="text-slate-900">2. Ordinary Accounts vs. Partners:</strong>{' '}
            Standard sign-up creates a general community and tenant account. Property listing access requires a separate Partner Portal application and administrative approval.
          </p>
          <p>
            <strong className="text-slate-900">3. Rental Safety &amp; Advocacy:</strong>{' '}
            All official property transactions should go through verified Syntonía channels so Tenant Advocacy coverage can track records properly.
          </p>
          <p>
            <strong className="text-slate-900">4. Privacy Commitment:</strong>{' '}
            Your personal contact details (email and phone number) are never shared publicly on community timelines or property request feeds.
          </p>
        </div>

        <div className="pt-2 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => setShowTermsModal(false)}
            className="px-4 h-10 rounded-full border border-slate-200 text-xs font-semibold text-slate-700 hover:border-slate-300 cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => {
              setAcceptedTerms(true);
              setShowTermsModal(false);
            }}
            className="px-5 h-10 rounded-full bg-[#0509F9] text-white text-xs font-semibold hover:bg-[#0407d4] cursor-pointer"
          >
            Accept &amp; Continue
          </button>
        </div>
      </AnimatedModal>
    </div>
  );
};
