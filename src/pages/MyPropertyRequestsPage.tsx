import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  Building2,
  ClipboardList,
  Clock,
  FilePlus2,
  MapPin,
  XCircle,
} from 'lucide-react';
import { useSyntonia } from '../context/SyntoniaContext';
import { PropertyRequestStatus } from '../types/syntonia';
import { PropertyRequestModal } from '../components/properties/PropertyRequestModal';
import {
  EASE_SMOOTH,
  FormFeedbackBanner,
  SPRING_TACTILE,
} from '../components/common/MotionPrimitives';
import { RequestListSkeleton } from '../components/common/Skeletons';

function statusBadgeStyle(status: PropertyRequestStatus): string {
  switch (status) {
    case 'Property Found':
    case 'Fulfilled':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'Sourcing in Progress':
    case 'Contacted':
      return 'bg-[#EEF1FF] text-[#0509F9] border-[#0509F9]/20';
    case 'Cancelled':
    case 'Closed':
      return 'bg-slate-100 text-slate-600 border-slate-200';
    default:
      return 'bg-amber-50 text-amber-800 border-amber-200';
  }
}

export const MyPropertyRequestsPage: React.FC = () => {
  const {
    myPropertyRequests,
    myPropertyRequestsLoading,
    fetchMyPropertyRequests,
    cancelPropertyRequest,
  } = useSyntonia();

  const [showRequestModal, setShowRequestModal] = useState(false);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    void fetchMyPropertyRequests();
  }, [fetchMyPropertyRequests]);

  const handleCancel = async (requestId: string, refId: string) => {
    setCancellingId(requestId);
    try {
      await cancelPropertyRequest(requestId);
      setFeedback(`Request ${refId} has been cancelled.`);
      setTimeout(() => setFeedback(null), 3500);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to cancel request.');
    } finally {
      setCancellingId(null);
    }
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-bold text-2xl text-[#0B1238] flex items-center gap-2">
            <ClipboardList className="w-5 h-5 text-[#0509F9]" />
            <span>My Property Requests</span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Track sourcing progress, view updates from Syntonía Administration, and manage open requests.
          </p>
        </div>

        <motion.button
          type="button"
          whileTap={{ scale: 0.96 }}
          transition={SPRING_TACTILE}
          onClick={() => setShowRequestModal(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[#0509F9] text-white text-xs sm:text-sm font-semibold hover:bg-[#0407d4] transition-colors cursor-pointer"
        >
          <FilePlus2 className="w-4 h-4" />
          <span>New Property Request</span>
        </motion.button>
      </div>

      <FormFeedbackBanner type="success" message={feedback} />

      {myPropertyRequestsLoading && myPropertyRequests.length === 0 ? (
        <RequestListSkeleton count={3} />
      ) : myPropertyRequests.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 sm:p-10 text-center space-y-3">
          <Building2 className="w-9 h-9 text-slate-300 mx-auto" />
          <h2 className="font-display font-semibold text-base text-slate-900">
            No property requests submitted yet
          </h2>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Let Syntonía know your budget, preferred location, and requirements so our team and verified partners can find matching spaces.
          </p>
          <button
            type="button"
            onClick={() => setShowRequestModal(true)}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#0509F9] text-white text-xs font-semibold cursor-pointer"
          >
            <FilePlus2 className="w-4 h-4" />
            <span>Request a Property</span>
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {myPropertyRequests.map((req, idx) => {
            const sym = req.currency === 'USD' ? '$' : req.currency === 'GBP' ? '£' : '₦';
            const canCancel =
              req.status !== 'Fulfilled' &&
              req.status !== 'Closed' &&
              req.status !== 'Cancelled';

            return (
              <motion.article
                key={req.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.2,
                  delay: Math.min(idx * 0.03, 0.14),
                  ease: EASE_SMOOTH,
                }}
                className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3.5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-[#0509F9]">
                        {req.referenceId}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${statusBadgeStyle(
                          req.status
                        )}`}
                      >
                        {req.status}
                      </span>
                    </div>
                    <h2 className="font-display font-bold text-base text-[#0B1238] mt-1">
                      {req.propertyType} in {req.preferredArea}, {req.preferredCity}
                    </h2>
                    <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                      <MapPin className="w-3.5 h-3.5 text-[#0509F9]" />
                      <span>
                        {req.preferredState}
                        {req.preferredStreetsOrLandmarks
                          ? ` · Near ${req.preferredStreetsOrLandmarks}`
                          : ''}
                      </span>
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="font-display font-bold text-sm text-[#0B1238] tabular-nums">
                      {req.budgetMin ? `${sym}${req.budgetMin.toLocaleString()} – ` : 'Up to '}
                      {sym}
                      {req.budgetMax.toLocaleString()}
                    </p>
                    <p className="text-[11px] text-slate-500 capitalize">
                      {req.paymentPeriod} · Submitted {req.createdAt}
                    </p>
                  </div>
                </div>

                <p className="text-xs sm:text-sm text-slate-700 leading-relaxed bg-[#F6F7FB] rounded-xl p-3">
                  {req.additionalRequirements}
                </p>

                {req.updates && req.updates.length > 0 && (
                  <div className="space-y-2 border-t border-slate-100 pt-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-[#0509F9]" />
                      <span>Status Updates & Suggestions</span>
                    </p>
                    <div className="space-y-2">
                      {req.updates.map((upd) => (
                        <div
                          key={upd.id}
                          className="text-xs bg-slate-50 border border-slate-100 rounded-xl p-3 space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                            <span className="font-semibold text-slate-700">
                              {upd.authorLabel}
                            </span>
                            <span>{upd.date}</span>
                          </div>
                          <p className="text-slate-700">{upd.message}</p>
                          {upd.forwardedListingTitle && (
                            <div className="mt-1.5 p-2.5 rounded-lg bg-[#EEF1FF] border border-[#0509F9]/20 text-[#0B1238]">
                              <p className="font-semibold">
                                Suggested Match: {upd.forwardedListingTitle}
                                {upd.forwardedListingRef ? ` (${upd.forwardedListingRef})` : ''}
                              </p>
                              <p className="text-[11px] text-slate-600 mt-0.5">
                                {upd.forwardedListingLocation}
                                {upd.forwardedListingPriceNaira
                                  ? ` · ₦${upd.forwardedListingPriceNaira.toLocaleString()}`
                                  : ''}
                              </p>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {canCancel && (
                  <div className="flex justify-end pt-1">
                    <button
                      type="button"
                      disabled={cancellingId === req.id}
                      onClick={() => void handleCancel(req.id, req.referenceId)}
                      className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full border border-slate-200 text-xs font-semibold text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>
                        {cancellingId === req.id ? 'Cancelling...' : 'Cancel Request'}
                      </span>
                    </button>
                  </div>
                )}
              </motion.article>
            );
          })}
        </div>
      )}

      <PropertyRequestModal
        isOpen={showRequestModal}
        onClose={() => {
          setShowRequestModal(false);
          void fetchMyPropertyRequests();
        }}
      />
    </div>
  );
};
