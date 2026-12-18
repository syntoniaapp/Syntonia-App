import express, { type NextFunction, type Request, type Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { VALIDATION_CONFIG, type MediaKindKey } from './src/config/validationConfig.ts';
import {
  validateEmail,
  validateFullName,
  validateNumberRule,
  validatePassword,
  validatePhoneNumber,
  validateTextRule,
  validateUsernameString,
} from './src/utils/validation.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, '.data');
const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');
const PRIVATE_UPLOADS_DIR = path.resolve(DATA_DIR, 'private-uploads');
const STORE_PATH = path.join(DATA_DIR, 'syntonia-store.json');

type PartnerStatus = 'Not Applied' | 'Pending Review' | 'Under Verification' | 'Approved';
type PartnerRole = 'Landlord' | 'Direct Caretaker' | 'Direct Agent';
type AccountType = 'tenant' | 'partner' | 'admin';
type PropertyCategory = 'apartments' | 'shortlets' | 'offices' | 'shops';
type PropertyRequestType = 'Apartment' | 'Shortlet' | 'Office' | 'Shop' | 'Other';
type PropertyRequestStatus =
  | 'New Request'
  | 'Sourcing in Progress'
  | 'Property Found'
  | 'Contacted'
  | 'Fulfilled'
  | 'Closed'
  | 'Cancelled';

type OnboardingStep = 'username' | 'avatar' | 'interests' | 'community' | 'completed';
type AuthProviderType = 'email' | 'google';

interface ServerUserRecord {
  id: string;
  email: string;
  phone: string;
  fullName: string;
  username: string;
  initials: string;
  bio: string;
  state: string;
  city: string;
  joinedDate: string;
  pulseScore: number;
  followersCount: number;
  followingCount: number;
  roommateSearchActive: boolean;
  showLikedPostsPublicly: boolean;
  promoCodeUsed: string;
  accountType: AccountType;
  partnerStatus: PartnerStatus;
  partnerRole: PartnerRole | null;
  isOfficial?: boolean;
  avatarUrl?: string;
  interests?: string[];
  onboardingCompleted?: boolean;
  onboardingStep?: OnboardingStep;
  authProvider?: AuthProviderType;
  passwordHash?: string;
}

interface ServerPropertyListing {
  id: string;
  referenceId: string;
  ownerId: string;
  title: string;
  category: PropertyCategory;
  propertyType: string;
  description: string;
  state: string;
  city: string;
  neighbourhood: string;
  addressDescription: string;
  priceNaira: number;
  duration: 'per annum' | 'per night' | 'per month';
  availability: 'Available' | 'Rented' | 'Unavailable';
  verifiedBySyntonia: boolean;
  bedrooms: number;
  bathrooms: number;
  toilets: number;
  parkingSpaces: number;
  furnishing: 'Furnished' | 'Semi-Furnished' | 'Unfurnished';
  electricityInfo: string;
  waterSupply: string;
  securityInfo: string;
  facilities: string[];
  additionalInfo?: string;
  featured?: boolean;
  images: { id: string; url?: string; svgVariant?: 'floorplan' | 'neighborhood' | 'utilities'; caption: string }[];
  createdAt: string;
  partnerRoleLabel: PartnerRole;
  approvalStatus: 'Approved' | 'Pending Admin Review';
}

interface ServerCommentReply {
  id: string;
  authorName: string;
  authorHandle: string;
  authorInitials: string;
  isOfficial?: boolean;
  content: string;
  mediaImage?: string;
  createdAt: string;
  likes: number;
  likedByUserIds: string[];
}

interface ServerPostComment {
  id: string;
  authorName: string;
  authorHandle: string;
  authorInitials: string;
  isOfficial?: boolean;
  content: string;
  mediaImage?: string;
  createdAt: string;
  likes?: number;
  likedByUserIds?: string[];
  replies?: ServerCommentReply[];
}

interface ServerSocialPost {
  id: string;
  authorId: string;
  authorName: string;
  authorHandle: string;
  authorInitials: string;
  authorRole?: string;
  authorState: string;
  authorPulse: number;
  isOfficial?: boolean;
  category: 'Education' | 'Opportunities' | 'Entertainment' | 'Technology' | 'Business' | 'News & Gists' | 'Housing';
  feedScope: ('for-you' | 'trending' | 'nigeria' | 'campus')[];
  content: string;
  hashtags: string[];
  mediaImage?: string;
  mediaImages?: string[];
  mediaCaption?: string;
  mediaVideoUrl?: string;
  mediaVideoName?: string;
  mediaVideoThumbnail?: string;
  mediaVideoDurationSec?: number;
  mediaVideoMimeType?: string;
  hasVideoPlaceholder?: boolean;
  videoDuration?: string;
  createdAt: string;
  createdTimestamp: number;
  likes: number;
  reposts: number;
  shares: number;
  comments: ServerPostComment[];
  likedByUserIds: string[];
  repostedByUserIds: string[];
  bookmarkedByUserIds: string[];
}

interface ServerPartnerRequestResponse {
  id: string;
  requestId: string;
  partnerId: string;
  partnerName: string;
  partnerRole: PartnerRole;
  submissionMode: 'existing-listing' | 'new-property';
  existingListingId?: string;
  existingListingRef?: string;
  propertyTitle: string;
  propertyCategory: PropertyCategory;
  state: string;
  city: string;
  neighbourhood: string;
  priceNaira: number;
  duration: 'per annum' | 'per night' | 'per month';
  description: string;
  notesToAdmin?: string;
  images: { id: string; url?: string; caption: string }[];
  forwardedToRequester?: boolean;
  createdAt: string;
}

interface ServerPropertyRequestUpdate {
  id: string;
  date: string;
  authorLabel: string;
  message: string;
  statusSnapshot?: PropertyRequestStatus;
  forwardedListingTitle?: string;
  forwardedListingRef?: string;
  forwardedListingPriceNaira?: number;
  forwardedListingLocation?: string;
}

interface ServerPropertyRequest {
  id: string;
  referenceId: string;
  requesterId: string;
  requesterName: string;
  requesterUsername: string;
  requesterEmail: string;
  requesterPhone: string;
  preferredContactMethod: 'Through my Syntonía account' | 'Phone call' | 'WhatsApp';
  propertyType: PropertyRequestType;
  preferredState: string;
  preferredCity: string;
  preferredArea: string;
  preferredStreetsOrLandmarks?: string;
  budgetMin: number;
  budgetMax: number;
  currency: 'NGN' | 'USD' | 'GBP';
  paymentPeriod: 'yearly' | 'monthly' | 'daily' | 'other';
  specifications: Record<string, unknown>;
  additionalRequirements: string;
  status: PropertyRequestStatus;
  createdAt: string;
  createdTimestamp: number;
  updatedAt: string;
  notifiedPartnerIds: string[];
  failedPartnerIds: string[];
  partnerResponses: ServerPartnerRequestResponse[];
  updates: ServerPropertyRequestUpdate[];
}

interface ServerNotification {
  id: string;
  recipientId: string; // userId or 'admin'
  type:
    | 'follower'
    | 'like'
    | 'comment'
    | 'repost'
    | 'roommate'
    | 'complaint'
    | 'property'
    | 'security'
    | 'property_request'
    | 'partner_response'
    | 'request_update';
  title: string;
  description: string;
  timestamp: string;
  createdTimestamp: number;
  isRead: boolean;
  linkTo: string;
}

interface StoreState {
  users: ServerUserRecord[];
  followEdges: [string, string][]; // [followerId, targetUserId]
  listings: ServerPropertyListing[];
  posts: ServerSocialPost[];
  propertyRequests: ServerPropertyRequest[];
  notifications: ServerNotification[];
  evidenceFiles?: Record<string, string>; // filename -> uploader userId
}

const SESSION_COOKIE = 'syntonia_sid';
const LOGGED_OUT_TOKEN = 'logged_out';
const sessions = new Map<string, string>(); // sid -> userId

function createInitialStore(): StoreState {
  const now = Date.now();
  const users: ServerUserRecord[] = [
    {
      id: 'user-tenant-demo',
      email: 'adaeze.chukwu@example.ng',
      phone: '08035550142',
      fullName: 'Adaeze Chukwu',
      username: 'adaeze_c',
      initials: 'AC',
      bio: 'Product analyst in Lagos. Sharing tech career openings, student housing tips, and verified apartment checklists.',
      state: 'Lagos',
      city: 'Yaba',
      joinedDate: 'October 2026',
      pulseScore: 1185,
      followersCount: 248,
      followingCount: 164,
      roommateSearchActive: true,
      showLikedPostsPublicly: true,
      promoCodeUsed: 'NONE',
      accountType: 'tenant',
      partnerStatus: 'Not Applied',
      partnerRole: null,
    },
    {
      id: 'user-partner-demo',
      email: 'chidi.partner@syntonia.ng',
      phone: '08023330199',
      fullName: 'Chidi Okonkwo',
      username: 'chidi_properties',
      initials: 'CO',
      bio: 'Verified Syntonía Landlord & Estate Representative managing serviced flats and retail units across Lekki, Yaba, and Ikeja.',
      state: 'Lagos',
      city: 'Lekki',
      joinedDate: 'August 2026',
      pulseScore: 1840,
      followersCount: 312,
      followingCount: 94,
      roommateSearchActive: false,
      showLikedPostsPublicly: true,
      promoCodeUsed: 'NONE',
      accountType: 'partner',
      partnerStatus: 'Approved',
      partnerRole: 'Landlord',
    },
    {
      id: 'user-partner-abuja',
      email: 'halima.partner@syntonia.ng',
      phone: '08094440188',
      fullName: 'Halima Bello',
      username: 'halima_spaces',
      initials: 'HB',
      bio: 'Direct Caretaker for boutique shortlets and apartments in Wuse II and Maitama, Abuja.',
      state: 'FCT Abuja',
      city: 'Abuja',
      joinedDate: 'September 2026',
      pulseScore: 1490,
      followersCount: 185,
      followingCount: 62,
      roommateSearchActive: false,
      showLikedPostsPublicly: true,
      promoCodeUsed: 'NONE',
      accountType: 'partner',
      partnerStatus: 'Approved',
      partnerRole: 'Direct Caretaker',
    },
    {
      id: 'user-admin-demo',
      email: 'admin@syntonia.ng',
      phone: '09029056168',
      fullName: 'Syntonía Operations Desk',
      username: 'syntonia_admin',
      initials: 'SO',
      bio: 'Syntonía Administration & Property Concierge Team.',
      state: 'Lagos',
      city: 'Victoria Island',
      joinedDate: 'January 2026',
      pulseScore: 5200,
      followersCount: 840,
      followingCount: 45,
      roommateSearchActive: false,
      showLikedPostsPublicly: true,
      promoCodeUsed: 'NONE',
      accountType: 'admin',
      partnerStatus: 'Not Applied',
      partnerRole: null,
      isOfficial: true,
    },
    {
      id: 'acc-syntonia',
      email: 'official@syntonia.ng',
      phone: '09029056168',
      fullName: 'Syntonía Official',
      username: 'syntonia',
      initials: 'SY',
      bio: 'Verified housing updates, tenant rights & community announcements across Nigeria.',
      state: 'Lagos',
      city: 'Victoria Island',
      joinedDate: 'January 2026',
      pulseScore: 9840,
      followersCount: 14200,
      followingCount: 38,
      roommateSearchActive: false,
      showLikedPostsPublicly: true,
      promoCodeUsed: 'NONE',
      accountType: 'admin',
      partnerStatus: 'Not Applied',
      partnerRole: null,
      isOfficial: true,
    },
    {
      id: 'acc-chidi',
      email: 'chidinma.okafor@example.ng',
      phone: '08051110112',
      fullName: 'Chidinma Okafor',
      username: 'chidi_arch',
      initials: 'CO',
      bio: 'Architect sharing interior planning, design fellowships & Lagos spaces.',
      state: 'Lagos',
      city: 'Victoria Island',
      joinedDate: 'June 2026',
      pulseScore: 1420,
      followersCount: 642,
      followingCount: 215,
      roommateSearchActive: false,
      showLikedPostsPublicly: true,
      promoCodeUsed: 'NONE',
      accountType: 'tenant',
      partnerStatus: 'Not Applied',
      partnerRole: null,
    },
    {
      id: 'acc-unilag',
      email: 'ibrahim.musa@example.ng',
      phone: '08062220113',
      fullName: 'Ibrahim Musa',
      username: 'ibrahim_m',
      initials: 'IM',
      bio: '400L Computer Science at UNILAG. Sharing campus grants, tech internships, and Yaba housing notes.',
      state: 'Lagos',
      city: 'Akoka',
      joinedDate: 'July 2026',
      pulseScore: 910,
      followersCount: 319,
      followingCount: 198,
      roommateSearchActive: true,
      showLikedPostsPublicly: true,
      promoCodeUsed: 'NONE',
      accountType: 'tenant',
      partnerStatus: 'Not Applied',
      partnerRole: null,
    },
    {
      id: 'acc-tech',
      email: 'ngozi.eze@example.ng',
      phone: '08073330114',
      fullName: 'Ngozi Eze',
      username: 'ngozi_builds',
      initials: 'NE',
      bio: 'Backend systems, solar-hybrid remote setups & Abuja tech meetups.',
      state: 'FCT Abuja',
      city: 'Wuse II',
      joinedDate: 'May 2026',
      pulseScore: 2150,
      followersCount: 890,
      followingCount: 174,
      roommateSearchActive: false,
      showLikedPostsPublicly: true,
      promoCodeUsed: 'NONE',
      accountType: 'tenant',
      partnerStatus: 'Not Applied',
      partnerRole: null,
    },
    {
      id: 'acc-memes',
      email: 'damilola.sanni@example.ng',
      phone: '08084440115',
      fullName: 'Damilola Sanni',
      username: 'dami_sanni',
      initials: 'DS',
      bio: 'Creative producer capturing Naija lifestyle, campus culture & real estate humour.',
      state: 'Ogun',
      city: 'Abeokuta',
      joinedDate: 'August 2026',
      pulseScore: 780,
      followersCount: 512,
      followingCount: 289,
      roommateSearchActive: false,
      showLikedPostsPublicly: false,
      promoCodeUsed: 'NONE',
      accountType: 'tenant',
      partnerStatus: 'Not Applied',
      partnerRole: null,
    },
    {
      id: 'acc-biz',
      email: 'kemi.adeyemi@example.ng',
      phone: '08095550116',
      fullName: 'Kemi Adeyemi',
      username: 'kemi_retail',
      initials: 'KA',
      bio: 'Building retail operations & SME hubs in Ikeja GRA.',
      state: 'Lagos',
      city: 'Ikeja',
      joinedDate: 'April 2026',
      pulseScore: 1640,
      followersCount: 475,
      followingCount: 132,
      roommateSearchActive: false,
      showLikedPostsPublicly: true,
      promoCodeUsed: 'NONE',
      accountType: 'tenant',
      partnerStatus: 'Not Applied',
      partnerRole: null,
    },
    {
      id: 'acc-tunde',
      email: 'tunde.adebayo@example.ng',
      phone: '08026660117',
      fullName: 'Tunde Adebayo',
      username: 'tunde_dev',
      initials: 'TA',
      bio: 'Frontend developer based in Yaba. Open to shared 2-bed apartments near Herbert Macaulay.',
      state: 'Lagos',
      city: 'Yaba',
      joinedDate: 'September 2026',
      pulseScore: 1090,
      followersCount: 204,
      followingCount: 141,
      roommateSearchActive: true,
      showLikedPostsPublicly: true,
      promoCodeUsed: 'NONE',
      accountType: 'tenant',
      partnerStatus: 'Not Applied',
      partnerRole: null,
    },
  ];

  const followEdges: [string, string][] = [
    ['user-tenant-demo', 'acc-syntonia'],
    ['acc-tech', 'user-tenant-demo'],
    ['acc-tunde', 'user-tenant-demo'],
    ['acc-chidi', 'acc-syntonia'],
    ['acc-unilag', 'acc-syntonia'],
    ['acc-unilag', 'acc-chidi'],
    ['acc-tech', 'acc-chidi'],
    ['acc-biz', 'acc-tech'],
    ['acc-tunde', 'acc-tech'],
    ['acc-chidi', 'acc-biz'],
  ];

  const listings: ServerPropertyListing[] = [
    {
      id: 'prop-lekki-2bed',
      referenceId: 'SYN-LAG-1042',
      ownerId: 'user-partner-demo',
      title: 'Sunlit 2-Bedroom Serviced Flat off Admiralty Way',
      category: 'apartments',
      propertyType: 'Serviced Flat',
      description:
        'Well-proportioned 2-bedroom apartment in a quiet gated close off Admiralty Way, Lekki Phase 1. Features floor-to-ceiling living room glazing, fitted quartz kitchen, reliable power backup arrangement, and dedicated security post.',
      state: 'Lagos',
      city: 'Lekki',
      neighbourhood: 'Lekki Phase 1',
      addressDescription: 'Off Admiralty Way, Lekki Phase 1, Lagos (exact street released upon inspection scheduling)',
      priceNaira: 4800000,
      duration: 'per annum',
      availability: 'Available',
      verifiedBySyntonia: true,
      bedrooms: 2,
      bathrooms: 2,
      toilets: 3,
      parkingSpaces: 2,
      furnishing: 'Semi-Furnished',
      electricityInfo: 'Band A EKEDC grid + estate 18-hour backup generator schedule',
      waterSupply: 'Treated borehole with overhead storage and pressure pump',
      securityInfo: '24/7 uniformed estate guards, access gate pass, CCTV perimeter',
      facilities: ['24/7 Security', 'Fitted Kitchen', 'Balcony', 'Parking Space', 'Prepaid Meter', 'Treated Water'],
      additionalInfo: 'Service charge covers estate security, waste management, and common area cleaning.',
      featured: true,
      images: [
        { id: 'img-1', url: '/src/assets/images/lagos_apartment_living_1796466980891.jpg', caption: 'Main living room overlooking Admiralty corridor' },
        { id: 'img-2', url: '/src/assets/images/lekki_kitchen_dining_1796466980958.jpg', caption: 'Open-plan fitted kitchen and breakfast island' },
        { id: 'img-3', url: '/src/assets/images/abuja_shortlet_bedroom_1796466979838.jpg', caption: 'Primary en-suite bedroom with wardrobe storage' },
        { id: 'img-4', url: '/src/assets/images/ikoyi_exterior_facade_1796466980904.jpg', caption: 'Residential building facade and courtyard' },
        { id: 'img-5', svgVariant: 'floorplan', caption: 'Illustrative 2-Bedroom layout & room dimensions' },
        { id: 'img-6', svgVariant: 'utilities', caption: 'Power, water & estate security summary' },
      ],
      createdAt: '2026-12-03',
      partnerRoleLabel: 'Direct Caretaker',
      approvalStatus: 'Approved',
    },
    {
      id: 'prop-yaba-1bed',
      referenceId: 'SYN-LAG-1089',
      ownerId: 'user-partner-demo',
      title: 'Modern 1-Bedroom Mini-Flat near Herbert Macaulay',
      category: 'apartments',
      propertyType: 'Mini Flat',
      description:
        'Clean, newly finished 1-bedroom apartment ideal for young professionals working in Yaba, Ikeja, or commuting via Third Mainland Bridge to Victoria Island. Bright cross-ventilation and prepaid electricity meter.',
      state: 'Lagos',
      city: 'Yaba',
      neighbourhood: 'Alagomeji, Yaba',
      addressDescription: 'Quiet residential street off Herbert Macaulay Way, Yaba',
      priceNaira: 1650000,
      duration: 'per annum',
      availability: 'Available',
      verifiedBySyntonia: true,
      bedrooms: 1,
      bathrooms: 1,
      toilets: 2,
      parkingSpaces: 1,
      furnishing: 'Unfurnished',
      electricityInfo: 'EKEDC Band A feeder with individual prepaid meter',
      waterSupply: 'Borehole supply with filtration unit',
      securityInfo: 'Gated compound with night security personnel',
      facilities: ['Prepaid Meter', 'Gated Compound', 'Tiled Floor', 'Visitor Toilet', 'Parking Space'],
      images: [
        { id: 'yb-1', url: '/src/assets/images/lagos_apartment_living_1796466980891.jpg', caption: 'Living room with cross-ventilation' },
        { id: 'yb-2', url: '/src/assets/images/lekki_kitchen_dining_1796466980958.jpg', caption: 'Modern kitchen cabinetry' },
        { id: 'yb-3', url: '/src/assets/images/abuja_shortlet_bedroom_1796466979838.jpg', caption: 'Bedroom suite with wardrobe' },
        { id: 'yb-4', url: '/src/assets/images/ikoyi_exterior_facade_1796466980904.jpg', caption: 'Gated residential exterior' },
        { id: 'yb-5', svgVariant: 'floorplan', caption: 'Mini-flat room layout summary' },
      ],
      createdAt: '2026-12-04',
      partnerRoleLabel: 'Landlord',
      approvalStatus: 'Approved',
    },
    {
      id: 'prop-wuse-shortlet',
      referenceId: 'SYN-ABJ-2014',
      ownerId: 'user-partner-abuja',
      title: 'Executive 2-Bed Serviced Shortlet Apartment in Wuse II',
      category: 'shortlets',
      propertyType: 'Serviced Shortlet',
      description:
        'Quiet boutique short-stay apartment in Wuse II designed for business travellers, remote creatives, and weekend stays. Includes high-speed fibre internet, housekeeping twice weekly, and uninterrupted power backup.',
      state: 'FCT Abuja',
      city: 'Abuja',
      neighbourhood: 'Wuse II',
      addressDescription: 'Off Aminu Kano Crescent, Wuse II, Abuja',
      priceNaira: 115000,
      duration: 'per night',
      availability: 'Available',
      verifiedBySyntonia: true,
      bedrooms: 2,
      bathrooms: 2,
      toilets: 3,
      parkingSpaces: 2,
      furnishing: 'Furnished',
      electricityInfo: '24/7 inverter + solar + soundproof standby generator',
      waterSupply: 'Abuja municipal water + backup borehole',
      securityInfo: 'Access-controlled gate, smart door lock, 24/7 guards',
      facilities: ['Fibre Wi-Fi', '24/7 Power', 'Housekeeping', 'Smart TV', 'Fitted Kitchen', 'Air Conditioning'],
      additionalInfo: 'Minimum stay: 2 nights. Caution deposit handled transparently via Syntonía.',
      featured: true,
      images: [
        { id: 'w-1', url: '/src/assets/images/abuja_shortlet_bedroom_1796466979838.jpg', caption: 'Primary king suite with blackout curtains' },
        { id: 'w-2', url: '/src/assets/images/lagos_apartment_living_1796466980891.jpg', caption: 'Open lounge and workspace dining corner' },
        { id: 'w-3', url: '/src/assets/images/lekki_kitchen_dining_1796466980958.jpg', caption: 'Fully stocked kitchen for self-catering' },
        { id: 'w-4', url: '/src/assets/images/ikoyi_exterior_facade_1796466980904.jpg', caption: 'Exterior approach and resident parking' },
        { id: 'w-5', svgVariant: 'neighborhood', caption: 'Wuse II proximity & transit landmarks' },
        { id: 'w-6', svgVariant: 'utilities', caption: 'Included shortlet hospitality utilities' },
      ],
      createdAt: '2026-12-02',
      partnerRoleLabel: 'Direct Caretaker',
      approvalStatus: 'Approved',
    },
    {
      id: 'prop-vi-office',
      referenceId: 'SYN-LAG-3021',
      ownerId: 'user-partner-demo',
      title: 'Glass-Partitioned Corporate Office Suite on Adeola Odeku',
      category: 'offices',
      propertyType: 'Commercial Office Suite',
      description:
        'Turnkey 165 sqm office space on the 3rd floor along Adeola Odeku, Victoria Island. Includes glass-enclosed boardroom, open-plan workstation floor, reception desk area, and dedicated server/utility closet.',
      state: 'Lagos',
      city: 'Victoria Island',
      neighbourhood: 'Victoria Island',
      addressDescription: 'Adeola Odeku Business Corridor, Victoria Island, Lagos',
      priceNaira: 12500000,
      duration: 'per annum',
      availability: 'Available',
      verifiedBySyntonia: true,
      bedrooms: 0,
      bathrooms: 2,
      toilets: 2,
      parkingSpaces: 4,
      furnishing: 'Semi-Furnished',
      electricityInfo: 'Commercial IPP grid + central building diesel backup (7am–8pm weekdays)',
      waterSupply: 'Central building water treatment plant',
      securityInfo: 'Reception concierge, keycard elevator access, CCTV monitoring',
      facilities: ['Glass Boardroom', 'Elevator Access', '4 Parking Bays', 'Central AC', 'Fibre Ready', 'Reception'],
      images: [
        { id: 'o-1', url: '/src/assets/images/vi_office_space_1796466980900.jpg', caption: 'Open-plan workspace and glass boardroom' },
        { id: 'o-2', url: '/src/assets/images/ikoyi_exterior_facade_1796466980904.jpg', caption: 'Commercial building exterior & drop-off' },
        { id: 'o-3', url: '/src/assets/images/ikeja_retail_shop_1796466980906.jpg', caption: 'Ground-floor lobby entrance visibility' },
        { id: 'o-4', url: '/src/assets/images/lagos_apartment_living_1796466980891.jpg', caption: 'Executive lounge / client waiting area' },
        { id: 'o-5', svgVariant: 'floorplan', caption: '165 sqm suite floor allocation' },
      ],
      createdAt: '2026-11-29',
      partnerRoleLabel: 'Direct Agent',
      approvalStatus: 'Approved',
    },
    {
      id: 'prop-ikeja-shop',
      referenceId: 'SYN-LAG-4018',
      ownerId: 'user-partner-demo',
      title: 'Ground-Floor Flagship Retail Shop in Ikeja GRA',
      category: 'shops',
      propertyType: 'Retail Shop',
      description:
        'High-visibility 85 sqm retail unit with full-height glazed frontage and terrazzo flooring in an active Ikeja GRA lifestyle plaza. Suitable for boutique fashion, skincare studio, optical clinic, or specialty cafe.',
      state: 'Lagos',
      city: 'Ikeja',
      neighbourhood: 'Ikeja GRA',
      addressDescription: 'Joel Ogunnaike Axis, Ikeja GRA, Lagos',
      priceNaira: 5400000,
      duration: 'per annum',
      availability: 'Available',
      verifiedBySyntonia: false,
      bedrooms: 0,
      bathrooms: 1,
      toilets: 1,
      parkingSpaces: 3,
      furnishing: 'Unfurnished',
      electricityInfo: 'Dedicated prepaid commercial meter + shared plaza backup power',
      waterSupply: 'Plaza borehole supply',
      securityInfo: '24/7 plaza security team and exterior flood lighting',
      facilities: ['Glass Storefront', 'High Ceiling', 'Track Lighting', 'Customer Parking', 'Private Restroom'],
      additionalInfo: 'Physical verification inspection scheduled with caretaker; unverified badge reflects pending on-site audit.',
      images: [
        { id: 's-1', url: '/src/assets/images/ikeja_retail_shop_1796466980906.jpg', caption: 'Wide glass retail frontage and terrazzo floor' },
        { id: 's-2', url: '/src/assets/images/vi_office_space_1796466980900.jpg', caption: 'Back-office / consultation alcove option' },
        { id: 's-3', url: '/src/assets/images/ikoyi_exterior_facade_1796466980904.jpg', caption: 'Lifestyle plaza frontage and customer parking' },
        { id: 's-4', svgVariant: 'floorplan', caption: '85 sqm open retail layout' },
        { id: 's-5', svgVariant: 'neighborhood', caption: 'Ikeja GRA footfall & access roads' },
      ],
      createdAt: '2026-12-01',
      partnerRoleLabel: 'Direct Caretaker',
      approvalStatus: 'Approved',
    },
    {
      id: 'prop-abeokuta-shortlet',
      referenceId: 'SYN-OGN-2090',
      ownerId: 'user-partner-demo',
      title: 'Quiet 1-Bed Studio Shortlet in Oke-Mosan, Abeokuta',
      category: 'shortlets',
      propertyType: 'Studio Shortlet',
      description:
        'Well-kept executive studio near Oke-Mosan Secretariat and OOPL. Ideal for visiting consultants, NYSC orientation guests, and weekend retreats with steady solar inverter power.',
      state: 'Ogun',
      city: 'Abeokuta',
      neighbourhood: 'Oke-Mosan',
      addressDescription: 'Private residential estate near Oke-Mosan, Abeokuta',
      priceNaira: 48000,
      duration: 'per night',
      availability: 'Available',
      verifiedBySyntonia: true,
      bedrooms: 1,
      bathrooms: 1,
      toilets: 1,
      parkingSpaces: 1,
      furnishing: 'Furnished',
      electricityInfo: 'IBEDC feeder + 5kVA lithium solar inverter',
      waterSupply: 'Borehole water supply',
      securityInfo: 'Gated street with evening patrol',
      facilities: ['Solar Inverter', 'Wi-Fi', 'Kitchenette', 'Air Conditioning', 'Secure Parking'],
      images: [
        { id: 'a-1', url: '/src/assets/images/abuja_shortlet_bedroom_1796466979838.jpg', caption: 'Furnished studio sleeping & lounge zone' },
        { id: 'a-2', url: '/src/assets/images/lekki_kitchen_dining_1796466980958.jpg', caption: 'Clean kitchenette counter' },
        { id: 'a-3', url: '/src/assets/images/lagos_apartment_living_1796466980891.jpg', caption: 'Daylight seating area' },
        { id: 'a-4', url: '/src/assets/images/ikoyi_exterior_facade_1796466980904.jpg', caption: 'Estate gate & compound parking' },
        { id: 'a-5', svgVariant: 'utilities', caption: 'Solar backup & water overview' },
      ],
      createdAt: '2026-11-27',
      partnerRoleLabel: 'Landlord',
      approvalStatus: 'Approved',
    },
  ];

  const posts: ServerSocialPost[] = [
    {
      id: 'post-1',
      authorId: 'acc-syntonia',
      authorName: 'Syntonía Official',
      authorHandle: '@syntonia',
      authorInitials: 'SY',
      authorRole: 'Official Platform Account',
      authorState: 'Lagos',
      authorPulse: 9840,
      isOfficial: true,
      category: 'Housing',
      feedScope: ['for-you', 'trending', 'nigeria'],
      content:
        'Before paying for any apartment in Lagos or Abuja this December, verify three things first: Band A vs Band B feeder history, borehole water pressure at peak hours, and who holds direct caretaker authority. Need help? Use Syntonía Advocacy anytime.',
      hashtags: ['#Syntonia', '#RentInNigeria', '#LagosRenting'],
      createdAt: '2h ago',
      createdTimestamp: now - 2 * 3600 * 1000,
      likes: 342,
      reposts: 94,
      shares: 61,
      likedByUserIds: [],
      repostedByUserIds: [],
      bookmarkedByUserIds: [],
      comments: [
        {
          id: 'c-101',
          authorName: 'Tunde Adebayo',
          authorHandle: '@tunde_dev',
          authorInitials: 'TA',
          content: 'Checking the prepaid meter arrears saved me from paying a ₦180k debt left by the previous tenant in Yaba.',
          createdAt: '1h ago',
        },
        {
          id: 'c-102',
          authorName: 'Chidinma Okafor',
          authorHandle: '@chidi_arch',
          authorInitials: 'CO',
          content: 'Also confirm whether service charge covers diesel or only security and waste.',
          createdAt: '42m ago',
        },
      ],
    },
    {
      id: 'post-2',
      authorId: 'acc-chidi',
      authorName: 'Chidinma Okafor',
      authorHandle: '@chidi_arch',
      authorInitials: 'CO',
      authorRole: 'Architect · Lagos',
      authorState: 'Lagos',
      authorPulse: 1420,
      category: 'Opportunities',
      feedScope: ['for-you', 'trending', 'nigeria'],
      content:
        'Lagos & Remote Design Fellowship 2027 applications close next Friday. Three paid product design seats (₦450k/month stipend) plus hybrid studio space in Victoria Island. Drop questions below if you need portfolio review tips.',
      hashtags: ['#LagosOpportunities', '#Opportunities', '#DanToTechChallenge'],
      createdAt: '4h ago',
      createdTimestamp: now - 4 * 3600 * 1000,
      likes: 289,
      reposts: 128,
      shares: 104,
      likedByUserIds: ['user-tenant-demo'],
      repostedByUserIds: [],
      bookmarkedByUserIds: [],
      comments: [
        {
          id: 'c-201',
          authorName: 'Femi Balogun',
          authorHandle: '@femib',
          authorInitials: 'FB',
          content: 'Thank you for sharing this! Do they accept final-year architecture grads transitioning into UI?',
          createdAt: '3h ago',
        },
      ],
    },
    {
      id: 'post-3',
      authorId: 'acc-unilag',
      authorName: 'Ibrahim Musa',
      authorHandle: '@ibrahim_m',
      authorInitials: 'IM',
      authorRole: '400L Computer Science',
      authorState: 'Lagos',
      authorPulse: 910,
      category: 'Education',
      feedScope: ['for-you', 'campus', 'trending'],
      content:
        'Huge congratulations to Kemi Dewale on finishing with double degrees at UNILAG! Also a reminder for students applying for 2027 grants and looking around Alagomeji or Sabo: start early before resumption.',
      hashtags: ['#KemiDews', '#Scholarships', '#Students'],
      mediaImages: [
        '/src/assets/images/lagos_apartment_living_1796466980891.jpg',
        '/src/assets/images/lekki_kitchen_dining_1796466980958.jpg',
      ],
      mediaCaption: 'Touring sunlit student-friendly shared flats around Yaba & Lekki',
      createdAt: '6h ago',
      createdTimestamp: now - 6 * 3600 * 1000,
      likes: 196,
      reposts: 53,
      shares: 38,
      likedByUserIds: [],
      repostedByUserIds: [],
      bookmarkedByUserIds: [],
      comments: [],
    },
    {
      id: 'post-4',
      authorId: 'acc-tech',
      authorName: 'Ngozi Eze',
      authorHandle: '@ngozi_builds',
      authorInitials: 'NE',
      authorRole: 'Backend Engineer · Abuja',
      authorState: 'FCT Abuja',
      authorPulse: 2150,
      category: 'Technology',
      feedScope: ['for-you', 'nigeria'],
      hasVideoPlaceholder: true,
      videoDuration: '02:18',
      content:
        'Quick 2-minute breakdown of how solar-lithium hybrid setups are replacing 10-hour generator runs for remote tech teams in Wuse II and Lekki. Great energy-tech problem for #DanToTechChallenge founders.',
      hashtags: ['#DanToTechChallenge', '#Technology', '#RemoteWork'],
      createdAt: '9h ago',
      createdTimestamp: now - 9 * 3600 * 1000,
      likes: 412,
      reposts: 147,
      shares: 89,
      likedByUserIds: [],
      repostedByUserIds: [],
      bookmarkedByUserIds: [],
      comments: [
        {
          id: 'c-401',
          authorName: 'Syntonía Official',
          authorHandle: '@syntonia',
          authorInitials: 'SY',
          isOfficial: true,
          content: 'Great breakdown! We now display feeder band and solar/inverter details directly on every Syntonía listing.',
          createdAt: '7h ago',
        },
      ],
    },
    {
      id: 'post-5',
      authorId: 'acc-memes',
      authorName: 'Damilola Sanni',
      authorHandle: '@dami_sanni',
      authorInitials: 'DS',
      authorRole: 'Creative Producer',
      authorState: 'Ogun',
      authorPulse: 780,
      category: 'Entertainment',
      feedScope: ['for-you', 'trending', 'campus'],
      content:
        'Nigerian creators are turning everyday Lagos housing stories into cinema-grade comedy skits this year. Caretaker telling you "just bring your bed, light dey steady" while the transformer has been on sabbatical since 2024.',
      hashtags: ['#NaijaCreators', '#Entertainment', '#RentInNigeria'],
      createdAt: '12h ago',
      createdTimestamp: now - 12 * 3600 * 1000,
      likes: 564,
      reposts: 211,
      shares: 132,
      likedByUserIds: [],
      repostedByUserIds: [],
      bookmarkedByUserIds: [],
      comments: [],
    },
    {
      id: 'post-6',
      authorId: 'acc-biz',
      authorName: 'Kemi Adeyemi',
      authorHandle: '@kemi_retail',
      authorInitials: 'KA',
      authorRole: 'Skincare Brand Founder',
      authorState: 'Lagos',
      authorPulse: 1640,
      category: 'Business',
      feedScope: ['for-you', 'nigeria'],
      content:
        'Moving from home-dispatch to a proper Ikeja GRA retail space doubled walk-in trust for our skincare studio. Foot traffic plus clean storefront lighting makes all the difference for young entrepreneurs in Lagos.',
      hashtags: ['#LagosOpportunities', '#Business', '#RealEstate'],
      mediaImage: '/src/assets/images/ikeja_retail_shop_1796466980906.jpg',
      mediaCaption: 'Ground-floor retail storefront layout in Ikeja GRA',
      createdAt: '1d ago',
      createdTimestamp: now - 24 * 3600 * 1000,
      likes: 238,
      reposts: 44,
      shares: 29,
      likedByUserIds: [],
      repostedByUserIds: [],
      bookmarkedByUserIds: [],
      comments: [],
    },
  ];

  const notifications: ServerNotification[] = [
    {
      id: 'notif-1',
      recipientId: 'user-tenant-demo',
      type: 'complaint',
      title: 'Advocacy case ADV-2026-0419 updated',
      description: 'Status moved to In Progress · Technician scheduled for booster pump check.',
      timestamp: '18m ago',
      createdTimestamp: now - 18 * 60 * 1000,
      isRead: false,
      linkTo: '/advocacy',
    },
    {
      id: 'notif-2',
      recipientId: 'user-tenant-demo',
      type: 'roommate',
      title: 'New roommate message from Tunde Adebayo',
      description: 'Asked about Saturday morning inspection in Yaba.',
      timestamp: '1h ago',
      createdTimestamp: now - 60 * 60 * 1000,
      isRead: false,
      linkTo: '/messages',
    },
    {
      id: 'notif-3',
      recipientId: 'user-tenant-demo',
      type: 'like',
      title: 'Chidinma Okafor & 14 others liked your reply',
      description: 'In #LagosRenting · Prepaid meter inspection checklist.',
      timestamp: '3h ago',
      createdTimestamp: now - 3 * 3600 * 1000,
      isRead: false,
      linkTo: '/post/post-1',
    },
    {
      id: 'notif-4',
      recipientId: 'user-tenant-demo',
      type: 'property',
      title: 'Price & availability confirmed for SYN-LAG-1042',
      description: 'Saved Lekki Phase 1 apartment remains Available.',
      timestamp: '1d ago',
      createdTimestamp: now - 24 * 3600 * 1000,
      isRead: true,
      linkTo: '/properties/prop-lekki-2bed',
    },
    {
      id: 'notif-5',
      recipientId: 'user-tenant-demo',
      type: 'follower',
      title: 'Ngozi Eze (@ngozi_builds) followed you',
      description: 'View profile or follow back in Community.',
      timestamp: '2d ago',
      createdTimestamp: now - 48 * 3600 * 1000,
      isRead: true,
      linkTo: '/u/ngozi_builds',
    },
  ];

  return {
    users,
    followEdges,
    listings,
    posts,
    propertyRequests: [],
    notifications,
  };
}

function loadStore(): StoreState {
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as StoreState;
      if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.listings)) {
        // Normalize legacy comment schemas & notification links seamlessly
        if (Array.isArray(parsed.posts)) {
          for (const post of parsed.posts) {
            post.comments = Array.isArray(post.comments)
              ? post.comments.map((c) => ({
                  ...c,
                  likes: typeof c.likes === 'number' ? c.likes : 0,
                  likedByUserIds: Array.isArray(c.likedByUserIds) ? c.likedByUserIds : [],
                  replies: Array.isArray(c.replies)
                    ? c.replies.map((r) => ({
                        ...r,
                        likes: typeof r.likes === 'number' ? r.likes : 0,
                        likedByUserIds: Array.isArray(r.likedByUserIds) ? r.likedByUserIds : [],
                      }))
                    : [],
                }))
              : [];
          }
        }
        if (Array.isArray(parsed.notifications)) {
          for (const n of parsed.notifications) {
            if (n.id === 'notif-3' && n.linkTo === '/community') {
              n.linkTo = '/post/post-1';
            }
          }
        }
        if (Array.isArray(parsed.users)) {
          for (const u of parsed.users) {
            if (typeof u.onboardingCompleted !== 'boolean') {
              u.onboardingCompleted = true;
            }
            if (!u.onboardingStep) {
              u.onboardingStep = u.onboardingCompleted ? 'completed' : 'username';
            }
            if (!Array.isArray(u.interests)) {
              u.interests = [];
            }
          }
        }
        return parsed;
      }
    }
  } catch (err) {
    console.warn('Syntonía store reload failed, using fresh seed:', err);
  }
  const seeded = createInitialStore();
  persistStore(seeded);
  return seeded;
}

