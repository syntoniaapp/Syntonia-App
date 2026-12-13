import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  DEMO_CONVERSATIONS,
  DEMO_COMPLAINTS,
  DEMO_NOTIFICATIONS,
  DEMO_PARTNER_ENQUIRIES,
  DEMO_PARTNER_MAINTENANCE,
  DEMO_PARTNER_RENTALS,
  INITIAL_DEMO_USER,
} from '../data/advocacyAndPartnerData';
import {
  DEMO_POSTS,
  DEMO_SUGGESTED_ACCOUNTS,
} from '../data/communityData';
import { DEMO_PROPERTIES } from '../data/propertiesData';
import { DEMO_ROOMMATES } from '../data/roommatesData';
import {
  AccountType,
  AdvocacyAttachment,
  AdvocacyComplaint,
  AppNotification,
  ComplaintCategory,
  ConversationThread,
  PartnerEnquiry,
  PartnerMaintenanceItem,
  PartnerRentalRecord,
  PartnerRole,
  PartnerVerificationStatus,
  PreferredContactMethod,
  PropertyCategoryOption,
  PropertyListing,
  PropertyRequestCurrency,
  PropertyRequestPeriod,
  PropertyRequestRecord,
  PropertyRequestSpecifications,
  PropertyRequestType,
  RoommateProfile,
  ScheduledPost,
  SocialPost,
  SuggestedAccount,
  UserProfileData,
} from '../types/syntonia';
import { supabase } from '../lib/supabase';
import {
  canAccessAdminDashboard,
  fetchCurrentSupabaseUser,
  isSupabaseAuthConfigured,
  signOutSupabase,
} from '../services/authService';
import {
  fetchEligibleCommunityAccounts,
  fetchFollowedProfileIds,
} from '../services/onboardingService';
import {
  fetchApprovedAvailableProperties,
  fetchPropertyCategories,
} from '../services/propertyService';
import {
  fetchMyPartnerApplicationStatus,
  submitPartnerApplication as submitPartnerApplicationToSupabase,
} from '../services/partnerService';

const DEMO_PROPERTY_CATEGORIES: PropertyCategoryOption[] = [
  { slug: 'apartments', label: 'Apartments', defaultDuration: 'per annum' },
  { slug: 'shortlets', label: 'Shortlets', defaultDuration: 'per night' },
  { slug: 'offices', label: 'Offices', defaultDuration: 'per annum' },
  { slug: 'shops', label: 'Shops', defaultDuration: 'per annum' },
];

interface NewPostInput {
  content: string;
  category: SocialPost['category'];
  hashtags: string[];
  mediaImage?: string;
  mediaImages?: string[];
  mediaVideoUrl?: string;
  mediaVideoName?: string;
  mediaVideoThumbnail?: string;
  mediaVideoDurationSec?: number;
  videoDuration?: string;
  hasVideoPlaceholder?: boolean;
}

interface NewComplaintInput {
  category: ComplaintCategory;
  propertyReference: string;
  description: string;
  dateOccurred: string;
  attachments?: AdvocacyAttachment[];
}

export interface NewPartnerApplication {
  fullName: string;
  email: string;
  phone: string;
  residentialAddress: string;
  state: string;
  role: PartnerRole;
  businessName: string;
  yearsExperience: string;
  areasOfOperation: string;
  propertiesManaged: string;
  idType: string;
  idNumberLast4: string;
  directRelationshipExplanation: string;
  directAuthAgreed: boolean;
}

export interface NewPropertyRequestInput {
  propertyType: PropertyRequestType;
  preferredState: string;
  preferredCity: string;
  preferredArea: string;
  preferredStreetsOrLandmarks?: string;
  budgetMin: number;
  budgetMax: number;
  currency: PropertyRequestCurrency;
  paymentPeriod: PropertyRequestPeriod;
  specifications: PropertyRequestSpecifications;
  additionalRequirements: string;
  requesterPhone: string;
  preferredContactMethod: PreferredContactMethod;
}

export interface HomeFeedRefreshResult {
  hasNewContent: boolean;
  newPropertiesCount: number;
  newPostsCount: number;
  updatedCount: number;
  updatedAt: string;
}

interface SyntoniaContextValue {
  user: UserProfileData;
  accountType: AccountType;
  isVerifiedAdmin: boolean;
  isAuthInitialized: boolean;
  isDemoAuthenticated: boolean;
  loginDemo: (email: string) => Promise<{ ok: boolean; error?: string }>;
  registerDemo: (payload: {
    fullName: string;
    username: string;
    email: string;
    dob: string;
    state: string;
    promoCode: string;
    acceptedTerms: boolean;
  }) => Promise<{ ok: boolean; error?: string }>;
  logoutDemo: () => Promise<void>;
  syncAuthUser: (nextUser: UserProfileData) => Promise<void>;
  updateProfile: (patch: Partial<UserProfileData>) => Promise<void>;

  properties: PropertyListing[];
  propertyCategories: PropertyCategoryOption[];
  propertiesLoading: boolean;
  propertiesError: string | null;
  propertyCategoriesError: string | null;
  savedPropertyIds: string[];
  isInitialFeedLoading: boolean;
  isRefreshingFeed: boolean;
  toggleSaveProperty: (propertyId: string) => void;
  submitPartnerProperty: (
    listing: Omit<PropertyListing, 'id' | 'referenceId' | 'createdAt' | 'approvalStatus' | 'verifiedBySyntonia'>
  ) => PropertyListing;
  refreshHomeFeed: () => Promise<HomeFeedRefreshResult>;

  posts: SocialPost[];
  scheduledPosts: ScheduledPost[];
  suggestedAccounts: SuggestedAccount[];
  followedAccountIds: string[];
  followedHandles: string[];
  fetchPostById: (postId: string) => Promise<SocialPost | null>;
  toggleLikePost: (postId: string) => void;
  toggleRepostPost: (postId: string) => void;
  toggleBookmarkPost: (postId: string) => void;
  sharePost: (postId: string) => Promise<void>;
  addCommentToPost: (postId: string, content: string, mediaImage?: string) => Promise<void>;
  toggleLikeComment: (postId: string, commentId: string) => Promise<void>;
  addReplyToComment: (
    postId: string,
    commentId: string,
    content: string,
    mediaImage?: string
  ) => Promise<void>;
  toggleLikeReply: (postId: string, commentId: string, replyId: string) => Promise<void>;
  createPost: (input: NewPostInput) => SocialPost;
  schedulePost: (input: NewPostInput & { scheduledFor: string }) => ScheduledPost;
  publishScheduledNow: (scheduledId: string) => void;
  cancelScheduledPost: (scheduledId: string) => void;
  toggleFollowAccount: (accountId: string) => Promise<void>;
  toggleFollowByUsername: (usernameOrHandle: string) => Promise<{
    isFollowing: boolean;
    targetFollowersCount?: number;
  } | null>;
  isFollowingHandle: (handleOrUsername: string) => boolean;

  myPropertyRequests: PropertyRequestRecord[];
  myPropertyRequestsLoading: boolean;
  submitPropertyRequest: (input: NewPropertyRequestInput) => Promise<{
    request: PropertyRequestRecord;
    message: string;
  }>;
  fetchMyPropertyRequests: () => Promise<PropertyRequestRecord[]>;
  cancelPropertyRequest: (requestId: string) => Promise<PropertyRequestRecord>;

  roommates: RoommateProfile[];
  toggleRoommateInterest: (roommateId: string) => void;
  addRoommateProfile: (
    profile: Omit<RoommateProfile, 'id' | 'initials' | 'compatibilityScore' | 'pulseScore' | 'isActive'>
  ) => void;

