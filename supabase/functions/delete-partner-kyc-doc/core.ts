/**
 * Core server-side handler for `delete-partner-kyc-doc` Supabase Edge Function.
 *
 * Security invariants:
 * - Authenticates the caller via Supabase Auth (`getUser(jwt)`) and verifies active
 *   administrator standing via existing DB function `public.is_admin()`.
 * - Uses `service_role` credentials strictly server-side to invoke ONLY the
 *   Migration 0010 worker RPCs (EXECUTE granted solely to `service_role`):
 *     - `public.claim_partner_kyc_deletion_operations(p_limit integer DEFAULT 5, p_lease_seconds integer DEFAULT 300)`
 *       (`p_limit` 1..5, `p_lease_seconds` 300..900; invalid values rejected, never silently clamped)
 *     - `public.complete_partner_kyc_deletion_operation(p_operation_id uuid, p_succeeded boolean, p_error text DEFAULT NULL, p_claim_token uuid)`
 * - Requires a valid UUID `claim_token` on every claimed operation before any Storage
 *   deletion or completion RPC call (no Migration 0009 optional-token fallback).
 * - Never deletes any file outside `partner-verification-docs` or outside the exact
 *   owner-scoped `{userId}/kyc/{timestamp}-{uuid}.{ext}` path recorded in an
 *   authorized deletion operation.
 * - Treats HTTP 404 (object already missing in Storage) as successful deletion.
 * - Redacts tokens, signed URLs, credentials, and raw payloads from all logs and responses.
 */

export const ALLOWED_KYC_BUCKET = 'partner-verification-docs' as const;
export const DEFAULT_CLAIM_LIMIT = 5;
export const MIN_CLAIM_LIMIT = 1;
export const MAX_CLAIM_LIMIT = 5;
export const DEFAULT_LEASE_SECONDS = 300;
export const MIN_LEASE_SECONDS = 300;
export const MAX_LEASE_SECONDS = 900;
export const STORAGE_DELETE_TIMEOUT_MS = 15_000;
export const DEFAULT_COMPLETE_REPORT_MAX_ATTEMPTS = 3;
export const DEFAULT_COMPLETE_REPORT_RETRY_DELAY_MS = 250;
export const MAX_REQUEST_BODY_BYTES = 4096;

/**
 * Validates `p_lease_seconds` against the Migration 0010 contract (300..900s).
 * Rejects invalid values rather than silently clamping them.
 */
export function validateLeaseSeconds(leaseSeconds: unknown): number {
  if (
    typeof leaseSeconds !== 'number' ||
    !Number.isInteger(leaseSeconds) ||
    leaseSeconds < MIN_LEASE_SECONDS ||
    leaseSeconds > MAX_LEASE_SECONDS
  ) {
    throw new Error(
      `Invalid p_lease_seconds: must be an integer between ${MIN_LEASE_SECONDS} and ${MAX_LEASE_SECONDS}`
    );
  }
  return leaseSeconds;
}

export const ALLOWED_CORS_HEADERS =
  'authorization, apikey, content-type, x-client-info, x-supabase-api-version' as const;

const UUID_REGEX =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

// Matches live DB `kyc_del_op_path_format_chk`:
// UUID segments allow uppercase/lowercase hex; `/kyc/` and extensions must be lowercase.
const CANONICAL_KYC_OBJECT_PATH_REGEX =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\/kyc\/[0-9]{10,16}-[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\.(jpg|jpeg|png|webp|pdf)$/;

export function isValidUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_REGEX.test(value);
}

/**
 * Structured error preserving PostgreSQL SQLSTATE codes from completion RPC calls.
 */
export class CompletionRpcError extends Error {
  readonly code?: string;

  constructor(message: string, code?: string) {
    super(message);
    this.name = 'CompletionRpcError';
    if (code) {
      this.code = code;
    }
  }
}

/**
 * Builds and strictly validates Migration 0010 `complete_partner_kyc_deletion_operation`
 * RPC arguments. Always includes `p_claim_token` and rejects invalid UUIDs before calling DB.
 */