function persistStore(state: StoreState): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tempPath = `${STORE_PATH}.tmp`;
    fs.writeFileSync(tempPath, JSON.stringify(state, null, 2), 'utf8');
    fs.renameSync(tempPath, STORE_PATH);
  } catch (err) {
    console.error('Failed to persist Syntonía store:', err);
  }
}

const store: StoreState = loadStore();

const partnerEnquiries = [
  {
    id: 'enq-1',
    propertyRef: 'SYN-LAG-1042',
    propertyTitle: 'Sunlit 2-Bedroom Serviced Flat off Admiralty Way',
    prospectName: 'Oluwaseun B.',
    channel: 'Syntonía WhatsApp Desk',
    status: 'Inspection Scheduled',
    receivedAt: '2h ago',
  },
  {
    id: 'enq-2',
    propertyRef: 'SYN-LAG-1089',
    propertyTitle: 'Modern 1-Bedroom Mini-Flat near Herbert Macaulay',
    prospectName: 'Amaka N.',
    channel: 'Syntonía WhatsApp Desk',
    status: 'Availability Confirmed',
    receivedAt: '5h ago',
  },
];

function parseCookies(cookieHeader?: string): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const [k, ...rest] = part.trim().split('=');
    if (k) result[k] = decodeURIComponent(rest.join('='));
  }
  return result;
}

