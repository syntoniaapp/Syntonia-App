import {
  type NumberRuleKey,
  type NumberValidationRule,
  type TextRuleKey,
  type TextValidationRule,
  VALIDATION_CONFIG,
} from '../config/validationConfig.ts';

export interface FieldValidationResult {
  valid: boolean;
  error?: string;
  wordCount?: number;
  cleanedText?: string;
}

export interface NumericValidationResult {
  valid: boolean;
  value?: number;
  error?: string;
}

const REPEATED_CHAR_NOISE_RE = /(.)\1{4,}/i;
const PUNCT_TRIM_RE = /^[^\p{L}\p{N}#@]+|[^\p{L}\p{N}]+$/gu;
const HAS_ALNUM_RE = /[\p{L}\p{N}]/u;

export function normalizeWhitespace(value: string): string {
  return String(value || '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Extracts meaningful words while ignoring extra spacing, standalone symbols,
 * and obvious keyboard-mashing / repeated-character filler.
 */
export function extractMeaningfulWords(value: string): string[] {
  const normalized = normalizeWhitespace(value);
  if (!normalized) return [];

  const rawTokens = normalized.split(/\s+/);
  const meaningful: string[] = [];

  for (const raw of rawTokens) {
    const cleaned = raw.replace(PUNCT_TRIM_RE, '');
    if (!cleaned || !HAS_ALNUM_RE.test(cleaned)) {
      continue;
    }
    const strippedTag = cleaned.replace(/^[@#]+/, '');
    if (!strippedTag || !HAS_ALNUM_RE.test(strippedTag)) {
      continue;
    }
    if (REPEATED_CHAR_NOISE_RE.test(strippedTag)) {
      continue;
    }
    meaningful.push(cleaned.toLowerCase());
  }

  return meaningful;
}

export function countMeaningfulWords(value: string): number {
  return extractMeaningfulWords(value).length;
}

function hasExcessiveWordRepetition(words: string[], minWords: number): boolean {
  if (words.length < Math.max(4, minWords)) return false;
  const uniqueCount = new Set(words).size;
  const requiredUnique = Math.min(3, Math.max(2, Math.ceil(minWords * 0.35)));
  return uniqueCount < requiredUnique;
}

function isPureNoise(value: string): boolean {
  const normalized = normalizeWhitespace(value);
  if (!normalized) return false;
  const alnumChars = normalized.replace(/[^\p{L}\p{N}]/gu, '');
  if (!alnumChars) return true;
  if (alnumChars.length >= 6 && REPEATED_CHAR_NOISE_RE.test(alnumChars) && new Set(alnumChars.toLowerCase()).size <= 2) {
    return true;
  }
  return false;
}

export function validateTextRule(
  ruleKey: TextRuleKey,
  rawValue: string,
  options?: { overrideRequired?: boolean }
): FieldValidationResult {
  const rule: TextValidationRule = VALIDATION_CONFIG.text[ruleKey];
  const cleaned = normalizeWhitespace(rawValue);
  const required = options?.overrideRequired ?? rule.required ?? false;

  if (!cleaned) {
    if (!required) {
      return { valid: true, cleanedText: '', wordCount: 0 };
    }
    return { valid: false, error: `${rule.label} is required.`, wordCount: 0 };
  }

  if (isPureNoise(cleaned)) {
    return {
      valid: false,
      error: `Enter clear, meaningful text for ${rule.label.toLowerCase()}.`,
      wordCount: 0,
    };
  }

  if (cleaned.length > rule.maxChars) {
    return {
      valid: false,
      error: `${rule.label} must not exceed ${rule.maxChars.toLocaleString()} characters.`,
    };
  }

  const words = extractMeaningfulWords(cleaned);
  const wordCount = words.length;

  if ('minChars' in rule && rule.minChars && cleaned.length < rule.minChars && !rule.minWords) {
    return {
      valid: false,
      error: `${rule.label} is too short.`,
      wordCount,
    };
  }

  if (rule.minWords && wordCount < rule.minWords) {
    return {
      valid: false,
      error: `${rule.label} must contain at least ${rule.minWords} ${rule.minWords === 1 ? 'word' : 'words'}.`,
      wordCount,
    };
  }

  if (rule.minWords && rule.minWords >= 3 && hasExcessiveWordRepetition(words, rule.minWords)) {
    return {
      valid: false,
      error: `Please provide genuine, varied details for ${rule.label.toLowerCase()}.`,
      wordCount,
    };
  }

  if (rule.maxWords && wordCount > rule.maxWords) {
    return {
      valid: false,
      error: `${rule.label} must not exceed ${rule.maxWords} words.`,
      wordCount,
    };
  }

  if ('minChars' in rule && rule.minChars && cleaned.length < rule.minChars) {
    return {
      valid: false,
      error: `Please add more detail to ${rule.label.toLowerCase()}.`,
      wordCount,
    };
  }

  return { valid: true, cleanedText: cleaned, wordCount };
}

export function validateFullName(rawName: string): FieldValidationResult {
  const result = validateTextRule('fullName', rawName);
  if (!result.valid) {
    if (!normalizeWhitespace(rawName)) {
      return { valid: false, error: 'Enter your full name.' };
    }
    return {
      valid: false,
      error: 'Enter your full name with at least 2 words (first and last name).',
    };
  }

  const words = extractMeaningfulWords(rawName);
  if (words.some((w) => w.length < 2) && words.filter((w) => w.length >= 2).length < 2) {
    return {
      valid: false,
      error: 'Enter your complete first and last name.',
    };
  }

  return result;
}

export function validateEmail(rawEmail: string): FieldValidationResult {
  const cleaned = String(rawEmail || '').trim().toLowerCase();
  if (!cleaned) {
    return { valid: false, error: 'Enter your email address.' };
  }
  if (cleaned.length > 180 || !VALIDATION_CONFIG.account.emailRegex.test(cleaned)) {
    return { valid: false, error: 'Enter a valid email address.' };
  }
  return { valid: true, cleanedText: cleaned };
}

export function validatePhoneNumber(rawPhone: string, required = true): FieldValidationResult {
  const cleaned = String(rawPhone || '').trim();
  if (!cleaned) {
    return required
      ? { valid: false, error: 'Enter a phone number.' }
      : { valid: true, cleanedText: '' };
  }

  if (!VALIDATION_CONFIG.account.phoneInputRegex.test(cleaned)) {
    return {
      valid: false,
      error: 'Enter a valid phone number (for example, 08012345678 or +2348012345678).',
    };
  }

  const digits = cleaned.replace(/\D/g, '');
  if (
    digits.length < VALIDATION_CONFIG.account.minPhoneDigits ||
    digits.length > VALIDATION_CONFIG.account.maxPhoneDigits
  ) {
    return {
      valid: false,
      error: 'Enter a valid phone number.',
    };
  }

  // Validate Nigerian formats strictly when starting with local 0 or 234 prefix
  if (digits.startsWith('0') && digits.length === 11 && !VALIDATION_CONFIG.account.nigerianLocalPhoneRegex.test(digits)) {
    return {
      valid: false,
      error: 'Enter a valid Nigerian phone number (e.g. 08012345678).',
    };
  }
  if (digits.startsWith('234') && !VALIDATION_CONFIG.account.nigerianIntlPhoneRegex.test(digits)) {
    return {
      valid: false,
      error: 'Enter a valid Nigerian phone number (e.g. +2348012345678).',
    };
  }

  return { valid: true, cleanedText: cleaned };
}

export function validatePassword(rawPassword: string): FieldValidationResult {
  const password = String(rawPassword || '');
  if (!password) {
    return { valid: false, error: 'Enter a password.' };
  }
  if (password.length < VALIDATION_CONFIG.account.passwordMinChars) {
    return {
      valid: false,
      error: `Password must be at least ${VALIDATION_CONFIG.account.passwordMinChars} characters long.`,
    };
  }
  if (password.length > VALIDATION_CONFIG.account.passwordMaxChars) {
    return {
      valid: false,
      error: `Password must not exceed ${VALIDATION_CONFIG.account.passwordMaxChars} characters.`,
    };
  }
  return { valid: true, cleanedText: password };
}

export function validateUsernameString(rawUsername: string): {
  valid: boolean;
  normalized: string;
  error?: string;
} {
  const stripped = String(rawUsername || '').trim().replace(/^@+/, '');
  const normalized = stripped.toLowerCase();

  if (!stripped) {
    return { valid: false, normalized, error: 'Choose a username to continue.' };
  }
  if (/\s/.test(stripped)) {
    return { valid: false, normalized, error: 'Usernames cannot contain spaces.' };
  }
  if (!VALIDATION_CONFIG.account.usernameRegex.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: 'Use only letters, numbers, and underscores (_).',
    };
  }
  if (normalized.length < VALIDATION_CONFIG.account.usernameMinChars) {
    return {
      valid: false,
      normalized,
      error: `Username must be at least ${VALIDATION_CONFIG.account.usernameMinChars} characters long.`,
    };
  }
  if (normalized.length > VALIDATION_CONFIG.account.usernameMaxChars) {
    return {
      valid: false,
      normalized,
      error: `Username must be ${VALIDATION_CONFIG.account.usernameMaxChars} characters or fewer.`,
    };
  }
  if (normalized.startsWith('_') || normalized.endsWith('_') || normalized.includes('__')) {
    return {
      valid: false,
      normalized,
      error: 'Avoid leading, trailing, or consecutive underscores.',
    };
  }
  if (VALIDATION_CONFIG.account.reservedUsernames.includes(normalized)) {
    return {
      valid: false,
      normalized,
      error: 'This username is reserved. Please pick another one.',
    };
  }
  return { valid: true, normalized };
}

/**
 * Strips non-numeric characters immediately on keystroke/paste so letters
 * cannot be entered into numeric fields.
 */
export function sanitizeNumericInput(raw: string, allowDecimal = false): string {
  const str = String(raw ?? '');
  if (!allowDecimal) {
    return str.replace(/[^\d]/g, '');
  }
  let seenDot = false;
  let result = '';
  for (const ch of str) {
    if (ch >= '0' && ch <= '9') {
      result += ch;
    } else if (ch === '.' && !seenDot) {
      seenDot = true;
      result += ch;
    }
  }
  return result;
}

export function validateNumberRule(
  ruleKey: NumberRuleKey,
  rawValue: string | number | undefined | null,
  options?: { required?: boolean; customLabel?: string }
): NumericValidationResult {
  const rule: NumberValidationRule = VALIDATION_CONFIG.numbers[ruleKey];
  const label = options?.customLabel || rule.label;
  const required = options?.required ?? true;

  if (rawValue === undefined || rawValue === null || String(rawValue).trim() === '') {
    if (!required) return { valid: true };
    return { valid: false, error: `Enter ${label.toLowerCase()}.` };
  }

  const rawStr = String(rawValue).trim().replace(/,/g, '');
  if (!/^-?\d+(\.\d+)?$/.test(rawStr)) {
    return { valid: false, error: `${label} must be a valid number.` };
  }

  const num = Number(rawStr);
  if (!Number.isFinite(num)) {
    return { valid: false, error: `${label} must be a valid number.` };
  }

  if (rule.integer && !Number.isInteger(num)) {
    return { valid: false, error: `${label} must be a whole number.` };
  }

  if (rule.mustBePositive && num <= 0) {
    return { valid: false, error: `${label} must be greater than zero.` };
  }

  if (num < rule.min) {
    return {
      valid: false,
      error: `${label} must be at least ${rule.min.toLocaleString()}.`,
    };
  }

  if (num > rule.max) {
    return {
      valid: false,
      error: `${label} cannot exceed ${rule.max.toLocaleString()}.`,
    };
  }

  return { valid: true, value: num };
}

export function calculateAgeYears(dob: string): number | null {
  if (!dob) return null;
  const birth = new Date(`${dob}T00:00:00`);
  if (Number.isNaN(birth.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const monthDiff = today.getMonth() - birth.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) {
    age -= 1;
  }
  return age;
}
