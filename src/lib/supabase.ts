import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export interface SupabaseConfigStatus {
  configured: boolean;
  hasUrl: boolean;
  hasKey: boolean;
  projectOrigin: string | null;
  reason?: string;
}

export interface SupabaseConnectionCheckResult {
  clientInitialized: boolean;
  sessionCheckOk: boolean;
  hasActiveSession: boolean;
  endpointReachable: boolean;
  httpStatus?: number;
  error?: string;
}

function readEnvValue(key: string): string {
  const viteEnv =
    typeof import.meta !== 'undefined' && (import.meta as unknown as { env?: Record<string, unknown> }).env
      ? (import.meta as unknown as { env: Record<string, unknown> }).env
      : undefined;

  const rawFromVite = viteEnv?.[key];
  if (typeof rawFromVite === 'string' && rawFromVite.trim()) {
    return rawFromVite.trim();
  }

  if (typeof process !== 'undefined' && process.env && typeof process.env[key] === 'string') {
    return process.env[key]!.trim();
  }

  return '';
}

function getSupabaseEnv(): { url: string; key: string; invalidSecretKey: boolean } {
  const url = readEnvValue('VITE_SUPABASE_URL') || readEnvValue('NEXT_PUBLIC_SUPABASE_URL');
  const key =
    readEnvValue('VITE_SUPABASE_PUBLISHABLE_KEY') ||
    readEnvValue('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY') ||
    readEnvValue('VITE_SUPABASE_ANON_KEY');

  // Guardrail: never allow secret / service_role keys to initialize a browser client.
  const invalidSecretKey = key.startsWith('sb_secret_') || key.toLowerCase().includes('service_role');

  return { url, key, invalidSecretKey };
}

function isValidHttpUrl(candidate: string): boolean {
  if (!candidate) return false;
  try {
    const parsed = new URL(candidate);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function getSupabaseConfigStatus(): SupabaseConfigStatus {
  const { url, key, invalidSecretKey } = getSupabaseEnv();
  const hasUrl = isValidHttpUrl(url);
  const hasKey = Boolean(key) && !invalidSecretKey;

  let projectOrigin: string | null = null;
  if (hasUrl) {
    try {
      projectOrigin = new URL(url).origin;
    } catch {
      projectOrigin = null;
    }
  }

  if (invalidSecretKey) {
    return {
      configured: false,
      hasUrl,
      hasKey: false,
      projectOrigin,
      reason: 'Refusing to initialize frontend Supabase client with a non-publishable secret key.',
    };
  }

  if (!hasUrl || !hasKey) {
    return {
      configured: false,
      hasUrl,
      hasKey,
      projectOrigin,
      reason: !hasUrl
        ? 'Missing valid VITE_SUPABASE_URL (or NEXT_PUBLIC_SUPABASE_URL).'
        : 'Missing VITE_SUPABASE_PUBLISHABLE_KEY (or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY).',
    };
  }

  return {
    configured: true,
    hasUrl: true,
    hasKey: true,
    projectOrigin,
  };
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseConfigStatus().configured;
}

function createSyntoniaSupabaseClient(): SupabaseClient | null {
  const status = getSupabaseConfigStatus();
  if (!status.configured) {
    return null;
  }

  const { url, key } = getSupabaseEnv();
  let projectScope = 'default';
  try {
    projectScope = new URL(url).hostname.split('.')[0] || 'default';
  } catch {
    projectScope = 'default';
  }

  if (typeof window !== 'undefined') {
    try {
      // Remove legacy unscoped storage key so tokens from another Supabase project never leak across environments.
      window.localStorage.removeItem('syntonia.supabase.auth');
    } catch {
      // Ignore storage access errors
    }
  }

  const isExplicitVerifyEmailCallback =
    typeof window !== 'undefined' &&
    window.location.pathname.replace(/\/+$/, '') === '/auth/verify-email';

  return createClient(url, key, {
    auth: {
      persistSession: typeof window !== 'undefined',
      autoRefreshToken: typeof window !== 'undefined',
      detectSessionInUrl: typeof window !== 'undefined' && !isExplicitVerifyEmailCallback,
      flowType: 'pkce',
      storageKey: `syntonia.supabase.auth.${projectScope}`,
    },
  });
}

export const supabase: SupabaseClient | null = createSyntoniaSupabaseClient();

export function getSupabaseClient(): SupabaseClient {
  if (!supabase) {
    const status = getSupabaseConfigStatus();
    throw new Error(
      status.reason || 'Supabase client is not configured. Check your Supabase URL and publishable key env vars.'
    );
  }
  return supabase;
}

/**
 * Verifies client initialization, auth session lookup, and reachability of the
 * Supabase project's public Auth settings endpoint without querying or mutating
 * application tables.
 */
export async function verifySupabaseClientConnection(): Promise<SupabaseConnectionCheckResult> {
  if (!supabase) {
    const status = getSupabaseConfigStatus();
    return {
      clientInitialized: false,
      sessionCheckOk: false,
      hasActiveSession: false,
      endpointReachable: false,
      error: status.reason || 'Supabase client is unconfigured.',
    };
  }

  let sessionCheckOk = false;
  let hasActiveSession = false;
  let sessionError: string | undefined;

  try {
    const { data, error } = await supabase.auth.getSession();
    if (error) {
      sessionError = error.message;
    } else {
      sessionCheckOk = true;
      hasActiveSession = Boolean(data.session);
    }
  } catch (err) {
    sessionError = err instanceof Error ? err.message : 'Unable to check Supabase auth session.';
  }

  const { url, key } = getSupabaseEnv();
  let endpointReachable = false;
  let httpStatus: number | undefined;
  let endpointError: string | undefined;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const response = await fetch(`${url.replace(/\/$/, '')}/auth/v1/settings`, {
      method: 'GET',
      headers: {
        apikey: key,
      },
      signal: controller.signal,
    });
    clearTimeout(timer);
    httpStatus = response.status;
    endpointReachable = response.ok;
    if (!response.ok) {
      endpointError = `Supabase settings endpoint returned HTTP ${response.status}.`;
    }
  } catch (err) {
    endpointError = err instanceof Error ? err.message : 'Network error reaching Supabase project.';
  }

  return {
    clientInitialized: true,
    sessionCheckOk,
    hasActiveSession,
    endpointReachable,
    httpStatus,
    error: sessionError || endpointError,
  };
}
