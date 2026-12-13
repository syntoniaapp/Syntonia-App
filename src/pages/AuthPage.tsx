import React, { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Building2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  X,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useSyntonia } from '../context/SyntoniaContext';
import { SyntoniaAppIcon } from '../components/auth/SyntoniaAppIcon';
import {
  AuthSignUpFieldErrors,
  initiateGoogleOAuth,
  isSupabaseAuthConfigured,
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

export const AuthPage: React.FC = () => {
  const { mode } = useParams<{ mode?: string }>();
  const activeMode: AuthScreenMode =
    mode === 'register' ||
    mode === 'login' ||
    mode === 'forgot-password' ||
    mode === 'verify-email'
      ? mode
      : 'welcome';

  const navigate = useNavigate();
  const prefersReduced = useReducedMotion();
  const { switchDemoAccount, syncAuthUser } = useSyntonia();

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

  // Log-In state
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [loginSubmitting, setLoginSubmitting] = useState(false);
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
        navigate('/auth/verify-email');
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
    if (loginSubmitting) return;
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
    modeKey: 'tenant' | 'approved-partner' | 'admin' | 'new-onboarding',
    targetPath: string,
    role?: 'Landlord'
  ) => {
    if (isSupabaseAuthConfigured() || demoSwitching) return;
    setDemoSwitching(modeKey);
    try {
      await switchDemoAccount(modeKey, role);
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
                <motion.div whileTap={{ scale: 0.985 }} transition={SPRING_TACTILE}>
                  <Link
                    to="/auth/register"
                    className="w-full h-12 rounded-full bg-[#0509F9] hover:bg-[#0407d4] text-white font-semibold text-[15px] flex items-center justify-center transition-colors shadow-sm shadow-[#0509F9]/20"
                  >
                    Create New Account
                  </Link>
                </motion.div>

                <motion.div whileTap={{ scale: 0.985 }} transition={SPRING_TACTILE}>
                  <Link
                    to="/auth/login"
                    className="w-full h-12 rounded-full bg-white border border-[#0509F9] hover:bg-[#EEF1FF]/50 text-[#0509F9] font-semibold text-[15px] flex items-center justify-center transition-colors"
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
                disabled={loginSubmitting}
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

            {/* Clearly separated Preview Demo Access while Supabase Auth awaits connection */}
            {!isSupabaseAuthConfigured() && (
              <div className="mt-8 pt-6 border-t border-slate-100">
                <div className="flex items-center justify-between mb-3">
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    Preview Demo Access
                  </p>
                  <span className="text-[11px] text-slate-400">Select a role to preview</span>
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
                    onClick={() => handleDemoEnter('approved-partner', '/partner-space', 'Landlord')}
                    className="w-full px-4 py-2.5 rounded-xl border border-[#0509F9]/25 bg-[#EEF1FF]/50 hover:bg-[#EEF1FF] flex items-center justify-between text-left transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <div className="flex items-center gap-2.5">
                      <Building2 className="w-4 h-4 text-[#0509F9] shrink-0" />
                      <div>
                        <p className="text-xs font-semibold text-[#0509F9]">Approved Partner</p>
                        <p className="text-[11px] text-slate-600">chidi.partner@syntonia.ng</p>
                      </div>
                    </div>
                    {demoSwitching === 'approved-partner' ? (
                      <Loader2 className="w-4 h-4 text-[#0509F9] animate-spin" />
                    ) : (
                      <span className="text-xs font-semibold text-[#0509F9]">Enter</span>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={Boolean(demoSwitching)}
                    onClick={() => handleDemoEnter('admin', '/admin')}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 hover:border-[#0509F9] flex items-center justify-between text-left transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <div className="flex items-center gap-2.5">
                      <ShieldCheck className="w-4 h-4 text-[#0B1238] shrink-0" />
                      <div>
                        <p className="text-xs font-semibold text-[#0B1238]">Syntonía Admin</p>
                        <p className="text-[11px] text-slate-500">operations@syntonia.ng</p>
                      </div>
                    </div>
                    {demoSwitching === 'admin' ? (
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
                <Mail className="w-5 h-5" />
              </div>
              <h1 className="font-display font-bold text-2xl text-slate-950 tracking-tight">
                Verify your account
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed">
                New accounts verify their email address before full activation. One email address is linked to one Syntonía account.
              </p>

              <FormFeedbackBanner
                type="info"
                message="Email and phone verification will complete automatically once Supabase Auth is connected."
              />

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
