import {
  AccountType,
  AuthProviderType,
  OnboardingStep,
  PartnerRole,
  PartnerVerificationStatus,
  UserProfileData,
} from '../types/syntonia';
import { calculateAgeFromDob } from '../utils/format';
import { VALIDATION_CONFIG } from '../config/validationConfig';
import {
  validateEmail,
  validateFullName,
  validatePassword,
  validatePhoneNumber,
} from '../utils/validation';
import { getSupabaseConfigStatus, isSupabaseConfigured, supabase } from '../lib/supabase';
import type { EmailOtpType, Session } from '@supabase/supabase-js';

export interface AuthSignUpInput {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  password: string;
  confirmPassword: string;
  dob: string;
  acceptedTerms: boolean;
}

export interface AuthSignUpFieldErrors {
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  password?: string;
  confirmPassword?: string;
  dob?: string;
  acceptedTerms?: string;
}

export interface AuthLoginInput {
  identifier: string;
  password: string;
}

export type HydratedUserProfile = UserProfileData & {
  partnerStatus?: PartnerVerificationStatus;
  partnerRole?: PartnerRole | null;
  partnerRejectionReason?: string | null;
};

export interface AuthActionResult {
  ok: boolean;
  user?: HydratedUserProfile;
  destination?: string;
  requiresVerification?: boolean;
  pendingBackend?: boolean;
  pendingCloudSync?: boolean;
  error?: string;
  info?: string;
}

export interface EmailVerificationCallbackResult {
  status: 'verified' | 'pending' | 'error';
  user?: HydratedUserProfile;
  destination?: string;
  error?: string;
  info?: string;
}

export function isSupabaseAuthConfigured(): boolean {
  return isSupabaseConfigured() && Boolean(supabase);
}

export function isDemoAuthAllowed(): boolean {
  if (isSupabaseAuthConfigured()) {
    return false;
  }
  const viteEnv =
    typeof import.meta !== 'undefined' &&
    (import.meta as unknown as { env?: Record<string, unknown> }).env
      ? (import.meta as unknown as { env: Record<string, unknown> }).env
      : undefined;
  return viteEnv?.DEV === true && viteEnv?.VITE_ENABLE_DEMO_AUTH === 'true';
}

const LOCALHOST_HOSTNAMES = new Set(['localhost', '127.0.0.1', '0.0.0.0', '::1', '[::1]']);

