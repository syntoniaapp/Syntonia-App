import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  FileText,
  FlaskConical,
  Loader2,
  Lock,
  RefreshCw,
  Upload,
} from 'lucide-react';
import { VALIDATION_CONFIG } from '../config/validationConfig';
import { getSupabaseConfigStatus, supabase } from '../lib/supabase';
import { detectFileMagicSignature, uploadMediaWithProgress } from '../services/mediaService';
import {
  getBucketForMediaKind,
  isSupabaseMediaConfigured,
} from '../services/supabaseMediaConfig';

const MAX_PDF_BYTES = VALIDATION_CONFIG.media.partnerVerificationDoc.maxBytes; // 10 MB
const DIAGNOSTIC_MEDIA_KIND = 'partner-verification-doc' as const;

interface SessionVerificationState {
  status: 'loading' | 'ready' | 'error';
  userId: string | null;
  email: string | null;
  projectOrigin: string | null;
  error: string | null;
}

interface DiagnosticUploadResult {
  storagePath: string;
  authenticatedUserId: string;
  bucket: string;
  fileName: string;
  sizeBytes: number;
  mimeType: string;
  uploadedAtIso: string;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

async function resolveVerifiedSupabaseSession(): Promise<{
  userId: string;
  email: string | null;
}> {
  if (!isSupabaseMediaConfigured() || !supabase) {
    const config = getSupabaseConfigStatus();
    throw new Error(
      config.reason ||
        'Supabase client is not configured. Legacy Express upload fallback is disabled for this diagnostic.'
    );
  }

  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) {
    throw new Error(`Supabase session check failed: ${sessionError.message}`);
  }

  const activeSession = sessionData.session;
  if (!activeSession?.access_token || !activeSession.user?.id) {
    throw new Error(
      'No valid Supabase Auth session is active. Sign in with a Supabase test user account to run this diagnostic.'
    );
  }

  // Verify the session JWT against Supabase Auth rather than trusting browser storage alone.
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user?.id) {
    throw new Error(
      userError?.message ||
        'Supabase Auth could not verify the current session token. Sign in again and retry.'
    );
  }

  if (userData.user.id !== activeSession.user.id) {
    throw new Error(
      'Authenticated session user mismatch detected. Refresh your session and try again.'
    );
  }

  return {
    userId: userData.user.id,
    email: userData.user.email ?? null,
  };
}

/**
 * TEMPORARY TEST-ONLY DIAGNOSTIC SCREEN
 * Verifies that a normal authenticated Supabase user upload to the private
 * `partner-verification-docs` bucket via `uploadMediaWithProgress()` records
 * the expected owner-scoped path and Supabase Storage ownership metadata.
 */
