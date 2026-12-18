import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Building2,
  CheckCircle2,
  FileSearch,
  Lock,
  Mail,
  MessageCircle,
  Phone,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useSyntonia } from '../context/SyntoniaContext';
import {
  PropertyListing,
  PropertyRequestRecord,
  PropertyRequestStatus,
} from '../types/syntonia';
import { formatNaira } from '../utils/format';
import { ImageWithFallback } from '../components/common/ImageWithFallback';
import {
  EASE_SMOOTH,
  FormFeedbackBanner,
  SPRING_TACTILE,
} from '../components/common/MotionPrimitives';
import { RequestListSkeleton } from '../components/common/Skeletons';
import { isSupabaseAuthConfigured } from '../services/authService';
import {
  fetchAdminPartnerApplications,
  PartnerApplicationRecord,
} from '../services/partnerService';
import { AdminPartnerApplicationsPanel } from '../components/admin/AdminPartnerApplicationsPanel';
import {
  adminReviewPropertyListingRpc,
  adminUpdatePropertyRequestRpc,
  fetchAdminSupabaseListings,
  fetchAdminSupabasePropertyRequests,
} from '../services/propertyService';

const STATUS_OPTIONS: Exclude<PropertyRequestStatus, 'Cancelled'>[] = [
  'New Request',
  'Sourcing in Progress',
  'Property Found',
  'Contacted',
  'Fulfilled',
  'Closed',
];

function formatBudgetRange(req: PropertyRequestRecord): string {
  const sym = req.currency === 'USD' ? '$' : req.currency === 'GBP' ? '£' : '₦';
  const fmt = (n: number) => `${sym}${Number(n || 0).toLocaleString()}`;
  const range =
    req.budgetMin && req.budgetMax
      ? `${fmt(req.budgetMin)} – ${fmt(req.budgetMax)}`
      : req.budgetMax
        ? `Up to ${fmt(req.budgetMax)}`
        : fmt(req.budgetMin);
  return `${range} / ${req.paymentPeriod}`;
}

function normalizeWhatsAppPhone(phone?: string): string {
  if (!phone) return '';
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0') && digits.length >= 10) {
    return `234${digits.slice(1)}`;
  }
  return digits;
}

