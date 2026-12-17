import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Briefcase,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  FileText,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { motion } from 'motion/react';
import { PartnerVerificationStatus } from '../../types/syntonia';
import {
  adminReviewPartnerApplication,
  adminVerifyPartnerKyc,
  fetchAdminPartnerApplicationById,
  PartnerApplicationRecord,
  PartnerApplicationReviewDecision,
  PartnerKycVerificationDecision,
  PartnerKycVerificationStatus,
} from '../../services/partnerService';
import {
  AnimatedModal,
  EASE_SMOOTH,
  FormFeedbackBanner,
  SPRING_TACTILE,
} from '../common/MotionPrimitives';
import { RequestListSkeleton } from '../common/Skeletons';
import { FieldError } from '../common/ValidationMessage';

export type PartnerApplicationStatusFilter =
  | 'Pending Review'
  | 'Under Verification'
  | 'Approved'
  | 'Rejected'
  | 'All';

interface AdminPartnerApplicationsPanelProps {
  applications: PartnerApplicationRecord[];
  loading: boolean;
  error: string | null;
  supabaseActive: boolean;
  currentUserId?: string;
  onRefreshQueue: () => Promise<PartnerApplicationRecord[] | void>;
  onUpdateApplicationInState: (updated: PartnerApplicationRecord) => void;
  onSyncOwnPartnerStatus?: () => Promise<void>;
}

const FILTER_OPTIONS: Array<{ value: PartnerApplicationStatusFilter; label: string }> = [
  { value: 'Pending Review', label: 'Pending Review' },
  { value: 'Under Verification', label: 'Under Verification' },
  { value: 'Approved', label: 'Approved' },
  { value: 'Rejected', label: 'Rejected' },
  { value: 'All', label: 'All Applications' },
];

