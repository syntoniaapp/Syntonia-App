import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  AlertTriangle,
  Bath,
  BedDouble,
  Car,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Droplets,
  Heart,
  Lock,
  MapPin,
  Maximize2,
  MessageCircle,
  Phone,
  RefreshCw,
  Share2,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { useSyntonia } from '../context/SyntoniaContext';
import { MediaViewerItem, useMediaViewer } from '../context/MediaViewerContext';
import {
  buildPropertyWhatsAppUrl,
  formatNaira,
  SYNTONIA_PROPERTY_WHATSAPP,
} from '../utils/format';
import { ImageWithFallback } from '../components/common/ImageWithFallback';
import { GlobalBackButton } from '../components/common/GlobalBackButton';
import { EASE_SMOOTH, SPRING_TACTILE } from '../components/common/MotionPrimitives';
import { isSupabaseAuthConfigured } from '../services/authService';
import { fetchApprovedAvailablePropertyById } from '../services/propertyService';
import { PropertyListing } from '../types/syntonia';

export const PropertyDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { properties, savedPropertyIds, toggleSaveProperty } = useSyntonia();
  const { openMediaViewer } = useMediaViewer();
  const supabaseActive = isSupabaseAuthConfigured();

  const cachedApprovedAvailable = useMemo(
    () =>
      properties.find(
        (p) =>
          p.id === id &&
          p.approvalStatus === 'Approved' &&
          p.availability === 'Available'
      ) || null,
    [id, properties]
  );

  const [fetchedProperty, setFetchedProperty] = useState<PropertyListing | null>(null);
  const [fetchResolved, setFetchResolved] = useState<boolean>(!supabaseActive);
  const [detailLoading, setDetailLoading] = useState<boolean>(supabaseActive);
  const [detailError, setDetailError] = useState<string | null>(null);

  const [activeIndex, setActiveIndex] = useState(0);
  const [slideDir, setSlideDir] = useState<1 | -1>(1);
  const [copiedShare, setCopiedShare] = useState(false);

  const loadProperty = useCallback(async () => {
    if (!supabaseActive) return;
    if (!id) {
      setFetchedProperty(null);
      setDetailError(null);
      setDetailLoading(false);
      setFetchResolved(true);
      return;
    }

    setDetailLoading(true);
    setDetailError(null);
    const res = await fetchApprovedAvailablePropertyById(id);
    if (res.error) {
      setDetailError(res.error);
      setFetchedProperty(null);
    } else {
      setFetchedProperty(res.property);
      setDetailError(null);
    }
    setFetchResolved(true);
    setDetailLoading(false);
  }, [id, supabaseActive]);

  useEffect(() => {
    setActiveIndex(0);
    setFetchedProperty(null);
    setDetailError(null);
    setFetchResolved(!supabaseActive);
    if (supabaseActive) {
      void loadProperty();
    }
  }, [id, loadProperty, supabaseActive]);

  const rawProperty = supabaseActive
    ? fetchResolved
      ? fetchedProperty
      : cachedApprovedAvailable
    : cachedApprovedAvailable;

  const property =
    rawProperty &&
    rawProperty.approvalStatus === 'Approved' &&
    rawProperty.availability === 'Available'
      ? rawProperty
      : null;

  const mediaItems: MediaViewerItem[] = useMemo(
    () =>
      (property?.images || []).map((img) => ({
        type: 'image',
        url: img.url,
        svgVariant: img.svgVariant,
        caption: img.caption,
        title: property?.title,
      })),
    [property]
  );

  if (supabaseActive && detailLoading && !property) {
    return (
      <div className="space-y-6" aria-busy="true">
        <GlobalBackButton />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 space-y-3">
            <div className="aspect-[16/10] rounded-2xl skeleton-box" />
            <div className="grid grid-cols-5 sm:grid-cols-6 gap-2">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="aspect-[4/3] rounded-xl skeleton-box" />
              ))}
            </div>
          </div>
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="h-4 w-1/2 rounded skeleton-box" />
            <div className="h-7 w-4/5 rounded skeleton-box" />
            <div className="h-8 w-1/2 rounded skeleton-box" />
            <div className="grid grid-cols-4 gap-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-16 rounded-xl skeleton-box" />
              ))}
            </div>
            <div className="h-24 rounded-xl skeleton-box" />
            <div className="h-12 rounded-xl skeleton-box" />
          </div>
        </div>
      </div>
    );
  }

  if (supabaseActive && detailError && !property) {
    return (
      <div className="space-y-3">
        <GlobalBackButton />
        <div className="bg-white border border-rose-200 rounded-2xl p-8 text-center space-y-3">
          <AlertCircle className="w-9 h-9 text-rose-500 mx-auto" />
          <h1 className="font-display font-bold text-xl text-slate-900">
            Unable to load property
          </h1>
          <p className="text-sm text-slate-600 max-w-md mx-auto">{detailError}</p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => void loadProperty()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#0509F9] text-white text-xs font-semibold hover:bg-[#0407d4] cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Try Again</span>
            </button>
            <Link
              to="/properties"
              className="inline-flex items-center px-4 py-2 rounded-full border border-slate-200 text-slate-700 text-xs font-semibold hover:border-[#0509F9]"
            >
              Browse Properties
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!property) {
    return (
      <div className="space-y-3">
        <GlobalBackButton />
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center">
          <h1 className="font-display font-bold text-xl text-slate-900">
            Property not found or unavailable
          </h1>
          <p className="text-sm text-slate-600 mt-1 max-w-md mx-auto">
            This listing may have been rented, marked unavailable, removed, or is not currently approved for public viewing.
          </p>
          <Link
            to="/properties"
            className="mt-4 inline-flex items-center px-4 py-2 rounded-full bg-[#0509F9] text-white text-xs font-semibold"
          >
            Browse Available Properties
          </Link>
        </div>
      </div>
    );
  }

  const isSaved = savedPropertyIds.includes(property.id);
  const totalImages = property.images.length;
  const activeSlide = property.images[activeIndex] || property.images[0];
  const whatsAppHref = buildPropertyWhatsAppUrl(property.referenceId, property.title);

  const handleShare = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(window.location.href);
      }
    } catch {
      // Clipboard may be restricted in non-HTTPS iframe previews
    }
    setCopiedShare(true);
    setTimeout(() => setCopiedShare(false), 1800);
  };

  const handleSelectSlide = (nextIdx: number) => {
    setSlideDir(nextIdx >= activeIndex ? 1 : -1);
    setActiveIndex(nextIdx);
  };

  const handleOpenGallery = () => {
    openMediaViewer(mediaItems, activeIndex, (syncedIdx) => {
      setSlideDir(syncedIdx >= activeIndex ? 1 : -1);
      setActiveIndex(syncedIdx);
    });
  };

  return (
    <div className="space-y-6">
      {/* Main Split: Gallery (Left) + Contiguous Rental Module (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-3">
          {/* Primary Image Stage with floating Back/Share/Heart & Slide Counter */}
          <div className="relative aspect-[16/10] bg-slate-100 rounded-2xl overflow-hidden border border-slate-200 group">
            <button
              type="button"
              onClick={handleOpenGallery}
              aria-label="Open full-screen photo gallery"
              className="block w-full h-full cursor-zoom-in relative overflow-hidden"
            >
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={activeSlide?.id || activeIndex}
                  initial={{ opacity: 0, x: slideDir * 24 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -slideDir * 24 }}
                  transition={{ duration: 0.2, ease: EASE_SMOOTH }}
                  className="w-full h-full"
                >
                  <ImageWithFallback
                    src={activeSlide?.url}
                    svgVariant={activeSlide?.svgVariant}
                    caption={activeSlide?.caption}
                    alt={activeSlide?.caption || property.title}
                    className="w-full h-full object-cover"
                  />
                </motion.div>
              </AnimatePresence>
            </button>

            <div className="absolute top-3 left-3 right-3 flex items-center justify-between pointer-events-none">
              <GlobalBackButton variant="floating" className="pointer-events-auto" />

              <div className="flex items-center gap-2 pointer-events-auto">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.85 }}
                  transition={SPRING_TACTILE}
                  onClick={() => toggleSaveProperty(property.id)}
                  aria-label={isSaved ? 'Remove saved property' : 'Save property'}
                  className={`w-10 h-10 rounded-full flex items-center justify-center shadow-sm transition-colors cursor-pointer ${
                    isSaved ? 'bg-[#0509F9] text-white' : 'bg-white/95 text-slate-900 hover:bg-white'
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
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.94 }}
                  onClick={handleShare}
                  aria-label="Share listing"
                  className="h-10 px-3 rounded-full bg-white/95 text-slate-900 flex items-center gap-1.5 text-xs font-semibold shadow-sm hover:bg-white transition-colors cursor-pointer"
                >
                  <Share2 className="w-4 h-4" />
                  <AnimatePresence>
                    {copiedShare && (
                      <motion.span
                        initial={{ opacity: 0, x: -4 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -4 }}
                        transition={{ duration: 0.15 }}
                      >
                        Copied
                      </motion.span>
                    )}
                  </AnimatePresence>
                </motion.button>
              </div>
            </div>

            {totalImages > 1 && (
              <>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.9 }}
                  aria-label="Previous image"
                  onClick={() => {
                    setSlideDir(-1);
                    setActiveIndex((prev) => (prev - 1 + totalImages) % totalImages);
                  }}
                  className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 hover:bg-white text-slate-900 flex items-center justify-center shadow-sm cursor-pointer transition-colors"
                >
                  <ChevronLeft className="w-5 h-5" />
                </motion.button>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.9 }}
                  aria-label="Next image"
                  onClick={() => {
                    setSlideDir(1);
                    setActiveIndex((prev) => (prev + 1) % totalImages);
                  }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 hover:bg-white text-slate-900 flex items-center justify-center shadow-sm cursor-pointer transition-colors"
                >
                  <ChevronRight className="w-5 h-5" />
                </motion.button>
              </>
            )}

            <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none">
              <span className="px-3 py-1 rounded-full bg-slate-950/75 text-white text-xs truncate">
                {activeSlide?.caption || property.title}
              </span>
              <div className="flex items-center gap-1.5 shrink-0 pointer-events-auto">
                <button
                  type="button"
                  onClick={handleOpenGallery}
                  aria-label="Expand gallery full-screen"
                  className="w-7 h-7 rounded-full bg-slate-950/75 hover:bg-slate-950 text-white flex items-center justify-center transition-colors cursor-pointer"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
                {totalImages > 0 && (
                  <span className="px-2.5 py-1 rounded-full bg-slate-950/75 text-white text-xs font-mono tabular-nums">
                    {activeIndex + 1} / {totalImages}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* 5-10 Gallery Thumbnail Strip */}
          {totalImages > 0 && (
            <div className="grid grid-cols-5 sm:grid-cols-6 gap-2">
              {property.images.map((item, idx) => {
                const isSelected = idx === activeIndex;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectSlide(idx)}
                    className={`relative aspect-[4/3] rounded-xl overflow-hidden transition-opacity cursor-pointer active:scale-95 ${
                      isSelected ? 'opacity-100' : 'opacity-75 hover:opacity-100'
                    }`}
                  >
                    <ImageWithFallback
                      src={item.url}
                      svgVariant={item.svgVariant}
                      alt={item.caption}
                      className="w-full h-full object-cover"
                    />
                    {isSelected && (
                      <motion.span
                        layoutId="property-gallery-thumb"
                        transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                        className="absolute inset-0 rounded-xl border-2 border-[#0509F9] pointer-events-none"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Details & Action Module matching UI reference */}
        <aside className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5 lg:sticky lg:top-24">
          <div>
            <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
              <span>{property.propertyType} · {property.availability}</span>
              <span className="font-mono">{property.referenceId}</span>
            </div>
            <h1 className="mt-1.5 font-display font-bold text-xl sm:text-2xl text-[#0B1238] leading-snug">
              {property.title}
            </h1>

            <div className="mt-2.5 flex items-baseline justify-between gap-2">
              <div>
                <span className="font-display font-extrabold text-2xl sm:text-3xl text-[#0509F9] tabular-nums">
                  {formatNaira(property.priceNaira)}
                </span>
                <span className="text-xs text-slate-500 ml-1">{property.duration}</span>
              </div>

              {property.verifiedBySyntonia ? (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                  <CheckCircle2 className="w-4 h-4" />
                  Verified
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700">
                  <AlertTriangle className="w-4 h-4" />
                  Audit Pending
                </span>
              )}
            </div>

            <p className="mt-2 flex items-center gap-1.5 text-sm text-slate-600">
              <MapPin className="w-4 h-4 text-[#0509F9] shrink-0" />
              <span>
                {property.neighbourhood}, {property.city}, {property.state}
              </span>
            </p>
            {property.addressDescription && (
              <p className="mt-1 pl-5.5 text-xs text-slate-500 leading-relaxed">
                {property.addressDescription}
              </p>
            )}
          </div>

          {/* 4-Tile Spec Grid matching UI reference */}
          <div className="grid grid-cols-4 gap-2 text-center">
            <div className="p-2.5 rounded-xl bg-[#EEF1FF]/70 border border-slate-200/80">
              <BedDouble className="w-4 h-4 text-[#0509F9] mx-auto" />
              <p className="text-[11px] font-semibold text-slate-800 mt-1 tabular-nums">
                {property.bedrooms > 0 ? `${property.bedrooms} Beds` : 'Open'}
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-[#EEF1FF]/70 border border-slate-200/80">
              <Bath className="w-4 h-4 text-[#0509F9] mx-auto" />
              <p className="text-[11px] font-semibold text-slate-800 mt-1 tabular-nums">
                {property.bathrooms} Baths
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-[#EEF1FF]/70 border border-slate-200/80">
              <Droplets className="w-4 h-4 text-[#0509F9] mx-auto" />
              <p className="text-[11px] font-semibold text-slate-800 mt-1 tabular-nums">
                {property.toilets} {property.toilets === 1 ? 'Toilet' : 'Toilets'}
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-[#EEF1FF]/70 border border-slate-200/80">
              <Car className="w-4 h-4 text-[#0509F9] mx-auto" />
              <p className="text-[11px] font-semibold text-slate-800 mt-1 tabular-nums">
                {property.parkingSpaces} Parking
              </p>
            </div>
          </div>

          {/* About Property */}
          <div>
            <h2 className="font-display font-bold text-sm text-slate-900">About Property</h2>
            <p className="mt-1.5 text-xs sm:text-sm text-slate-600 leading-relaxed">
              {property.description}
            </p>
            {property.additionalInfo && (
              <p className="mt-2 text-xs text-slate-500 leading-relaxed">
                {property.additionalInfo}
              </p>
            )}
          </div>

          {/* Facilities Grid */}
          {property.facilities.length > 0 && (
            <div>
              <h2 className="font-display font-bold text-sm text-slate-900 mb-2">Facilities</h2>
              <div className="flex flex-wrap gap-2">
                {property.facilities.map((facility) => (
                  <span
                    key={facility}
                    className="px-3 py-1.5 rounded-lg bg-[#F2F4F8] text-xs font-medium text-slate-700"
                  >
                    {facility}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Rent This Property CTA + Official Syntonia Contact */}
          <div className="space-y-2.5 pt-2 border-t border-slate-100">
            <a
              href={whatsAppHref}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full h-12 rounded-xl bg-[#0509F9] text-white font-semibold text-sm flex items-center justify-center gap-2 hover:bg-[#0407d4] active:scale-[0.98] transition-all shadow-sm shadow-[#0509F9]/25"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Rent This Property</span>
            </a>

            <div className="flex items-center justify-between text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5 text-[#0509F9]" />
                Syntonía Official Contact:
              </span>
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {SYNTONIA_PROPERTY_WHATSAPP}
              </span>
            </div>
          </div>

          {/* Payment Protection Policy Notice */}
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 space-y-1">
            <p className="font-semibold flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-amber-700 shrink-0" />
              <span>Rental Payment Policy</span>
            </p>
            <p className="leading-relaxed text-amber-900">
              All rental payments must go through Syntonía’s designated official channels. Syntonía cannot guarantee rental protections for transactions completed privately outside the platform.
            </p>
          </div>
        </aside>
      </div>

      {/* Infrastructure & Location Details */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        <div className="p-4 rounded-xl bg-[#F6F7FB] border border-slate-200">
          <p className="font-semibold text-slate-900 flex items-center gap-1.5">
            <Zap className="w-4 h-4 text-[#0509F9]" /> Electricity & Power
          </p>
          <p className="text-slate-600 mt-1.5 leading-relaxed">{property.electricityInfo}</p>
        </div>
        <div className="p-4 rounded-xl bg-[#F6F7FB] border border-slate-200">
          <p className="font-semibold text-slate-900 flex items-center gap-1.5">
            <Droplets className="w-4 h-4 text-[#0509F9]" /> Water Supply
          </p>
          <p className="text-slate-600 mt-1.5 leading-relaxed">{property.waterSupply}</p>
        </div>
        <div className="p-4 rounded-xl bg-[#F6F7FB] border border-slate-200">
          <p className="font-semibold text-slate-900 flex items-center gap-1.5">
            <Lock className="w-4 h-4 text-[#0509F9]" /> Security & Representation
          </p>
          <p className="text-slate-600 mt-1.5 leading-relaxed">
            {property.securityInfo} · Listed by {property.partnerRoleLabel} (private number withheld).
          </p>
        </div>
      </section>
    </div>
  );
};
