import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  Briefcase,
  Calendar,
  CheckCircle2,
  Flame,
  Hash,
  MapPin,
  MessageSquare,
  Search,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useSyntonia } from '../context/SyntoniaContext';
import { DEMO_OPPORTUNITIES, DEMO_TRENDING_TOPICS } from '../data/communityData';
import { isValidUuid, rankSuggestedAccountsByInterests } from '../services/onboardingService';
import { isSupabaseAuthConfigured } from '../services/authService';
import { OpportunityItem } from '../types/syntonia';
import { ImageWithFallback } from '../components/common/ImageWithFallback';
import { SocialPostCard } from '../components/community/SocialPostCard';
import {
  AnimatedModal,
  EASE_SMOOTH,
  SPRING_TACTILE,
} from '../components/common/MotionPrimitives';

const LOCATION_SCOPES: ('All' | OpportunityItem['locationScope'])[] = [
  'All',
  'Lagos',
  'Ogun State',
  'Abuja',
  'Nationwide',
  'International',
];

const OPPORTUNITY_CATEGORIES: ('All' | OpportunityItem['category'])[] = [
  'All',
  'Job',
  'Internship',
  'Scholarship',
  'Grant',
  'Business Opportunity',
  'Startup Funding',
  'Event',
  'Educational Programme',
  'Community Announcement',
  'Remote Work',
];

const TRENDING_TAGS = [
  '#KemiDews',
  '#DanToTechChallenge',
  '#LagosOpportunities',
  '#NaijaCreators',
  '#RentInNigeria',
  '#Scholarships',
  '#Syntonia',
  '#RealEstate',
];