function formatDateLabel(raw?: string | null): string {
  if (!raw) return 'Not available';
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw;
  return parsed.toLocaleString('en-NG', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getStatusBadgeClasses(status: PartnerVerificationStatus): string {
  switch (status) {
    case 'Approved':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'Under Verification':
      return 'bg-[#EEF1FF] text-[#0509F9] border-[#0509F9]/25';
    case 'Rejected':
      return 'bg-rose-50 text-rose-700 border-rose-200';
    case 'Pending Review':
    default:
      return 'bg-amber-50 text-amber-800 border-amber-200';
  }
}

function formatKycStatusLabel(status: PartnerKycVerificationStatus): string {
  switch (status) {
    case 'verified':
      return 'Verified';
    case 'under_review':
      return 'Under Review';
    case 'rejected':
      return 'Rejected';
    case 'resubmission_required':
      return 'Resubmission Required';
    case 'not_started':
      return 'Not Started';
    case 'pending':
    default:
      return 'Pending';
  }
}

function getKycBadgeClasses(status: PartnerKycVerificationStatus): string {
  switch (status) {
    case 'verified':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'under_review':
      return 'bg-[#EEF1FF] text-[#0509F9] border-[#0509F9]/25';
    case 'rejected':
      return 'bg-rose-50 text-rose-700 border-rose-200';
    case 'resubmission_required':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'pending':
    case 'not_started':
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200';
  }
}

export const AdminPartnerApplicationsPanel: React.FC<AdminPartnerApplicationsPanelProps> = ({
  applications,
  loading,
  error,
  supabaseActive,
  currentUserId,
  onRefreshQueue,
  onUpdateApplicationInState,
  onSyncOwnPartnerStatus,
}) => {
  const [statusFilter, setStatusFilter] =
    useState<PartnerApplicationStatusFilter>('Pending Review');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mobileShowDetail, setMobileShowDetail] = useState(false);

  const [actionFeedback, setActionFeedback] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [pendingDecision, setPendingDecision] =
    useState<PartnerApplicationReviewDecision | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [rejectionError, setRejectionError] = useState<string | null>(null);
  const [modalSubmitError, setModalSubmitError] = useState<string | null>(null);
  const [submittingReview, setSubmittingReview] = useState(false);

  const [pendingKycDecision, setPendingKycDecision] =
    useState<PartnerKycVerificationDecision | null>(null);
  const [kycReason, setKycReason] = useState('');
  const [kycAdminNotesInput, setKycAdminNotesInput] = useState('');
  const [kycReasonError, setKycReasonError] = useState<string | null>(null);
  const [kycModalError, setKycModalError] = useState<string | null>(null);
  const [submittingKyc, setSubmittingKyc] = useState(false);

  const counts = useMemo(() => {
    let pending = 0;
    let underVerification = 0;
    let approved = 0;
    let rejected = 0;

    for (const app of applications) {
      if (app.status === 'Pending Review') pending += 1;
      else if (app.status === 'Under Verification') underVerification += 1;
      else if (app.status === 'Approved') approved += 1;
      else if (app.status === 'Rejected') rejected += 1;
    }

    return {
      total: applications.length,
      pending,
      underVerification,
      approved,
      rejected,
    };
  }, [applications]);

  const filteredApplications = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return applications.filter((app) => {
      if (statusFilter !== 'All' && app.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        app.fullLegalName,
        app.contactEmail,
        app.contactPhone,
        app.partnerRole,
        app.businessOrAgencyName,
        app.state,
        app.areasOfOperation,
        app.idType,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [applications, statusFilter, searchQuery]);

  const selectedApplication = useMemo(() => {
    if (selectedId) {
      const exact = applications.find((item) => item.id === selectedId);
      if (exact) return exact;
    }
    return filteredApplications[0] || null;
  }, [applications, filteredApplications, selectedId]);

  const openDecisionModal = (decision: PartnerApplicationReviewDecision) => {
    if (decision === 'Approved' && selectedApplication?.kycVerificationStatus !== 'verified') {
      setActionError(
        'Identity KYC must be verified before this partner application can be approved.'
      );
      return;
    }
    setModalSubmitError(null);
    setRejectionError(null);
    setActionError(null);
    if (decision === 'Rejected') {
      setRejectionReason('');
    }
    setPendingDecision(decision);
  };

  const closeDecisionModal = () => {
    if (submittingReview) return;
    setPendingDecision(null);
    setModalSubmitError(null);
    setRejectionError(null);
  };

  const handleConfirmReviewDecision = async () => {
    if (!selectedApplication || !pendingDecision || submittingReview) return;

    if (pendingDecision === 'Approved' && selectedApplication.kycVerificationStatus !== 'verified') {
      setModalSubmitError(
        'Partner identity KYC must be verified before approving this partner application.'
      );
      return;
    }

    setModalSubmitError(null);
    setRejectionError(null);
    setActionError(null);

    const trimmedReason = rejectionReason.trim();
    if (pendingDecision === 'Rejected' && trimmedReason.length < 5) {
      setRejectionError('Enter a clear rejection reason of at least 5 characters.');
      return;
    }

    setSubmittingReview(true);
    try {
      const targetId = selectedApplication.id;
      const targetOwnerId = selectedApplication.userId;

      await adminReviewPartnerApplication({
        applicationId: targetId,
        status: pendingDecision,
        rejectionReason: pendingDecision === 'Rejected' ? trimmedReason : undefined,
      });

      const [, refreshedSelected] = await Promise.all([
        onRefreshQueue(),
        fetchAdminPartnerApplicationById(targetId).catch(() => null),
      ]);

      if (refreshedSelected) {
        onUpdateApplicationInState(refreshedSelected);
        setSelectedId(refreshedSelected.id);
      }

      if (currentUserId && targetOwnerId === currentUserId && onSyncOwnPartnerStatus) {
        await onSyncOwnPartnerStatus().catch(() => {});
      }

      const applicantLabel = selectedApplication.fullLegalName;
      setActionFeedback(
        pendingDecision === 'Approved'
          ? `${applicantLabel} has been approved as a Syntonía Partner.`
          : pendingDecision === 'Under Verification'
            ? `${applicantLabel}'s application was moved to Under Verification.`
            : `${applicantLabel}'s application was marked Rejected with your review reason.`
      );
      setPendingDecision(null);
      setRejectionReason('');
      window.setTimeout(() => setActionFeedback(null), 5000);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to complete partner application review.';
      setModalSubmitError(msg);
      setActionError(msg);
    } finally {
      setSubmittingReview(false);
    }
  };

  const openKycDecisionModal = (decision: PartnerKycVerificationDecision) => {
    setKycModalError(null);
    setKycReasonError(null);
    setActionError(null);
    setKycReason('');
    setKycAdminNotesInput(selectedApplication?.kycAdminNotes || '');
    setPendingKycDecision(decision);
  };

  const closeKycDecisionModal = () => {
    if (submittingKyc) return;
    setPendingKycDecision(null);
    setKycModalError(null);
    setKycReasonError(null);
  };

  const handleConfirmKycDecision = async () => {
    if (!selectedApplication || !pendingKycDecision || submittingKyc) return;

    setKycModalError(null);
    setKycReasonError(null);
    setActionError(null);

    const requiresReason =
      pendingKycDecision === 'rejected' || pendingKycDecision === 'resubmission_required';
    const trimmedReason = kycReason.trim();
    if (requiresReason && trimmedReason.length < 5) {
      setKycReasonError(
        pendingKycDecision === 'rejected'
          ? 'Enter a KYC rejection explanation of at least 5 characters.'
          : 'Enter a resubmission explanation of at least 5 characters.'
      );
      return;
    }

    setSubmittingKyc(true);
    try {
      const targetId = selectedApplication.id;

      await adminVerifyPartnerKyc({
        applicationId: targetId,
        decision: pendingKycDecision,
        reason: requiresReason ? trimmedReason : undefined,
        adminNotes: kycAdminNotesInput.trim() || undefined,
      });

      const [, refreshedSelected] = await Promise.all([
        onRefreshQueue(),
        fetchAdminPartnerApplicationById(targetId).catch(() => null),
      ]);

      if (refreshedSelected) {
        onUpdateApplicationInState(refreshedSelected);
        setSelectedId(refreshedSelected.id);
      }

      const applicantLabel = selectedApplication.fullLegalName;
      setActionFeedback(
        pendingKycDecision === 'verified'
          ? `Identity KYC verified for ${applicantLabel}. Application can now be approved.`
          : pendingKycDecision === 'under_review'
            ? `Identity KYC marked Under Review for ${applicantLabel}.`
            : pendingKycDecision === 'rejected'
              ? `Identity KYC rejected for ${applicantLabel}. Partner application status remains unchanged.`
              : `KYC resubmission requested for ${applicantLabel}. Partner application status remains unchanged.`
      );
      setPendingKycDecision(null);
      setKycReason('');
      setKycAdminNotesInput('');
      window.setTimeout(() => setActionFeedback(null), 5000);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to update partner identity KYC status.';
      setKycModalError(msg);
      setActionError(msg);
    } finally {
      setSubmittingKyc(false);
    }
  };

  if (!supabaseActive) {
    return (
      <section className="bg-white border border-slate-200 rounded-2xl p-6 text-center space-y-2">
        <p className="font-display font-bold text-base text-[#0B1238]">
          Supabase Partner Applications Review Unavailable in Local Demo Mode
        </p>
        <p className="text-xs text-slate-600 max-w-lg mx-auto">
          Connect a Supabase project with `public.partner_applications` and an administrator account to review live partner applications.
        </p>
      </section>
    );
  }

  return (
    <section className="space-y-4">
      {/* Summary Statistics */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="bg-white border border-slate-200 rounded-2xl p-3.5">
          <p className="text-[11px] font-medium text-slate-500">Total Applications</p>
          <p className="font-display font-bold text-xl text-[#0B1238] mt-1 tabular-nums">
            {counts.total}
          </p>
        </div>
        <div className="bg-white border border-amber-200/80 rounded-2xl p-3.5">
          <p className="text-[11px] font-medium text-amber-800">Pending Review</p>
          <p className="font-display font-bold text-xl text-amber-700 mt-1 tabular-nums">
            {counts.pending}
          </p>
        </div>
        <div className="bg-white border border-[#0509F9]/20 rounded-2xl p-3.5">
          <p className="text-[11px] font-medium text-[#0509F9]">Under Verification</p>
          <p className="font-display font-bold text-xl text-[#0509F9] mt-1 tabular-nums">
            {counts.underVerification}
          </p>
        </div>
        <div className="bg-white border border-emerald-200/80 rounded-2xl p-3.5">
          <p className="text-[11px] font-medium text-emerald-700">Approved</p>
          <p className="font-display font-bold text-xl text-emerald-700 mt-1 tabular-nums">
            {counts.approved}
          </p>
        </div>
        <div className="bg-white border border-rose-200/80 rounded-2xl p-3.5 col-span-2 sm:col-span-1">
          <p className="text-[11px] font-medium text-rose-700">Rejected</p>
          <p className="font-display font-bold text-xl text-rose-700 mt-1 tabular-nums">
            {counts.rejected}
          </p>
        </div>
      </div>

      <FormFeedbackBanner type="success" message={actionFeedback} />
      <FormFeedbackBanner type="error" message={actionError} />

      {/* Filter & Search Toolbar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {FILTER_OPTIONS.map((opt) => {
            const active = statusFilter === opt.value;
            const countBadge =
              opt.value === 'All'
                ? counts.total
                : opt.value === 'Pending Review'
                  ? counts.pending
                  : opt.value === 'Under Verification'
                    ? counts.underVerification
                    : opt.value === 'Approved'
                      ? counts.approved
                      : counts.rejected;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  setStatusFilter(opt.value);
                  setMobileShowDetail(false);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#0509F9] text-white'
                    : 'bg-[#F6F7FB] text-slate-700 hover:bg-slate-200/70'
                }`}
              >
                <span>{opt.label}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono tabular-nums ${
                    active ? 'bg-white/20 text-white' : 'bg-white text-slate-600'
                  }`}
                >
                  {countBadge}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by legal name, email, phone, state, area, or role..."
              className="w-full h-9 pl-9 pr-3 rounded-xl bg-[#F6F7FB] border border-slate-200 text-xs focus:outline-none focus:border-[#0509F9]"
            />
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={() => void onRefreshQueue()}
            className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:border-[#0509F9] hover:text-[#0509F9] disabled:opacity-60 cursor-pointer shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh Applications</span>
          </button>
        </div>
      </div>

      {/* Error + Retry State */}
      {error && (
        <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-rose-800">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Unable to load partner applications</p>
              <p className="mt-0.5">{error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void onRefreshQueue()}
            className="px-4 py-2 rounded-full bg-rose-700 text-white text-xs font-semibold hover:bg-rose-800 cursor-pointer shrink-0 self-start sm:self-center"
          >
            Retry
          </button>
        </div>
      )}

      {/* Loading / Empty / Queue + Detail */}
      {loading && applications.length === 0 ? (
        <RequestListSkeleton count={3} />
      ) : filteredApplications.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-2">
          <p className="font-display font-bold text-base text-[#0B1238]">
            No Partner Applications Found
          </p>
          <p className="text-xs text-slate-500">
            {statusFilter === 'All'
              ? 'No partner applications match your search criteria.'
              : `No applications currently have status "${statusFilter}".`}
          </p>
          {statusFilter !== 'All' && (
            <button
              type="button"
              onClick={() => setStatusFilter('All')}
              className="mt-1 inline-flex items-center px-4 py-1.5 rounded-full border border-slate-200 text-xs font-semibold text-slate-700 hover:border-[#0509F9] hover:text-[#0509F9] cursor-pointer"
            >
              View All Applications
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left Column: Applications Queue */}
          <div
            className={`lg:col-span-5 space-y-3 ${
              mobileShowDetail ? 'hidden lg:block' : 'block'
            }`}
          >
            {filteredApplications.map((app, idx) => {
              const isSelected = selectedApplication?.id === app.id;
              return (
                <motion.button
                  key={app.id}
                  type="button"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.16,
                    delay: Math.min(idx * 0.02, 0.14),
                    ease: EASE_SMOOTH,
                  }}
                  onClick={() => {
                    setSelectedId(app.id);
                    setMobileShowDetail(true);
                    setActionError(null);
                  }}
                  className={`w-full text-left bg-white rounded-2xl p-4 border transition-all cursor-pointer space-y-2 ${
                    isSelected
                      ? 'border-[#0509F9] ring-2 ring-[#0509F9]/15'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-display font-bold text-sm text-[#0B1238] truncate">
                        {app.fullLegalName}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">{app.contactEmail}</p>
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-full border text-[10px] font-semibold shrink-0 ${getStatusBadgeClasses(
                        app.status
                      )}`}
                    >
                      {app.status}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600">
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 font-semibold text-slate-700">
                      {app.partnerRole}
                    </span>
                    <span>· {app.state}</span>
                    {app.businessOrAgencyName && (
                      <span className="truncate">· {app.businessOrAgencyName}</span>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 pt-1 border-t border-slate-100">
                    <span className="truncate">Submitted {formatDateLabel(app.createdAt)}</span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${getKycBadgeClasses(
                          app.kycVerificationStatus
                        )}`}
                      >
                        KYC: {formatKycStatusLabel(app.kycVerificationStatus)}
                      </span>
                      <span className="font-mono text-slate-600">•••• {app.idNumberLast4}</span>
                    </div>
                  </div>
                </motion.button>
              );
            })}
          </div>

          {/* Right Column: Selected Application Detail & Review Actions */}
          <div
            className={`lg:col-span-7 ${
              mobileShowDetail ? 'block' : 'hidden lg:block'
            }`}
          >
            {selectedApplication ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-5">
                <div className="lg:hidden">
                  <button
                    type="button"
                    onClick={() => setMobileShowDetail(false)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0509F9] cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back to Applications Queue</span>
                  </button>
                </div>

                {/* Detail Header */}
                <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-100">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${getStatusBadgeClasses(
                          selectedApplication.status
                        )}`}
                      >
                        {selectedApplication.status}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-[#EEF1FF] text-[#0509F9] text-[11px] font-semibold">
                        {selectedApplication.partnerRole}
                      </span>
                      {selectedApplication.directAuthConfirmed && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-semibold">
                          <ShieldCheck className="w-3 h-3" />
                          Direct Auth Confirmed
                        </span>
                      )}
                    </div>
                    <h2 className="font-display font-bold text-xl text-[#0B1238] mt-2">
                      {selectedApplication.fullLegalName}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Submitted {formatDateLabel(selectedApplication.createdAt)}
                      {selectedApplication.reviewedAt
                        ? ` · Reviewed ${formatDateLabel(selectedApplication.reviewedAt)}`
                        : ''}
                    </p>
                  </div>
                </div>

                {/* Rejection Notice (when applicable) */}
                {selectedApplication.rejectionReason && (
                  <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-900 space-y-1">
                    <p className="font-semibold flex items-center gap-1.5">
                      <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>Recorded Rejection Reason</span>
                    </p>
                    <p className="leading-relaxed">{selectedApplication.rejectionReason}</p>
                  </div>
                )}

                {/* Structured Application Details */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3.5 rounded-xl bg-[#F6F7FB] border border-slate-200 space-y-2">
                    <p className="font-semibold text-[#0B1238] uppercase tracking-wider text-[10px]">
                      Applicant Contact
                    </p>
                    <p className="text-slate-700 flex items-center gap-2">
                      <Mail className="w-3.5 h-3.5 text-[#0509F9] shrink-0" />
                      <span className="break-all">{selectedApplication.contactEmail}</span>
                    </p>
                    <p className="text-slate-700 flex items-center gap-2">
                      <Phone className="w-3.5 h-3.5 text-[#0509F9] shrink-0" />
                      <span>{selectedApplication.contactPhone}</span>
                    </p>
                    <p className="text-slate-700 flex items-start gap-2">
                      <MapPin className="w-3.5 h-3.5 text-[#0509F9] shrink-0 mt-0.5" />
                      <span>
                        {selectedApplication.residentialAddress}, {selectedApplication.state}
                      </span>
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-[#F6F7FB] border border-slate-200 space-y-2">
                    <p className="font-semibold text-[#0B1238] uppercase tracking-wider text-[10px]">
                      Operations & Experience
                    </p>
                    <p className="text-slate-700 flex items-center gap-2">
                      <Building2 className="w-3.5 h-3.5 text-[#0509F9] shrink-0" />
                      <span>
                        Business / Agency:{' '}
                        <strong>
                          {selectedApplication.businessOrAgencyName || 'Not provided'}
                        </strong>
                      </span>
                    </p>
                    <p className="text-slate-700 flex items-center gap-2">
                      <Calendar className="w-3.5 h-3.5 text-[#0509F9] shrink-0" />
                      <span>
                        Experience:{' '}
                        <strong>
                          {selectedApplication.yearsExperience
                            ? `${selectedApplication.yearsExperience} year(s)`
                            : 'Not provided'}
                        </strong>
                      </span>
                    </p>
                    <p className="text-slate-700 flex items-center gap-2">
                      <Briefcase className="w-3.5 h-3.5 text-[#0509F9] shrink-0" />
                      <span>
                        Areas:{' '}
                        <strong>
                          {selectedApplication.areasOfOperation || 'Not provided'}
                        </strong>{' '}
                        · Est. Properties:{' '}
                        <strong>
                          {selectedApplication.propertiesManagedEstimate || 'Not provided'}
                        </strong>
                      </span>
                    </p>
                  </div>
                </div>

                {/* Partner Identity Verification (Documentless KYC) */}
                <div className="p-4 rounded-xl bg-white border border-slate-200 space-y-3.5 text-xs">
                  <div className="flex flex-wrap items-start justify-between gap-2.5">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-[#EEF1FF] text-[#0509F9] flex items-center justify-center shrink-0">
                        <CreditCard className="w-4 h-4" />
                      </div>
                      <div>
                        <h3 className="font-display font-bold text-sm text-[#0B1238]">
                          Partner Identity Verification
                        </h3>
                        <p className="text-[11px] text-slate-500">
                          Identification summary only (only ID type and last four digits are collected)
                        </p>
                      </div>
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-full border text-[11px] font-semibold shrink-0 ${getKycBadgeClasses(
                        selectedApplication.kycVerificationStatus
                      )}`}
                    >
                      KYC: {formatKycStatusLabel(selectedApplication.kycVerificationStatus)}
                    </span>
                  </div>

                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="p-2.5 rounded-lg bg-[#F6F7FB] border border-slate-200/80">
                      <dt className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                        Full Legal Name
                      </dt>
                      <dd className="font-semibold text-slate-900 mt-0.5">
                        {selectedApplication.fullLegalName}
                      </dd>
                    </div>

                    <div className="p-2.5 rounded-lg bg-[#F6F7FB] border border-slate-200/80">
                      <dt className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                        Government ID Type
                      </dt>
                      <dd className="font-semibold text-slate-900 mt-0.5">
                        {selectedApplication.idType}
                      </dd>
                    </div>

                    <div className="p-2.5 rounded-lg bg-[#F6F7FB] border border-slate-200/80">
                      <dt className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                        Masked ID Digits
                      </dt>
                      <dd className="font-mono font-semibold text-slate-900 mt-0.5">
                        •••• {selectedApplication.idNumberLast4}
                      </dd>
                    </div>

                    <div className="p-2.5 rounded-lg bg-[#F6F7FB] border border-slate-200/80">
                      <dt className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                        {selectedApplication.kycVerifiedAt
                          ? 'Identity Verified On'
                          : selectedApplication.kycRejectedAt
                            ? 'Identity Rejected On'
                            : 'Verification Status'}
                      </dt>
                      <dd className="font-semibold text-slate-900 mt-0.5">
                        {selectedApplication.kycVerifiedAt
                          ? formatDateLabel(selectedApplication.kycVerifiedAt)
                          : selectedApplication.kycRejectedAt
                            ? formatDateLabel(selectedApplication.kycRejectedAt)
                            : formatKycStatusLabel(selectedApplication.kycVerificationStatus)}
                      </dd>
                    </div>
                  </dl>

                  {selectedApplication.kycVerifiedAt && selectedApplication.kycRejectedAt && (
                    <p className="text-[11px] text-slate-500">
                      Previous KYC rejection recorded:{' '}
                      <span className="font-medium text-slate-700">
                        {formatDateLabel(selectedApplication.kycRejectedAt)}
                      </span>
                    </p>
                  )}

                  {selectedApplication.kycRejectionReason && (
                    <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-900 space-y-1">
                      <p className="font-semibold flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                        <span>Identity KYC Rejection / Resubmission Note</span>
                      </p>
                      <p className="leading-relaxed">{selectedApplication.kycRejectionReason}</p>
                    </div>
                  )}

                  {selectedApplication.kycAdminNotes && (
                    <div className="p-3 rounded-lg bg-[#F6F7FB] border border-slate-200 text-xs text-slate-700 space-y-0.5">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                        KYC Admin Notes
                      </p>
                      <p className="leading-relaxed whitespace-pre-line">
                        {selectedApplication.kycAdminNotes}
                      </p>
                    </div>
                  )}

                  <div className="pt-2 border-t border-slate-100 space-y-2">
                    <p className="text-[11px] font-semibold text-slate-600">
                      Identity Verification Actions (independent from Partner Application status)
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.97 }}
                        transition={SPRING_TACTILE}
                        disabled={
                          submittingKyc ||
                          selectedApplication.kycVerificationStatus === 'under_review'
                        }
                        onClick={() => openKycDecisionModal('under_review')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-[#0509F9]/35 bg-[#EEF1FF] text-[#0509F9] text-xs font-semibold hover:bg-[#dfe5ff] disabled:opacity-50 cursor-pointer"
                      >
                        <Clock className="w-3.5 h-3.5" />
                        <span>Mark Under Review</span>
                      </motion.button>

                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.97 }}
                        transition={SPRING_TACTILE}
                        disabled={
                          submittingKyc ||
                          selectedApplication.kycVerificationStatus === 'verified'
                        }
                        onClick={() => openKycDecisionModal('verified')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Verify Identity</span>
                      </motion.button>

                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.97 }}
                        transition={SPRING_TACTILE}
                        disabled={submittingKyc}
                        onClick={() => openKycDecisionModal('rejected')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Reject Identity</span>
                      </motion.button>

                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.97 }}
                        transition={SPRING_TACTILE}
                        disabled={submittingKyc}
                        onClick={() => openKycDecisionModal('resubmission_required')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-amber-300 bg-amber-50 text-amber-900 text-xs font-semibold hover:bg-amber-100 disabled:opacity-50 cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Request Resubmission</span>
                      </motion.button>
                    </div>
                  </div>
                </div>

                {/* Direct Relationship Explanation */}
                <div className="p-4 rounded-xl bg-white border border-slate-200 space-y-1.5 text-xs">
                  <p className="font-semibold text-[#0B1238] uppercase tracking-wider text-[10px] flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-[#0509F9]" />
                    <span>Direct Relationship Explanation</span>
                  </p>
                  <p className="text-slate-700 leading-relaxed whitespace-pre-line">
                    {selectedApplication.directRelationshipExplanation}
                  </p>
                </div>

                {/* Administrative Review Actions */}
                <div className="pt-3 border-t border-slate-100 space-y-2.5">
                  <p className="text-xs font-bold text-[#0B1238]">
                    Administrative Review Decision
                  </p>

                  {selectedApplication.status !== 'Approved' &&
                    selectedApplication.kycVerificationStatus !== 'verified' && (
                      <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                        <span>
                          <strong>Approve Application</strong> is disabled until{' '}
                          <strong>Partner Identity Verification</strong> is marked{' '}
                          <strong>Verified</strong> (current KYC status:{' '}
                          <strong>
                            {formatKycStatusLabel(selectedApplication.kycVerificationStatus)}
                          </strong>
                          ).
                        </span>
                      </div>
                    )}

                  <div className="flex flex-wrap gap-2.5">
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.97 }}
                      transition={SPRING_TACTILE}
                      disabled={
                        submittingReview ||
                        selectedApplication.status === 'Under Verification'
                      }
                      onClick={() => openDecisionModal('Under Verification')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#0509F9]/35 bg-[#EEF1FF] text-[#0509F9] text-xs font-semibold hover:bg-[#dfe5ff] disabled:opacity-50 cursor-pointer"
                    >
                      <Clock className="w-3.5 h-3.5" />
                      <span>Under Verification</span>
                    </motion.button>

                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.97 }}
                      transition={SPRING_TACTILE}
                      disabled={
                        submittingReview ||
                        selectedApplication.status === 'Approved' ||
                        selectedApplication.kycVerificationStatus !== 'verified'
                      }
                      title={
                        selectedApplication.kycVerificationStatus !== 'verified'
                          ? 'Verify identity KYC before approving this partner application'
                          : undefined
                      }
                      onClick={() => openDecisionModal('Approved')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Approve Application</span>
                    </motion.button>

                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.97 }}
                      transition={SPRING_TACTILE}
                      disabled={submittingReview}
                      onClick={() => openDecisionModal('Rejected')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Reject Application</span>
                    </motion.button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-xs text-slate-500">
                Select a partner application from the queue to inspect details and make a review decision.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Confirmation Modal for Review Actions */}
      <AnimatedModal
        isOpen={Boolean(pendingDecision && selectedApplication)}
        onClose={closeDecisionModal}
        ariaLabelledBy="partner-review-modal-title"
        maxWidthClass="max-w-md"
      >
        {pendingDecision && selectedApplication && (
          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  pendingDecision === 'Approved'
                    ? 'bg-emerald-50 text-emerald-700'
                    : pendingDecision === 'Under Verification'
                      ? 'bg-[#EEF1FF] text-[#0509F9]'
                      : 'bg-rose-50 text-rose-700'
                }`}
              >
                {pendingDecision === 'Approved' ? (
                  <UserCheck className="w-5 h-5" />
                ) : pendingDecision === 'Under Verification' ? (
                  <Clock className="w-5 h-5" />
                ) : (
                  <AlertTriangle className="w-5 h-5" />
                )}
              </div>
              <div>
                <h3
                  id="partner-review-modal-title"
                  className="font-display font-bold text-base text-[#0B1238]"
                >
                  {pendingDecision === 'Approved'
                    ? 'Confirm Partner Approval'
                    : pendingDecision === 'Under Verification'
                      ? 'Move to Under Verification'
                      : 'Confirm Partner Rejection'}
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  {pendingDecision === 'Approved'
                    ? `Approving ${selectedApplication.fullLegalName} (${selectedApplication.partnerRole}) will mark this application Approved and automatically activate their Partner account via database trigger.`
                    : pendingDecision === 'Under Verification'
                      ? `Moving ${selectedApplication.fullLegalName}'s application to Under Verification notifies the applicant that checks are actively underway.`
                      : `Rejecting ${selectedApplication.fullLegalName}'s application will record your reason, notify the applicant, and allow them to update and resubmit.`}
                </p>
              </div>
            </div>

            <FormFeedbackBanner type="error" message={modalSubmitError} />

            {pendingDecision === 'Rejected' && (
              <div className="space-y-1.5">
                <label
                  htmlFor="partner-rejection-reason"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Rejection Reason (minimum 5 characters) *
                </label>
                <textarea
                  id="partner-rejection-reason"
                  rows={3}
                  value={rejectionReason}
                  onChange={(e) => {
                    setRejectionReason(e.target.value);
                    if (rejectionError) setRejectionError(null);
                    if (modalSubmitError) setModalSubmitError(null);
                  }}
                  placeholder="Explain what needs correction (e.g. Please clarify your direct landlord mandate or residential address)..."
                  className={`w-full p-3 rounded-xl border text-xs focus:outline-none focus:border-[#0509F9] ${
                    rejectionError ? 'border-rose-400' : 'border-slate-200'
                  }`}
                />
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span>{rejectionReason.trim().length} characters</span>
                  <span>At least 5 required</span>
                </div>
                <FieldError message={rejectionError || undefined} />
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={submittingReview}
                onClick={closeDecisionModal}
                className="px-4 py-2 rounded-full border border-slate-200 text-xs font-semibold text-slate-700 hover:border-slate-300 disabled:opacity-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submittingReview}
                onClick={() => void handleConfirmReviewDecision()}
                className={`px-4 py-2 rounded-full text-xs font-semibold text-white disabled:opacity-60 cursor-pointer ${
                  pendingDecision === 'Approved'
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : pendingDecision === 'Under Verification'
                      ? 'bg-[#0509F9] hover:bg-[#0407d4]'
                      : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {submittingReview
                  ? 'Saving Decision...'
                  : pendingDecision === 'Approved'
                    ? 'Confirm Approval'
                    : pendingDecision === 'Under Verification'
                      ? 'Confirm Under Verification'
                      : 'Confirm Rejection'}
              </button>
            </div>
          </div>
        )}
      </AnimatedModal>

      {/* Confirmation Modal for Partner Identity KYC Decisions */}
      <AnimatedModal
        isOpen={Boolean(pendingKycDecision && selectedApplication)}
        onClose={closeKycDecisionModal}
        ariaLabelledBy="partner-kyc-modal-title"
        maxWidthClass="max-w-md"
      >
        {pendingKycDecision && selectedApplication && (
          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  pendingKycDecision === 'verified'
                    ? 'bg-emerald-50 text-emerald-700'
                    : pendingKycDecision === 'under_review'
                      ? 'bg-[#EEF1FF] text-[#0509F9]'
                      : pendingKycDecision === 'resubmission_required'
                        ? 'bg-amber-50 text-amber-700'
                        : 'bg-rose-50 text-rose-700'
                }`}
              >
                {pendingKycDecision === 'verified' ? (
                  <CheckCircle2 className="w-5 h-5" />
                ) : pendingKycDecision === 'under_review' ? (
                  <Clock className="w-5 h-5" />
                ) : pendingKycDecision === 'resubmission_required' ? (
                  <RefreshCw className="w-5 h-5" />
                ) : (
                  <XCircle className="w-5 h-5" />
                )}
              </div>
              <div>
                <h3
                  id="partner-kyc-modal-title"
                  className="font-display font-bold text-base text-[#0B1238]"
                >
                  {pendingKycDecision === 'verified'
                    ? 'Verify Partner Identity KYC'
                    : pendingKycDecision === 'under_review'
                      ? 'Mark Identity KYC Under Review'
                      : pendingKycDecision === 'resubmission_required'
                        ? 'Request Identity KYC Resubmission'
                        : 'Reject Partner Identity KYC'}
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  {pendingKycDecision === 'verified'
                    ? `Confirm that ${selectedApplication.fullLegalName}'s ${selectedApplication.idType} (•••• ${selectedApplication.idNumberLast4}) passes identity verification.`
                    : pendingKycDecision === 'under_review'
                      ? `Mark identity verification for ${selectedApplication.fullLegalName} as actively under review.`
                      : pendingKycDecision === 'resubmission_required'
                        ? `Request updated identity details from ${selectedApplication.fullLegalName}. This only updates KYC status and does not change the partner application status.`
                        : `Mark identity verification as rejected for ${selectedApplication.fullLegalName}. This does not automatically reject the partner application.`}
                </p>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-[#F6F7FB] border border-slate-200 text-xs flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-slate-900">
                {selectedApplication.idType}
              </span>
              <span className="font-mono font-semibold text-slate-700">
                •••• {selectedApplication.idNumberLast4}
              </span>
            </div>

            <FormFeedbackBanner type="error" message={kycModalError} />

            {(pendingKycDecision === 'rejected' ||
              pendingKycDecision === 'resubmission_required') && (
              <div className="space-y-1.5">
                <label
                  htmlFor="partner-kyc-reason"
                  className="block text-xs font-semibold text-slate-700"
                >
                  {pendingKycDecision === 'rejected'
                    ? 'KYC Rejection Reason (minimum 5 characters) *'
                    : 'Resubmission Explanation (minimum 5 characters) *'}
                </label>
                <textarea
                  id="partner-kyc-reason"
                  rows={3}
                  value={kycReason}
                  onChange={(e) => {
                    setKycReason(e.target.value);
                    if (kycReasonError) setKycReasonError(null);
                    if (kycModalError) setKycModalError(null);
                  }}
                  placeholder="Explain the identity discrepancy or what the applicant must update..."
                  className={`w-full p-3 rounded-xl border text-xs focus:outline-none focus:border-[#0509F9] ${
                    kycReasonError ? 'border-rose-400' : 'border-slate-200'
                  }`}
                />
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span>{kycReason.trim().length} characters</span>
                  <span>At least 5 required</span>
                </div>
                <FieldError message={kycReasonError || undefined} />
              </div>
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="partner-kyc-admin-notes"
                className="block text-xs font-semibold text-slate-700"
              >
                Admin Notes (optional)
              </label>
              <textarea
                id="partner-kyc-admin-notes"
                rows={2}
                value={kycAdminNotesInput}
                onChange={(e) => {
                  setKycAdminNotesInput(e.target.value);
                  if (kycModalError) setKycModalError(null);
                }}
                placeholder="Internal review notes regarding identity check..."
                className="w-full p-3 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-[#0509F9]"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={submittingKyc}
                onClick={closeKycDecisionModal}
                className="px-4 py-2 rounded-full border border-slate-200 text-xs font-semibold text-slate-700 hover:border-slate-300 disabled:opacity-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submittingKyc}
                onClick={() => void handleConfirmKycDecision()}
                className={`px-4 py-2 rounded-full text-xs font-semibold text-white disabled:opacity-60 cursor-pointer ${
                  pendingKycDecision === 'verified'
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : pendingKycDecision === 'under_review'
                      ? 'bg-[#0509F9] hover:bg-[#0407d4]'
                      : pendingKycDecision === 'resubmission_required'
                        ? 'bg-amber-600 hover:bg-amber-700'
                        : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {submittingKyc
                  ? 'Saving KYC...'
                  : pendingKycDecision === 'verified'
                    ? 'Confirm Verification'
                    : pendingKycDecision === 'under_review'
                      ? 'Confirm Under Review'
                      : pendingKycDecision === 'resubmission_required'
                        ? 'Request Resubmission'
                        : 'Confirm KYC Rejection'}
              </button>
            </div>
          </div>
        )}
      </AnimatedModal>
    </section>
  );
};
