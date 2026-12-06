import React, { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  Building2,
  ClipboardList,
  FilePlus2,
  RotateCcw,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { useSyntonia } from '../context/SyntoniaContext';
import { PropertyCategory } from '../types/syntonia';
import { PropertyCard } from '../components/properties/PropertyCard';
import { PropertyRequestModal } from '../components/properties/PropertyRequestModal';
import { CollapsePanel, EASE_SMOOTH, SPRING_TACTILE } from '../components/common/MotionPrimitives';
import { PropertyCardSkeleton } from '../components/common/Skeletons';

const CATEGORY_TABS: { id: 'all' | PropertyCategory; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'apartments', label: 'Apartments' },
  { id: 'shortlets', label: 'Shortlets' },
  { id: 'offices', label: 'Offices' },
  { id: 'shops', label: 'Shops' },
];

type PriceRangeKey = 'any' | '0-200000' | '200000-2000000' | '2000000-5000000' | '5000000+';

export const PropertiesPage: React.FC = () => {
  const { properties, myPropertyRequests, isInitialFeedLoading } = useSyntonia();
  const [searchParams, setSearchParams] = useSearchParams();

  const paramCat = searchParams.get('cat') as 'all' | PropertyCategory | null;
  const category: 'all' | PropertyCategory =
    paramCat && CATEGORY_TABS.some((t) => t.id === paramCat) ? paramCat : 'all';
  const locationQuery = searchParams.get('q') || '';
  const stateFilter = searchParams.get('state') || 'All';
  const bedroomsFilter = searchParams.get('beds') || 'any';
  const furnishingFilter = searchParams.get('furnishing') || 'All';
  const paramPrice = searchParams.get('price') as PriceRangeKey | null;
  const priceRange: PriceRangeKey =
    paramPrice && ['0-200000', '200000-2000000', '2000000-5000000', '5000000+'].includes(paramPrice)
      ? paramPrice
      : 'any';
  const paramSort = searchParams.get('sort') as
    | 'latest'
    | 'price-asc'
    | 'price-desc'
    | 'relevance'
    | null;
  const sortBy: 'latest' | 'price-asc' | 'price-desc' | 'relevance' =
    paramSort && ['price-asc', 'price-desc', 'relevance'].includes(paramSort)
      ? paramSort
      : 'latest';
  const showAdvanced = searchParams.get('adv') === '1';
  const [showRequestModal, setShowRequestModal] = useState(false);

  const updateParam = (key: string, value: string, defaultValue = '') => {
    const nextParams = new URLSearchParams(searchParams);
    if (!value || value === defaultValue) {
      nextParams.delete(key);
    } else {
      nextParams.set(key, value);
    }
    setSearchParams(nextParams, { replace: true });
  };

  const approvedListings = useMemo(
    () => properties.filter((p) => p.approvalStatus === 'Approved'),
    [properties]
  );

  const filtered = useMemo(() => {
    const q = locationQuery.trim().toLowerCase();

    const list = approvedListings.filter((item) => {
      if (category !== 'all' && item.category !== category) return false;
      if (stateFilter !== 'All' && item.state !== stateFilter) return false;
      if (furnishingFilter !== 'All' && item.furnishing !== furnishingFilter) return false;
      if (bedroomsFilter !== 'any') {
        const minBeds = Number(bedroomsFilter);
        if (item.bedrooms < minBeds) return false;
      }
      if (priceRange === '0-200000' && item.priceNaira > 200000) return false;
      if (priceRange === '200000-2000000' && (item.priceNaira < 200000 || item.priceNaira > 2000000)) {
        return false;
      }
      if (priceRange === '2000000-5000000' && (item.priceNaira < 2000000 || item.priceNaira > 5000000)) {
        return false;
      }
      if (priceRange === '5000000+' && item.priceNaira < 5000000) return false;
      if (q) {
        const hay = `${item.title} ${item.state} ${item.city} ${item.neighbourhood} ${item.propertyType} ${item.referenceId}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'price-asc') return a.priceNaira - b.priceNaira;
      if (sortBy === 'price-desc') return b.priceNaira - a.priceNaira;
      if (sortBy === 'relevance') {
        return Number(Boolean(b.featured)) - Number(Boolean(a.featured));
      }
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [approvedListings, bedroomsFilter, category, furnishingFilter, locationQuery, priceRange, sortBy, stateFilter]);

  const handleCategoryChange = (nextCat: 'all' | PropertyCategory) => {
    updateParam('cat', nextCat, 'all');
  };

  const resetFilters = () => {
    setSearchParams({}, { replace: true });
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-2xl text-[#0B1238]">Properties</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Discover apartments, shortlets, offices, and shops across Nigeria.
          </p>
        </div>

        <motion.button
          type="button"
          whileTap={{ scale: 0.92 }}
          transition={SPRING_TACTILE}
          onClick={() => updateParam('adv', showAdvanced ? '' : '1')}
          aria-expanded={showAdvanced}
          className={`w-10 h-10 rounded-xl border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
            showAdvanced
              ? 'bg-[#0509F9] border-[#0509F9] text-white'
              : 'bg-white border-slate-200 text-[#0509F9] hover:border-[#0509F9]'
          }`}
          aria-label="Toggle advanced filters"
        >
          <SlidersHorizontal className="w-4 h-4" />
        </motion.button>
      </div>

      {/* Prominent Request a Property Action Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="font-display font-semibold text-sm text-[#0B1238]">
            Can't find the exact space you need?
          </p>
          <p className="text-xs text-slate-500 mt-0.5">
            Submit a property request and our team & verified partners will source matches for you.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            to="/my-requests"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-slate-200 text-xs font-semibold text-slate-700 hover:border-[#0509F9] hover:text-[#0509F9] transition-colors"
          >
            <ClipboardList className="w-3.5 h-3.5" />
            <span>
              My Requests{myPropertyRequests.length > 0 ? ` (${myPropertyRequests.length})` : ''}
            </span>
          </Link>
          <button
            type="button"
            onClick={() => setShowRequestModal(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#0509F9] text-white text-xs sm:text-sm font-semibold hover:bg-[#0407d4] active:scale-[0.97] transition-all cursor-pointer shadow-xs"
          >
            <FilePlus2 className="w-4 h-4" />
            <span>Request a Property</span>
          </button>
        </div>
      </div>

      {/* Category Pills matching UI reference */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {CATEGORY_TABS.map((tab) => {
          const isActive = category === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleCategoryChange(tab.id)}
              className={`relative px-4 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer active:scale-95 ${
                isActive
                  ? 'text-white'
                  : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900'
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="properties-cat-pill"
                  transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                  className="absolute inset-0 rounded-full bg-[#0509F9]"
                />
              )}
              <span className="relative z-10">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Search & Quick Filter Row matching UI reference */}
      <section className="space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={locationQuery}
            onChange={(e) => updateParam('q', e.target.value)}
            placeholder="Search by location (Lekki, Yaba, Wuse II, Ikeja...)"
            className="w-full h-10 pl-10 pr-4 rounded-xl bg-white border border-slate-200 text-sm focus:outline-none focus:border-[#0509F9]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            value={priceRange}
            onChange={(e) => updateParam('price', e.target.value, 'any')}
            aria-label="Price range"
            className="h-9 px-3 rounded-full bg-white border border-slate-200 text-slate-700 font-medium focus:outline-none focus:border-[#0509F9]"
          >
            <option value="any">Price: Any</option>
            <option value="0-200000">Up to ₦200,000</option>
            <option value="200000-2000000">₦200,000 – ₦2,000,000</option>
            <option value="2000000-5000000">₦2,000,000 – ₦5,000,000</option>
            <option value="5000000+">₦5,000,000+</option>
          </select>

          <select
            value={bedroomsFilter}
            onChange={(e) => updateParam('beds', e.target.value, 'any')}
            aria-label="Bedrooms"
            className="h-9 px-3 rounded-full bg-white border border-slate-200 text-slate-700 font-medium focus:outline-none focus:border-[#0509F9]"
          >
            <option value="any">Bedrooms: Any</option>
            <option value="1">1+ Bedroom</option>
            <option value="2">2+ Bedrooms</option>
            <option value="3">3+ Bedrooms</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) => updateParam('sort', e.target.value, 'latest')}
            aria-label="Sort listings"
            className="h-9 px-3 rounded-full bg-white border border-slate-200 text-slate-700 font-medium focus:outline-none focus:border-[#0509F9]"
          >
            <option value="latest">Sort: Latest</option>
            <option value="price-asc">Price: Lowest</option>
            <option value="price-desc">Price: Highest</option>
            <option value="relevance">Relevance</option>
          </select>

          {(category !== 'all' || locationQuery || stateFilter !== 'All' || bedroomsFilter !== 'any' || furnishingFilter !== 'All' || priceRange !== 'any') && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 h-9 px-3 rounded-full bg-white border border-slate-200 text-[#0509F9] font-semibold cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          )}
        </div>

        <CollapsePanel isOpen={showAdvanced}>
          <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block font-semibold text-slate-600 mb-1">State</label>
              <select
                value={stateFilter}
                onChange={(e) => updateParam('state', e.target.value, 'All')}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-[#0509F9]"
              >
                <option value="All">All States</option>
                <option value="Lagos">Lagos</option>
                <option value="FCT Abuja">FCT Abuja</option>
                <option value="Ogun">Ogun</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Furnishing</label>
              <select
                value={furnishingFilter}
                onChange={(e) => updateParam('furnishing', e.target.value, 'All')}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-[#0509F9]"
              >
                <option value="All">Any Furnishing</option>
                <option value="Furnished">Furnished</option>
                <option value="Semi-Furnished">Semi-Furnished</option>
                <option value="Unfurnished">Unfurnished</option>
              </select>
            </div>
          </div>
        </CollapsePanel>
      </section>

      {/* 2-Column Mobile / 3-Column Desktop Grid matching UI reference */}
      {isInitialFeedLoading && approvedListings.length === 0 ? (
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3.5 sm:gap-5">
          {Array.from({ length: 6 }).map((_, idx) => (
            <PropertyCardSkeleton key={idx} />
          ))}
        </div>
      ) : filtered.length > 0 ? (
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3.5 sm:gap-5">
          {filtered.map((property, idx) => (
            <motion.div
              key={property.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.22,
                delay: Math.min(idx * 0.025, 0.16),
                ease: EASE_SMOOTH,
              }}
            >
              <PropertyCard property={property} />
            </motion.div>
          ))}
        </div>
      ) : (
        <motion.div
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.2, ease: EASE_SMOOTH }}
          className="bg-white border border-slate-200 rounded-2xl p-10 text-center"
        >
          <Building2 className="w-9 h-9 text-slate-300 mx-auto mb-3" />
          <h2 className="font-display font-semibold text-base text-slate-900">
            No matching properties found
          </h2>
          <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
            Try clearing your price ceiling or widening your search across Lagos, Abuja, or Ogun.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-4 px-4 py-2 rounded-full bg-[#0509F9] text-white text-xs font-semibold active:scale-95 transition-transform cursor-pointer"
          >
            Reset Filters
          </button>
        </motion.div>
      )}

      <PropertyRequestModal
        isOpen={showRequestModal}
        onClose={() => setShowRequestModal(false)}
      />
    </div>
  );
};