function parseValidExternalOrigin(rawUrl: string | undefined | null): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed === 'null') return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    if (LOCALHOST_HOSTNAMES.has(parsed.hostname.toLowerCase())) {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

function readConfiguredSiteOrigin(): string | null {
  const viteEnv =
    typeof import.meta !== 'undefined' &&
    (import.meta as unknown as { env?: Record<string, unknown> }).env
      ? (import.meta as unknown as { env: Record<string, unknown> }).env
      : undefined;

  const candidates = [
    viteEnv?.VITE_SITE_URL,
    viteEnv?.VITE_APP_URL,
    viteEnv?.NEXT_PUBLIC_SITE_URL,
    viteEnv?.NEXT_PUBLIC_APP_URL,
  ];

  for (const candidate of candidates) {
    if (typeof candidate === 'string') {
      const origin = parseValidExternalOrigin(candidate);
      if (origin) return origin;
    }
  }
  return null;
}

/**
 * Resolves a safe absolute redirect URL for Supabase Auth callbacks using the active
 * browser origin when externally accessible, falling back to an explicitly configured
 * site origin (or `undefined` so Supabase uses its configured Site URL) and never
 * overriding remote Supabase Auth with a `localhost` URL.
 */
export function resolveAuthRedirectUrl(path: string): string | undefined {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const browserOrigin =
    typeof window !== 'undefined' ? parseValidExternalOrigin(window.location.origin) : null;
  const targetOrigin = browserOrigin ?? readConfiguredSiteOrigin();
  if (!targetOrigin) {
    return undefined;
  }
  return `${targetOrigin}${normalizedPath}`;
}

export function isUserAccountStandingActive(
  accountStatus?: 'active' | 'suspended' | 'banned',
  suspendedUntil?: string | null
): boolean {
  if (!accountStatus || accountStatus === 'active') {
    return true;
  }
  if (accountStatus === 'suspended' && suspendedUntil) {
    const expiryMs = new Date(suspendedUntil).getTime();
    return Number.isFinite(expiryMs) && expiryMs <= Date.now();
  }
  return false;
}

export function canAccessAdminDashboard(params: {
  isAuthenticated: boolean;
  accountType?: AccountType;
  user?: Pick<UserProfileData, 'accountType' | 'ageVerified' | 'accountStatus' | 'suspendedUntil'>;
}): boolean {
  const { isAuthenticated, accountType, user } = params;
  if (!isAuthenticated) {
    return false;
  }
  const effectiveType = accountType ?? user?.accountType;
  if (effectiveType !== 'admin') {
    return false;
  }
  if (isSupabaseAuthConfigured()) {
    return (
      user?.ageVerified === true &&
      isUserAccountStandingActive(user?.accountStatus, user?.suspendedUntil)
    );
  }
  if (!isDemoAuthAllowed()) {
    return false;
  }
  return (
    user?.ageVerified !== false &&
    isUserAccountStandingActive(user?.accountStatus, user?.suspendedUntil)
  );
}

export function resolvePostAuthDestination(user?: Partial<UserProfileData> | null): string {
  if (!user || user.onboardingCompleted === true) {
    return '/';
  }
  const step: OnboardingStep =
    user.onboardingStep === 'dob' ||
    user.onboardingStep === 'avatar' ||
    user.onboardingStep === 'interests' ||
    user.onboardingStep === 'community'
      ? user.onboardingStep
      : user.ageVerified === false
      ? 'dob'
      : 'username';
  return `/onboarding/${step}`;
}

export function validateSignUpFieldErrors(input: AuthSignUpInput): AuthSignUpFieldErrors {
  const errors: AuthSignUpFieldErrors = {};

  if (!input.firstName.trim()) {
    errors.firstName = 'Enter your first name.';
  }
  if (!input.lastName.trim()) {
    errors.lastName = 'Enter your last name.';
  }

  if (!errors.firstName && !errors.lastName) {
    const fullNameCheck = validateFullName(`${input.firstName.trim()} ${input.lastName.trim()}`);
    if (!fullNameCheck.valid) {
      errors.lastName = fullNameCheck.error;
    }
  }

  const emailCheck = validateEmail(input.email);
  if (!emailCheck.valid) {
    errors.email = emailCheck.error;
  }

  const phoneCheck = validatePhoneNumber(input.phone, true);
  if (!phoneCheck.valid) {
    errors.phone = phoneCheck.error;
  }

  const passwordCheck = validatePassword(input.password);
  if (!passwordCheck.valid) {
    errors.password = passwordCheck.error;
  }

  if (!input.confirmPassword) {
    errors.confirmPassword = 'Confirm your password.';
  } else if (input.password !== input.confirmPassword) {
    errors.confirmPassword = 'Passwords do not match. Re-enter both fields carefully.';
  }

  const age = calculateAgeFromDob(input.dob);
  if (age === null) {
    errors.dob = 'Enter your date of birth to confirm eligibility.';
  } else if (age < VALIDATION_CONFIG.account.minAgeYears) {
    errors.dob = `You must be at least ${VALIDATION_CONFIG.account.minAgeYears} years old to create a Syntonía account.`;
  }

  if (!input.acceptedTerms) {
    errors.acceptedTerms = 'Please review and accept the Syntonía Terms of Service and Privacy Policy.';
  }

  return errors;
}

export function validateSignUpFields(input: AuthSignUpInput): string | null {
  const fieldErrors = validateSignUpFieldErrors(input);
  const firstError =
    fieldErrors.firstName ||
    fieldErrors.lastName ||
    fieldErrors.email ||
    fieldErrors.phone ||
    fieldErrors.password ||
    fieldErrors.confirmPassword ||
    fieldErrors.dob ||
    fieldErrors.acceptedTerms;
  return firstError || null;
}

export function validateLoginFields(input: AuthLoginInput): string | null {
  const id = input.identifier.trim();
  if (!id) {
    return 'Enter your email address or phone number.';
  }
  const emailCheck = validateEmail(id);
  const phoneCheck = validatePhoneNumber(id, true);

  if (!emailCheck.valid && !phoneCheck.valid) {
    return 'Enter a valid email address or phone number.';
  }

  if (!input.password.trim()) {
    return 'Enter your password to log in.';
  }

  return null;
}

export function validateResetEmail(emailRaw: string): string | null {
  const emailCheck = validateEmail(emailRaw);
  if (!emailCheck.valid) {
    return 'Enter the valid email address linked to your Syntonía account.';
  }
  return null;
}

function getJwtIssuerOrigin(accessToken?: string): string | null {
  if (!accessToken) return null;
  try {
    const parts = accessToken.split('.');
    if (parts.length < 2) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const payload = JSON.parse(atob(padded)) as { iss?: string };
    return payload.iss ? new URL(payload.iss).origin : null;
  } catch {
    return null;
  }
}

function isTransientFetchError(err: {
  code?: string | null;
  message?: string | null;
  details?: string | null;
  name?: string | null;
  status?: number | null;
} | null | undefined): boolean {
  if (!err) return false;
  const code = (err.code || '').toUpperCase();
  const status = typeof err.status === 'number' ? err.status : null;
  const msg = `${err.name || ''} ${err.message || ''} ${err.details || ''}`.toLowerCase();
  if (status === 0 || status === 502 || status === 503 || status === 504) return true;
  if (code && code !== 'UNKNOWN') return false;
  return (
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('network request failed') ||
    msg.includes('load failed') ||
    msg.includes('fetch') && msg.includes('typeerror') ||
    msg.includes('timeout') ||
    msg.includes('econnreset') ||
    msg.includes('abort')
  );
}

function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

type FetchCurrentUserResult = {
  user: HydratedUserProfile | null;
  lockedError?: string;
  diagnosticError?: string;
};

const inFlightProfileHydrations = new Map<string, Promise<FetchCurrentUserResult>>();

/**
 * Loads the active Supabase session user's profile, private email/phone,
 * selected interests, and partner verification status without ever querying PII for others.
 */
export async function fetchCurrentSupabaseUser(
  explicitSession?: Session | null
): Promise<FetchCurrentUserResult> {
  if (!isSupabaseAuthConfigured() || !supabase) {
    return { user: null };
  }

  const dedupeKey = explicitSession?.user?.id || 'active-session';
  const existing = inFlightProfileHydrations.get(dedupeKey);
  if (existing) {
    return existing;
  }

  const task = fetchCurrentSupabaseUserInternal(explicitSession).finally(() => {
    inFlightProfileHydrations.delete(dedupeKey);
  });
  inFlightProfileHydrations.set(dedupeKey, task);
  return task;
}

async function fetchCurrentSupabaseUserInternal(
  explicitSession?: Session | null
): Promise<FetchCurrentUserResult> {
  if (!isSupabaseAuthConfigured() || !supabase) {
    return { user: null };
  }

  const projectOrigin = getSupabaseConfigStatus().projectOrigin;
  let activeSession = explicitSession ?? null;
  let sessionErrMessage: string | null = null;

  if (!activeSession) {
    const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
    activeSession = sessionData.session ?? null;
    sessionErrMessage = sessionErr?.message ?? null;
  }

  const authUser = activeSession?.user;
  if (sessionErrMessage || !authUser) {
    if (!sessionErrMessage && explicitSession === undefined) {
      // Normal unauthenticated guest state on initial load
      return { user: null };
    }
    const diagMsg = sessionErrMessage
      ? `Account profile could not be loaded. Diagnostic [AUTH_SESSION_ERROR]: ${sessionErrMessage}`
      : 'Account profile could not be loaded. Diagnostic [AUTH_SESSION_MISSING]: Session returned no active user.';
    console.warn('[Syntonía Login Diagnostic] Session check failed:', {
      projectOrigin,
      hasSessionError: Boolean(sessionErrMessage),
      sessionErrorMessage: sessionErrMessage,
      hasUser: Boolean(authUser),
    });
    return { user: null, diagnosticError: diagMsg };
  }

  // Guard against stale cross-project JWTs (which cause PGRST301)
  const tokenIssuerOrigin = getJwtIssuerOrigin(activeSession?.access_token);
  if (projectOrigin && tokenIssuerOrigin && tokenIssuerOrigin !== projectOrigin) {
    console.warn('[Syntonía Login Diagnostic] Clearing mismatched project session:', {
      expectedOrigin: projectOrigin,
      tokenIssuerOrigin,
      userId: authUser.id,
    });
    await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
    return {
      user: null,
      diagnosticError: `Saved session belonged to a different Supabase project (${tokenIssuerOrigin}) than the active preview (${projectOrigin}). Please log in again.`,
    };
  }

  // Reconcile expired temporary suspensions safely server-side
  try {
    const { error: rpcErr } = await supabase.rpc('refresh_my_suspension_status');
    if (rpcErr && !isTransientFetchError(rpcErr)) {
      console.warn('[Syntonía Login Diagnostic] refresh_my_suspension_status RPC warning:', {
        code: rpcErr.code ?? null,
        message: rpcErr.message ?? null,
        details: rpcErr.details ?? null,
        hint: rpcErr.hint ?? null,
      });
    }
  } catch (rpcException) {
    const errObj =
      rpcException instanceof Error
        ? { name: rpcException.name, message: rpcException.message }
        : { message: String(rpcException) };
    if (!isTransientFetchError(errObj)) {
      console.warn('[Syntonía Login Diagnostic] refresh_my_suspension_status RPC exception:', rpcException);
    }
  }

  let profile: Record<string, any> | null = null;
  let profileErr: {
    code?: string | null;
    message?: string | null;
    details?: string | null;
    hint?: string | null;
    name?: string | null;
  } | null = null;

  const retryDelays = [350, 900];
  for (let attempt = 0; attempt <= retryDelays.length; attempt += 1) {
    try {
      const res = await supabase
        .from('profiles')
        .select(
          'id, full_name, username, bio, state, city, avatar_url, account_type, account_status, status_reason, suspended_until, is_official, age_verified, pulse_score, followers_count, following_count, roommate_search_active, show_liked_posts_publicly, onboarding_step, onboarding_completed, auth_provider, joined_date'
        )
        .eq('id', authUser.id)
        .maybeSingle();

      profile = res.data;
      profileErr = res.error;
    } catch (err) {
      profile = null;
      profileErr = {
        code: 'UNKNOWN',
        name: err instanceof Error ? err.name : 'Error',
        message: err instanceof Error ? err.message : String(err),
        details: err instanceof Error ? err.stack || null : null,
        hint: null,
      };
    }

    if (!profileErr) {
      break;
    }

    const canRetry =
      attempt < retryDelays.length &&
      isTransientFetchError(profileErr) &&
      (typeof navigator === 'undefined' || navigator.onLine !== false);

    if (!canRetry) {
      break;
    }

    await waitMs(retryDelays[attempt]);
  }

  if (profileErr) {
    const code = profileErr.code || 'UNKNOWN';
    const message = profileErr.message || 'Unknown Supabase query error';
    const details = profileErr.details || null;
    const hint = profileErr.hint || null;
    const transientNetwork = isTransientFetchError(profileErr);

    if (transientNetwork) {
      console.warn('[Syntonía Login Diagnostic] public.profiles network fetch unavailable:', {
        projectOrigin,
        userId: authUser.id,
        code,
        message,
      });
    } else {
      console.error('[Syntonía Login Diagnostic] public.profiles query failed:', {
        projectOrigin,
        userId: authUser.id,
        code,
        message,
        details,
        hint,
      });
    }

    if (code === 'PGRST301') {
      await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
    }

    const extraParts = [details ? `details=${details}` : null, hint ? `hint=${hint}` : null]
      .filter(Boolean)
      .join(' | ');

    return {
      user: null,
      diagnosticError:
        code === 'PGRST301'
          ? `Authentication token could not be verified by ${projectOrigin || 'Supabase'} (PGRST301: ${message}). Your stale local session has been cleared—please try logging in again.`
          : transientNetwork
          ? `Unable to reach Syntonía database (${projectOrigin || 'Supabase'}). Check your internet connection and try again.`
          : `Account profile could not be loaded. Diagnostic [PROFILES_QUERY_ERROR | code=${code}]: ${message}${
              extraParts ? ` (${extraParts})` : ''
            }`,
    };
  }

  if (!profile) {
    console.warn('[Syntonía Login Diagnostic] public.profiles query returned no matching row:', {
      projectOrigin,
      userId: authUser.id,
    });

    return {
      user: null,
      diagnosticError: `Account profile could not be loaded. Diagnostic [PROFILE_ROW_NOT_FOUND]: Query succeeded with no error, but no public.profiles row was returned for user ${authUser.id}.`,
    };
  }

  if (profile.account_status === 'banned') {
    await supabase.auth.signOut().catch(() => {});
    return {
      user: null,
      lockedError:
        profile.status_reason ||
        'This Syntonía account has been permanently suspended for policy violations.',
    };
  }

  if (
    profile.account_status === 'suspended' &&
    profile.suspended_until &&
    new Date(profile.suspended_until).getTime() > Date.now()
  ) {
    const untilLabel = new Date(profile.suspended_until).toLocaleDateString();
    await supabase.auth.signOut().catch(() => {});
    return {
      user: null,
      lockedError: `Your account is temporarily suspended until ${untilLabel}.${
        profile.status_reason ? ` Reason: ${profile.status_reason}` : ''
      }`,
    };
  }

  const [{ data: priv }, { data: partnerApp }, { data: interestRows }] = await Promise.all([
    supabase
      .from('user_private_details')
      .select('email, phone, promo_code_used')
      .eq('user_id', authUser.id)
      .maybeSingle(),
    supabase
      .from('partner_applications')
      .select('status, partner_role, rejection_reason')
      .eq('user_id', authUser.id)
      .maybeSingle(),
    supabase
      .from('user_interests')
      .select('topic_id, interest_topics(label)')
      .eq('user_id', authUser.id),
  ]);

  const interests: string[] = [];
  if (Array.isArray(interestRows)) {
    for (const row of interestRows as Array<{
      topic_id: string;
      interest_topics?: { label?: string } | Array<{ label?: string }> | null;
    }>) {
      const topicObj = Array.isArray(row.interest_topics)
        ? row.interest_topics[0]
        : row.interest_topics;
      if (topicObj?.label) {
        interests.push(topicObj.label);
      }
    }
  }

  const validSteps: OnboardingStep[] = [
    'dob',
    'username',
    'avatar',
    'interests',
    'community',
    'completed',
  ];
  const stepValue = validSteps.includes(profile.onboarding_step as OnboardingStep)
    ? (profile.onboarding_step as OnboardingStep)
    : profile.age_verified === false
    ? 'dob'
    : 'username';

  const hydrated: HydratedUserProfile = {
    id: profile.id,
    fullName: profile.full_name || 'Syntonía Member',
    username: profile.username || '',
    email: priv?.email || authUser.email || '',
    phone: priv?.phone || '',
    bio: profile.bio || '',
    state: profile.state || 'Lagos',
    city: profile.city || '',
    joinedDate: profile.joined_date
      ? new Date(profile.joined_date).toLocaleDateString('en-US', {
          month: 'long',
          year: 'numeric',
        })
      : 'December 2026',
    pulseScore: Math.round(Number(profile.pulse_score ?? 100)),
    followersCount: Number(profile.followers_count ?? 0),
    followingCount: Number(profile.following_count ?? 0),
    roommateSearchActive: Boolean(profile.roommate_search_active),
    showLikedPostsPublicly: Boolean(profile.show_liked_posts_publicly),
    promoCodeUsed: priv?.promo_code_used || 'NONE',
    accountType: (profile.account_type as AccountType) || 'tenant',
    accountStatus: (profile.account_status as 'active' | 'suspended' | 'banned') || 'active',
    suspendedUntil: profile.suspended_until || null,
    isOfficial: Boolean(profile.is_official),
    avatarUrl: profile.avatar_url || undefined,
    interests,
    ageVerified: Boolean(profile.age_verified),
    onboardingCompleted: Boolean(profile.onboarding_completed),
    onboardingStep: stepValue,
    authProvider: (profile.auth_provider as AuthProviderType) || 'email',
    partnerStatus: (partnerApp?.status as PartnerVerificationStatus) || 'Not Applied',
    partnerRole: (partnerApp?.partner_role as PartnerRole) || null,
    partnerRejectionReason: partnerApp?.rejection_reason || null,
  };

  return { user: hydrated };
}

export async function signOutSupabase(): Promise<void> {
  if (isSupabaseAuthConfigured() && supabase) {
    await supabase.auth.signOut().catch(() => {});
  }
}

/**
 * Registers an ordinary member account and launches onboarding.
 * Uses Supabase Auth when configured, or falls back cleanly to local preview mode.
 */
export async function submitSignUp(input: AuthSignUpInput): Promise<AuthActionResult> {
  const validationError = validateSignUpFields(input);
  if (validationError) {
    return { ok: false, error: validationError };
  }

  if (isSupabaseAuthConfigured() && supabase) {
    try {
      const email = input.email.trim().toLowerCase();
      const firstName = input.firstName.trim();
      const lastName = input.lastName.trim();
      const fullName = `${firstName} ${lastName}`.trim();
      const emailRedirectTo = resolveAuthRedirectUrl('/auth/verify-email');

      const { data, error } = await supabase.auth.signUp({
        email,
        password: input.password,
        options: {
          ...(emailRedirectTo ? { emailRedirectTo } : {}),
          data: {
            first_name: firstName,
            last_name: lastName,
            full_name: fullName,
            phone: input.phone.trim(),
            dob: input.dob,
          },
        },
      });

      if (error) {
        const msg = error.message.toLowerCase();
        if (msg.includes('already') || msg.includes('exists') || msg.includes('registered')) {
          return {
            ok: false,
            error: 'An account with this email address already exists. Log in instead.',
          };
        }
        return { ok: false, error: error.message };
      }

      // Supabase returns empty identities when email already exists and confirmation is enabled
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        return {
          ok: false,
          error: 'An account with this email address already exists. Log in instead.',
        };
      }

      if (!data.session) {
        return {
          ok: true,
          requiresVerification: true,
          info: 'Account created! Check your email inbox to verify your email address before signing in.',
        };
      }

      const hydrated = await fetchCurrentSupabaseUser(data.session);
      if (hydrated.lockedError) {
        return { ok: false, error: hydrated.lockedError };
      }
      if (!hydrated.user) {
        return {
          ok: false,
          error: 'Your account was created, but profile initialization is incomplete. Try logging in.',
        };
      }

      return {
        ok: true,
        user: hydrated.user,
        destination: resolvePostAuthDestination(hydrated.user),
      };
    } catch {
      return {
        ok: false,
        error: 'Unable to reach Syntonía authentication service. Please try again.',
      };
    }
  }

  if (!isDemoAuthAllowed()) {
    return {
      ok: false,
      error: 'Account registration service is not configured for this environment.',
    };
  }

  try {
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        firstName: input.firstName.trim(),
        lastName: input.lastName.trim(),
        fullName: `${input.firstName.trim()} ${input.lastName.trim()}`.trim(),
        email: input.email.trim().toLowerCase(),
        phone: input.phone.trim(),
        password: input.password,
        dob: input.dob,
        acceptedTerms: input.acceptedTerms,
        authProvider: 'email',
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        ok: false,
        error: data?.error || 'Unable to create account with those details.',
      };
    }

    return {
      ok: true,
      user: data.user as UserProfileData,
      destination: resolvePostAuthDestination(data.user),
      pendingCloudSync: true,
    };
  } catch {
    return {
      ok: false,
      error: 'Unable to reach Syntonía registration service. Please try again.',
    };
  }
}

