import { MediaKindKey, VALIDATION_CONFIG } from '../config/validationConfig.ts';
import { isSupabaseConfigured } from '../lib/supabase.ts';

export interface SupabaseBucketPolicy {
  bucket: string;
  publicRead: boolean;
  maxFileSizeBytes: number;
  allowedMimeTypes: readonly string[];
  ownerScopedPathTemplate: string;
}

export const SUPABASE_MEDIA_BUCKETS: Record<string, SupabaseBucketPolicy> = {
  propertyImages: {
    bucket: VALIDATION_CONFIG.media.propertyImage.supabaseBucket,
    publicRead: true,
    maxFileSizeBytes: VALIDATION_CONFIG.media.propertyImage.maxBytes,
    allowedMimeTypes: VALIDATION_CONFIG.media.propertyImage.allowedMimeTypes,
    ownerScopedPathTemplate: '{userId}/properties/{timestamp}-{uuid}.{ext}',
  },
  socialMedia: {
    bucket: VALIDATION_CONFIG.media.socialImage.supabaseBucket,
    publicRead: true,
    maxFileSizeBytes: VALIDATION_CONFIG.media.socialImage.maxBytes,
    allowedMimeTypes: VALIDATION_CONFIG.media.socialImage.allowedMimeTypes,
    ownerScopedPathTemplate: '{userId}/posts/{timestamp}-{uuid}.{ext}',
  },
  socialVideos: {
    bucket: VALIDATION_CONFIG.media.socialVideo.supabaseBucket,
    publicRead: true,
    maxFileSizeBytes: VALIDATION_CONFIG.media.socialVideo.maxBytes,
    allowedMimeTypes: VALIDATION_CONFIG.media.socialVideo.allowedMimeTypes,
    ownerScopedPathTemplate: '{userId}/videos/{timestamp}-{uuid}.{ext}',
  },
  avatars: {
    bucket: VALIDATION_CONFIG.media.avatarImage.supabaseBucket,
    publicRead: true,
    maxFileSizeBytes: VALIDATION_CONFIG.media.avatarImage.maxBytes,
    allowedMimeTypes: VALIDATION_CONFIG.media.avatarImage.allowedMimeTypes,
    ownerScopedPathTemplate: '{userId}/avatar/{timestamp}-{uuid}.{ext}',
  },
  advocacyEvidence: {
    bucket: VALIDATION_CONFIG.media.advocacyEvidence.supabaseBucket,
    publicRead: false,
    maxFileSizeBytes: VALIDATION_CONFIG.media.advocacyEvidence.maxVideoBytes,
    allowedMimeTypes: [
      ...VALIDATION_CONFIG.media.advocacyEvidence.allowedImageMimeTypes,
      ...VALIDATION_CONFIG.media.advocacyEvidence.allowedVideoMimeTypes,
      ...VALIDATION_CONFIG.media.advocacyEvidence.allowedDocumentMimeTypes,
    ],
    ownerScopedPathTemplate: '{userId}/advocacy/{timestamp}-{uuid}.{ext}',
  },
  partnerVerificationDocs: {
    bucket: VALIDATION_CONFIG.media.partnerVerificationDoc.supabaseBucket,
    publicRead: false,
    maxFileSizeBytes: VALIDATION_CONFIG.media.partnerVerificationDoc.maxBytes,
    allowedMimeTypes: VALIDATION_CONFIG.media.partnerVerificationDoc.allowedMimeTypes,
    ownerScopedPathTemplate: '{userId}/kyc/{timestamp}-{uuid}.{ext}',
  },
};

export function isSupabaseMediaConfigured(): boolean {
  return isSupabaseConfigured();
}

export function getBucketForMediaKind(kind: MediaKindKey): SupabaseBucketPolicy {
  switch (kind) {
    case 'property-image':
      return SUPABASE_MEDIA_BUCKETS.propertyImages;
    case 'social-video':
      return SUPABASE_MEDIA_BUCKETS.socialVideos;
    case 'avatar-image':
      return SUPABASE_MEDIA_BUCKETS.avatars;
    case 'advocacy-evidence':
      return SUPABASE_MEDIA_BUCKETS.advocacyEvidence;
    case 'partner-verification-doc':
      return SUPABASE_MEDIA_BUCKETS.partnerVerificationDocs;
    case 'social-image':
    case 'comment-image':
    default:
      return SUPABASE_MEDIA_BUCKETS.socialMedia;
  }
}

export function buildOwnerScopedObjectPath(
  userId: string,
  kind: MediaKindKey,
  extension: string
): string {
  const safeUserId = String(userId || 'anonymous').replace(/[^a-zA-Z0-9_-]/g, '');
  const safeExt = String(extension || 'bin')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

  const policy = getBucketForMediaKind(kind);
  return policy.ownerScopedPathTemplate
    .replace('{userId}', safeUserId)
    .replace('{timestamp}', String(Date.now()))
    .replace('{uuid}', rand)
    .replace('{ext}', safeExt || 'bin');
}