export function buildCompleteDeletionRpcParams(
  operationId: string,
  succeeded: boolean,
  errorMessage: string | null,
  claimToken: string
): {
  p_operation_id: string;
  p_succeeded: boolean;
  p_error: string | null;
  p_claim_token: string;
} {
  if (!isValidUuid(operationId)) {
    throw new CompletionRpcError('Invalid p_operation_id: must be a valid UUID', '22P02');
  }
  if (!isValidUuid(claimToken)) {
    throw new CompletionRpcError('Invalid p_claim_token: must be a valid UUID', '22023');
  }

  return {
    p_operation_id: operationId,
    p_succeeded: succeeded,
    p_error: errorMessage,
    p_claim_token: claimToken,
  };
}

export interface PartnerKycDeletionOperationRow {
  id: string;
  application_id: string;
  user_id: string;
  storage_bucket: string;
  storage_path: string;
  deletion_reason: string;
  status: string;
  attempt_count: number;
  max_attempts: number;
  next_retry_at: string;
  last_error: string | null;
  requested_by: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
  claimed_at: string;
  lease_expires_at: string;
  claim_token: string;
}

export interface CallerAuthVerificationResult {
  userId: string;
  isAdmin: boolean;
}

export interface StorageDeleteOutcome {
  ok: boolean;
  alreadyMissing: boolean;
  httpStatus: number;
  error?: string;
}

export interface EdgeFunctionLogger {
  info: (event: string, fields?: Record<string, unknown>) => void;
  warn: (event: string, fields?: Record<string, unknown>) => void;
  error: (event: string, fields?: Record<string, unknown>) => void;
}

export interface DeleteKycDocDeps {
  verifyAdminCaller: (
    bearerToken: string
  ) => Promise<CallerAuthVerificationResult | null>;
  claimDeletionOperations: (
    limit: number
  ) => Promise<PartnerKycDeletionOperationRow[]>;
  deleteStorageObject: (
    bucket: string,
    objectPath: string
  ) => Promise<StorageDeleteOutcome>;
  completeDeletionOperation: (
    operationId: string,
    succeeded: boolean,
    errorMessage: string | null,
    claimToken: string
  ) => Promise<void>;
  allowedOrigins: readonly string[];
  logger?: EdgeFunctionLogger;
  completeReportMaxAttempts?: number;
  completeReportRetryDelayMs?: number;
}

export interface OperationProcessingResult {
  operation_id: string;
  application_id: string;
  outcome: 'deleted' | 'already_missing' | 'failed' | 'skipped_duplicate';
  attempt_count: number;
  reported: boolean;
}

/**
 * Normalizes a single configured CORS origin by trimming whitespace, stripping
 * trailing slashes, rejecting any wildcard origin, and enforcing an exact
 * `http:` / `https:` origin with no path, query string, fragment, or userinfo.
 */
export function normalizeAllowedOrigin(rawOrigin: string): string | null {
  const trimmed = rawOrigin.trim();
  if (!trimmed || trimmed.includes('*')) {
    return null;
  }

  const withoutTrailingSlashes = trimmed.replace(/\/+$/, '');
  if (!withoutTrailingSlashes || withoutTrailingSlashes.includes('*')) {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(withoutTrailingSlashes);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return null;
  }
  if (
    parsed.pathname !== '/' ||
    parsed.search !== '' ||
    parsed.hash !== '' ||
    parsed.username !== '' ||
    parsed.password !== ''
  ) {
    return null;
  }

  return parsed.origin;
}

/**
 * Normalizes and deduplicates an array of configured CORS origins while
 * rejecting wildcards and malformed entries.
 */
export function normalizeAllowedOrigins(origins: readonly string[]): string[] {
  const unique = new Set<string>();
  for (const item of origins) {
    if (typeof item !== 'string') continue;
    const normalized = normalizeAllowedOrigin(item);
    if (normalized) {
      unique.add(normalized);
    }
  }
  return Array.from(unique);
}

/**
 * Parses a comma-separated ALLOWED_ORIGINS environment variable value into a
 * normalized, deduplicated allowlist of exact origins (wildcards rejected).
 */
export function parseAllowedOrigins(raw: string | undefined): string[] {
  if (!raw) return [];
  return normalizeAllowedOrigins(raw.split(','));
}

/**
 * Strips secrets, JWTs, query strings (signed URLs), and control characters
 * before writing an error message to logs, HTTP responses, or DB `last_error`.
 */
