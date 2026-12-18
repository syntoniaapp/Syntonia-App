import { SuggestedAccount } from '../types/syntonia';
import { VALIDATION_CONFIG } from '../config/validationConfig';
import { validateUsernameString } from '../utils/validation';
import { detectFileMagicSignature } from './mediaService';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

export interface UsernameValidationResult {
  valid: boolean;
  normalized: string;
  error?: string;
}

export interface UsernameAvailabilityResult {
  available: boolean;
  normalized: string;
  reason?: string;
  suggestions?: string[];
}

export function validateUsernameFormat(raw: string): UsernameValidationResult {
  return validateUsernameString(raw);
}

export async function checkUsernameAvailability(
  rawUsername: string
): Promise<UsernameAvailabilityResult> {
  const check = validateUsernameFormat(rawUsername);
  if (!check.valid) {
    return {
      available: false,
      normalized: check.normalized,
      reason: check.error,
    };
  }

  if (isSupabaseConfigured() && supabase) {
    const { data: sessionData } = await supabase.auth.getSession();
    if (sessionData.session) {
      try {
        const { data: available, error } = await supabase.rpc('is_username_available', {
          candidate: check.normalized,
        });
        if (!error && typeof available === 'boolean') {
          if (available) {
            return { available: true, normalized: check.normalized };
          }
          const base = check.normalized.slice(0, 18);
          return {
            available: false,
            normalized: check.normalized,
            reason: `@${check.normalized} is already taken. Try another username.`,
            suggestions: [`${base}_ng`, `${base}_1`, `${base}24`],
          };
        }
      } catch {
        // Fall through to local preview check
      }
    }
  }

  try {
    const res = await fetch(
      `/api/auth/check-username?username=${encodeURIComponent(check.normalized)}`,
      { credentials: 'include' }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        available: false,
        normalized: check.normalized,
        reason: data?.reason || data?.error || 'Unable to verify username right now.',
      };
    }
    return {
      available: Boolean(data.available),
      normalized: check.normalized,
      reason: data.reason,
      suggestions: Array.isArray(data.suggestions) ? data.suggestions : undefined,
    };
  } catch {
    return {
      available: false,
      normalized: check.normalized,
      reason: 'Network error while checking username availability.',
    };
  }
}

export async function readValidatedAvatarFile(
  file: File
): Promise<{ dataUrl?: string; error?: string }> {
  const config = VALIDATION_CONFIG.media.avatarImage;
  if (file.size <= 0) {
    return { error: 'The selected image file is empty.' };
  }
  if (file.size > config.maxBytes) {
    return { error: 'Profile picture must be 8 MB or smaller.' };
  }

  const detectedMime = await detectFileMagicSignature(file);
  if (!detectedMime || !config.allowedMimeTypes.includes(detectedMime)) {
    return { error: 'Please select a valid PNG, JPG, WEBP, or GIF photo.' };
  }

  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string' && reader.result.startsWith('data:image/')) {
        const img = new Image();
        img.onload = () => {
          if (Math.min(img.naturalWidth || 0, img.naturalHeight || 0) < config.minShortSide) {
            resolve({ error: 'Selected photo resolution is too low. Choose a clearer image.' });
          } else {
            resolve({ dataUrl: reader.result as string });
          }
        };
        img.onerror = () => resolve({ error: 'Selected image file appears corrupted.' });
        img.src = reader.result;
      } else {
        resolve({ error: 'Unable to read the selected image.' });
      }
    };
    reader.onerror = () => resolve({ error: 'Unable to read the selected image.' });
    reader.readAsDataURL(file);
  });
}

/**
 * Renders the user's positioned & zoomed circular profile crop into a crisp 320x320 JPEG.
 */