/**
 * Authenticates returning accounts and routes them either to their unfinished
 * onboarding step or directly to Home.
 */
export async function submitLogin(input: AuthLoginInput): Promise<AuthActionResult> {
  const validationError = validateLoginFields(input);
  if (validationError) {
    return { ok: false, error: validationError };
  }

  const supabaseConfig = getSupabaseConfigStatus();
  if (!isSupabaseAuthConfigured() || !supabase) {
    console.warn('[Syntonía Auth Diagnostic] Supabase auth not configured for login:', {
      projectOrigin: supabaseConfig.projectOrigin,
      category: 'AUTH_CONFIG_ERROR',
      hasUrl: supabaseConfig.hasUrl,
      hasKey: supabaseConfig.hasKey,
      reason: supabaseConfig.reason ?? null,
    });
  }

  if (isSupabaseAuthConfigured() && supabase) {
    const rawId = input.identifier.trim();
    const emailCheck = validateEmail(rawId);
    if (!emailCheck.valid) {
      return {
        ok: false,
        error: 'Sign in with your registered email address.',
      };
    }

    const projectOrigin = supabaseConfig.projectOrigin;

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: rawId.toLowerCase(),
        password: input.password,
      });

      const hasSession = Boolean(data?.session);

      if (error || !hasSession) {
        const errCode =
          typeof (error as { code?: unknown } | null)?.code === 'string'
            ? (error as { code: string }).code
            : null;
        const errStatus = typeof error?.status === 'number' ? error.status : null;
        const errName = error?.name ?? null;
        const errMessage = error?.message ?? null;
        const msgLower = (errMessage || '').toLowerCase();
        const codeLower = (errCode || '').toLowerCase();
        const nameLower = (errName || '').toLowerCase();

        let category:
          | 'AUTH_NETWORK_ERROR'
          | 'AUTH_CONFIG_ERROR'
          | 'AUTH_EMAIL_UNCONFIRMED'
          | 'AUTH_INVALID_CREDENTIALS'
          | 'AUTH_NO_SESSION'
          | 'AUTH_ERROR' = 'AUTH_ERROR';
        let userHeadline = 'Authentication failed.';

        if (!error && !hasSession) {
          category = 'AUTH_NO_SESSION';
          userHeadline = 'Sign-in returned no active session.';
        } else if (
          nameLower.includes('retryablefetch') ||
          errStatus === 0 ||
          errStatus === 502 ||
          errStatus === 503 ||
          errStatus === 504 ||
          msgLower.includes('failed to fetch') ||
          msgLower.includes('network') ||
          msgLower.includes('timeout') ||
          msgLower.includes('load failed') ||
          msgLower.includes('abort')
        ) {
          category = 'AUTH_NETWORK_ERROR';
          userHeadline = 'Network error reaching Supabase authentication service.';
        } else if (
          codeLower === 'invalid_api_key' ||
          codeLower === 'email_provider_disabled' ||
          codeLower === 'provider_disabled' ||
          errStatus === 401 ||
          errStatus === 403 ||
          msgLower.includes('api key') ||
          msgLower.includes('apikey') ||
          msgLower.includes('provider is not enabled') ||
          msgLower.includes('not configured')
        ) {
          category = 'AUTH_CONFIG_ERROR';
          userHeadline = 'Supabase project or authentication configuration error.';
        } else if (
          codeLower === 'email_not_confirmed' ||
          msgLower.includes('email not confirmed')
        ) {
          category = 'AUTH_EMAIL_UNCONFIRMED';
          userHeadline = 'Please confirm your email address via the verification link before logging in.';
        } else if (
          codeLower === 'invalid_credentials' ||
          msgLower.includes('invalid login credentials') ||
          msgLower.includes('invalid email or password')
        ) {
          category = 'AUTH_INVALID_CREDENTIALS';
          userHeadline = 'Invalid email address or password. Please check your credentials and try again.';
        }

        console.warn('[Syntonía Auth Diagnostic] signInWithPassword failed:', {
          projectOrigin,
          category,
          code: errCode,
          status: errStatus,
          name: errName,
          message: errMessage,
          hasSession,
        });

        if (category === 'AUTH_INVALID_CREDENTIALS' || category === 'AUTH_EMAIL_UNCONFIRMED') {
          return {
            ok: false,
            error: userHeadline,
          };
        }

        return {
          ok: false,
          error: `${userHeadline}${errMessage ? ` (${errMessage})` : ''}`,
        };
      }

      const hydrated = await fetchCurrentSupabaseUser(data.session);
      if (hydrated.lockedError) {
        return { ok: false, error: hydrated.lockedError };
      }
      if (!hydrated.user) {
        return {
          ok: false,
          error:
            hydrated.diagnosticError ||
            'Account profile could not be loaded. Contact Syntonía Support.',
        };
      }

      return {
        ok: true,
        user: hydrated.user,
        destination: resolvePostAuthDestination(hydrated.user),
      };
    } catch (err) {
      const errCode =
        typeof (err as { code?: unknown } | null)?.code === 'string'
          ? (err as { code: string }).code
          : null;
      const errStatus =
        typeof (err as { status?: unknown } | null)?.status === 'number'
          ? (err as { status: number }).status
          : null;
      const errName = err instanceof Error ? err.name : 'UnknownError';
      const errMessage = err instanceof Error ? err.message : String(err);
      const msgLower = errMessage.toLowerCase();
      const nameLower = errName.toLowerCase();

      const category: 'AUTH_NETWORK_ERROR' | 'AUTH_CONFIG_ERROR' | 'AUTH_ERROR' =
        nameLower.includes('retryablefetch') ||
        nameLower.includes('abort') ||
        (nameLower === 'typeerror' && msgLower.includes('fetch')) ||
        msgLower.includes('failed to fetch') ||
        msgLower.includes('network') ||
        msgLower.includes('load failed')
          ? 'AUTH_NETWORK_ERROR'
          : msgLower.includes('invalid url') || msgLower.includes('apikey') || msgLower.includes('api key')
          ? 'AUTH_CONFIG_ERROR'
          : 'AUTH_ERROR';

      console.warn('[Syntonía Auth Diagnostic] signInWithPassword exception:', {
        projectOrigin,
        category,
        code: errCode,
        status: errStatus,
        name: errName,
        message: errMessage,
        hasSession: false,
      });

      return {
        ok: false,
        error:
          category === 'AUTH_CONFIG_ERROR'
            ? 'Supabase project or authentication configuration error. Please contact support.'
            : 'Unable to reach Syntonía authentication service. Please check your connection and try again.',
      };
    }
  }

  if (!isDemoAuthAllowed()) {
    return {
      ok: false,
      error: 'Authentication service is not configured for this environment.',
    };
  }

  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        identifier: input.identifier.trim(),
        password: input.password,
      }),
    });
    const data = await res.json().catch(() => ({}));

    if (res.ok && data?.user) {
      return {
        ok: true,
        user: data.user as UserProfileData,
        destination: resolvePostAuthDestination(data.user),
        pendingCloudSync: true,
      };
    }

    if (res.status === 401 && data?.code === 'WRONG_PASSWORD') {
      return {
        ok: false,
        error: data.error || 'Incorrect password. Please check your password and try again.',
      };
    }

    return {
      ok: false,
      pendingBackend: true,
      info: 'No preview account matched those credentials, and live Supabase Auth is not connected yet. Create a new account or select a Preview Demo account below.',
    };
  } catch {
    return {
      ok: false,
      error: 'Unable to reach Syntonía authentication service. Please try again.',
    };
  }
}