  complaints: AdvocacyComplaint[];
  submitComplaint: (input: NewComplaintInput) => AdvocacyComplaint;

  partnerStatus: PartnerVerificationStatus;
  partnerRole: PartnerRole | null;
  partnerRejectionReason: string | null;
  partnerSubmittedProperties: PropertyListing[];
  partnerManagedListings: PropertyListing[];
  partnerListingsLoading: boolean;
  partnerListingsError: string | null;
  partnerRentals: PartnerRentalRecord[];
  partnerEnquiries: PartnerEnquiry[];
  partnerMaintenance: PartnerMaintenanceItem[];
  submitPartnerApplication: (app: NewPartnerApplication) => Promise<void>;
  refreshPartnerApplicationStatus: () => Promise<void>;
  setDemoPartnerStatus: (status: PartnerVerificationStatus, role?: PartnerRole) => Promise<void>;
  switchDemoAccount: (
    mode: 'tenant' | 'approved-partner' | 'pending-partner' | 'admin' | 'new-onboarding',
    role?: PartnerRole
  ) => Promise<void>;
  refreshPartnerSpaceListings: () => Promise<void>;
  createPartnerSpaceListing: (payload: Record<string, unknown>) => Promise<PropertyListing>;
  updatePartnerSpaceListing: (id: string, patch: Partial<PropertyListing>) => Promise<PropertyListing>;
  deletePartnerSpaceListing: (id: string) => Promise<void>;

  conversations: ConversationThread[];
  sendMessage: (threadId: string, text: string) => void;
  startOrOpenThread: (participant: {
    name: string;
    handle: string;
    initials: string;
    contextLabel: string;
  }) => string;

  notifications: AppNotification[];
  unreadNotificationsCount: number;
  unreadMessagesCount: number;
  refreshNotifications: () => Promise<void>;
  markAllNotificationsRead: () => void;
  markNotificationRead: (id: string) => void;
}

const SyntoniaContext = createContext<SyntoniaContextValue | null>(null);

function normalizeHandleKey(handleOrUsername: string): string {
  return handleOrUsername.trim().replace(/^@+/, '').toLowerCase();
}

