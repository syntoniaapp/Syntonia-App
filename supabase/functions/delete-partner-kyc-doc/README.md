# `delete-partner-kyc-doc` Supabase Edge Function (TEST Stage — Not Yet Deployed)

Server-side Supabase Edge Function that drains queued Partner Identity KYC document deletions from the private `partner-verification-docs` bucket using the Migration 0010 fenced-lease database RPCs.

## How It Works

1. **CORS, Method, & Caller Authorization**
   - Enforces `POST` only (`405` on other methods) and rejects any `OPTIONS` preflight or `POST` request carrying an unapproved `Origin` header with `403` before authentication or queue claiming (server-to-server `POST` requests without an `Origin` header remain permitted).
   - Requires `Authorization: Bearer <user_access_token>` and rejects request bodies over `4096` bytes (`400`).
   - Validates the JWT via Supabase Auth (`callerClient.auth.getUser(token)`).
   - Verifies active, age-verified administrator status using the existing database function `public.is_admin()` (executed under the caller's verified JWT).
   - Rejects missing/invalid tokens with `401` and non-admin or suspended/inactive callers with `403` before claiming any queue rows.

2. **Claim Eligible Operations (`service_role` Server-Side Only)**
   - Uses a server-only `service_role` client (`SUPABASE_SERVICE_ROLE_KEY`) to call:
     - `public.claim_partner_kyc_deletion_operations(p_limit => <1..5, default 5>, p_lease_seconds => <300..900, default 300>)`
   - Migration 0010 enforces `FOR UPDATE SKIP LOCKED`, bounded expired final-attempt sweeping (`LIMIT 5`), exact per-row trusted-write tokens, and `EXECUTE` granted exclusively to `service_role` (revoked from `PUBLIC`, `anon`, and `authenticated`, with `syntonia_kyc_internal` and direct queue table access sealed).
   - Both `p_limit` (`1..5`) and `p_lease_seconds` (`300..900`) are strictly validated and rejected on invalid input (SQLSTATE `22023`), never silently clamped.

3. **Mandatory Claim-Token Fencing, Strict Target Confinement & Storage Admin Deletion**
   - Rejects any request body fields other than optional integer `limit` (`1..5`) — callers cannot supply arbitrary bucket paths, object paths, or lease durations (`400` on invalid/unsupported parameters; never silently clamped).
   - Unconditionally requires every claimed row to carry a valid UUID `id`, valid UUID `user_id`, and valid UUID `claim_token` (missing, `undefined`, `null`, empty, or malformed claim tokens are rejected before any Storage deletion or completion RPC call — no Migration 0009 fallback).
   - Verifies every claimed operation targets `partner-verification-docs` and matches `{op.user_id}/kyc/{timestamp}-{uuid}.{ext}` with lowercase `/kyc/`, lowercase extensions (`jpg`, `jpeg`, `png`, `webp`, `pdf`), and no traversal, double slashes, or control characters (enforced both in `validateDeletionOperationTarget` and independently inside `deleteStorageObjectViaAdminApi`).
   - Deletes the single object via the Supabase Storage Admin REST API (`DELETE /storage/v1/object/partner-verification-docs/<encoded-path>`).
   - Treats HTTP `200`/`204` **and** HTTP `404` (already missing) as successful deletion, and isolates unexpected Storage exceptions so remaining claimed operations in the batch continue processing.

4. **Report Final Outcome (Mandatory `claim_token` Fencing)**
   - Calls `public.complete_partner_kyc_deletion_operation(p_operation_id, p_succeeded, p_error, p_claim_token)` with both `p_operation_id` and `p_claim_token` validated as UUIDs and always supplied:
     - On success (`200`/`204`/`404`): `p_succeeded = true, p_error = null, p_claim_token = <claimed token>`. Migration 0010 transitions the queue row to `status = 'completed'`, sets `completed_at = now()`, clears lease metadata (`claimed_at`, `lease_expires_at`, `claim_token` to `NULL`), and clears `partner_applications.kyc_document_storage_path = NULL` (under `partner_app_rpc` trusted-write fencing) **only** when it still matches the deleted `storage_path`.
     - On failure (non-404 error, timeout, or unexpected Storage error): `p_succeeded = false, p_error = <sanitized message>, p_claim_token = <claimed token>`, allowing Migration 0010 to clear lease metadata and schedule exponential backoff retries (`status = 'failed'` via `next_retry_at`) or transition to `status = 'dead_letter'` at `max_attempts`.
     - Retries transient network/PostgREST errors with bounded attempts (`default 3`), and stops immediately on PostgreSQL SQLSTATE codes (`P0002`, `22023`, `22P02`, `42501`) or terminal/fencing error messages.

## Secret Configuration (TEST Supabase Project Only — For Later Deployment)

> **Security Rule:** `SUPABASE_SERVICE_ROLE_KEY` must ONLY exist inside Supabase Edge Function runtime secrets. Never place it in `.env`, `.env.local`, `VITE_*`, `NEXT_PUBLIC_*`, or frontend bundles.

Supabase Edge Functions automatically inject `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` (the project's `service_role` JWT required to invoke the `service_role`-only worker RPCs).

To configure optional CORS allowlisting for browser-based admin triggers on TEST:

```bash
# 1. Link CLI strictly to the Syntonía TEST project (NEVER Production)
supabase link --project-ref ctbncvsbcifgufamzotg

# 2. Verify auto-injected secrets or configure optional ALLOWED_ORIGINS (comma-separated, never "*")
supabase secrets set ALLOWED_ORIGINS="https://<your-test-app-origin>"

# 3. Inspect configured secret names (never prints secret values)
supabase secrets list
```

## Deploying Later to TEST (Do NOT Run Against Production)

```bash
# Deploy with JWT verification enabled (default)
supabase functions deploy delete-partner-kyc-doc --project-ref ctbncvsbcifgufamzotg
```

## Automated Unit Tests (Local, Zero Live Supabase Calls)

Run locally with Node + `tsx`:

```bash
npx tsx --test supabase/functions/delete-partner-kyc-doc/handler.test.ts
```

## Manual Staged TEST Verification Plan (After Future TEST Deployment)

1. **Unauthorized / Non-Admin Requests**
   - `POST` without `Authorization` header -> expect `401`.
   - `POST` with an active non-admin applicant JWT -> expect `403`, zero operations claimed.
2. **Successful Deletion**
   - Queue a deletion via `public.admin_queue_partner_kyc_document_deletion(app_id, 'admin_purge')` for a real PDF in TEST `partner-verification-docs`.
   - `POST` with an active admin JWT (`{ "limit": 5 }`) -> expect `200`, `completed: 1`, object removed from `storage.objects`, queue row `status = 'completed'` (`completed_at` populated and lease columns cleared), and `partner_applications.kyc_document_storage_path` cleared to `NULL` if it still matched the deleted `storage_path`.
3. **Already-Missing Object (HTTP 404)**
   - Delete a queued object manually from Storage first, then invoke the function as an active admin -> expect `200`, `completed: 1`, `already_missing: 1`, queue row `status = 'completed'`.
4. **Failed Deletion & Retry Handling**
   - Simulate a transient Storage failure (or verify via automated test #3) -> queue row moves to `status = 'failed'`, `attempt_count` increments, `next_retry_at` shifts forward with backoff, and a subsequent due invocation completes it.
   - Repeated failures reaching `max_attempts` transition cleanly to `status = 'dead_letter'`.
5. **Log Hygiene Check**
   - Inspect Edge Function logs in the TEST Supabase dashboard and verify no JWTs, `SUPABASE_SERVICE_ROLE_KEY`, signed URLs, or identity document contents appear.
