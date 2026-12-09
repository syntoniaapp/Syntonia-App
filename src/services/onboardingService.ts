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

/**
 * Sorts sample suggested accounts so profiles matching the user's selected
 * onboarding interests appear first, keeping Syntonía Official prominently visible.
 */
export function rankSuggestedAccountsByInterests(
  accounts: SuggestedAccount[],
  selectedInterests: string[]
): SuggestedAccount[] {
  const interestSet = new Set(selectedInterests.map((i) => i.toLowerCase()));
  return [...accounts].sort((a, b) => {
    if (a.handle === '@syntonia') return -1;
    if (b.handle === '@syntonia') return 1;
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