export function renderCroppedAvatarDataUrl(
  imageSrc: string,
  offsetXPercent: number,
  offsetYPercent: number,
  zoom: number
): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const size = 320;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas context unavailable'));
        return;
      }

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, size, size);

      const minSide = Math.min(img.naturalWidth || 1, img.naturalHeight || 1);
      const baseScale = size / minSide;
      const effectiveScale = baseScale * Math.max(1, Math.min(3, zoom));

      const drawWidth = img.naturalWidth * effectiveScale;
      const drawHeight = img.naturalHeight * effectiveScale;

      const maxPanX = Math.max(0, (drawWidth - size) / 2);
      const maxPanY = Math.max(0, (drawHeight - size) / 2);

      const panX = (Math.max(-100, Math.min(100, offsetXPercent)) / 100) * maxPanX;
      const panY = (Math.max(-100, Math.min(100, offsetYPercent)) / 100) * maxPanY;

      const drawX = (size - drawWidth) / 2 + panX;
      const drawY = (size - drawHeight) / 2 + panY;

      ctx.drawImage(img, drawX, drawY, drawWidth, drawHeight);
      resolve(canvas.toDataURL('image/jpeg', 0.88));
    };
    img.onerror = () => reject(new Error('Failed to load selected image for cropping'));
    img.src = imageSrc;
  });
}

export interface EligibleCommunityProfilesResult {
  accounts: SuggestedAccount[];
  error?: string;
}

