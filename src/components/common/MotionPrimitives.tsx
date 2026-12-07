import React, { useEffect } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { AlertCircle, CheckCircle2, Info } from 'lucide-react';

export const EASE_SMOOTH: [number, number, number, number] = [0.16, 1, 0.3, 1];
export const DURATION_FAST = 0.16;
export const DURATION_BASE = 0.22;

export const SPRING_TACTILE = {
  type: 'spring' as const,
  stiffness: 460,
  damping: 32,
  mass: 0.75,
};

interface PageTransitionProps {
  routeKey: string;
  instant?: boolean;
  children: React.ReactNode;
}

export const PageTransition: React.FC<PageTransitionProps> = ({
  routeKey,
  instant = false,
  children,
}) => {
  const prefersReduced = useReducedMotion();

  if (instant) {
    return <div key={routeKey}>{children}</div>;
  }

  return (
    <motion.div
      key={routeKey}
      initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 8 }}
      animate={prefersReduced ? { opacity: 1 } : { opacity: 1, y: 0 }}
      transition={{ duration: DURATION_BASE, ease: EASE_SMOOTH }}
    >
      {children}
    </motion.div>
  );
};

interface AnimatedModalProps {
  isOpen: boolean;
  onClose: () => void;
  ariaLabelledBy?: string;
  maxWidthClass?: string;
  panelClassName?: string;
  children: React.ReactNode;
}

export const AnimatedModal: React.FC<AnimatedModalProps> = ({
  isOpen,
  onClose,
  ariaLabelledBy,
  maxWidthClass = 'max-w-lg',
  panelClassName = 'p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto',
  children,
}) => {
  const prefersReduced = useReducedMotion();

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby={ariaLabelledBy}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: DURATION_FAST, ease: 'easeOut' }}
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
          onClick={onClose}
        >
          <motion.div
            initial={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 12 }}
            animate={prefersReduced ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 8 }}
            transition={{ duration: DURATION_BASE, ease: EASE_SMOOTH }}
            className={`bg-white rounded-2xl border border-slate-200 ${maxWidthClass} w-full shadow-xl ${panelClassName}`}
            onClick={(e) => e.stopPropagation()}
          >
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

interface SlideDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  side?: 'right' | 'left' | 'bottom';
  ariaLabel?: string;
  maxWidthClass?: string;
  children: React.ReactNode;
}

export const SlideDrawer: React.FC<SlideDrawerProps> = ({
  isOpen,
  onClose,
  side = 'right',
  ariaLabel,
  maxWidthClass = 'max-w-md',
  children,
}) => {
  const prefersReduced = useReducedMotion();

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  const initialPos =
    prefersReduced
      ? { opacity: 0 }
      : side === 'right'
        ? { x: '100%' }
        : side === 'left'
          ? { x: '-100%' }
          : { y: '100%' };

  const animatePos = prefersReduced
    ? { opacity: 1 }
    : side === 'bottom'
      ? { y: 0 }
      : { x: 0 };

  const containerAlign =
    side === 'right'
      ? 'justify-end'
      : side === 'left'
        ? 'justify-start'
        : 'items-end justify-center';

  const panelSizeClass =
    side === 'bottom'
      ? `w-full ${maxWidthClass} max-h-[85vh] rounded-t-3xl border-t border-slate-200`
      : `h-full w-full ${maxWidthClass} border-l border-slate-200`;

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={ariaLabel}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: DURATION_FAST, ease: 'easeOut' }}
          className={`fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex ${containerAlign}`}
          onClick={onClose}
        >
          <motion.div
            initial={initialPos}
            animate={animatePos}
            exit={initialPos}
            transition={{ duration: 0.24, ease: EASE_SMOOTH }}
            className={`bg-white shadow-2xl flex flex-col overflow-hidden ${panelSizeClass}`}
            onClick={(e) => e.stopPropagation()}
          >
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

interface CollapsePanelProps {
  isOpen: boolean;
  children: React.ReactNode;
  className?: string;
}

export const CollapsePanel: React.FC<CollapsePanelProps> = ({
  isOpen,
  children,
  className = '',
}) => {
  const prefersReduced = useReducedMotion();

  return (
    <AnimatePresence initial={false}>
      {isOpen && (
        <motion.div
          initial={prefersReduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
          animate={prefersReduced ? { opacity: 1 } : { opacity: 1, height: 'auto' }}
          exit={prefersReduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
          transition={{ duration: 0.2, ease: EASE_SMOOTH }}
          className={`overflow-hidden ${className}`}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
};

interface FormFeedbackBannerProps {
  type: 'error' | 'success' | 'info';
  message: string | null | undefined;
  className?: string;
}

export const FormFeedbackBanner: React.FC<FormFeedbackBannerProps> = ({
  type,
  message,
  className = '',
}) => {
  const prefersReduced = useReducedMotion();

  const styleClass =
    type === 'error'
      ? 'bg-rose-50 border-rose-200 text-rose-800'
      : type === 'success'
        ? 'bg-emerald-50 border-emerald-200 text-emerald-900 font-medium'
        : 'bg-[#EEF1FF] border-[#0509F9]/25 text-[#0B1238]';

  return (
    <AnimatePresence>
      {message && (
        <motion.div
          role={type === 'error' ? 'alert' : 'status'}
          initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.99 }}
          animate={prefersReduced ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
          exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.99 }}
          transition={{ duration: DURATION_FAST, ease: EASE_SMOOTH }}
          className={`p-3.5 rounded-xl border text-xs leading-relaxed flex items-start gap-2.5 ${styleClass} ${className}`}
        >
          {type === 'error' ? (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
          ) : type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
          ) : (
            <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#0509F9]" />
          )}
          <span>{message}</span>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