export function sanitizeErrorMessage(raw: unknown, maxLength = 300): string {
  const base =
    raw instanceof Error
      ? raw.message
      : typeof raw === 'string'
        ? raw
        : 'Unexpected error';

  const cleaned = base
    // Redact JWTs / Bearer tokens
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]')
    .replace(
      /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g,
      '[REDACTED_JWT]'
    )
    // Redact query strings (prevents signed URL token leakage)
    .replace(/\?[^\s"'<>]+/g, '?[REDACTED]')
    // Redact Supabase service/secret keys if accidentally echoed
    .replace(/\bsb_(?:secret|publishable)_[A-Za-z0-9_-]+\b/gi, '[REDACTED_KEY]')
    // Remove control characters and collapse whitespace
    .replace(/[\x00-\x1f\x7f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) {
    return 'Operation failed';
  }
  return cleaned.length > maxLength ? `${cleaned.slice(0, maxLength - 3)}...` : cleaned;
}

/**
 * Validates that an object path strictly conforms to the canonical KYC Storage path
 * format without traversal, double slashes, leading/trailing slashes, or control chars.
 */
export function isCanonicalKycObjectPath(objectPath: unknown): objectPath is string {
  if (typeof objectPath !== 'string' || !objectPath) {
    return false;
  }
  if (
    /[\x00-\x1f\x7f]/.test(objectPath) ||
    objectPath.includes('..') ||
    objectPath.includes('//') ||
    objectPath.startsWith('/') ||
    objectPath.endsWith('/')
  ) {
    return false;
  }
  return CANONICAL_KYC_OBJECT_PATH_REGEX.test(objectPath);
}

/**
 * Validates that a claimed deletion operation carries a valid Migration 0010 UUID
 * `claim_token` and strictly targets the private KYC bucket and an owner-scoped
 * `{userId}/kyc/{timestamp}-{uuid}.{ext}` path belonging to `op.user_id`.
 */
export function validateDeletionOperationTarget(
  op: PartnerKycDeletionOperationRow
): { valid: true } | { valid: false; reason: string } {
  if (!op || typeof op !== 'object') {
    return { valid: false, reason: 'Malformed deletion operation payload' };
  }
  if (!isValidUuid(op.id)) {
    return { valid: false, reason: 'Invalid deletion operation ID' };
  }
  if (!isValidUuid(op.user_id)) {
    return { valid: false, reason: 'Invalid deletion operation user_id' };
  }
  if (typeof op.claim_token !== 'string' || !UUID_REGEX.test(op.claim_token)) {
    return { valid: false, reason: 'Invalid or missing deletion operation claim_token' };
  }
  if (op.storage_bucket !== ALLOWED_KYC_BUCKET) {
    return {
      valid: false,
      reason: `Refused deletion outside allowed bucket (${ALLOWED_KYC_BUCKET})`,
    };
  }

  if (!isCanonicalKycObjectPath(op.storage_path)) {
    return {
      valid: false,
      reason: 'Refused deletion: storage_path violates canonical KYC path format',
    };
  }

  const path = op.storage_path;
  if (
    path.slice(0, 36).toLowerCase() !== op.user_id.toLowerCase() ||
    path.slice(36, 41) !== '/kyc/'
  ) {
    return {
      valid: false,
      reason: 'Refused deletion: storage_path does not match operation user_id scope',
    };
  }

  return { valid: true };
}

/**
 * Encodes a validated object path segment-by-segment for the Storage Admin REST API.
 */
export function encodeStorageObjectPath(objectPath: string): string {
  return objectPath
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

/**
 * Deletes a single Storage object using the Supabase Storage Admin REST API.
 * Independently enforces bucket and canonical KYC object path confinement before
 * building the deletion URL. Treats HTTP 200/204 as deleted and HTTP 404 (or
 * Storage 404-wrapped not_found) as already-missing success.
 */
export async function deleteStorageObjectViaAdminApi(params: {
  supabaseUrl: string;
  serviceRoleKey: string;
  bucket: string;
  objectPath: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}): Promise<StorageDeleteOutcome> {
  if (params.bucket !== ALLOWED_KYC_BUCKET) {
    return {
      ok: false,
      alreadyMissing: false,
      httpStatus: 400,
      error: `Refused storage deletion outside ${ALLOWED_KYC_BUCKET}`,
    };
  }

  if (!isCanonicalKycObjectPath(params.objectPath)) {
    return {
      ok: false,
      alreadyMissing: false,
      httpStatus: 400,
      error: 'Refused storage deletion: objectPath violates canonical KYC path format',
    };
  }

  let parsedBase: URL;
  try {
    parsedBase = new URL(params.supabaseUrl);
  } catch {
    return {
      ok: false,
      alreadyMissing: false,
      httpStatus: 500,
      error: 'Invalid SUPABASE_URL configuration',
    };
  }

  const isLocalDev =
    parsedBase.protocol === 'http:' &&
    (parsedBase.hostname === '127.0.0.1' ||
      parsedBase.hostname === 'localhost' ||
      parsedBase.hostname === 'host.docker.internal' ||
      parsedBase.hostname === 'kong');

  if (parsedBase.protocol !== 'https:' && !isLocalDev) {
    return {
      ok: false,
      alreadyMissing: false,
      httpStatus: 500,
      error: 'SUPABASE_URL must use https',
    };
  }

  const baseOrigin = parsedBase.origin;
  const encodedBucket = encodeURIComponent(params.bucket);
  const encodedPath = encodeStorageObjectPath(params.objectPath);
  const deleteUrl = `${baseOrigin}/storage/v1/object/${encodedBucket}/${encodedPath}`;

  const fetchFn = params.fetchImpl ?? fetch;
  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    params.timeoutMs ?? STORAGE_DELETE_TIMEOUT_MS
  );

  try {
    const response = await fetchFn(deleteUrl, {
      method: 'DELETE',
      headers: {
        apikey: params.serviceRoleKey,
        Authorization: `Bearer ${params.serviceRoleKey}`,
      },
      signal: controller.signal,
    });

    if (response.status === 200 || response.status === 204) {
      await response.body?.cancel();
      return { ok: true, alreadyMissing: false, httpStatus: response.status };
    }

    if (response.status === 404) {
      await response.body?.cancel();
      return { ok: true, alreadyMissing: true, httpStatus: 404 };
    }

    let bodyJson: Record<string, unknown> | null = null;
    try {
      const text = await response.text();
      if (text) {
        bodyJson = JSON.parse(text) as Record<string, unknown>;
      }
    } catch {
      bodyJson = null;
    }

    // Supabase Storage occasionally wraps 404 Object Not Found inside HTTP 400 JSON
    const innerStatus = String(bodyJson?.statusCode ?? '');
    const innerError = String(bodyJson?.error ?? '').toLowerCase();
    const innerMessage = String(bodyJson?.message ?? '').toLowerCase();
    if (
      response.status === 400 &&
      (innerStatus === '404' ||
        innerError === 'not_found' ||
        innerMessage.includes('object not found'))
    ) {
      return { ok: true, alreadyMissing: true, httpStatus: 404 };
    }

    const detail = sanitizeErrorMessage(
      bodyJson?.message ?? bodyJson?.error ?? `Storage API HTTP ${response.status}`
    );
    return {
      ok: false,
      alreadyMissing: false,
      httpStatus: response.status,
      error: `Storage delete failed (HTTP ${response.status}): ${detail}`,
    };
  } catch (err) {
    const isAbort =
      err instanceof Error &&
      (err.name === 'AbortError' || err.message.toLowerCase().includes('aborted'));
    return {
      ok: false,
      alreadyMissing: false,
      httpStatus: 0,
      error: isAbort
        ? 'Storage delete request timed out'
        : `Storage delete network error: ${sanitizeErrorMessage(err)}`,
    };
  } finally {
    clearTimeout(timeout);
  }
}

export function createStructuredLogger(
  sink: (level: 'info' | 'warn' | 'error', line: string) => void = (level, line) => {
    if (level === 'error') console.error(line);
    else if (level === 'warn') console.warn(line);
    else console.info(line);
  }
): EdgeFunctionLogger {
  const emit = (
    level: 'info' | 'warn' | 'error',
    event: string,
    fields?: Record<string, unknown>
  ) => {
    const safeFields: Record<string, unknown> = {};
    if (fields) {
      for (const [key, value] of Object.entries(fields)) {
        if (typeof value === 'string') {
          safeFields[key] = sanitizeErrorMessage(value, 240);
        } else {
          safeFields[key] = value;
        }
      }
    }
    sink(
      level,
      JSON.stringify({
        ts: new Date().toISOString(),
        fn: 'delete-partner-kyc-doc',
        level,
        event,
        ...safeFields,
      })
    );
  };

  return {
    info: (event, fields) => emit('info', event, fields),
    warn: (event, fields) => emit('warn', event, fields),
    error: (event, fields) => emit('error', event, fields),
  };
}

function isOriginAllowed(
  origin: string | null,
  normalizedAllowedOrigins: readonly string[]
): origin is string {
  if (!origin || origin.includes('*')) {
    return false;
  }
  return normalizedAllowedOrigins.includes(origin);
}

function buildHeaders(
  request: Request,
  normalizedAllowedOrigins: readonly string[],
  options: { includeContentType?: boolean } = {}
): Record<string, string> {
  const headers: Record<string, string> = {
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    Vary: 'Origin',
  };

  if (options.includeContentType !== false) {
    headers['Content-Type'] = 'application/json; charset=utf-8';
  }

  const origin = request.headers.get('origin');
  if (isOriginAllowed(origin, normalizedAllowedOrigins)) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Access-Control-Allow-Methods'] = 'POST, OPTIONS';
    headers['Access-Control-Allow-Headers'] = ALLOWED_CORS_HEADERS;
  }

  return headers;
}

function jsonResponse(
  status: number,
  body: Record<string, unknown>,
  request: Request,
  normalizedAllowedOrigins: readonly string[]
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: buildHeaders(request, normalizedAllowedOrigins),
  });
}

