import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ALLOWED_CORS_HEADERS,
  ALLOWED_KYC_BUCKET,
  CompletionRpcError,
  DEFAULT_LEASE_SECONDS,
  MAX_LEASE_SECONDS,
  MAX_REQUEST_BODY_BYTES,
  MIN_LEASE_SECONDS,
  type DeleteKycDocDeps,
  type PartnerKycDeletionOperationRow,
  buildCompleteDeletionRpcParams,
  createStructuredLogger,
  deleteStorageObjectViaAdminApi,
  handleDeletePartnerKycDocRequest,
  isNonRetryableCompleteError,
  normalizeAllowedOrigin,
  parseAllowedOrigins,
  sanitizeErrorMessage,
  validateDeletionOperationTarget,
  validateLeaseSeconds,
} from './core.ts';

const ADMIN_ID = '11111111-1111-4111-8111-111111111111';
const USER_ID = '22222222-2222-4222-8222-222222222222';
const OTHER_USER_ID = '33333333-3333-4333-8333-333333333333';
const APP_ID = '44444444-4444-4444-8444-444444444444';
const OP_ID_1 = '55555555-5555-4555-8555-555555555555';
const OP_ID_2 = '66666666-6666-4666-8666-666666666666';
const CLAIM_TOKEN_DEFAULT = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const CLAIM_TOKEN_2 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const VALID_PATH_1 = `${USER_ID}/kyc/1735000000001-77777777-7777-4777-8777-777777777777.pdf`;
const VALID_PATH_2 = `${USER_ID}/kyc/1735000000002-88888888-8888-4888-8888-888888888888.png`;
const FAKE_JWT = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMTExIn0.signaturetoken123456';

function makeOp(
  overrides: Partial<PartnerKycDeletionOperationRow> = {}
): PartnerKycDeletionOperationRow {
  const nowMs = Date.now();
  const now = new Date(nowMs).toISOString();
  const leaseExpiresAt = new Date(nowMs + DEFAULT_LEASE_SECONDS * 1000).toISOString();
  return {
    id: OP_ID_1,
    application_id: APP_ID,
    user_id: USER_ID,
    storage_bucket: ALLOWED_KYC_BUCKET,
    storage_path: VALID_PATH_1,
    deletion_reason: 'superseded_resubmission',
    status: 'in_progress',
    attempt_count: 1,
    max_attempts: 5,
    next_retry_at: now,
    last_error: null,
    requested_by: ADMIN_ID,
    completed_at: null,
    created_at: now,
    updated_at: now,
    claimed_at: now,
    lease_expires_at: leaseExpiresAt,
    claim_token: CLAIM_TOKEN_DEFAULT,
    ...overrides,
  };
}

