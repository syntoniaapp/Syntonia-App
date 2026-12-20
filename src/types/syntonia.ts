export type PropertyCategory = 'apartments' | 'shortlets' | 'offices' | 'shops';

export type PropertyAvailability = 'Available' | 'Rented' | 'Unavailable';

export type RentalDuration = 'per annum' | 'per night' | 'per month';

export type FurnishingStatus = 'Furnished' | 'Semi-Furnished' | 'Unfurnished';

export type PropertyApprovalStatus =
  | 'Approved'
  | 'Pending Admin Review'
  | 'Rejected'
  | 'Suspended';

export interface PropertyCategoryOption {
  slug: PropertyCategory;
  label: string;
  defaultDuration: RentalDuration;
}

export interface PropertyGalleryItem {
  id: string;
  url?: string;
  svgVariant?: 'floorplan' | 'neighborhood' | 'utilities';
  caption: string;
}

export interface PropertyListing {
  id: string;
  referenceId: string;
  title: string;
  category: PropertyCategory;
  propertyType: string;
  description: string;
  state: string;
  city: string;
  neighbourhood: string;
  addressDescription: string;
  priceNaira: number;
  duration: RentalDuration;
  availability: PropertyAvailability;
  verifiedBySyntonia: boolean;
  bedrooms: number;
  bathrooms: number;
  toilets: number;
  parkingSpaces: number;
  furnishing: FurnishingStatus;
  electricityInfo: string;
  waterSupply: string;
  securityInfo: string;
  facilities: string[];
  additionalInfo?: string;
  images: PropertyGalleryItem[];
  featured?: boolean;
  createdAt: string;
  partnerRoleLabel: 'Landlord' | 'Direct Caretaker' | 'Direct Agent';
  approvalStatus: PropertyApprovalStatus;
}

export type CommunityFeedTab = 'for-you' | 'trending' | 'nigeria' | 'campus';

export type CommunityCategory =
  | 'All'
  | 'Education'
  | 'Opportunities'
  | 'Entertainment'
  | 'Technology'
  | 'Business'
  | 'News & Gists'
  | 'Housing';

export interface CommentReply {
  id: string;
  authorName: string;
  authorHandle: string;
  authorInitials: string;
  isOfficial?: boolean;
  content: string;
  mediaImage?: string;
  createdAt: string;
  likes: number;
  isLiked?: boolean;
}

export interface PostComment {
  id: string;
  authorName: string;
  authorHandle: string;
  authorInitials: string;
  isOfficial?: boolean;
  content: string;
  mediaImage?: string;
  createdAt: string;
  likes?: number;
  isLiked?: boolean;
  replies?: CommentReply[];
}

export interface SocialPost {
  id: string;
  authorId: string;
  authorName: string;
  authorHandle: string;
  authorInitials: string;
  authorAvatarUrl?: string;
  authorRole?: string;
  authorState: string;
  authorPulse: number;
  isOfficial?: boolean;
  authorResolvable?: boolean;
  category: Exclude<CommunityCategory, 'All'>;
  feedScope: CommunityFeedTab[];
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
  likes: number;
  reposts: number;
  shares: number;
  comments: PostComment[];
  isLiked?: boolean;
  isReposted?: boolean;
  isBookmarked?: boolean;
  isFollowingAuthor?: boolean;
}

export interface ScheduledPost {
  id: string;
  content: string;
  category: Exclude<CommunityCategory, 'All'>;
  hashtags: string[];
  mediaImage?: string;
  mediaImages?: string[];
  mediaVideoUrl?: string;
  mediaVideoName?: string;
  mediaVideoThumbnail?: string;
  scheduledFor: string;
}

export interface FeaturedSpaceAd {
  id: string;
  businessName: string;
  businessCategory: string;
  headline: string;
  description: string;
  ctaLabel: string;
  imageUrl: string;
  location: string;
  hours: string;
  highlight: string;
}

export interface OpportunityItem {
  id: string;
  title: string;
  category:
    | 'Job'
    | 'Scholarship'
    | 'Internship'
    | 'Grant'
    | 'Business Opportunity'
    | 'Startup Funding'
    | 'Event'
    | 'Educational Programme'
    | 'Community Announcement'
    | 'Remote Work';
  locationScope: 'Lagos' | 'Ogun State' | 'Abuja' | 'Nationwide' | 'International';
  organization: string;
  deadline: string;
  publishedAt?: string;
  eligibility?: string;
  summary: string;
}

