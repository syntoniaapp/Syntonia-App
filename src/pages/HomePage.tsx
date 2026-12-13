import React from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import {
  AlertCircle,
  ArrowRight,
  BedDouble,
  Building2,
  Flame,
  Home as HomeIcon,
  RefreshCw,
  Store,
  Users,
} from 'lucide-react';
import { useSyntonia } from '../context/SyntoniaContext';
import {
  useNavigationHistory,
  useRestoreScrollOnReady,
} from '../context/NavigationHistoryContext';
import {
  DEMO_OPPORTUNITIES,
  DEMO_TRENDING_TOPICS,
  FEATURED_SPACE_ADS,
} from '../data/communityData';
import { ImageWithFallback } from '../components/common/ImageWithFallback';
import { PropertyCard } from '../components/properties/PropertyCard';
import { SocialPostCard } from '../components/community/SocialPostCard';
import { FeaturedSpaceBanner } from '../components/home/FeaturedSpaceBanner';
import { HomePostComposer } from '../components/community/HomePostComposer';
import { PullToRefresh } from '../components/home/PullToRefresh';
import { PropertyCardSkeleton, SocialPostSkeleton } from '../components/common/Skeletons';
import { EASE_SMOOTH } from '../components/common/MotionPrimitives';
import { isSupabaseAuthConfigured } from '../services/authService';

