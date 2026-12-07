import React from 'react';

interface SyntoniaAppIconProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const OFFICIAL_SYNTONIA_ICON_SRC = '/assets/aistudio/Syntonia_Logo_ce80ac32.png';

const SIZE_MAP = {
  sm: {
    box: 'w-11 h-11 rounded-[14px] shadow-sm shadow-[#0509F9]/20',
    img: 'h-7 w-auto',
  },
  md: {
    box: 'w-16 h-16 rounded-[20px] shadow-md shadow-[#0509F9]/20',
    img: 'h-10 w-auto',
  },
  lg: {
    box: 'w-24 h-24 sm:w-28 sm:h-28 rounded-[28px] sm:rounded-[32px] shadow-xl shadow-[#0509F9]/20',
    img: 'h-14 sm:h-16 w-auto',
  },
};

export const SyntoniaAppIcon: React.FC<SyntoniaAppIconProps> = ({
  size = 'md',
  className = '',
}) => {
  const dims = SIZE_MAP[size];

  return (
    <div
      className={`bg-[#0509F9] flex items-center justify-center shrink-0 select-none ${dims.box} ${className}`}
    >
      <img
        src={OFFICIAL_SYNTONIA_ICON_SRC}
        alt="Syntonía"
        referrerPolicy="no-referrer"
        className={`${dims.img} object-contain select-none pointer-events-none`}
      />
    </div>
  );
};