function extractBearerToken(request: Request): string | null {
  const authHeader = request.headers.get('authorization');
  if (!authHeader) return null;
  const match = authHeader.match(/^Bearer\s+([^\s]+)$/i);
  if (!match || !match[1]) return null;
  const token = match[1].trim();
  return token.length >= 20 ? token : null;
}

async function parseRequestLimit(
  request: Request
): Promise<{ ok: true; limit: number } | { ok: false; error: string }> {
  const contentLengthHeader = request.headers.get('content-length');
  if (contentLengthHeader !== null) {
    const declaredBytes = Number(contentLengthHeader);
    if (Number.isFinite(declaredBytes) && declaredBytes > MAX_REQUEST_BODY_BYTES) {
      return {
        ok: false,
        error: `Request body exceeds maximum allowed size of ${MAX_REQUEST_BODY_BYTES} bytes`,
      };
    }
  }

  const rawBuffer = await request.arrayBuffer();
  if (rawBuffer.byteLength > MAX_REQUEST_BODY_BYTES) {
    return {
      ok: false,
      error: `Request body exceeds maximum allowed size of ${MAX_REQUEST_BODY_BYTES} bytes`,
    };
  }

  const rawText = new TextDecoder().decode(rawBuffer).trim();
  if (!rawText) {
    return { ok: true, limit: DEFAULT_CLAIM_LIMIT };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, error: 'Request body must be valid JSON' };
  }

  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Request body must be a JSON object' };
  }

  const record = parsed as Record<string, unknown>;
  const unexpectedKeys = Object.keys(record).filter((k) => k !== 'limit');
  if (unexpectedKeys.length > 0) {
    return {
      ok: false,
      error: 'Unsupported request parameter(s); only optional integer "limit" is accepted',
    };
  }

  if (record.limit === undefined) {
    return { ok: true, limit: DEFAULT_CLAIM_LIMIT };
  }

  if (
    typeof record.limit !== 'number' ||
    !Number.isInteger(record.limit) ||
    record.limit < MIN_CLAIM_LIMIT ||
    record.limit > MAX_CLAIM_LIMIT
  ) {
    return {
      ok: false,
      error: `Parameter "limit" must be an integer between ${MIN_CLAIM_LIMIT} and ${MAX_CLAIM_LIMIT}`,
    };
  }

  return { ok: true, limit: record.limit };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const NON_RETRYABLE_SQLSTATES = new Set(['P0002', '22023', '22P02', '42501']);