function readDemoLoginCredentials(): { email: string; password: string } {
  const viteEnv =
    typeof import.meta !== 'undefined' &&
    (import.meta as unknown as { env?: Record<string, unknown> }).env
      ? (import.meta as unknown as { env: Record<string, unknown> }).env
      : undefined;

  const rawEmail = typeof viteEnv?.VITE_DEMO_EMAIL === 'string' ? viteEnv.VITE_DEMO_EMAIL.trim() : '';
  const rawPassword = typeof viteEnv?.VITE_DEMO_PASSWORD === 'string' ? viteEnv.VITE_DEMO_PASSWORD : '';

  return {
    email: rawEmail,
    password: rawPassword,
  };
}

export function isSharedDemoAccount(email?: string | null): boolean {
  if (!isSupabaseAuthConfigured()) {
    return false;
  }
  const { email: demoEmail } = readDemoLoginCredentials();
  if (!demoEmail || !email) {
    return false;
  }
  return email.trim().toLowerCase() === demoEmail.toLowerCase();
}

/**
 * Signs a visitor into the dedicated non-privileged Supabase demo member account
 * configured via VITE_DEMO_EMAIL and VITE_DEMO_PASSWORD.
 */
export async function submitDemoLogin(): Promise<AuthActionResult> {
  if (!isSupabaseAuthConfigured() || !supabase) {
    return {
      ok: false,
      error: 'Supabase authentication is not configured for this environment.',
    };
  }

  const { email, password } = readDemoLoginCredentials();
  if (!email || !password) {
    return {
      ok: false,
      error:
        'Demo login is not configured yet. Set VITE_DEMO_EMAIL and VITE_DEMO_PASSWORD to enable demo access.',
    };
  }

  const emailCheck = validateEmail(email);
  if (!emailCheck.valid) {
    return {
      ok: false,
      error: 'Demo login configuration is invalid. Please check VITE_DEMO_EMAIL.',
    };
  }

  try {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.toLowerCase(),
      password,
    });

    if (error || !data?.session) {
      const msgLower = (error?.message || '').toLowerCase();
      if (msgLower.includes('invalid login credentials') || msgLower.includes('invalid_credentials')) {
        return {
          ok: false,
          error: 'Demo account credentials were rejected by Supabase Auth.',
        };
      }
      if (msgLower.includes('email not confirmed')) {
        return {
          ok: false,
          error: 'The configured demo account email has not been confirmed yet.',
        };
      }
      return {
        ok: false,
        error: error?.message
          ? `Unable to sign in to the demo account (${error.message}).`
          : 'Unable to sign in to the demo account. Please try again.',
      };
    }

    const hydrated = await fetchCurrentSupabaseUser(data.session);
    if (hydrated.lockedError) {
      return { ok: false, error: hydrated.lockedError };
    }
    if (!hydrated.user) {
      return {
        ok: false,
        error:
          hydrated.diagnosticError ||
          'Demo account profile could not be loaded. Please try again later.',
      };
    }

    // Defense-in-depth: never allow demo login to sign into admin, official staff, or partner accounts
    if (
      hydrated.user.accountType !== 'tenant' ||
      hydrated.user.isOfficial ||
      hydrated.user.partnerStatus === 'Approved'
    ) {
      await supabase.auth.signOut().catch(() => {});
      return {
        ok: false,
        error:
          'Demo access is restricted to standard member accounts and cannot open privileged accounts.',
      };
    }

    return {
      ok: true,
      user: hydrated.user,
      destination: resolvePostAuthDestination(hydrated.user),
    };
  } catch {
    return {
      ok: false,
      error: 'Unable to reach Syntonía authentication service for demo login. Please try again.',
    };
  }
}

