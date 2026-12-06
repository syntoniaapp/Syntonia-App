import React, { useState } from 'react';
import { Building2, Compass, ShieldCheck, Zap } from 'lucide-react';
import { PropertyGalleryItem } from '../../types/syntonia';

interface ImageWithFallbackProps {
  src?: string;
  alt: string;
  className?: string;
  svgVariant?: PropertyGalleryItem['svgVariant'];
  caption?: string;
}

export const ImageWithFallback: React.FC<ImageWithFallbackProps> = ({
  src,
  alt,
  className = '',
  svgVariant,
  caption,
}) => {
  const [hasError, setHasError] = useState(false);

  if (svgVariant) {
    return (
      <div
        className={`relative flex flex-col justify-between bg-[#0B1238] text-white p-6 overflow-hidden ${className}`}
      >
        <div className="flex items-center justify-between border-b border-white/15 pb-3">
          <span className="text-xs font-mono uppercase tracking-wider text-blue-200">
            {svgVariant === 'floorplan'
              ? 'Architectural Spatial Plan'
              : svgVariant === 'utilities'
              ? 'Utilities & Security Overview'
              : 'District Proximity Context'}
          </span>
          {svgVariant === 'floorplan' && <Building2 className="w-4 h-4 text-blue-300" />}
          {svgVariant === 'utilities' && <Zap className="w-4 h-4 text-blue-300" />}
          {svgVariant === 'neighborhood' && <Compass className="w-4 h-4 text-blue-300" />}
        </div>

        {svgVariant === 'floorplan' && (
          <svg
            viewBox="0 0 320 140"
            className="w-full h-36 my-2"
            fill="none"
            aria-label={alt}
          >
            <rect x="16" y="12" width="288" height="116" rx="4" stroke="rgba(255,255,255,0.45)" strokeWidth="1.5" />
            <line x1="145" y1="12" x2="145" y2="128" stroke="rgba(255,255,255,0.35)" strokeDasharray="4 4" />
            <line x1="145" y1="70" x2="304" y2="70" stroke="rgba(255,255,255,0.35)" />
            <text x="32" y="42" fill="#E2E8F0" fontSize="11" fontFamily="monospace">LIVING & DINING</text>
            <text x="32" y="60" fill="#93C5FD" fontSize="9" fontFamily="monospace">5.8m x 4.4m</text>
            <text x="162" y="42" fill="#E2E8F0" fontSize="11" fontFamily="monospace">PRIMARY SUITE</text>
            <text x="162" y="58" fill="#93C5FD" fontSize="9" fontFamily="monospace">En-Suite Bath</text>
            <text x="162" y="98" fill="#E2E8F0" fontSize="11" fontFamily="monospace">KITCHEN / UTILITY</text>
            <text x="162" y="114" fill="#93C5FD" fontSize="9" fontFamily="monospace">Fitted Island</text>
          </svg>
        )}

        {svgVariant === 'utilities' && (
          <div className="grid grid-cols-3 gap-3 my-4 text-xs">
            <div className="border border-white/15 rounded-lg p-3 bg-white/5">
              <Zap className="w-4 h-4 text-blue-300 mb-1.5" />
              <p className="font-semibold">Power</p>
              <p className="text-slate-300 text-[11px] mt-0.5">Metered + Backup</p>
            </div>
            <div className="border border-white/15 rounded-lg p-3 bg-white/5">
              <ShieldCheck className="w-4 h-4 text-blue-300 mb-1.5" />
              <p className="font-semibold">Security</p>
              <p className="text-slate-300 text-[11px] mt-0.5">Gated Access</p>
            </div>
            <div className="border border-white/15 rounded-lg p-3 bg-white/5">
              <Building2 className="w-4 h-4 text-blue-300 mb-1.5" />
              <p className="font-semibold">Water</p>
              <p className="text-slate-300 text-[11px] mt-0.5">Treated Borehole</p>
            </div>
          </div>
        )}

        {svgVariant === 'neighborhood' && (
          <svg viewBox="0 0 320 130" className="w-full h-36 my-2" fill="none" aria-label={alt}>
            <path d="M20 95 Q110 35 180 75 T300 40" stroke="#3B82F6" strokeWidth="2.5" />
            <circle cx="95" cy="60" r="6" fill="#0509F9" stroke="#FFFFFF" strokeWidth="2" />
            <circle cx="195" cy="73" r="5" fill="#FFFFFF" />
            <circle cx="265" cy="48" r="5" fill="#FFFFFF" />
            <text x="72" y="44" fill="#FFFFFF" fontSize="10" fontFamily="sans-serif">Subject Property</text>
            <text x="172" y="96" fill="#CBD5E1" fontSize="9" fontFamily="sans-serif">Major Transit Road</text>
            <text x="235" y="34" fill="#CBD5E1" fontSize="9" fontFamily="sans-serif">Commercial Hub</text>
          </svg>
        )}

        <p className="text-xs text-slate-300">{caption || alt}</p>
      </div>
    );
  }

  if (!src || hasError) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-slate-100 text-slate-500 p-4 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <Building2 className="w-8 h-8 text-slate-400 mb-2" />
        <span className="text-xs font-medium text-slate-600 line-clamp-2">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      className={className}
    />
  );
};
