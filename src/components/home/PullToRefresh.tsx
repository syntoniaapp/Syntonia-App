import React, { useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowDown, CheckCircle2, Loader2, RefreshCw } from 'lucide-react';
import { DURATION_FAST, EASE_SMOOTH } from '../common/MotionPrimitives';

interface PullToRefreshProps {
  onRefresh: () => Promise<{
    hasNewContent: boolean;
    newPropertiesCount: number;
    newPostsCount: number;
    updatedCount: number;
  }>;
  children: React.ReactNode;
}

const PULL_THRESHOLD = 68;
const MAX_PULL = 110;

export const PullToRefresh: React.FC<PullToRefreshProps> = ({ onRefresh, children }) => {
  const [pullDistance, setPullDistance] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const prefersReduced = useReducedMotion();

  const startYRef = useRef<number | null>(null);
  const isTrackingRef = useRef(false);
  const refreshingRef = useRef(false);
  const feedbackTimerRef = useRef<number | null>(null);

  const showFeedback = (msg: string, isError = false) => {
    if (feedbackTimerRef.current) {
      window.clearTimeout(feedbackTimerRef.current);
    }
    if (isError) {
      setErrorMessage(msg);
      setStatusMessage(null);
    } else {
      setStatusMessage(msg);
      setErrorMessage(null);
    }
    feedbackTimerRef.current = window.setTimeout(() => {
      setStatusMessage(null);
      setErrorMessage(null);
    }, 3200);
  };

  const triggerRefresh = async () => {
    if (refreshingRef.current) return;
    refreshingRef.current = true;
    setIsRefreshing(true);
    setErrorMessage(null);

    try {
      const result = await onRefresh();
      if (!result.hasNewContent) {
        showFeedback("You're all caught up.");
      } else {
        const parts: string[] = [];
        if (result.newPropertiesCount > 0) {
          parts.push(
            `${result.newPropertiesCount} new ${
              result.newPropertiesCount === 1 ? 'property' : 'properties'
            }`
          );
        }
        if (result.newPostsCount > 0) {
          parts.push(
            `${result.newPostsCount} new ${result.newPostsCount === 1 ? 'post' : 'posts'}`
          );
        }
        if (parts.length === 0 && result.updatedCount > 0) {
          parts.push('Listings & engagement updated');
        }
        showFeedback(`Updated · ${parts.join(' · ')}`);
      }
    } catch (err) {
      showFeedback(
        err instanceof Error ? err.message : 'Unable to refresh feed. Please try again.',
        true
      );
    } finally {
      refreshingRef.current = false;
      setIsRefreshing(false);
      setPullDistance(0);
    }
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (refreshingRef.current) return;
    if (window.scrollY <= 2 && e.touches.length === 1) {
      startYRef.current = e.touches[0].clientY;
      isTrackingRef.current = true;
    } else {
      startYRef.current = null;
      isTrackingRef.current = false;
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!isTrackingRef.current || startYRef.current === null || refreshingRef.current) return;
    if (window.scrollY > 2) {
      isTrackingRef.current = false;
      setPullDistance(0);
      return;
    }
    const deltaY = e.touches[0].clientY - startYRef.current;
    if (deltaY > 6) {
      const damped = Math.min(MAX_PULL, Math.round((deltaY - 6) * 0.55));
      setPullDistance(damped);
    } else {
      setPullDistance(0);
    }
  };

  const handleTouchEnd = () => {
    if (!isTrackingRef.current) return;
    isTrackingRef.current = false;
    startYRef.current = null;

    if (pullDistance >= PULL_THRESHOLD && !refreshingRef.current) {
      setPullDistance(52);
      void triggerRefresh();
    } else {
      setPullDistance(0);
    }
  };

  const readyToRelease = pullDistance >= PULL_THRESHOLD;
  const pullProgress = Math.min(1, pullDistance / PULL_THRESHOLD);
  const arrowRotation = readyToRelease ? 180 : Math.round(pullProgress * 150);

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
      className="relative"
    >
      {/* Pull-down indicator with spring expansion */}
      <AnimatePresence>
        {(pullDistance > 0 || isRefreshing) && (
          <motion.div
            initial={prefersReduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
            animate={{
              opacity: 1,
              height: isRefreshing ? 48 : pullDistance,
            }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
            transition={{ duration: 0.18, ease: EASE_SMOOTH }}
            className="flex items-center justify-center overflow-hidden"
            aria-live="polite"
          >
            <motion.div
              animate={{ scale: readyToRelease || isRefreshing ? 1 : 0.94 + pullProgress * 0.06 }}
              transition={{ duration: 0.12 }}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-slate-200 shadow-xs text-xs font-semibold text-[#0509F9]"
            >
              {isRefreshing ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Refreshing Syntonía...</span>
                </>
              ) : (
                <>
                  <motion.span
                    animate={{ rotate: arrowRotation }}
                    transition={{ duration: 0.14 }}
                    className="inline-flex"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </motion.span>
                  <span>{readyToRelease ? 'Release to refresh' : 'Pull down to refresh'}</span>
                </>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Subtle status / completion toast */}
      <AnimatePresence>
        {(statusMessage || errorMessage) && (
          <motion.div
            initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.96 }}
            animate={prefersReduced ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.97 }}
            transition={{ duration: DURATION_FAST, ease: EASE_SMOOTH }}
            className="mb-3 flex justify-center"
            aria-live="polite"
          >
            <div
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold border shadow-xs ${
                errorMessage
                  ? 'bg-rose-50 border-rose-200 text-rose-800'
                  : 'bg-white border-slate-200 text-slate-700'
              }`}
            >
              {!errorMessage && <CheckCircle2 className="w-3.5 h-3.5 text-[#0509F9]" />}
              <span>{errorMessage || statusMessage}</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Subtle Desktop Refresh Bar */}
      <div className="hidden lg:flex justify-end mb-2">
        <motion.button
          type="button"
          whileTap={{ scale: 0.96 }}
          onClick={() => void triggerRefresh()}
          disabled={isRefreshing}
          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-slate-200 text-[11px] font-semibold text-slate-600 hover:border-[#0509F9] hover:text-[#0509F9] transition-colors cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`w-3 h-3 ${isRefreshing ? 'animate-spin text-[#0509F9]' : ''}`} />
          <span>{isRefreshing ? 'Refreshing...' : 'Refresh Feed'}</span>
        </motion.button>
      </div>

      <motion.div
        animate={{ opacity: isRefreshing ? 0.85 : 1 }}
        transition={{ duration: 0.16 }}
      >
        {children}
      </motion.div>
    </div>
  );
};
