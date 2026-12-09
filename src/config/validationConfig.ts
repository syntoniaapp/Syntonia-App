export type TextRuleKey =
  | 'fullName'
  | 'profileBio'
  | 'propertyTitle'
  | 'propertyDescription'
  | 'socialPost'
  | 'comment'
  | 'complaintDescription'
  | 'roommateDescription'
  | 'roommateExpectations'
  | 'propertyRequestRequirements'
  | 'partnerRelationshipExplanation'
  | 'chatMessage'
  | 'propertyReference'
  | 'locationText'
  | 'addressDescription'
  | 'partnerNotes';

export type NumberRuleKey =
  | 'propertyPrice'
  | 'budget'
  | 'bedrooms'
  | 'bathrooms'
  | 'toilets'
  | 'parkingSpaces'
  | 'guestsCount'
  | 'roommateAge'
  | 'sharingCount';

export type MediaKindKey =
  | 'property-image'
  | 'social-image'
  | 'social-video'
  | 'comment-image'
  | 'avatar-image'
  | 'advocacy-evidence'
  | 'partner-verification-doc';

export interface TextValidationRule {
  label: string;
  minWords?: number;
  maxWords?: number;
  minChars?: number;
  maxChars: number;
  required?: boolean;
  minUniqueRatio?: number;
}

export interface NumberValidationRule {
  label: string;
  min: number;
  max: number;
  integer?: boolean;
  mustBePositive?: boolean;
}

export interface ImageValidationRule {
  kind: MediaKindKey;
  label: string;
  minCount?: number;
  maxCount: number;
  maxBytes: number;
  allowedMimeTypes: readonly string[];
  allowedExtensions: readonly string[];
  minShortSide: number;
  recommendedShortSide?: number;
  maxOutputSide?: number;
  minAspectRatio?: number;
  maxAspectRatio?: number;
  supabaseBucket: string;
}

export interface VideoValidationRule {
  kind: MediaKindKey;
  label: string;
  maxCount: number;
  maxBytes: number;
  allowedMimeTypes: readonly string[];
  allowedExtensions: readonly string[];
  maxDurationSec: number;
  supabaseBucket: string;
}

