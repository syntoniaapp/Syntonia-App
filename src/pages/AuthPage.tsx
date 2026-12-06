import React, { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  Lock,
  Mail,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { SyntoniaLogo } from '../components/common/SyntoniaLogo';
import { GlobalBackButton } from '../components/common/GlobalBackButton';
import { useSyntonia } from '../context/SyntoniaContext';
import { calculateAgeFromDob, NIGERIAN_STATES } from '../utils/format';
import { EASE_SMOOTH, FormFeedbackBanner, SPRING_TACTILE } from '../components/common/MotionPrimitives';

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
  const { loginDemo, registerDemo, switchDemoAccount } = useSyntonia();

  // Registration state
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [dob, setDob] = useState('');
  const [stateValue, setStateValue] = useState('Lagos');
  const [promoCode, setPromoCode] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [regError, setRegError] = useState<string | null>(null);

  // Login state
  const [loginEmail, setLoginEmail] = useState('adaeze.chukwu@example.ng');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);

  // Forgot password state
  const [resetEmail, setResetEmail] = useState('');
  const [resetSent, setResetSent] = useState(false);

  // Verification resend feedback
  const [resendMessage, setResendMessage] = useState<string | null>(null);

  const handleRegisterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setRegError(null);

    if (!fullName.trim() || !username.trim() || !email.trim() || password.length < 8) {
      setRegError('Complete your full name, username, unique email address, and a password of at least 8 characters.');
      return;
    }

    const age = calculateAgeFromDob(dob);
    if (age === null) {
      setRegError('Enter your date of birth to verify eligibility.');
      return;
    }
    if (age < 18) {
      setRegError(
        'Access denied: Syntonía accounts are restricted to adults aged 18 years and above. This rule will also be enforced server-side.'
      );
      return;
    }

    if (!promoCode.trim()) {
      setRegError('Promotional code is mandatory. Enter a valid referral code or type NONE if you do not have one.');
      return;
    }

    if (!acceptedTerms) {
      setRegError('You must read and actively accept Syntonía Terms and Conditions to continue.');
      return;
    }

    registerDemo({
      fullName: fullName.trim(),
      username: username.trim(),
      email: email.trim(),
      state: stateValue,
      promoCode: promoCode.trim(),
    });
    navigate('/auth/verify-email');
  };

  const handleLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    if (!loginEmail.trim() || !loginPassword.trim()) {
      setLoginError('Enter both your registered email address and password.');
      return;
    }
    loginDemo(loginEmail.trim());
    navigate('/');
  };

  return (
    <div className="min-h-screen bg-[#F6F7FB] flex flex-col lg:flex-row">
      {/* Left Brand Context Panel */}
      <div className="lg:w-[44%] bg-[#0B1238] text-white p-6 sm:p-10 lg:p-12 flex flex-col justify-between">
        <div>
          <Link to="/" className="inline-block">
            <SyntoniaLogo variant="dark" />
          </Link>

          <div className="mt-10 lg:mt-14 max-w-md">
            <p className="text-xs font-medium text-blue-300 uppercase tracking-wider">
              Nigerian PropTech & Community Ecosystem
            </p>
            <h1 className="mt-2 font-display font-bold text-2xl sm:text-3xl leading-tight text-balance">
              Rent with clarity, find trusted roommates, and belong to a real community.
            </h1>
            <p className="mt-3 text-sm text-slate-300 leading-relaxed">
              One account gives you access to property discovery, roommate matching, tenant advocacy support, and daily youth conversations.
            </p>
          </div>

          <div className="mt-8 grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-4 max-w-md">
            <div className="flex items-start gap-3 p-3.5 rounded-xl bg-white/5 border border-white/10">
              <Building2 className="w-5 h-5 text-blue-300 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold">Direct Property Discovery</p>
                <p className="text-xs text-slate-300 mt-0.5">
                  Apartments, shortlets, offices, and shops managed through official Syntonía channels.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3 p-3.5 rounded-xl bg-white/5 border border-white/10">
              <Users className="w-5 h-5 text-blue-300 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold">Community & Roommates</p>
                <p className="text-xs text-slate-300 mt-0.5">
                  Connect with compatible roommates and explore jobs, campus life, and Pulse status.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3 p-3.5 rounded-xl bg-white/5 border border-white/10">
              <ShieldCheck className="w-5 h-5 text-blue-300 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold">Tenant Advocacy</p>
                <p className="text-xs text-slate-300 mt-0.5">
                  Log tenancy issues with trackable reference IDs beyond payment.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-8 pt-6 border-t border-white/10 text-xs text-slate-400">
          Demonstration Auth Preview · Backend database, unique-email enforcement, and server-side 18+ checks connect with Supabase in Phase 2.
        </div>
      </div>

      {/* Right Interactive Auth Form Panel */}
      <div className="flex-1 flex items-center justify-center p-5 sm:p-8 lg:p-12">
        <div className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
          <div className="mb-4">
            <GlobalBackButton />
          </div>
          {/* Navigation Tabs across Auth States */}
          <div className="flex flex-wrap items-center gap-2 pb-5 mb-6 border-b border-slate-100">
            {[
              { id: 'welcome', label: 'Welcome', path: '/auth' },
              { id: 'register', label: 'Create Account', path: '/auth/register' },
              { id: 'login', label: 'Sign In', path: '/auth/login' },
              { id: 'forgot-password', label: 'Reset Password', path: '/auth/forgot-password' },
              { id: 'verify-email', label: 'Verify Email', path: '/auth/verify-email' },
            ].map((tab) => {
              const isActive = activeMode === tab.id;
              return (
                <Link
                  key={tab.id}
                  to={tab.path}
                  className={`relative px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    isActive
                      ? 'text-white'
                      : 'bg-slate-100 text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="auth-mode-tab"
                      transition={SPRING_TACTILE}
                      className="absolute inset-0 rounded-lg bg-[#0509F9]"
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                </Link>
              );
            })}
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={activeMode}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18, ease: EASE_SMOOTH }}
            >
          {activeMode === 'welcome' && (
            <div className="space-y-5">
              <div>
                <h2 className="font-display font-bold text-2xl text-slate-900">
                  Welcome to Syntonía
                </h2>
                <p className="mt-1.5 text-sm text-slate-600">
                  Choose how you want to continue. General users can browse properties, match with roommates, and join the community. Landlords, caretakers, and direct agents apply separately via the Partner Portal.
                </p>
              </div>

              <div className="space-y-3">
                <Link
                  to="/auth/register"
                  className="w-full flex items-center justify-between px-4 py-3.5 rounded-xl bg-[#0509F9] text-white font-semibold text-sm hover:bg-[#0407d4] transition-colors"
                >
                  <span>Create General Account</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  to="/auth/login"
                  className="w-full flex items-center justify-between px-4 py-3.5 rounded-xl border border-slate-200 text-slate-900 font-semibold text-sm hover:border-[#0509F9] transition-colors"
                >
                  <span>Sign In to Existing Account</span>
                  <ArrowRight className="w-4 h-4 text-slate-400" />
                </Link>
                <Link
                  to="/partner"
                  className="w-full flex items-center justify-between px-4 py-3.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 font-medium text-sm hover:bg-slate-100 transition-colors"
                >
                  <span>Apply as a Property Partner (Landlord / Direct Caretaker / Direct Agent)</span>
                  <ArrowRight className="w-4 h-4 text-slate-400" />
                </Link>
              </div>

              <div className="pt-2">
                <Link
                  to="/"
                  className="text-xs font-semibold text-[#0509F9] hover:underline"
                >
                  Continue exploring demonstration app without signing in
                </Link>
              </div>
            </div>
          )}

          {activeMode === 'register' && (
            <form onSubmit={handleRegisterSubmit} className="space-y-4">
              <div>
                <h2 className="font-display font-bold text-xl text-slate-900">
                  Create your Syntonía account
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Adults 18+ only. One unique email address per account.
                </p>
              </div>

              <FormFeedbackBanner type="error" message={regError} />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Adaeze Chukwu"
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm focus:outline-none focus:border-[#0509F9]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Username *
                  </label>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="e.g. adaeze_c"
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm focus:outline-none focus:border-[#0509F9]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Email Address * (One email per account)
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.ng"
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm focus:outline-none focus:border-[#0509F9]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Date of Birth * (18+ required)
                  </label>
                  <input
                    type="date"
                    required
                    value={dob}
                    onChange={(e) => setDob(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm focus:outline-none focus:border-[#0509F9]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    State of Residence *
                  </label>
                  <select
                    value={stateValue}
                    onChange={(e) => setStateValue(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#0509F9]"
                  >
                    {NIGERIAN_STATES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Password * (min. 8 characters)
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Create a strong password"
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm focus:outline-none focus:border-[#0509F9]"
                />
              </div>

              {/* Mandatory Promo Code Field with NONE guidance */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="block text-xs font-semibold text-slate-800">
                    Promotional / Referral Code *
                  </label>
                  <button
                    type="button"
                    onClick={() => setPromoCode('NONE')}
                    className="text-[11px] font-semibold text-[#0509F9] hover:underline cursor-pointer"
                  >
                    Use NONE
                  </button>
                </div>
                <p className="text-[11px] text-slate-600 mb-2">
                  Enter your agent or influencer code. If you do not have one, enter <strong className="font-mono">NONE</strong>.
                </p>
                <input
                  type="text"
                  required
                  value={promoCode}
                  onChange={(e) => setPromoCode(e.target.value)}
                  placeholder="Enter code or NONE"
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-sm font-mono uppercase focus:outline-none focus:border-[#0509F9]"
                />
              </div>

              {/* Scrollable Terms & Conditions */}
              <div>
                <p className="text-xs font-semibold text-slate-700 mb-1">
                  Syntonía Terms & Conditions (Scroll to review)
                </p>
                <div className="h-28 overflow-y-auto p-3 rounded-lg border border-slate-200 bg-slate-50 text-[11px] text-slate-600 leading-relaxed space-y-1.5">
                  <p>1. Eligibility: Users must be at least 18 years old. One email address is restricted to a single account.</p>
                  <p>2. Property Transactions: All rental payments must go through Syntonía designated channels. Private side-payments outside the platform are not covered by rental protections.</p>
                  <p>3. Tenant Advocacy: Syntonía advocates for tenants based on agreed terms and partner cooperation, without guaranteeing specific third-party outcomes.</p>
                  <p>4. Pulse Reputation: Pulse is a non-monetary community reputation metric with zero cash value and cannot be withdrawn or traded.</p>
                  <p>5. Community Conduct: Harassment, fraud, duplicate listings, and spam result in suspension and review.</p>
                </div>
                <label className="mt-2.5 flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={acceptedTerms}
                    onChange={(e) => setAcceptedTerms(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-[#0509F9] focus:ring-[#0509F9]"
                  />
                  <span>
                    I confirm I am 18+ years old and actively accept Syntonía Terms and Conditions (v1.0).
                  </span>
                </label>
              </div>

              <motion.button
                type="submit"
                whileTap={{ scale: 0.98 }}
                transition={SPRING_TACTILE}
                className="w-full h-11 rounded-xl bg-[#0509F9] text-white font-semibold text-sm hover:bg-[#0407d4] transition-colors cursor-pointer"
              >
                Create Account (Demo Preview)
              </motion.button>
            </form>
          )}

          {activeMode === 'login' && (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div>
                <h2 className="font-display font-bold text-xl text-slate-900">
                  Sign in to Syntonía
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Normal session security applies. Rate-limiting protects accounts without locking out legitimate logins.
                </p>
              </div>

              <FormFeedbackBanner type="error" message={loginError} />

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm focus:outline-none focus:border-[#0509F9]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-700">Password</label>
                  <Link
                    to="/auth/forgot-password"
                    className="text-xs font-medium text-[#0509F9] hover:underline"
                  >
                    Forgot password?
                  </Link>
                </div>
                <input
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm focus:outline-none focus:border-[#0509F9]"
                />
              </div>

              <motion.button
                type="submit"
                whileTap={{ scale: 0.98 }}
                transition={SPRING_TACTILE}
                className="w-full h-11 rounded-xl bg-[#0509F9] text-white font-semibold text-sm hover:bg-[#0407d4] transition-colors cursor-pointer"
              >
                Sign In (Demo Session)
              </motion.button>

              <div className="pt-3 border-t border-slate-100 space-y-2">
                <p className="text-[11px] font-semibold text-slate-500">
                  Quick Account Switcher (Testing):
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await switchDemoAccount('tenant');
                      navigate('/');
                    }}
                    className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:border-[#0509F9] hover:text-[#0509F9] cursor-pointer text-left"
                  >
                    <span className="block">Ordinary Tenant</span>
                    <span className="text-[11px] font-normal text-slate-500">adaeze.chukwu@example.ng</span>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await switchDemoAccount('approved-partner', 'Landlord');
                      navigate('/partner-space');
                    }}
                    className="px-3 py-2 rounded-xl border border-[#0509F9]/30 bg-[#EEF1FF]/60 text-xs font-semibold text-[#0509F9] hover:bg-[#EEF1FF] cursor-pointer text-left"
                  >
                    <span className="block">Approved Partner</span>
                    <span className="text-[11px] font-normal text-slate-600">chidi.partner@syntonia.ng</span>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await switchDemoAccount('admin');
                      navigate('/admin');
                    }}
                    className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-[#0B1238] hover:border-[#0509F9] cursor-pointer text-left"
                  >
                    <span className="block">Syntonía Admin</span>
                    <span className="text-[11px] font-normal text-slate-500">operations@syntonia.ng</span>
                  </button>
                </div>
              </div>
            </form>
          )}

          {activeMode === 'forgot-password' && (
            <div className="space-y-4">
              <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center text-[#0509F9]">
                <Lock className="w-5 h-5" />
              </div>
              <h2 className="font-display font-bold text-xl text-slate-900">
                Reset your password
              </h2>
              <p className="text-xs text-slate-600">
                Enter the email address linked to your Syntonía account. In production, a secure Supabase recovery link will be sent.
              </p>

              {resetSent ? (
                <FormFeedbackBanner
                  type="success"
                  message={`Demonstration reset requested: Once connected to Supabase Auth, ${resetEmail} will receive a recovery link.`}
                />
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (resetEmail.trim()) setResetSent(true);
                  }}
                  className="space-y-3"
                >
                  <input
                    type="email"
                    required
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    placeholder="you@example.ng"
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm focus:outline-none focus:border-[#0509F9]"
                  />
                  <motion.button
                    type="submit"
                    whileTap={{ scale: 0.98 }}
                    transition={SPRING_TACTILE}
                    className="w-full h-10 rounded-xl bg-[#0509F9] text-white text-sm font-semibold hover:bg-[#0407d4] transition-colors cursor-pointer"
                  >
                    Send Recovery Link
                  </motion.button>
                </form>
              )}
            </div>
          )}

          {activeMode === 'verify-email' && (
            <div className="space-y-4">
              <div className="w-11 h-11 rounded-xl bg-[#0509F9]/10 flex items-center justify-center text-[#0509F9]">
                <Mail className="w-5 h-5" />
              </div>
              <h2 className="font-display font-bold text-xl text-slate-900">
                Verify your email address
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                This interface previews the email verification step required before full account activation. One email address is permanently tied to one account.
              </p>

              <FormFeedbackBanner type="success" message={resendMessage} />

              <div className="flex flex-col sm:flex-row gap-3 pt-2">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  transition={SPRING_TACTILE}
                  onClick={() =>
                    setResendMessage('Demo notice: Verification email trigger simulated. Backend email delivery connects via Supabase.')
                  }
                  className="flex-1 h-10 rounded-xl border border-slate-200 text-slate-800 text-xs font-semibold hover:border-[#0509F9] transition-colors cursor-pointer"
                >
                  Resend Verification Email
                </motion.button>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  transition={SPRING_TACTILE}
                  onClick={() => navigate('/')}
                  className="flex-1 h-10 rounded-xl bg-[#0509F9] text-white text-xs font-semibold hover:bg-[#0407d4] transition-colors cursor-pointer"
                >
                  Continue to Syntonía
                </motion.button>
              </div>
            </div>
          )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
};
