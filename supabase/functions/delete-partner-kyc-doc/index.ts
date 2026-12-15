/**
 * Supabase Edge Function: delete-partner-kyc-doc
 *
 * Processes queued Partner Identity KYC document deletions from the private
 * `partner-verification-docs` bucket using the Migration 0010 fenced-lease RPCs.
 *
 * Server-side secrets (read ONLY from Deno.env in Supabase Edge Runtime):
 * - SUPABASE_URL
 * - SUPABASE_ANON_KEY
 * - SUPABASE_SERVICE_ROLE_KEY
 * - ALLOWED_ORIGINS (optional comma-separated list for browser admin invocations)
 */

import { createClient } from '@supabase/supabase-js';
import {
  type CallerAuthVerificationResult,
  type PartnerKycDeletionOperationRow,
  CompletionRpcError,
  DEFAULT_LEASE_SECONDS,
  buildCompleteDeletionRpcParams,
  createStructuredLogger,
  deleteStorageObjectViaAdminApi,
  handleDeletePartnerKycDocRequest,
  parseAllowedOrigins,
  sanitizeErrorMessage,
  validateLeaseSeconds,
} from './core.ts';

const logger = createStructuredLogger();

function getRequiredEnv(): {
  supabaseUrl: string;
  supabaseAnonKey: string;
  serviceRoleKey: string;
  allowedOrigins: string[];
} {
  const supabaseUrl = Deno.env.get('SUPABASE_URL')?.trim() ?? '';
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')?.trim() ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')?.trim() ?? '';
  const allowedOrigins = parseAllowedOrigins(Deno.env.get('ALLOWED_ORIGINS'));

  if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey) {
    throw new Error(
      'Missing required server environment configuration (SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY)'
    );
  }

  return { supabaseUrl, supabaseAnonKey, serviceRoleKey, allowedOrigins };
}

Deno.serve(async (request: Request): Promise<Response> => {
  let env: ReturnType<typeof getRequiredEnv>;
  try {
    env = getRequiredEnv();
  } catch (err) {
    logger.error('config.missing_env', { reason: sanitizeErrorMessage(err) });
    return new Response(
      JSON.stringify({ error: 'Server configuration incomplete' }),
      {
        status: 500,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
          Vary: 'Origin',
        },
      }
    );
  }

  // Server-only service_role client (NEVER exposed to browser / client bundles)
  const serviceClient = createClient(env.supabaseUrl, env.serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

  return handleDeletePartnerKycDocRequest(request, {
    allowedOrigins: env.allowedOrigins,
    logger,

    async verifyAdminCaller(
      bearerToken: string
    ): Promise<CallerAuthVerificationResult | null> {
      const callerClient = createClient(env.supabaseUrl, env.supabaseAnonKey, {
        global: {
          headers: {
            Authorization: `Bearer ${bearerToken}`,
          },
        },
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
      });

      // 1. Validate JWT signature, expiry, and user session against Supabase Auth
      const { data: userData, error: userError } =
        await callerClient.auth.getUser(bearerToken);
      if (userError || !userData?.user?.id) {
        return null;
      }

      // 2. Verify active, age-verified admin status via existing DB public.is_admin()
      const { data: isAdminResult, error: adminError } =
        await callerClient.rpc('is_admin');
      if (adminError) {
        throw new Error(`Admin verification RPC failed: ${adminError.message}`);
      }

      return {
        userId: userData.user.id,
        isAdmin: isAdminResult === true,
      };
    },

    async claimDeletionOperations(
      limit: number
    ): Promise<PartnerKycDeletionOperationRow[]> {
      const leaseSeconds = validateLeaseSeconds(DEFAULT_LEASE_SECONDS);
      const { data, error } = await serviceClient.rpc(
        'claim_partner_kyc_deletion_operations',
        { p_limit: limit, p_lease_seconds: leaseSeconds }
      );
      if (error) {
        throw new Error(`Claim RPC failed: ${error.message}`);
      }
      return Array.isArray(data) ? (data as PartnerKycDeletionOperationRow[]) : [];
    },

    async deleteStorageObject(bucket: string, objectPath: string) {
      return deleteStorageObjectViaAdminApi({
        supabaseUrl: env.supabaseUrl,
        serviceRoleKey: env.serviceRoleKey,
        bucket,
        objectPath,
      });
    },

    async completeDeletionOperation(
      operationId: string,
      succeeded: boolean,
      errorMessage: string | null,
      claimToken: string
    ): Promise<void> {
      const rpcParams = buildCompleteDeletionRpcParams(
        operationId,
        succeeded,
        errorMessage,
        claimToken
      );

      const { error } = await serviceClient.rpc(
        'complete_partner_kyc_deletion_operation',
        rpcParams
      );
      if (error) {
        throw new CompletionRpcError(
          `Complete RPC failed: ${sanitizeErrorMessage(error.message)}`,
          error.code
        );
      }
    },
  });
});