const NON_RETRYABLE_ERROR_PATTERNS = [
  'claim_token',
  'claim token',
  'stale claim',
  'lease was reclaimed',
  'not in_progress',
  'already completed',
  'not found',
  'invalid input syntax',
  'permission denied',
  'dead_letter',
  'invalid operation state',
] as const;

export function isNonRetryableCompleteError(err: unknown): boolean {
  if (err && typeof err === 'object' && 'code' in err) {
    const rawCode = (err as { code?: unknown }).code;
    if (
      typeof rawCode === 'string' &&
      NON_RETRYABLE_SQLSTATES.has(rawCode.trim().toUpperCase())
    ) {
      return true;
    }
  }

  const message = sanitizeErrorMessage(err).toLowerCase();
  return NON_RETRYABLE_ERROR_PATTERNS.some((pattern) => message.includes(pattern));
}

/**
 * Retries `completeDeletionOperation` on transient RPC/network failures within the
 * current invocation to minimize operations left in `in_progress` after Storage
 * deletion has already executed. Stops immediately on terminal/validation/fencing errors.
 */
async function reportOperationCompletionWithRetry(params: {
  completeDeletionOperation: DeleteKycDocDeps['completeDeletionOperation'];
  operationId: string;
  succeeded: boolean;
  errorMessage: string | null;
  claimToken: string;
  maxAttempts: number;
  retryDelayMs: number;
}): Promise<{ reported: true; attempts: number } | { reported: false; attempts: number; error: unknown }> {
  let lastError: unknown = null;
  for (let attempt = 1; attempt <= params.maxAttempts; attempt += 1) {
    try {
      await params.completeDeletionOperation(
        params.operationId,
        params.succeeded,
        params.errorMessage,
        params.claimToken
      );
      return { reported: true, attempts: attempt };
    } catch (err) {
      lastError = err;
      if (attempt >= params.maxAttempts || isNonRetryableCompleteError(err)) {
        return { reported: false, attempts: attempt, error: lastError };
      }
      if (params.retryDelayMs > 0) {
        await sleep(params.retryDelayMs * attempt);
      }
    }
  }
  return { reported: false, attempts: params.maxAttempts, error: lastError };
}

