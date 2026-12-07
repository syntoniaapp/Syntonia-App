import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { SyntoniaAppIcon } from './SyntoniaAppIcon';
import { EASE_SMOOTH } from '../common/MotionPrimitives';

interface SplashScreenProps {
  isAppReady: boolean;
  onFinish: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ isAppReady, onFinish }) => {
  const prefersReduced = useReducedMotion();
  const [minDurationElapsed, setMinDurationElapsed] = useState(false);
  const [isVisible, setIsVisible] = useState(true);

  useEffect(() => {
    const timer = window.setTimeout(
      () => setMinDurationElapsed(true),
      prefersReduced ? 350 : 1200
    );
    return () => window.clearTimeout(timer);
  }, [prefersReduced]);

  useEffect(() => {
    if (!minDurationElapsed || !isAppReady) return;
    setIsVisible(false);
    const exitTimer = window.setTimeout(onFinish, prefersReduced ? 80 : 260);
    return () => window.clearTimeout(exitTimer);
  }, [isAppReady, minDurationElapsed, onFinish, prefersReduced]);

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
          role="status"
          aria-label="Launching Syntonía"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, scale: prefersReduced ? 1 : 1.02 }}
          transition={{ duration: prefersReduced ? 0.08 : 0.24, ease: EASE_SMOOTH }}
          className="fixed inset-0 z-[100] bg-white flex flex-col items-center justify-center px-6 select-none"
        >
          <div className="flex flex-col items-center text-center">
            <motion.div
              initial={prefersReduced ? { opacity: 1 } : { opacity: 0, scale: 0.86 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: prefersReduced ? 0.08 : 0.36, ease: EASE_SMOOTH }}
            >
              <SyntoniaAppIcon size="lg" />
            </motion.div>

            <motion.p
              initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: prefersReduced ? 0.08 : 0.32,
                delay: prefersReduced ? 0 : 0.18,
                ease: EASE_SMOOTH,
              }}
              className="mt-5 font-display font-semibold text-base sm:text-lg text-[#0509F9] tracking-tight"
            >
              The Smarter Way to Rent.
            </motion.p>

            {/* Subtle minimal loading dots */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.22, delay: prefersReduced ? 0 : 0.28 }}
              className="mt-6 flex items-center gap-1.5"
              aria-hidden="true"
            >
              {[0, 1, 2].map((dot) => (
                <motion.span
                  key={dot}
                  className="w-1.5 h-1.5 rounded-full bg-[#0509F9]"
                  animate={
                    prefersReduced
                      ? { opacity: 0.6 }
                      : { opacity: [0.28, 1, 0.28], scale: [0.85, 1.1, 0.85] }
                  }
                  transition={{
                    duration: 0.9,
                    repeat: Infinity,
                    delay: dot * 0.16,
                    ease: 'easeInOut',
                  }}
                />
              ))}
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