/**
 * Initiates Google OAuth via Supabase Auth when configured, or explains preview mode limitation.
 */
export async function initiateGoogleOAuth(): Promise<AuthActionResult> {
  if (!isSupabaseAuthConfigured() || !supabase) {
    return {
      ok: false,
      pendingBackend: true,
      info: 'Continue with Google requires Supabase Auth & Google OAuth configuration. Once Supabase is connected, Google sign-up verifies 18+ eligibility and routes new users into onboarding (and returning users directly to Home).',
    };
  }

  try {
    const redirectTo = resolveAuthRedirectUrl('/onboarding');
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        ...(redirectTo ? { redirectTo } : {}),
      },
    });
    if (error) {
      return { ok: false, error: error.message };
    }
    return { ok: true };
  } catch {
    return {
      ok: false,
      error: 'Unable to start Google sign-in right now. Please try again.',
    };
  }
}

/**
 * Sends a Supabase password recovery link when configured, or simulates validation feedback in preview.
 */
export async function submitPasswordReset(email: string): Promise<AuthActionResult> {
  const validationError = validateResetEmail(email);
  if (validationError) {
    return { ok: false, error: validationError };
  }

  if (!isSupabaseAuthConfigured() || !supabase) {
    return {
      ok: false,
      pendingBackend: true,
      info: `Email address (${email.trim()}) passed validation. Live password recovery links will be sent automatically once Supabase Auth is connected.`,
    };
  }

  try {
    const redirectTo = resolveAuthRedirectUrl('/auth/login');
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
      ...(redirectTo ? { redirectTo } : {}),
    });
    if (error) {
      return { ok: false, error: error.message };
    }
    return {
      ok: true,
      info: `If a Syntonía account exists for ${email.trim().toLowerCase()}, a password recovery link has been sent.`,
    };
  } catch {
    return {
      ok: false,
      error: 'Unable to send password recovery email right now. Please try again.',
    };
  }
}

