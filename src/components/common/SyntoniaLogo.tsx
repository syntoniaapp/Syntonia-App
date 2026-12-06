import React from 'react';

interface SyntoniaLogoProps {
  variant?: 'light' | 'dark';
  compact?: boolean;
}

const OFFICIAL_WHITE_LOGO_SRC = '/assets/aistudio/Synton_a_White_Logo_Mark_81982159.png';
const OFFICIAL_BLUE_LOGO_SRC = '/assets/Syntonia_Blue_Logo_Mark.png';

export const SyntoniaLogo: React.FC<SyntoniaLogoProps> = ({
  variant = 'light',
  compact = false,
}) => {
  const imgHeightClass =
    variant === 'dark'
      ? compact
        ? 'h-5 w-auto'
        : 'h-7 w-auto'
      : compact
      ? 'h-6 w-auto'
      : 'h-8 w-auto';

  return (
    <div className="inline-flex items-center shrink-0">
      <img
        src={variant === 'dark' ? OFFICIAL_WHITE_LOGO_SRC : OFFICIAL_BLUE_LOGO_SRC}
        alt="Syntonía"
        referrerPolicy="no-referrer"
        className={`${imgHeightClass} object-contain select-none`}
      />
    </div>
  );
};