export const AdminPage: React.FC = () => {
  const {
    user,
    isVerifiedAdmin,
    refreshHomeFeed,
    refreshNotifications,
    refreshPartnerApplicationStatus,
  } = useSyntonia();
  const [searchParams, setSearchParams] = useSearchParams();
  const highlightedRequestId = searchParams.get('request') || '';
  const supabaseActive = isSupabaseAuthConfigured();

  const [activeTab, setActiveTab] = useState<'applications' | 'requests' | 'listings'>(() =>
    supabaseActive ? 'applications' : 'requests'
  );
  const [partnerApplications, setPartnerApplications] = useState<PartnerApplicationRecord[]>([]);
  const [applicationsLoading, setApplicationsLoading] = useState(false);
  const [applicationsError, setApplicationsError] = useState<string | null>(null);

  const [requests, setRequests] = useState<PropertyRequestRecord[]>([]);
  const [listings, setListings] = useState<PropertyListing[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Request filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('All');

  // Per-request update form state
  const [draftStatus, setDraftStatus] = useState<Record<string, PropertyRequestStatus>>({});
  const [draftMessage, setDraftMessage] = useState<Record<string, string>>({});
  const [draftForwardId, setDraftForwardId] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);

  const isAdmin = isVerifiedAdmin;

  const loadPartnerApplications = useCallback(async () => {
    if (!isAdmin || !supabaseActive) return [];
    setApplicationsLoading(true);
    setApplicationsError(null);
    try {
      const list = await fetchAdminPartnerApplications();
      setPartnerApplications(list);
      return list;
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to load partner applications from Supabase.';
      setApplicationsError(msg);
      return [];
    } finally {
      setApplicationsLoading(false);
    }
  }, [isAdmin, supabaseActive]);

  const loadAdminData = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    setError(null);

    if (supabaseActive) {
      try {
        const [, reqRes, listRes] = await Promise.all([
          loadPartnerApplications(),
          fetchAdminSupabasePropertyRequests(),
          fetchAdminSupabaseListings(),
        ]);
        if (reqRes.error) {
          setError(reqRes.error);
        } else {
          setRequests(reqRes.requests);
        }
        if (listRes.error && !reqRes.error) {
          setError(listRes.error);
        } else if (!listRes.error) {
          setListings(listRes.listings);
        }
      } catch {
        setError('Unable to reach Syntonía Administration database.');
      } finally {
        setLoading(false);
      }
      return;
    }

    try {
      const [reqRes, listRes] = await Promise.all([
        fetch('/api/admin/property-requests', { credentials: 'include' }),
        fetch('/api/admin/listings', { credentials: 'include' }),
      ]);
      const reqData = await reqRes.json();
      const listData = await listRes.json();
      if (!reqRes.ok) {
        setError(reqData.error || 'Unable to load admin property requests.');
        return;
      }
      if (!listRes.ok) {
        setError(listData.error || 'Unable to load admin listings.');
        return;
      }
      const loadedRequests: PropertyRequestRecord[] = Array.isArray(reqData.requests)
        ? reqData.requests
        : [];
      setRequests(loadedRequests);
      setListings(Array.isArray(listData.listings) ? listData.listings : []);
    } catch {
      setError('Unable to reach Syntonía Administration API.');
    } finally {
      setLoading(false);
    }
  }, [isAdmin, supabaseActive, loadPartnerApplications]);

  useEffect(() => {
    void loadAdminData();
  }, [loadAdminData]);

  const handleUpdateRequest = async (reqRecord: PropertyRequestRecord, overrideForwardId?: string) => {
    setSavingId(reqRecord.id);
    setError(null);
    const nextStatus =
      overrideForwardId && (!draftStatus[reqRecord.id] || draftStatus[reqRecord.id] === 'New Request')
        ? 'Property Found'
        : draftStatus[reqRecord.id] || reqRecord.status;
    const forwardId = overrideForwardId || draftForwardId[reqRecord.id] || '';
    const message = (draftMessage[reqRecord.id] || '').trim();

    try {
      if (supabaseActive) {
        await adminUpdatePropertyRequestRpc({
          requestId: reqRecord.id,
          status: nextStatus,
          message: message || undefined,
          forwardResponseId: forwardId || undefined,
        });
        const refreshed = await fetchAdminSupabasePropertyRequests();
        if (!refreshed.error) {
          setRequests(refreshed.requests);
        }
        setDraftMessage((prev) => ({ ...prev, [reqRecord.id]: '' }));
        setDraftForwardId((prev) => ({ ...prev, [reqRecord.id]: '' }));
        setFeedback(
          forwardId
            ? `Forwarded match and updated ${reqRecord.referenceId} (${nextStatus}). Requester notified.`
            : `Updated ${reqRecord.referenceId} to ${nextStatus}. Requester notified.`
        );
        await refreshNotifications();
        setTimeout(() => setFeedback(null), 4000);
        return;
      }

      const res = await fetch(
        `/api/admin/property-requests/${encodeURIComponent(reqRecord.id)}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            status: nextStatus,
            message: message || undefined,
            forwardResponseId: forwardId || undefined,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Unable to update property request.');
        return;
      }
      setRequests((prev) => prev.map((r) => (r.id === reqRecord.id ? data.request : r)));
      setDraftMessage((prev) => ({ ...prev, [reqRecord.id]: '' }));
      setDraftForwardId((prev) => ({ ...prev, [reqRecord.id]: '' }));
      setFeedback(
        forwardId
          ? `Forwarded match and updated ${reqRecord.referenceId} (${nextStatus}). Requester notified.`
          : `Updated ${reqRecord.referenceId} to ${nextStatus}. Requester notified.`
      );
      await refreshNotifications();
      setTimeout(() => setFeedback(null), 4000);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Network error while updating property request.'
      );
    } finally {
      setSavingId(null);
    }
  };

  const handleRetryPartnerNotifications = async (reqId: string, refId: string) => {
    if (supabaseActive) return;
    setSavingId(reqId);
    try {
      const res = await fetch(
        `/api/admin/property-requests/${encodeURIComponent(reqId)}/retry-notifications`,
        {
          method: 'POST',
          credentials: 'include',
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Unable to retry partner notifications.');
        return;
      }
      setFeedback(
        `Notification check for ${refId}: ${data.notifiedPartnerCount} partner(s) notified, ${data.failedPartnerCount} failed.`
      );
      await loadAdminData();
      setTimeout(() => setFeedback(null), 4000);
    } catch {
      setError('Network error while retrying partner notifications.');
    } finally {
      setSavingId(null);
    }
  };

  const handleToggleListingApproval = async (
    listingId: string,
    nextStatus: 'Approved' | 'Pending Admin Review'
  ) => {
    setSavingId(listingId);
    setError(null);
    try {
      if (supabaseActive) {
        await adminReviewPropertyListingRpc(listingId, nextStatus);
        let refId = '';
        setListings((prev) =>
          prev.map((l) => {
            if (l.id !== listingId) return l;
            refId = l.referenceId;
            return {
              ...l,
              approvalStatus: nextStatus,
              verifiedBySyntonia: nextStatus === 'Approved',
            };
          })
        );
        await refreshHomeFeed().catch(() => {});
        setFeedback(`Listing ${refId || listingId} set to ${nextStatus}.`);
        setTimeout(() => setFeedback(null), 3500);
        return;
      }

      const res = await fetch(`/api/admin/listings/${encodeURIComponent(listingId)}/approve`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ approvalStatus: nextStatus }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Unable to update listing approval.');
        return;
      }
      setListings((prev) => prev.map((l) => (l.id === listingId ? data.listing : l)));
      await refreshHomeFeed().catch(() => {});
      setFeedback(`Listing ${data.listing.referenceId} set to ${data.listing.approvalStatus}.`);
      setTimeout(() => setFeedback(null), 3500);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Network error while updating listing approval.'
      );
    } finally {
      setSavingId(null);
    }
  };

  // Strict UI + Backend 403 Access Guard for non-admin users
  if (!isAdmin || (error && error.toLowerCase().includes('forbidden'))) {
    return (
      <div className="max-w-xl mx-auto bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 text-center space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
          <Lock className="w-7 h-7" />
        </div>
        <div className="space-y-1.5">
          <p className="text-xs font-mono font-semibold text-rose-600 uppercase tracking-wider">
            403 Forbidden · Authorised Syntonía Administration Required
          </p>
          <h1 className="font-display font-bold text-xl sm:text-2xl text-[#0B1238]">
            Administration Dashboard Is Restricted
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Your signed-in account ({user.email}) does not hold Syntonía Administration privileges. Only authorised operations staff can view requester contact details, partner submissions, and listing approvals.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <Link
            to="/profile"
            className="w-full sm:w-auto px-6 py-2.5 rounded-full bg-[#0509F9] text-white text-sm font-semibold hover:bg-[#0407d4] transition-colors"
          >
            Go to Profile Settings
          </Link>
          <Link
            to="/"
            className="w-full sm:w-auto px-6 py-2.5 rounded-full border border-slate-200 text-slate-700 text-sm font-semibold hover:border-slate-300"
          >
            Back to Home
          </Link>
        </div>
      </div>
    );
  }

  const filteredRequests = requests.filter((r) => {
    if (statusFilter !== 'All' && r.status !== statusFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      const hay = [
        r.referenceId,
        r.requesterName,
        r.requesterUsername,
        r.propertyType,
        r.preferredState,
        r.preferredCity,
        r.preferredArea,
        r.additionalRequirements,
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const pendingListingsCount = listings.filter(
    (l) => l.approvalStatus === 'Pending Admin Review'
  ).length;
  const openRequestsCount = requests.filter(
    (r) => r.status !== 'Closed' && r.status !== 'Cancelled' && r.status !== 'Fulfilled'
  ).length;
  const pendingApplicationsCount = partnerApplications.filter(
    (a) => a.status === 'Pending Review'
  ).length;

  return (
    <div className="space-y-5 sm:space-y-6">
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#EEF1FF] text-[#0509F9] text-[11px] font-semibold">
              <ShieldCheck className="w-3.5 h-3.5" />
              Syntonía Administration
            </span>
            <span className="text-xs text-slate-500">{user.fullName}</span>
          </div>
          <h1 className="font-display font-bold text-2xl sm:text-3xl text-[#0B1238] mt-1.5">
            Operations & Property Request Desk
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            Manage incoming property requests, review partner matches, contact requesters, and approve partner listings.
          </p>
        </div>

        <motion.button
          type="button"
          whileTap={{ scale: 0.96 }}
          transition={SPRING_TACTILE}
          onClick={() => void loadAdminData()}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-slate-200 text-xs font-semibold text-slate-700 hover:border-[#0509F9] hover:text-[#0509F9] cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading || applicationsLoading ? 'animate-spin' : ''}`} />
          <span>Refresh Queue</span>
        </motion.button>
      </section>

      <FormFeedbackBanner type="success" message={feedback} />
      <FormFeedbackBanner type="error" message={error} />

      {/* Summary Cards (Requests & Listings overview when not on Partner Applications tab) */}
      {activeTab !== 'applications' && (
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-4">
            <p className="text-xs text-slate-500">Total Requests</p>
            <p className="font-display font-bold text-xl text-[#0B1238] mt-1 tabular-nums">
              {requests.length}
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-4">
            <p className="text-xs text-slate-500">Active Sourcing</p>
            <p className="font-display font-bold text-xl text-[#0509F9] mt-1 tabular-nums">
              {openRequestsCount}
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-4">
            <p className="text-xs text-slate-500">Partner Matches Received</p>
            <p className="font-display font-bold text-xl text-emerald-700 mt-1 tabular-nums">
              {requests.reduce((acc, r) => acc + (r.partnerResponses?.length || 0), 0)}
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-4">
            <p className="text-xs text-slate-500">Listings Awaiting Approval</p>
            <p className="font-display font-bold text-xl text-amber-700 mt-1 tabular-nums">
              {pendingListingsCount}
            </p>
          </div>
        </section>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          {
            id: 'applications' as const,
            label: supabaseActive
              ? `Partner Applications (${partnerApplications.length}${
                  pendingApplicationsCount > 0 ? ` · ${pendingApplicationsCount} pending` : ''
                })`
              : 'Partner Applications',
            icon: UserCheck,
          },
          {
            id: 'requests' as const,
            label: `Property Requests (${requests.length})`,
            icon: FileSearch,
          },
          {
            id: 'listings' as const,
            label: `Partner Listings Review (${listings.length})`,
            icon: Building2,
          },
        ].map((tab) => {
          const Icon = tab.icon;
          const isSelected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`relative inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
                isSelected
                  ? 'text-white'
                  : 'bg-white border border-slate-200 text-slate-700 hover:border-slate-300'
              }`}
            >
              {isSelected && (
                <motion.span
                  layoutId="admin-tab"
                  transition={SPRING_TACTILE}
                  className="absolute inset-0 rounded-full bg-[#0509F9]"
                />
              )}
              <Icon className="relative z-10 w-3.5 h-3.5" />
              <span className="relative z-10">{tab.label}</span>
            </button>
          );
        })}
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.16, ease: EASE_SMOOTH }}
        >
      {activeTab === 'applications' ? (
        <AdminPartnerApplicationsPanel
          applications={partnerApplications}
          loading={applicationsLoading}
          error={applicationsError}
          supabaseActive={supabaseActive}
          currentUserId={user.id}
          onRefreshQueue={loadPartnerApplications}
          onUpdateApplicationInState={(updated) => {
            setPartnerApplications((prev) =>
              prev.map((item) => (item.id === updated.id ? updated : item))
            );
          }}
          onSyncOwnPartnerStatus={refreshPartnerApplicationStatus}
        />
      ) : activeTab === 'requests' ? (
        <section className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by reference, requester, state, area, or requirement..."
                className="w-full h-9 pl-9 pr-3 rounded-xl bg-[#F6F7FB] border border-slate-200 text-xs focus:outline-none focus:border-[#0509F9]"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by status"
              className="h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
            >
              <option value="All">All Statuses</option>
              {STATUS_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
              <option value="Cancelled">Cancelled</option>
            </select>
            {highlightedRequestId && (
              <button
                type="button"
                onClick={() => {
                  const next = new URLSearchParams(searchParams);
                  next.delete('request');
                  setSearchParams(next, { replace: true });
                }}
                className="px-3 py-1.5 rounded-full bg-slate-100 text-[11px] font-semibold text-slate-700 cursor-pointer"
              >
                Clear Highlight
              </button>
            )}
          </div>

          {loading && requests.length === 0 ? (
            <RequestListSkeleton count={3} />
          ) : filteredRequests.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
              No property requests match the current filter.
            </div>
          ) : (
            <div className="space-y-4">
              {filteredRequests.map((reqItem, idx) => {
                const isHighlighted = highlightedRequestId === reqItem.id;
                const waDigits = normalizeWhatsAppPhone(reqItem.requesterPhone);
                const responses = reqItem.partnerResponses || [];
                const currentStatusValue = draftStatus[reqItem.id] || reqItem.status;

                return (
                  <motion.article
                    key={reqItem.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2, delay: Math.min(idx * 0.03, 0.18), ease: EASE_SMOOTH }}
                    className={`bg-white rounded-2xl p-4 sm:p-6 space-y-4 border ${
                      isHighlighted
                        ? 'border-[#0509F9] ring-2 ring-[#0509F9]/15'
                        : 'border-slate-200'
                    }`}
                  >
                    {/* Header */}
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-[#0509F9]">
                            {reqItem.referenceId}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-semibold">
                            {reqItem.propertyType}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full bg-[#EEF1FF] text-[#0509F9] text-[11px] font-semibold">
                            {reqItem.status}
                          </span>
                        </div>
                        <h2 className="font-display font-bold text-base sm:text-lg text-[#0B1238]">
                          {reqItem.propertyType} in {reqItem.preferredArea}, {reqItem.preferredCity},{' '}
                          {reqItem.preferredState}
                        </h2>
                        {reqItem.preferredStreetsOrLandmarks && (
                          <p className="text-xs text-slate-500">
                            Landmarks: {reqItem.preferredStreetsOrLandmarks}
                          </p>
                        )}
                      </div>

                      <div className="text-left sm:text-right">
                        <p className="font-display font-bold text-base text-[#0B1238] tabular-nums">
                          {formatBudgetRange(reqItem)}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Created {reqItem.createdAt} · Updated {reqItem.updatedAt}
                        </p>
                        {!supabaseActive && (
                          <div className="mt-1 flex flex-wrap sm:justify-end items-center gap-2 text-[11px]">
                            <span className="text-slate-600">
                              Notified <strong>{reqItem.notifiedPartnerCount ?? 0}</strong> partner(s)
                            </span>
                            <button
                              type="button"
                              disabled={savingId === reqItem.id}
                              onClick={() =>
                                handleRetryPartnerNotifications(reqItem.id, reqItem.referenceId)
                              }
                              className="text-[#0509F9] font-semibold hover:underline cursor-pointer"
                            >
                              Retry / Sync Partners
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Authorized Requester Contact Card + Requirements */}
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                      <div className="lg:col-span-5 p-3.5 rounded-xl bg-[#F6F7FB] border border-slate-200 space-y-2 text-xs">
                        <p className="font-semibold text-[#0B1238] uppercase tracking-wider text-[10px]">
                          Authorised Requester Contact Details
                        </p>
                        <p className="font-semibold text-slate-900">
                          {reqItem.requesterName}{' '}
                          <span className="font-normal text-slate-500">
                            (@{reqItem.requesterUsername})
                          </span>
                        </p>
                        <p className="text-slate-700 flex items-center gap-1.5">
                          <Mail className="w-3.5 h-3.5 text-[#0509F9]" />
                          <span>{reqItem.requesterEmail || 'No email recorded'}</span>
                        </p>
                        <p className="text-slate-700 flex items-center gap-1.5">
                          <Phone className="w-3.5 h-3.5 text-[#0509F9]" />
                          <span>{reqItem.requesterPhone || 'Not provided'}</span>
                        </p>
                        <p className="text-slate-600">
                          Preferred Channel:{' '}
                          <strong className="text-slate-900">
                            {reqItem.preferredContactMethod || 'Through my Syntonía account'}
                          </strong>
                        </p>

                        <div className="flex flex-wrap gap-2 pt-1">
                          {reqItem.requesterPhone &&
                            reqItem.requesterPhone !== 'Not provided' && (
                              <a
                                href={`tel:${reqItem.requesterPhone}`}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white border border-slate-200 text-slate-800 font-semibold hover:border-[#0509F9]"
                              >
                                <Phone className="w-3 h-3" />
                                <span>Call</span>
                              </a>
                            )}
                          {waDigits && (
                            <a
                              href={`https://wa.me/${waDigits}?text=${encodeURIComponent(
                                `Hello ${reqItem.requesterName}, regarding your Syntonía Property Request ${reqItem.referenceId}.`
                              )}`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-emerald-600 text-white font-semibold hover:bg-emerald-700"
                            >
                              <MessageCircle className="w-3 h-3" />
                              <span>WhatsApp</span>
                            </a>
                          )}
                        </div>
                      </div>

                      <div className="lg:col-span-7 p-3.5 rounded-xl bg-white border border-slate-200 space-y-2 text-xs">
                        <p className="font-semibold text-[#0B1238] uppercase tracking-wider text-[10px]">
                          Requirements & Specifications
                        </p>
                        <p className="text-slate-700 leading-relaxed">
                          {reqItem.additionalRequirements}
                        </p>
                        <div className="flex flex-wrap gap-1.5 pt-1 text-[11px] text-slate-600">
                          {typeof reqItem.specifications?.bedrooms === 'number' && (
                            <span className="px-2 py-0.5 rounded bg-slate-100">
                              {reqItem.specifications.bedrooms} Bed(s)
                            </span>
                          )}
                          {typeof reqItem.specifications?.bathrooms === 'number' && (
                            <span className="px-2 py-0.5 rounded bg-slate-100">
                              {reqItem.specifications.bathrooms} Bath(s)
                            </span>
                          )}
                          {reqItem.specifications?.furnishing && (
                            <span className="px-2 py-0.5 rounded bg-slate-100">
                              {reqItem.specifications.furnishing}
                            </span>
                          )}
                          {reqItem.specifications?.preferredSize && (
                            <span className="px-2 py-0.5 rounded bg-slate-100">
                              Size: {reqItem.specifications.preferredSize}
                            </span>
                          )}
                          {reqItem.specifications?.facilities?.map((f) => (
                            <span key={f} className="px-2 py-0.5 rounded bg-slate-100">
                              {f}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Partner Responses */}
                    <div className="space-y-2">
                      <p className="text-xs font-bold text-[#0B1238]">
                        Partner Responses ({responses.length})
                      </p>
                      {responses.length === 0 ? (
                        <p className="text-xs text-slate-500">
                          No partner matches submitted yet.
                        </p>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {responses.map((resp) => (
                            <div
                              key={resp.id}
                              className="p-3.5 rounded-xl border border-slate-200 bg-[#F6F7FB]/60 space-y-2 text-xs"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <p className="font-semibold text-slate-900">
                                    {resp.propertyTitle}
                                  </p>
                                  <p className="text-[11px] text-slate-500">
                                    By {resp.partnerName} ({resp.partnerRole}) · {resp.neighbourhood},{' '}
                                    {resp.state}
                                  </p>
                                </div>
                                <span className="font-display font-bold text-[#0B1238] tabular-nums shrink-0">
                                  {formatNaira(resp.priceNaira)}
                                </span>
                              </div>
                              <p className="text-slate-600 line-clamp-2">{resp.description}</p>
                              {resp.notesToAdmin && (
                                <p className="text-[11px] text-slate-500 italic">
                                  Note: {resp.notesToAdmin}
                                </p>
                              )}
                              <div className="flex items-center justify-between gap-2 pt-1">
                                <span className="text-[11px] font-mono text-slate-500">
                                  {resp.existingListingRef || 'New Partner Property'}
                                </span>
                                {resp.forwardedToRequester ? (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    Forwarded to Requester
                                  </span>
                                ) : (
                                  <motion.button
                                    type="button"
                                    whileTap={{ scale: 0.96 }}
                                    transition={SPRING_TACTILE}
                                    disabled={savingId === reqItem.id}
                                    onClick={() => handleUpdateRequest(reqItem, resp.id)}
                                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#0509F9] text-white text-[11px] font-semibold hover:bg-[#0407d4] cursor-pointer"
                                  >
                                    <Send className="w-3 h-3" />
                                    <span>Forward Match</span>
                                  </motion.button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Update Status & Send Update to Requester */}
                    {reqItem.status !== 'Cancelled' && (
                      <div className="pt-3 border-t border-slate-100 grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end text-xs">
                        <div className="md:col-span-3">
                          <label className="block font-semibold text-slate-600 mb-1">
                            Request Status
                          </label>
                          <select
                            value={currentStatusValue}
                            onChange={(e) =>
                              setDraftStatus((prev) => ({
                                ...prev,
                                [reqItem.id]: e.target.value as PropertyRequestStatus,
                              }))
                            }
                            className="w-full h-9 px-2.5 rounded-xl border border-slate-200 bg-white font-semibold"
                          >
                            {STATUS_OPTIONS.map((s) => (
                              <option key={s} value={s}>
                                {s}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="md:col-span-6">
                          <label className="block font-semibold text-slate-600 mb-1">
                            Update Note for Requester
                          </label>
                          <input
                            type="text"
                            value={draftMessage[reqItem.id] || ''}
                            onChange={(e) =>
                              setDraftMessage((prev) => ({
                                ...prev,
                                [reqItem.id]: e.target.value,
                              }))
                            }
                            placeholder="e.g. Verified 2 options matching your budget. Ready for inspection..."
                            className="w-full h-9 px-3 rounded-xl border border-slate-200"
                          />
                        </div>

                        <div className="md:col-span-3">
                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.97 }}
                            transition={SPRING_TACTILE}
                            disabled={savingId === reqItem.id}
                            onClick={() => handleUpdateRequest(reqItem)}
                            className="w-full h-9 px-4 rounded-full bg-[#0B1238] text-white font-semibold hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
                          >
                            {savingId === reqItem.id ? 'Updating...' : 'Save & Notify User'}
                          </motion.button>
                        </div>
                      </div>
                    )}
                  </motion.article>
                );
              })}
            </div>
          )}
        </section>
      ) : (
        loading && listings.length === 0 ? (
          <RequestListSkeleton count={3} />
        ) : listings.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
            No partner listings in review right now.
          </div>
        ) : (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {listings.map((listing, idx) => (
            <motion.article
              key={listing.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, delay: Math.min(idx * 0.03, 0.18), ease: EASE_SMOOTH }}
              className="bg-white border border-slate-200 rounded-2xl p-4 flex gap-3.5 items-start"
            >
              <div className="w-24 h-24 rounded-xl overflow-hidden bg-slate-100 shrink-0">
                <ImageWithFallback
                  src={listing.images[0]?.url}
                  alt={listing.title}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="min-w-0 flex-1 space-y-1.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono font-bold text-[#0509F9]">
                    {listing.referenceId}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                      listing.approvalStatus === 'Approved'
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-amber-50 text-amber-800'
                    }`}
                  >
                    {listing.approvalStatus}
                  </span>
                </div>
                <h2 className="font-display font-bold text-sm text-[#0B1238] line-clamp-1">
                  {listing.title}
                </h2>
                <p className="text-slate-500">
                  {listing.neighbourhood}, {listing.city}, {listing.state} ·{' '}
                  <strong className="text-slate-800">
                    {formatNaira(listing.priceNaira)} {listing.duration}
                  </strong>
                </p>
                <div className="pt-1 flex items-center gap-2">
                  {listing.approvalStatus === 'Pending Admin Review' ? (
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.96 }}
                      transition={SPRING_TACTILE}
                      disabled={savingId === listing.id}
                      onClick={() => handleToggleListingApproval(listing.id, 'Approved')}
                      className="px-3.5 py-1.5 rounded-full bg-[#0509F9] text-white font-semibold hover:bg-[#0407d4] cursor-pointer"
                    >
                      Approve Listing
                    </motion.button>
                  ) : (
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.96 }}
                      transition={SPRING_TACTILE}
                      disabled={savingId === listing.id}
                      onClick={() =>
                        handleToggleListingApproval(listing.id, 'Pending Admin Review')
                      }
                      className="px-3.5 py-1.5 rounded-full border border-slate-200 text-slate-700 font-semibold hover:border-amber-500 cursor-pointer"
                    >
                      Set Pending
                    </motion.button>
                  )}
                </div>
              </div>
            </motion.article>
          ))}
        </section>
        )
      )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
};
