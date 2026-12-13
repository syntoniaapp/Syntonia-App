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
import type { Session } from '@supabase/supabase-js';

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

export function isSupabaseAuthConfigured(): boolean {
  return isSupabaseConfigured() && Boolean(supabase);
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
      const redirectTo =
        typeof window !== 'undefined' ? `${window.location.origin}/onboarding` : undefined;

      const { data, error } = await supabase.auth.signUp({
        email,
        password: input.password,
        options: {
          emailRedirectTo: redirectTo,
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
    const redirectTo =
      typeof window !== 'undefined' ? `${window.location.origin}/onboarding` : undefined;
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo,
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
    const redirectTo =
      typeof window !== 'undefined' ? `${window.location.origin}/auth/login` : undefined;
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
      redirectTo,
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