function isDemoAuthEnabled(): boolean {
  return (
    process.env.NODE_ENV === 'development' &&
    process.env.ENABLE_DEMO_AUTH === 'true'
  );
}

function getExplicitSessionUser(req: Request): ServerUserRecord | null {
  if (!isDemoAuthEnabled()) {
    return null;
  }
  const cookies = parseCookies(req.headers.cookie);
  const sid = cookies[SESSION_COOKIE];
  if (!sid || sid === LOGGED_OUT_TOKEN) return null;
  const uid = sessions.get(sid);
  if (!uid) return null;
  return store.users.find((u) => u.id === uid) || null;
}

function isCookieHttps(req: Request): boolean {
  const xfProto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  return req.secure || xfProto === 'https';
}

function buildCookieHeader(req: Request, value: string, maxAgeSeconds?: number): string {
  const https = isCookieHttps(req);
  const parts = [`${SESSION_COOKIE}=${encodeURIComponent(value)}`, 'Path=/', 'HttpOnly'];
  if (https) {
    parts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  if (typeof maxAgeSeconds === 'number') {
    parts.push(`Max-Age=${maxAgeSeconds}`);
  }
  return parts.join('; ');
}

function setSessionCookie(req: Request, res: Response, userId: string): void {
  const sid = crypto.randomUUID();
  sessions.set(sid, userId);
  res.setHeader('Set-Cookie', buildCookieHeader(req, sid));
}

function validateSameOrigin(req: Request, res: Response, next: NextFunction): void {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    next();
    return;
  }
  const reqHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
    .split(',')[0]
    .trim();
  const appUrlHost = (() => {
    try {
      return process.env.APP_URL ? new URL(process.env.APP_URL).host : '';
    } catch {
      return '';
    }
  })();

  const origin = req.headers.origin;
  if (origin) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === reqHost || (appUrlHost && originHost === appUrlHost)) {
        next();
        return;
      }
    } catch {
      // Reject malformed origin
    }
    res.status(403).json({ error: 'Cross-origin request rejected.' });
    return;
  }

  const referer = req.headers.referer;
  if (referer) {
    try {
      const refererHost = new URL(referer).host;
      if (refererHost === reqHost || (appUrlHost && refererHost === appUrlHost)) {
        next();
        return;
      }
    } catch {
      // Reject malformed referer
    }
    res.status(403).json({ error: 'Cross-origin request rejected.' });
    return;
  }

  next();
}

function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const user = getExplicitSessionUser(req);
  if (!user) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  (req as Request & { authUser: ServerUserRecord }).authUser = user;
  next();
}

function requireApprovedPartner(req: Request, res: Response, next: NextFunction): void {
  const user = getExplicitSessionUser(req);
  if (!user || user.partnerStatus !== 'Approved') {
    res.status(403).json({
      error: 'Forbidden: Only approved Syntonía partner accounts can access Partner Space.',
      code: 'PARTNER_APPROVAL_REQUIRED',
      partnerStatus: user?.partnerStatus || 'Not Signed In',
    });
    return;
  }
  (req as Request & { authUser: ServerUserRecord }).authUser = user;
  next();
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const user = getExplicitSessionUser(req);
  if (!user || user.accountType !== 'admin') {
    res.status(403).json({
      error: 'Forbidden: Authorised Syntonía Administration access is required.',
      code: 'ADMIN_ACCESS_REQUIRED',
    });
    return;
  }
  (req as Request & { authUser: ServerUserRecord }).authUser = user;
  next();
}

function normalizeHandle(handleOrUsername: string): string {
  return String(handleOrUsername || '').trim().replace(/^@+/, '').toLowerCase();
}

function hashPasswordScrypt(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPasswordScrypt(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  try {
    const keyBuf = Buffer.from(keyHex, 'hex');
    const derivedBuf = crypto.scryptSync(password, salt, 64);
    if (keyBuf.length !== derivedBuf.length) return false;
    return crypto.timingSafeEqual(keyBuf, derivedBuf);
  } catch {
    return false;
  }
}

function sanitizeSessionUser(user: ServerUserRecord) {
  const { passwordHash: _omitted, ...safeUser } = user;
  return {
    ...safeUser,
    onboardingCompleted: safeUser.onboardingCompleted !== false,
    onboardingStep:
      safeUser.onboardingStep ||
      (safeUser.onboardingCompleted === false ? 'username' : 'completed'),
    interests: Array.isArray(safeUser.interests) ? safeUser.interests : [],
  };
}

const RESERVED_USERNAMES = new Set([
  'admin',
  'administrator',
  'syntonia',
  'syntonia_official',
  'support',
  'help',
  'official',
  'staff',
  'moderator',
  'security',
  'null',
  'undefined',
  'amina_finance',
  'naija_opps',
  'zainab_explores',
]);

function isUsernameTaken(candidate: string, excludeUserId?: string): boolean {
  const normalized = normalizeHandle(candidate);
  if (!normalized || RESERVED_USERNAMES.has(normalized)) return true;
  return store.users.some(
    (u) => u.id !== excludeUserId && normalizeHandle(u.username) === normalized
  );
}

function buildUsernameSuggestions(baseRaw: string, excludeUserId?: string): string[] {
  const base = normalizeHandle(baseRaw).replace(/[^a-z0-9_]/g, '').slice(0, 18) || 'member';
  const candidates = [
    `${base}_ng`,
    `${base}01`,
    `${base}_syn`,
    `${base}_${Math.floor(10 + Math.random() * 89)}`,
  ];
  return candidates.filter((c) => c.length >= 3 && c.length <= 24 && !isUsernameTaken(c, excludeUserId)).slice(0, 3);
}

function isFollowingEdge(followerId: string, targetUserId: string): boolean {
  return store.followEdges.some(([f, t]) => f === followerId && t === targetUserId);
}

const RASTER_DATA_IMAGE_RE = /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i;
const VIDEO_DATA_URL_RE = /^data:video\/(?:mp4|webm|ogg);base64,[A-Za-z0-9+/=]+$/i;
const SAFE_UPLOAD_PATH_RE = /^\/uploads\/[a-z0-9_-]+\/[a-z0-9_.-]+$/i;
const MAX_MEDIA_STRING_LENGTH = 8 * 1024 * 1024;

function detectBufferMagicMime(buf: Buffer): string | null {
  if (!buf || buf.length < 4) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'image/png';
  }
  if (
    buf.length >= 6 &&
    buf[0] === 0x47 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x38 &&
    (buf[4] === 0x37 || buf[4] === 0x39) &&
    buf[5] === 0x61
  ) {
    return 'image/gif';
  }
  if (
    buf.length >= 12 &&
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return 'image/webp';
  }
  if (
    buf.length >= 5 &&
    buf[0] === 0x25 &&
    buf[1] === 0x50 &&
    buf[2] === 0x44 &&
    buf[3] === 0x46 &&
    buf[4] === 0x2d
  ) {
    return 'application/pdf';
  }
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) {
    return 'video/webm';
  }
  if (
    buf.length >= 12 &&
    buf[4] === 0x66 &&
    buf[5] === 0x74 &&
    buf[6] === 0x79 &&
    buf[7] === 0x70
  ) {
    return 'video/mp4';
  }
  return null;
}

function extensionForMime(mime: string): string {
  switch (mime) {
    case 'image/jpeg':
      return 'jpg';
    case 'image/png':
      return 'png';
    case 'image/webp':
      return 'webp';
    case 'image/gif':
      return 'gif';
    case 'video/mp4':
      return 'mp4';
    case 'video/webm':
      return 'webm';
    case 'application/pdf':
      return 'pdf';
    default:
      return 'bin';
  }
}

function sanitizeImageUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const val = raw.trim();
  if (!val || val.length > MAX_MEDIA_STRING_LENGTH) return undefined;
  if (SAFE_UPLOAD_PATH_RE.test(val) && !val.includes('..')) {
    return val;
  }
  if (val.startsWith('/src/assets/') || val.startsWith('/assets/')) {
    if (val.includes('..') || val.startsWith('//')) return undefined;
    return val;
  }
  if (RASTER_DATA_IMAGE_RE.test(val)) {
    return val;
  }
  try {
    const parsed = new URL(val);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function sanitizeVideoUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const val = raw.trim();
  if (!val || val.length > MAX_MEDIA_STRING_LENGTH) return undefined;
  if (SAFE_UPLOAD_PATH_RE.test(val) && !val.includes('..')) {
    return val;
  }
  if (val.startsWith('/src/assets/') || val.startsWith('/assets/')) {
    if (val.includes('..') || val.startsWith('//')) return undefined;
    return val;
  }
  if (val.startsWith('blob:') || VIDEO_DATA_URL_RE.test(val)) {
    return val;
  }
  try {
    const parsed = new URL(val);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function sanitizeListingImages(
  raw: unknown
): { id: string; url?: string; svgVariant?: 'floorplan' | 'neighborhood' | 'utilities'; caption: string }[] {
  if (!Array.isArray(raw)) return [];
  const clean: {
    id: string;
    url?: string;
    svgVariant?: 'floorplan' | 'neighborhood' | 'utilities';
    caption: string;
  }[] = [];
  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const safeUrl = sanitizeImageUrl(obj.url);
    const svgVariant =
      obj.svgVariant === 'floorplan' ||
      obj.svgVariant === 'neighborhood' ||
      obj.svgVariant === 'utilities'
        ? obj.svgVariant
        : undefined;
    if (!safeUrl && !svgVariant) continue;
    clean.push({
      id:
        typeof obj.id === 'string' && obj.id.trim()
          ? obj.id.trim().slice(0, 64)
          : `img-${Date.now()}-${i}`,
      ...(safeUrl ? { url: safeUrl } : {}),
      ...(svgVariant ? { svgVariant } : {}),
      caption:
        typeof obj.caption === 'string' && obj.caption.trim()
          ? obj.caption.trim().slice(0, 120)
          : `Property photograph ${i + 1}`,
    });
  }
  return clean;
}

function calculateServerAge(dobString: string): number | null {
  if (!dobString) return null;
  const dob = new Date(dobString);
  if (Number.isNaN(dob.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();
  const monthDiff = today.getMonth() - dob.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < dob.getDate())) {
    age--;
  }
  return age;
}

function hydratePostForUser(post: ServerSocialPost, viewer: ServerUserRecord | null) {
  const viewerId = viewer?.id || '';
  const author = store.users.find(
    (u) => u.id === post.authorId || normalizeHandle(u.username) === normalizeHandle(post.authorHandle)
  );
  const hydratedComments = (Array.isArray(post.comments) ? post.comments : []).map((comment) => {
    const commentLikedBy = Array.isArray(comment.likedByUserIds) ? comment.likedByUserIds : [];
    const hydratedReplies = (Array.isArray(comment.replies) ? comment.replies : []).map((reply) => {
      const replyLikedBy = Array.isArray(reply.likedByUserIds) ? reply.likedByUserIds : [];
      return {
        id: reply.id,
        authorName: reply.authorName,
        authorHandle: reply.authorHandle,
        authorInitials: reply.authorInitials,
        isOfficial: reply.isOfficial,
        content: reply.content,
        mediaImage: reply.mediaImage,
        createdAt: reply.createdAt,
        likes: typeof reply.likes === 'number' ? reply.likes : replyLikedBy.length,
        isLiked: viewerId ? replyLikedBy.includes(viewerId) : false,
      };
    });

    return {
      id: comment.id,
      authorName: comment.authorName,
      authorHandle: comment.authorHandle,
      authorInitials: comment.authorInitials,
      isOfficial: comment.isOfficial,
      content: comment.content,
      mediaImage: comment.mediaImage,
      createdAt: comment.createdAt,
      likes: typeof comment.likes === 'number' ? comment.likes : commentLikedBy.length,
      isLiked: viewerId ? commentLikedBy.includes(viewerId) : false,
      replies: hydratedReplies,
    };
  });

  return {
    id: post.id,
    authorId: post.authorId,
    authorName: author?.fullName || post.authorName,
    authorHandle: post.authorHandle,
    authorInitials: author?.initials || post.authorInitials,
    authorRole: post.authorRole,
    authorState: author?.state || post.authorState,
    authorPulse: author?.pulseScore ?? post.authorPulse,
    isOfficial: author?.isOfficial ?? post.isOfficial,
    category: post.category,
    feedScope: post.feedScope,
    content: post.content,
    hashtags: post.hashtags,
    mediaImage: post.mediaImage,
    mediaImages: post.mediaImages,
    mediaCaption: post.mediaCaption,
    mediaVideoUrl: post.mediaVideoUrl,
    mediaVideoName: post.mediaVideoName,
    mediaVideoThumbnail: post.mediaVideoThumbnail,
    mediaVideoDurationSec: post.mediaVideoDurationSec,
    mediaVideoMimeType: post.mediaVideoMimeType,
    hasVideoPlaceholder: post.hasVideoPlaceholder,
    videoDuration: post.videoDuration,
    createdAt: post.createdAt,
    likes: post.likes,
    reposts: post.reposts,
    shares: post.shares,
    comments: hydratedComments,
    isLiked: viewerId ? post.likedByUserIds.includes(viewerId) : false,
    isReposted: viewerId ? post.repostedByUserIds.includes(viewerId) : false,
    isBookmarked: viewerId ? post.bookmarkedByUserIds.includes(viewerId) : false,
    isFollowingAuthor: viewerId && author ? isFollowingEdge(viewerId, author.id) : false,
  };
}

function sanitizePublicUserSummary(target: ServerUserRecord, viewer: ServerUserRecord | null) {
  const viewerId = viewer?.id || '';
  return {
    id: target.id,
    fullName: target.fullName,
    username: target.username,
    initials: target.initials,
    bio: target.bio,
    state: target.state,
    city: target.city,
    pulseScore: target.pulseScore,
    isOfficial: Boolean(target.isOfficial),
    followersCount: target.followersCount,
    followingCount: target.followingCount,
    isFollowing: viewerId ? isFollowingEdge(viewerId, target.id) : false,
    isSelf: Boolean(viewerId && viewerId === target.id),
  };
}

function formatBudgetSummary(min: number, max: number, currency: string, period: string): string {
  const sym = currency === 'USD' ? '$' : currency === 'GBP' ? '£' : '₦';
  const f = (n: number) => `${sym}${Number(n || 0).toLocaleString()}`;
  const range = min && max ? `${f(min)} – ${f(max)}` : max ? `Up to ${f(max)}` : f(min);
  return `${range} / ${period}`;
}

function mapRequestTypeToCategory(type: PropertyRequestType): PropertyCategory | null {
  if (type === 'Apartment') return 'apartments';
  if (type === 'Shortlet') return 'shortlets';
  if (type === 'Office') return 'offices';
  if (type === 'Shop') return 'shops';
  return null;
}

function doesPartnerMatchRequest(partner: ServerUserRecord, request: ServerPropertyRequest): boolean {
  const partnerStateMatch = partner.state.toLowerCase() === request.preferredState.toLowerCase();
  const requestedCat = mapRequestTypeToCategory(request.propertyType);
  const partnerListingsForUser = store.listings.filter((l) => l.ownerId === partner.id);
  const listingLocationMatch = partnerListingsForUser.some(
    (l) => l.state.toLowerCase() === request.preferredState.toLowerCase()
  );
  const listingCategoryMatch = requestedCat
    ? partnerListingsForUser.some((l) => l.category === requestedCat)
    : false;
  return partnerStateMatch || listingLocationMatch || listingCategoryMatch;
}

function sanitizeRequestForPartner(
  reqRecord: ServerPropertyRequest,
  partner: ServerUserRecord
) {
  const isMatched = doesPartnerMatchRequest(partner, reqRecord);
  const firstName = reqRecord.requesterName.split(' ')[0] || 'Member';
  const lastInitial = reqRecord.requesterName.split(' ')[1]?.[0];
  const safeDisplayName = lastInitial ? `${firstName} ${lastInitial}.` : firstName;

  // Strictly strip requesterEmail, requesterPhone, and preferredContactMethod for partners
  return {
    id: reqRecord.id,
    referenceId: reqRecord.referenceId,
    requesterId: reqRecord.requesterId,
    requesterName: safeDisplayName,
    requesterUsername: reqRecord.requesterUsername,
    propertyType: reqRecord.propertyType,
    preferredState: reqRecord.preferredState,
    preferredCity: reqRecord.preferredCity,
    preferredArea: reqRecord.preferredArea,
    preferredStreetsOrLandmarks: reqRecord.preferredStreetsOrLandmarks,
    budgetMin: reqRecord.budgetMin,
    budgetMax: reqRecord.budgetMax,
    currency: reqRecord.currency,
    paymentPeriod: reqRecord.paymentPeriod,
    specifications: reqRecord.specifications,
    additionalRequirements: reqRecord.additionalRequirements,
    status: reqRecord.status,
    createdAt: reqRecord.createdAt,
    updatedAt: reqRecord.updatedAt,
    matchPriority: isMatched ? ('Matched' as const) : ('General' as const),
    partnerResponsesCount: reqRecord.partnerResponses.length,
    partnerResponses: reqRecord.partnerResponses.filter((r) => r.partnerId === partner.id),
  };
}

function addNotification(input: Omit<ServerNotification, 'id' | 'timestamp' | 'createdTimestamp' | 'isRead'>): ServerNotification {
  const notif: ServerNotification = {
    ...input,
    id: `notif-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    timestamp: 'Just now',
    createdTimestamp: Date.now(),
    isRead: false,
  };
  store.notifications = [notif, ...store.notifications];
  return notif;
}

function dispatchPropertyRequestNotifications(requestRecord: ServerPropertyRequest): {
  notifiedCount: number;
  failedCount: number;
} {
  const budgetText = formatBudgetSummary(
    requestRecord.budgetMin,
    requestRecord.budgetMax,
    requestRecord.currency,
    requestRecord.paymentPeriod
  );
  const locationText = [requestRecord.preferredArea, requestRecord.preferredCity, requestRecord.preferredState]
    .filter(Boolean)
    .join(', ');
  const summaryReq = requestRecord.additionalRequirements.slice(0, 95);

  // 1. Immediate notification to Syntonía Administration (deduplicated)
  const adminLink = `/admin?request=${encodeURIComponent(requestRecord.id)}`;
  const adminAlreadyNotified = store.notifications.some(
    (n) => n.recipientId === 'admin' && n.linkTo === adminLink
  );
  if (!adminAlreadyNotified) {
    addNotification({
      recipientId: 'admin',
      type: 'property_request',
      title: `New Property Request · ${requestRecord.propertyType} (${requestRecord.referenceId})`,
      description: `${locationText} · Budget ${budgetText}${summaryReq ? ` · "${summaryReq}"` : ''}`,
      linkTo: adminLink,
    });
  }

  // 2. Immediate notifications to all Approved Partners (prioritized & deduplicated per partner)
  const approvedPartners = store.users.filter((u) => u.partnerStatus === 'Approved');
  const sortedPartners = [...approvedPartners].sort((a, b) => {
    const am = doesPartnerMatchRequest(a, requestRecord) ? 1 : 0;
    const bm = doesPartnerMatchRequest(b, requestRecord) ? 1 : 0;
    return bm - am;
  });

  const notifiedIds = new Set(requestRecord.notifiedPartnerIds);
  const failedIds: string[] = [];

  for (const partner of sortedPartners) {
    if (notifiedIds.has(partner.id)) continue;
    try {
      const matched = doesPartnerMatchRequest(partner, requestRecord);
      const partnerLink = `/partner-space?tab=requests&requestId=${encodeURIComponent(requestRecord.id)}`;
      const exists = store.notifications.some(
        (n) => n.recipientId === partner.id && n.linkTo === partnerLink
      );
      if (!exists) {
        addNotification({
          recipientId: partner.id,
          type: 'property_request',
          title: `New Property Request${matched ? ' (Area Match)' : ''} · ${requestRecord.propertyType}`,
          description: `${locationText} · Budget ${budgetText}${summaryReq ? ` · "${summaryReq}"` : ''}`,
          linkTo: partnerLink,
        });
      }
      notifiedIds.add(partner.id);
    } catch {
      failedIds.push(partner.id);
    }
  }

  requestRecord.notifiedPartnerIds = Array.from(notifiedIds);
  requestRecord.failedPartnerIds = failedIds;
  return {
    notifiedCount: requestRecord.notifiedPartnerIds.length,
    failedCount: requestRecord.failedPartnerIds.length,
  };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  fs.mkdirSync(path.resolve(PRIVATE_UPLOADS_DIR, 'advocacy-evidence'), { recursive: true });

  app.use(
    '/uploads',
    (req, res, next) => {
      if (req.path.startsWith('/advocacy-evidence')) {
        res.status(403).json({ error: 'Direct public access to advocacy evidence is forbidden.' });
        return;
      }
      res.setHeader('X-Content-Type-Options', 'nosniff');
      next();
    },
    express.static(UPLOADS_DIR, { maxAge: '7d' })
  );

  // Authenticated access to private advocacy evidence files
  app.get('/api/advocacy/evidence/:filename', requireAuth, (req, res) => {
    const authUser = (req as Request & { authUser: ServerUserRecord }).authUser;
    const safeName = path.basename(String(req.params.filename || '').trim());
    if (!/^[a-z0-9_.-]+$/i.test(safeName)) {
      res.status(400).json({ error: 'Invalid file identifier.' });
      return;
    }
    const ownerId = store.evidenceFiles?.[safeName];
    if (authUser.accountType !== 'admin' && ownerId !== authUser.id) {
      res.status(403).json({ error: 'Forbidden: You do not have permission to view this evidence file.' });
      return;
    }
    const privateDir = path.resolve(PRIVATE_UPLOADS_DIR, 'advocacy-evidence');
    const targetPath = path.resolve(privateDir, safeName);
    if (!targetPath.startsWith(privateDir + path.sep) || !fs.existsSync(targetPath)) {
      res.status(404).json({ error: 'Evidence file not found.' });
      return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(targetPath);
  });

  // Authenticated raw media upload endpoint supporting images, MP4/WebM videos, and PDF evidence
  app.post(
    '/api/media/upload',
    validateSameOrigin,
    requireAuth,
    express.raw({ type: '*/*', limit: '105mb' }),
    (req, res) => {
      const authUser = (req as Request & { authUser: ServerUserRecord }).authUser;
      const kindHeader = String(req.headers['x-media-kind'] || 'social-image').trim() as MediaKindKey;
      const allowedKinds: MediaKindKey[] = [
        'property-image',
        'social-image',
        'social-video',
        'comment-image',
        'avatar-image',
        'advocacy-evidence',
      ];
      if (!allowedKinds.includes(kindHeader)) {
        res.status(400).json({ error: 'Invalid media category.' });
        return;
      }
      if (
        kindHeader === 'property-image' &&
        authUser.partnerStatus !== 'Approved' &&
        authUser.accountType !== 'admin'
      ) {
        res.status(403).json({
          error: 'Forbidden: Only approved Syntonía partner accounts can upload property images.',
        });
        return;
      }

      const buf = Buffer.isBuffer(req.body) ? req.body : null;
      if (!buf || buf.length === 0) {
        res.status(400).json({ error: 'Uploaded file payload is empty.' });
        return;
      }

      const detectedMime = detectBufferMagicMime(buf);
      if (!detectedMime) {
        res.status(400).json({ error: 'Unsupported or corrupted file signature.' });
        return;
      }

      let maxBytes: number = VALIDATION_CONFIG.media.socialImage.maxBytes;
      let allowedMimes: readonly string[] = VALIDATION_CONFIG.media.socialImage.allowedMimeTypes;
      let bucketFolder = 'social-media';

      if (kindHeader === 'property-image') {
        maxBytes = VALIDATION_CONFIG.media.propertyImage.maxBytes;
        allowedMimes = VALIDATION_CONFIG.media.propertyImage.allowedMimeTypes;
        bucketFolder = 'property-images';
      } else if (kindHeader === 'social-video') {
        maxBytes = VALIDATION_CONFIG.media.socialVideo.maxBytes;
        allowedMimes = VALIDATION_CONFIG.media.socialVideo.allowedMimeTypes;
        bucketFolder = 'social-videos';
      } else if (kindHeader === 'comment-image') {
        maxBytes = VALIDATION_CONFIG.media.commentImage.maxBytes;
        allowedMimes = VALIDATION_CONFIG.media.commentImage.allowedMimeTypes;
        bucketFolder = 'social-media';
      } else if (kindHeader === 'avatar-image') {
        maxBytes = VALIDATION_CONFIG.media.avatarImage.maxBytes;
        allowedMimes = VALIDATION_CONFIG.media.avatarImage.allowedMimeTypes;
        bucketFolder = 'avatars';
      } else if (kindHeader === 'advocacy-evidence') {
        bucketFolder = 'advocacy-evidence';
        if (VALIDATION_CONFIG.media.advocacyEvidence.allowedVideoMimeTypes.includes(detectedMime)) {
          maxBytes = VALIDATION_CONFIG.media.advocacyEvidence.maxVideoBytes;
          allowedMimes = VALIDATION_CONFIG.media.advocacyEvidence.allowedVideoMimeTypes;
        } else if (VALIDATION_CONFIG.media.advocacyEvidence.allowedDocumentMimeTypes.includes(detectedMime)) {
          maxBytes = VALIDATION_CONFIG.media.advocacyEvidence.maxDocumentBytes;
          allowedMimes = VALIDATION_CONFIG.media.advocacyEvidence.allowedDocumentMimeTypes;
        } else {
          maxBytes = VALIDATION_CONFIG.media.advocacyEvidence.maxImageBytes;
          allowedMimes = VALIDATION_CONFIG.media.advocacyEvidence.allowedImageMimeTypes;
        }
      }

      if (!allowedMimes.includes(detectedMime)) {
        res.status(400).json({ error: `Unsupported file format (${detectedMime}) for ${kindHeader}.` });
        return;
      }

      if (buf.length > maxBytes) {
        res.status(413).json({
          error: `File exceeds the ${Math.round(maxBytes / (1024 * 1024))} MB size limit.`,
        });
        return;
      }

      const ext = extensionForMime(detectedMime);
      const isPrivateEvidence = kindHeader === 'advocacy-evidence';
      const baseRoot = isPrivateEvidence ? PRIVATE_UPLOADS_DIR : UPLOADS_DIR;
      const bucketDir = path.resolve(baseRoot, bucketFolder);
      if (!bucketDir.startsWith(baseRoot + path.sep)) {
        res.status(400).json({ error: 'Invalid upload destination.' });
        return;
      }
      fs.mkdirSync(bucketDir, { recursive: true });

      const safeFilename = `${Date.now()}-${crypto.randomUUID()}.${ext}`;
      const targetPath = path.resolve(bucketDir, safeFilename);
      if (!targetPath.startsWith(bucketDir + path.sep)) {
        res.status(400).json({ error: 'Invalid upload file path.' });
        return;
      }

      fs.writeFileSync(targetPath, buf);
      if (isPrivateEvidence) {
        store.evidenceFiles = store.evidenceFiles || {};
        store.evidenceFiles[safeFilename] = authUser.id;
        persistStore(store);
      }
      res.status(201).json({
        url: isPrivateEvidence
          ? `/api/advocacy/evidence/${safeFilename}`
          : `/uploads/${bucketFolder}/${safeFilename}`,
        mimeType: detectedMime,
        sizeBytes: buf.length,
        storagePath: `${authUser.id}/${bucketFolder}/${safeFilename}`,
      });
    }
  );

  app.use(express.json({ limit: '15mb' }));
  app.use('/api', validateSameOrigin);

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // ---------------- AUTH, ONBOARDING & SESSION ----------------
  app.get('/api/auth/me', (req, res) => {
    if (!isDemoAuthEnabled()) {
      res.json({ user: null, authenticated: false });
      return;
    }
    const cookies = parseCookies(req.headers.cookie);
    const sid = cookies[SESSION_COOKIE];
    if (!sid || sid === LOGGED_OUT_TOKEN) {
      res.json({ user: null, authenticated: false });
      return;
    }

    const user = getExplicitSessionUser(req);
    if (!user) {
      res.json({ user: null, authenticated: false });
      return;
    }
    res.json({ user: sanitizeSessionUser(user), authenticated: true });
  });

  app.get('/api/auth/check-username', (req, res) => {
    const viewer = getExplicitSessionUser(req);
    const raw = String(req.query?.username || '');
    const stripped = raw.trim().replace(/^@+/, '');
    const normalized = stripped.toLowerCase();

    if (!stripped || /\s/.test(stripped)) {
      res.json({ available: false, reason: 'Usernames cannot contain spaces.' });
      return;
    }
    if (!/^[a-z0-9_]{3,24}$/.test(normalized)) {
      res.json({
        available: false,
        reason: 'Use 3–24 letters, numbers, or underscores (_).',
      });
      return;
    }
    if (normalized.startsWith('_') || normalized.endsWith('_') || normalized.includes('__')) {
      res.json({
        available: false,
        reason: 'Avoid leading, trailing, or consecutive underscores.',
      });
      return;
    }
    if (isUsernameTaken(normalized, viewer?.id)) {
      res.json({
        available: false,
        reason: `@${normalized} is already taken. Try another username.`,
        suggestions: buildUsernameSuggestions(normalized, viewer?.id),
      });
      return;
    }

    res.json({ available: true });
  });

  app.post('/api/auth/login', (req, res) => {
    if (!isDemoAuthEnabled()) {
      res.status(403).json({
        code: 'DEMO_AUTH_DISABLED',
        error: 'Local demo login is disabled in this environment.',
      });
      return;
    }

    const identifierRaw = String(req.body?.identifier || req.body?.email || '').trim();
    const password = String(req.body?.password || '');

    if (!identifierRaw) {
      res.status(400).json({ error: 'Enter your email address or phone number.' });
      return;
    }

    if (!password) {
      res.status(400).json({
        code: 'PASSWORD_REQUIRED',
        error: 'Enter your password to log in.',
      });
      return;
    }

    const lowerEmail = identifierRaw.toLowerCase();
    const digitsOnly = identifierRaw.replace(/\D/g, '');
    const matched = store.users.find((u) => {
      if (u.email.toLowerCase() === lowerEmail) return true;
      if (digitsOnly.length >= 10) {
        const userDigits = String(u.phone || '').replace(/\D/g, '');
        return Boolean(userDigits && userDigits === digitsOnly);
      }
      return false;
    });

    if (!matched) {
      res.status(401).json({
        code: 'ACCOUNT_NOT_FOUND',
        error: 'No account matches that email address or phone number.',
      });
      return;
    }

    if (!matched.passwordHash || !verifyPasswordScrypt(password, matched.passwordHash)) {
      res.status(401).json({
        code: 'WRONG_PASSWORD',
        error: 'Incorrect password. Please check your password and try again.',
      });
      return;
    }

    setSessionCookie(req, res, matched.id);
    res.json({ user: sanitizeSessionUser(matched) });
  });

  app.post('/api/auth/register', (req, res) => {
    if (!isDemoAuthEnabled()) {
      res.status(403).json({
        code: 'DEMO_AUTH_DISABLED',
        error: 'Local demo registration is disabled in this environment.',
      });
      return;
    }
    const firstName = String(req.body?.firstName || '').trim().slice(0, 60);
    const lastName = String(req.body?.lastName || '').trim().slice(0, 60);
    const combinedName =
      String(req.body?.fullName || '').trim().slice(0, 120) ||
      `${firstName} ${lastName}`.trim();
    const rawUsername = req.body?.username ? normalizeHandle(String(req.body.username)) : '';
    const email = String(req.body?.email || '').trim().toLowerCase();
    const dob = String(req.body?.dob || '').trim();
    const acceptedTerms = req.body?.acceptedTerms === true;
    const state = String(req.body?.state || 'Lagos').trim();
    const phone = String(req.body?.phone || '').trim().slice(0, 30);
    const password = String(req.body?.password || '');
    const promoCodeUsed = String(req.body?.promoCode || 'NONE').trim().toUpperCase() || 'NONE';
    const authProvider: AuthProviderType = req.body?.authProvider === 'google' ? 'google' : 'email';

    const nameCheck = validateFullName(combinedName);
    if (!nameCheck.valid) {
      res.status(400).json({ error: nameCheck.error || 'Enter your full name (at least 2 words).' });
      return;
    }
    const emailCheck = validateEmail(email);
    if (!emailCheck.valid) {
      res.status(400).json({ error: emailCheck.error || 'Provide a valid email address.' });
      return;
    }
    const phoneCheck = validatePhoneNumber(phone, true);
    if (!phoneCheck.valid) {
      res.status(400).json({ error: phoneCheck.error || 'Provide a valid phone number.' });
      return;
    }
    const passwordCheck = validatePassword(password);
    if (!passwordCheck.valid) {
      res.status(400).json({ error: passwordCheck.error || 'Password must be at least 8 characters long.' });
      return;
    }
    if (rawUsername) {
      const usernameCheck = validateUsernameString(rawUsername);
      if (!usernameCheck.valid) {
        res.status(400).json({ error: usernameCheck.error });
        return;
      }
    }
    const age = calculateServerAge(dob);
    if (age === null || age < VALIDATION_CONFIG.account.minAgeYears) {
      res.status(400).json({
        error: 'Access denied: Syntonía accounts are restricted to adults aged 18 years and above.',
      });
      return;
    }
    if (!acceptedTerms) {
      res.status(400).json({ error: 'You must accept Syntonía Terms and Conditions to register.' });
      return;
    }
    if (store.users.some((u) => u.email.toLowerCase() === email)) {
      res.status(409).json({
        error: 'An account with this email address already exists. Log in instead.',
      });
      return;
    }
    if (rawUsername && isUsernameTaken(rawUsername)) {
      res.status(409).json({ error: 'This username is already taken.' });
      return;
    }

    const initials =
      combinedName
        .split(' ')
        .filter(Boolean)
        .map((p) => p[0])
        .join('')
        .slice(0, 2)
        .toUpperCase() || 'SY';

    const newUser: ServerUserRecord = {
      id: `user-${Date.now()}`,
      email,
      phone,
      fullName: combinedName,
      username: rawUsername,
      initials,
      bio: `Syntonía member in ${state}.`,
      state,
      city: state === 'Lagos' ? 'Yaba' : state,
      joinedDate: 'December 2026',
      pulseScore: 100,
      followersCount: 0,
      followingCount: 0,
      roommateSearchActive: false,
      showLikedPostsPublicly: false,
      promoCodeUsed,
      accountType: 'tenant',
      partnerStatus: 'Not Applied',
      partnerRole: null,
      interests: [],
      onboardingCompleted: false,
      onboardingStep: rawUsername ? 'avatar' : 'username',
      authProvider,
      passwordHash: hashPasswordScrypt(password),
    };

    store.users.push(newUser);
    persistStore(store);
    setSessionCookie(req, res, newUser.id);
    res.status(201).json({ user: sanitizeSessionUser(newUser) });
  });

  app.patch('/api/auth/onboarding', requireAuth, (req, res) => {
    const authUser = (req as Request & { authUser: ServerUserRecord }).authUser;
    const body = req.body || {};

    if (typeof body.username === 'string') {
      const normalized = normalizeHandle(body.username);
      if (!/^[a-z0-9_]{3,24}$/.test(normalized) || normalized.startsWith('_') || normalized.endsWith('_') || normalized.includes('__')) {
        res.status(400).json({
          error: 'Use 3–24 letters, numbers, or underscores without spaces.',
        });
        return;
      }
      if (isUsernameTaken(normalized, authUser.id)) {
        res.status(409).json({
          error: `@${normalized} is already taken. Choose a different username.`,
        });
        return;
      }
      authUser.username = normalized;
    }

    if (typeof body.avatarUrl === 'string') {
      const safeAvatar = sanitizeImageUrl(body.avatarUrl);
      if (!safeAvatar) {
        res.status(400).json({ error: 'Please upload a valid profile picture image.' });
        return;
      }
      authUser.avatarUrl = safeAvatar;
    }

    if (Array.isArray(body.interests)) {
      const cleanInterests = Array.from(
        new Set<string>(
          body.interests
            .map((item: unknown) => String(item || '').trim().slice(0, 60))
            .filter(Boolean)
        )
      ).slice(0, 17);
      authUser.interests = cleanInterests;
    }

    if (
      body.onboardingStep === 'username' ||
      body.onboardingStep === 'avatar' ||
      body.onboardingStep === 'interests' ||
      body.onboardingStep === 'community'
    ) {
      authUser.onboardingStep = body.onboardingStep;
    }

    persistStore(store);
    res.json({ user: sanitizeSessionUser(authUser) });
  });

  app.post('/api/auth/onboarding/complete', requireAuth, (req, res) => {
    const authUser = (req as Request & { authUser: ServerUserRecord }).authUser;
    const body = req.body || {};

    if (!authUser.username || isUsernameTaken(authUser.username, authUser.id)) {
      res.status(400).json({ error: 'Choose a valid, unique username before continuing.' });
      return;
    }
    if (!authUser.avatarUrl) {
      res.status(400).json({ error: 'A profile picture is required to complete registration.' });
      return;
    }
    if (!Array.isArray(authUser.interests) || authUser.interests.length < 3) {
      res.status(400).json({ error: 'Select at least 3 interests before finishing onboarding.' });
      return;
    }

    if (Array.isArray(body.followedHandles)) {
      for (const rawHandle of body.followedHandles) {
        const cleanHandle = normalizeHandle(String(rawHandle || ''));
        if (!cleanHandle) continue;
        const target = store.users.find((u) => normalizeHandle(u.username) === cleanHandle);
        if (target && target.id !== authUser.id && !isFollowingEdge(authUser.id, target.id)) {
          store.followEdges.push([authUser.id, target.id]);
          target.followersCount = (target.followersCount || 0) + 1;
          authUser.followingCount = (authUser.followingCount || 0) + 1;
        }
      }
    }

    authUser.onboardingCompleted = true;
    authUser.onboardingStep = 'completed';
    persistStore(store);
    res.json({ user: sanitizeSessionUser(authUser) });
  });

  app.post('/api/auth/switch-account', (req, res) => {
    if (!isDemoAuthEnabled()) {
      res.status(403).json({
        code: 'DEMO_AUTH_DISABLED',
        error: 'Demo account switching is disabled.',
      });
      return;
    }

    const mode = String(req.body?.mode || 'tenant');
    if (
      mode === 'admin' ||
      mode === 'approved-partner' ||
      mode === 'approved-partner-abuja'
    ) {
      res.status(403).json({
        code: 'PRIVILEGED_SWITCH_FORBIDDEN',
        error: 'Privileged admin and partner sessions cannot be issued through account switching.',
      });
      return;
    }

    if (mode === 'new-onboarding') {
      const existingPreviewIdx = store.users.findIndex((u) => u.id === 'user-onboarding-preview');
      const freshPreviewUser: ServerUserRecord = {
        id: 'user-onboarding-preview',
        email: 'new.member@example.ng',
        phone: '08050001122',
        fullName: 'Toluwanimi Adesina',
        username: '',
        initials: 'TA',
        bio: 'New Syntonía member in Lagos.',
        state: 'Lagos',
        city: 'Yaba',
        joinedDate: 'December 2026',
        pulseScore: 100,
        followersCount: 0,
        followingCount: 0,
        roommateSearchActive: false,
        showLikedPostsPublicly: true,
        promoCodeUsed: 'NONE',
        accountType: 'tenant',
        partnerStatus: 'Not Applied',
        partnerRole: null,
        interests: [],
        onboardingCompleted: false,
        onboardingStep: 'username',
        authProvider: 'email',
      };
      if (existingPreviewIdx >= 0) {
        store.users[existingPreviewIdx] = freshPreviewUser;
      } else {
        store.users.push(freshPreviewUser);
      }
      persistStore(store);
      setSessionCookie(req, res, freshPreviewUser.id);
      res.json({ user: sanitizeSessionUser(freshPreviewUser) });
      return;
    }
    if (mode === 'pending-partner') {
      const tenant = store.users.find((u) => u.id === 'user-tenant-demo')!;
      tenant.accountType = 'tenant';
      tenant.partnerStatus = 'Pending Review';
      tenant.partnerRole = (req.body?.role as PartnerRole) || 'Landlord';
      tenant.onboardingCompleted = true;
      tenant.onboardingStep = 'completed';
      persistStore(store);
      setSessionCookie(req, res, tenant.id);
      res.json({ user: sanitizeSessionUser(tenant) });
      return;
    }
    const tenantUser = store.users.find((u) => u.id === 'user-tenant-demo')!;
    tenantUser.accountType = 'tenant';
    tenantUser.partnerStatus = 'Not Applied';
    tenantUser.partnerRole = null;
    tenantUser.onboardingCompleted = true;
    tenantUser.onboardingStep = 'completed';
    persistStore(store);
    setSessionCookie(req, res, tenantUser.id);
    res.json({ user: sanitizeSessionUser(tenantUser) });
  });

  app.post('/api/auth/logout', (req, res) => {
    const cookies = parseCookies(req.headers.cookie);
    const sid = cookies[SESSION_COOKIE];
    if (sid) sessions.delete(sid);
    res.setHeader('Set-Cookie', buildCookieHeader(req, LOGGED_OUT_TOKEN));
    res.json({ ok: true });
  });

  app.patch('/api/auth/profile', requireAuth, (req, res) => {
    const authUser = (req as Request & { authUser: ServerUserRecord }).authUser;
    const body = req.body || {};
    if (typeof body.fullName === 'string') {
      const nameCheck = validateFullName(body.fullName);
      if (!nameCheck.valid) {
        res.status(400).json({ error: nameCheck.error });
        return;
      }
      authUser.fullName = nameCheck.cleanedText || body.fullName.trim().slice(0, 120);
      authUser.initials =
        authUser.fullName
          .split(' ')
          .filter(Boolean)
          .map((p) => p[0])
          .join('')
          .slice(0, 2)
          .toUpperCase() || authUser.initials;
    }
    if (typeof body.bio === 'string') {
      const bioCheck = validateTextRule('profileBio', body.bio);
      if (!bioCheck.valid) {
        res.status(400).json({ error: bioCheck.error });
        return;
      }
      authUser.bio = bioCheck.cleanedText ?? '';
    }
    if (typeof body.state === 'string' && body.state.trim()) authUser.state = body.state.trim();
    if (typeof body.city === 'string') {
      const cityCheck = validateTextRule('locationText', body.city);
      if (!cityCheck.valid) {
        res.status(400).json({ error: cityCheck.error });
        return;
      }
      authUser.city = cityCheck.cleanedText || body.city.trim();
    }
    if (typeof body.phone === 'string' && body.phone.trim()) {
      const phoneCheck = validatePhoneNumber(body.phone, false);
      if (!phoneCheck.valid) {
        res.status(400).json({ error: phoneCheck.error });
        return;
      }
      authUser.phone = phoneCheck.cleanedText || body.phone.trim().slice(0, 30);
    }
    if (typeof body.avatarUrl === 'string') {
      const safeAvatar = sanitizeImageUrl(body.avatarUrl);
      if (body.avatarUrl.trim() && !safeAvatar) {
        res.status(400).json({ error: 'Invalid profile photo URL.' });
        return;
      }
      authUser.avatarUrl = safeAvatar;
    }
    if (typeof body.roommateSearchActive === 'boolean') {
      authUser.roommateSearchActive = body.roommateSearchActive;
    }
    if (typeof body.showLikedPostsPublicly === 'boolean') {
      authUser.showLikedPostsPublicly = body.showLikedPostsPublicly;
    }
    persistStore(store);
    res.json({ user: sanitizeSessionUser(authUser) });
  });

  // ---------------- HOMEPAGE FEED & SOCIAL ----------------
  app.get('/api/feed/home', (req, res) => {
    const viewer = getExplicitSessionUser(req);
    const userState = viewer?.state?.toLowerCase() || 'lagos';
    const userCity = viewer?.city?.toLowerCase() || '';

    const approvedProperties = store.listings
      .filter((item) => item.approvalStatus === 'Approved')
      .sort((a, b) => {
        const aCity = userCity && a.city.toLowerCase() === userCity ? 2 : a.state.toLowerCase() === userState ? 1 : 0;
        const bCity = userCity && b.city.toLowerCase() === userCity ? 2 : b.state.toLowerCase() === userState ? 1 : 0;
        if (bCity !== aCity) return bCity - aCity;
        const aAvail = a.availability === 'Available' ? 1 : 0;
        const bAvail = b.availability === 'Available' ? 1 : 0;
        if (bAvail !== aAvail) return bAvail - aAvail;
        return b.createdAt.localeCompare(a.createdAt);
      });

    const sortedPosts = [...store.posts]
      .sort((a, b) => b.createdTimestamp - a.createdTimestamp)
      .map((post) => hydratePostForUser(post, viewer));

    res.json({
      properties: approvedProperties,
      posts: sortedPosts,
      updatedAt: new Date().toISOString(),
    });
  });

  app.get('/api/posts', (req, res) => {
    const viewer = getExplicitSessionUser(req);
    const sorted = [...store.posts]
      .sort((a, b) => b.createdTimestamp - a.createdTimestamp)
      .map((post) => hydratePostForUser(post, viewer));
    res.json({ posts: sorted });
  });

  app.get('/api/posts/:id', (req, res) => {
    const viewer = getExplicitSessionUser(req);
    const post = store.posts.find((p) => p.id === req.params.id);
    if (!post) {
      res.status(404).json({ error: 'Post not found.' });
      return;
    }
    res.json({ post: hydratePostForUser(post, viewer) });
  });

  app.post('/api/posts', requireAuth, (req, res) => {
    const authUser = (req as Request & { authUser: ServerUserRecord }).authUser;
    const body = req.body || {};
    const rawContent = String(body.content || '');
    const postCheck = validateTextRule('socialPost', rawContent);
    if (!postCheck.valid) {
      res.status(400).json({ error: postCheck.error });
      return;
    }

    const content = postCheck.cleanedText || '';
    const safeMediaImage = sanitizeImageUrl(body.mediaImage);
    const safeMediaImages = Array.isArray(body.mediaImages)
      ? body.mediaImages
          .map((u: unknown) => sanitizeImageUrl(u))
          .filter((u: string | undefined): u is string => Boolean(u))
          .slice(0, VALIDATION_CONFIG.media.socialImage.maxCount)
      : undefined;
    const safeMediaVideoUrl = sanitizeVideoUrl(body.mediaVideoUrl);
    const safeVideoThumb = sanitizeImageUrl(body.mediaVideoThumbnail);

    const allowedCategories: ServerSocialPost['category'][] = [
      'Education',
      'Opportunities',
      'Entertainment',
      'Technology',
      'Business',
      'News & Gists',
      'Housing',
    ];
    const category = allowedCategories.includes(body.category) ? body.category : 'Housing';

    const hashtags = Array.isArray(body.hashtags) && body.hashtags.length > 0
      ? body.hashtags.map((h: unknown) => String(h).trim()).filter(Boolean).slice(0, 12)
      : ['#Syntonia'];

    const newPost: ServerSocialPost = {
      id: `post-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      authorId: authUser.id,
      authorName: authUser.fullName,
      authorHandle: `@${authUser.username}`,
      authorInitials: authUser.initials,
      authorRole: authUser.isOfficial ? 'Official Platform Account' : `Member · ${authUser.state}`,
      authorState: authUser.state,
      authorPulse: authUser.pulseScore,
      isOfficial: authUser.isOfficial,
      category,
      feedScope: ['for-you', 'nigeria'],
      content,
      hashtags,
      mediaImage: safeMediaImage,
      mediaImages: safeMediaImages && safeMediaImages.length > 0 ? safeMediaImages : undefined,
      mediaVideoUrl: safeMediaVideoUrl,
      mediaVideoName: typeof body.mediaVideoName === 'string' ? body.mediaVideoName.slice(0, 120) : undefined,
      mediaVideoThumbnail: safeVideoThumb,
      mediaVideoDurationSec:
        typeof body.mediaVideoDurationSec === 'number' && Number.isFinite(body.mediaVideoDurationSec)
          ? Math.max(0, Math.round(body.mediaVideoDurationSec))
          : undefined,
      hasVideoPlaceholder: Boolean(body.hasVideoPlaceholder),
      videoDuration:
        typeof body.videoDuration === 'string'
          ? body.videoDuration.slice(0, 16)
          : body.hasVideoPlaceholder
          ? '01:30'
          : undefined,
      createdAt: 'Just now',
      createdTimestamp: Date.now(),
      likes: 0,
      reposts: 0,
      shares: 0,
      likedByUserIds: [],
      repostedByUserIds: [],
      bookmarkedByUserIds: [],
      comments: [],
    };

    store.posts = [newPost, ...store.posts];
    persistStore(store);
    res.status(201).json({ post: hydratePostForUser(newPost, authUser) });
  });

  app.post('/api/posts/:id/like', requireAuth, (req, res) => {
    const authUser = (req as Request & { authUser: ServerUserRecord }).authUser;
    const post = store.posts.find((p) => p.id === req.params.id);
    if (!post) {
      res.status(404).json({ error: 'Post not found.' });
      return;
    }
    const alreadyLiked = post.likedByUserIds.includes(authUser.id);
    if (alreadyLiked) {
      post.likedByUserIds = post.likedByUserIds.filter((id) => id !== authUser.id);
      post.likes = Math.max(0, post.likes - 1);
    } else {
      post.likedByUserIds.push(authUser.id);
      post.likes += 1;
      if (post.authorId !== authUser.id) {
        addNotification({
          recipientId: post.authorId,
          type: 'like',
          title: `${authUser.fullName} liked your post`,
          description: post.content.slice(0, 90),
          linkTo: `/post/${encodeURIComponent(post.id)}`,
        });
      }
    }
    persistStore(store);
    res.json({ post: hydratePostForUser(post, authUser) });
  });

  app.post('/api/posts/:id/repost', requireAuth, (req, res) => {
    const authUser = (req as Request & { authUser: ServerUserRecord }).authUser;
    const post = store.posts.find((p) => p.id === req.params.id);
    if (!post) {
      res.status(404).json({ error: 'Post not found.' });
      return;
    }
    const alreadyReposted = post.repostedByUserIds.includes(authUser.id);
    if (alreadyReposted) {
      post.repostedByUserIds = post.repostedByUserIds.filter((id) => id !== authUser.id);
      post.reposts = Math.max(0, post.reposts - 1);
    } else {
      post.repostedByUserIds.push(authUser.id);
      post.reposts += 1;
    }
    persistStore(store);
    res.json({ post: hydratePostForUser(post, authUser) });
  });

  app.post('/api/posts/:id/bookmark', requireAuth, (req, res) => {
    const authUser = (req as Request & { authUser: ServerUserRecord }).authUser;
    const post = store.posts.find((p) => p.id === req.params.id);
    if (!post) {
      res.status(404).json({ error: 'Post not found.' });
      return;
    }
    const already = post.bookmarkedByUserIds.includes(authUser.id);
    if (already) {
      post.bookmarkedByUserIds = post.bookmarkedByUserIds.filter((id) => id !== authUser.id);
    } else {
      post.bookmarkedByUserIds.push(authUser.id);
    }
    persistStore(store);
    res.json({ post: hydratePostForUser(post, authUser) });
  });

  app.post('/api/posts/:id/share', requireAuth, (req, res) => {
    const authUser = (req as Request & { authUser: ServerUserRecord }).authUser;
    const post = store.posts.find((p) => p.id === req.params.id);
    if (!post) {
      res.status(404).json({ error: 'Post not found.' });
      return;
    }
    post.shares += 1;
    persistStore(store);
    res.json({ post: hydratePostForUser(post, authUser) });
  });

  app.post('/api/posts/:id/comment', requireAuth, (req, res) => {
    const authUser = (req as Request & { authUser: ServerUserRecord }).authUser;
    const post = store.posts.find((p) => p.id === req.params.id);
    if (!post) {
      res.status(404).json({ error: 'Post not found.' });
      return;
    }
    const rawContent = String(req.body?.content || '');
    const commentCheck = validateTextRule('comment', rawContent);
    if (!commentCheck.valid) {
      res.status(400).json({ error: commentCheck.error });
      return;
    }
    const content = commentCheck.cleanedText || '';
    const hasRawImage = req.body?.mediaImage !== undefined && req.body?.mediaImage !== null && String(req.body?.mediaImage).trim() !== '';
    const safeImage = hasRawImage ? sanitizeImageUrl(req.body?.mediaImage) : undefined;
    if (hasRawImage && !safeImage) {
      res.status(400).json({ error: 'Unsupported or unsafe comment image format.' });
      return;
    }

    const comment: ServerPostComment = {
      id: `c-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      authorName: authUser.fullName,
      authorHandle: `@${authUser.username}`,
      authorInitials: authUser.initials,
      isOfficial: authUser.isOfficial,
      content,
      mediaImage: safeImage,
      createdAt: 'Just now',
      likes: 0,
      likedByUserIds: [],
      replies: [],
    };
    post.comments.push(comment);
    if (post.authorId !== authUser.id) {
      addNotification({
        recipientId: post.authorId,
        type: 'comment',
        title: `${authUser.fullName} commented on your post`,
        description: content ? content.slice(0, 90) : 'Attached an image to your post',
        linkTo: `/post/${encodeURIComponent(post.id)}`,
      });
    }
    persistStore(store);
    const hydrated = hydratePostForUser(post, authUser);
    const hydratedComment = hydrated.comments.find((c) => c.id === comment.id);
    res.status(201).json({ post: hydrated, comment: hydratedComment });
  });

  app.post('/api/posts/:id/comments/:commentId/like', requireAuth, (req, res) => {
    const authUser = (req as Request & { authUser: ServerUserRecord }).authUser;
    const post = store.posts.find((p) => p.id === req.params.id);
    if (!post) {
      res.status(404).json({ error: 'Post not found.' });
      return;
    }
    const comment = post.comments.find((c) => c.id === req.params.commentId);
    if (!comment) {
      res.status(404).json({ error: 'Comment not found.' });
      return;
    }
    if (!Array.isArray(comment.likedByUserIds)) comment.likedByUserIds = [];
    if (typeof comment.likes !== 'number') comment.likes = comment.likedByUserIds.length;

    const alreadyLiked = comment.likedByUserIds.includes(authUser.id);
    if (alreadyLiked) {
      comment.likedByUserIds = comment.likedByUserIds.filter((id) => id !== authUser.id);
      comment.likes = Math.max(0, comment.likes - 1);
    } else {
      comment.likedByUserIds.push(authUser.id);
      comment.likes += 1;
    }
    persistStore(store);
    res.json({ post: hydratePostForUser(post, authUser) });
  });

  app.post('/api/posts/:id/comments/:commentId/reply', requireAuth, (req, res) => {
    const authUser = (req as Request & { authUser: ServerUserRecord }).authUser;
    const post = store.posts.find((p) => p.id === req.params.id);
    if (!post) {
      res.status(404).json({ error: 'Post not found.' });
      return;
    }
    const comment = post.comments.find((c) => c.id === req.params.commentId);
    if (!comment) {
      res.status(404).json({ error: 'Comment not found.' });
      return;
    }
    const rawContent = String(req.body?.content || '');
    const replyCheck = validateTextRule('comment', rawContent);
    if (!replyCheck.valid) {
      res.status(400).json({ error: replyCheck.error });
      return;
    }
    const content = replyCheck.cleanedText || '';
    const hasRawImage = req.body?.mediaImage !== undefined && req.body?.mediaImage !== null && String(req.body?.mediaImage).trim() !== '';
    const safeImage = hasRawImage ? sanitizeImageUrl(req.body?.mediaImage) : undefined;
    if (hasRawImage && !safeImage) {
      res.status(400).json({ error: 'Unsupported or unsafe reply image format.' });
      return;
    }

    if (!Array.isArray(comment.replies)) comment.replies = [];
    const reply: ServerCommentReply = {
      id: `r-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      authorName: authUser.fullName,
      authorHandle: `@${authUser.username}`,
      authorInitials: authUser.initials,
      isOfficial: authUser.isOfficial,
      content,
      mediaImage: safeImage,
      createdAt: 'Just now',
      likes: 0,
      likedByUserIds: [],
    };
    comment.replies.push(reply);

    const commentAuthor = store.users.find(
      (u) => normalizeHandle(u.username) === normalizeHandle(comment.authorHandle)
    );
    if (commentAuthor && commentAuthor.id !== authUser.id) {
      addNotification({
        recipientId: commentAuthor.id,
        type: 'comment',
        title: `${authUser.fullName} replied to your comment`,
        description: content ? content.slice(0, 90) : 'Attached an image in reply',
        linkTo: `/post/${encodeURIComponent(post.id)}`,
      });
    }

    persistStore(store);
    const hydrated = hydratePostForUser(post, authUser);
    res.status(201).json({ post: hydrated, reply });
  });

  app.post('/api/posts/:id/comments/:commentId/replies/:replyId/like', requireAuth, (req, res) => {
    const authUser = (req as Request & { authUser: ServerUserRecord }).authUser;
    const post = store.posts.find((p) => p.id === req.params.id);
    if (!post) {
      res.status(404).json({ error: 'Post not found.' });
      return;
    }
    const comment = post.comments.find((c) => c.id === req.params.commentId);
    if (!comment || !Array.isArray(comment.replies)) {
      res.status(404).json({ error: 'Comment not found.' });
      return;
    }
    const reply = comment.replies.find((r) => r.id === req.params.replyId);
    if (!reply) {
      res.status(404).json({ error: 'Reply not found.' });
      return;
    }
    if (!Array.isArray(reply.likedByUserIds)) reply.likedByUserIds = [];
    if (typeof reply.likes !== 'number') reply.likes = reply.likedByUserIds.length;

    const alreadyLiked = reply.likedByUserIds.includes(authUser.id);
    if (alreadyLiked) {
      reply.likedByUserIds = reply.likedByUserIds.filter((id) => id !== authUser.id);
      reply.likes = Math.max(0, reply.likes - 1);
    } else {
      reply.likedByUserIds.push(authUser.id);
      reply.likes += 1;
    }
    persistStore(store);
    res.json({ post: hydratePostForUser(post, authUser) });
  });

  // ---------------- PUBLIC USER PROFILES & FOLLOW GRAPH ----------------
  app.get('/api/users/following/handles', (req, res) => {
    const viewer = getExplicitSessionUser(req);
    if (!viewer) {
      res.json({ handles: [] });
      return;
    }
    const followedUserIds = store.followEdges
      .filter(([f]) => f === viewer.id)
      .map(([, t]) => t);
    const handles = store.users
      .filter((u) => followedUserIds.includes(u.id))
      .map((u) => `@${u.username}`);
    res.json({ handles });
  });

  app.get('/api/users/:username', (req, res) => {
    const viewer = getExplicitSessionUser(req);
    const handle = normalizeHandle(req.params.username);
    const target = store.users.find((u) => normalizeHandle(u.username) === handle);
    if (!target) {
      res.status(404).json({ error: 'User profile not found.' });
      return;
    }

    const userPosts = store.posts
      .filter((p) => p.authorId === target.id || normalizeHandle(p.authorHandle) === handle)
      .sort((a, b) => b.createdTimestamp - a.createdTimestamp)
      .map((p) => hydratePostForUser(p, viewer));

    const mediaPosts = userPosts.filter(
      (p) =>
        Boolean(p.mediaImage) ||
        (Array.isArray(p.mediaImages) && p.mediaImages.length > 0) ||
        Boolean(p.mediaVideoUrl) ||
        Boolean(p.hasVideoPlaceholder)
    );

    const replies: {
      id: string;
      postId: string;
      postAuthorName: string;
      postAuthorHandle: string;
      postExcerpt: string;
      content: string;
      createdAt: string;
    }[] = [];

    for (const p of store.posts) {
      for (const c of p.comments) {
        if (normalizeHandle(c.authorHandle) === handle) {
          replies.push({
            id: c.id,
            postId: p.id,
            postAuthorName: p.authorName,
            postAuthorHandle: p.authorHandle,
            postExcerpt: p.content.slice(0, 110),
            content: c.content || '[Image comment]',
            createdAt: c.createdAt,
          });
        }
        for (const r of c.replies || []) {
          if (normalizeHandle(r.authorHandle) === handle) {
            replies.push({
              id: r.id,
              postId: p.id,
              postAuthorName: c.authorName,
              postAuthorHandle: c.authorHandle,
              postExcerpt: c.content.slice(0, 110),
              content: r.content || '[Image reply]',
              createdAt: r.createdAt,
            });
          }
        }
      }
    }

    const isSelf = Boolean(viewer && viewer.id === target.id);
    const canViewLiked = isSelf || target.showLikedPostsPublicly;
    const likedPosts = canViewLiked
      ? store.posts
          .filter((p) => p.likedByUserIds.includes(target.id))
          .map((p) => hydratePostForUser(p, viewer))
      : [];

    // Return strictly sanitized public profile (no email, phone, or private fields)
    res.json({
      profile: {
        ...sanitizePublicUserSummary(target, viewer),
        joinedDate: target.joinedDate,
        roommateSearchActive: target.roommateSearchActive,
        showLikedPostsPublicly: target.showLikedPostsPublicly,
        postsCount: userPosts.length,
        posts: userPosts,
        replies,
        mediaPosts,
        likedPosts,
      },
    });
  });

  app.get('/api/users/:username/followers', (req, res) => {
    const viewer = getExplicitSessionUser(req);
    const handle = normalizeHandle(req.params.username);
    const target = store.users.find((u) => normalizeHandle(u.username) === handle);
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    const followerIds = store.followEdges
      .filter(([, t]) => t === target.id)
      .map(([f]) => f);
    const users = followerIds
      .map((fid) => store.users.find((u) => u.id === fid))
      .filter((u): u is ServerUserRecord => Boolean(u))
      .map((u) => sanitizePublicUserSummary(u, viewer));

    res.json({ users, totalCount: target.followersCount });
  });

  app.get('/api/users/:username/following', (req, res) => {
    const viewer = getExplicitSessionUser(req);
    const handle = normalizeHandle(req.params.username);
    const target = store.users.find((u) => normalizeHandle(u.username) === handle);
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    const followingIds = store.followEdges
      .filter(([f]) => f === target.id)
      .map(([, t]) => t);
    const users = followingIds
      .map((tid) => store.users.find((u) => u.id === tid))
      .filter((u): u is ServerUserRecord => Boolean(u))
      .map((u) => sanitizePublicUserSummary(u, viewer));

    res.json({ users, totalCount: target.followingCount });
  });

  app.post('/api/users/:username/follow', requireAuth, (req, res) => {
    const authUser = (req as Request & { authUser: ServerUserRecord }).authUser;
    const handle = normalizeHandle(req.params.username);
    const target = store.users.find((u) => normalizeHandle(u.username) === handle);
    if (!target) {
      res.status(404).json({ error: 'Target user not found.' });
      return;
    }
    if (target.id === authUser.id) {
      res.status(400).json({ error: 'You cannot follow your own account.' });
      return;
    }

    if (!isFollowingEdge(authUser.id, target.id)) {
      store.followEdges.push([authUser.id, target.id]);
      target.followersCount += 1;
      authUser.followingCount += 1;

      addNotification({
        recipientId: target.id,
        type: 'follower',
        title: `${authUser.fullName} (@${authUser.username}) followed you`,
        description: 'View their public profile and recent posts on Syntonía.',
        linkTo: `/u/${authUser.username}`,
      });
      persistStore(store);
    }

    res.json({
      isFollowing: true,
      targetUsername: target.username,
      targetFollowersCount: target.followersCount,
      myFollowingCount: authUser.followingCount,
    });
  });

  app.delete('/api/users/:username/follow', requireAuth, (req, res) => {
    const authUser = (req as Request & { authUser: ServerUserRecord }).authUser;
    const handle = normalizeHandle(req.params.username);
    const target = store.users.find((u) => normalizeHandle(u.username) === handle);
    if (!target) {
      res.status(404).json({ error: 'Target user not found.' });
      return;
    }
    if (target.id === authUser.id) {
      res.status(400).json({ error: 'Invalid operation on own account.' });
      return;
    }

    if (isFollowingEdge(authUser.id, target.id)) {
      store.followEdges = store.followEdges.filter(
        ([f, t]) => !(f === authUser.id && t === target.id)
      );
      target.followersCount = Math.max(0, target.followersCount - 1);
      authUser.followingCount = Math.max(0, authUser.followingCount - 1);
      persistStore(store);
    }

    res.json({
      isFollowing: false,
      targetUsername: target.username,
      targetFollowersCount: target.followersCount,
      myFollowingCount: authUser.followingCount,
    });
  });

  // ---------------- PROPERTY REQUESTS (USER) ----------------
  app.post('/api/property-requests', requireAuth, (req, res) => {
    const authUser = (req as Request & { authUser: ServerUserRecord }).authUser;
    const body = req.body || {};

    const allowedTypes: PropertyRequestType[] = ['Apartment', 'Shortlet', 'Office', 'Shop', 'Other'];
    const propertyType: PropertyRequestType = allowedTypes.includes(body.propertyType)
      ? body.propertyType
      : 'Apartment';
    const preferredState = String(body.preferredState || '').trim();
    const preferredCity = String(body.preferredCity || '').trim();
    const preferredArea = String(body.preferredArea || '').trim();
    const preferredStreetsOrLandmarks = String(body.preferredStreetsOrLandmarks || '').trim();
    const budgetMin = Number(body.budgetMin || 0);
    const budgetMax = Number(body.budgetMax || 0);
    const currency = ['NGN', 'USD', 'GBP'].includes(body.currency) ? body.currency : 'NGN';
    const paymentPeriod = ['yearly', 'monthly', 'daily', 'other'].includes(body.paymentPeriod)
      ? body.paymentPeriod
      : 'yearly';
    const additionalRequirements = String(body.additionalRequirements || '').trim();
    const requesterPhone = String(body.requesterPhone || authUser.phone || '').trim();
    const allowedMethods = ['Through my Syntonía account', 'Phone call', 'WhatsApp'] as const;
    const preferredContactMethod = allowedMethods.includes(body.preferredContactMethod)
      ? body.preferredContactMethod
      : 'Through my Syntonía account';

    const reqCheck = validateTextRule('propertyRequestRequirements', additionalRequirements, {
      overrideRequired: true,
    });
    if (!preferredState || !preferredCity || !preferredArea) {
      res.status(400).json({ error: 'Preferred state, city/town, and area/neighbourhood are required.' });
      return;
    }
    const minBudgetCheck = budgetMin > 0 ? validateNumberRule('budget', budgetMin, { customLabel: 'Minimum budget' }) : { valid: true };
    const maxBudgetCheck = budgetMax > 0 ? validateNumberRule('budget', budgetMax, { customLabel: 'Maximum budget' }) : { valid: true };
    if (!minBudgetCheck.valid) {
      res.status(400).json({ error: minBudgetCheck.error });
      return;
    }
    if (!maxBudgetCheck.valid) {
      res.status(400).json({ error: maxBudgetCheck.error });
      return;
    }
    if (budgetMin <= 0 && budgetMax <= 0) {
      res.status(400).json({ error: 'Please specify a valid minimum or maximum budget.' });
      return;
    }
    if (budgetMin > 0 && budgetMax > 0 && budgetMin > budgetMax) {
      res.status(400).json({ error: 'Minimum budget cannot exceed maximum budget.' });
      return;
    }
    if (!reqCheck.valid) {
      res.status(400).json({ error: reqCheck.error });
      return;
    }
    if (preferredContactMethod === 'Phone call' || preferredContactMethod === 'WhatsApp') {
      const phoneCheck = validatePhoneNumber(requesterPhone, true);
      if (!phoneCheck.valid) {
        res.status(400).json({ error: phoneCheck.error });
        return;
      }
    }
    if (body.specifications?.checkInDate && body.specifications?.checkOutDate) {
      if (new Date(body.specifications.checkOutDate) <= new Date(body.specifications.checkInDate)) {
        res.status(400).json({ error: 'Check-out date must be after check-in date.' });
        return;
      }
    }

    // Prevent rapid duplicate submissions within 45 seconds
    const recentDuplicate = store.propertyRequests.find(
      (r) =>
        r.requesterId === authUser.id &&
        r.propertyType === propertyType &&
        r.preferredArea.toLowerCase() === preferredArea.toLowerCase() &&
        r.additionalRequirements.toLowerCase() === additionalRequirements.toLowerCase() &&
        Date.now() - r.createdTimestamp < 45000
    );
    if (recentDuplicate) {
      res.status(409).json({
        error: 'A matching property request was just submitted. Track it in My Property Requests.',
        request: recentDuplicate,
      });
      return;
    }

    const nowIso = new Date().toISOString();
    const requestRecord: ServerPropertyRequest = {
      id: `preq-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      referenceId: `REQ-2026-${Math.floor(1000 + Math.random() * 9000)}`,
      requesterId: authUser.id,
      requesterName: authUser.fullName,
      requesterUsername: authUser.username,
      requesterEmail: authUser.email,
      requesterPhone: requesterPhone || authUser.phone || 'Not provided',
      preferredContactMethod,
      propertyType,
      preferredState,
      preferredCity,
      preferredArea,
      preferredStreetsOrLandmarks: preferredStreetsOrLandmarks || undefined,
      budgetMin,
      budgetMax,
      currency,
      paymentPeriod,
      specifications: typeof body.specifications === 'object' && body.specifications ? body.specifications : {},
      additionalRequirements,
      status: 'New Request',
      createdAt: nowIso.slice(0, 10),
      createdTimestamp: Date.now(),
      updatedAt: nowIso.slice(0, 10),
      notifiedPartnerIds: [],
      failedPartnerIds: [],
      partnerResponses: [],
      updates: [
        {
          id: `upd-${Date.now()}`,
          date: 'Just now',
          authorLabel: 'Syntonía System',
          message: 'Request received and dispatched to Syntonía Administration and verified property partners.',
          statusSnapshot: 'New Request',
        },
      ],
    };

    if (requesterPhone && !authUser.phone) {
      authUser.phone = requesterPhone;
    }

    dispatchPropertyRequestNotifications(requestRecord);
    store.propertyRequests = [requestRecord, ...store.propertyRequests];
    persistStore(store);

    res.status(201).json({
      request: requestRecord,
      message:
        'Your property request has been submitted successfully. Our team and relevant property partners will be notified when we receive your request.',
    });
  });

  app.get('/api/property-requests/mine', requireAuth, (req, res) => {
    const authUser = (req as Request & { authUser: ServerUserRecord }).authUser;
    const mine = store.propertyRequests
      .filter((r) => r.requesterId === authUser.id)
      .sort((a, b) => b.createdTimestamp - a.createdTimestamp);
    res.json({ requests: mine });
  });

  app.get('/api/property-requests/:id', requireAuth, (req, res) => {
    const authUser = (req as Request & { authUser: ServerUserRecord }).authUser;
    const found = store.propertyRequests.find((r) => r.id === req.params.id);
    if (!found) {
      res.status(404).json({ error: 'Property request not found.' });
      return;
    }
    if (found.requesterId !== authUser.id && authUser.accountType !== 'admin') {
      res.status(403).json({ error: 'Forbidden: You can only view your own property requests.' });
      return;
    }
    res.json({ request: found });
  });

  app.patch('/api/property-requests/:id/cancel', requireAuth, (req, res) => {
    const authUser = (req as Request & { authUser: ServerUserRecord }).authUser;
    const found = store.propertyRequests.find((r) => r.id === req.params.id);
    if (!found) {
      res.status(404).json({ error: 'Property request not found.' });
      return;
    }
    if (found.requesterId !== authUser.id) {
      res.status(403).json({ error: 'Forbidden: You can only cancel your own property requests.' });
      return;
    }
    if (found.status === 'Fulfilled' || found.status === 'Closed' || found.status === 'Cancelled') {
      res.status(400).json({ error: `Request cannot be cancelled because it is already ${found.status}.` });
      return;
    }
    found.status = 'Cancelled';
    found.updatedAt = new Date().toISOString().slice(0, 10);
    found.updates.unshift({
      id: `upd-${Date.now()}`,
      date: 'Just now',
      authorLabel: authUser.fullName,
      message: 'Request cancelled by requester.',
      statusSnapshot: 'Cancelled',
    });

    addNotification({
      recipientId: 'admin',
      type: 'request_update',
      title: `Request ${found.referenceId} cancelled by user`,
      description: `${found.propertyType} in ${found.preferredArea}, ${found.preferredState} was withdrawn.`,
      linkTo: `/admin?request=${encodeURIComponent(found.id)}`,
    });

    persistStore(store);
    res.json({ request: found });
  });

  // ---------------- PARTNER APPLICATION & PARTNER SPACE ----------------
  app.post('/api/partner/apply', requireAuth, (req, res) => {
    const user = (req as Request & { authUser: ServerUserRecord }).authUser;
    const body = req.body || {};
    const role = (body.role as PartnerRole) || 'Landlord';

    if (body.fullName !== undefined) {
      const nameCheck = validateFullName(String(body.fullName));
      if (!nameCheck.valid) {
        res.status(400).json({ error: nameCheck.error });
        return;
      }
    }
    if (body.email !== undefined) {
      const emailCheck = validateEmail(String(body.email));
      if (!emailCheck.valid) {
        res.status(400).json({ error: emailCheck.error });
        return;
      }
    }
    if (body.phone !== undefined) {
      const phoneCheck = validatePhoneNumber(String(body.phone), true);
      if (!phoneCheck.valid) {
        res.status(400).json({ error: phoneCheck.error });
        return;
      }
    }
    if (body.directRelationshipExplanation !== undefined) {
      const relCheck = validateTextRule(
        'partnerRelationshipExplanation',
        String(body.directRelationshipExplanation)
      );
      if (!relCheck.valid) {
        res.status(400).json({ error: relCheck.error });
        return;
      }
    }

    user.partnerStatus = 'Pending Review';
    user.partnerRole = role;
    addNotification({
      recipientId: 'admin',
      type: 'security',
      title: `New Partner Application · ${user.fullName}`,
      description: `Applied as ${role} in ${user.state}. Pending verification.`,
      linkTo: '/admin',
    });
    persistStore(store);
    res.status(202).json({
      message: 'Partner application submitted for administrative review.',
      partnerStatus: user.partnerStatus,
      partnerRole: user.partnerRole,
    });
  });

  app.get('/api/partner/listings', requireApprovedPartner, (req, res) => {
    const user = (req as Request & { authUser: ServerUserRecord }).authUser;
    const listings = store.listings.filter(
      (item) => item.ownerId === user.id || (user.id === 'user-partner-demo' && item.ownerId === 'user-partner-demo')
    );
    res.json({ listings });
  });

  app.get('/api/partner/enquiries', requireApprovedPartner, (_req, res) => {
    res.json({ enquiries: partnerEnquiries });
  });

  app.post('/api/partner/listings', requireApprovedPartner, (req, res) => {
    const user = (req as Request & { authUser: ServerUserRecord }).authUser;
    const body = req.body || {};

    const titleCheck = validateTextRule('propertyTitle', String(body.title || ''));
    if (!titleCheck.valid) {
      res.status(400).json({ error: titleCheck.error });
      return;
    }
    const descCheck = validateTextRule('propertyDescription', String(body.description || ''));
    if (!descCheck.valid) {
      res.status(400).json({ error: descCheck.error });
      return;
    }
    const neighCheck = validateTextRule('locationText', String(body.neighbourhood || ''));
    if (!neighCheck.valid) {
      res.status(400).json({ error: 'Enter a valid neighbourhood or estate name.' });
      return;
    }
    const priceCheck = validateNumberRule('propertyPrice', body.priceNaira);
    if (!priceCheck.valid || !priceCheck.value) {
      res.status(400).json({ error: priceCheck.error });
      return;
    }
    const bedroomsCheck = validateNumberRule('bedrooms', body.bedrooms ?? 1);
    const bathroomsCheck = validateNumberRule('bathrooms', body.bathrooms ?? 1);
    const toiletsCheck = validateNumberRule('toilets', body.toilets ?? 1);
    const parkingCheck = validateNumberRule('parkingSpaces', body.parkingSpaces ?? 0);
    if (!bedroomsCheck.valid || !bathroomsCheck.valid || !toiletsCheck.valid || !parkingCheck.valid) {
      res.status(400).json({
        error:
          bedroomsCheck.error ||
          bathroomsCheck.error ||
          toiletsCheck.error ||
          parkingCheck.error,
      });
      return;
    }

    const rawImages = Array.isArray(body.images) ? body.images : [];
    const safeImages = sanitizeListingImages(rawImages);
    const minCount = VALIDATION_CONFIG.media.propertyImage.minCount ?? 5;
    const maxCount = VALIDATION_CONFIG.media.propertyImage.maxCount;
    if (safeImages.length < minCount || safeImages.length > maxCount) {
      res.status(400).json({
        error: `Please upload between ${minCount} and ${maxCount} valid property photographs.`,
      });
      return;
    }

    const allowedCategories: PropertyCategory[] = ['apartments', 'shortlets', 'offices', 'shops'];
    const allowedDurations: ServerPropertyListing['duration'][] = ['per annum', 'per night', 'per month'];
    const allowedFurnishings: ServerPropertyListing['furnishing'][] = ['Furnished', 'Semi-Furnished', 'Unfurnished'];

    const nextCategory = allowedCategories.includes(body.category) ? body.category : null;
    if (body.category !== undefined && !nextCategory) {
      res.status(400).json({ error: 'Invalid property category.' });
      return;
    }
    const nextDuration = allowedDurations.includes(body.duration) ? body.duration : null;
    if (body.duration !== undefined && !nextDuration) {
      res.status(400).json({ error: 'Invalid rental duration.' });
      return;
    }
    const nextFurnishing = allowedFurnishings.includes(body.furnishing) ? body.furnishing : null;
    if (body.furnishing !== undefined && !nextFurnishing) {
      res.status(400).json({ error: 'Invalid furnishing status.' });
      return;
    }

    const created: ServerPropertyListing = {
      id: `prop-partner-${Date.now()}`,
      referenceId: `SYN-${String(body.state || 'LAG').slice(0, 3).toUpperCase()}-${Math.floor(5000 + Math.random() * 4000)}`,
      ownerId: user.id,
      title: titleCheck.cleanedText || String(body.title).trim(),
      category: nextCategory || 'apartments',
      propertyType: String(body.propertyType || 'Serviced Flat').slice(0, 60),
      description: descCheck.cleanedText || String(body.description).trim(),
      state: String(body.state || 'Lagos'),
      city: String(body.city || 'Lekki').slice(0, 80),
      neighbourhood: neighCheck.cleanedText || String(body.neighbourhood).trim().slice(0, 80),
      addressDescription: String(body.addressDescription || body.neighbourhood).trim().slice(0, 260),
      priceNaira: priceCheck.value,
      duration: nextDuration || 'per annum',
      availability: 'Available',
      verifiedBySyntonia: false,
      bedrooms: bedroomsCheck.value ?? 0,
      bathrooms: bathroomsCheck.value ?? 1,
      toilets: toiletsCheck.value ?? 1,
      parkingSpaces: parkingCheck.value ?? 0,
      furnishing: nextFurnishing || 'Unfurnished',
      electricityInfo: String(body.electricityInfo || 'Prepaid meter').slice(0, 120),
      waterSupply: String(body.waterSupply || 'Treated borehole').slice(0, 120),
      securityInfo: String(body.securityInfo || 'Gated estate security').slice(0, 120),
      facilities: Array.isArray(body.facilities) ? body.facilities.map((f: unknown) => String(f).slice(0, 50)).slice(0, 20) : ['Prepaid Meter', 'Gated Access'],
      images: safeImages,
      createdAt: new Date().toISOString().slice(0, 10),
      partnerRoleLabel: user.partnerRole || 'Landlord',
      approvalStatus: 'Pending Admin Review',
    };

    store.listings = [created, ...store.listings];
    addNotification({
      recipientId: 'admin',
      type: 'property',
      title: `New Partner Listing Pending Review · ${created.referenceId}`,
      description: `${created.title} in ${created.neighbourhood}, ${created.state}.`,
      linkTo: '/admin',
    });
    persistStore(store);
    res.status(201).json({ listing: created });
  });

  app.patch('/api/partner/listings/:id', requireApprovedPartner, (req, res) => {
    const authUser = (req as Request & { authUser: ServerUserRecord }).authUser;
    const id = req.params.id;
    const index = store.listings.findIndex((item) => item.id === id);
    if (index === -1) {
      res.status(404).json({ error: 'Listing not found.' });
      return;
    }
    const current = store.listings[index];
    if (current.ownerId !== authUser.id && authUser.accountType !== 'admin') {
      res.status(403).json({ error: 'Forbidden: You can only edit your own listings.' });
      return;
    }

    const patch = req.body || {};
    let nextTitle = current.title;
    if (patch.title !== undefined) {
      const titleCheck = validateTextRule('propertyTitle', String(patch.title));
      if (!titleCheck.valid) {
        res.status(400).json({ error: titleCheck.error });
        return;
      }
      nextTitle = titleCheck.cleanedText || String(patch.title).trim().slice(0, 180);
    }

    let nextNeighbourhood = current.neighbourhood;
    if (patch.neighbourhood !== undefined) {
      const neighCheck = validateTextRule('locationText', String(patch.neighbourhood));
      if (!neighCheck.valid) {
        res.status(400).json({ error: 'Enter a valid neighbourhood or estate name.' });
        return;
      }
      nextNeighbourhood = neighCheck.cleanedText || String(patch.neighbourhood).trim().slice(0, 80);
    }

    let nextDescription = current.description;
    if (patch.description !== undefined) {
      const descCheck = validateTextRule('propertyDescription', String(patch.description));
      if (!descCheck.valid) {
        res.status(400).json({ error: descCheck.error });
        return;
      }
      nextDescription = descCheck.cleanedText || String(patch.description).trim().slice(0, 3500);
    }

    let nextPrice = current.priceNaira;
    if (patch.priceNaira !== undefined) {
      const priceCheck = validateNumberRule('propertyPrice', patch.priceNaira);
      if (!priceCheck.valid || typeof priceCheck.value !== 'number') {
        res.status(400).json({ error: priceCheck.error });
        return;
      }
      nextPrice = priceCheck.value;
    }

    let nextBedrooms = current.bedrooms;
    if (patch.bedrooms !== undefined) {
      const bedCheck = validateNumberRule('bedrooms', patch.bedrooms);
      if (!bedCheck.valid || typeof bedCheck.value !== 'number') {
        res.status(400).json({ error: bedCheck.error });
        return;
      }
      nextBedrooms = bedCheck.value;
    }

    let nextBathrooms = current.bathrooms;
    if (patch.bathrooms !== undefined) {
      const bathCheck = validateNumberRule('bathrooms', patch.bathrooms);
      if (!bathCheck.valid || typeof bathCheck.value !== 'number') {
        res.status(400).json({ error: bathCheck.error });
        return;
      }
      nextBathrooms = bathCheck.value;
    }

    const allowedAvailability: ServerPropertyListing['availability'][] = ['Available', 'Rented', 'Unavailable'];
    let nextAvailability = current.availability;
    if (patch.availability !== undefined) {
      if (!allowedAvailability.includes(patch.availability)) {
        res.status(400).json({ error: 'Invalid property availability value.' });
        return;
      }
      nextAvailability = patch.availability;
    }

    const allowedFurnishings: ServerPropertyListing['furnishing'][] = ['Furnished', 'Semi-Furnished', 'Unfurnished'];
    let nextFurnishing = current.furnishing;
    if (patch.furnishing !== undefined) {
      if (!allowedFurnishings.includes(patch.furnishing)) {
        res.status(400).json({ error: 'Invalid furnishing status.' });
        return;
      }
      nextFurnishing = patch.furnishing;
    }

    let nextImages = current.images;
    if (Array.isArray(patch.images)) {
      const sanitizedPatchImages = sanitizeListingImages(patch.images);
      const minCount = VALIDATION_CONFIG.media.propertyImage.minCount ?? 5;
      const maxCount = VALIDATION_CONFIG.media.propertyImage.maxCount;
      if (sanitizedPatchImages.length < minCount || sanitizedPatchImages.length > maxCount) {
        res.status(400).json({
          error: `Please include between ${minCount} and ${maxCount} valid property photographs.`,
        });
        return;
      }
      nextImages = sanitizedPatchImages;
    }

    const updated: ServerPropertyListing = {
      ...current,
      title: nextTitle,
      neighbourhood: nextNeighbourhood,
      priceNaira: nextPrice,
      description: nextDescription,
      availability: nextAvailability,
      bedrooms: nextBedrooms,
      bathrooms: nextBathrooms,
      furnishing: nextFurnishing,
      images: nextImages,
    };

    store.listings[index] = updated;
    persistStore(store);
    res.json({ listing: updated });
  });

  app.delete('/api/partner/listings/:id', requireApprovedPartner, (req, res) => {
    const authUser = (req as Request & { authUser: ServerUserRecord }).authUser;
    const id = req.params.id;
    const found = store.listings.find((item) => item.id === id);
    if (!found) {
      res.status(404).json({ error: 'Listing not found.' });
      return;
    }
    if (found.ownerId !== authUser.id && authUser.accountType !== 'admin') {
      res.status(403).json({ error: 'Forbidden: You can only remove your own listings.' });
      return;
    }
    store.listings = store.listings.filter((item) => item.id !== id);
    persistStore(store);
    res.json({ ok: true, id });
  });

  app.get('/api/partner/property-requests', requireApprovedPartner, (req, res) => {
    const partner = (req as Request & { authUser: ServerUserRecord }).authUser;
    const openRequests = store.propertyRequests
      .filter((r) => r.status !== 'Cancelled' && r.status !== 'Closed')
      .map((r) => sanitizeRequestForPartner(r, partner))
      .sort((a, b) => {
        const am = a.matchPriority === 'Matched' ? 1 : 0;
        const bm = b.matchPriority === 'Matched' ? 1 : 0;
        if (bm !== am) return bm - am;
        return b.createdAt.localeCompare(a.createdAt);
      });

    res.json({ requests: openRequests });
  });

  app.post('/api/partner/property-requests/:id/respond', requireApprovedPartner, (req, res) => {
    const partner = (req as Request & { authUser: ServerUserRecord }).authUser;
    const reqRecord = store.propertyRequests.find((r) => r.id === req.params.id);
    if (!reqRecord) {
      res.status(404).json({ error: 'Property request not found.' });
      return;
    }
    if (reqRecord.status === 'Cancelled' || reqRecord.status === 'Closed') {
      res.status(400).json({ error: 'This property request is no longer active.' });
      return;
    }

    const body = req.body || {};
    const submissionMode =
      body.submissionMode === 'existing-listing' ? 'existing-listing' : 'new-property';

    let responseEntry: ServerPartnerRequestResponse;

    if (submissionMode === 'existing-listing') {
      const existingId = String(body.existingListingId || '').trim();
      const listing = store.listings.find((l) => l.id === existingId);
      if (!listing) {
        res.status(404).json({ error: 'Selected existing listing was not found.' });
        return;
      }
      if (listing.ownerId !== partner.id) {
        res.status(403).json({ error: 'Forbidden: You can only attach your own property listings.' });
        return;
      }
      const alreadyAttached = reqRecord.partnerResponses.some(
        (resp) => resp.partnerId === partner.id && resp.existingListingId === existingId
      );
      if (alreadyAttached) {
        res.status(409).json({
          error: 'You have already submitted this existing property listing for this request.',
        });
        return;
      }

      responseEntry = {
        id: `presp-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        requestId: reqRecord.id,
        partnerId: partner.id,
        partnerName: partner.fullName,
        partnerRole: partner.partnerRole || 'Landlord',
        submissionMode: 'existing-listing',
        existingListingId: listing.id,
        existingListingRef: listing.referenceId,
        propertyTitle: listing.title,
        propertyCategory: listing.category,
        state: listing.state,
        city: listing.city,
        neighbourhood: listing.neighbourhood,
        priceNaira: listing.priceNaira,
        duration: listing.duration,
        description: listing.description,
        notesToAdmin: String(body.notesToAdmin || '').trim() || undefined,
        images: listing.images.slice(0, 5),
        createdAt: new Date().toISOString().slice(0, 10),
      };
    } else {
      const propertyTitle = String(body.propertyTitle || '').trim();
      const neighbourhood = String(body.neighbourhood || '').trim();
      const state = String(body.state || partner.state || 'Lagos').trim();
      const city = String(body.city || partner.city || 'Lekki').trim();
      const priceNaira = Number(body.priceNaira || 0);
      const description = String(body.description || '').trim();
      const images = sanitizeListingImages(body.images);

      const titleCheck = validateTextRule('propertyTitle', propertyTitle);
      if (!titleCheck.valid) {
        res.status(400).json({ error: titleCheck.error });
        return;
      }
      const descCheck = validateTextRule('propertyDescription', description);
      if (!descCheck.valid) {
        res.status(400).json({ error: descCheck.error });
        return;
      }
      if (!neighbourhood) {
        res.status(400).json({ error: 'Neighbourhood is required.' });
        return;
      }
      const priceCheck = validateNumberRule('propertyPrice', priceNaira);
      if (!priceCheck.valid) {
        res.status(400).json({ error: priceCheck.error });
        return;
      }
      const minImages = VALIDATION_CONFIG.media.propertyImage.minCount ?? 5;
      const maxImages = VALIDATION_CONFIG.media.propertyImage.maxCount;
      if (images.length < minImages || images.length > maxImages) {
        res.status(400).json({
          error: `Please upload between ${minImages} and ${maxImages} valid property photographs.`,
        });
        return;
      }

      const allowedCategories: PropertyCategory[] = ['apartments', 'shortlets', 'offices', 'shops'];
      const allowedDurations: ServerPropertyListing['duration'][] = ['per annum', 'per night', 'per month'];
      const requestedCategory = body.propertyCategory ?? body.category;
      const safeCategory: PropertyCategory = allowedCategories.includes(requestedCategory)
        ? requestedCategory
        : 'apartments';
      const safeDuration: ServerPropertyListing['duration'] = allowedDurations.includes(body.duration)
        ? body.duration
        : 'per annum';

      responseEntry = {
        id: `presp-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        requestId: reqRecord.id,
        partnerId: partner.id,
        partnerName: partner.fullName,
        partnerRole: partner.partnerRole || 'Landlord',
        submissionMode: 'new-property',
        propertyTitle,
        propertyCategory: safeCategory,
        state,
        city,
        neighbourhood,
        priceNaira: priceCheck.value ?? priceNaira,
        duration: safeDuration,
        description,
        notesToAdmin: String(body.notesToAdmin || '').trim() || undefined,
        images,
        createdAt: new Date().toISOString().slice(0, 10),
      };
    }

    reqRecord.partnerResponses.unshift(responseEntry);
    if (reqRecord.status === 'New Request') {
      reqRecord.status = 'Sourcing in Progress';
    }
    reqRecord.updatedAt = new Date().toISOString().slice(0, 10);

    // Immediate notification to Syntonía Administration
    addNotification({
      recipientId: 'admin',
      type: 'partner_response',
      title: `Partner Response to Property Request (${reqRecord.referenceId})`,
      description: `${partner.fullName} submitted "${responseEntry.propertyTitle}" in ${responseEntry.neighbourhood}, ${responseEntry.state} (₦${responseEntry.priceNaira.toLocaleString()}).`,
      linkTo: `/admin?request=${encodeURIComponent(reqRecord.id)}`,
    });

    persistStore(store);
    res.status(201).json({
      response: responseEntry,
      message: 'Matching property submitted to Syntonía Administration.',
    });
  });

  // ---------------- ADVOCACY & ROOMMATES VALIDATED ENDPOINTS ----------------
  app.post('/api/advocacy/complaints', requireAuth, (req, res) => {
    const authUser = (req as Request & { authUser: ServerUserRecord }).authUser;
    const body = req.body || {};
    const allowedComplaintCategories = new Set([
      'Unresolved Maintenance',
      'Electricity Problems',
      'Water Supply Problems',
      'Security Concerns',
      'Landlord / Caretaker Dispute',
      'Agent / Property Manager Issue',
      'Unfair Treatment',
      'Property Condition Issues',
      'Unfulfilled Rental Agreement',
      'Other Tenancy Issue',
    ]);
    const category = allowedComplaintCategories.has(String(body.category || ''))
      ? String(body.category)
      : 'Unresolved Maintenance';
    const propCheck = validateTextRule('propertyReference', String(body.propertyReference || ''));
    if (!propCheck.valid) {
      res.status(400).json({ error: propCheck.error });
      return;
    }
    const descCheck = validateTextRule('complaintDescription', String(body.description || ''));
    if (!descCheck.valid) {
      res.status(400).json({ error: descCheck.error });
      return;
    }
    if (!String(body.dateOccurred || '').trim()) {
      res.status(400).json({ error: 'Select the date the issue occurred.' });
      return;
    }
    const sanitizeEvidenceUrl = (raw: unknown): string | undefined => {
      if (typeof raw !== 'string') return undefined;
      const val = raw.trim();
      if (!val || val.length > MAX_MEDIA_STRING_LENGTH || val.includes('..')) return undefined;
      if (/^\/api\/advocacy\/evidence\/[a-z0-9_.-]+$/i.test(val)) return val;
      return sanitizeImageUrl(val) || sanitizeVideoUrl(val);
    };
    const attachments = Array.isArray(body.attachments)
      ? body.attachments
          .slice(0, VALIDATION_CONFIG.media.advocacyEvidence.maxCount)
          .filter((item: unknown): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
          .map((item: Record<string, unknown>) => {
            const safeKind =
              item.kind === 'video' || item.kind === 'document' ? item.kind : 'image';
            return {
              name: String(item.name || 'Evidence file').trim().slice(0, 140),
              kind: safeKind,
              previewUrl: sanitizeEvidenceUrl(item.previewUrl),
              thumbnailUrl: sanitizeImageUrl(item.thumbnailUrl),
              mimeType: typeof item.mimeType === 'string' ? item.mimeType.slice(0, 80) : undefined,
              sizeBytes:
                typeof item.sizeBytes === 'number' && Number.isFinite(item.sizeBytes)
                  ? Math.max(0, Math.round(item.sizeBytes))
                  : undefined,
            };
          })
      : [];

    res.status(201).json({
      ok: true,
      complaint: {
        id: `comp-${Date.now()}`,
        referenceId: `SYN-ADV-${Math.floor(1000 + Math.random() * 9000)}`,
        userId: authUser.id,
        category,
        propertyReference: propCheck.cleanedText,
        description: descCheck.cleanedText,
        dateOccurred: String(body.dateOccurred).slice(0, 32),
        attachments,
      },
    });
  });

  app.post('/api/roommates', requireAuth, (req, res) => {
    const body = req.body || {};
    const ageCheck = validateNumberRule('roommateAge', body.age);
    if (!ageCheck.valid) {
      res.status(400).json({ error: ageCheck.error });
      return;
    }
    const minBudget = validateNumberRule('budget', body.budgetMinNaira, { customLabel: 'Minimum budget' });
    const maxBudget = validateNumberRule('budget', body.budgetMaxNaira, { customLabel: 'Maximum budget' });
    if (!minBudget.valid) {
      res.status(400).json({ error: minBudget.error });
      return;
    }
    if (!maxBudget.valid) {
      res.status(400).json({ error: maxBudget.error });
      return;
    }
    if ((minBudget.value ?? 0) > (maxBudget.value ?? 0)) {
      res.status(400).json({ error: 'Minimum budget cannot exceed maximum budget.' });
      return;
    }
    const sharingCheck = validateNumberRule('sharingCount', body.sharingCount ?? 1);
    if (!sharingCheck.valid) {
      res.status(400).json({ error: sharingCheck.error });
      return;
    }
    const bioCheck = validateTextRule('roommateDescription', String(body.bio || ''));
    if (!bioCheck.valid) {
      res.status(400).json({ error: bioCheck.error });
      return;
    }
    res.status(201).json({ ok: true });
  });

  // ---------------- ADMIN DASHBOARD ----------------
  app.get('/api/admin/property-requests', requireAdmin, (_req, res) => {
    const requests = [...store.propertyRequests]
      .sort((a, b) => b.createdTimestamp - a.createdTimestamp)
      .map((r) => ({
        ...r,
        notifiedPartnerCount: r.notifiedPartnerIds.length,
        failedPartnerCount: r.failedPartnerIds.length,
        partnerResponsesCount: r.partnerResponses.length,
      }));
    res.json({ requests });
  });

  app.patch('/api/admin/property-requests/:id', requireAdmin, (req, res) => {
    const adminUser = (req as Request & { authUser: ServerUserRecord }).authUser;
    const reqRecord = store.propertyRequests.find((r) => r.id === req.params.id);
    if (!reqRecord) {
      res.status(404).json({ error: 'Property request not found.' });
      return;
    }

    const body = req.body || {};
    const allowedStatuses: PropertyRequestStatus[] = [
      'New Request',
      'Sourcing in Progress',
      'Property Found',
      'Contacted',
      'Fulfilled',
      'Closed',
    ];
    const nextStatus: PropertyRequestStatus = allowedStatuses.includes(body.status)
      ? body.status
      : reqRecord.status;
    const adminMessage = String(body.message || '').trim();
    const forwardResponseId = String(body.forwardResponseId || '').trim();

    let forwardedResp: ServerPartnerRequestResponse | undefined;
    if (forwardResponseId) {
      forwardedResp = reqRecord.partnerResponses.find((r) => r.id === forwardResponseId);
      if (forwardedResp) {
        forwardedResp.forwardedToRequester = true;
      }
    }

    reqRecord.status = nextStatus;
    reqRecord.updatedAt = new Date().toISOString().slice(0, 10);

    const statusUpdateMessage =
      adminMessage ||
      (forwardedResp
        ? `Syntonía Admin matched your request with "${forwardedResp.propertyTitle}" in ${forwardedResp.neighbourhood}, ${forwardedResp.state}.`
        : `Request status updated to ${nextStatus}.`);

    reqRecord.updates.unshift({
      id: `upd-${Date.now()}`,
      date: 'Just now',
      authorLabel: adminUser.fullName,
      message: statusUpdateMessage,
      statusSnapshot: nextStatus,
      forwardedListingTitle: forwardedResp?.propertyTitle,
      forwardedListingRef: forwardedResp?.existingListingRef,
      forwardedListingPriceNaira: forwardedResp?.priceNaira,
      forwardedListingLocation: forwardedResp
        ? `${forwardedResp.neighbourhood}, ${forwardedResp.state}`
        : undefined,
    });

    // Notify requester of admin update or matched property
    addNotification({
      recipientId: reqRecord.requesterId,
      type: 'request_update',
      title: `Property Request ${reqRecord.referenceId}: ${nextStatus}`,
      description: statusUpdateMessage.slice(0, 140),
      linkTo: '/my-requests',
    });

    persistStore(store);
    res.json({
      request: {
        ...reqRecord,
        notifiedPartnerCount: reqRecord.notifiedPartnerIds.length,
        failedPartnerCount: reqRecord.failedPartnerIds.length,
        partnerResponsesCount: reqRecord.partnerResponses.length,
      },
    });
  });

  app.post('/api/admin/property-requests/:id/retry-notifications', requireAdmin, (req, res) => {
    const reqRecord = store.propertyRequests.find((r) => r.id === req.params.id);
    if (!reqRecord) {
      res.status(404).json({ error: 'Property request not found.' });
      return;
    }
    const result = dispatchPropertyRequestNotifications(reqRecord);
    persistStore(store);
    res.json({
      ok: true,
      notifiedPartnerCount: result.notifiedCount,
      failedPartnerCount: result.failedCount,
    });
  });

  app.get('/api/admin/listings', requireAdmin, (_req, res) => {
    res.json({ listings: store.listings });
  });

  app.patch('/api/admin/listings/:id/approve', requireAdmin, (req, res) => {
    const listing = store.listings.find((l) => l.id === req.params.id);
    if (!listing) {
      res.status(404).json({ error: 'Listing not found.' });
      return;
    }
    listing.approvalStatus = req.body?.approvalStatus === 'Pending Admin Review' ? 'Pending Admin Review' : 'Approved';
    if (listing.approvalStatus === 'Approved') {
      listing.verifiedBySyntonia = true;
    }
    persistStore(store);
    res.json({ listing });
  });

  // ---------------- NOTIFICATIONS ----------------
  app.get('/api/notifications', requireAuth, (req, res) => {
    const authUser = (req as Request & { authUser: ServerUserRecord }).authUser;
    const isAdmin = authUser.accountType === 'admin';
    const items = store.notifications
      .filter((n) => n.recipientId === authUser.id || (isAdmin && n.recipientId === 'admin'))
      .sort((a, b) => b.createdTimestamp - a.createdTimestamp)
      .map((n) => ({
        id: n.id,
        type: n.type,
        title: n.title,
        description: n.description,
        timestamp: n.timestamp,
        isRead: n.isRead,
        linkTo: n.linkTo,
      }));
    res.json({ notifications: items });
  });

  app.patch('/api/notifications/:id/read', requireAuth, (req, res) => {
    const authUser = (req as Request & { authUser: ServerUserRecord }).authUser;
    const isAdmin = authUser.accountType === 'admin';
    const notif = store.notifications.find(
      (n) =>
        n.id === req.params.id &&
        (n.recipientId === authUser.id || (isAdmin && n.recipientId === 'admin'))
    );
    if (!notif) {
      res.status(404).json({ error: 'Notification not found.' });
      return;
    }
    notif.isRead = true;
    persistStore(store);
    res.json({ ok: true });
  });

  app.post('/api/notifications/read-all', requireAuth, (req, res) => {
    const authUser = (req as Request & { authUser: ServerUserRecord }).authUser;
    const isAdmin = authUser.accountType === 'admin';
    for (const notif of store.notifications) {
      if (notif.recipientId === authUser.id || (isAdmin && notif.recipientId === 'admin')) {
        notif.isRead = true;
      }
    }
    persistStore(store);
    res.json({ ok: true });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`Syntonía server running on http://0.0.0.0:${port}`);
  });
}

startServer();