const EMAIL_VERIFICATION_CANONICAL_TYPES = new Set(['', 'email', 'signup']);
const ALLOWED_SECONDARY_EMAIL_OTP_TYPES = new Set<EmailOtpType>([
  'magiclink',
  'email_change',
]);

const verificationCallbackPromises = new Map<string, Promise<EmailVerificationCallbackResult>>();

function mapVerificationErrorMessage(
  errorCode: string | null,
  errorDescription: string | null
): string {
  const codeLower = (errorCode || '').toLowerCase();
  const descLower = (errorDescription || '').toLowerCase();

  if (codeLower === 'otp_expired' || descLower.includes('expired')) {
    return 'This email verification link has expired. Request a new verification email below or log in if your account is already verified.';
  }
  if (
    descLower.includes('code verifier') ||
    descLower.includes('flow state') ||
    descLower.includes('pkce')
  ) {
    return 'This older verification link was opened in a different browser or session than where you signed up. Try logging in with your email and password, or request a fresh verification email below.';
  }
  if (codeLower === 'access_denied') {
    return errorDescription
      ? `Email verification could not be completed: ${errorDescription}`
      : 'Email verification was denied or cancelled. Please request a new link or try logging in.';
  }
  if (errorDescription) {
    return errorDescription;
  }
  return 'We could not verify your email link. Please request a new verification email or log in.';
}

