import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  Bath,
  BedDouble,
  Car,
  Heart,
  MapPin,
} from 'lucide-react';
import { PropertyListing } from '../../types/syntonia';
import { formatNaira } from '../../utils/format';
import { useSyntonia } from '../../context/SyntoniaContext';
import { ImageWithFallback } from '../common/ImageWithFallback';
import { EASE_SMOOTH, SPRING_TACTILE } from '../common/MotionPrimitives';

interface PropertyCardProps {
  property: PropertyListing;
}

const CATEGORY_LABEL: Record<PropertyListing['category'], string> = {
  apartments: 'Apartment',
  shortlets: 'Shortlet',
  offices: 'Office Space',
  shops: 'Shop',
};

const DURATION_SHORT: Record<PropertyListing['duration'], string> = {
  'per annum': '/ yr',
  'per night': '/ night',
  'per month': '/ mo',
};

export const PropertyCard: React.FC<PropertyCardProps> = ({ property }) => {
  const { savedPropertyIds, toggleSaveProperty } = useSyntonia();
  const isSaved = savedPropertyIds.includes(property.id);
  const coverImage = property.images.find((img) => img.url)?.url;

  return (
    <motion.article
      whileHover={{ y: -2 }}
      whileTap={{ scale: 0.985 }}
      transition={{ duration: 0.16, ease: EASE_SMOOTH }}
      className="group bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col hover:border-[#0509F9]/50 hover:shadow-md hover:shadow-slate-900/5 transition-colors transition-shadow"
    >
      <div className="relative aspect-[4/3] bg-slate-100 overflow-hidden">
        <Link to={`/properties/${property.id}`} className="block w-full h-full">
          <ImageWithFallback
            src={coverImage}
            alt={property.title}
            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300 ease-out"
          />
        </Link>

        {/* Top-left category label matching UI reference */}
        <span className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-full bg-[#0509F9] text-white text-[11px] font-semibold tracking-tight">
          {CATEGORY_LABEL[property.category]}
        </span>

        {/* Top-right circular white save button */}
        <motion.button
          type="button"
          whileTap={{ scale: 0.84 }}
          transition={SPRING_TACTILE}
          onClick={() => toggleSaveProperty(property.id)}
          aria-label={isSaved ? 'Remove from saved properties' : 'Save property'}
          className={`absolute top-2.5 right-2.5 w-8 h-8 rounded-full flex items-center justify-center shadow-sm transition-colors cursor-pointer ${
            isSaved
              ? 'bg-[#0509F9] text-white'
              : 'bg-white/95 text-slate-600 hover:text-[#0509F9]'
          }`}
        >
          <motion.span
            animate={{ scale: isSaved ? [1, 1.32, 1] : 1 }}
            transition={{ duration: 0.25, ease: EASE_SMOOTH }}
            className="flex items-center justify-center"
          >
            <Heart className="w-4 h-4" fill={isSaved ? 'currentColor' : 'none'} />
          </motion.span>
        </motion.button>
      </div>

      <div className="p-3.5 sm:p-4 flex-1 flex flex-col justify-between gap-2">
        <div>
          <Link to={`/properties/${property.id}`} className="block">
            <div className="flex items-baseline gap-1">
              <span className="font-display font-bold text-base sm:text-lg text-[#0509F9] tabular-nums">
                {formatNaira(property.priceNaira)}
              </span>
              <span className="text-[11px] font-medium text-slate-500">
                {DURATION_SHORT[property.duration]}
              </span>
            </div>

            <h3 className="mt-1 font-display font-semibold text-xs sm:text-sm text-slate-900 line-clamp-1 group-hover:text-[#0509F9] transition-colors">
              {property.title}
            </h3>
          </Link>

          <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
            <MapPin className="w-3.5 h-3.5 text-[#0509F9] shrink-0" />
            <span className="truncate">
              {property.neighbourhood}, {property.state}
            </span>
          </p>
        </div>

        <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] sm:text-xs text-slate-600 tabular-nums">
          <div className="flex items-center gap-3">
            {property.bedrooms > 0 && (
              <span className="inline-flex items-center gap-1">
                <BedDouble className="w-3.5 h-3.5 text-slate-400" />
                {property.bedrooms}
              </span>
            )}
            <span className="inline-flex items-center gap-1">
              <Bath className="w-3.5 h-3.5 text-slate-400" />
              {property.bathrooms}
            </span>
            <span className="inline-flex items-center gap-1">
              <Car className="w-3.5 h-3.5 text-slate-400" />
              {property.parkingSpaces}
            </span>
          </div>

          <span className="text-[11px] font-medium text-slate-500">
            {property.verifiedBySyntonia ? 'Verified' : 'Audit Pending'}
          </span>
        </div>
      </div>
    </motion.article>
  );
};
