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
  isDemoAuthAllowed,
  isSupabaseAuthConfigured,
  signOutSupabase,
} from '../services/authService';
import {
  fetchEligibleCommunityAccounts,
  fetchFollowedProfileIds,
  isMissingPublicProfilesViewError,
  isValidUuid,
} from '../services/onboardingService';
import {
  createSupabasePostComment,
  createSupabaseSocialPost,
  fetchSupabaseHomeFeedPosts,
  fetchSupabasePostById,
  incrementSupabasePostShare,
  toggleSupabaseCommentLike,
  toggleSupabasePostBookmark,
  toggleSupabasePostLike,
  toggleSupabasePostRepost,
  updateSupabaseProfile,
} from '../services/communityService';
import {
  cancelSupabasePropertyRequest,
  createPartnerSupabaseListing,
  deletePartnerSupabaseListing,
  fetchApprovedAvailableProperties,
  fetchMySupabasePropertyRequests,
  fetchPartnerSupabaseEnquiries,
  fetchPartnerSupabaseListings,
  fetchPropertyCategories,
  fetchSavedPropertyIds,
  submitSupabasePropertyRequest,
  toggleSavedPropertyInSupabase,
  updatePartnerSupabaseListing,
} from '../services/propertyService';
import {
  blockSupabaseUser,
  createSupabaseComplaint,
  fetchSupabaseBlockStatus,
  fetchSupabaseComplaints,
  fetchSupabaseConversations,
  fetchSupabaseNotifications,
  fetchSupabaseRoommates,
  markAllSupabaseNotificationsRead,
  markSupabaseNotificationRead,
  markSupabaseThreadRead,
  sendSupabaseMessage,
  startOrOpenSupabaseConversation,
  submitSupabaseMessageReport,
  submitSupabaseUserReport,
  toggleSupabaseRoommateInterest,
  unblockSupabaseUser,
  upsertSupabaseRoommateProfile,
  type BlockRelationshipStatus,
  type SafetyReportReason,
  type SafetyReportResult,
} from '../services/memberOperationsService';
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
  toggleSaveProperty: (propertyId: string) => Promise<void>;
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
  createPost: (input: NewPostInput) => Promise<{ ok: boolean; post: SocialPost; error?: string }>;
  schedulePost: (input: NewPostInput & { scheduledFor: string }) => ScheduledPost;
  publishScheduledNow: (scheduledId: string) => void;
  cancelScheduledPost: (scheduledId: string) => void;
  toggleFollowAccount: (accountId: string, onError?: (message: string) => void) => Promise<void>;
  toggleFollowByUsername: (
    usernameOrHandle: string,
    options?: { targetUserId?: string; onError?: (message: string) => void }
  ) => Promise<{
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
  toggleRoommateInterest: (roommateId: string) => Promise<void>;
  addRoommateProfile: (
    profile: Omit<RoommateProfile, 'id' | 'initials' | 'compatibilityScore' | 'pulseScore' | 'isActive'>
  ) => Promise<void>;

  complaints: AdvocacyComplaint[];
  submitComplaint: (input: NewComplaintInput) => Promise<AdvocacyComplaint>;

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
  activeThreadId: string | null;
  setActiveThreadId: (threadId: string | null) => void;
  sendMessage: (threadId: string, text: string) => Promise<void>;
  startOrOpenThread: (participant: {
    targetUserId?: string;
    roommateProfileId?: string;
    name: string;
    handle: string;
    initials: string;
    contextLabel: string;
  }) => Promise<string>;

  blockUser: (targetUserId: string) => Promise<{ ok: boolean; error?: string }>;
  unblockUser: (targetUserId: string) => Promise<{ ok: boolean; error?: string }>;
  getBlockStatus: (targetUserId: string) => Promise<BlockRelationshipStatus>;
  reportUser: (
    targetUserId: string,
    reason: SafetyReportReason,
    details?: string
  ) => Promise<SafetyReportResult>;
  reportMessage: (
    messageId: string,
    reason: SafetyReportReason,
    details?: string
  ) => Promise<SafetyReportResult>;

  notifications: AppNotification[];
  unreadNotificationsCount: number;
  unreadMessagesCount: number;
  refreshNotifications: () => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  markNotificationRead: (id: string) => Promise<void>;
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

  const [posts, setPosts] = useState<SocialPost[]>(() =>
    isSupabaseAuthConfigured() ? [] : DEMO_POSTS
  );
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

  const [roommates, setRoommates] = useState<RoommateProfile[]>(() =>
    supabaseActive ? [] : DEMO_ROOMMATES
  );
  const [complaints, setComplaints] = useState<AdvocacyComplaint[]>(() =>
    supabaseActive ? [] : DEMO_COMPLAINTS
  );

  const [partnerStatus, setPartnerStatus] = useState<PartnerVerificationStatus>('Not Applied');
  const [partnerRole, setPartnerRole] = useState<PartnerRole | null>(null);
  const [partnerRejectionReason, setPartnerRejectionReason] = useState<string | null>(null);
  const [partnerManagedListings, setPartnerManagedListings] = useState<PropertyListing[]>([]);
  const [partnerListingsLoading, setPartnerListingsLoading] = useState(false);
  const [partnerListingsError, setPartnerListingsError] = useState<string | null>(null);
  const [partnerRentals] = useState<PartnerRentalRecord[]>(() =>
    supabaseActive ? [] : DEMO_PARTNER_RENTALS
  );
  const [partnerEnquiries, setPartnerEnquiries] = useState<PartnerEnquiry[]>(() =>
    supabaseActive ? [] : DEMO_PARTNER_ENQUIRIES
  );
  const [partnerMaintenance] = useState<PartnerMaintenanceItem[]>(() =>
    supabaseActive ? [] : DEMO_PARTNER_MAINTENANCE
  );

  const [conversations, setConversations] = useState<ConversationThread[]>(() =>
    supabaseActive ? [] : DEMO_CONVERSATIONS
  );
  const [activeThreadId, setActiveThreadIdState] = useState<string | null>(null);
  const [notifications, setNotifications] = useState<AppNotification[]>(() =>
    supabaseActive ? [] : DEMO_NOTIFICATIONS
  );

  const propertiesRef = useRef(properties);
  const postsRef = useRef(posts);
  const followedAccountIdsRef = useRef(followedAccountIds);
  const followedHandlesRef = useRef(followedHandles);
  const suggestedAccountsRef = useRef(suggestedAccounts);
  const userRef = useRef(user);
  const accountTypeRef = useRef(accountType);
  const partnerRoleRef = useRef(partnerRole);
  const savedPropertyIdsRef = useRef(savedPropertyIds);
  const roommatesRef = useRef(roommates);
  const conversationsRef = useRef(conversations);

  propertiesRef.current = properties;
  postsRef.current = posts;
  followedAccountIdsRef.current = followedAccountIds;
  followedHandlesRef.current = followedHandles;
  suggestedAccountsRef.current = suggestedAccounts;
  userRef.current = user;
  accountTypeRef.current = accountType;
  partnerRoleRef.current = partnerRole;
  savedPropertyIdsRef.current = savedPropertyIds;
  roommatesRef.current = roommates;
  conversationsRef.current = conversations;

  const refreshNotifications = useCallback(
    async (uidOverride?: string, isAdminOverride?: boolean) => {
      if (isSupabaseAuthConfigured() && supabase) {
        try {
          const { data: sessionData } = await supabase.auth.getSession();
          const uid = uidOverride || sessionData.session?.user?.id;
          if (!uid) {
            setNotifications([]);
            return;
          }
          const isAdminFlag =
            typeof isAdminOverride === 'boolean'
              ? isAdminOverride
              : canAccessAdminDashboard({
                  isAuthenticated: true,
                  accountType: accountTypeRef.current,
                  user: userRef.current,
                });
          const items = await fetchSupabaseNotifications(uid, isAdminFlag);
          setNotifications(items);
        } catch {
          // Keep current notifications on transient failure
        }
        return;
      }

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
    },
    []
  );

  const refreshMemberOperationalData = useCallback(async (uid: string) => {
    if (!isSupabaseAuthConfigured() || !isValidUuid(uid)) return;
    const [savedIds, nextRoommates, nextComplaints, nextConversations] = await Promise.all([
      fetchSavedPropertyIds(uid),
      fetchSupabaseRoommates(uid),
      fetchSupabaseComplaints(uid),
      fetchSupabaseConversations(uid),
    ]);
    setSavedPropertyIds(savedIds);
    setRoommates(nextRoommates);
    setComplaints(nextComplaints);
    setConversations(nextConversations);
    setActiveThreadIdState((prev) =>
      prev && nextConversations.some((c) => c.id === prev) ? prev : null
    );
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
            let followedProfiles: Array<{ id: string; username: string | null }> | null = null;
            let profErr: { code?: string | null; message?: string | null } | null = null;

            const viewRes = await supabase
              .from('public_profiles')
              .select('id, username')
              .in('id', followedRes.ids);

            if (viewRes.error && isMissingPublicProfilesViewError(viewRes.error)) {
              const legacyRes = await supabase
                .from('profiles')
                .select('id, username')
                .in('id', followedRes.ids);
              followedProfiles = legacyRes.data;
              profErr = legacyRes.error;
            } else {
              followedProfiles = viewRes.data;
              profErr = viewRes.error;
            }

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
              isFollowingAuthor:
                followedSet.has(p.authorId) ||
                handleKeys.includes(normalizeHandleKey(p.authorHandle)),
            }))
          );
          return;
        }
        // Signed-out visitor in Supabase mode: never leak Express demo follow handles
        setFollowedAccountIds([]);
        setFollowedHandles([]);
        setSuggestedAccounts([]);
        setPosts((prev) => prev.map((p) => ({ ...p, isFollowingAuthor: false })));
        return;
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
        const sessionUid = supabase
          ? (await supabase.auth.getSession()).data.session?.user?.id
          : undefined;
        const [propsRes, catsRes, supabaseFeedRes] = await Promise.all([
          fetchApprovedAvailableProperties(),
          fetchPropertyCategories(),
          fetchSupabaseHomeFeedPosts(sessionUid),
        ]);

        if (catsRes.error) {
          setPropertyCategoriesError(catsRes.error);
        } else {
          setPropertyCategories(catsRes.categories);
          setPropertyCategoriesError(null);
        }

        const rawSupabasePosts = supabaseFeedRes.posts;
        const nextPosts: SocialPost[] = (
          rawSupabasePosts.length > 0
            ? rawSupabasePosts
            : supabaseFeedRes.error
              ? postsRef.current.length > 0
                ? postsRef.current
                : DEMO_POSTS
              : DEMO_POSTS
        ).map((post) => ({
          ...post,
          isFollowingAuthor:
            followedAccountIdsRef.current.includes(post.authorId) ||
            followedHandlesRef.current.includes(normalizeHandleKey(post.authorHandle)),
        }));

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

    if (isSupabaseAuthConfigured() && supabase) {
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        const uid = sessionData.session?.user?.id;
        if (!uid) {
          setPartnerManagedListings([]);
          setPartnerListingsError('Please sign in to access Partner Space.');
          return;
        }
        const [listingsRes, enqList] = await Promise.all([
          fetchPartnerSupabaseListings(uid),
          fetchPartnerSupabaseEnquiries(uid),
        ]);
        if (listingsRes.error) {
          setPartnerManagedListings([]);
          setPartnerListingsError(listingsRes.error);
        } else {
          setPartnerManagedListings(listingsRes.listings);
        }
        setPartnerEnquiries(enqList);
      } catch {
        setPartnerListingsError('Unable to reach Partner Space service.');
      } finally {
        setPartnerListingsLoading(false);
      }
      return;
    }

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

    if (isSupabaseAuthConfigured() && supabase) {
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        const uid = sessionData.session?.user?.id;
        if (!uid) {
          setMyPropertyRequests([]);
          return [];
        }
        const list = await fetchMySupabasePropertyRequests(uid);
        setMyPropertyRequests(list);
        return list;
      } catch {
        return [];
      } finally {
        setMyPropertyRequestsLoading(false);
      }
    }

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
        showLikedPostsPublicly: serverUser.showLikedPostsPublicly === true,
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
      const isAdminFlag = canAccessAdminDashboard({
        isAuthenticated: true,
        accountType: nextUser.accountType || 'tenant',
        user: nextUser,
      });
      await Promise.all([
        refreshHomeFeed().catch(() => {}),
        refreshFollowHandles(),
        refreshNotifications(nextUser.id, isAdminFlag),
        fetchMyPropertyRequests(),
        isSupabaseAuthConfigured() && nextUser.id && isValidUuid(nextUser.id)
          ? refreshMemberOperationalData(nextUser.id)
          : Promise.resolve(),
      ]);
    },
    [
      applyServerUser,
      fetchMyPropertyRequests,
      refreshFollowHandles,
      refreshHomeFeed,
      refreshMemberOperationalData,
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
            const isAdminFlag = canAccessAdminDashboard({
              isAuthenticated: true,
              accountType: hydrated.user.accountType || 'tenant',
              user: hydrated.user,
            });
            void refreshFollowHandles();
            void refreshNotifications(hydrated.user.id, isAdminFlag);
            void fetchMyPropertyRequests();
            if (hydrated.user.id) {
              void refreshMemberOperationalData(hydrated.user.id);
            }
            await marketplacePromise;
            return;
          }
          setIsDemoAuthenticated(false);
          await marketplacePromise;
          return;
        }

        if (!isDemoAuthAllowed()) {
          setIsDemoAuthenticated(false);
          return;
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
          setUser(INITIAL_DEMO_USER);
          setIsDemoAuthenticated(false);
          setAccountType('tenant');
          setPartnerStatus('Not Applied');
          setPartnerRole(null);
          setPartnerRejectionReason(null);
          setFollowedAccountIds([]);
          setFollowedHandles([]);
          setSuggestedAccounts([]);
          setSavedPropertyIds([]);
          setPartnerManagedListings([]);
          setPartnerSubmittedProperties([]);
          setPartnerListingsError(null);
          setPartnerEnquiries([]);
          setMyPropertyRequests([]);
          setRoommates([]);
          setComplaints([]);
          setConversations([]);
          setActiveThreadIdState(null);
          setNotifications([]);
          return;
        }
        if ((event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') && session) {
          // Defer Supabase queries outside onAuthStateChange's internal auth lock
          window.setTimeout(async () => {
            if (!active) return;
            const hydrated = await fetchCurrentSupabaseUser(session);
            if (active && hydrated.user) {
              applyServerUser(hydrated.user);
              const isAdminFlag = canAccessAdminDashboard({
                isAuthenticated: true,
                accountType: hydrated.user.accountType || 'tenant',
                user: hydrated.user,
              });
              void refreshFollowHandles();
              void refreshNotifications(hydrated.user.id, isAdminFlag);
              void fetchMyPropertyRequests();
              if (hydrated.user.id) {
                void refreshMemberOperationalData(hydrated.user.id);
              }
              if (hydrated.user.partnerStatus === 'Approved') {
                void refreshPartnerSpaceListings();
              }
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
    refreshMemberOperationalData,
    refreshNotifications,
    refreshPartnerSpaceListings,
  ]);

  const loginDemo = async (email: string): Promise<{ ok: boolean; error?: string }> => {
    if (!isDemoAuthAllowed()) {
      return { ok: false, error: 'Demo login is disabled in this environment.' };
    }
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
    if (!isDemoAuthAllowed()) {
      return { ok: false, error: 'Demo registration is disabled in this environment.' };
    }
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
      if (isSupabaseAuthConfigured()) {
        await signOutSupabase();
      } else {
        await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
      }
    } catch {
      // Clear local session state even if network fails
    }
    const useSupabase = isSupabaseAuthConfigured();
    setUser(INITIAL_DEMO_USER);
    setIsDemoAuthenticated(false);
    setAccountType('tenant');
    setPartnerStatus('Not Applied');
    setPartnerRole(null);
    setPartnerRejectionReason(null);
    setFollowedAccountIds([]);
    setFollowedHandles([]);
    setSuggestedAccounts(useSupabase ? [] : DEMO_SUGGESTED_ACCOUNTS);
    setSavedPropertyIds(useSupabase ? [] : ['prop-lekki-2bed']);
    setPartnerManagedListings([]);
    setPartnerSubmittedProperties([]);
    setPartnerListingsError(null);
    setPartnerEnquiries(useSupabase ? [] : DEMO_PARTNER_ENQUIRIES);
    setMyPropertyRequests([]);
    setRoommates(useSupabase ? [] : DEMO_ROOMMATES);
    setComplaints(useSupabase ? [] : DEMO_COMPLAINTS);
    setConversations(useSupabase ? [] : DEMO_CONVERSATIONS);
    setActiveThreadIdState(null);
    setNotifications([]);
  };

  const updateProfile = async (patch: Partial<UserProfileData>) => {
    if (isSupabaseAuthConfigured() && supabase) {
      const { data: sessionData } = await supabase.auth.getSession();
      const uid = sessionData.session?.user?.id;
      if (!uid) {
        throw new Error('Please sign in to update profile settings.');
      }
      const res = await updateSupabaseProfile(uid, {
        fullName: patch.fullName,
        bio: patch.bio,
        state: patch.state,
        city: patch.city,
        phone: patch.phone,
        avatarUrl: patch.avatarUrl,
        roommateSearchActive: patch.roommateSearchActive,
        showLikedPostsPublicly: patch.showLikedPostsPublicly,
      });
      if (res.error) {
        throw new Error(res.error);
      }
      const isClearingAvatar = typeof patch.avatarUrl === 'string' && !patch.avatarUrl.trim();
      const hydrated = await fetchCurrentSupabaseUser();
      if (hydrated.user) {
        applyServerUser(hydrated.user);
      } else {
        setUser((prev) => ({
          ...prev,
          ...patch,
          ...(isClearingAvatar ? { avatarUrl: undefined } : {}),
        }));
      }
      if (isClearingAvatar) {
        const cleanUsername = user.username.trim().replace(/^@+/, '').toLowerCase();
        setPosts((prev) =>
          prev.map((p) => {
            const pHandle = p.authorHandle.trim().replace(/^@+/, '').toLowerCase();
            const isOwn =
              p.authorId === uid ||
              p.authorId === 'current-user' ||
              Boolean(cleanUsername && pHandle === cleanUsername);
            return isOwn ? { ...p, authorAvatarUrl: undefined } : p;
          })
        );
      }
      return;
    }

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
    const isClearingAvatar = typeof patch.avatarUrl === 'string' && !patch.avatarUrl.trim();
    if (data?.user) {
      applyServerUser(data.user);
    } else {
      setUser((prev) => ({
        ...prev,
        ...patch,
        ...(isClearingAvatar ? { avatarUrl: undefined } : {}),
      }));
    }
    if (isClearingAvatar) {
      const cleanUsername = user.username.trim().replace(/^@+/, '').toLowerCase();
      setPosts((prev) =>
        prev.map((p) => {
          const pHandle = p.authorHandle.trim().replace(/^@+/, '').toLowerCase();
          const isOwn =
            (user.id && p.authorId === user.id) ||
            p.authorId === 'current-user' ||
            Boolean(cleanUsername && pHandle === cleanUsername);
          return isOwn ? { ...p, authorAvatarUrl: undefined } : p;
        })
      );
    }
  };

  const toggleSaveProperty = async (propertyId: string): Promise<void> => {
    const wasSaved = savedPropertyIdsRef.current.includes(propertyId);
    setSavedPropertyIds((prev) =>
      wasSaved ? prev.filter((id) => id !== propertyId) : [...prev, propertyId]
    );

    if (isSupabaseAuthConfigured() && supabase) {
      const { data: sessionData } = await supabase.auth.getSession();
      const uid = sessionData.session?.user?.id;
      if (!uid) {
        setSavedPropertyIds((prev) =>
          wasSaved ? [...prev, propertyId] : prev.filter((id) => id !== propertyId)
        );
        return;
      }
      if (!isValidUuid(propertyId)) return;
      const res = await toggleSavedPropertyInSupabase(uid, propertyId, wasSaved);
      if (!res.ok) {
        setSavedPropertyIds((prev) =>
          wasSaved
            ? prev.includes(propertyId)
              ? prev
              : [...prev, propertyId]
            : prev.filter((id) => id !== propertyId)
        );
      }
    }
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
      if (isSupabaseAuthConfigured() && supabase) {
        if (isValidUuid(postId)) {
          try {
            const { data: sessionData } = await supabase.auth.getSession();
            const uid = sessionData.session?.user?.id;
            const sbPost = await fetchSupabasePostById(postId, uid);
            if (sbPost) {
              const hydrated: SocialPost = {
                ...sbPost,
                isFollowingAuthor:
                  followedAccountIdsRef.current.includes(sbPost.authorId) ||
                  followedHandlesRef.current.includes(normalizeHandleKey(sbPost.authorHandle)),
              };
              mergeServerPost(hydrated);
              return hydrated;
            }
          } catch {
            // Fall back to cached posts below
          }
        }
        return (
          postsRef.current.find((p) => p.id === postId) ||
          DEMO_POSTS.find((p) => p.id === postId) ||
          null
        );
      }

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
    const currentPost = postsRef.current.find((p) => p.id === postId);
    const wasLiked = Boolean(currentPost?.isLiked);
    setPosts((prev) =>
      prev.map((post) =>
        post.id === postId
          ? {
              ...post,
              isLiked: !wasLiked,
              likes: wasLiked ? Math.max(0, post.likes - 1) : post.likes + 1,
            }
          : post
      )
    );

    const rollback = () => {
      setPosts((prev) =>
        prev.map((post) =>
          post.id === postId
            ? {
                ...post,
                isLiked: wasLiked,
                likes: wasLiked ? post.likes + 1 : Math.max(0, post.likes - 1),
              }
            : post
        )
      );
    };

    if (isSupabaseAuthConfigured() && supabase) {
      if (!isValidUuid(postId)) return;
      void supabase.auth.getSession().then(async ({ data }) => {
        const uid = data.session?.user?.id;
        if (!uid) {
          rollback();
          return;
        }
        const res = await toggleSupabasePostLike(uid, postId, wasLiked);
        if (!res.ok) rollback();
      });
      return;
    }

    fetch(`/api/posts/${encodeURIComponent(postId)}/like`, {
      method: 'POST',
      credentials: 'include',
    })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('Failed'))))
      .then((data) => {
        if (data?.post) mergeServerPost(data.post);
      })
      .catch(() => {
        rollback();
      });
  };

  const toggleRepostPost = (postId: string) => {
    const currentPost = postsRef.current.find((p) => p.id === postId);
    const wasReposted = Boolean(currentPost?.isReposted);
    setPosts((prev) =>
      prev.map((post) =>
        post.id === postId
          ? {
              ...post,
              isReposted: !wasReposted,
              reposts: wasReposted ? Math.max(0, post.reposts - 1) : post.reposts + 1,
            }
          : post
      )
    );

    const rollback = () => {
      setPosts((prev) =>
        prev.map((post) =>
          post.id === postId
            ? {
                ...post,
                isReposted: wasReposted,
                reposts: wasReposted ? post.reposts + 1 : Math.max(0, post.reposts - 1),
              }
            : post
        )
      );
    };

    if (isSupabaseAuthConfigured() && supabase) {
      if (!isValidUuid(postId)) return;
      void supabase.auth.getSession().then(async ({ data }) => {
        const uid = data.session?.user?.id;
        if (!uid) {
          rollback();
          return;
        }
        const res = await toggleSupabasePostRepost(uid, postId, wasReposted);
        if (!res.ok) rollback();
      });
      return;
    }

    fetch(`/api/posts/${encodeURIComponent(postId)}/repost`, {
      method: 'POST',
      credentials: 'include',
    })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('Failed'))))
      .then((data) => {
        if (data?.post) mergeServerPost(data.post);
      })
      .catch(() => {
        rollback();
      });
  };

  const toggleBookmarkPost = (postId: string) => {
    const currentPost = postsRef.current.find((p) => p.id === postId);
    const wasBookmarked = Boolean(currentPost?.isBookmarked);
    setPosts((prev) =>
      prev.map((post) =>
        post.id === postId ? { ...post, isBookmarked: !wasBookmarked } : post
      )
    );

    const rollback = () => {
      setPosts((prev) =>
        prev.map((post) =>
          post.id === postId ? { ...post, isBookmarked: wasBookmarked } : post
        )
      );
    };

    if (isSupabaseAuthConfigured() && supabase) {
      if (!isValidUuid(postId)) return;
      void supabase.auth.getSession().then(async ({ data }) => {
        const uid = data.session?.user?.id;
        if (!uid) {
          rollback();
          return;
        }
        const res = await toggleSupabasePostBookmark(uid, postId, wasBookmarked);
        if (!res.ok) rollback();
      });
      return;
    }

    fetch(`/api/posts/${encodeURIComponent(postId)}/bookmark`, {
      method: 'POST',
      credentials: 'include',
    })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('Failed'))))
      .then((data) => {
        if (data?.post) mergeServerPost(data.post);
      })
      .catch(() => {
        rollback();
      });
  };

  const sharePost = async (postId: string): Promise<void> => {
    setPosts((prev) =>
      prev.map((post) =>
        post.id === postId ? { ...post, shares: post.shares + 1 } : post
      )
    );

    if (isSupabaseAuthConfigured() && supabase) {
      if (isValidUuid(postId)) {
        await incrementSupabasePostShare(postId).catch(() => {});
      }
      return;
    }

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

    if (isSupabaseAuthConfigured() && !isValidUuid(postId)) {
      throw new Error('Comments are only supported on published community posts.');
    }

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

    const rollbackComment = () => {
      setPosts((prev) =>
        prev.map((post) =>
          post.id === postId
            ? { ...post, comments: post.comments.filter((c) => c.id !== tempCommentId) }
            : post
        )
      );
    };

    if (isSupabaseAuthConfigured() && supabase) {
      const { data: sessionData } = await supabase.auth.getSession();
      const uid = sessionData.session?.user?.id;
      if (!uid) {
        rollbackComment();
        throw new Error('Please sign in to post a comment.');
      }
      const res = await createSupabasePostComment({
        postId,
        authorId: uid,
        content: trimmed,
        mediaImage,
      });
      if (res.error) {
        rollbackComment();
        throw new Error(res.error);
      }
      if (res.post) {
        mergeServerPost(res.post);
      }
      return;
    }

    const res = await fetch(`/api/posts/${encodeURIComponent(postId)}/comment`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ content: trimmed, mediaImage }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      rollbackComment();
      throw new Error(data.error || 'Unable to post comment.');
    }
    if (data?.post) {
      mergeServerPost(data.post);
    }
  };

  const toggleLikeComment = async (postId: string, commentId: string): Promise<void> => {
    const targetComment = postsRef.current
      .find((p) => p.id === postId)
      ?.comments.find((c) => c.id === commentId);
    const wasLiked = Boolean(targetComment?.isLiked);

    setPosts((prev) =>
      prev.map((post) =>
        post.id === postId
          ? {
              ...post,
              comments: post.comments.map((c) => {
                if (c.id !== commentId) return c;
                const currentLikes = c.likes ?? 0;
                return {
                  ...c,
                  isLiked: !wasLiked,
                  likes: !wasLiked ? currentLikes + 1 : Math.max(0, currentLikes - 1),
                };
              }),
            }
          : post
      )
    );

    const rollback = () => {
      setPosts((prev) =>
        prev.map((post) =>
          post.id === postId
            ? {
                ...post,
                comments: post.comments.map((c) => {
                  if (c.id !== commentId) return c;
                  const currentLikes = c.likes ?? 0;
                  return {
                    ...c,
                    isLiked: wasLiked,
                    likes: wasLiked ? currentLikes + 1 : Math.max(0, currentLikes - 1),
                  };
                }),
              }
            : post
        )
      );
    };

    if (isSupabaseAuthConfigured() && supabase) {
      if (!isValidUuid(commentId)) return;
      const { data: sessionData } = await supabase.auth.getSession();
      const uid = sessionData.session?.user?.id;
      if (!uid) {
        rollback();
        return;
      }
      const res = await toggleSupabaseCommentLike(uid, commentId, wasLiked);
      if (!res.ok) rollback();
      return;
    }

    try {
      const res = await fetch(
        `/api/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}/like`,
        {
          method: 'POST',
          credentials: 'include',
        }
      );
      if (!res.ok) {
        rollback();
        return;
      }
      const data = await res.json();
      if (data?.post) mergeServerPost(data.post);
    } catch {
      rollback();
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

    if (isSupabaseAuthConfigured() && (!isValidUuid(postId) || !isValidUuid(commentId))) {
      throw new Error('Replies are only supported on published community posts.');
    }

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

    const rollbackReply = () => {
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
    };

    if (isSupabaseAuthConfigured() && supabase) {
      const { data: sessionData } = await supabase.auth.getSession();
      const uid = sessionData.session?.user?.id;
      if (!uid) {
        rollbackReply();
        throw new Error('Please sign in to post a reply.');
      }
      const res = await createSupabasePostComment({
        postId,
        authorId: uid,
        content: trimmed,
        mediaImage,
        parentCommentId: commentId,
      });
      if (res.error) {
        rollbackReply();
        throw new Error(res.error);
      }
      if (res.post) {
        mergeServerPost(res.post);
      }
      return;
    }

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
      rollbackReply();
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
    const targetReply = postsRef.current
      .find((p) => p.id === postId)
      ?.comments.find((c) => c.id === commentId)
      ?.replies?.find((r) => r.id === replyId);
    const wasLiked = Boolean(targetReply?.isLiked);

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
                        return {
                          ...r,
                          isLiked: !wasLiked,
                          likes: !wasLiked ? r.likes + 1 : Math.max(0, r.likes - 1),
                        };
                      }),
                    }
                  : c
              ),
            }
          : post
      )
    );

    const rollback = () => {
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
                          return {
                            ...r,
                            isLiked: wasLiked,
                            likes: wasLiked ? r.likes + 1 : Math.max(0, r.likes - 1),
                          };
                        }),
                      }
                    : c
                ),
              }
            : post
        )
      );
    };

    if (isSupabaseAuthConfigured() && supabase) {
      if (!isValidUuid(replyId)) return;
      const { data: sessionData } = await supabase.auth.getSession();
      const uid = sessionData.session?.user?.id;
      if (!uid) {
        rollback();
        return;
      }
      const res = await toggleSupabaseCommentLike(uid, replyId, wasLiked);
      if (!res.ok) rollback();
      return;
    }

    try {
      const res = await fetch(
        `/api/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}/replies/${encodeURIComponent(replyId)}/like`,
        {
          method: 'POST',
          credentials: 'include',
        }
      );
      if (!res.ok) {
        rollback();
        return;
      }
      const data = await res.json();
      if (data?.post) mergeServerPost(data.post);
    } catch {
      rollback();
    }
  };

  const createPost = useCallback(
    async (input: NewPostInput): Promise<{ ok: boolean; post: SocialPost; error?: string }> => {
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
        authorAvatarUrl: user.avatarUrl || undefined,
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

      if (isSupabaseAuthConfigured() && supabase) {
        const authorId = user.id || '';
        if (!isValidUuid(authorId)) {
          setPosts((prev) => prev.filter((p) => p.id !== tempId));
          return {
            ok: false,
            post: newPost,
            error: 'Please sign in with an active account to publish posts.',
          };
        }
        try {
          const result = await createSupabaseSocialPost({
            authorId,
            authorState: user.state,
            content: input.content,
            category: input.category,
            hashtags: input.hashtags,
            mediaImage: input.mediaImage,
            mediaImages: input.mediaImages,
            mediaVideoUrl: input.mediaVideoUrl,
            mediaVideoThumbnail: input.mediaVideoThumbnail,
            mediaVideoDurationSec: input.mediaVideoDurationSec,
          });
          if (result.post) {
            setPosts((prev) => prev.map((p) => (p.id === tempId ? result.post! : p)));
            return { ok: true, post: result.post };
          }
          setPosts((prev) => prev.filter((p) => p.id !== tempId));
          return {
            ok: false,
            post: newPost,
            error: result.error || 'Unable to publish post right now.',
          };
        } catch (err) {
          setPosts((prev) => prev.filter((p) => p.id !== tempId));
          return {
            ok: false,
            post: newPost,
            error: err instanceof Error ? err.message : 'Unable to publish post right now.',
          };
        }
      }

      try {
        const res = await fetch('/api/posts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify(input),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setPosts((prev) => prev.filter((p) => p.id !== tempId));
          return {
            ok: false,
            post: newPost,
            error: data?.error || 'Unable to publish post right now.',
          };
        }
        if (data?.post) {
          setPosts((prev) => prev.map((p) => (p.id === tempId ? data.post : p)));
          return { ok: true, post: data.post as SocialPost };
        }
        return { ok: true, post: newPost };
      } catch {
        setPosts((prev) => prev.filter((p) => p.id !== tempId));
        return {
          ok: false,
          post: newPost,
          error: 'Network error while publishing post.',
        };
      }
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
    void createPost({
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
          void createPost({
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
    async (
      uid: string,
      targetId: string,
      targetHandleKey?: string,
      onError?: (message: string) => void
    ) => {
      if (!supabase || !targetId || !isValidUuid(targetId) || targetId === uid) {
        return null;
      }

      const currentlyFollowing = followedAccountIdsRef.current.includes(targetId);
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
      setPosts((prev) =>
        prev.map((p) =>
          p.authorId === targetId ||
          (targetHandleKey && normalizeHandleKey(p.authorHandle) === targetHandleKey)
            ? { ...p, isFollowingAuthor: nextFollow }
            : p
        )
      );
      setUser((u) => ({
        ...u,
        followingCount: nextFollow ? u.followingCount + 1 : Math.max(0, u.followingCount - 1),
      }));

      const rollbackFollowCount = () => {
        setUser((u) => ({
          ...u,
          followingCount: nextFollow ? Math.max(0, u.followingCount - 1) : u.followingCount + 1,
        }));
      };

      const formatFollowMutationError = (err: {
        code?: string | null;
        message?: string | null;
      }) => {
        if (err.code === '42501') {
          return 'Your account must be active and age-verified to follow members.';
        }
        return err.message || 'Unable to update follow status right now. Please try again.';
      };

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
            rollbackFollowCount();
            await refreshFollowHandles();
            onError?.(formatFollowMutationError(error));
            return null;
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
            rollbackFollowCount();
            await refreshFollowHandles();
            onError?.(formatFollowMutationError(error));
            return null;
          }
        }
        return { isFollowing: nextFollow };
      } catch (err) {
        console.error('[Syntonía Follow] Unexpected error toggling follow:', err);
        rollbackFollowCount();
        await refreshFollowHandles();
        onError?.('Unable to update follow status right now. Please try again.');
        return null;
      }
    },
    [refreshFollowHandles]
  );

  const toggleFollowByUsername = useCallback(
    async (
      usernameOrHandle: string,
      options?: { targetUserId?: string; onError?: (message: string) => void }
    ) => {
      const key = normalizeHandleKey(usernameOrHandle);
      const requestedTargetId = options?.targetUserId?.trim();

      if (
        (!key && !requestedTargetId) ||
        (key && key === normalizeHandleKey(user.username)) ||
        (requestedTargetId && requestedTargetId === user.id)
      ) {
        return null;
      }

      if (isSupabaseAuthConfigured() && supabase) {
        const { data: sessionData } = await supabase.auth.getSession();
        const uid = sessionData.session?.user?.id;
        if (!uid) {
          options?.onError?.('Please sign in to follow community members.');
          return null;
        }

        if (requestedTargetId && !isValidUuid(requestedTargetId)) {
          options?.onError?.('Sample preview accounts cannot be followed.');
          return null;
        }

        if (requestedTargetId && requestedTargetId === uid) {
          return null;
        }

        let targetId = '';
        let resolvedHandleKey = key;

        if (requestedTargetId) {
          const localById = suggestedAccountsRef.current.find((acc) => acc.id === requestedTargetId);
          if (localById) {
            targetId = localById.id;
            resolvedHandleKey = normalizeHandleKey(localById.handle) || key;
          } else {
            let targetProfile: { id: string; username: string | null } | null = null;
            let error: { code?: string | null; message?: string | null } | null = null;

            const viewRes = await supabase
              .from('public_profiles')
              .select('id, username')
              .eq('id', requestedTargetId)
              .maybeSingle();

            if (viewRes.error && isMissingPublicProfilesViewError(viewRes.error)) {
              const legacyRes = await supabase
                .from('profiles')
                .select('id, username')
                .eq('id', requestedTargetId)
                .maybeSingle();
              targetProfile = legacyRes.data;
              error = legacyRes.error;
            } else {
              targetProfile = viewRes.data;
              error = viewRes.error;
            }

            if (error || !targetProfile?.id) {
              console.warn('[Syntonía Follow] Could not resolve target profile by ID:', requestedTargetId);
              options?.onError?.('This account is not available to follow right now.');
              return null;
            }

            targetId = targetProfile.id;
            resolvedHandleKey = normalizeHandleKey(targetProfile.username || '') || key;
          }
        } else {
          const localMatch = suggestedAccountsRef.current.find(
            (acc) => normalizeHandleKey(acc.handle) === key
          );
          targetId = localMatch?.id || '';
          if (!targetId) {
            let targetProfile: { id: string; username: string | null } | null = null;
            let error: { code?: string | null; message?: string | null } | null = null;

            const viewRes = await supabase
              .from('public_profiles')
              .select('id, username')
              .eq('username', key)
              .maybeSingle();

            if (viewRes.error && isMissingPublicProfilesViewError(viewRes.error)) {
              const legacyRes = await supabase
                .from('profiles')
                .select('id, username')
                .eq('username', key)
                .maybeSingle();
              targetProfile = legacyRes.data;
              error = legacyRes.error;
            } else {
              targetProfile = viewRes.data;
              error = viewRes.error;
            }

            if (error || !targetProfile?.id) {
              console.warn('[Syntonía Follow] Could not resolve target profile for handle:', key);
              options?.onError?.('This account could not be found in active community profiles.');
              return null;
            }
            targetId = targetProfile.id;
            resolvedHandleKey = normalizeHandleKey(targetProfile.username || '') || key;
          }
        }

        return applySupabaseFollowToggle(uid, targetId, resolvedHandleKey, options?.onError);
      }

      if (!isDemoAuthAllowed()) {
        options?.onError?.('Please sign in to follow community members.');
        return null;
      }

      const currentlyFollowing = followedHandlesRef.current.includes(key);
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

      const rollbackDemoCount = () => {
        setUser((u) => ({
          ...u,
          followingCount: nextFollow ? Math.max(0, u.followingCount - 1) : u.followingCount + 1,
        }));
      };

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
        const errBody = await res.json().catch(() => ({}));
        rollbackDemoCount();
        await refreshFollowHandles();
        options?.onError?.(errBody?.error || 'Unable to follow this account right now.');
        return null;
      } catch {
        rollbackDemoCount();
        await refreshFollowHandles();
        options?.onError?.('Network error while updating follow status.');
        return null;
      }
    },
    [applySupabaseFollowToggle, refreshFollowHandles, user.id, user.username]
  );

  const toggleFollowAccount = async (
    accountId: string,
    onError?: (message: string) => void
  ) => {
    const acc = suggestedAccountsRef.current.find((a) => a.id === accountId);
    if (isSupabaseAuthConfigured() && supabase) {
      const { data: sessionData } = await supabase.auth.getSession();
      const uid = sessionData.session?.user?.id;
      if (uid) {
        const handleKey = acc ? normalizeHandleKey(acc.handle) : undefined;
        await applySupabaseFollowToggle(uid, accountId, handleKey, onError);
        return;
      }
      onError?.('Please sign in to follow community members.');
      return;
    }
    if (!acc) return;
    await toggleFollowByUsername(acc.handle, { targetUserId: acc.id, onError });
  };

  const submitPropertyRequest = async (input: NewPropertyRequestInput) => {
    if (isSupabaseAuthConfigured() && supabase) {
      const { data: sessionData } = await supabase.auth.getSession();
      const uid = sessionData.session?.user?.id;
      if (!uid) {
        throw new Error('Please sign in to submit a property request.');
      }
      const res = await submitSupabasePropertyRequest({
        userId: uid,
        requesterEmail: userRef.current.email,
        requesterName: userRef.current.fullName,
        requesterUsername: userRef.current.username,
        input,
      });
      setMyPropertyRequests((prev) => [res.request, ...prev]);
      await refreshNotifications(uid);
      return res;
    }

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
    if (isSupabaseAuthConfigured() && supabase) {
      const { data: sessionData } = await supabase.auth.getSession();
      const uid = sessionData.session?.user?.id;
      if (!uid) {
        throw new Error('Please sign in to manage property requests.');
      }
      const updated = await cancelSupabasePropertyRequest(uid, requestId);
      setMyPropertyRequests((prev) => prev.map((r) => (r.id === requestId ? updated : r)));
      return updated;
    }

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

  const toggleRoommateInterest = async (roommateId: string): Promise<void> => {
    const existing = roommatesRef.current.find((rm) => rm.id === roommateId);
    const wasSent = Boolean(existing?.interestSent);
    setRoommates((prev) =>
      prev.map((rm) => (rm.id === roommateId ? { ...rm, interestSent: !wasSent } : rm))
    );

    if (isSupabaseAuthConfigured() && supabase) {
      if (!isValidUuid(roommateId)) return;
      const { data: sessionData } = await supabase.auth.getSession();
      const uid = sessionData.session?.user?.id;
      if (!uid) {
        setRoommates((prev) =>
          prev.map((rm) => (rm.id === roommateId ? { ...rm, interestSent: wasSent } : rm))
        );
        throw new Error('Please sign in to express roommate interest.');
      }
      const res = await toggleSupabaseRoommateInterest(uid, roommateId, wasSent);
      if (!res.ok) {
        setRoommates((prev) =>
          prev.map((rm) => (rm.id === roommateId ? { ...rm, interestSent: wasSent } : rm))
        );
        throw new Error(res.error || 'Unable to update roommate interest.');
      }
    }
  };

  const addRoommateProfile: SyntoniaContextValue['addRoommateProfile'] = async (profile) => {
    if (isSupabaseAuthConfigured() && supabase) {
      const { data: sessionData } = await supabase.auth.getSession();
      const uid = sessionData.session?.user?.id;
      if (!uid) {
        throw new Error('Please sign in to publish a roommate listing.');
      }
      const res = await upsertSupabaseRoommateProfile(uid, profile);
      if (res.error || !res.roommate) {
        throw new Error(res.error || 'Unable to save roommate listing.');
      }
      setRoommates((prev) => {
        const filtered = prev.filter((item) => item.id !== res.roommate!.id && item.userId !== uid);
        return [res.roommate!, ...filtered];
      });
      return;
    }

    const res = await fetch('/api/roommates', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        age: profile.age,
        budgetMinNaira: profile.budgetMinNaira,
        budgetMaxNaira: profile.budgetMaxNaira,
        sharingCount: profile.sharingCount,
        bio: profile.bio,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || 'Could not publish roommate profile. Check your entries.');
    }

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

  const submitComplaint = async (input: NewComplaintInput): Promise<AdvocacyComplaint> => {
    if (isSupabaseAuthConfigured() && supabase) {
      const { data: sessionData } = await supabase.auth.getSession();
      const uid = sessionData.session?.user?.id;
      if (!uid) {
        throw new Error('Please sign in to submit an advocacy complaint.');
      }
      const res = await createSupabaseComplaint(uid, input);
      if (res.error || !res.complaint) {
        throw new Error(res.error || 'Unable to submit complaint.');
      }
      setComplaints((prev) => [res.complaint!, ...prev]);
      return res.complaint;
    }

    const res = await fetch('/api/advocacy/complaints', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        category: input.category,
        propertyReference: input.propertyReference,
        description: input.description,
        dateOccurred: input.dateOccurred,
        attachments: input.attachments,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(
        data?.error || 'Could not submit your complaint. Check your details and try again.'
      );
    }

    const refId =
      data?.complaint?.referenceId || `ADV-2026-${Math.floor(1000 + Math.random() * 9000)}`;
    const nowDate = new Date().toISOString().slice(0, 10);
    const created: AdvocacyComplaint = {
      id: data?.complaint?.id || `cmp-${Date.now()}`,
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
    if (!isDemoAuthAllowed()) {
      return;
    }
    if (mode === 'admin' || mode === 'approved-partner') {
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
          setPartnerManagedListings([]);
          setPartnerListingsError(null);
          await Promise.all([
            refreshHomeFeed().catch(() => {}),
            refreshFollowHandles(),
            refreshNotifications(),
            fetchMyPropertyRequests(),
          ]);
        }
      }
    } catch {
      // Do not escalate or mutate authenticated role state on failed server switch
    }
  };

  const setDemoPartnerStatus = async (status: PartnerVerificationStatus, role?: PartnerRole) => {
    if (!isDemoAuthAllowed() || status === 'Approved') {
      return;
    }
    if (status === 'Pending Review') {
      await switchDemoAccount('pending-partner', role || partnerRole || 'Landlord');
    } else {
      await switchDemoAccount('tenant');
    }
  };

  const createPartnerSpaceListing = async (payload: Record<string, unknown>): Promise<PropertyListing> => {
    if (isSupabaseAuthConfigured() && supabase) {
      const { data: sessionData } = await supabase.auth.getSession();
      const uid = sessionData.session?.user?.id;
      if (!uid) {
        throw new Error('Approved partner session required to create listings.');
      }
      const created = await createPartnerSupabaseListing(uid, partnerRoleRef.current, payload);
      setPartnerManagedListings((prev) => [created, ...prev]);
      return created;
    }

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
    if (isSupabaseAuthConfigured() && supabase) {
      const { data: sessionData } = await supabase.auth.getSession();
      const uid = sessionData.session?.user?.id;
      if (!uid) {
        throw new Error('Approved partner session required to update listings.');
      }
      const updated = await updatePartnerSupabaseListing(uid, id, patch);
      setPartnerManagedListings((prev) => prev.map((item) => (item.id === id ? updated : item)));
      setProperties((prev) =>
        prev.map((item) => (item.id === id ? { ...item, ...updated } : item))
      );
      return updated;
    }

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
    if (isSupabaseAuthConfigured() && supabase) {
      const { data: sessionData } = await supabase.auth.getSession();
      const uid = sessionData.session?.user?.id;
      if (!uid) {
        throw new Error('Approved partner session required to remove listings.');
      }
      await deletePartnerSupabaseListing(uid, id);
      setPartnerManagedListings((prev) => prev.filter((item) => item.id !== id));
      setProperties((prev) => prev.filter((item) => item.id !== id));
      return;
    }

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

  const setActiveThreadId = useCallback((threadId: string | null) => {
    setActiveThreadIdState(threadId);
    if (!threadId) return;
    setConversations((prev) =>
      prev.map((c) => (c.id === threadId ? { ...c, unreadCount: 0 } : c))
    );
    if (isSupabaseAuthConfigured() && supabase && isValidUuid(threadId)) {
      void supabase.auth.getSession().then(({ data }) => {
        const uid = data.session?.user?.id;
        if (uid) void markSupabaseThreadRead(uid, threadId);
      });
    }
  }, []);

  const sendMessage = async (threadId: string, text: string): Promise<void> => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const tempMsgId = `msg-${Date.now()}`;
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
                  id: tempMsgId,
                  sender: 'me',
                  text: trimmed,
                  timestamp: 'Just now',
                },
              ],
            }
          : thread
      )
    );

    if (isSupabaseAuthConfigured() && supabase) {
      const rollbackMsg = () => {
        setConversations((prev) =>
          prev.map((thread) =>
            thread.id === threadId
              ? { ...thread, messages: thread.messages.filter((m) => m.id !== tempMsgId) }
              : thread
          )
        );
      };
      const { data: sessionData } = await supabase.auth.getSession();
      const uid = sessionData.session?.user?.id;
      if (!uid) {
        rollbackMsg();
        throw new Error('Please sign in to send messages.');
      }
      const res = await sendSupabaseMessage(uid, threadId, trimmed);
      if (res.error || !res.message) {
        rollbackMsg();
        throw new Error(res.error || 'Unable to send message right now.');
      }
      setConversations((prev) =>
        prev.map((thread) =>
          thread.id === threadId
            ? {
                ...thread,
                messages: thread.messages.map((m) => (m.id === tempMsgId ? res.message! : m)),
              }
            : thread
        )
      );
    }
  };

  const startOrOpenThread: SyntoniaContextValue['startOrOpenThread'] = async (participant) => {
    const existing = conversationsRef.current.find(
      (c) =>
        (participant.targetUserId && c.targetUserId === participant.targetUserId) ||
        c.participantHandle.toLowerCase() === participant.handle.toLowerCase()
    );
    if (existing) {
      setActiveThreadId(existing.id);
      return existing.id;
    }

    if (isSupabaseAuthConfigured() && supabase) {
      const { data: sessionData } = await supabase.auth.getSession();
      const uid = sessionData.session?.user?.id;
      if (!uid) {
        throw new Error('Please sign in to start a conversation.');
      }
      const res = await startOrOpenSupabaseConversation(uid, participant);
      if (res.error || !res.conversationId) {
        throw new Error(res.error || 'Unable to open conversation right now.');
      }
      const updatedConvs = await fetchSupabaseConversations(uid);
      setConversations(updatedConvs);
      setActiveThreadId(res.conversationId);
      return res.conversationId;
    }

    const newId = `chat-${Date.now()}`;
    const newThread: ConversationThread = {
      id: newId,
      targetUserId: participant.targetUserId,
      participantName: participant.name,
      participantHandle: participant.handle,
      participantInitials: participant.initials,
      contextLabel: participant.contextLabel,
      unreadCount: 0,
      lastTimestamp: 'New',
      messages: [],
    };
    setConversations((prev) => [newThread, ...prev]);
    setActiveThreadIdState(newId);
    return newId;
  };

  const blockUser = useCallback(
    async (targetUserId: string): Promise<{ ok: boolean; error?: string }> => {
      if (!isSupabaseAuthConfigured() || !supabase) {
        return { ok: false, error: 'Please sign in to block a user.' };
      }
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      const uid = sessionData.session?.user?.id;
      if (sessionError || !uid) {
        return { ok: false, error: sessionError?.message || 'Please sign in to block a user.' };
      }
      return blockSupabaseUser(uid, targetUserId);
    },
    []
  );

  const unblockUser = useCallback(
    async (targetUserId: string): Promise<{ ok: boolean; error?: string }> => {
      if (!isSupabaseAuthConfigured() || !supabase) {
        return { ok: false, error: 'Please sign in to unblock a user.' };
      }
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      const uid = sessionData.session?.user?.id;
      if (sessionError || !uid) {
        return { ok: false, error: sessionError?.message || 'Please sign in to unblock a user.' };
      }
      return unblockSupabaseUser(uid, targetUserId);
    },
    []
  );

  const getBlockStatus = useCallback(
    async (targetUserId: string): Promise<BlockRelationshipStatus> => {
      if (!isSupabaseAuthConfigured() || !supabase) {
        return {
          isBlocked: false,
          blockedByMe: false,
          blockedMe: false,
          error: 'Please sign in to check block status.',
        };
      }
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      const uid = sessionData.session?.user?.id;
      if (sessionError || !uid) {
        return {
          isBlocked: false,
          blockedByMe: false,
          blockedMe: false,
          error: sessionError?.message || 'Please sign in to check block status.',
        };
      }
      return fetchSupabaseBlockStatus(uid, targetUserId);
    },
    []
  );

  const reportUser = useCallback(
    async (
      targetUserId: string,
      reason: SafetyReportReason,
      details = ''
    ): Promise<SafetyReportResult> => {
      if (!isSupabaseAuthConfigured() || !supabase) {
        return { ok: false, error: 'Please sign in to report a user.' };
      }
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      const uid = sessionData.session?.user?.id;
      if (sessionError || !uid) {
        return { ok: false, error: sessionError?.message || 'Please sign in to report a user.' };
      }
      return submitSupabaseUserReport(targetUserId, reason, details);
    },
    []
  );

  const reportMessage = useCallback(
    async (
      messageId: string,
      reason: SafetyReportReason,
      details = ''
    ): Promise<SafetyReportResult> => {
      if (!isSupabaseAuthConfigured() || !supabase) {
        return { ok: false, error: 'Please sign in to report a message.' };
      }
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      const uid = sessionData.session?.user?.id;
      if (sessionError || !uid) {
        return {
          ok: false,
          error: sessionError?.message || 'Please sign in to report a message.',
        };
      }
      return submitSupabaseMessageReport(messageId, reason, details);
    },
    []
  );

  const markAllNotificationsRead = async (): Promise<void> => {
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    if (isSupabaseAuthConfigured() && supabase) {
      const { data: sessionData } = await supabase.auth.getSession();
      const uid = sessionData.session?.user?.id;
      if (uid) {
        const isAdminFlag = canAccessAdminDashboard({
          isAuthenticated: isDemoAuthenticated,
          accountType,
          user,
        });
        await markAllSupabaseNotificationsRead(uid, isAdminFlag).catch(() => {});
      }
      return;
    }
    await fetch('/api/notifications/read-all', {
      method: 'POST',
      credentials: 'include',
    }).catch(() => {});
  };

  const markNotificationRead = async (id: string): Promise<void> => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
    if (isSupabaseAuthConfigured()) {
      await markSupabaseNotificationRead(id).catch(() => {});
      return;
    }
    await fetch(`/api/notifications/${encodeURIComponent(id)}/read`, {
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
        activeThreadId,
        setActiveThreadId,
        sendMessage,
        startOrOpenThread,
        blockUser,
        unblockUser,
        getBlockStatus,
        reportUser,
        reportMessage,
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