/**
 * Completes the Supabase email verification callback on `/auth/verify-email`.
 * Supports TokenHash-based confirmation (`token_hash` + `type`) via `verifyOtp()` as the
 * primary cross-session flow, while preserving PKCE `code` exchange via `exchangeCodeForSession()`
 * as a fallback for older confirmation links.
 * Deduplicated per callback signature so mount/rerender cycles never double-consume a one-time token or code.
 */
export async function completeEmailVerificationCallback(
  search: string,
  hash: string
): Promise<EmailVerificationCallbackResult> {
  if (!isSupabaseAuthConfigured() || !supabase) {
    return { status: 'pending' };
  }

  const searchParams = new URLSearchParams(search);
  const hashParams = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);

  const callbackError = searchParams.get('error') || hashParams.get('error');
  const callbackErrorCode = searchParams.get('error_code') || hashParams.get('error_code');
  const callbackErrorDesc =
    searchParams.get('error_description') || hashParams.get('error_description');
  const tokenHash = searchParams.get('token_hash')?.trim() || '';
  const otpTypeRaw = (searchParams.get('type')?.trim() || '').toLowerCase();
  const code = searchParams.get('code')?.trim() || '';

  if (!callbackError && !tokenHash && !code) {
    // No callback parameters — check whether a session is already active
    const { data: sessionData } = await supabase.auth.getSession();
    if (sessionData.session) {
      const hydrated = await fetchCurrentSupabaseUser(sessionData.session);
      if (hydrated.lockedError) {
        return { status: 'error', error: hydrated.lockedError };
      }
      if (hydrated.user) {
        return {
          status: 'verified',
          user: hydrated.user,
          destination: resolvePostAuthDestination(hydrated.user),
        };
      }
    }
    return { status: 'pending' };
  }

  const dedupeKey = `${tokenHash}|${otpTypeRaw}|${code}|${callbackError || ''}|${callbackErrorCode || ''}`;
  const existing = verificationCallbackPromises.get(dedupeKey);
  if (existing) {
    return existing;
  }

  const projectOrigin = getSupabaseConfigStatus().projectOrigin;

  const task = (async (): Promise<EmailVerificationCallbackResult> => {
    if (callbackError) {
      console.warn('[Syntonía Auth Diagnostic] Email verification callback error param:', {
        projectOrigin,
        code: callbackErrorCode,
        message: sanitizeDiagnosticMessage(callbackErrorDesc || callbackError),
      });
      return {
        status: 'error',
        error: mapVerificationErrorMessage(callbackErrorCode, callbackErrorDesc),
      };
    }

    try {
      let verifiedSession: Session | null = null;

      if (tokenHash) {
        let resolvedOtpType: EmailOtpType | null = null;
        if (EMAIL_VERIFICATION_CANONICAL_TYPES.has(otpTypeRaw)) {
          resolvedOtpType = 'email';
        } else if (ALLOWED_SECONDARY_EMAIL_OTP_TYPES.has(otpTypeRaw as EmailOtpType)) {
          resolvedOtpType = otpTypeRaw as EmailOtpType;
        }

        if (!resolvedOtpType) {
          console.warn('[Syntonía Auth Diagnostic] Unsupported email verification type:', {
            projectOrigin,
            flow: 'token_hash',
            receivedType: otpTypeRaw.slice(0, 32),
          });
          return {
            status: 'error',
            error: 'Unsupported verification link type. Request a new verification email or log in.',
          };
        }

        const { data, error } =
          resolvedOtpType === 'email'
            ? await supabase.auth.verifyOtp({
                token_hash: tokenHash,
                type: 'email',
              })
            : await supabase.auth.verifyOtp({
                token_hash: tokenHash,
                type: resolvedOtpType,
              });

        if (error) {
          // If the token was already verified into an active session, proceed cleanly
          const { data: fallbackSessionData } = await supabase.auth.getSession();
          if (fallbackSessionData.session) {
            verifiedSession = fallbackSessionData.session;
          } else {
            const errStatus = typeof error.status === 'number' ? error.status : null;
            const errCode =
              typeof (error as { code?: unknown }).code === 'string'
                ? (error as { code: string }).code
                : null;
            console.warn('[Syntonía Auth Diagnostic] TokenHash verifyOtp failed:', {
              projectOrigin,
              flow: 'token_hash',
              otpType: resolvedOtpType,
              status: errStatus,
              code: errCode,
              message: sanitizeDiagnosticMessage(error.message || 'Verification failed.'),
            });
            return {
              status: 'error',
              error: mapVerificationErrorMessage(errCode, error.message),
            };
          }
        } else {
          verifiedSession = data.session ?? null;
        }
      } else if (code) {
        // Fallback for older PKCE confirmation links
        const { data, error } = await supabase.auth.exchangeCodeForSession(code);
        if (error) {
          // If the code was already exchanged into an active session, proceed cleanly
          const { data: fallbackSessionData } = await supabase.auth.getSession();
          if (fallbackSessionData.session) {
            verifiedSession = fallbackSessionData.session;
          } else {
            const errStatus = typeof error.status === 'number' ? error.status : null;
            const errCode =
              typeof (error as { code?: unknown }).code === 'string'
                ? (error as { code: string }).code
                : null;
            console.warn('[Syntonía Auth Diagnostic] PKCE exchangeCodeForSession failed:', {
              projectOrigin,
              flow: 'pkce_code',
              status: errStatus,
              code: errCode,
              message: sanitizeDiagnosticMessage(error.message || 'Verification failed.'),
            });
            return {
              status: 'error',
              error: mapVerificationErrorMessage(errCode, error.message),
            };
          }
        } else {
          verifiedSession = data.session ?? null;
        }
      }

      if (!verifiedSession) {
        const { data: currentSessionData } = await supabase.auth.getSession();
        verifiedSession = currentSessionData.session ?? null;
      }

      if (!verifiedSession) {
        return {
          status: 'error',
          error:
            'Your email appears confirmed, but no active sign-in session was returned. Please log in with your email and password.',
        };
      }

      const hydrated = await fetchCurrentSupabaseUser(verifiedSession);
      if (hydrated.lockedError) {
        return { status: 'error', error: hydrated.lockedError };
      }
      if (!hydrated.user) {
        return {
          status: 'error',
          error:
            hydrated.diagnosticError ||
            'Your email was verified, but your profile could not be loaded. Please log in to continue.',
        };
      }

      return {
        status: 'verified',
        user: hydrated.user,
        destination: resolvePostAuthDestination(hydrated.user),
      };
    } catch (err) {
      const errStatus =
        typeof (err as { status?: unknown } | null)?.status === 'number'
          ? (err as { status: number }).status
          : null;
      const errCode =
        typeof (err as { code?: unknown } | null)?.code === 'string'
          ? (err as { code: string }).code
          : null;
      const rawMessage = err instanceof Error && err.message ? err.message : String(err);

      console.warn('[Syntonía Auth Diagnostic] Email verification callback exception:', {
        projectOrigin,
        flow: tokenHash ? 'token_hash' : 'pkce_code',
        status: errStatus,
        code: errCode,
        message: sanitizeDiagnosticMessage(rawMessage),
      });

      return {
        status: 'error',
        error:
          err instanceof Error && err.message
            ? mapVerificationErrorMessage(errCode, err.message)
            : 'Unable to reach Syntonía verification service. Please try again.',
      };
    }
  })();

  verificationCallbackPromises.set(dedupeKey, task);
  return task;
}

