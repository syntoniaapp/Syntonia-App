import React, { useEffect, useRef } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ChevronLeft, ChevronRight, Play, X } from 'lucide-react';
import { useMediaViewer } from '../../context/MediaViewerContext';
import { ImageWithFallback } from './ImageWithFallback';
import { DURATION_FAST, EASE_SMOOTH } from './MotionPrimitives';

export const MediaLightbox: React.FC = () => {
  const { state, closeMediaViewer, setMediaViewerIndex } = useMediaViewer();
  const prefersReduced = useReducedMotion();
  const touchStartXRef = useRef<number | null>(null);

  const { isOpen, items, activeIndex } = state;
  const current = items[activeIndex];
  const hasMultiple = items.length > 1;

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeMediaViewer();
      } else if (e.key === 'ArrowRight' && hasMultiple) {
        setMediaViewerIndex(activeIndex + 1);
      } else if (e.key === 'ArrowLeft' && hasMultiple) {
        setMediaViewerIndex(activeIndex - 1);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [activeIndex, closeMediaViewer, hasMultiple, isOpen, setMediaViewerIndex]);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (!hasMultiple || e.touches.length !== 1) return;
    touchStartXRef.current = e.touches[0].clientX;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartXRef.current === null || !hasMultiple) return;
    const deltaX = e.changedTouches[0].clientX - touchStartXRef.current;
    touchStartXRef.current = null;
    if (Math.abs(deltaX) > 45) {
      if (deltaX < 0) setMediaViewerIndex(activeIndex + 1);
      else setMediaViewerIndex(activeIndex - 1);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && current && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={current.title || current.caption || 'Media viewer'}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: DURATION_FAST, ease: 'easeOut' }}
          className="fixed inset-0 z-[70] bg-slate-950/92 backdrop-blur-sm flex flex-col justify-between p-3 sm:p-6"
          onClick={closeMediaViewer}
        >
          {/* Top Bar */}
          <div
            className="flex items-center justify-between gap-3 text-white z-10"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="min-w-0">
              {current.title && (
                <p className="font-display font-semibold text-sm sm:text-base truncate">
                  {current.title}
                </p>
              )}
              {current.caption && (
                <p className="text-xs text-slate-300 truncate">{current.caption}</p>
              )}
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              {hasMultiple && (
                <span className="px-2.5 py-1 rounded-full bg-white/10 text-xs font-mono tabular-nums text-white">
                  {activeIndex + 1} / {items.length}
                </span>
              )}
              <button
                type="button"
                onClick={closeMediaViewer}
                aria-label="Close full-screen viewer"
                className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Stage */}
          <div
            className="flex-1 flex items-center justify-center relative min-h-0 my-3"
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
            onClick={(e) => e.stopPropagation()}
          >
            <AnimatePresence mode="wait">
              <motion.div
                key={`${activeIndex}-${current.url || current.svgVariant || 'clip'}`}
                initial={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.95 }}
                animate={prefersReduced ? { opacity: 1 } : { opacity: 1, scale: 1 }}
                exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
                transition={{ duration: 0.2, ease: EASE_SMOOTH }}
                className="max-w-5xl max-h-full w-full flex items-center justify-center"
              >
                {current.type === 'video' ? (
                  current.url ? (
                    <video
                      src={current.url}
                      controls
                      autoPlay
                      playsInline
                      className="max-h-[75vh] max-w-full rounded-2xl bg-black shadow-2xl border border-white/10"
                    />
                  ) : (
                    <div className="w-full max-w-2xl aspect-video rounded-2xl bg-gradient-to-br from-[#0B1238] via-[#101C6B] to-[#0509F9] border border-white/15 flex flex-col items-center justify-center p-6 text-center text-white space-y-3 shadow-2xl">
                      <div className="w-16 h-16 rounded-full bg-white/15 border border-white/25 flex items-center justify-center">
                        <Play className="w-7 h-7 fill-white ml-0.5" />
                      </div>
                      <div>
                        <p className="font-display font-bold text-lg">
                          {current.title || 'Community Video Clip'}
                        </p>
                        <p className="text-xs text-blue-100 mt-1">
                          {current.caption || 'Video preview clip'}{' '}
                          {current.duration ? `· ${current.duration}` : ''}
                        </p>
                      </div>
                    </div>
                  )
                ) : (
                  <ImageWithFallback
                    src={current.url}
                    svgVariant={current.svgVariant}
                    caption={current.caption}
                    alt={current.caption || current.title || 'Media preview'}
                    className="max-h-[76vh] max-w-full w-auto object-contain rounded-2xl shadow-2xl select-none"
                  />
                )}
              </motion.div>
            </AnimatePresence>

            {hasMultiple && (
              <>
                <button
                  type="button"
                  onClick={() => setMediaViewerIndex(activeIndex - 1)}
                  aria-label="Previous media"
                  className="absolute left-1 sm:left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center backdrop-blur-xs transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => setMediaViewerIndex(activeIndex + 1)}
                  aria-label="Next media"
                  className="absolute right-1 sm:right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center backdrop-blur-xs transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </>
            )}
          </div>

          {/* Thumbnail Strip for Multi-Media */}
          {hasMultiple && (
            <div
              className="flex items-center justify-center gap-2 overflow-x-auto py-1 z-10"
              onClick={(e) => e.stopPropagation()}
            >
              {items.map((item, idx) => (
                <button
                  key={`${idx}-${item.url || item.svgVariant || idx}`}
                  type="button"
                  onClick={() => setMediaViewerIndex(idx)}
                  aria-label={`View item ${idx + 1}`}
                  className={`relative w-14 h-11 rounded-lg overflow-hidden border-2 transition-all shrink-0 cursor-pointer ${
                    idx === activeIndex
                      ? 'border-[#0509F9] scale-105 opacity-100'
                      : 'border-white/20 opacity-55 hover:opacity-90'
                  }`}
                >
                  <ImageWithFallback
                    src={item.url}
                    svgVariant={item.svgVariant}
                    alt={item.caption || `Thumbnail ${idx + 1}`}
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
};
