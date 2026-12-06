import React from 'react';
import { motion } from 'motion/react';
import { ArrowLeft } from 'lucide-react';
import { useNavigationHistory } from '../../context/NavigationHistoryContext';
import { SPRING_TACTILE } from './MotionPrimitives';

interface GlobalBackButtonProps {
  variant?: 'inline' | 'floating';
  className?: string;
}

export const GlobalBackButton: React.FC<GlobalBackButtonProps> = ({
  variant = 'inline',
  className = '',
}) => {
  const { goBack } = useNavigationHistory();

  const variantClasses =
    variant === 'floating'
      ? 'w-10 h-10 bg-white/95 text-slate-900 shadow-sm hover:bg-white'
      : 'w-9 h-9 bg-white border border-slate-200 text-slate-700 hover:border-[#0509F9] hover:text-[#0509F9] shadow-2xs';

  return (
    <motion.button
      type="button"
      onClick={goBack}
      whileTap={{ scale: 0.88 }}
      whileHover={{ x: -1.5 }}
      transition={SPRING_TACTILE}
      aria-label="Go back"
      className={`rounded-full flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0509F9] ${variantClasses} ${className}`}
    >
      <ArrowLeft className="w-4 h-4" />
    </motion.button>
  );
};
