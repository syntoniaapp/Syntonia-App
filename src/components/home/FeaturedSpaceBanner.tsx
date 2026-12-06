import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowRight, Clock, MapPin, Sparkles, Utensils, X } from 'lucide-react';
import { FeaturedSpaceAd } from '../../types/syntonia';
import { AnimatedModal, SPRING_TACTILE } from '../common/MotionPrimitives';

interface FeaturedSpaceBannerProps {
  ad: FeaturedSpaceAd;
}

export const FeaturedSpaceBanner: React.FC<FeaturedSpaceBannerProps> = ({ ad }) => {
  const [showSpotlightModal, setShowSpotlightModal] = useState(false);

  return (
    <section aria-labelledby="featured-space-heading" className="space-y-2 sm:space-y-3">
      <div className="flex items-center justify-between">
        <h2
          id="featured-space-heading"
          className="font-display font-bold text-base sm:text-lg text-[#0B1238]"
        >
          Featured Space
        </h2>
        <span className="text-[11px] sm:text-xs font-medium text-slate-400">Sponsored Brand Spotlight</span>
      </div>

      {/* Compact Mobile Card (< md) + Full Desktop Banner (md+) */}
      <div className="bg-gradient-to-r from-[#0B1238] via-[#101C6B] to-[#0509F9] text-white rounded-2xl overflow-hidden flex flex-row md:grid md:grid-cols-12 items-stretch shadow-sm">
        <div className="flex-1 min-w-0 md:col-span-7 p-3.5 sm:p-5 md:p-8 flex flex-col justify-center gap-1.5 sm:gap-2.5 md:gap-3">
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10px] sm:text-xs font-semibold text-blue-200 uppercase tracking-wider">
            <Utensils className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
            <span className="truncate">{ad.businessName}</span>
            <span aria-hidden="true">·</span>
            <span className="normal-case font-medium text-blue-100 truncate">{ad.businessCategory}</span>
          </div>

          <h3 className="font-display font-extrabold text-sm sm:text-lg md:text-2xl lg:text-[26px] leading-snug text-balance">
            {ad.headline}
          </h3>

          <p className="text-[11px] sm:text-xs md:text-sm text-blue-100 leading-snug md:leading-relaxed line-clamp-2 md:line-clamp-none max-w-xl">
            {ad.description}
          </p>

          <div className="pt-1 flex flex-wrap items-center gap-3 md:gap-4">
            <motion.button
              type="button"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.96 }}
              transition={SPRING_TACTILE}
              onClick={() => setShowSpotlightModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 md:px-5 md:py-2.5 rounded-full bg-white text-[#0B1238] text-[11px] sm:text-xs md:text-sm font-bold hover:bg-blue-50 transition-colors cursor-pointer shadow-sm"
            >
              <span>{ad.ctaLabel}</span>
              <ArrowRight className="w-3.5 h-3.5 md:w-4 md:h-4" />
            </motion.button>

            <span className="hidden md:inline-flex items-center gap-1.5 text-xs text-blue-100">
              <MapPin className="w-3.5 h-3.5 text-blue-200 shrink-0" />
              <span>{ad.location}</span>
            </span>
          </div>
        </div>

        <div className="w-28 sm:w-36 md:w-auto md:col-span-5 md:min-h-[240px] shrink-0 relative">
          <img
            src={ad.imageUrl}
            alt={`${ad.businessName} promotional showcase`}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>
      </div>

      {/* Interactive Brand Spotlight Modal */}
      <AnimatedModal
        isOpen={showSpotlightModal}
        onClose={() => setShowSpotlightModal(false)}
        ariaLabelledBy="spotlight-modal-title"
        maxWidthClass="max-w-lg"
        panelClassName="overflow-hidden max-h-[90vh] overflow-y-auto"
      >
        <div className="relative h-48 sm:h-56 bg-slate-100">
          <img
            src={ad.imageUrl}
            alt={ad.businessName}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <button
            type="button"
            onClick={() => setShowSpotlightModal(false)}
            aria-label="Close spotlight"
            className="absolute top-3 right-3 w-8 h-8 rounded-full bg-white/90 text-slate-900 flex items-center justify-center hover:bg-white active:scale-95 transition-all cursor-pointer shadow"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-4">
          <div>
            <p className="text-xs font-semibold text-[#0509F9] uppercase tracking-wider">
              Featured Space · {ad.businessCategory}
            </p>
            <h4
              id="spotlight-modal-title"
              className="font-display font-bold text-xl text-[#0B1238] mt-1"
            >
              {ad.businessName}
            </h4>
            <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">{ad.description}</p>
          </div>

          <div className="bg-[#F6F7FB] rounded-xl p-3.5 space-y-2 text-xs text-slate-700">
            <p className="flex items-start gap-2">
              <MapPin className="w-4 h-4 text-[#0509F9] shrink-0 mt-0.5" />
              <span>{ad.location}</span>
            </p>
            <p className="flex items-start gap-2">
              <Clock className="w-4 h-4 text-[#0509F9] shrink-0 mt-0.5" />
              <span>{ad.hours}</span>
            </p>
            <p className="flex items-start gap-2">
              <Sparkles className="w-4 h-4 text-[#0509F9] shrink-0 mt-0.5" />
              <span>{ad.highlight}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <Link
              to="/discover?tag=%23LagosOpportunities"
              onClick={() => setShowSpotlightModal(false)}
              className="text-xs font-semibold text-[#0509F9] hover:underline"
            >
              Discover more Lagos lifestyle spots
            </Link>
            <button
              type="button"
              onClick={() => setShowSpotlightModal(false)}
              className="px-5 py-2 rounded-full bg-[#0509F9] text-white text-xs font-semibold hover:bg-[#0407d4] active:scale-95 transition-all cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      </AnimatedModal>
    </section>
  );
};