export const VALIDATION_CONFIG = {
  text: {
    fullName: {
      label: 'Full name',
      minWords: 2,
      maxWords: 8,
      minChars: 4,
      maxChars: 120,
      required: true,
    },
    profileBio: {
      label: 'Bio',
      minWords: 3,
      maxWords: 80,
      maxChars: 500,
      required: false,
    },
    propertyTitle: {
      label: 'Property title',
      minWords: 5,
      maxWords: 28,
      minChars: 15,
      maxChars: 180,
      required: true,
    },
    propertyDescription: {
      label: 'Property description',
      minWords: 30,
      maxWords: 450,
      minChars: 120,
      maxChars: 3500,
      required: true,
    },
    socialPost: {
      label: 'Post',
      minWords: 10,
      maxWords: 400,
      minChars: 25,
      maxChars: 3000,
      required: true,
    },
    comment: {
      label: 'Comment',
      minWords: 3,
      maxWords: 150,
      minChars: 6,
      maxChars: 1200,
      required: true,
    },
    complaintDescription: {
      label: 'Complaint description',
      minWords: 20,
      maxWords: 500,
      minChars: 75,
      maxChars: 4000,
      required: true,
    },
    roommateDescription: {
      label: 'About you',
      minWords: 20,
      maxWords: 350,
      minChars: 70,
      maxChars: 2500,
      required: true,
    },
    roommateExpectations: {
      label: 'Roommate expectations',
      minWords: 5,
      maxWords: 200,
      maxChars: 1200,
      required: false,
    },
    propertyRequestRequirements: {
      label: 'Additional requirements',
      minWords: 5,
      maxWords: 250,
      maxChars: 2000,
      required: false,
    },
    partnerRelationshipExplanation: {
      label: 'Property relationship explanation',
      minWords: 10,
      maxWords: 250,
      minChars: 35,
      maxChars: 2000,
      required: true,
    },
    chatMessage: {
      label: 'Message',
      minWords: 1,
      maxWords: 350,
      minChars: 1,
      maxChars: 2000,
      required: true,
    },
    propertyReference: {
      label: 'Property address or reference',
      minChars: 3,
      maxChars: 160,
      required: true,
    },
    locationText: {
      label: 'Location',
      minChars: 2,
      maxChars: 120,
      required: true,
    },
    addressDescription: {
      label: 'Address description',
      minWords: 3,
      maxWords: 45,
      minChars: 8,
      maxChars: 260,
      required: true,
    },
    partnerNotes: {
      label: 'Notes',
      minWords: 3,
      maxWords: 250,
      maxChars: 2000,
      required: false,
    },
  } satisfies Record<TextRuleKey, TextValidationRule>,

  numbers: {
    propertyPrice: {
      label: 'Price',
      min: 1000,
      max: 5_000_000_000,
      integer: true,
      mustBePositive: true,
    },
    budget: {
      label: 'Budget',
      min: 1000,
      max: 5_000_000_000,
      integer: true,
      mustBePositive: true,
    },
    bedrooms: {
      label: 'Bedrooms',
      min: 0,
      max: 50,
      integer: true,
    },
    bathrooms: {
      label: 'Bathrooms',
      min: 0,
      max: 50,
      integer: true,
    },
    toilets: {
      label: 'Toilets',
      min: 0,
      max: 50,
      integer: true,
    },
    parkingSpaces: {
      label: 'Parking spaces',
      min: 0,
      max: 100,
      integer: true,
    },
    guestsCount: {
      label: 'Guests',
      min: 1,
      max: 50,
      integer: true,
      mustBePositive: true,
    },
    roommateAge: {
      label: 'Age',
      min: 18,
      max: 99,
      integer: true,
      mustBePositive: true,
    },
    sharingCount: {
      label: 'People sharing',
      min: 1,
      max: 10,
      integer: true,
      mustBePositive: true,
    },
  } satisfies Record<NumberRuleKey, NumberValidationRule>,

  account: {
    usernameMinChars: 3,
    usernameMaxChars: 24,
    usernameRegex: /^[a-z0-9_]+$/,
    passwordMinChars: 8,
    passwordMaxChars: 128,
    minAgeYears: 18,
    emailRegex: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
    phoneInputRegex: /^\+?[0-9\s()-]{10,18}$/,
    nigerianLocalPhoneRegex: /^0[789][01]\d{8}$/,
    nigerianIntlPhoneRegex: /^234[789][01]\d{8}$/,
    minPhoneDigits: 10,
    maxPhoneDigits: 15,
    reservedUsernames: [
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
    ] as readonly string[],
  },

  media: {
    propertyImage: {
      kind: 'property-image',
      label: 'Property photo',
      minCount: 5,
      maxCount: 10,
      maxBytes: 10 * 1024 * 1024,
      allowedMimeTypes: ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'],
      allowedExtensions: ['.jpg', '.jpeg', '.png', '.webp'],
      minShortSide: 720,
      recommendedShortSide: 1080,
      maxOutputSide: 2400,
      minAspectRatio: 0.35,
      maxAspectRatio: 3.2,
      supabaseBucket: 'property-images',
    } satisfies ImageValidationRule,

    socialImage: {
      kind: 'social-image',
      label: 'Post image',
      maxCount: 4,
      maxBytes: 10 * 1024 * 1024,
      allowedMimeTypes: ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'],
      allowedExtensions: ['.jpg', '.jpeg', '.png', '.webp'],
      minShortSide: 320,
      maxOutputSide: 2048,
      minAspectRatio: 0.25,
      maxAspectRatio: 4.0,
      supabaseBucket: 'social-media',
    } satisfies ImageValidationRule,

    socialVideo: {
      kind: 'social-video',
      label: 'Post video',
      maxCount: 1,
      maxBytes: 100 * 1024 * 1024,
      allowedMimeTypes: ['video/mp4', 'video/webm'],
      allowedExtensions: ['.mp4', '.webm'],
      maxDurationSec: 300,
      supabaseBucket: 'social-videos',
    } satisfies VideoValidationRule,

    commentImage: {
      kind: 'comment-image',
      label: 'Comment image',
      maxCount: 1,
      maxBytes: 10 * 1024 * 1024,
      allowedMimeTypes: ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'],
      allowedExtensions: ['.jpg', '.jpeg', '.png', '.webp'],
      minShortSide: 200,
      maxOutputSide: 1600,
      minAspectRatio: 0.25,
      maxAspectRatio: 4.0,
      supabaseBucket: 'social-media',
    } satisfies ImageValidationRule,

    avatarImage: {
      kind: 'avatar-image',
      label: 'Profile photo',
      maxCount: 1,
      maxBytes: 8 * 1024 * 1024,
      allowedMimeTypes: ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif'],
      allowedExtensions: ['.jpg', '.jpeg', '.png', '.webp', '.gif'],
      minShortSide: 120,
      maxOutputSide: 1024,
      supabaseBucket: 'avatars',
    } satisfies ImageValidationRule,

    advocacyEvidence: {
      kind: 'advocacy-evidence' as MediaKindKey,
      maxCount: 6,
      maxImageBytes: 10 * 1024 * 1024,
      maxVideoBytes: 100 * 1024 * 1024,
      maxDocumentBytes: 10 * 1024 * 1024,
      allowedImageMimeTypes: ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'] as readonly string[],
      allowedVideoMimeTypes: ['video/mp4', 'video/webm'] as readonly string[],
      allowedDocumentMimeTypes: ['application/pdf'] as readonly string[],
      supabaseBucket: 'advocacy-evidence',
    },

    partnerVerificationDoc: {
      kind: 'partner-verification-doc' as MediaKindKey,
      label: 'Verification document',
      maxCount: 2,
      maxBytes: 10 * 1024 * 1024,
      allowedMimeTypes: [
        'image/jpeg',
        'image/jpg',
        'image/png',
        'image/webp',
        'application/pdf',
      ] as readonly string[],
      allowedExtensions: ['.jpg', '.jpeg', '.png', '.webp', '.pdf'] as readonly string[],
      supabaseBucket: 'partner-verification-docs',
    },
  },
} as const;
