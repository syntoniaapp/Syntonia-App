import { OnboardingStep, UserProfileData } from '../types/syntonia';
import { calculateAgeFromDob } from '../utils/format';
import { VALIDATION_CONFIG } from '../config/validationConfig';
import {
  validateEmail,
  validateFullName,
  validatePassword,
  validatePhoneNumber,
} from '../utils/validation';
import { isSupabaseConfigured } from '../lib/supabase';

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

export interface AuthActionResult {
  ok: boolean;
  user?: UserProfileData;
  destination?: string;
  requiresVerification?: boolean;
  pendingBackend?: boolean;
  pendingCloudSync?: boolean;
  error?: string;
  info?: string;
}

export function isSupabaseAuthConfigured(): boolean {
  return isSupabaseConfigured();
}

export function resolvePostAuthDestination(user?: Partial<UserProfileData> | null): string {
  if (!user || user.onboardingCompleted === true) {
    return '/';
  }
  const step: OnboardingStep =
    user.onboardingStep === 'avatar' ||
    user.onboardingStep === 'interests' ||
    user.onboardingStep === 'community'
      ? user.onboardingStep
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

/**
 * Registers an ordinary member account and launches the 4-step onboarding journey.
 * Uses the local preview server session until Supabase Auth is connected.
 */
export async function submitSignUp(input: AuthSignUpInput): Promise<AuthActionResult> {
  const validationError = validateSignUpFields(input);
  if (validationError) {
    return { ok: false, error: validationError };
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
      pendingCloudSync: !isSupabaseAuthConfigured(),
    };
  } catch {
    return {
      ok: false,
      error: 'Unable to reach Syntonía registration service. Please try again.',
    };
  }
}

/**
 * Authenticates returning accounts by email or phone number and returns them
 * either to their unfinished onboarding step or directly to Home.
 */
export async function submitLogin(input: AuthLoginInput): Promise<AuthActionResult> {
  const validationError = validateLoginFields(input);
  if (validationError) {
    return { ok: false, error: validationError };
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
        pendingCloudSync: !isSupabaseAuthConfigured(),
      };
    }

    if (res.status === 401 && data?.code === 'WRONG_PASSWORD') {
      return {
        ok: false,
        error: data.error || 'Incorrect password. Please check your password and try again.',
      };
    }

    if (!isSupabaseAuthConfigured()) {
      return {
        ok: false,
        pendingBackend: true,
        info: 'No preview account matched those credentials, and live Supabase Auth is not connected yet. Create a new account or select a Preview Demo account below.',
      };
    }

    return {
      ok: false,
      error: data?.error || 'No Syntonía account matches those credentials.',
    };
  } catch {
    return {
      ok: false,
      error: 'Unable to reach Syntonía authentication service. Please try again.',
    };
  }
}

/**
 * Prepared Supabase Google OAuth entry point.
 * Checks Supabase configuration upfront and never simulates a fake Google login.
 *
 * When Supabase Auth is connected:
 * 1. Calls `supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo } })`
 * 2. On callback, checks whether an existing Syntonía account already owns the email (no duplicates)
 * 3. Routes returning onboarded users to '/' and new/incomplete users to '/onboarding/:step'
 */
export async function initiateGoogleOAuth(): Promise<AuthActionResult> {
  if (!isSupabaseAuthConfigured()) {
    return {
      ok: false,
      pendingBackend: true,
      info: 'Continue with Google requires Supabase Auth & Google OAuth configuration. Once Supabase is connected, Google sign-up will verify email uniqueness and take new users straight into the 4-step onboarding flow (and returning users directly to Home).',
    };
  }

  return {
    ok: false,
    pendingBackend: true,
    info: 'Supabase client is configured. Live Google OAuth sign-in will activate once the database profile schema and Google OAuth provider flow are connected.',
  };
}

/**
 * Supabase-ready password recovery handler.
 */
export async function submitPasswordReset(email: string): Promise<AuthActionResult> {
  const validationError = validateResetEmail(email);
  if (validationError) {
    return { ok: false, error: validationError };
  }

  await new Promise((resolve) => setTimeout(resolve, 220));

  if (!isSupabaseAuthConfigured()) {
    return {
      ok: false,
      pendingBackend: true,
      info: `Email address (${email.trim()}) passed validation. Live password recovery links will be sent automatically once Supabase Auth is connected.`,
    };
  }

  return {
    ok: false,
    pendingBackend: true,
    info: 'Supabase client is configured. Live password recovery emails will activate once Supabase Auth user accounts and database sync are enabled.',
  };
}