function makePostRequest(
  body?: unknown,
  headers: Record<string, string> = {}
): Request {
  const initHeaders: Record<string, string> = {
    Authorization: `Bearer ${FAKE_JWT}`,
    ...headers,
  };
  if (body !== undefined) {
    initHeaders['Content-Type'] = 'application/json';
  }
  return new Request('https://example.supabase.co/functions/v1/delete-partner-kyc-doc', {
    method: 'POST',
    headers: initHeaders,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

function createCapturingLogger() {
  const lines: string[] = [];
  const logger = createStructuredLogger((_level, line) => {
    lines.push(line);
  });
  return { logger, lines };
}

test('1. Successful deletion claims operation, deletes exact Storage path, and reports p_succeeded=true with claim_token', async () => {
  const deletedTargets: Array<{ bucket: string; path: string }> = [];
  const completions: Array<{ id: string; succeeded: boolean; error: string | null; claimToken: string }> = [];
  const { logger, lines } = createCapturingLogger();

  const deps: DeleteKycDocDeps = {
    allowedOrigins: [],
    logger,
    verifyAdminCaller: async () => ({ userId: ADMIN_ID, isAdmin: true }),
    claimDeletionOperations: async (limit) => {
      assert.equal(limit, 5);
      return [makeOp()];
    },
    deleteStorageObject: async (bucket, path) => {
      deletedTargets.push({ bucket, path });
      return { ok: true, alreadyMissing: false, httpStatus: 200 };
    },
    completeDeletionOperation: async (id, succeeded, error, claimToken) => {
      completions.push({ id, succeeded, error, claimToken });
    },
  };

  const res = await handleDeletePartnerKycDocRequest(makePostRequest({ limit: 5 }), deps);
  assert.equal(res.status, 200);

  const payload = await res.json();
  assert.equal(payload.ok, true);
  assert.equal(payload.claimed, 1);
  assert.equal(payload.completed, 1);
  assert.equal(payload.already_missing, 0);
  assert.equal(payload.failed, 0);
  assert.deepEqual(deletedTargets, [{ bucket: ALLOWED_KYC_BUCKET, path: VALID_PATH_1 }]);
  assert.deepEqual(completions, [
    { id: OP_ID_1, succeeded: true, error: null, claimToken: CLAIM_TOKEN_DEFAULT },
  ]);

  // Ensure JWT never appears in logs
  assert.equal(lines.some((line) => line.includes(FAKE_JWT)), false);
});

test('2. Already-missing Storage file (HTTP 404) is treated as successful deletion', async () => {
  const completions: Array<{ id: string; succeeded: boolean; error: string | null }> = [];
  const { logger } = createCapturingLogger();

  const outcome404 = await deleteStorageObjectViaAdminApi({
    supabaseUrl: 'https://ctbncvsbcifgufamzotg.supabase.co',
    serviceRoleKey: 'service-role-test-key',
    bucket: ALLOWED_KYC_BUCKET,
    objectPath: VALID_PATH_1,
    fetchImpl: async () => new Response('{"error":"not_found"}', { status: 404 }),
  });
  assert.equal(outcome404.ok, true);
  assert.equal(outcome404.alreadyMissing, true);
  assert.equal(outcome404.httpStatus, 404);

  // Also handles Supabase Storage legacy HTTP 400 with statusCode "404"
  const outcomeWrapped404 = await deleteStorageObjectViaAdminApi({
    supabaseUrl: 'https://ctbncvsbcifgufamzotg.supabase.co',
    serviceRoleKey: 'service-role-test-key',
    bucket: ALLOWED_KYC_BUCKET,
    objectPath: VALID_PATH_1,
    fetchImpl: async () =>
      new Response(JSON.stringify({ statusCode: '404', error: 'not_found', message: 'Object not found' }), {
        status: 400,
      }),
  });
  assert.equal(outcomeWrapped404.ok, true);
  assert.equal(outcomeWrapped404.alreadyMissing, true);

  const res = await handleDeletePartnerKycDocRequest(makePostRequest(), {
    allowedOrigins: [],
    logger,
    verifyAdminCaller: async () => ({ userId: ADMIN_ID, isAdmin: true }),
    claimDeletionOperations: async () => [makeOp()],
    deleteStorageObject: async () => outcome404,
    completeDeletionOperation: async (id, succeeded, error) => {
      completions.push({ id, succeeded, error });
    },
  });

  assert.equal(res.status, 200);
  const payload = await res.json();
  assert.equal(payload.completed, 1);
  assert.equal(payload.already_missing, 1);
  assert.equal(payload.results[0].outcome, 'already_missing');
  assert.deepEqual(completions, [{ id: OP_ID_1, succeeded: true, error: null }]);
});

test('3. Failed Storage deletion reports p_succeeded=false with sanitized error and supports retry on next invocation', async () => {
  const completions: Array<{ id: string; succeeded: boolean; error: string | null }> = [];
  const { logger, lines } = createCapturingLogger();

  const failedStorageOutcome = await deleteStorageObjectViaAdminApi({
    supabaseUrl: 'https://ctbncvsbcifgufamzotg.supabase.co',
    serviceRoleKey: 'service-role-test-key',
    bucket: ALLOWED_KYC_BUCKET,
    objectPath: VALID_PATH_1,
    fetchImpl: async () =>
      new Response(
        JSON.stringify({
          message: `Upstream 503 with Bearer ${FAKE_JWT} and ?token=secret123`,
        }),
        { status: 503 }
      ),
  });
  assert.equal(failedStorageOutcome.ok, false);
  assert.equal(failedStorageOutcome.httpStatus, 503);
  assert.equal(failedStorageOutcome.error?.includes(FAKE_JWT), false);
  assert.equal(failedStorageOutcome.error?.includes('secret123'), false);

  // Attempt 1 fails -> reported as failure so DB sets status='failed' + next_retry_at backoff
  const res1 = await handleDeletePartnerKycDocRequest(makePostRequest(), {
    allowedOrigins: [],
    logger,
    verifyAdminCaller: async () => ({ userId: ADMIN_ID, isAdmin: true }),
    claimDeletionOperations: async () => [makeOp({ attempt_count: 1 })],
    deleteStorageObject: async () => failedStorageOutcome,
    completeDeletionOperation: async (id, succeeded, error) => {
      completions.push({ id, succeeded, error });
    },
  });

  assert.equal(res1.status, 200);
  const payload1 = await res1.json();
  assert.equal(payload1.failed, 1);
  assert.equal(payload1.completed, 0);
  assert.equal(completions[0].succeeded, false);
  assert.ok(completions[0].error?.includes('HTTP 503'));
  assert.equal(lines.some((line) => line.includes('secret123') || line.includes(FAKE_JWT)), false);

  // Attempt 2 (retried by DB claim RPC) succeeds -> reported as p_succeeded=true
  const res2 = await handleDeletePartnerKycDocRequest(makePostRequest(), {
    allowedOrigins: [],
    logger,
    verifyAdminCaller: async () => ({ userId: ADMIN_ID, isAdmin: true }),
    claimDeletionOperations: async () => [makeOp({ attempt_count: 2 })],
    deleteStorageObject: async () => ({ ok: true, alreadyMissing: false, httpStatus: 200 }),
    completeDeletionOperation: async (id, succeeded, error) => {
      completions.push({ id, succeeded, error });
    },
  });

  assert.equal(res2.status, 200);
  const payload2 = await res2.json();
  assert.equal(payload2.completed, 1);
  assert.equal(payload2.results[0].attempt_count, 2);
  assert.deepEqual(completions[1], { id: OP_ID_1, succeeded: true, error: null });
});

test('4. Unauthorized and non-admin requests are rejected before claiming any operations', async () => {
  let claimCalled = false;
  const { logger } = createCapturingLogger();
  const baseDeps: DeleteKycDocDeps = {
    allowedOrigins: [],
    logger,
    verifyAdminCaller: async () => null,
    claimDeletionOperations: async () => {
      claimCalled = true;
      return [];
    },
    deleteStorageObject: async () => ({ ok: true, alreadyMissing: false, httpStatus: 200 }),
    completeDeletionOperation: async () => {},
  };

  // Missing Authorization header -> 401
  const missingAuthRes = await handleDeletePartnerKycDocRequest(
    new Request('https://example.supabase.co/functions/v1/delete-partner-kyc-doc', {
      method: 'POST',
    }),
    baseDeps
  );
  assert.equal(missingAuthRes.status, 401);

  // Invalid/expired JWT -> 401
  const invalidJwtRes = await handleDeletePartnerKycDocRequest(makePostRequest(), baseDeps);
  assert.equal(invalidJwtRes.status, 401);

  // Valid authenticated non-admin / suspended admin -> 403
  const nonAdminRes = await handleDeletePartnerKycDocRequest(makePostRequest(), {
    ...baseDeps,
    verifyAdminCaller: async () => ({ userId: USER_ID, isAdmin: false }),
  });
  assert.equal(nonAdminRes.status, 403);
  assert.equal(claimCalled, false);
});

test('5. Refuses arbitrary caller path overrides, wrong buckets, path traversal, and duplicate operation IDs', async () => {
  const deletedTargets: string[] = [];
  const completions: Array<{ id: string; succeeded: boolean; error: string | null }> = [];
  const { logger } = createCapturingLogger();

  const deps: DeleteKycDocDeps = {
    allowedOrigins: ['https://admin.syntonia.test'],
    logger,
    verifyAdminCaller: async () => ({ userId: ADMIN_ID, isAdmin: true }),
    claimDeletionOperations: async () => [
      // Malicious bucket -> must NEVER call Storage API
      makeOp({ id: OP_ID_1, storage_bucket: 'property-images' }),
      // Valid operation
      makeOp({ id: OP_ID_2, storage_path: VALID_PATH_2 }),
      // Duplicate of OP_ID_2 -> must be skipped
      makeOp({ id: OP_ID_2, storage_path: VALID_PATH_2 }),
    ],
    deleteStorageObject: async (_bucket, path) => {
      deletedTargets.push(path);
      return { ok: true, alreadyMissing: false, httpStatus: 200 };
    },
    completeDeletionOperation: async (id, succeeded, error) => {
      completions.push({ id, succeeded, error });
    },
  };

  // Rejects caller attempting to supply storage_path directly in request JSON
  const badBodyRes = await handleDeletePartnerKycDocRequest(
    makePostRequest({ storage_path: VALID_PATH_1 }),
    deps
  );
  assert.equal(badBodyRes.status, 400);

  // Rejects path traversal & wrong user prefix in unit validator
  assert.equal(
    validateDeletionOperationTarget(
      makeOp({ storage_path: `${USER_ID}/kyc/../evil.pdf` })
    ).valid,
    false
  );
  assert.equal(
    validateDeletionOperationTarget(
      makeOp({
        user_id: USER_ID,
        storage_path: `${OTHER_USER_ID}/kyc/1735000000001-77777777-7777-4777-8777-777777777777.pdf`,
      })
    ).valid,
    false
  );

  // Processes batch safely: refuses bad bucket, deletes OP_ID_2 once, skips duplicate OP_ID_2
  const res = await handleDeletePartnerKycDocRequest(
    makePostRequest(undefined, { Origin: 'https://admin.syntonia.test' }),
    deps
  );
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), 'https://admin.syntonia.test');

  const payload = await res.json();
  assert.equal(payload.claimed, 3);
  assert.equal(payload.completed, 1);
  assert.equal(payload.failed, 1);
  assert.equal(payload.skipped_duplicate, 1);
  assert.deepEqual(deletedTargets, [VALID_PATH_2]);
  assert.equal(completions.length, 2);
  assert.equal(completions[0].id, OP_ID_1);
  assert.equal(completions[0].succeeded, false);
  assert.equal(completions[1].id, OP_ID_2);
  assert.equal(completions[1].succeeded, true);
});

test('6. Enforces POST method, strict CORS preflight, and error redaction helper', async () => {
  const { logger } = createCapturingLogger();
  const deps: DeleteKycDocDeps = {
    allowedOrigins: ['https://admin.syntonia.test'],
    logger,
    verifyAdminCaller: async () => ({ userId: ADMIN_ID, isAdmin: true }),
    claimDeletionOperations: async () => [],
    deleteStorageObject: async () => ({ ok: true, alreadyMissing: false, httpStatus: 200 }),
    completeDeletionOperation: async () => {},
  };

  const getRes = await handleDeletePartnerKycDocRequest(
    new Request('https://example.supabase.co/functions/v1/delete-partner-kyc-doc', {
      method: 'GET',
    }),
    deps
  );
  assert.equal(getRes.status, 405);

  const forbiddenCorsRes = await handleDeletePartnerKycDocRequest(
    new Request('https://example.supabase.co/functions/v1/delete-partner-kyc-doc', {
      method: 'OPTIONS',
      headers: { Origin: 'https://evil.example' },
    }),
    deps
  );
  assert.equal(forbiddenCorsRes.status, 403);
  assert.equal(forbiddenCorsRes.headers.get('Access-Control-Allow-Origin'), null);

  const sanitized = sanitizeErrorMessage(
    `Signed URL https://x.supabase.co/storage/v1/object/sign/a?token=abc Bearer ${FAKE_JWT} sb_secret_xyz123`
  );
  assert.equal(sanitized.includes('token=abc'), false);
  assert.equal(sanitized.includes(FAKE_JWT), false);
  assert.equal(sanitized.includes('sb_secret_xyz123'), false);
});

test('7. CORS normalizes TEST origin with whitespace/trailing slashes, rejects wildcards, and allows x-supabase-api-version', async () => {
  const TEST_APP_ORIGIN =
    'https://ais-dev-v32f55eapikgg6vhog24rx-277466435828.europe-west3.run.app';

  // Raw env value contains whitespace, trailing slashes, duplicates, wildcards, and invalid path origins
  const parsed = parseAllowedOrigins(
    `  ${TEST_APP_ORIGIN}/ , *, */, https://*.syntonia.test, ${TEST_APP_ORIGIN}///, https://bad.example/path, javascript:alert(1) `
  );
  assert.deepEqual(parsed, [TEST_APP_ORIGIN]);
  assert.equal(normalizeAllowedOrigin('*'), null);
  assert.equal(normalizeAllowedOrigin('https://*.syntonia.test/'), null);
  assert.equal(normalizeAllowedOrigin(`  ${TEST_APP_ORIGIN}/  `), TEST_APP_ORIGIN);

  const { logger } = createCapturingLogger();
  const deps: DeleteKycDocDeps = {
    // Also verifies defensive normalization inside core.ts even if caller passes trailing slash or wildcard
    allowedOrigins: [`  ${TEST_APP_ORIGIN}/  `, '*', 'https://*.syntonia.test'],
    logger,
    verifyAdminCaller: async () => ({ userId: ADMIN_ID, isAdmin: true }),
    claimDeletionOperations: async () => [],
    deleteStorageObject: async () => ({ ok: true, alreadyMissing: false, httpStatus: 200 }),
    completeDeletionOperation: async () => {},
  };

  // Preflight OPTIONS from the exact normalized TEST application origin requesting x-supabase-api-version
  const preflightRes = await handleDeletePartnerKycDocRequest(
    new Request('https://ctbncvsbcifgufamzotg.supabase.co/functions/v1/delete-partner-kyc-doc', {
      method: 'OPTIONS',
      headers: {
        Origin: TEST_APP_ORIGIN,
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers':
          'authorization, apikey, content-type, x-client-info, x-supabase-api-version',
      },
    }),
    deps
  );

  assert.equal(preflightRes.status, 204);
  assert.equal(preflightRes.headers.get('Access-Control-Allow-Origin'), TEST_APP_ORIGIN);
  assert.notEqual(preflightRes.headers.get('Access-Control-Allow-Origin'), '*');
  assert.equal(preflightRes.headers.get('Access-Control-Allow-Methods'), 'POST, OPTIONS');
  assert.equal(preflightRes.headers.get('Access-Control-Allow-Headers'), ALLOWED_CORS_HEADERS);
  assert.ok(
    preflightRes.headers
      .get('Access-Control-Allow-Headers')
      ?.split(',')
      .map((h) => h.trim().toLowerCase())
      .includes('x-supabase-api-version')
  );
  assert.equal(preflightRes.headers.get('Vary'), 'Origin');

  // Actual POST from the exact normalized TEST origin also gets exact CORS headers
  const postRes = await handleDeletePartnerKycDocRequest(
    makePostRequest(undefined, {
      Origin: TEST_APP_ORIGIN,
      'x-supabase-api-version': '2024-01-01',
    }),
    deps
  );
  assert.equal(postRes.status, 200);
  assert.equal(postRes.headers.get('Access-Control-Allow-Origin'), TEST_APP_ORIGIN);
  assert.equal(postRes.headers.get('Access-Control-Allow-Headers'), ALLOWED_CORS_HEADERS);
  assert.equal(postRes.headers.get('Vary'), 'Origin');
});

test('8. CORS rejects disallowed Origins on both OPTIONS and POST (403 before auth/claim) while preserving server-to-server POST without Origin', async () => {
  const TEST_APP_ORIGIN =
    'https://ais-dev-v32f55eapikgg6vhog24rx-277466435828.europe-west3.run.app';
  const { logger } = createCapturingLogger();
  let verifyAuthCalled = false;
  let claimCalled = false;

  const deps: DeleteKycDocDeps = {
    allowedOrigins: [`${TEST_APP_ORIGIN}/`, '*'],
    logger,
    verifyAdminCaller: async () => {
      verifyAuthCalled = true;
      return { userId: ADMIN_ID, isAdmin: true };
    },
    claimDeletionOperations: async () => {
      claimCalled = true;
      return [];
    },
    deleteStorageObject: async () => ({ ok: true, alreadyMissing: false, httpStatus: 200 }),
    completeDeletionOperation: async () => {},
  };

  const disallowedOrigins = [
    `${TEST_APP_ORIGIN}/`, // Trailing slash in request Origin header must NOT match
    `${TEST_APP_ORIGIN}.evil.example`, // Prefix spoof
    'https://evil.example',
    'null',
    '*',
  ];

  for (const badOrigin of disallowedOrigins) {
    const optRes = await handleDeletePartnerKycDocRequest(
      new Request('https://ctbncvsbcifgufamzotg.supabase.co/functions/v1/delete-partner-kyc-doc', {
        method: 'OPTIONS',
        headers: { Origin: badOrigin },
      }),
      deps
    );
    assert.equal(optRes.status, 403, `Expected 403 for OPTIONS Origin=${badOrigin}`);
    assert.equal(optRes.headers.get('Access-Control-Allow-Origin'), null);
    assert.equal(optRes.headers.get('Vary'), 'Origin');

    const postRes = await handleDeletePartnerKycDocRequest(
      makePostRequest(undefined, { Origin: badOrigin }),
      deps
    );
    assert.equal(postRes.status, 403, `Expected 403 for POST Origin=${badOrigin}`);
    assert.deepEqual(await postRes.json(), { error: 'Origin not allowed' });
    assert.equal(postRes.headers.get('Access-Control-Allow-Origin'), null);
    assert.equal(postRes.headers.get('Vary'), 'Origin');
    assert.equal(postRes.headers.get('X-Content-Type-Options'), 'nosniff');
  }

  // Neither auth nor claim ran for any rejected Origin
  assert.equal(verifyAuthCalled, false);
  assert.equal(claimCalled, false);

  // OPTIONS with no Origin header is rejected with 403
  const missingOriginOptRes = await handleDeletePartnerKycDocRequest(
    new Request('https://ctbncvsbcifgufamzotg.supabase.co/functions/v1/delete-partner-kyc-doc', {
      method: 'OPTIONS',
    }),
    deps
  );
  assert.equal(missingOriginOptRes.status, 403);
  assert.equal(missingOriginOptRes.headers.get('Access-Control-Allow-Origin'), null);

  // Server-to-server POST without an Origin header remains permitted
  const serverToServerRes = await handleDeletePartnerKycDocRequest(makePostRequest(), deps);
  assert.equal(serverToServerRes.status, 200);
  assert.equal(verifyAuthCalled, true);
  assert.equal(claimCalled, true);
});

test('9. In-process completion RPC retry recovers transient DB reporting failure without double-deleting Storage', async () => {
  let storageDeleteCalls = 0;
  let completeAttempts = 0;
  const { logger } = createCapturingLogger();

  const res = await handleDeletePartnerKycDocRequest(makePostRequest(), {
    allowedOrigins: [],
    logger,
    completeReportMaxAttempts: 3,
    completeReportRetryDelayMs: 0,
    verifyAdminCaller: async () => ({ userId: ADMIN_ID, isAdmin: true }),
    claimDeletionOperations: async () => [makeOp()],
    deleteStorageObject: async () => {
      storageDeleteCalls += 1;
      return { ok: true, alreadyMissing: false, httpStatus: 200 };
    },
    completeDeletionOperation: async (_id, succeeded, error) => {
      completeAttempts += 1;
      assert.equal(succeeded, true);
      assert.equal(error, null);
      if (completeAttempts < 2) {
        throw new Error('Transient 502 Bad Gateway from PostgREST');
      }
    },
  });

  assert.equal(res.status, 200);
  const payload = await res.json();
  assert.equal(storageDeleteCalls, 1);
  assert.equal(completeAttempts, 2);
  assert.equal(payload.completed, 1);
  assert.equal(payload.failed, 0);
  assert.equal(payload.results[0].outcome, 'deleted');
  assert.equal(payload.results[0].reported, true);
});

test('10. Persistent completion RPC failure after Storage delete safely recovers on later reclaim via HTTP 404', async () => {
  const { logger } = createCapturingLogger();
  let storageExists = true;
  const reportedCompletions: Array<{ id: string; succeeded: boolean; error: string | null }> = [];

  // Invocation 1: Storage delete succeeds, then completion RPC fails persistently (simulating crash/outage)
  const res1 = await handleDeletePartnerKycDocRequest(makePostRequest(), {
    allowedOrigins: [],
    logger,
    completeReportMaxAttempts: 2,
    completeReportRetryDelayMs: 0,
    verifyAdminCaller: async () => ({ userId: ADMIN_ID, isAdmin: true }),
    claimDeletionOperations: async () => [makeOp({ attempt_count: 1 })],
    deleteStorageObject: async () => {
      storageExists = false;
      return { ok: true, alreadyMissing: false, httpStatus: 200 };
    },
    completeDeletionOperation: async () => {
      throw new Error('Connection reset before completion commit');
    },
  });

  assert.equal(res1.status, 200);
  const payload1 = await res1.json();
  assert.equal(storageExists, false);
  assert.equal(payload1.completed, 0);
  assert.equal(payload1.failed, 1);
  assert.equal(payload1.results[0].reported, false);

  // Invocation 2 (after stale lease reclaim): Storage object is already gone -> HTTP 404 -> reported as success
  const res2 = await handleDeletePartnerKycDocRequest(makePostRequest(), {
    allowedOrigins: [],
    logger,
    completeReportMaxAttempts: 2,
    completeReportRetryDelayMs: 0,
    verifyAdminCaller: async () => ({ userId: ADMIN_ID, isAdmin: true }),
    claimDeletionOperations: async () => [makeOp({ attempt_count: 2 })],
    deleteStorageObject: async () =>
      storageExists
        ? { ok: true, alreadyMissing: false, httpStatus: 200 }
        : { ok: true, alreadyMissing: true, httpStatus: 404 },
    completeDeletionOperation: async (id, succeeded, error) => {
      reportedCompletions.push({ id, succeeded, error });
    },
  });

  assert.equal(res2.status, 200);
  const payload2 = await res2.json();
  assert.equal(payload2.completed, 1);
  assert.equal(payload2.already_missing, 1);
  assert.equal(payload2.failed, 0);
  assert.equal(payload2.results[0].outcome, 'already_missing');
  assert.equal(payload2.results[0].reported, true);
  assert.deepEqual(reportedCompletions, [{ id: OP_ID_1, succeeded: true, error: null }]);
});

test('11. Enforces conservative batch cap (limit 1..5, default 5) so sequential runs stay well inside the 5-minute lease', async () => {
  const { logger } = createCapturingLogger();
  let observedLimit: number | null = null;

  const deps: DeleteKycDocDeps = {
    allowedOrigins: [],
    logger,
    verifyAdminCaller: async () => ({ userId: ADMIN_ID, isAdmin: true }),
    claimDeletionOperations: async (limit) => {
      observedLimit = limit;
      return [];
    },
    deleteStorageObject: async () => ({ ok: true, alreadyMissing: false, httpStatus: 200 }),
    completeDeletionOperation: async () => {},
  };

  // Oversized limits (6 and 100) are rejected with 400 before claiming anything
  const overCap6 = await handleDeletePartnerKycDocRequest(makePostRequest({ limit: 6 }), deps);
  assert.equal(overCap6.status, 400);
  assert.equal(observedLimit, null);

  const overCap100 = await handleDeletePartnerKycDocRequest(makePostRequest({ limit: 100 }), deps);
  assert.equal(overCap100.status, 400);
  assert.equal(observedLimit, null);

  // Empty body defaults to conservative limit = 5
  const defaultRes = await handleDeletePartnerKycDocRequest(makePostRequest(), deps);
  assert.equal(defaultRes.status, 200);
  assert.equal(observedLimit, 5);
});

test('12. Mandatory Migration 0010 claim_token fencing: forwards UUID, rejects missing/undefined/null/malformed tokens before Storage or completion RPC', async () => {
  const { logger, lines } = createCapturingLogger();
  const CLAIM_TOKEN_1 = '99999999-9999-4999-8999-999999999999';
  const observedTokens: string[] = [];

  // 12a. Valid claim_token is forwarded to completeDeletionOperation and RPC param builder always includes p_claim_token
  const rpcParams = buildCompleteDeletionRpcParams(OP_ID_1, true, null, CLAIM_TOKEN_1);
  assert.deepEqual(rpcParams, {
    p_operation_id: OP_ID_1,
    p_succeeded: true,
    p_error: null,
    p_claim_token: CLAIM_TOKEN_1,
  });
  assert.throws(
    () => buildCompleteDeletionRpcParams('not-a-uuid', true, null, CLAIM_TOKEN_1),
    (err: unknown) => err instanceof CompletionRpcError && err.code === '22P02'
  );
  assert.throws(
    () => buildCompleteDeletionRpcParams(OP_ID_1, true, null, 'not-a-uuid'),
    (err: unknown) => err instanceof CompletionRpcError && err.code === '22023'
  );

  const okRes = await handleDeletePartnerKycDocRequest(makePostRequest(), {
    allowedOrigins: [],
    logger,
    verifyAdminCaller: async () => ({ userId: ADMIN_ID, isAdmin: true }),
    claimDeletionOperations: async () => [makeOp({ claim_token: CLAIM_TOKEN_1 })],
    deleteStorageObject: async () => ({ ok: true, alreadyMissing: false, httpStatus: 200 }),
    completeDeletionOperation: async (_id, _ok, _err, claimToken) => {
      observedTokens.push(claimToken);
    },
  });
  assert.equal(okRes.status, 200);
  assert.deepEqual(observedTokens, [CLAIM_TOKEN_1]);

  // 12b. Missing, undefined, null, empty, and malformed claim_token values are all rejected in validator
  const opMissingClaimToken = {
    ...makeOp({ id: '55555555-5555-4555-8555-555555555501' }),
  } as Record<string, unknown>;
  delete opMissingClaimToken.claim_token;

  const invalidTokenOps = [
    opMissingClaimToken as unknown as PartnerKycDeletionOperationRow,
    {
      ...makeOp({ id: '55555555-5555-4555-8555-555555555502' }),
      claim_token: undefined,
    } as unknown as PartnerKycDeletionOperationRow,
    {
      ...makeOp({ id: '55555555-5555-4555-8555-555555555503' }),
      claim_token: null,
    } as unknown as PartnerKycDeletionOperationRow,
    makeOp({ id: '55555555-5555-4555-8555-555555555504', claim_token: '' }),
    makeOp({ id: '55555555-5555-4555-8555-555555555505', claim_token: 'not-a-uuid' }),
  ];

  for (const invalidOp of invalidTokenOps) {
    assert.equal(validateDeletionOperationTarget(invalidOp).valid, false);
  }

  // 12c. Invalid claim_token or invalid op.id must NEVER call Storage deletion OR completion RPC
  let storageCalls = 0;
  let completeCalls = 0;
  const invalidOpIdRow = makeOp({ id: 'not-a-valid-op-uuid', claim_token: CLAIM_TOKEN_1 });
  const batchRes = await handleDeletePartnerKycDocRequest(makePostRequest(), {
    allowedOrigins: [],
    logger,
    verifyAdminCaller: async () => ({ userId: ADMIN_ID, isAdmin: true }),
    claimDeletionOperations: async () => [...invalidTokenOps, invalidOpIdRow],
    deleteStorageObject: async () => {
      storageCalls += 1;
      return { ok: true, alreadyMissing: false, httpStatus: 200 };
    },
    completeDeletionOperation: async () => {
      completeCalls += 1;
    },
  });

  assert.equal(batchRes.status, 200);
  const batchPayload = await batchRes.json();
  assert.equal(storageCalls, 0);
  assert.equal(completeCalls, 0);
  assert.equal(batchPayload.claimed, invalidTokenOps.length + 1);
  assert.equal(batchPayload.completed, 0);
  assert.equal(batchPayload.failed, invalidTokenOps.length + 1);
  assert.equal(
    batchPayload.results.every((r: { reported: boolean }) => r.reported === false),
    true
  );
  assert.equal(
    lines.some((line) => line.includes('operation.completion_skipped_invalid_fencing')),
    true
  );
});

test('13. Enforces Migration 0010 lease_seconds contract (300..900s, reject invalid values, never silently clamp)', async () => {
  assert.equal(DEFAULT_LEASE_SECONDS, 300);
  assert.equal(MIN_LEASE_SECONDS, 300);
  assert.equal(MAX_LEASE_SECONDS, 900);

  // Boundary valid values succeed
  assert.equal(validateLeaseSeconds(300), 300);
  assert.equal(validateLeaseSeconds(600), 600);
  assert.equal(validateLeaseSeconds(900), 900);

  // Out-of-range, non-integer, and nullish values are rejected (never silently clamped)
  for (const invalid of [299, 30, 0, -1, 901, 1800, 300.5, Number.NaN, null, undefined, '300']) {
    assert.throws(
      () => validateLeaseSeconds(invalid),
      /Invalid p_lease_seconds: must be an integer between 300 and 900/
    );
  }

  // HTTP caller cannot inject lease_seconds or out-of-range limits
  const { logger } = createCapturingLogger();
  let claimCalled = false;
  const deps: DeleteKycDocDeps = {
    allowedOrigins: [],
    logger,
    verifyAdminCaller: async () => ({ userId: ADMIN_ID, isAdmin: true }),
    claimDeletionOperations: async () => {
      claimCalled = true;
      return [];
    },
    deleteStorageObject: async () => ({ ok: true, alreadyMissing: false, httpStatus: 200 }),
    completeDeletionOperation: async () => {},
  };

  const injectedLease = await handleDeletePartnerKycDocRequest(
    makePostRequest({ limit: 1, lease_seconds: 600 }),
    deps
  );
  assert.equal(injectedLease.status, 400);

  for (const invalidLimit of [0, -1, 6, null, 2.5]) {
    const res = await handleDeletePartnerKycDocRequest(
      makePostRequest({ limit: invalidLimit }),
      deps
    );
    assert.equal(res.status, 400);
  }
  assert.equal(claimCalled, false);
});

test('14. Stops completion retries immediately on PostgreSQL SQLSTATE codes and terminal/fencing messages while retrying transient errors', async () => {
  const { logger } = createCapturingLogger();

  // SQLSTATE classification unit checks
  for (const code of ['P0002', '22023', '22P02', '42501']) {
    assert.equal(
      isNonRetryableCompleteError(new CompletionRpcError('Opaque DB error', code)),
      true,
      `Expected SQLSTATE ${code} to be non-retryable`
    );
  }

  for (const msg of [
    'Missing claim_token parameter',
    'Invalid claim token supplied',
    'Stale claim for operation',
    'Lease was reclaimed by another worker',
    'Operation is not in_progress',
    'Operation already completed',
    'Operation not found',
    'invalid input syntax for type uuid',
    'permission denied for function complete_partner_kyc_deletion_operation',
    'Row is in dead_letter state',
    'Invalid operation state transition',
  ]) {
    assert.equal(
      isNonRetryableCompleteError(new Error(msg)),
      true,
      `Expected message "${msg}" to be non-retryable`
    );
  }

  // Transient HTTP/network errors remain retryable
  for (const transient of [
    new Error('Transient 502 Bad Gateway from PostgREST'),
    new Error('HTTP 503 Service Unavailable'),
    new Error('ECONNRESET socket hang up'),
    new CompletionRpcError('Temporary connection pool saturation', '53300'),
  ]) {
    assert.equal(isNonRetryableCompleteError(transient), false);
  }

  // End-to-end check: SQLSTATE P0002 halts on attempt 1 (no wasted retries)
  let completeAttempts = 0;
  const res = await handleDeletePartnerKycDocRequest(makePostRequest(), {
    allowedOrigins: [],
    logger,
    completeReportMaxAttempts: 3,
    completeReportRetryDelayMs: 0,
    verifyAdminCaller: async () => ({ userId: ADMIN_ID, isAdmin: true }),
    claimDeletionOperations: async () => [makeOp()],
    deleteStorageObject: async () => ({ ok: true, alreadyMissing: false, httpStatus: 200 }),
    completeDeletionOperation: async () => {
      completeAttempts += 1;
      throw new CompletionRpcError('Complete RPC failed: record missing', 'P0002');
    },
  });

  assert.equal(res.status, 200);
  const payload = await res.json();
  assert.equal(completeAttempts, 1);
  assert.equal(payload.failed, 1);
  assert.equal(payload.results[0].reported, false);
});

test('15. Enforces exact live DB path rules (rejects /KYC/, .PDF, .JPG; allows uppercase UUID hex) and validates paths inside deleteStorageObjectViaAdminApi', async () => {
  const UPPER_USER_ID = USER_ID.toUpperCase();
  const UPPER_FILE_UUID = 'AAAAAAAA-BBBB-4CCC-8DDD-EEEEEEEEEEEE';

  // Uppercase UUID hex with lowercase `/kyc/` and lowercase `.pdf` is valid
  assert.equal(
    validateDeletionOperationTarget(
      makeOp({
        user_id: USER_ID,
        storage_path: `${UPPER_USER_ID}/kyc/1735000000001-${UPPER_FILE_UUID}.pdf`,
      })
    ).valid,
    true
  );

  // Uppercase `/KYC/` and uppercase extensions `.PDF`, `.JPG` must be rejected
  const invalidPaths = [
    `${USER_ID}/KYC/1735000000001-77777777-7777-4777-8777-777777777777.pdf`,
    `${USER_ID}/kyc/1735000000001-77777777-7777-4777-8777-777777777777.PDF`,
    `${USER_ID}/kyc/1735000000001-77777777-7777-4777-8777-777777777777.JPG`,
    `${USER_ID}/kyc/../1735000000001-77777777-7777-4777-8777-777777777777.pdf`,
    `${USER_ID}//kyc/1735000000001-77777777-7777-4777-8777-777777777777.pdf`,
    `${USER_ID}/kyc/1735000000001-77777777-7777-4777-8777-777777777777.pdf\n`,
    `arbitrary/path.pdf`,
  ];

  for (const badPath of invalidPaths) {
    assert.equal(
      validateDeletionOperationTarget(makeOp({ storage_path: badPath })).valid,
      false,
      `Expected validateDeletionOperationTarget to reject path: ${badPath}`
    );

    // Direct helper call must also refuse BEFORE invoking fetch
    let fetchCalled = false;
    const outcome = await deleteStorageObjectViaAdminApi({
      supabaseUrl: 'https://ctbncvsbcifgufamzotg.supabase.co',
      serviceRoleKey: 'service-role-test-key',
      bucket: ALLOWED_KYC_BUCKET,
      objectPath: badPath,
      fetchImpl: async () => {
        fetchCalled = true;
        return new Response(null, { status: 200 });
      },
    });
    assert.equal(outcome.ok, false, `Expected deleteStorageObjectViaAdminApi to reject: ${badPath}`);
    assert.equal(outcome.httpStatus, 400);
    assert.equal(fetchCalled, false);
  }
});

test('16. Unexpected Storage deletion exception does not abort the batch; remaining valid operations continue and complete', async () => {
  const { logger } = createCapturingLogger();
  const completions: Array<{ id: string; succeeded: boolean; error: string | null; claimToken: string }> = [];

  const res = await handleDeletePartnerKycDocRequest(makePostRequest(), {
    allowedOrigins: [],
    logger,
    verifyAdminCaller: async () => ({ userId: ADMIN_ID, isAdmin: true }),
    claimDeletionOperations: async () => [
      makeOp({ id: OP_ID_1, storage_path: VALID_PATH_1, claim_token: CLAIM_TOKEN_DEFAULT }),
      makeOp({ id: OP_ID_2, storage_path: VALID_PATH_2, claim_token: CLAIM_TOKEN_2 }),
    ],
    deleteStorageObject: async (_bucket, objectPath) => {
      if (objectPath === VALID_PATH_1) {
        throw new Error(`Unexpected runtime crash with Bearer ${FAKE_JWT}`);
      }
      return { ok: true, alreadyMissing: false, httpStatus: 200 };
    },
    completeDeletionOperation: async (id, succeeded, error, claimToken) => {
      completions.push({ id, succeeded, error, claimToken });
    },
  });

  assert.equal(res.status, 200);
  const payload = await res.json();
  assert.equal(payload.claimed, 2);
  assert.equal(payload.failed, 1);
  assert.equal(payload.completed, 1);
  assert.equal(completions.length, 2);
  assert.equal(completions[0].id, OP_ID_1);
  assert.equal(completions[0].succeeded, false);
  assert.equal(completions[0].claimToken, CLAIM_TOKEN_DEFAULT);
  assert.equal(completions[0].error?.includes(FAKE_JWT), false);
  assert.ok(completions[0].error?.includes('Storage delete unexpected error'));
  assert.deepEqual(completions[1], {
    id: OP_ID_2,
    succeeded: true,
    error: null,
    claimToken: CLAIM_TOKEN_2,
  });
});

test('17. Rejects request body exceeding 4096 bytes with HTTP 400 before JSON parsing or claiming', async () => {
  const { logger } = createCapturingLogger();
  let claimCalled = false;

  const deps: DeleteKycDocDeps = {
    allowedOrigins: [],
    logger,
    verifyAdminCaller: async () => ({ userId: ADMIN_ID, isAdmin: true }),
    claimDeletionOperations: async () => {
      claimCalled = true;
      return [];
    },
    deleteStorageObject: async () => ({ ok: true, alreadyMissing: false, httpStatus: 200 }),
    completeDeletionOperation: async () => {},
  };

  const oversizedBody = `{"limit":1,"pad":"${'a'.repeat(MAX_REQUEST_BODY_BYTES + 100)}"}`;
  const req = new Request('https://example.supabase.co/functions/v1/delete-partner-kyc-doc', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${FAKE_JWT}`,
      'Content-Type': 'application/json',
    },
    body: oversizedBody,
  });

  const res = await handleDeletePartnerKycDocRequest(req, deps);
  assert.equal(res.status, 400);
  const payload = await res.json();
  assert.ok(String(payload.error).includes('4096'));
  assert.equal(claimCalled, false);
});