/**
 * Main HTTP request handler (runtime-agnostic for Deno Edge Runtime & automated tests).
 */
export async function handleDeletePartnerKycDocRequest(
  request: Request,
  deps: DeleteKycDocDeps
): Promise<Response> {
  const logger = deps.logger ?? createStructuredLogger();
  const allowedOrigins = normalizeAllowedOrigins(deps.allowedOrigins);
  const completeReportMaxAttempts = Math.min(
    5,
    Math.max(1, Math.trunc(deps.completeReportMaxAttempts ?? DEFAULT_COMPLETE_REPORT_MAX_ATTEMPTS))
  );
  const completeReportRetryDelayMs = Math.min(
    2_000,
    Math.max(0, Math.trunc(deps.completeReportRetryDelayMs ?? DEFAULT_COMPLETE_REPORT_RETRY_DELAY_MS))
  );

  // 1. CORS preflight (strictly allowlisted origins only; never wildcard `*`)
  if (request.method === 'OPTIONS') {
    const origin = request.headers.get('origin');
    if (!isOriginAllowed(origin, allowedOrigins)) {
      return jsonResponse(403, { error: 'Origin not allowed' }, request, allowedOrigins);
    }
    return new Response(null, {
      status: 204,
      headers: buildHeaders(request, allowedOrigins, { includeContentType: false }),
    });
  }

  // 2. Method enforcement
  if (request.method !== 'POST') {
    return jsonResponse(
      405,
      { error: 'Method not allowed; use POST' },
      request,
      allowedOrigins
    );
  }

  // 2b. Enforce exact Origin allowlist when a POST request provides an Origin header
  // (server-to-server POST requests without an Origin header remain permitted).
  const postOrigin = request.headers.get('origin');
  if (postOrigin !== null && !isOriginAllowed(postOrigin, allowedOrigins)) {
    logger.warn('cors.origin_rejected', { method: 'POST' });
    return jsonResponse(403, { error: 'Origin not allowed' }, request, allowedOrigins);
  }

  // 3. Authenticate caller JWT
  const bearerToken = extractBearerToken(request);
  if (!bearerToken) {
    logger.warn('auth.missing_token');
    return jsonResponse(
      401,
      { error: 'Authentication required' },
      request,
      allowedOrigins
    );
  }

  let caller: CallerAuthVerificationResult | null;
  try {
    caller = await deps.verifyAdminCaller(bearerToken);
  } catch (err) {
    logger.error('auth.verification_error', {
      reason: sanitizeErrorMessage(err),
    });
    return jsonResponse(
      500,
      { error: 'Unable to verify caller authorization' },
      request,
      allowedOrigins
    );
  }

  if (!caller || !caller.userId) {
    logger.warn('auth.invalid_token');
    return jsonResponse(
      401,
      { error: 'Invalid or expired authentication token' },
      request,
      allowedOrigins
    );
  }

  if (!caller.isAdmin) {
    logger.warn('auth.forbidden_non_admin', { caller_id: caller.userId });
    return jsonResponse(
      403,
      { error: 'Forbidden: Active administrator privileges required' },
      request,
      allowedOrigins
    );
  }

  // 4. Validate optional batch limit (rejects arbitrary paths/buckets in request body)
  const limitResult = await parseRequestLimit(request);
  if (!limitResult.ok) {
    logger.warn('request.invalid_payload', {
      caller_id: caller.userId,
      reason: limitResult.error,
    });
    return jsonResponse(400, { error: limitResult.error }, request, allowedOrigins);
  }

  logger.info('batch.start', {
    caller_id: caller.userId,
    limit: limitResult.limit,
  });

  // 5. Claim eligible operations authoritatively via DB RPC (FOR UPDATE SKIP LOCKED)
  let claimedOps: PartnerKycDeletionOperationRow[];
  try {
    claimedOps = await deps.claimDeletionOperations(limitResult.limit);
  } catch (err) {
    logger.error('batch.claim_failed', {
      caller_id: caller.userId,
      reason: sanitizeErrorMessage(err),
    });
    return jsonResponse(
      500,
      { error: 'Failed to claim KYC deletion operations' },
      request,
      allowedOrigins
    );
  }

  const processedIds = new Set<string>();
  const results: OperationProcessingResult[] = [];
  let completedCount = 0;
  let alreadyMissingCount = 0;
  let failedCount = 0;
  let skippedDuplicateCount = 0;

  // 6. Process each claimed operation strictly once
  for (const op of claimedOps) {
    const rawOpId = typeof op?.id === 'string' ? op.id : '';
    const rawAppId = typeof op?.application_id === 'string' ? op.application_id : '';
    const rawAttemptCount = typeof op?.attempt_count === 'number' ? op.attempt_count : 0;
    const hasValidOpId = isValidUuid(op?.id);
    const validClaimToken = isValidUuid(op?.claim_token) ? op.claim_token : null;

    if (hasValidOpId && processedIds.has(op.id)) {
      skippedDuplicateCount += 1;
      logger.warn('operation.duplicate_skipped', {
        operation_id: op.id,
        application_id: rawAppId,
      });
      results.push({
        operation_id: op.id,
        application_id: rawAppId,
        outcome: 'skipped_duplicate',
        attempt_count: rawAttemptCount,
        reported: false,
      });
      continue;
    }
    if (hasValidOpId) {
      processedIds.add(op.id);
    }

    // Defensive claim_token, bucket, and owner-scoped path validation before any Storage API call
    const targetValidation = validateDeletionOperationTarget(op);
    if (!targetValidation.valid) {
      failedCount += 1;
      logger.error('operation.target_rejected', {
        operation_id: rawOpId,
        application_id: rawAppId,
        reason: targetValidation.reason,
      });

      // Never invoke the completion RPC without both a valid operation UUID and valid claim_token
      if (!hasValidOpId || !validClaimToken) {
        logger.error('operation.completion_skipped_invalid_fencing', {
          operation_id: rawOpId,
          application_id: rawAppId,
          has_valid_operation_id: hasValidOpId,
          has_valid_claim_token: Boolean(validClaimToken),
          reason: targetValidation.reason,
        });
        results.push({
          operation_id: rawOpId,
          application_id: rawAppId,
          outcome: 'failed',
          attempt_count: rawAttemptCount,
          reported: false,
        });
        continue;
      }

      const reportOutcome = await reportOperationCompletionWithRetry({
        completeDeletionOperation: deps.completeDeletionOperation,
        operationId: op.id,
        succeeded: false,
        errorMessage: sanitizeErrorMessage(targetValidation.reason),
        claimToken: validClaimToken,
        maxAttempts: completeReportMaxAttempts,
        retryDelayMs: completeReportRetryDelayMs,
      });
      if (!reportOutcome.reported) {
        logger.error('operation.report_failure_error', {
          operation_id: op.id,
          report_attempts: reportOutcome.attempts,
          reason: sanitizeErrorMessage(reportOutcome.error),
        });
      }

      results.push({
        operation_id: op.id,
        application_id: rawAppId,
        outcome: 'failed',
        attempt_count: rawAttemptCount,
        reported: reportOutcome.reported,
      });
      continue;
    }

    // Guaranteed valid UUIDs after validateDeletionOperationTarget(op) passed
    const verifiedClaimToken = validClaimToken as string;

    // Execute single-object deletion via Storage Admin API (resilient to unexpected exceptions)
    let deleteOutcome: StorageDeleteOutcome;
    try {
      deleteOutcome = await deps.deleteStorageObject(
        op.storage_bucket,
        op.storage_path
      );
    } catch (err) {
      deleteOutcome = {
        ok: false,
        alreadyMissing: false,
        httpStatus: 0,
        error: `Storage delete unexpected error: ${sanitizeErrorMessage(err)}`,
      };
    }

    if (deleteOutcome.ok) {
      const reportOutcome = await reportOperationCompletionWithRetry({
        completeDeletionOperation: deps.completeDeletionOperation,
        operationId: op.id,
        succeeded: true,
        errorMessage: null,
        claimToken: verifiedClaimToken,
        maxAttempts: completeReportMaxAttempts,
        retryDelayMs: completeReportRetryDelayMs,
      });

      if (reportOutcome.reported) {
        completedCount += 1;
        if (deleteOutcome.alreadyMissing) {
          alreadyMissingCount += 1;
        }
        logger.info('operation.completed', {
          operation_id: op.id,
          application_id: op.application_id,
          attempt_count: op.attempt_count,
          already_missing: deleteOutcome.alreadyMissing,
          http_status: deleteOutcome.httpStatus,
          report_attempts: reportOutcome.attempts,
        });
        results.push({
          operation_id: op.id,
          application_id: op.application_id,
          outcome: deleteOutcome.alreadyMissing ? 'already_missing' : 'deleted',
          attempt_count: op.attempt_count,
          reported: true,
        });
      } else {
        failedCount += 1;
        logger.error('operation.report_success_error', {
          operation_id: op.id,
          application_id: op.application_id,
          report_attempts: reportOutcome.attempts,
          reason: sanitizeErrorMessage(reportOutcome.error),
        });
        results.push({
          operation_id: op.id,
          application_id: op.application_id,
          outcome: 'failed',
          attempt_count: op.attempt_count,
          reported: false,
        });
      }
    } else {
      failedCount += 1;
      const safeErr = sanitizeErrorMessage(
        deleteOutcome.error ?? 'Storage deletion failed'
      );
      logger.warn('operation.storage_delete_failed', {
        operation_id: op.id,
        application_id: op.application_id,
        attempt_count: op.attempt_count,
        http_status: deleteOutcome.httpStatus,
        reason: safeErr,
      });

      const reportOutcome = await reportOperationCompletionWithRetry({
        completeDeletionOperation: deps.completeDeletionOperation,
        operationId: op.id,
        succeeded: false,
        errorMessage: safeErr,
        claimToken: verifiedClaimToken,
        maxAttempts: completeReportMaxAttempts,
        retryDelayMs: completeReportRetryDelayMs,
      });
      if (!reportOutcome.reported) {
        logger.error('operation.report_failure_error', {
          operation_id: op.id,
          application_id: op.application_id,
          report_attempts: reportOutcome.attempts,
          reason: sanitizeErrorMessage(reportOutcome.error),
        });
      }

      results.push({
        operation_id: op.id,
        application_id: op.application_id,
        outcome: 'failed',
        attempt_count: op.attempt_count,
        reported: reportOutcome.reported,
      });
    }
  }

  logger.info('batch.finished', {
    caller_id: caller.userId,
    claimed: claimedOps.length,
    completed: completedCount,
    already_missing: alreadyMissingCount,
    failed: failedCount,
    skipped_duplicate: skippedDuplicateCount,
  });

  return jsonResponse(
    200,
    {
      ok: true,
      claimed: claimedOps.length,
      completed: completedCount,
      already_missing: alreadyMissingCount,
      failed: failedCount,
      skipped_duplicate: skippedDuplicateCount,
      results,
    },
    request,
    allowedOrigins
  );
}