export const DiscoverPage: React.FC = () => {
  const {
    user,
    posts,
    suggestedAccounts,
    toggleFollowByUsername,
    isFollowingHandle,
  } = useSyntonia();

  const orderedSuggestedAccounts = useMemo(() => {
    if (!user.interests || user.interests.length === 0) {
      return suggestedAccounts;
    }
    return rankSuggestedAccountsByInterests(suggestedAccounts, user.interests);
  }, [suggestedAccounts, user.interests]);
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedTag = searchParams.get('tag') || '';
  const searchQuery = (searchParams.get('q') || '').trim();

  const paramLoc = searchParams.get('loc') as ('All' | OpportunityItem['locationScope']) | null;
  const locationScope: 'All' | OpportunityItem['locationScope'] =
    paramLoc && LOCATION_SCOPES.includes(paramLoc) ? paramLoc : 'All';
  const paramOppCat = searchParams.get('oppCat') as ('All' | OpportunityItem['category']) | null;
  const oppCategory: 'All' | OpportunityItem['category'] =
    paramOppCat && OPPORTUNITY_CATEGORIES.includes(paramOppCat) ? paramOppCat : 'All';

  const [localQuery, setLocalQuery] = useState(searchQuery);
  const [showAllTrending, setShowAllTrending] = useState(false);
  const [showAllOpportunities, setShowAllOpportunities] = useState(false);
  const [activeOpportunity, setActiveOpportunity] = useState<OpportunityItem | null>(null);
  const [appliedOpportunityIds, setAppliedOpportunityIds] = useState<string[]>([]);
  const [followError, setFollowError] = useState<string | null>(null);

  useEffect(() => {
    setLocalQuery(searchQuery);
  }, [searchQuery]);

  const updateDiscoverParam = (key: string, value: string, defaultValue = '') => {
    const next = new URLSearchParams(searchParams);
    if (!value || value === defaultValue) {
      next.delete(key);
    } else {
      next.set(key, value);
    }
    setSearchParams(next, { replace: true });
  };

  const handleDiscoverSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = localQuery.trim();
    const next = new URLSearchParams(searchParams);
    next.delete('q');
    next.delete('tag');
    if (q) {
      if (q.startsWith('#')) {
        next.set('tag', q);
      } else {
        next.set('q', q);
      }
    }
    setSearchParams(next, { replace: true });
  };

  const filteredOpportunities = useMemo(() => {
    return DEMO_OPPORTUNITIES.filter((opp) => {
      const matchesLocation = locationScope === 'All' || opp.locationScope === locationScope;
      const matchesCategory = oppCategory === 'All' || opp.category === oppCategory;
      return matchesLocation && matchesCategory;
    });
  }, [locationScope, oppCategory]);

  const visibleOpportunities = useMemo(() => {
    if (showAllOpportunities || locationScope !== 'All' || oppCategory !== 'All') {
      return filteredOpportunities;
    }
    return filteredOpportunities.slice(0, 5);
  }, [filteredOpportunities, locationScope, oppCategory, showAllOpportunities]);

  const visibleTrendingTopics = useMemo(() => {
    return showAllTrending ? DEMO_TRENDING_TOPICS : DEMO_TRENDING_TOPICS.slice(0, 6);
  }, [showAllTrending]);

  const taggedPosts = useMemo(() => {
    if (!selectedTag) return [];
    const normalized = selectedTag.toLowerCase();
    return posts.filter(
      (p) =>
        p.hashtags.some((h) => h.toLowerCase() === normalized) ||
        p.content.toLowerCase().includes(normalized.replace('#', ''))
    );
  }, [posts, selectedTag]);

  const socialSearchResults = useMemo(() => {
    if (!searchQuery) return null;
    const q = searchQuery.toLowerCase();
    const qTag = q.startsWith('#') ? q : `#${q}`;

    // 1. People & Profiles (excluding properties/roommates)
    const accountMap = new Map<
      string,
      {
        id: string;
        name: string;
        handle: string;
        initials: string;
        bio: string;
        state: string;
        pulse: number;
        isOfficial?: boolean;
        suggestedAccountId?: string;
        isFollowing?: boolean;
      }
    >();

    for (const acc of suggestedAccounts) {
      accountMap.set(acc.handle.toLowerCase(), {
        id: acc.id,
        name: acc.name,
        handle: acc.handle,
        initials: acc.initials,
        bio: acc.bio,
        state: acc.state,
        pulse: acc.pulse,
        isOfficial: acc.isOfficial,
        suggestedAccountId: acc.id,
        isFollowing: acc.isFollowing,
      });
    }

    for (const post of posts) {
      const key = post.authorHandle.toLowerCase();
      if (!accountMap.has(key)) {
        accountMap.set(key, {
          id: post.authorId || key,
          name: post.authorName,
          handle: post.authorHandle,
          initials: post.authorInitials,
          bio: post.authorRole || 'Community contributor',
          state: post.authorState,
          pulse: post.authorPulse,
          isOfficial: post.isOfficial,
        });
      }
    }

    const matchingPeople = Array.from(accountMap.values()).filter((person) =>
      `${person.name} ${person.handle} ${person.bio} ${person.state}`.toLowerCase().includes(q)
    );

    // 2. Hashtags & Trending Topics
    const tagSet = new Set<string>(TRENDING_TAGS);
    for (const t of DEMO_TRENDING_TOPICS) tagSet.add(t.tag);
    for (const p of posts) {
      for (const h of p.hashtags) tagSet.add(h);
    }

    const matchingHashtags = Array.from(tagSet).filter(
      (tag) => tag.toLowerCase().includes(q) || tag.toLowerCase().includes(qTag)
    );

    const matchingTopics = DEMO_TRENDING_TOPICS.filter((topic) =>
      `${topic.headline} ${topic.tag} ${topic.category} ${topic.summary}`.toLowerCase().includes(q)
    );

    // 3. Posts & Discussions
    const matchingPosts = posts.filter((post) => {
      const commentsText = post.comments
        .map((c) => `${c.authorName} ${c.authorHandle} ${c.content}`)
        .join(' ');
      const hay = `${post.content} ${post.authorName} ${post.authorHandle} ${post.authorRole || ''} ${post.authorState} ${post.category} ${post.hashtags.join(' ')} ${commentsText}`.toLowerCase();
      return hay.includes(q);
    });

    // 4. Opportunities & Announcements
    const matchingOpportunities = DEMO_OPPORTUNITIES.filter((opp) =>
      `${opp.title} ${opp.category} ${opp.organization} ${opp.locationScope} ${opp.summary} ${opp.eligibility || ''}`
        .toLowerCase()
        .includes(q)
    );

    const totalCount =
      matchingPeople.length +
      matchingHashtags.length +
      matchingTopics.length +
      matchingPosts.length +
      matchingOpportunities.length;

    return {
      matchingPeople,
      matchingHashtags,
      matchingTopics,
      matchingPosts,
      matchingOpportunities,
      totalCount,
    };
  }, [posts, searchQuery, suggestedAccounts]);

  const selectTag = (tag: string) => {
    const next = new URLSearchParams(searchParams);
    next.delete('q');
    if (tag === selectedTag && !searchQuery) {
      next.delete('tag');
    } else {
      next.set('tag', tag);
    }
    setSearchParams(next, { replace: true });
  };

  const clearSearch = () => {
    setLocalQuery('');
    const next = new URLSearchParams(searchParams);
    next.delete('q');
    next.delete('tag');
    setSearchParams(next, { replace: true });
  };

  const handleMarkApplied = (id: string) => {
    setAppliedOpportunityIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  };

  return (
    <div className="space-y-6">
      {/* 1. Header + Prominent Social & Community Search Bar */}
      <section className="space-y-4">
        <div>
          <h1 className="font-display font-bold text-2xl sm:text-3xl text-[#0B1238]">
            Discover
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-1">
            Search people, trending topics, #hashtags, discussions, and Nigerian opportunities.
          </p>
        </div>

        <form
          onSubmit={handleDiscoverSearch}
          className="flex items-center relative max-w-2xl"
        >
          <Search className="w-4 h-4 text-slate-400 absolute left-4 pointer-events-none" />
          <input
            type="search"
            aria-label="Search people, topics, hashtags, and discussions"
            value={localQuery}
            onChange={(e) => setLocalQuery(e.target.value)}
            placeholder="Search people, @handles, #hashtags, topics, or opportunities..."
            className="w-full h-11 sm:h-12 pl-11 pr-24 rounded-full bg-white border border-slate-200 focus:border-[#0509F9] focus:outline-none text-sm text-slate-900 shadow-xs transition-colors"
          />
          {localQuery && (
            <button
              type="button"
              onClick={clearSearch}
              aria-label="Clear search query"
              className="absolute right-20 p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <button
            type="submit"
            className="absolute right-1.5 px-4 py-2 rounded-full bg-[#0509F9] text-white text-xs font-semibold hover:bg-[#0407d4] active:scale-95 transition-all cursor-pointer"
          >
            Search
          </button>
        </form>
      </section>

      {socialSearchResults ? (
        <div className="space-y-6">
          {/* Active Social Search Summary Header */}
          <div className="bg-white border border-slate-200 rounded-2xl px-4 sm:px-5 py-3.5 sm:py-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-[#0B1238]">
                Community results for <span className="text-[#0509F9]">"{searchQuery}"</span>
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                Showing people, posts, hashtags, trending topics, and opportunities.
              </p>
            </div>
            <button
              type="button"
              onClick={clearSearch}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#F2F4F8] text-xs font-semibold text-slate-700 hover:text-[#0509F9] transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>Clear search</span>
            </button>
          </div>

          {socialSearchResults.totalCount === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 sm:p-10 text-center space-y-2">
              <MessageSquare className="w-9 h-9 text-slate-300 mx-auto" />
              <h2 className="font-display font-semibold text-base text-slate-900">
                No community results found for "{searchQuery}"
              </h2>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Try another keyword, username, or #hashtag. Looking for apartments, shortlets, offices, or shops?{' '}
                <Link to="/properties" className="text-[#0509F9] font-semibold hover:underline">
                  Search in Properties
                </Link>
                .
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-8 space-y-6">
                {/* Matching Posts & Discussions */}
                {socialSearchResults.matchingPosts.length > 0 && (
                  <section className="space-y-3">
                    <h2 className="font-display font-bold text-base text-[#0B1238] flex items-center gap-2">
                      <MessageSquare className="w-4 h-4 text-[#0509F9]" />
                      <span>Posts & Discussions ({socialSearchResults.matchingPosts.length})</span>
                    </h2>
                    <div className="space-y-3.5">
                      {socialSearchResults.matchingPosts.map((post) => (
                        <SocialPostCard key={post.id} post={post} onSelectHashtag={selectTag} />
                      ))}
                    </div>
                  </section>
                )}

                {/* Matching Trending Topics & Hashtags */}
                {(socialSearchResults.matchingHashtags.length > 0 ||
                  socialSearchResults.matchingTopics.length > 0) && (
                  <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
                    <h2 className="font-display font-bold text-base text-[#0B1238] flex items-center gap-2">
                      <Flame className="w-4 h-4 text-[#0509F9]" />
                      <span>Hashtags & Trending Topics</span>
                    </h2>

                    {socialSearchResults.matchingHashtags.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {socialSearchResults.matchingHashtags.map((tag) => (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => selectTag(tag)}
                            className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-[#EEF1FF] text-[#0509F9] text-xs font-semibold hover:bg-[#dfe5ff] transition-colors cursor-pointer"
                          >
                            <Hash className="w-3 h-3" />
                            <span>{tag.replace(/^#/, '')}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    {socialSearchResults.matchingTopics.length > 0 && (
                      <div className="divide-y divide-slate-100">
                        {socialSearchResults.matchingTopics.map((topic) => (
                          <button
                            key={topic.id}
                            type="button"
                            onClick={() => selectTag(topic.tag)}
                            className="w-full py-3 first:pt-0 last:pb-0 text-left hover:bg-slate-50 -mx-2 px-2 rounded-xl transition-colors cursor-pointer flex items-center gap-3"
                          >
                            <div className="w-12 h-12 rounded-lg overflow-hidden bg-slate-100 shrink-0">
                              <ImageWithFallback
                                src={topic.thumbnail}
                                alt={topic.headline}
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="font-semibold text-sm text-slate-900 line-clamp-2">
                                {topic.headline}
                              </p>
                              <p className="text-xs text-slate-500 mt-0.5">
                                <span className="text-[#0509F9] font-semibold">{topic.tag}</span> ·{' '}
                                {topic.category} ·{' '}
                                <span className="font-mono tabular-nums">
                                  {topic.uniqueParticipants.toLocaleString()} voices
                                </span>
                              </p>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </section>
                )}

                {/* Matching Opportunities */}
                {socialSearchResults.matchingOpportunities.length > 0 && (
                  <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
                    <h2 className="font-display font-bold text-base text-[#0B1238] flex items-center gap-2">
                      <Briefcase className="w-4 h-4 text-[#0509F9]" />
                      <span>Opportunities & Announcements ({socialSearchResults.matchingOpportunities.length})</span>
                    </h2>
                    <div className="divide-y divide-slate-100">
                      {socialSearchResults.matchingOpportunities.map((opp) => (
                        <div key={opp.id} className="py-3.5 first:pt-0 last:pb-0 space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                            <span className="font-semibold text-[#0509F9]">
                              {opp.category} · {opp.organization}
                            </span>
                            <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                              <MapPin className="w-3.5 h-3.5 text-[#0509F9]" />
                              {opp.locationScope}
                            </span>
                          </div>
                          <h3 className="font-display font-semibold text-sm text-slate-900">
                            {opp.title}
                          </h3>
                          <p className="text-xs text-slate-600 leading-relaxed">{opp.summary}</p>
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                            <p className="text-[11px] font-mono text-slate-400">
                              Deadline: {opp.deadline}
                            </p>
                            <button
                              type="button"
                              onClick={() => setActiveOpportunity(opp)}
                              className="text-xs font-semibold text-[#0509F9] hover:underline cursor-pointer"
                            >
                              View Details
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                )}
              </div>

              {/* Right: Matching People & Profiles */}
              <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
                <h2 className="font-display font-bold text-base text-[#0B1238] flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#0509F9]" />
                  <span>People & Profiles ({socialSearchResults.matchingPeople.length})</span>
                </h2>
                {followError && (
                  <p role="alert" className="text-xs font-medium text-rose-600">
                    {followError}
                  </p>
                )}
                {socialSearchResults.matchingPeople.length > 0 ? (
                  <div className="space-y-3.5">
                    {socialSearchResults.matchingPeople.map((person) => (
                      <div
                        key={person.id}
                        className="flex items-start justify-between gap-3 pb-3.5 border-b border-slate-100 last:border-b-0 last:pb-0"
                      >
                        <Link
                          to={`/u/${encodeURIComponent(person.handle.replace(/^@+/, ''))}`}
                          className="flex items-start gap-2.5 min-w-0 group"
                        >
                          <div
                            className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                              person.isOfficial ? 'bg-[#0509F9] text-white' : 'bg-[#0B1238] text-white'
                            }`}
                          >
                            {person.initials}
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900 group-hover:text-[#0509F9] truncate">
                              {person.name}
                            </p>
                            <p className="text-xs text-slate-500 truncate">
                              {person.handle} · Pulse <span className="font-mono">{person.pulse}</span>
                            </p>
                            <p className="text-xs text-slate-600 mt-1 line-clamp-2">{person.bio}</p>
                          </div>
                        </Link>
                        {(() => {
                          const hasUuid = isValidUuid(person.id);
                          if (isSupabaseAuthConfigured() && !hasUuid) {
                            return null;
                          }
                          const following = isFollowingHandle(person.handle) || Boolean(person.isFollowing);
                          return (
                            <button
                              type="button"
                              onClick={() => {
                                setFollowError(null);
                                void toggleFollowByUsername(person.handle, {
                                  targetUserId: hasUuid ? person.id : undefined,
                                  onError: setFollowError,
                                });
                              }}
                              className={`shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                                following
                                  ? 'bg-slate-100 text-slate-800 hover:bg-slate-200'
                                  : 'bg-[#0509F9] text-white hover:bg-[#0407d4]'
                              }`}
                            >
                              {following ? (
                                <>
                                  <UserCheck className="w-3.5 h-3.5" />
                                  <span>Following</span>
                                </>
                              ) : (
                                <>
                                  <UserPlus className="w-3.5 h-3.5" />
                                  <span>Follow</span>
                                </>
                              )}
                            </button>
                          );
                        })()}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">
                    No matching people or usernames for "{searchQuery}".
                  </p>
                )}
              </aside>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 space-y-6">
            {/* Quick Hashtag Discovery */}
            <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-bold text-sm sm:text-base text-[#0B1238]">
                  Popular Hashtags
                </h2>
                {selectedTag && (
                  <button
                    type="button"
                    onClick={clearSearch}
                    className="text-xs font-semibold text-[#0509F9] hover:underline cursor-pointer"
                  >
                    Clear {selectedTag}
                  </button>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                {TRENDING_TAGS.map((tag) => {
                  const active = selectedTag.toLowerCase() === tag.toLowerCase();
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => selectTag(tag)}
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#0509F9] text-white'
                          : 'bg-[#EEF1FF] text-[#0509F9] hover:bg-[#dfe5ff]'
                      }`}
                    >
                      {tag}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Tagged Posts when user clicks a hashtag or Trending topic */}
            {selectedTag && (
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-display font-bold text-base sm:text-lg text-[#0B1238]">
                    Discussions for {selectedTag} ({taggedPosts.length})
                  </h2>
                  <button
                    type="button"
                    onClick={clearSearch}
                    className="text-xs font-semibold text-slate-500 hover:text-[#0509F9] cursor-pointer"
                  >
                    Close filter
                  </button>
                </div>
                {taggedPosts.length > 0 ? (
                  <div className="space-y-3.5">
                    {taggedPosts.map((post) => (
                      <SocialPostCard key={post.id} post={post} onSelectHashtag={selectTag} />
                    ))}
                  </div>
                ) : (
                  <div className="bg-white border border-slate-200 rounded-2xl p-6 text-sm text-slate-600">
                    No discussions tagged {selectedTag} yet.
                  </div>
                )}
              </section>
            )}

            {/* 2. Trending on Syntonía */}
            <section className="space-y-3.5">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-bold text-lg text-[#0B1238] flex items-center gap-1.5">
                  <span>Trending on Syntonía</span>
                  <Flame className="w-4 h-4 text-[#0509F9]" />
                </h2>
                <button
                  type="button"
                  onClick={() => setShowAllTrending((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#0509F9] hover:underline cursor-pointer"
                >
                  <span>{showAllTrending ? 'Show Compact' : 'See All'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {visibleTrendingTopics.map((topic, idx) => {
                  const isActive = selectedTag.toLowerCase() === topic.tag.toLowerCase();
                  return (
                    <motion.button
                      key={topic.id}
                      type="button"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: 0.2,
                        delay: Math.min(idx * 0.025, 0.14),
                        ease: EASE_SMOOTH,
                      }}
                      whileHover={{ y: -1 }}
                      whileTap={{ scale: 0.985 }}
                      onClick={() => selectTag(topic.tag)}
                      className={`group text-left bg-white border rounded-2xl p-3 flex items-center gap-3 transition-colors cursor-pointer ${
                        isActive
                          ? 'border-[#0509F9] ring-1 ring-[#0509F9]/20'
                          : 'border-slate-200 hover:border-[#0509F9]'
                      }`}
                    >
                      <div className="w-16 h-16 rounded-xl overflow-hidden bg-slate-100 shrink-0">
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
                    </motion.button>
                  );
                })}
              </div>
            </section>

            {/* 3. Opportunities & Announcements */}
            <section
              id="opportunities-section"
              className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-display font-bold text-lg text-[#0B1238] flex items-center gap-2">
                    <Briefcase className="w-4 h-4 text-[#0509F9]" />
                    <span>Opportunities & Announcements</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Jobs, internships, scholarships, grants, startup funding, business leads, events & community updates.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAllOpportunities((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#0509F9] hover:underline whitespace-nowrap cursor-pointer shrink-0"
                >
                  <span>{showAllOpportunities ? 'Show Less' : 'See All'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Category Filter */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {OPPORTUNITY_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => updateDiscoverParam('oppCat', cat, 'All')}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                      oppCategory === cat
                        ? 'bg-[#0509F9] text-white'
                        : 'bg-[#EEF1FF]/70 text-slate-700 hover:text-[#0509F9]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              {/* Location Filter */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {LOCATION_SCOPES.map((scope) => (
                  <button
                    key={scope}
                    type="button"
                    onClick={() => updateDiscoverParam('loc', scope, 'All')}
                    className={`px-3 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                      locationScope === scope
                        ? 'bg-[#0B1238] text-white'
                        : 'bg-[#F2F4F8] text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {scope}
                  </button>
                ))}
              </div>

              {visibleOpportunities.length > 0 ? (
                <div className="divide-y divide-slate-100">
                  {visibleOpportunities.map((opp) => {
                    const isApplied = appliedOpportunityIds.includes(opp.id);
                    return (
                      <div key={opp.id} className="py-3.5 first:pt-0 last:pb-0 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-[#0509F9]">
                            {opp.category} · {opp.organization}
                          </span>
                          <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                            <MapPin className="w-3.5 h-3.5 text-[#0509F9]" />
                            {opp.locationScope}
                          </span>
                        </div>
                        <h3 className="font-display font-semibold text-sm sm:text-base text-[#0B1238]">
                          {opp.title}
                        </h3>
                        <p className="text-xs text-slate-600 leading-relaxed">{opp.summary}</p>
                        {opp.eligibility && (
                          <p className="text-[11px] text-slate-500">
                            <strong className="text-slate-700">Eligibility:</strong> {opp.eligibility}
                          </p>
                        )}
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-slate-400">
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="w-3 h-3" />
                              Deadline: {opp.deadline}
                            </span>
                            {opp.publishedAt && <span>Posted {opp.publishedAt}</span>}
                          </div>
                          <button
                            type="button"
                            onClick={() => setActiveOpportunity(opp)}
                            className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                              isApplied
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-[#EEF1FF] text-[#0509F9] hover:bg-[#dfe5ff]'
                            }`}
                          >
                            {isApplied ? (
                              <>
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Interest Logged</span>
                              </>
                            ) : (
                              <>
                                <span>View & Apply</span>
                                <ArrowRight className="w-3 h-3" />
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-slate-500 py-4">
                  No opportunities match this category and location combination yet.
                </p>
              )}
            </section>
          </div>

          {/* Right: Suggested Accounts */}
          <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
            <div>
              <h2 className="font-display font-bold text-base text-[#0B1238]">
                Suggested Accounts
              </h2>
              {user.interests && user.interests.length > 0 && (
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Personalised from your interests
                </p>
              )}
            </div>
            {followError && (
              <p role="alert" className="text-xs font-medium text-rose-600">
                {followError}
              </p>
            )}
            <div className="space-y-3.5">
              {orderedSuggestedAccounts.map((acc) => (
                <div
                  key={acc.id}
                  className="flex items-start justify-between gap-3 pb-3.5 border-b border-slate-100 last:border-b-0 last:pb-0"
                >
                  <Link
                    to={`/u/${encodeURIComponent(acc.handle.replace(/^@+/, ''))}`}
                    className="flex items-start gap-2.5 min-w-0 group"
                  >
                    <div
                      className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                        acc.isOfficial ? 'bg-[#0509F9] text-white' : 'bg-[#0B1238] text-white'
                      }`}
                    >
                      {acc.initials}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 group-hover:text-[#0509F9] truncate">{acc.name}</p>
                      <p className="text-xs text-slate-500 truncate">
                        {acc.handle} · Pulse <span className="font-mono">{acc.pulse}</span>
                      </p>
                      <p className="text-xs text-slate-600 mt-1 line-clamp-2">{acc.bio}</p>
                    </div>
                  </Link>
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.94 }}
                    transition={SPRING_TACTILE}
                    onClick={() => {
                      setFollowError(null);
                      void toggleFollowByUsername(acc.handle, {
                        targetUserId: isValidUuid(acc.id) ? acc.id : undefined,
                        onError: setFollowError,
                      });
                    }}
                    className={`shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                      isFollowingHandle(acc.handle)
                        ? 'bg-slate-100 text-slate-800 hover:bg-slate-200'
                        : 'bg-[#0509F9] text-white hover:bg-[#0407d4]'
                    }`}
                  >
                    <AnimatePresence mode="wait" initial={false}>
                      {isFollowingHandle(acc.handle) ? (
                        <motion.span
                          key="following"
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={{ opacity: 0 }}
                          transition={{ duration: 0.12 }}
                          className="inline-flex items-center gap-1"
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                          <span>Following</span>
                        </motion.span>
                      ) : (
                        <motion.span
                          key="follow"
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={{ opacity: 0 }}
                          transition={{ duration: 0.12 }}
                          className="inline-flex items-center gap-1"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          <span>Follow</span>
                        </motion.span>
                      )}
                    </AnimatePresence>
                  </motion.button>
                </div>
              ))}
            </div>
          </aside>
        </div>
      )}

      {/* Opportunity Detail & Application Modal */}
      <AnimatedModal
        isOpen={Boolean(activeOpportunity)}
        onClose={() => setActiveOpportunity(null)}
        ariaLabelledBy="opp-modal-title"
        maxWidthClass="max-w-lg"
      >
        {activeOpportunity && (
          <>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[#0509F9]">
                  {activeOpportunity.category} · {activeOpportunity.locationScope}
                </p>
                <h3
                  id="opp-modal-title"
                  className="font-display font-bold text-lg text-[#0B1238] mt-1"
                >
                  {activeOpportunity.title}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">{activeOpportunity.organization}</p>
              </div>
              <button
                type="button"
                onClick={() => setActiveOpportunity(null)}
                aria-label="Close opportunity details"
                className="w-8 h-8 rounded-full bg-slate-100 text-slate-700 flex items-center justify-center hover:bg-slate-200 active:scale-95 transition-all cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-sm text-slate-700 leading-relaxed">{activeOpportunity.summary}</p>

            <div className="bg-[#F6F7FB] rounded-xl p-3.5 space-y-1.5 text-xs text-slate-700">
              {activeOpportunity.eligibility && (
                <p>
                  <strong>Eligibility:</strong> {activeOpportunity.eligibility}
                </p>
              )}
              <p>
                <strong>Deadline / Window:</strong> {activeOpportunity.deadline}
              </p>
              {activeOpportunity.publishedAt && (
                <p>
                  <strong>Published:</strong> {activeOpportunity.publishedAt}
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setActiveOpportunity(null)}
                className="px-4 py-2 rounded-full border border-slate-200 text-xs font-semibold text-slate-700 active:scale-95 transition-transform cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  handleMarkApplied(activeOpportunity.id);
                  setActiveOpportunity(null);
                }}
                className="px-5 py-2 rounded-full bg-[#0509F9] text-white text-xs font-semibold hover:bg-[#0407d4] active:scale-95 transition-all cursor-pointer"
              >
                {appliedOpportunityIds.includes(activeOpportunity.id)
                  ? 'Application Saved'
                  : 'Apply / Express Interest'}
              </button>
            </div>
          </>
        )}
      </AnimatedModal>
    </div>
  );
};