export const StorageOwnershipDiagnosticPage: React.FC = () => {
  const bucketPolicy = getBucketForMediaKind(DIAGNOSTIC_MEDIA_KIND);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [sessionState, setSessionState] = useState<SessionVerificationState>({
    status: 'loading',
    userId: null,
    email: null,
    projectOrigin: getSupabaseConfigStatus().projectOrigin,
    error: null,
  });

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [uploadState, setUploadState] = useState<'idle' | 'uploading' | 'success' | 'error'>('idle');
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [result, setResult] = useState<DiagnosticUploadResult | null>(null);
  const [copiedField, setCopiedField] = useState<'path' | 'uid' | null>(null);

  const loadSupabaseSession = useCallback(async () => {
    const config = getSupabaseConfigStatus();
    setSessionState({
      status: 'loading',
      userId: null,
      email: null,
      projectOrigin: config.projectOrigin,
      error: null,
    });

    try {
      const verified = await resolveVerifiedSupabaseSession();
      setSessionState({
        status: 'ready',
        userId: verified.userId,
        email: verified.email,
        projectOrigin: config.projectOrigin,
        error: null,
      });
    } catch (err) {
      setSessionState({
        status: 'error',
        userId: null,
        email: null,
        projectOrigin: config.projectOrigin,
        error: err instanceof Error ? err.message : 'Unable to verify Supabase Auth session.',
      });
    }
  }, []);

  useEffect(() => {
    void loadSupabaseSession();
  }, [loadSupabaseSession]);

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    setValidationError(null);
    setUploadError(null);
    setResult(null);
    setUploadState('idle');
    setUploadProgress(0);

    const file = event.target.files?.[0] ?? null;
    if (!file) {
      setSelectedFile(null);
      return;
    }

    if (file.size <= 0) {
      setSelectedFile(null);
      setValidationError('The selected PDF file is empty.');
      return;
    }

    if (file.size > MAX_PDF_BYTES) {
      setSelectedFile(null);
      setValidationError(
        `File size (${formatFileSize(file.size)}) exceeds the 10 MB maximum allowed for this diagnostic.`
      );
      return;
    }

    const lowerName = file.name.toLowerCase();
    if (!lowerName.endsWith('.pdf')) {
      setSelectedFile(null);
      setValidationError('Only PDF (.pdf) files are accepted for this diagnostic.');
      return;
    }

    if (file.type && file.type.toLowerCase() !== 'application/pdf') {
      setSelectedFile(null);
      setValidationError(
        `Invalid MIME type "${file.type}". Select a valid application/pdf document.`
      );
      return;
    }

    const detectedSignature = await detectFileMagicSignature(file);
    if (detectedSignature !== 'application/pdf') {
      setSelectedFile(null);
      setValidationError(
        'File header verification failed. The selected file is not a valid PDF (%PDF- signature missing).'
      );
      return;
    }

    setSelectedFile(file);
  };

  const handleUpload = async () => {
    if (!selectedFile || uploadState === 'uploading') {
      return;
    }

    setUploadError(null);
    setResult(null);
    setUploadState('uploading');
    setUploadProgress(5);

    try {
      // Always re-verify the active Supabase Auth session right before uploading.
      // Never accept a browser-supplied user ID as the upload owner.
      const verifiedSession = await resolveVerifiedSupabaseSession();

      setSessionState((prev) => ({
        ...prev,
        status: 'ready',
        userId: verifiedSession.userId,
        email: verifiedSession.email,
        error: null,
      }));

      // Re-validate PDF signature and size immediately prior to upload.
      if (selectedFile.size <= 0 || selectedFile.size > MAX_PDF_BYTES) {
        throw new Error('Selected PDF file does not meet the 10 MB size requirement.');
      }
      const detectedSignature = await detectFileMagicSignature(selectedFile);
      if (detectedSignature !== 'application/pdf') {
        throw new Error('Selected file failed PDF signature verification.');
      }

      const uploaded = await uploadMediaWithProgress(
        selectedFile,
        selectedFile.name,
        'application/pdf',
        DIAGNOSTIC_MEDIA_KIND,
        (percent) => setUploadProgress(percent),
        {
          requireSupabaseSession: true,
          skipSignedUrl: true,
        }
      );

      if (!uploaded.storagePath) {
        throw new Error(
          'Upload completed without a Supabase Storage object path. Verify Supabase Storage configuration.'
        );
      }

      const expectedPrefix = `${verifiedSession.userId}/kyc/`;
      if (
        !uploaded.storagePath.startsWith(expectedPrefix) ||
        !uploaded.storagePath.toLowerCase().endsWith('.pdf')
      ) {
        throw new Error(
          `Unexpected storage path returned (${uploaded.storagePath}). Expected prefix "${expectedPrefix}" with .pdf extension.`
        );
      }

      // Intentionally ignore uploaded.url and never display or persist any signed URL.
      setResult({
        storagePath: uploaded.storagePath,
        authenticatedUserId: verifiedSession.userId,
        bucket: bucketPolicy.bucket,
        fileName: selectedFile.name,
        sizeBytes: uploaded.sizeBytes,
        mimeType: uploaded.mimeType,
        uploadedAtIso: new Date().toISOString(),
      });
      setUploadState('success');
      setUploadProgress(100);
    } catch (err) {
      setUploadState('error');
      setUploadProgress(0);
      setUploadError(
        err instanceof Error
          ? err.message
          : 'Storage upload failed. Verify your active Supabase session and bucket policies.'
      );
    }
  };

  const handleReset = () => {
    setSelectedFile(null);
    setValidationError(null);
    setUploadError(null);
    setResult(null);
    setUploadState('idle');
    setUploadProgress(0);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleCopy = async (value: string, field: 'path' | 'uid') => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      window.setTimeout(() => {
        setCopiedField((current) => (current === field ? null : current));
      }, 2000);
    } catch {
      // Ignore clipboard failures in restricted browser contexts
    }
  };

  const canUpload =
    sessionState.status === 'ready' &&
    Boolean(sessionState.userId) &&
    Boolean(selectedFile) &&
    !validationError &&
    uploadState !== 'uploading';

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      {/* Temporary Test-Only Banner */}
      <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-start gap-3">
        <FlaskConical className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
        <div className="space-y-1 text-sm">
          <p className="font-display font-bold text-amber-950">
            Temporary Test-Only Diagnostic · Storage Ownership
          </p>
          <p className="text-amber-900/90 leading-relaxed">
            Uploads a single PDF (max 10 MB) through the existing{' '}
            <code className="font-mono text-xs bg-amber-100 px-1.5 py-0.5 rounded">
              uploadMediaWithProgress()
            </code>{' '}
            pipeline to the private{' '}
            <code className="font-mono text-xs bg-amber-100 px-1.5 py-0.5 rounded">
              {bucketPolicy.bucket}
            </code>{' '}
            bucket to verify Supabase Storage ownership metadata. Legacy Express fallback and
            signed URL generation are disabled.
          </p>
        </div>
      </div>

      {/* Authenticated Supabase Session Card */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#EEF1FF] text-[#0509F9] flex items-center justify-center shrink-0">
              <Lock className="w-4 h-4" />
            </div>
            <div>
              <h1 className="font-display font-bold text-lg text-[#0B1238]">
                Storage Ownership Diagnostic
              </h1>
              <p className="text-xs text-slate-500">
                Owner ID is read strictly from the active Supabase Auth session
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void loadSupabaseSession()}
            disabled={sessionState.status === 'loading' || uploadState === 'uploading'}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:border-slate-300 hover:bg-slate-50 disabled:opacity-50 cursor-pointer transition-colors"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${sessionState.status === 'loading' ? 'animate-spin' : ''}`}
            />
            <span>Refresh Session</span>
          </button>
        </div>

        {sessionState.status === 'loading' && (
          <div
            role="status"
            className="rounded-xl bg-slate-50 border border-slate-200 p-4 flex items-center gap-3 text-sm text-slate-600"
          >
            <Loader2 className="w-4 h-4 animate-spin text-[#0509F9] shrink-0" />
            <span>Verifying active Supabase authentication session...</span>
          </div>
        )}

        {sessionState.status === 'error' && (
          <div
            role="alert"
            className="rounded-xl bg-rose-50 border border-rose-200 p-4 flex items-start gap-3 text-sm text-rose-900"
          >
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold text-rose-950">Valid Supabase Session Required</p>
              <p className="leading-relaxed">{sessionState.error}</p>
            </div>
          </div>
        )}

        {sessionState.status === 'ready' && sessionState.userId && (
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3 sm:col-span-2">
              <dt className="text-slate-500 font-medium mb-1">
                Authenticated Supabase User ID (Session-Derived)
              </dt>
              <dd className="font-mono text-sm font-semibold text-[#0B1238] break-all">
                {sessionState.userId}
              </dd>
              {sessionState.email && (
                <p className="text-slate-500 mt-1">Signed in as {sessionState.email}</p>
              )}
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3">
              <dt className="text-slate-500 font-medium mb-1">Target Private Bucket</dt>
              <dd className="font-mono font-semibold text-slate-900">{bucketPolicy.bucket}</dd>
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3">
              <dt className="text-slate-500 font-medium mb-1">Supabase Project Origin</dt>
              <dd className="font-mono font-semibold text-slate-900 break-all">
                {sessionState.projectOrigin || 'Not configured'}
              </dd>
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3 sm:col-span-2">
              <dt className="text-slate-500 font-medium mb-1">Owner-Scoped KYC Path Format</dt>
              <dd className="font-mono text-slate-800 break-all">
                {`${sessionState.userId}/kyc/{timestamp}-{uuid}.pdf`}
              </dd>
            </div>
          </dl>
        )}
      </section>

      {/* PDF Upload Card */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="space-y-1">
          <h2 className="font-display font-bold text-base text-[#0B1238]">
            Select Diagnostic PDF
          </h2>
          <p className="text-xs text-slate-500">
            PDF files only (<code className="font-mono">application/pdf</code>, verified by{' '}
            <code className="font-mono">%PDF-</code> header), maximum 10 MB.
          </p>
        </div>

        <div className="space-y-3">
          <label
            htmlFor="diagnostic-pdf-input"
            className={`block rounded-xl border-2 border-dashed p-5 text-center transition-colors ${
              uploadState === 'uploading' || sessionState.status !== 'ready'
                ? 'border-slate-200 bg-slate-50/70 opacity-60 cursor-not-allowed'
                : 'border-slate-300 hover:border-[#0509F9] hover:bg-[#EEF1FF]/30 cursor-pointer'
            }`}
          >
            <input
              ref={fileInputRef}
              id="diagnostic-pdf-input"
              type="file"
              accept="application/pdf,.pdf"
              disabled={uploadState === 'uploading' || sessionState.status !== 'ready'}
              onChange={(e) => void handleFileChange(e)}
              className="sr-only"
            />
            <div className="flex flex-col items-center gap-2">
              <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center">
                <FileText className="w-5 h-5" />
              </div>
              {selectedFile ? (
                <div className="space-y-0.5">
                  <p className="text-sm font-semibold text-[#0B1238] break-all">
                    {selectedFile.name}
                  </p>
                  <p className="text-xs text-slate-500">
                    application/pdf · {formatFileSize(selectedFile.size)}
                  </p>
                </div>
              ) : (
                <div className="space-y-0.5">
                  <p className="text-sm font-semibold text-slate-800">
                    Choose a PDF file to upload
                  </p>
                  <p className="text-xs text-slate-500">Maximum size 10 MB</p>
                </div>
              )}
            </div>
          </label>

          {validationError && (
            <div
              role="alert"
              className="rounded-xl bg-rose-50 border border-rose-200 p-3.5 flex items-start gap-2.5 text-sm text-rose-900"
            >
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{validationError}</span>
            </div>
          )}

          {uploadState === 'uploading' && (
            <div
              role="status"
              className="rounded-xl bg-[#EEF1FF] border border-[#0509F9]/20 p-4 space-y-2"
            >
              <div className="flex items-center justify-between text-xs font-semibold text-[#0B1238]">
                <span className="inline-flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-[#0509F9]" />
                  Uploading directly to Supabase Storage ({bucketPolicy.bucket})...
                </span>
                <span className="font-mono tabular-nums">{uploadProgress}%</span>
              </div>
              <div className="w-full h-2 rounded-full bg-white overflow-hidden">
                <div
                  className={`h-full bg-[#0509F9] transition-all duration-200 ${
                    uploadProgress >= 100
                      ? 'w-full'
                      : uploadProgress >= 90
                      ? 'w-11/12'
                      : uploadProgress >= 20
                      ? 'w-1/4'
                      : 'w-1/12'
                  }`}
                />
              </div>
            </div>
          )}

          {uploadState === 'error' && uploadError && (
            <div
              role="alert"
              className="rounded-xl bg-rose-50 border border-rose-200 p-4 flex items-start gap-3 text-sm text-rose-900"
            >
              <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold text-rose-950">Diagnostic Upload Failed</p>
                <p className="leading-relaxed break-words">{uploadError}</p>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => void handleUpload()}
              disabled={!canUpload}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#0509F9] text-white text-sm font-semibold hover:bg-[#0407d4] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-colors"
            >
              {uploadState === 'uploading' ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Uploading...</span>
                </>
              ) : (
                <>
                  <Upload className="w-4 h-4" />
                  <span>Run Ownership Upload</span>
                </>
              )}
            </button>

            {(selectedFile || result || uploadError || validationError) && (
              <button
                type="button"
                onClick={handleReset}
                disabled={uploadState === 'uploading'}
                className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50 cursor-pointer transition-colors"
              >
                Reset
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Upload Result Card */}
      {uploadState === 'success' && result && (
        <section
          aria-live="polite"
          className="bg-white border border-emerald-200 rounded-2xl p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <h2 className="font-display font-bold text-base text-emerald-950">
                Upload Succeeded
              </h2>
              <p className="text-xs text-emerald-800">
                Uploaded via <code className="font-mono">uploadMediaWithProgress()</code> using{' '}
                <code className="font-mono">{DIAGNOSTIC_MEDIA_KIND}</code>. No signed URL was
                generated, displayed, or persisted.
              </p>
            </div>
          </div>

          <dl className="space-y-3 text-xs">
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
              <div className="flex items-center justify-between gap-2 mb-1">
                <dt className="text-slate-500 font-medium">Resulting Storage Path</dt>
                <button
                  type="button"
                  onClick={() => void handleCopy(result.storagePath, 'path')}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#0509F9] hover:underline cursor-pointer"
                >
                  {copiedField === 'path' ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy Path</span>
                    </>
                  )}
                </button>
              </div>
              <dd className="font-mono text-sm font-semibold text-[#0B1238] break-all">
                {result.storagePath}
              </dd>
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
              <div className="flex items-center justify-between gap-2 mb-1">
                <dt className="text-slate-500 font-medium">Current Authenticated User ID</dt>
                <button
                  type="button"
                  onClick={() => void handleCopy(result.authenticatedUserId, 'uid')}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#0509F9] hover:underline cursor-pointer"
                >
                  {copiedField === 'uid' ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy User ID</span>
                    </>
                  )}
                </button>
              </div>
              <dd className="font-mono text-sm font-semibold text-[#0B1238] break-all">
                {result.authenticatedUserId}
              </dd>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                <dt className="text-slate-500 font-medium mb-0.5">Bucket</dt>
                <dd className="font-mono font-semibold text-slate-900">{result.bucket}</dd>
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                <dt className="text-slate-500 font-medium mb-0.5">MIME Type</dt>
                <dd className="font-mono font-semibold text-slate-900">{result.mimeType}</dd>
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                <dt className="text-slate-500 font-medium mb-0.5">File Size</dt>
                <dd className="font-mono font-semibold text-slate-900">
                  {formatFileSize(result.sizeBytes)}
                </dd>
              </div>
            </div>
          </dl>
        </section>
      )}
    </div>
  );
};