export interface TrendingTopic {
  id: string;
  headline: string;
  tag: string;
  category: string;
  uniqueParticipants: number;
  summary: string;
  thumbnail: string;
}

export interface SuggestedAccount {
  id: string;
  name: string;
  handle: string;
  initials: string;
  bio: string;
  state: string;
  pulse: number;
  isOfficial?: boolean;
  isFollowing?: boolean;
  categoryLabel?: string;
  interests?: string[];
  avatarUrl?: string;
}

export interface PulseHistoryEntry {
  id: string;
  action: string;
  category: string;
  deltaLabel: string;
  direction: 'increase' | 'adjustment' | 'pending';
  date: string;
  note: string;
}

export interface RoommateProfile {
  id: string;
  userId?: string;
  name: string;
  handle: string;
  initials: string;
  age: number;
  gender: 'Male' | 'Female';
  status: 'Student' | 'Working Professional';
  occupationOrSchool: string;
  state: string;
  preferredLocation: string;
  preferredAccommodationType: string;
  hasAccommodation: boolean;
  budgetMinNaira: number;
  budgetMaxNaira: number;
  sharingCount: number;
  preferredAgeRange: string;
  genderPreference: 'Male Only' | 'Female Only' | 'Any Gender';
  cleanliness: 'Very Tidy' | 'Moderate' | 'Flexible';
  smoking: 'Non-Smoker' | 'Outdoor Only' | 'No Preference';
  sleepingHabits: 'Early Bird' | 'Night Owl' | 'Flexible';
  schedule: string;
  lifestyleTags: string[];
  bio: string;
  expectations: string;
  compatibilityScore: number;
  pulseScore: number;
  isActive: boolean;
  interestSent?: boolean;
}

export type ComplaintStatus = 'Submitted' | 'Under Review' | 'In Progress' | 'Resolved';

export type ComplaintCategory =
  | 'Unresolved Maintenance'
  | 'Electricity Problems'
  | 'Water Supply Problems'
  | 'Security Concerns'
  | 'Landlord / Caretaker Dispute'
  | 'Agent / Property Manager Issue'
  | 'Unfair Treatment'
  | 'Property Condition Issues'
  | 'Unfulfilled Rental Agreement'
  | 'Other Tenancy Issue';

export interface AdvocacyAttachment {
  name: string;
  kind: 'image' | 'video' | 'document';
  previewUrl?: string;
  thumbnailUrl?: string;
  mimeType?: string;
  sizeBytes?: number;
  storagePath?: string;
}

export interface AdvocacyComplaint {
  id: string;
  referenceId: string;
  category: ComplaintCategory;
  propertyReference: string;
  description: string;
  dateOccurred: string;
  submittedAt: string;
  status: ComplaintStatus;
  assignedOfficer: string;
  estimatedResponse: string;
  attachments?: AdvocacyAttachment[];
  actionsLog: { date: string; note: string }[];
}

export type PartnerRole = 'Landlord' | 'Direct Caretaker' | 'Direct Agent';

export type PartnerVerificationStatus =
  | 'Not Applied'
  | 'Pending Review'
  | 'Under Verification'
  | 'Approved'
  | 'Rejected';

export type AccountType = 'tenant' | 'partner' | 'admin';

export interface PartnerRentalRecord {
  id: string;
  tenantName: string;
  propertyRef: string;
  propertyTitle: string;
  amountNaira: number;
  dueDate: string;
  status: 'Settled via Syntonía' | 'Awaiting Remittance' | 'Overdue';
  receiptNo: string;
}

export interface PartnerEnquiry {
  id: string;
  propertyRef: string;
  propertyTitle: string;
  prospectName: string;
  channel: 'Syntonía WhatsApp Desk';
  status: 'Inspection Scheduled' | 'Availability Confirmed' | 'Awaiting Response';
  receivedAt: string;
}

export interface PartnerMaintenanceItem {
  id: string;
  propertyRef: string;
  propertyTitle: string;
  issue: string;
  reportedBy: string;
  priority: 'Standard' | 'Urgent';
  status: 'Open' | 'Technician Assigned' | 'Completed';
}