export const HomePage: React.FC = () => {
  const {
    properties,
    propertiesLoading,
    propertiesError,
    posts,
    refreshHomeFeed,
    isInitialFeedLoading,
  } = useSyntonia();
  const { lastNavigationType } = useNavigationHistory();
  const prefersReduced = useReducedMotion();
  const isReturningBack = lastNavigationType === 'POP';
  const skipEntrance = Boolean(prefersReduced || isReturningBack);

  useRestoreScrollOnReady(!isInitialFeedLoading);

  const supabaseActive = isSupabaseAuthConfigured();
  const approvedAvailableProperties = properties.filter(
    (p) => p.approvalStatus === 'Approved' && p.availability === 'Available'
  );
  const nearYouProperties = approvedAvailableProperties.slice(0, 4);
  const showPropertiesSkeleton =
    (isInitialFeedLoading || propertiesLoading) && nearYouProperties.length === 0;
  const featuredAd = FEATURED_SPACE_ADS[0];

  const quickShortcuts = [
    { label: 'Apartments', to: '/properties?cat=apartments', icon: HomeIcon },
    { label: 'Shortlets', to: '/properties?cat=shortlets', icon: BedDouble },
    { label: 'Offices & Shops', to: '/properties?cat=offices', icon: Store },
    { label: 'Roommates', to: '/roommates', icon: Users },
  ];

  return (
    <PullToRefresh onRefresh={refreshHomeFeed}>
      <div className="space-y-5 sm:space-y-8">
        {/* 2. Property Category Shortcuts (All 4 in ONE compact horizontal row on mobile) */}
        <section aria-label="Property Category Shortcuts" className="grid grid-cols-4 gap-2 sm:gap-4">
          {quickShortcuts.map((item, idx) => {
            const Icon = item.icon;
            return (
              <motion.div
                key={item.label}
                initial={skipEntrance ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, delay: skipEntrance ? 0 : idx * 0.03, ease: EASE_SMOOTH }}
                whileTap={{ scale: 0.96 }}
              >
                <Link
                  to={item.to}
                  className="bg-white border border-slate-200 rounded-xl sm:rounded-2xl p-2 sm:p-4 flex flex-col items-center justify-center text-center gap-1.5 sm:gap-2 hover:border-[#0509F9] hover:shadow-xs transition-all min-w-0 h-full"
                >
                  <div className="w-8 h-8 sm:w-11 sm:h-11 rounded-lg sm:rounded-xl bg-[#EEF1FF] text-[#0509F9] flex items-center justify-center shrink-0 transition-transform group-hover:scale-105">
                    <Icon className="w-4 h-4 sm:w-5 sm:h-5" />
                  </div>
                  <span className="font-display font-semibold text-[10px] sm:text-xs text-slate-800 leading-tight line-clamp-2">
                    {item.label}
                  </span>
                </Link>
              </motion.div>
            );
          })}
        </section>

        {/* 3. Properties Near You */}
        <section className="space-y-3 sm:space-y-3.5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display font-bold text-base sm:text-lg text-[#0B1238]">
                Properties Near You
              </h2>
              <p className="hidden sm:block text-xs text-slate-500">
                {supabaseActive
                  ? 'Available approved listings across Nigeria · Private partner phone numbers protected'
                  : 'Sample listings across Lagos, Abuja & Ogun · Private partner phone numbers protected'}
              </p>
            </div>
            <Link
              to="/properties"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0509F9] hover:underline whitespace-nowrap transition-transform active:scale-95"
            >
              <span>See All</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {showPropertiesSkeleton ? (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
              {Array.from({ length: 4 }).map((_, i) => (
                <PropertyCardSkeleton key={i} />
              ))}
            </div>
          ) : propertiesError && nearYouProperties.length === 0 ? (
            <div className="bg-white border border-rose-200 rounded-2xl p-6 text-center space-y-2.5">
              <AlertCircle className="w-7 h-7 text-rose-500 mx-auto" />
              <p className="font-display font-semibold text-sm text-slate-900">
                Unable to load properties
              </p>
              <p className="text-xs text-slate-600 max-w-md mx-auto">{propertiesError}</p>
              <button
                type="button"
                onClick={() => void refreshHomeFeed().catch(() => {})}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#0509F9] text-white text-xs font-semibold hover:bg-[#0407d4] cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Try Again</span>
              </button>
            </div>
          ) : nearYouProperties.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center space-y-2">
              <Building2 className="w-7 h-7 text-slate-300 mx-auto" />
              <p className="font-display font-semibold text-sm text-slate-900">
                No available properties right now
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Check the full Property Marketplace or submit a property request for tailored matches.
              </p>
              <Link
                to="/properties"
                className="inline-flex items-center px-4 py-2 rounded-full bg-[#0509F9] text-white text-xs font-semibold hover:bg-[#0407d4]"
              >
                Browse Marketplace
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
              {nearYouProperties.map((property, idx) => (
                <motion.div
                  key={property.id}
                  initial={skipEntrance ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.22,
                    delay: skipEntrance ? 0 : idx * 0.04,
                    ease: EASE_SMOOTH,
                  }}
                >
                  <PropertyCard property={property} />
                </motion.div>
              ))}
            </div>
          )}
        </section>

        {/* 4. Featured Space (Compact on mobile, full banner on desktop) */}
        {featuredAd && <FeaturedSpaceBanner ad={featuredAd} />}

        {/* 5. Trending on Syntonía (Desktop Homepage only — relocated to Discover on Mobile) */}
        <section className="hidden lg:block space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-lg text-[#0B1238] flex items-center gap-1.5">
              <span>Trending on Syntonía</span>
              <Flame className="w-4 h-4 text-[#0509F9]" />
            </h2>
            <Link
              to="/discover"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0509F9] hover:underline whitespace-nowrap"
            >
              <span>See All</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-3.5">
            {DEMO_TRENDING_TOPICS.slice(0, 6).map((topic, idx) => (
              <motion.div
                key={topic.id}
                initial={skipEntrance ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.2,
                  delay: skipEntrance ? 0 : Math.min(idx * 0.03, 0.15),
                  ease: EASE_SMOOTH,
                }}
                whileTap={{ scale: 0.99 }}
              >
                <Link
                  to={`/discover?tag=${encodeURIComponent(topic.tag)}`}
                  className="group bg-white border border-slate-200 hover:border-[#0509F9] hover:shadow-xs rounded-2xl p-3 flex items-center gap-3.5 transition-all"
                >
                  <div className="w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-xl overflow-hidden bg-slate-100 shrink-0">
                    <ImageWithFallback
                      src={topic.thumbnail}
                      alt={topic.headline}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                    />
                  </div>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#0509F9] truncate">{topic.tag}</span>
                      <span className="text-[11px] text-slate-400 font-mono tabular-nums shrink-0">
                        {topic.uniqueParticipants.toLocaleString()} voices
                      </span>
                    </div>
                    <h3 className="font-display font-semibold text-sm text-[#0B1238] leading-snug line-clamp-2 group-hover:text-[#0509F9] transition-colors">
                      {topic.headline}
                    </h3>
                    <p className="text-[11px] text-slate-500 truncate">{topic.category}</p>
                  </div>
                </Link>
              </motion.div>
            ))}
          </div>
        </section>

        {/* 6. Create a Post (Desktop Homepage Composer) */}
        <div className="hidden lg:block">
          <HomePostComposer />
        </div>

        {/* 7. Social Media Timeline (No "Community Feed" heading & no "Opportunities" on Mobile) */}
        <section aria-label="Social Media Timeline" className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 space-y-3 sm:space-y-3.5">
            <div className="hidden lg:flex items-center justify-between">
              <h2 className="font-display font-bold text-lg text-[#0B1238]">
                Community Feed
              </h2>
              <Link
                to="/community"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#0509F9] hover:underline"
              >
                <span>Open Community</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="space-y-3 sm:space-y-3.5">
              {isInitialFeedLoading ? (
                Array.from({ length: 3 }).map((_, i) => <SocialPostSkeleton key={i} />)
              ) : (
                posts.map((post, idx) => (
                  <motion.div
                    key={post.id}
                    id={`feed-post-${post.id}`}
                    data-feed-post-id={post.id}
                    initial={skipEntrance ? false : { opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.22,
                      delay: skipEntrance ? 0 : Math.min(idx * 0.04, 0.16),
                      ease: EASE_SMOOTH,
                    }}
                  >
                    <SocialPostCard post={post} />
                  </motion.div>
                ))
              )}
            </div>
          </div>

          {/* Opportunities & Announcements (Desktop Homepage only — relocated to Discover on Mobile) */}
          <aside className="hidden lg:block lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-[#0B1238] flex items-center gap-2">
                <Building2 className="w-4 h-4 text-[#0509F9]" />
                <span>Opportunities & Announcements</span>
              </h3>
              <Link to="/discover" className="text-xs font-semibold text-[#0509F9] hover:underline">
                View all
              </Link>
            </div>

            <div className="divide-y divide-slate-100">
              {DEMO_OPPORTUNITIES.slice(0, 3).map((opp) => (
                <Link
                  key={opp.id}
                  to={`/discover?q=${encodeURIComponent(opp.title)}`}
                  className="block py-3 first:pt-0 last:pb-0 group"
                >
                  <p className="text-[11px] font-medium text-[#0509F9]">
                    {opp.category} · {opp.locationScope}
                  </p>
                  <p className="font-semibold text-sm text-slate-900 group-hover:text-[#0509F9] transition-colors mt-0.5">
                    {opp.title}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {opp.organization} · {opp.deadline}
                  </p>
                </Link>
              ))}
            </div>
          </aside>
        </section>
      </div>
    </PullToRefresh>
  );
};