export interface FollowedProfileIdsResult {
  ids: string[];
  error?: string;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(value: string): boolean {
  return UUID_REGEX.test(value.trim());
}

function computeProfileInitials(fullName?: string | null, username?: string | null): string {
  const cleaned = (fullName || '').trim();
  if (cleaned) {
    const parts = cleaned.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return parts[0].slice(0, 2).toUpperCase();
  }
  const handle = (username || '').trim().replace(/^@+/, '');
  return handle ? handle.slice(0, 2).toUpperCase() : 'SY';
}

export function isMissingPublicProfilesViewError(
  error: { code?: string | null; message?: string | null } | null | undefined
): boolean {
  if (!error) return false;
  if (error.code === 'PGRST205' || error.code === '42P01') return true;
  const msg = (error.message || '').toLowerCase();
  return (
    msg.includes('public_profiles') &&
    (msg.includes('schema cache') ||
      msg.includes('does not exist') ||
      msg.includes('could not find'))
  );
}

function deriveCommunityCategoryLabel(row: {
  is_official?: boolean | null;
  is_verified_partner?: boolean | null;
  state?: string | null;
}): string {
  if (row.is_official) return 'Official Platform';
  if (row.is_verified_partner) return 'Verified Partner';
  return row.state?.trim() ? `${row.state.trim()} Member` : 'Community Member';
}

interface CommunityProfileRow {
  id: string;
  username: string | null;
  full_name: string | null;
  initials: string | null;
  avatar_url: string | null;
  bio: string | null;
  state: string | null;
  is_official: boolean | null;
  is_verified_partner?: boolean | null;
  pulse_score: number | null;
}

/**
 * Fetches eligible public.public_profiles rows from Supabase for Community discovery & onboarding.
 * Falls back cleanly to active/verified public.profiles rows only when migration 0009
 * (public_profiles view) has not yet been applied in the target Supabase project.
 */
export async function fetchEligibleCommunityAccounts(
  currentUserId: string
): Promise<EligibleCommunityProfilesResult> {
  if (!isSupabaseConfigured() || !supabase || !currentUserId) {
    return { accounts: [] };
  }

  let rows: CommunityProfileRow[] | null = null;
  let queryError: {
    code?: string | null;
    message?: string | null;
    details?: string | null;
    hint?: string | null;
  } | null = null;

  const viewRes = await supabase
    .from('public_profiles')
    .select(
      'id, username, full_name, initials, avatar_url, bio, state, is_official, is_verified_partner, pulse_score'
    )
    .neq('id', currentUserId)
    .order('is_official', { ascending: false })
    .order('pulse_score', { ascending: false })
    .limit(24);

  if (viewRes.error && isMissingPublicProfilesViewError(viewRes.error)) {
    const legacyRes = await supabase
      .from('profiles')
      .select(
        'id, username, full_name, initials, avatar_url, bio, state, account_type, is_official, pulse_score'
      )
      .neq('id', currentUserId)
      .not('username', 'is', null)
      .neq('username', '')
      .eq('account_status', 'active')
      .eq('age_verified', true)
      .eq('onboarding_completed', true)
      .order('is_official', { ascending: false })
      .order('pulse_score', { ascending: false })
      .limit(24);

    queryError = legacyRes.error;
    rows = Array.isArray(legacyRes.data)
      ? legacyRes.data.map((r) => ({
          id: r.id,
          username: r.username,
          full_name: r.full_name,
          initials: r.initials,
          avatar_url: r.avatar_url,
          bio: r.bio,
          state: r.state,
          is_official: r.is_official,
          is_verified_partner: r.account_type === 'partner',
          pulse_score: r.pulse_score,
        }))
      : null;
  } else {
    rows = (viewRes.data as CommunityProfileRow[] | null) ?? null;
    queryError = viewRes.error;
  }

  if (queryError) {
    console.error('[Syntonía Community] Failed to fetch eligible profiles:', {
      code: queryError.code ?? null,
      message: queryError.message ?? 'Unknown query error',
      details: queryError.details ?? null,
      hint: queryError.hint ?? null,
    });
    return {
      accounts: [],
      error: queryError.message || 'Unable to load suggested community accounts.',
    };
  }

  const accounts: SuggestedAccount[] = (rows || [])
    .filter(
      (row) =>
        Boolean(row.id) &&
        row.id !== currentUserId &&
        typeof row.username === 'string' &&
        row.username.trim().length > 0
    )
    .map((row) => {
      const cleanUsername = row.username!.trim().replace(/^@+/, '');
      const cleanState = (row.state || '').trim() || 'Nigeria';
      const cleanBio = (row.bio || '').trim();
      return {
        id: row.id,
        name: (row.full_name || '').trim() || `@${cleanUsername}`,
        handle: `@${cleanUsername}`,
        initials:
          (row.initials || '').trim() || computeProfileInitials(row.full_name, cleanUsername),
        bio:
          cleanBio ||
          (cleanState
            ? `Active Syntonía member in ${cleanState}.`
            : 'Active Syntonía community member.'),
        state: cleanState,
        pulse: Math.round(Number(row.pulse_score ?? 100)),
        isOfficial: Boolean(row.is_official),
        isFollowing: false,
        categoryLabel: deriveCommunityCategoryLabel(row),
        avatarUrl: row.avatar_url || undefined,
      };
    });

  return { accounts };
}

/**
 * Fetches the profile UUIDs already followed by the signed-in user from public.user_follows.
 */
export async function fetchFollowedProfileIds(
  currentUserId: string
): Promise<FollowedProfileIdsResult> {
  if (!isSupabaseConfigured() || !supabase || !currentUserId) {
    return { ids: [] };
  }

  const { data, error } = await supabase
    .from('user_follows')
    .select('following_id')
    .eq('follower_id', currentUserId);

  if (error) {
    console.error('[Syntonía Community] Failed to load existing follows:', {
      code: error.code ?? null,
      message: error.message,
      details: error.details ?? null,
      hint: error.hint ?? null,
    });
    return {
      ids: [],
      error: error.message || 'Unable to check existing follow relationships.',
    };
  }

  const ids = Array.from(
    new Set(
      (data || [])
        .map((row) => row.following_id)
        .filter((id): id is string => typeof id === 'string' && id.length > 0 && id !== currentUserId)
    )
  );

  return { ids };
}

/**
 * Sorts suggested accounts so official accounts and profiles matching the user's
 * selected onboarding interests appear first.
 */
export function rankSuggestedAccountsByInterests(
  accounts: SuggestedAccount[],
  selectedInterests: string[]
): SuggestedAccount[] {
  const interestSet = new Set(selectedInterests.map((i) => i.toLowerCase()));
  return [...accounts].sort((a, b) => {
    if (Boolean(a.isOfficial) !== Boolean(b.isOfficial)) {
      return a.isOfficial ? -1 : 1;
    }
    const scoreA = (a.interests || []).reduce(
      (sum, tag) => sum + (interestSet.has(tag.toLowerCase()) ? 1 : 0),
      0
    );
    const scoreB = (b.interests || []).reduce(
      (sum, tag) => sum + (interestSet.has(tag.toLowerCase()) ? 1 : 0),
      0
    );
    if (scoreB !== scoreA) return scoreB - scoreA;
    return b.pulse - a.pulse;
  });
}