export interface ChatMessage {
  id: string;
  sender: 'me' | 'them';
  text: string;
  timestamp: string;
}

export interface ConversationThread {
  id: string;
  targetUserId?: string;
  participantName: string;
  participantHandle: string;
  participantInitials: string;
  participantAvatarUrl?: string;
  contextLabel: string;
  unreadCount: number;
  lastTimestamp: string;
  messages: ChatMessage[];
}

export interface AppNotification {
  id: string;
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
    | 'request_update'
    | 'partner_application'
    | 'pulse'
    | 'advertising';
  title: string;
  description: string;
  timestamp: string;
  isRead: boolean;
  linkTo: string;
}

export type OnboardingStep = 'dob' | 'username' | 'avatar' | 'interests' | 'community' | 'completed';

export type AuthProviderType = 'email' | 'google';

export interface UserProfileData {
  id?: string;
  fullName: string;
  username: string;
  email: string;
  phone?: string;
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
  accountType?: AccountType;
  accountStatus?: 'active' | 'suspended' | 'banned';
  suspendedUntil?: string | null;
  isOfficial?: boolean;
  avatarUrl?: string;
  interests?: string[];
  ageVerified?: boolean;
  onboardingCompleted?: boolean;
  onboardingStep?: OnboardingStep;
  authProvider?: AuthProviderType;
}

export interface PublicUserSummary {
  id: string;
  fullName: string;
  username: string;
  initials: string;
  avatarUrl?: string;
  bio: string;
  state: string;
  city: string;
  pulseScore: number;
  isOfficial?: boolean;
  followersCount: number;
  followingCount: number;
  isFollowing: boolean;
  isSelf: boolean;
}

export interface PublicUserProfile extends PublicUserSummary {
  joinedDate: string;
  roommateSearchActive: boolean;
  showLikedPostsPublicly: boolean;
  postsCount: number;
  posts: SocialPost[];
  replies: {
    id: string;
    postId: string;
    postAuthorName: string;
    postAuthorHandle: string;
    postExcerpt: string;
    content: string;
    createdAt: string;
  }[];
  mediaPosts: SocialPost[];
  likedPosts: SocialPost[];
}

export type PropertyRequestType = 'Apartment' | 'Shortlet' | 'Office' | 'Shop' | 'Other';

export type PropertyRequestCurrency = 'NGN' | 'USD' | 'GBP';

export type PropertyRequestPeriod = 'yearly' | 'monthly' | 'daily' | 'other';

export type PropertyRequestStatus =
  | 'New Request'
  | 'Sourcing in Progress'
  | 'Property Found'
  | 'Contacted'
  | 'Fulfilled'
  | 'Closed'
  | 'Cancelled';

export type PreferredContactMethod =
  | 'Through my Syntonía account'
  | 'Phone call'
  | 'WhatsApp';

export interface PropertyRequestSpecifications {
  // Residential (Apartment / Other)
  bedrooms?: number;
  bathrooms?: number;
  furnishing?: 'Any' | FurnishingStatus;
  parkingRequirement?: 'Any' | 'Required' | 'Optional';
  // Commercial (Office / Shop)
  preferredSize?: string;
  locationRequirements?: string;
  otherSpecs?: string;
  // Shortlet
  checkInDate?: string;
  checkOutDate?: string;
  guestsCount?: number;
  stayPreferences?: string;
  // Shared
  facilities?: string[];
}

export interface PartnerRequestResponse {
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
  duration: RentalDuration;
  description: string;
  notesToAdmin?: string;
  images: PropertyGalleryItem[];
  forwardedToRequester?: boolean;
  createdAt: string;
}

export interface PropertyRequestUpdateEntry {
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

export interface PropertyRequestRecord {
  id: string;
  referenceId: string;
  requesterId: string;
  requesterName: string;
  requesterUsername: string;
  // Private fields omitted on partner-facing responses
  requesterEmail?: string;
  requesterPhone?: string;
  preferredContactMethod?: PreferredContactMethod;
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
  status: PropertyRequestStatus;
  createdAt: string;
  updatedAt: string;
  matchPriority?: 'Matched' | 'General';
  partnerResponsesCount?: number;
  partnerResponses?: PartnerRequestResponse[];
  updates?: PropertyRequestUpdateEntry[];
  notifiedPartnerCount?: number;
  failedPartnerCount?: number;
}