function sanitizeDiagnosticMessage(rawMessage: string): string {
  return rawMessage
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [redacted]')
    .replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, '[redacted-jwt]')
    .replace(/((?:access_token|refresh_token|token_hash|token|apikey|api_key|password|code)=)[^&\s]+/gi, '$1[redacted]')
    .slice(0, 300);
}

function extractOriginSafely(rawUrl: string | undefined | null): string | null {
  if (!rawUrl) return null;
  try {
    return new URL(rawUrl).origin;
  } catch {
    return null;
  }
}

function isRateLimitAuthError(
  status: number | null,
  code: string | null,
  message: string
): boolean {
  const codeLower = (code || '').toLowerCase();
  const msgLower = message.toLowerCase();
  return (
    status === 429 ||
    codeLower === 'over_email_send_rate_limit' ||
    codeLower === 'over_request_rate_limit' ||
    codeLower.includes('rate_limit') ||
    msgLower.includes('rate limit') ||
    msgLower.includes('too many requests') ||
    msgLower.includes('only request this after') ||
    msgLower.includes('for security purposes, you can only request this')
  );
}

const RESEND_VERIFICATION_ACK_MESSAGE =
  'If an unverified account exists for this email address, a new verification link has been requested. Please check your inbox and spam folder. If your account is already verified, try signing in.';

/**
 * Requests a Supabase signup verification email pointing to the active `/auth/verify-email` callback.
 * Note: Supabase intentionally returns HTTP 200 without sending an email for already-confirmed or
 * non-existent accounts (anti-enumeration), so an `error === null` response is treated as a request
 * acknowledgment rather than proof of email delivery.
 */
export async function resendVerificationEmail(emailRaw: string): Promise<AuthActionResult> {
  const emailCheck = validateEmail(emailRaw);
  if (!emailCheck.valid) {
    return { ok: false, error: 'Enter the email address you used to create your account.' };
  }

  const projectOrigin = getSupabaseConfigStatus().projectOrigin;
  if (!isSupabaseAuthConfigured() || !supabase) {
    return {
      ok: false,
      pendingBackend: true,
      info: 'Verification email resend is available when Supabase Auth is connected.',
    };
  }

  const email = emailRaw.trim().toLowerCase();
  const emailRedirectTo = resolveAuthRedirectUrl('/auth/verify-email');
  const redirectOrigin = extractOriginSafely(emailRedirectTo);

  try {
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email,
      options: {
        ...(emailRedirectTo ? { emailRedirectTo } : {}),
      },
    });
    if (error) {
      const errStatus = typeof error.status === 'number' ? error.status : null;
      const errCode = typeof error.code === 'string' ? error.code : null;
      const rawMessage = error.message || 'Verification email resend failed.';
      const rateLimited = isRateLimitAuthError(errStatus, errCode, rawMessage);

      console.warn('[Syntonía Auth Diagnostic] resendVerificationEmail failed:', {
        projectOrigin,
        redirectOrigin,
        category: rateLimited ? 'AUTH_RATE_LIMITED' : 'AUTH_RESEND_ERROR',
        status: errStatus,
        code: errCode,
        message: sanitizeDiagnosticMessage(rawMessage),
      });

      if (rateLimited) {
        return {
          ok: false,
          error:
            'Too many verification email requests. Please wait a minute before trying again, and check your inbox and spam folder for any recent link.',
        };
      }

      return { ok: false, error: rawMessage };
    }

    return {
      ok: true,
      info: RESEND_VERIFICATION_ACK_MESSAGE,
    };
  } catch (err) {
    const errStatus =
      typeof (err as { status?: unknown } | null)?.status === 'number'
        ? (err as { status: number }).status
        : null;
    const errCode =
      typeof (err as { code?: unknown } | null)?.code === 'string'
        ? (err as { code: string }).code
        : null;
    const rawMessage = err instanceof Error && err.message ? err.message : String(err);
    const rateLimited = isRateLimitAuthError(errStatus, errCode, rawMessage);

    console.warn('[Syntonía Auth Diagnostic] resendVerificationEmail exception:', {
      projectOrigin,
      redirectOrigin,
      category: rateLimited ? 'AUTH_RATE_LIMITED' : 'AUTH_RESEND_EXCEPTION',
      status: errStatus,
      code: errCode,
      message: sanitizeDiagnosticMessage(rawMessage),
    });

    if (rateLimited) {
      return {
        ok: false,
        error:
          'Too many verification email requests. Please wait a minute before trying again, and check your inbox and spam folder for any recent link.',
      };
    }

    return {
      ok: false,
      error: 'Unable to resend verification email right now. Please try again.',
    };
  }
}