export const SyntoniaProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfileData>(INITIAL_DEMO_USER);
  const [accountType, setAccountType] = useState<AccountType>('tenant');
  const [isAuthInitialized, setIsAuthInitialized] = useState<boolean>(false);
  const [isDemoAuthenticated, setIsDemoAuthenticated] = useState<boolean>(false);

  const supabaseActive = isSupabaseAuthConfigured();
  const [properties, setProperties] = useState<PropertyListing[]>(() =>
    supabaseActive ? [] : DEMO_PROPERTIES
  );
  const [propertyCategories, setPropertyCategories] = useState<PropertyCategoryOption[]>(() =>
    supabaseActive ? [] : DEMO_PROPERTY_CATEGORIES
  );
  const [propertiesLoading, setPropertiesLoading] = useState<boolean>(() => supabaseActive);
  const [propertiesError, setPropertiesError] = useState<string | null>(null);
  const [propertyCategoriesError, setPropertyCategoriesError] = useState<string | null>(null);
  const [savedPropertyIds, setSavedPropertyIds] = useState<string[]>(() =>
    supabaseActive ? [] : ['prop-lekki-2bed']
  );
  const [partnerSubmittedProperties, setPartnerSubmittedProperties] = useState<PropertyListing[]>([]);
  const [isInitialFeedLoading, setIsInitialFeedLoading] = useState<boolean>(true);
  const [isRefreshingFeed, setIsRefreshingFeed] = useState<boolean>(false);

  const [posts, setPosts] = useState<SocialPost[]>(DEMO_POSTS);
  const [scheduledPosts, setScheduledPosts] = useState<ScheduledPost[]>([]);
  const [suggestedAccounts, setSuggestedAccounts] = useState<SuggestedAccount[]>(() =>
    isSupabaseAuthConfigured() ? [] : DEMO_SUGGESTED_ACCOUNTS
  );
  const [followedAccountIds, setFollowedAccountIds] = useState<string[]>([]);
  const [followedHandles, setFollowedHandles] = useState<string[]>(() =>
    isSupabaseAuthConfigured() ? [] : ['syntonia']
  );

  const [myPropertyRequests, setMyPropertyRequests] = useState<PropertyRequestRecord[]>([]);
  const [myPropertyRequestsLoading, setMyPropertyRequestsLoading] = useState(false);

  const [roommates, setRoommates] = useState<RoommateProfile[]>(DEMO_ROOMMATES);
  const [complaints, setComplaints] = useState<AdvocacyComplaint[]>(DEMO_COMPLAINTS);

  const [partnerStatus, setPartnerStatus] = useState<PartnerVerificationStatus>('Not Applied');
  const [partnerRole, setPartnerRole] = useState<PartnerRole | null>(null);
  const [partnerRejectionReason, setPartnerRejectionReason] = useState<string | null>(null);
  const [partnerManagedListings, setPartnerManagedListings] = useState<PropertyListing[]>([]);
  const [partnerListingsLoading, setPartnerListingsLoading] = useState(false);
  const [partnerListingsError, setPartnerListingsError] = useState<string | null>(null);
  const [partnerRentals] = useState<PartnerRentalRecord[]>(DEMO_PARTNER_RENTALS);
  const [partnerEnquiries, setPartnerEnquiries] = useState<PartnerEnquiry[]>(DEMO_PARTNER_ENQUIRIES);
  const [partnerMaintenance] = useState<PartnerMaintenanceItem[]>(DEMO_PARTNER_MAINTENANCE);

  const [conversations, setConversations] = useState<ConversationThread[]>(DEMO_CONVERSATIONS);
  const [notifications, setNotifications] = useState<AppNotification[]>(DEMO_NOTIFICATIONS);

  const propertiesRef = useRef(properties);
  const postsRef = useRef(posts);
  propertiesRef.current = properties;
  postsRef.current = posts;

  const refreshNotifications = useCallback(async () => {
    try {
      const res = await fetch('/api/notifications', { credentials: 'include' });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.notifications)) {
          setNotifications(data.notifications);
        }
      }
    } catch {
      // Keep current notifications if offline
    }
  }, []);

  const refreshFollowHandles = useCallback(async () => {
    if (isSupabaseAuthConfigured() && supabase) {
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        const uid = sessionData.session?.user?.id;
        if (uid) {
          const [followedRes, eligibleRes] = await Promise.all([
            fetchFollowedProfileIds(uid),
            fetchEligibleCommunityAccounts(uid),
          ]);
          const followedSet = new Set(followedRes.ids);
          setFollowedAccountIds(followedRes.ids);

          let handleKeys: string[] = [];
          if (followedRes.ids.length > 0) {
            const { data: followedProfiles, error: profErr } = await supabase
              .from('profiles')
              .select('id, username')
              .in('id', followedRes.ids);
            if (!profErr && Array.isArray(followedProfiles)) {
              handleKeys = followedProfiles
                .map((p) => (p.username ? normalizeHandleKey(p.username) : ''))
                .filter(Boolean);
            }
          }

          setFollowedHandles(handleKeys);
          if (!eligibleRes.error) {
            setSuggestedAccounts(
              eligibleRes.accounts.map((acc) => ({
                ...acc,
                isFollowing: followedSet.has(acc.id),
              }))
            );
          }
          setPosts((prev) =>
            prev.map((p) => ({
              ...p,
              isFollowingAuthor: handleKeys.includes(normalizeHandleKey(p.authorHandle)),
            }))
          );
          return;
        }
      } catch {
        // Keep current follow state if transient error occurs
        return;
      }
    }

    try {
      const res = await fetch('/api/users/following/handles', { credentials: 'include' });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.handles)) {
          const keys = data.handles.map((h: string) => normalizeHandleKey(h));
          setFollowedHandles(keys);
          setSuggestedAccounts((prev) =>
            prev.map((acc) => ({
              ...acc,
              isFollowing: keys.includes(normalizeHandleKey(acc.handle)),
            }))
          );
          setFollowedAccountIds(
            DEMO_SUGGESTED_ACCOUNTS.filter((acc) =>
              keys.includes(normalizeHandleKey(acc.handle))
            ).map((acc) => acc.id)
          );
          setPosts((prev) =>
            prev.map((p) => ({
              ...p,
              isFollowingAuthor: keys.includes(normalizeHandleKey(p.authorHandle)),
            }))
          );
        }
      }
    } catch {
      // Ignore
    }
  }, []);

  const refreshHomeFeed = useCallback(async (): Promise<HomeFeedRefreshResult> => {
    setIsRefreshingFeed(true);

    if (isSupabaseAuthConfigured()) {
      setPropertiesLoading(true);
      setPropertiesError(null);
      try {
        const [propsRes, catsRes, feedRes] = await Promise.all([
          fetchApprovedAvailableProperties(),
          fetchPropertyCategories(),
          fetch('/api/feed/home', { credentials: 'include' })
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null),
        ]);

        if (catsRes.error) {
          setPropertyCategoriesError(catsRes.error);
        } else {
          setPropertyCategories(catsRes.categories);
          setPropertyCategoriesError(null);
        }

        const nextPosts: SocialPost[] =
          feedRes && Array.isArray(feedRes.posts) ? feedRes.posts : [];
        const prevPostMap = new Map(postsRef.current.map((p) => [p.id, p]));
        const newPostsCount = nextPosts.filter((p) => !prevPostMap.has(p.id)).length;
        let updatedPosts = 0;
        for (const post of nextPosts) {
          const prev = prevPostMap.get(post.id);
          if (
            prev &&
            (prev.likes !== post.likes ||
              prev.reposts !== post.reposts ||
              prev.comments.length !== post.comments.length)
          ) {
            updatedPosts += 1;
          }
        }
        if (nextPosts.length > 0) setPosts(nextPosts);

        if (propsRes.error) {
          setPropertiesError(propsRes.error);
          throw new Error(propsRes.error);
        }

        const nextProps = propsRes.properties;
        const prevPropMap = new Map(propertiesRef.current.map((p) => [p.id, p]));
        const newPropertiesCount = nextProps.filter((p) => !prevPropMap.has(p.id)).length;
        let updatedProps = 0;
        for (const p of nextProps) {
          const prev = prevPropMap.get(p.id);
          if (
            prev &&
            (prev.availability !== p.availability ||
              prev.priceNaira !== p.priceNaira ||
              prev.title !== p.title)
          ) {
            updatedProps += 1;
          }
        }

        setProperties(nextProps);
        setPropertiesError(null);

        const updatedCount = updatedProps + updatedPosts;
        const hasNewContent = newPropertiesCount > 0 || newPostsCount > 0 || updatedCount > 0;

        return {
          hasNewContent,
          newPropertiesCount,
          newPostsCount,
          updatedCount,
          updatedAt: new Date().toISOString(),
        };
      } finally {
        setPropertiesLoading(false);
        setIsRefreshingFeed(false);
      }
    }

    try {
      const res = await fetch('/api/feed/home', { credentials: 'include' });
      if (!res.ok) {
        throw new Error('Unable to refresh feed right now. Please try again.');
      }
      const data = await res.json();
      const nextProps: PropertyListing[] = Array.isArray(data.properties) ? data.properties : [];
      const nextPosts: SocialPost[] = Array.isArray(data.posts) ? data.posts : [];

      const prevPropMap = new Map(propertiesRef.current.map((p) => [p.id, p]));
      const prevPostMap = new Map(postsRef.current.map((p) => [p.id, p]));

      const newPropertiesCount = nextProps.filter((p) => !prevPropMap.has(p.id)).length;
      const newPostsCount = nextPosts.filter((p) => !prevPostMap.has(p.id)).length;

      let updatedProps = 0;
      for (const p of nextProps) {
        const prev = prevPropMap.get(p.id);
        if (
          prev &&
          (prev.availability !== p.availability ||
            prev.priceNaira !== p.priceNaira ||
            prev.title !== p.title)
        ) {
          updatedProps += 1;
        }
      }

      let updatedPosts = 0;
      for (const post of nextPosts) {
        const prev = prevPostMap.get(post.id);
        if (
          prev &&
          (prev.likes !== post.likes ||
            prev.reposts !== post.reposts ||
            prev.comments.length !== post.comments.length)
        ) {
          updatedPosts += 1;
        }
      }

      if (nextProps.length > 0) setProperties(nextProps);
      if (nextPosts.length > 0) setPosts(nextPosts);

      const updatedCount = updatedProps + updatedPosts;
      const hasNewContent = newPropertiesCount > 0 || newPostsCount > 0 || updatedCount > 0;

      return {
        hasNewContent,
        newPropertiesCount,
        newPostsCount,
        updatedCount,
        updatedAt: data.updatedAt || new Date().toISOString(),
      };
    } finally {
      setIsRefreshingFeed(false);
    }
  }, []);

  const refreshPartnerSpaceListings = useCallback(async () => {
    setPartnerListingsLoading(true);
    setPartnerListingsError(null);
    try {
      const res = await fetch('/api/partner/listings', { credentials: 'include' });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        setPartnerManagedListings([]);
        setPartnerListingsError(
          errData.error || 'Forbidden: Only approved partner accounts can access Partner Space.'
        );
        return;
      }
      const data = await res.json();
      setPartnerManagedListings(Array.isArray(data.listings) ? data.listings : []);

      const enqRes = await fetch('/api/partner/enquiries', { credentials: 'include' });
      if (enqRes.ok) {
        const enqData = await enqRes.json();
        if (Array.isArray(enqData.enquiries)) {
          setPartnerEnquiries(enqData.enquiries);
        }
      }
    } catch {
      setPartnerListingsError('Unable to reach Partner Space service.');
    } finally {
      setPartnerListingsLoading(false);
    }
  }, []);

  const fetchMyPropertyRequests = useCallback(async (): Promise<PropertyRequestRecord[]> => {
    setMyPropertyRequestsLoading(true);
    try {
      const res = await fetch('/api/property-requests/mine', { credentials: 'include' });
      if (!res.ok) {
        return [];
      }
      const data = await res.json();
      const list = Array.isArray(data.requests) ? data.requests : [];
      setMyPropertyRequests(list);
      return list;
    } catch {
      return [];
    } finally {
      setMyPropertyRequestsLoading(false);
    }
  }, []);

  const applyServerUser = useCallback(
    (
      serverUser: UserProfileData & {
        partnerStatus?: PartnerVerificationStatus;
        partnerRole?: PartnerRole | null;
        partnerRejectionReason?: string | null;
        accountType?: AccountType;
      }
    ) => {
      setUser({
        id: serverUser.id,
        fullName: serverUser.fullName,
        username: serverUser.username,
        email: serverUser.email,
        phone: serverUser.phone || '',
        avatarUrl: serverUser.avatarUrl,
        bio: serverUser.bio || INITIAL_DEMO_USER.bio,
        state: serverUser.state || 'Lagos',
        city: serverUser.city || 'Yaba',
        joinedDate: serverUser.joinedDate || 'October 2026',
        pulseScore: serverUser.pulseScore ?? 1185,
        followersCount: serverUser.followersCount ?? 0,
        followingCount: serverUser.followingCount ?? 0,
        roommateSearchActive: Boolean(serverUser.roommateSearchActive),
        showLikedPostsPublicly: serverUser.showLikedPostsPublicly !== false,
        promoCodeUsed: serverUser.promoCodeUsed || 'NONE',
        accountType: serverUser.accountType || 'tenant',
        accountStatus: serverUser.accountStatus || 'active',
        suspendedUntil: serverUser.suspendedUntil ?? null,
        isOfficial: serverUser.isOfficial,
        interests: Array.isArray(serverUser.interests) ? serverUser.interests : [],
        ageVerified:
          typeof serverUser.ageVerified === 'boolean'
            ? serverUser.ageVerified
            : !isSupabaseAuthConfigured(),
        onboardingCompleted: serverUser.onboardingCompleted !== false,
        onboardingStep: serverUser.onboardingStep || 'completed',
        authProvider: serverUser.authProvider || 'email',
      });
      setAccountType(serverUser.accountType || 'tenant');
      setPartnerStatus(serverUser.partnerStatus || 'Not Applied');
      setPartnerRole(serverUser.partnerRole || null);
      setPartnerRejectionReason(serverUser.partnerRejectionReason || null);
      setIsDemoAuthenticated(true);
    },
    []
  );

  const syncAuthUser = useCallback(
    async (
      nextUser: UserProfileData & {
        partnerStatus?: PartnerVerificationStatus;
        partnerRole?: PartnerRole | null;
        partnerRejectionReason?: string | null;
      }
    ) => {
      applyServerUser(nextUser);
      if (nextUser.partnerStatus === 'Approved') {
        await refreshPartnerSpaceListings();
      } else {
        setPartnerManagedListings([]);
        setPartnerListingsError(null);
      }
      await Promise.all([
        refreshHomeFeed().catch(() => {}),
        refreshFollowHandles(),
        refreshNotifications(),
        fetchMyPropertyRequests(),
      ]);
    },
    [
      applyServerUser,
      fetchMyPropertyRequests,
      refreshFollowHandles,
      refreshHomeFeed,
      refreshNotifications,
      refreshPartnerSpaceListings,
    ]
  );

  useEffect(() => {
    let active = true;
    const fallbackTimer = window.setTimeout(() => {
      if (active) {
        setIsInitialFeedLoading(false);
        setIsAuthInitialized(true);
      }
    }, 8000);

    const initSession = async () => {
      try {
        if (isSupabaseAuthConfigured()) {
          const marketplacePromise = refreshHomeFeed().catch(() => {});
          const hydrated = await fetchCurrentSupabaseUser();
          if (!active) return;
          if (hydrated.user) {
            applyServerUser(hydrated.user);
            setIsAuthInitialized(true);
            if (hydrated.user.partnerStatus === 'Approved') {
              void refreshPartnerSpaceListings();
            }
            void refreshFollowHandles();
            void refreshNotifications();
            void fetchMyPropertyRequests();
            await marketplacePromise;
            return;
          }
          await marketplacePromise;
        }

        const res = await fetch('/api/auth/me', { credentials: 'include' });
        const data = res.ok ? await res.json() : null;
        if (!active) return;
        if (!data || data.authenticated !== true || !data.user) {
          setIsDemoAuthenticated(false);
          return;
        }
        applyServerUser(data.user);
        setIsAuthInitialized(true);
        if (data.user.partnerStatus === 'Approved') {
          void refreshPartnerSpaceListings();
        }
        void refreshFollowHandles();
        void refreshNotifications();
        void fetchMyPropertyRequests();
        await refreshHomeFeed().catch(() => {});
      } catch {
        if (active) setIsDemoAuthenticated(false);
      } finally {
        if (active) {
          setIsInitialFeedLoading(false);
          setIsAuthInitialized(true);
        }
      }
    };

    void initSession();

    let authSubscription: { unsubscribe: () => void } | null = null;
    if (isSupabaseAuthConfigured() && supabase) {
      const { data } = supabase.auth.onAuthStateChange((event, session) => {
        if (!active) return;
        if (event === 'SIGNED_OUT') {
          setIsDemoAuthenticated(false);
          return;
        }
        if ((event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') && session) {
          // Defer Supabase queries outside onAuthStateChange's internal auth lock
          window.setTimeout(async () => {
            if (!active) return;
            const hydrated = await fetchCurrentSupabaseUser(session);
            if (active && hydrated.user) {
              applyServerUser(hydrated.user);
              void refreshFollowHandles();
            }
          }, 0);
        }
      });
      authSubscription = data.subscription;
    }

    return () => {
      active = false;
      window.clearTimeout(fallbackTimer);
      authSubscription?.unsubscribe();
    };
  }, [
    applyServerUser,
    fetchMyPropertyRequests,
    refreshFollowHandles,
    refreshHomeFeed,
    refreshNotifications,
    refreshPartnerSpaceListings,
  ]);

  const loginDemo = async (email: string): Promise<{ ok: boolean; error?: string }> => {
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return {
          ok: false,
          error: data?.error || 'Unable to sign in with that email address.',
        };
      }
      if (data?.user) {
        applyServerUser(data.user);
        if (data.user.partnerStatus === 'Approved') {
          await refreshPartnerSpaceListings();
        } else {
          setPartnerManagedListings([]);
        }
        await Promise.all([
          refreshHomeFeed().catch(() => {}),
          refreshFollowHandles(),
          refreshNotifications(),
          fetchMyPropertyRequests(),
        ]);
        return { ok: true };
      }
      return { ok: false, error: 'Invalid response from authentication server.' };
    } catch {
      return {
        ok: false,
        error: 'Unable to reach Syntonía authentication service. Please try again.',
      };
    }
  };

  const registerDemo = async (payload: {
    fullName: string;
    username: string;
    email: string;
    dob: string;
    state: string;
    promoCode: string;
    acceptedTerms: boolean;
  }): Promise<{ ok: boolean; error?: string }> => {
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return {
          ok: false,
          error: data?.error || 'Unable to create account. Please review your details.',
        };
      }
      if (data?.user) {
        applyServerUser(data.user);
        setPartnerManagedListings([]);
        await Promise.all([
          refreshHomeFeed().catch(() => {}),
          refreshFollowHandles(),
          refreshNotifications(),
          fetchMyPropertyRequests(),
        ]);
        return { ok: true };
      }
      return { ok: false, error: 'Invalid response from registration server.' };
    } catch {
      return {
        ok: false,
        error: 'Unable to reach Syntonía registration service. Please try again.',
      };
    }
  };

  const logoutDemo = async () => {
    try {
      await Promise.all([
        signOutSupabase(),
        fetch('/api/auth/logout', { method: 'POST', credentials: 'include' }),
      ]);
    } catch {
      // Clear local session state even if network fails
    }
    setUser(INITIAL_DEMO_USER);
    setIsDemoAuthenticated(false);
    setAccountType('tenant');
    setPartnerStatus('Not Applied');
    setPartnerRole(null);
    setPartnerRejectionReason(null);
    setFollowedAccountIds([]);
    setFollowedHandles([]);
    setSuggestedAccounts(isSupabaseAuthConfigured() ? [] : DEMO_SUGGESTED_ACCOUNTS);
    setSavedPropertyIds(isSupabaseAuthConfigured() ? [] : ['prop-lekki-2bed']);
    setPartnerManagedListings([]);
    setMyPropertyRequests([]);
    setNotifications([]);
  };

  const updateProfile = async (patch: Partial<UserProfileData>) => {
    const res = await fetch('/api/auth/profile', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(patch),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || 'Unable to update profile settings.');
    }
    if (data?.user) {
      applyServerUser(data.user);
    } else {
      setUser((prev) => ({ ...prev, ...patch }));
    }
  };

  const toggleSaveProperty = (propertyId: string) => {
    setSavedPropertyIds((prev) =>
      prev.includes(propertyId) ? prev.filter((id) => id !== propertyId) : [...prev, propertyId]
    );
  };

  const submitPartnerProperty: SyntoniaContextValue['submitPartnerProperty'] = (listing) => {
    const newListing: PropertyListing = {
      ...listing,
      id: `prop-pending-${Date.now()}`,
      referenceId: `SYN-REV-${Math.floor(1000 + Math.random() * 9000)}`,
      createdAt: new Date().toISOString().slice(0, 10),
      verifiedBySyntonia: false,
      approvalStatus: 'Pending Admin Review',
    };
    setPartnerSubmittedProperties((prev) => [newListing, ...prev]);
    return newListing;
  };

  const mergeServerPost = useCallback((serverPost: SocialPost) => {
    setPosts((prev) => {
      const exists = prev.some((p) => p.id === serverPost.id);
      if (exists) {
        return prev.map((p) => (p.id === serverPost.id ? serverPost : p));
      }
      return [serverPost, ...prev];
    });
  }, []);

  const fetchPostById = useCallback(
    async (postId: string): Promise<SocialPost | null> => {
      try {
        const res = await fetch(`/api/posts/${encodeURIComponent(postId)}`, {
          credentials: 'include',
        });
        if (!res.ok) return null;
        const data = await res.json();
        if (data?.post) {
          mergeServerPost(data.post);
          return data.post as SocialPost;
        }
        return null;
      } catch {
        return postsRef.current.find((p) => p.id === postId) || null;
      }
    },
    [mergeServerPost]
  );

  const toggleLikePost = (postId: string) => {
    setPosts((prev) =>
      prev.map((post) =>
        post.id === postId
          ? {
              ...post,
              isLiked: !post.isLiked,
              likes: post.isLiked ? Math.max(0, post.likes - 1) : post.likes + 1,
            }
          : post
      )
    );
    fetch(`/api/posts/${encodeURIComponent(postId)}/like`, {
      method: 'POST',
      credentials: 'include',
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.post) mergeServerPost(data.post);
      })
      .catch(() => {});
  };

  const toggleRepostPost = (postId: string) => {
    setPosts((prev) =>
      prev.map((post) =>
        post.id === postId
          ? {
              ...post,
              isReposted: !post.isReposted,
              reposts: post.isReposted ? Math.max(0, post.reposts - 1) : post.reposts + 1,
            }
          : post
      )
    );
    fetch(`/api/posts/${encodeURIComponent(postId)}/repost`, {
      method: 'POST',
      credentials: 'include',
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.post) mergeServerPost(data.post);
      })
      .catch(() => {});
  };

  const toggleBookmarkPost = (postId: string) => {
    setPosts((prev) =>
      prev.map((post) =>
        post.id === postId ? { ...post, isBookmarked: !post.isBookmarked } : post
      )
    );
    fetch(`/api/posts/${encodeURIComponent(postId)}/bookmark`, {
      method: 'POST',
      credentials: 'include',
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.post) mergeServerPost(data.post);
      })
      .catch(() => {});
  };

  const sharePost = async (postId: string): Promise<void> => {
    setPosts((prev) =>
      prev.map((post) =>
        post.id === postId ? { ...post, shares: post.shares + 1 } : post
      )
    );
    try {
      const res = await fetch(`/api/posts/${encodeURIComponent(postId)}/share`, {
        method: 'POST',
        credentials: 'include',
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.post) mergeServerPost(data.post);
      }
    } catch {
      // Keep optimistic share count
    }
  };

  const addCommentToPost = async (
    postId: string,
    content: string,
    mediaImage?: string
  ): Promise<void> => {
    const trimmed = content.trim();
    if (!trimmed && !mediaImage) return;
    const initials = user.fullName
      .split(' ')
      .map((p) => p[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();

    const tempCommentId = `c-${Date.now()}`;
    setPosts((prev) =>
      prev.map((post) =>
        post.id === postId
          ? {
              ...post,
              comments: [
                ...post.comments,
                {
                  id: tempCommentId,
                  authorName: user.fullName,
                  authorHandle: `@${user.username}`,
                  authorInitials: initials || 'SY',
                  isOfficial: user.isOfficial,
                  content: trimmed,
                  mediaImage,
                  createdAt: 'Just now',
                  likes: 0,
                  isLiked: false,
                  replies: [],
                },
              ],
            }
          : post
      )
    );

    const res = await fetch(`/api/posts/${encodeURIComponent(postId)}/comment`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ content: trimmed, mediaImage }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setPosts((prev) =>
        prev.map((post) =>
          post.id === postId
            ? { ...post, comments: post.comments.filter((c) => c.id !== tempCommentId) }
            : post
        )
      );
      throw new Error(data.error || 'Unable to post comment.');
    }
    if (data?.post) {
      mergeServerPost(data.post);
    }
  };

  const toggleLikeComment = async (postId: string, commentId: string): Promise<void> => {
    setPosts((prev) =>
      prev.map((post) =>
        post.id === postId
          ? {
              ...post,
              comments: post.comments.map((c) => {
                if (c.id !== commentId) return c;
                const currentLikes = c.likes ?? 0;
                const nextLiked = !c.isLiked;
                return {
                  ...c,
                  isLiked: nextLiked,
                  likes: nextLiked ? currentLikes + 1 : Math.max(0, currentLikes - 1),
                };
              }),
            }
          : post
      )
    );
    try {
      const res = await fetch(
        `/api/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}/like`,
        {
          method: 'POST',
          credentials: 'include',
        }
      );
      if (res.ok) {
        const data = await res.json();
        if (data?.post) mergeServerPost(data.post);
      }
    } catch {
      // Keep optimistic update
    }
  };

  const addReplyToComment = async (
    postId: string,
    commentId: string,
    content: string,
    mediaImage?: string
  ): Promise<void> => {
    const trimmed = content.trim();
    if (!trimmed && !mediaImage) return;
    const initials = user.fullName
      .split(' ')
      .map((p) => p[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();

    const tempReplyId = `r-${Date.now()}`;
    setPosts((prev) =>
      prev.map((post) =>
        post.id === postId
          ? {
              ...post,
              comments: post.comments.map((c) =>
                c.id === commentId
                  ? {
                      ...c,
                      replies: [
                        ...(c.replies || []),
                        {
                          id: tempReplyId,
                          authorName: user.fullName,
                          authorHandle: `@${user.username}`,
                          authorInitials: initials || 'SY',
                          isOfficial: user.isOfficial,
                          content: trimmed,
                          mediaImage,
                          createdAt: 'Just now',
                          likes: 0,
                          isLiked: false,
                        },
                      ],
                    }
                  : c
              ),
            }
          : post
      )
    );

    const res = await fetch(
      `/api/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}/reply`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ content: trimmed, mediaImage }),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setPosts((prev) =>
        prev.map((post) =>
          post.id === postId
            ? {
                ...post,
                comments: post.comments.map((c) =>
                  c.id === commentId
                    ? { ...c, replies: (c.replies || []).filter((r) => r.id !== tempReplyId) }
                    : c
                ),
              }
            : post
        )
      );
      throw new Error(data.error || 'Unable to post reply.');
    }
    if (data?.post) {
      mergeServerPost(data.post);
    }
  };

  const toggleLikeReply = async (
    postId: string,
    commentId: string,
    replyId: string
  ): Promise<void> => {
    setPosts((prev) =>
      prev.map((post) =>
        post.id === postId
          ? {
              ...post,
              comments: post.comments.map((c) =>
                c.id === commentId
                  ? {
                      ...c,
                      replies: (c.replies || []).map((r) => {
                        if (r.id !== replyId) return r;
                        const nextLiked = !r.isLiked;
                        return {
                          ...r,
                          isLiked: nextLiked,
                          likes: nextLiked ? r.likes + 1 : Math.max(0, r.likes - 1),
                        };
                      }),
                    }
                  : c
              ),
            }
          : post
      )
    );
    try {
      const res = await fetch(
        `/api/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}/replies/${encodeURIComponent(replyId)}/like`,
        {
          method: 'POST',
          credentials: 'include',
        }
      );
      if (res.ok) {
        const data = await res.json();
        if (data?.post) mergeServerPost(data.post);
      }
    } catch {
      // Keep optimistic state
    }
  };

  const createPost = useCallback(
    (input: NewPostInput): SocialPost => {
      const initials = user.fullName
        .split(' ')
        .map((p) => p[0])
        .join('')
        .slice(0, 2)
        .toUpperCase();

      const tempId = `post-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      const newPost: SocialPost = {
        id: tempId,
        authorId: user.id || 'current-user',
        authorName: user.fullName,
        authorHandle: `@${user.username}`,
        authorInitials: initials || 'AC',
        authorRole: `Member · ${user.state}`,
        authorState: user.state,
        authorPulse: user.pulseScore,
        category: input.category,
        feedScope: ['for-you', 'nigeria'],
        content: input.content.trim(),
        hashtags: input.hashtags.length > 0 ? input.hashtags : ['#Syntonia'],
        mediaImage: input.mediaImage,
        mediaImages: input.mediaImages,
        mediaVideoUrl: input.mediaVideoUrl,
        mediaVideoName: input.mediaVideoName,
        mediaVideoThumbnail: input.mediaVideoThumbnail,
        mediaVideoDurationSec: input.mediaVideoDurationSec,
        hasVideoPlaceholder: input.hasVideoPlaceholder,
        videoDuration: input.videoDuration || (input.hasVideoPlaceholder ? '01:30' : undefined),
        createdAt: 'Just now',
        likes: 0,
        reposts: 0,
        shares: 0,
        comments: [],
      };
      setPosts((prev) => [newPost, ...prev]);

      fetch('/api/posts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(input),
      })
        .then(async (res) => {
          const data = await res.json().catch(() => ({}));
          if (!res.ok) {
            setPosts((prev) => prev.filter((p) => p.id !== tempId));
            return;
          }
          if (data?.post) {
            setPosts((prev) => prev.map((p) => (p.id === tempId ? data.post : p)));
          }
        })
        .catch(() => {});

      return newPost;
    },
    [user.fullName, user.id, user.pulseScore, user.state, user.username]
  );

  const schedulePost = (input: NewPostInput & { scheduledFor: string }): ScheduledPost => {
    const scheduled: ScheduledPost = {
      id: `sched-${Date.now()}`,
      content: input.content.trim(),
      category: input.category,
      hashtags: input.hashtags.length > 0 ? input.hashtags : ['#Syntonia'],
      mediaImage: input.mediaImage,
      mediaImages: input.mediaImages,
      mediaVideoUrl: input.mediaVideoUrl,
      mediaVideoName: input.mediaVideoName,
      mediaVideoThumbnail: input.mediaVideoThumbnail,
      scheduledFor: input.scheduledFor,
    };
    setScheduledPosts((prev) =>
      [...prev, scheduled].sort(
        (a, b) => new Date(a.scheduledFor).getTime() - new Date(b.scheduledFor).getTime()
      )
    );
    return scheduled;
  };

  const publishScheduledNow = (scheduledId: string) => {
    const target = scheduledPosts.find((s) => s.id === scheduledId);
    if (!target) return;
    createPost({
      content: target.content,
      category: target.category,
      hashtags: target.hashtags,
      mediaImage: target.mediaImage,
      mediaImages: target.mediaImages,
      mediaVideoUrl: target.mediaVideoUrl,
      mediaVideoName: target.mediaVideoName,
    });
    setScheduledPosts((prev) => prev.filter((s) => s.id !== scheduledId));
  };

  const cancelScheduledPost = (scheduledId: string) => {
    setScheduledPosts((prev) => prev.filter((s) => s.id !== scheduledId));
  };

  useEffect(() => {
    if (scheduledPosts.length === 0) return;
    const timer = window.setInterval(() => {
      const now = Date.now();
      const due = scheduledPosts.filter((item) => new Date(item.scheduledFor).getTime() <= now);
      if (due.length > 0) {
        due.forEach((item) => {
          createPost({
            content: item.content,
            category: item.category,
            hashtags: item.hashtags,
            mediaImage: item.mediaImage,
            mediaImages: item.mediaImages,
            mediaVideoUrl: item.mediaVideoUrl,
            mediaVideoName: item.mediaVideoName,
          });
        });
        setScheduledPosts((prev) =>
          prev.filter((item) => new Date(item.scheduledFor).getTime() > now)
        );
      }
    }, 5000);
    return () => window.clearInterval(timer);
  }, [createPost, scheduledPosts]);

  const isFollowingHandle = useCallback(
    (handleOrUsername: string) => {
      const key = normalizeHandleKey(handleOrUsername);
      return followedHandles.includes(key);
    },
    [followedHandles]
  );

  const applySupabaseFollowToggle = useCallback(
    async (uid: string, targetId: string, targetHandleKey?: string) => {
      if (!supabase || !targetId || targetId === uid) {
        return null;
      }

      const currentlyFollowing = followedAccountIds.includes(targetId);
      const nextFollow = !currentlyFollowing;

      setFollowedAccountIds((prev) =>
        nextFollow ? (prev.includes(targetId) ? prev : [...prev, targetId]) : prev.filter((id) => id !== targetId)
      );
      if (targetHandleKey) {
        setFollowedHandles((prev) =>
          nextFollow
            ? prev.includes(targetHandleKey)
              ? prev
              : [...prev, targetHandleKey]
            : prev.filter((h) => h !== targetHandleKey)
        );
      }
      setSuggestedAccounts((prev) =>
        prev.map((acc) => (acc.id === targetId ? { ...acc, isFollowing: nextFollow } : acc))
      );
      if (targetHandleKey) {
        setPosts((prev) =>
          prev.map((p) =>
            normalizeHandleKey(p.authorHandle) === targetHandleKey
              ? { ...p, isFollowingAuthor: nextFollow }
              : p
          )
        );
      }
      setUser((u) => ({
        ...u,
        followingCount: nextFollow ? u.followingCount + 1 : Math.max(0, u.followingCount - 1),
      }));

      try {
        if (nextFollow) {
          const { error } = await supabase
            .from('user_follows')
            .insert({ follower_id: uid, following_id: targetId });
          if (error && error.code !== '23505') {
            console.error('[Syntonía Follow] Failed to insert user_follows row:', {
              code: error.code ?? null,
              message: error.message,
              details: error.details ?? null,
            });
            await refreshFollowHandles();
            return { isFollowing: currentlyFollowing };
          }
        } else {
          const { error } = await supabase
            .from('user_follows')
            .delete()
            .eq('follower_id', uid)
            .eq('following_id', targetId);
          if (error) {
            console.error('[Syntonía Follow] Failed to delete user_follows row:', {
              code: error.code ?? null,
              message: error.message,
              details: error.details ?? null,
            });
            await refreshFollowHandles();
            return { isFollowing: currentlyFollowing };
          }
        }
        return { isFollowing: nextFollow };
      } catch (err) {
        console.error('[Syntonía Follow] Unexpected error toggling follow:', err);
        await refreshFollowHandles();
        return { isFollowing: currentlyFollowing };
      }
    },
    [followedAccountIds, refreshFollowHandles]
  );

  const toggleFollowByUsername = useCallback(
    async (usernameOrHandle: string) => {
      const key = normalizeHandleKey(usernameOrHandle);
      if (!key || key === normalizeHandleKey(user.username)) {
        return null;
      }

      if (isSupabaseAuthConfigured() && supabase) {
        const { data: sessionData } = await supabase.auth.getSession();
        const uid = sessionData.session?.user?.id;
        if (uid) {
          const localMatch = suggestedAccounts.find(
            (acc) => normalizeHandleKey(acc.handle) === key
          );
          let targetId = localMatch?.id || '';
          if (!targetId) {
            const { data: targetProfile, error } = await supabase
              .from('profiles')
              .select('id')
              .eq('username', key)
              .maybeSingle();
            if (error || !targetProfile?.id) {
              console.warn('[Syntonía Follow] Could not resolve target profile for handle:', key);
              return null;
            }
            targetId = targetProfile.id;
          }
          return applySupabaseFollowToggle(uid, targetId, key);
        }
      }

      const currentlyFollowing = followedHandles.includes(key);
      const nextFollow = !currentlyFollowing;

      // Optimistic update across handles, suggested accounts, posts, and user following count
      setFollowedHandles((prev) =>
        nextFollow ? (prev.includes(key) ? prev : [...prev, key]) : prev.filter((h) => h !== key)
      );
      setSuggestedAccounts((prev) =>
        prev.map((acc) =>
          normalizeHandleKey(acc.handle) === key ? { ...acc, isFollowing: nextFollow } : acc
        )
      );
      setPosts((prev) =>
        prev.map((p) =>
          normalizeHandleKey(p.authorHandle) === key ? { ...p, isFollowingAuthor: nextFollow } : p
        )
      );
      setUser((u) => ({
        ...u,
        followingCount: nextFollow ? u.followingCount + 1 : Math.max(0, u.followingCount - 1),
      }));

      try {
        const res = await fetch(`/api/users/${encodeURIComponent(key)}/follow`, {
          method: nextFollow ? 'POST' : 'DELETE',
          credentials: 'include',
        });
        if (res.ok) {
          const data = await res.json();
          if (typeof data.myFollowingCount === 'number') {
            setUser((u) => ({ ...u, followingCount: data.myFollowingCount }));
          }
          return {
            isFollowing: Boolean(data.isFollowing),
            targetFollowersCount:
              typeof data.targetFollowersCount === 'number' ? data.targetFollowersCount : undefined,
          };
        }
        // Revert if rejected
        await refreshFollowHandles();
      } catch {
        // Keep optimistic state if offline
      }
      return { isFollowing: nextFollow };
    },
    [applySupabaseFollowToggle, followedHandles, refreshFollowHandles, suggestedAccounts, user.username]
  );

  const toggleFollowAccount = async (accountId: string) => {
    const acc = suggestedAccounts.find((a) => a.id === accountId);
    if (isSupabaseAuthConfigured() && supabase) {
      const { data: sessionData } = await supabase.auth.getSession();
      const uid = sessionData.session?.user?.id;
      if (uid) {
        const handleKey = acc ? normalizeHandleKey(acc.handle) : undefined;
        await applySupabaseFollowToggle(uid, accountId, handleKey);
        return;
      }
    }
    if (!acc) return;
    await toggleFollowByUsername(acc.handle);
  };

  const submitPropertyRequest = async (input: NewPropertyRequestInput) => {
    const res = await fetch('/api/property-requests', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(input),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Unable to submit property request.');
    }
    setMyPropertyRequests((prev) => [data.request, ...prev]);
    await refreshNotifications();
    return {
      request: data.request as PropertyRequestRecord,
      message:
        data.message ||
        'Your property request has been submitted successfully. Our team and relevant property partners will be notified when we receive your request.',
    };
  };

  const cancelPropertyRequest = async (requestId: string): Promise<PropertyRequestRecord> => {
    const res = await fetch(`/api/property-requests/${encodeURIComponent(requestId)}/cancel`, {
      method: 'PATCH',
      credentials: 'include',
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Unable to cancel property request.');
    }
    setMyPropertyRequests((prev) => prev.map((r) => (r.id === requestId ? data.request : r)));
    return data.request;
  };

  const toggleRoommateInterest = (roommateId: string) => {
    setRoommates((prev) =>
      prev.map((rm) => (rm.id === roommateId ? { ...rm, interestSent: !rm.interestSent } : rm))
    );
  };

  const addRoommateProfile: SyntoniaContextValue['addRoommateProfile'] = (profile) => {
    const initials = profile.name
      .split(' ')
      .map((p) => p[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();
    const created: RoommateProfile = {
      ...profile,
      id: `rm-${Date.now()}`,
      initials: initials || 'RM',
      compatibilityScore: 85,
      pulseScore: user.pulseScore,
      isActive: true,
    };
    setRoommates((prev) => [created, ...prev]);
  };

  const submitComplaint = (input: NewComplaintInput): AdvocacyComplaint => {
    const refId = `ADV-2026-${Math.floor(1000 + Math.random() * 9000)}`;
    const nowDate = new Date().toISOString().slice(0, 10);
    const created: AdvocacyComplaint = {
      id: `cmp-${Date.now()}`,
      referenceId: refId,
      category: input.category,
      propertyReference: input.propertyReference.trim(),
      description: input.description.trim(),
      dateOccurred: input.dateOccurred || nowDate,
      submittedAt: nowDate,
      status: 'Submitted',
      assignedOfficer: 'Pending Advocacy Assignment',
      estimatedResponse: 'Initial acknowledgement logged · Human review within 24–48 business hours',
      attachments: input.attachments && input.attachments.length > 0 ? input.attachments : undefined,
      actionsLog: [
        {
          date: 'Today',
          note: 'Complaint recorded in Syntonía Advocacy queue.',
        },
      ],
    };
    setComplaints((prev) => [created, ...prev]);
    return created;
  };

  const refreshPartnerApplicationStatus = useCallback(async () => {
    if (!isSupabaseAuthConfigured()) {
      return;
    }
    const res = await fetchMyPartnerApplicationStatus();
    if (res.error) {
      return;
    }
    setPartnerStatus(res.status);
    setPartnerRole(res.role);
    setPartnerRejectionReason(res.rejectionReason);
    if (res.status === 'Approved') {
      const hydrated = await fetchCurrentSupabaseUser();
      if (hydrated.user) {
        applyServerUser(hydrated.user);
      }
    }
  }, [applyServerUser]);

  const submitPartnerApplication = async (app: NewPartnerApplication) => {
    if (isSupabaseAuthConfigured()) {
      const submitted = await submitPartnerApplicationToSupabase({
        fullName: app.fullName,
        email: app.email,
        phone: app.phone,
        role: app.role,
        businessName: app.businessName,
        yearsExperience: app.yearsExperience,
        residentialAddress: app.residentialAddress,
        state: app.state,
        areasOfOperation: app.areasOfOperation,
        propertiesManaged: app.propertiesManaged,
        idType: app.idType,
        idNumberLast4: app.idNumberLast4,
        directRelationshipExplanation: app.directRelationshipExplanation,
        directAuthAgreed: app.directAuthAgreed,
      });
      setPartnerRole(submitted.partnerRole);
      setPartnerStatus(submitted.status);
      setPartnerRejectionReason(submitted.rejectionReason);
      return;
    }

    const res = await fetch('/api/partner/apply', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        ...app,
        idNumber: app.idNumberLast4,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || 'Unable to submit partner application.');
    }
    setPartnerRole(app.role);
    setPartnerStatus('Pending Review');
    setPartnerRejectionReason(null);
  };

  const switchDemoAccount = async (
    mode: 'tenant' | 'approved-partner' | 'pending-partner' | 'admin' | 'new-onboarding',
    role?: PartnerRole
  ) => {
    if (isSupabaseAuthConfigured()) {
      return;
    }

    try {
      const res = await fetch('/api/auth/switch-account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ mode, role }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.user) {
          applyServerUser(data.user);
          if (data.user.partnerStatus === 'Approved') {
            await refreshPartnerSpaceListings();
          } else {
            setPartnerManagedListings([]);
            setPartnerListingsError(null);
          }
          await Promise.all([
            refreshHomeFeed().catch(() => {}),
            refreshFollowHandles(),
            refreshNotifications(),
            fetchMyPropertyRequests(),
          ]);
          return;
        }
      }
    } catch {
      // Fallback
    }
    if (mode === 'admin') {
      setAccountType('admin');
      setPartnerStatus('Not Applied');
      setPartnerRole(null);
      setPartnerRejectionReason(null);
      setUser((prev) => ({
        ...prev,
        accountType: 'admin',
        accountStatus: 'active',
        ageVerified: true,
      }));
    } else if (mode === 'approved-partner') {
      setAccountType('partner');
      setPartnerStatus('Approved');
      setPartnerRole(role || 'Landlord');
      setPartnerRejectionReason(null);
    } else if (mode === 'pending-partner') {
      setAccountType('tenant');
      setPartnerStatus('Pending Review');
      setPartnerRole(role || 'Landlord');
      setPartnerRejectionReason(null);
    } else if (mode === 'new-onboarding') {
      setAccountType('tenant');
      setPartnerStatus('Not Applied');
      setPartnerRole(null);
      setPartnerRejectionReason(null);
      setUser((prev) => ({
        ...prev,
        username: '',
        avatarUrl: undefined,
        interests: [],
        onboardingCompleted: false,
        onboardingStep: 'username',
      }));
    } else {
      setAccountType('tenant');
      setPartnerStatus('Not Applied');
      setPartnerRole(null);
      setPartnerRejectionReason(null);
    }
  };

  const setDemoPartnerStatus = async (status: PartnerVerificationStatus, role?: PartnerRole) => {
    if (isSupabaseAuthConfigured()) {
      return;
    }
    if (status === 'Approved') {
      await switchDemoAccount('approved-partner', role || partnerRole || 'Landlord');
    } else if (status === 'Pending Review') {
      await switchDemoAccount('pending-partner', role || partnerRole || 'Landlord');
    } else {
      await switchDemoAccount('tenant');
    }
  };

  const createPartnerSpaceListing = async (payload: Record<string, unknown>): Promise<PropertyListing> => {
    const res = await fetch('/api/partner/listings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Unable to create listing.');
    }
    setPartnerManagedListings((prev) => [data.listing, ...prev]);
    return data.listing;
  };

  const updatePartnerSpaceListing = async (
    id: string,
    patch: Partial<PropertyListing>
  ): Promise<PropertyListing> => {
    const res = await fetch(`/api/partner/listings/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(patch),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Unable to update listing.');
    }
    setPartnerManagedListings((prev) =>
      prev.map((item) => (item.id === id ? data.listing : item))
    );
    setProperties((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...data.listing } : item))
    );
    return data.listing;
  };

  const deletePartnerSpaceListing = async (id: string): Promise<void> => {
    const res = await fetch(`/api/partner/listings/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Unable to remove listing.');
    }
    setPartnerManagedListings((prev) => prev.filter((item) => item.id !== id));
    setProperties((prev) => prev.filter((item) => item.id !== id));
  };

  const sendMessage = (threadId: string, text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    setConversations((prev) =>
      prev.map((thread) =>
        thread.id === threadId
          ? {
              ...thread,
              unreadCount: 0,
              lastTimestamp: 'Just now',
              messages: [
                ...thread.messages,
                {
                  id: `msg-${Date.now()}`,
                  sender: 'me',
                  text: trimmed,
                  timestamp: 'Just now',
                },
              ],
            }
          : thread
      )
    );
  };

  const startOrOpenThread: SyntoniaContextValue['startOrOpenThread'] = (participant) => {
    const existing = conversations.find((c) => c.participantHandle === participant.handle);
    if (existing) {
      setConversations((prev) =>
        prev.map((c) => (c.id === existing.id ? { ...c, unreadCount: 0 } : c))
      );
      return existing.id;
    }
    const newId = `chat-${Date.now()}`;
    const newThread: ConversationThread = {
      id: newId,
      participantName: participant.name,
      participantHandle: participant.handle,
      participantInitials: participant.initials,
      contextLabel: participant.contextLabel,
      unreadCount: 0,
      lastTimestamp: 'New',
      messages: [],
    };
    setConversations((prev) => [newThread, ...prev]);
    return newId;
  };

  const markAllNotificationsRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    fetch('/api/notifications/read-all', {
      method: 'POST',
      credentials: 'include',
    }).catch(() => {});
  };

  const markNotificationRead = (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
    fetch(`/api/notifications/${encodeURIComponent(id)}/read`, {
      method: 'PATCH',
      credentials: 'include',
    }).catch(() => {});
  };

  const unreadNotificationsCount = notifications.filter((n) => !n.isRead).length;
  const unreadMessagesCount = conversations.reduce((acc, c) => acc + c.unreadCount, 0);

  const isVerifiedAdmin = canAccessAdminDashboard({
    isAuthenticated: isDemoAuthenticated,
    accountType,
    user,
  });

  return (
    <SyntoniaContext.Provider
      value={{
        user,
        accountType,
        isVerifiedAdmin,
        isAuthInitialized,
        isDemoAuthenticated,
        loginDemo,
        registerDemo,
        logoutDemo,
        syncAuthUser,
        updateProfile,
        properties,
        propertyCategories,
        propertiesLoading,
        propertiesError,
        propertyCategoriesError,
        savedPropertyIds,
        isInitialFeedLoading,
        isRefreshingFeed,
        toggleSaveProperty,
        submitPartnerProperty,
        refreshHomeFeed,
        posts,
        scheduledPosts,
        suggestedAccounts,
        followedAccountIds,
        followedHandles,
        fetchPostById,
        toggleLikePost,
        toggleRepostPost,
        toggleBookmarkPost,
        sharePost,
        addCommentToPost,
        toggleLikeComment,
        addReplyToComment,
        toggleLikeReply,
        createPost,
        schedulePost,
        publishScheduledNow,
        cancelScheduledPost,
        toggleFollowAccount,
        toggleFollowByUsername,
        isFollowingHandle,
        myPropertyRequests,
        myPropertyRequestsLoading,
        submitPropertyRequest,
        fetchMyPropertyRequests,
        cancelPropertyRequest,
        roommates,
        toggleRoommateInterest,
        addRoommateProfile,
        complaints,
        submitComplaint,
        partnerStatus,
        partnerRole,
        partnerRejectionReason,
        partnerSubmittedProperties,
        partnerManagedListings,
        partnerListingsLoading,
        partnerListingsError,
        partnerRentals,
        partnerEnquiries,
        partnerMaintenance,
        submitPartnerApplication,
        refreshPartnerApplicationStatus,
        setDemoPartnerStatus,
        switchDemoAccount,
        refreshPartnerSpaceListings,
        createPartnerSpaceListing,
        updatePartnerSpaceListing,
        deletePartnerSpaceListing,
        conversations,
        sendMessage,
        startOrOpenThread,
        notifications,
        unreadNotificationsCount,
        unreadMessagesCount,
        refreshNotifications,
        markAllNotificationsRead,
        markNotificationRead,
      }}
    >
      {children}
    </SyntoniaContext.Provider>
  );
};

export function useSyntonia() {
  const ctx = useContext(SyntoniaContext);
  if (!ctx) {
    throw new Error('useSyntonia must be used inside SyntoniaProvider');
  }
  return ctx;
}
