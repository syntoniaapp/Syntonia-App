import { MediaKindKey, VALIDATION_CONFIG } from '../config/validationConfig.ts';
import { supabase } from '../lib/supabase.ts';
import {
  buildOwnerScopedObjectPath,
  getBucketForMediaKind,
  isSupabaseMediaConfigured,
} from './supabaseMediaConfig.ts';

export interface UploadedImageResult {
  url: string;
  width: number;
  height: number;
  mimeType: string;
  sizeBytes: number;
  storagePath?: string;
}

export interface UploadedVideoResult {
  url: string;
  thumbnailDataUrl: string;
  durationSec: number;
  durationLabel: string;
  width: number;
  height: number;
  mimeType: string;
  sizeBytes: number;
  fileName: string;
}

export interface UploadedAdvocacyFileResult {
  name: string;
  kind: 'image' | 'video' | 'document';
  previewUrl: string;
  thumbnailUrl?: string;
  mimeType: string;
  sizeBytes: number;
  storagePath?: string;
}

type DetectedSignature =
  | 'image/jpeg'
  | 'image/png'
  | 'image/webp'
  | 'image/gif'
  | 'video/mp4'
  | 'video/webm'
  | 'application/pdf'
  | null;

function formatBytesMB(bytes: number): string {
  return `${Math.round(bytes / (1024 * 1024))} MB`;
}

function formatDurationLabel(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

/**
 * Inspects file magic bytes to reject renamed or corrupted files masquerading
 * under a valid extension or browser-supplied MIME header.
 */
export async function detectFileMagicSignature(file: Blob): Promise<DetectedSignature> {
  try {
    const headerSlice = file.slice(0, 32);
    const buffer = await headerSlice.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    if (bytes.length < 4) return null;

    // JPEG: FF D8 FF
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
      return 'image/jpeg';
    }

    // PNG: 89 50 4E 47 0D 0A 1A 0A
    if (
      bytes.length >= 8 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    ) {
      return 'image/png';
    }

    // GIF: GIF87a or GIF89a
    if (
      bytes.length >= 6 &&
      bytes[0] === 0x47 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x38 &&
      (bytes[4] === 0x37 || bytes[4] === 0x39) &&
      bytes[5] === 0x61
    ) {
      return 'image/gif';
    }

    // WEBP: RIFF....WEBP
    if (
      bytes.length >= 12 &&
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    ) {
      return 'image/webp';
    }

    // PDF: %PDF-
    if (
      bytes.length >= 5 &&
      bytes[0] === 0x25 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x44 &&
      bytes[3] === 0x46 &&
      bytes[4] === 0x2d
    ) {
      return 'application/pdf';
    }

    // WEBM (EBML): 1A 45 DF A3
    if (
      bytes[0] === 0x1a &&
      bytes[1] === 0x45 &&
      bytes[2] === 0xdf &&
      bytes[3] === 0xa3
    ) {
      return 'video/webm';
    }

    // MP4 / ISO BMFF: ....ftyp
    if (
      bytes.length >= 12 &&
      bytes[4] === 0x66 &&
      bytes[5] === 0x74 &&
      bytes[6] === 0x79 &&
      bytes[7] === 0x70
    ) {
      return 'video/mp4';
    }

    return null;
  } catch {
    return null;
  }
}

function getImageConfigForKind(
  kind: 'property-image' | 'social-image' | 'comment-image' | 'avatar-image'
) {
  switch (kind) {
    case 'property-image':
      return VALIDATION_CONFIG.media.propertyImage;
    case 'social-image':
      return VALIDATION_CONFIG.media.socialImage;
    case 'comment-image':
      return VALIDATION_CONFIG.media.commentImage;
    case 'avatar-image':
      return VALIDATION_CONFIG.media.avatarImage;
  }
}

async function decodeAndInspectImage(file: File): Promise<{
  width: number;
  height: number;
  objectUrl: string;
  element: HTMLImageElement;
}> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const element = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Image file appears corrupted or unreadable.'));
      img.src = objectUrl;
    });
    const width = element.naturalWidth || 0;
    const height = element.naturalHeight || 0;
    if (width <= 0 || height <= 0) {
      throw new Error('Image dimensions could not be verified.');
    }
    return { width, height, objectUrl, element };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

async function optimizeOversizedImageIfNeeded(
  file: File,
  decoded: { width: number; height: number; element: HTMLImageElement },
  detectedMime: string,
  maxOutputSide: number
): Promise<{ blob: Blob; mimeType: string; width: number; height: number }> {
  const longestSide = Math.max(decoded.width, decoded.height);
  if (detectedMime === 'image/gif' || longestSide <= maxOutputSide) {
    return {
      blob: file,
      mimeType: detectedMime,
      width: decoded.width,
      height: decoded.height,
    };
  }

  const scale = maxOutputSide / longestSide;
  const targetWidth = Math.max(1, Math.round(decoded.width * scale));
  const targetHeight = Math.max(1, Math.round(decoded.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return {
      blob: file,
      mimeType: detectedMime,
      width: decoded.width,
      height: decoded.height,
    };
  }

  ctx.drawImage(decoded.element, 0, 0, targetWidth, targetHeight);
  const targetMime =
    detectedMime === 'image/png'
      ? 'image/png'
      : detectedMime === 'image/webp'
      ? 'image/webp'
      : 'image/jpeg';

  const optimizedBlob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob((blob) => resolve(blob), targetMime, 0.9);
  });

  if (!optimizedBlob || optimizedBlob.size > file.size) {
    return {
      blob: file,
      mimeType: detectedMime,
      width: decoded.width,
      height: decoded.height,
    };
  }

  return {
    blob: optimizedBlob,
    mimeType: targetMime,
    width: targetWidth,
    height: targetHeight,
  };
}

function resolveExtensionFromMimeOrName(mimeType: string, fileName: string): string {
  switch (mimeType.toLowerCase()) {
    case 'image/jpeg':
    case 'image/jpg':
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
    default: {
      const ext = fileName.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '');
      return ext || 'bin';
    }
  }
}

export interface UploadMediaOptions {
  /**
   * When true, requires a configured Supabase client and an active authenticated
   * Supabase session, blocking the legacy /api/media/upload Express fallback.
   */
  requireSupabaseSession?: boolean;
  /**
   * When true, skips generating a signed URL after uploading to a private bucket
   * and returns the raw storage path instead.
   */
  skipSignedUrl?: boolean;
}

export async function uploadMediaWithProgress(
  blob: Blob,
  fileName: string,
  mimeType: string,
  kind: MediaKindKey,
  onProgress?: (percent: number) => void,
  options?: UploadMediaOptions
): Promise<{ url: string; mimeType: string; sizeBytes: number; storagePath?: string }> {
  const requireSupabaseSession = options?.requireSupabaseSession === true;
  const skipSignedUrl = options?.skipSignedUrl === true;

  if (isSupabaseMediaConfigured() && supabase) {
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
    if (sessionError && requireSupabaseSession) {
      throw new Error(
        sessionError.message || 'Unable to verify active Supabase authentication session.'
      );
    }

    const uid = sessionData.session?.access_token ? sessionData.session.user?.id : undefined;
    if (uid) {
      onProgress?.(20);
      const policy = getBucketForMediaKind(kind);
      const ext = resolveExtensionFromMimeOrName(mimeType, fileName);
      const objectPath = buildOwnerScopedObjectPath(uid, kind, ext);

      const { error } = await supabase.storage
        .from(policy.bucket)
        .upload(objectPath, blob, {
          contentType: mimeType || 'application/octet-stream',
          upsert: false,
        });

      if (error) {
        throw new Error(error.message || 'Could not upload media file to Supabase Storage.');
      }

      onProgress?.(90);
      let resolvedUrl = objectPath;
      if (policy.publicRead) {
        resolvedUrl = supabase.storage.from(policy.bucket).getPublicUrl(objectPath).data.publicUrl;
      } else if (!skipSignedUrl) {
        const { data: signedData } = await supabase.storage
          .from(policy.bucket)
          .createSignedUrl(objectPath, 3600);
        if (signedData?.signedUrl) {
          resolvedUrl = signedData.signedUrl;
        }
      }

      onProgress?.(100);
      return {
        url: resolvedUrl,
        mimeType: mimeType || 'application/octet-stream',
        sizeBytes: blob.size,
        storagePath: objectPath,
      };
    }

    if (requireSupabaseSession) {
      throw new Error(
        'No active authenticated Supabase session was found. Sign in with a Supabase account before uploading.'
      );
    }
  } else if (requireSupabaseSession) {
    throw new Error(
      'Supabase Storage is not configured. Legacy Express upload fallback is disabled for this upload.'
    );
  }

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/media/upload');
    xhr.withCredentials = true;
    xhr.setRequestHeader('Content-Type', mimeType || 'application/octet-stream');
    xhr.setRequestHeader('X-File-Name', encodeURIComponent(fileName || 'upload.bin'));
    xhr.setRequestHeader('X-Media-Kind', kind);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        const pct = Math.min(99, Math.max(1, Math.round((event.loaded / event.total) * 100)));
        onProgress(pct);
      }
    };

    xhr.onload = () => {
      let data: any = {};
      try {
        data = JSON.parse(xhr.responseText || '{}');
      } catch {
        data = {};
      }
      if (xhr.status >= 200 && xhr.status < 300 && data?.url) {
        onProgress?.(100);
        resolve({
          url: String(data.url),
          mimeType: String(data.mimeType || mimeType),
          sizeBytes: Number(data.sizeBytes || blob.size),
          storagePath: typeof data.storagePath === 'string' ? data.storagePath : undefined,
        });
        return;
      }
      if (xhr.status === 401) {
        reject(new Error('Sign in to your Syntonía account to upload media.'));
        return;
      }
      reject(new Error(data?.error || 'Could not upload media file. Please try again.'));
    };

    xhr.onerror = () => {
      reject(new Error('Network error while uploading media. Please try again.'));
    };

    xhr.send(blob);
  });
}

export async function processAndUploadImage(
  file: File,
  kind: 'property-image' | 'social-image' | 'comment-image' | 'avatar-image',
  onProgress?: (percent: number) => void
): Promise<UploadedImageResult> {
  const config = getImageConfigForKind(kind);

  if (file.size <= 0) {
    throw new Error('The selected file is empty.');
  }

  if (file.size > config.maxBytes) {
    throw new Error(
      `${config.label} exceeds the ${formatBytesMB(config.maxBytes)} size limit.`
    );
  }

  const detectedMime = await detectFileMagicSignature(file);
  if (!detectedMime || !config.allowedMimeTypes.includes(detectedMime)) {
    const allowedText = kind === 'avatar-image' ? 'JPEG, PNG, WebP, or GIF' : 'JPEG, PNG, or WebP';
    throw new Error(`Unsupported or corrupted image file. Use a valid ${allowedText} image.`);
  }

  const decoded = await decodeAndInspectImage(file);
  try {
    const shortSide = Math.min(decoded.width, decoded.height);
    if (shortSide < config.minShortSide) {
      throw new Error(
        `Image resolution (${decoded.width}×${decoded.height}) is too low. Use a sharper photo.`
      );
    }

    const ratio = decoded.width / decoded.height;
    if (
      ('minAspectRatio' in config && config.minAspectRatio && ratio < config.minAspectRatio) ||
      ('maxAspectRatio' in config && config.maxAspectRatio && ratio > config.maxAspectRatio)
    ) {
      throw new Error('Image proportions are too narrow or stretched. Choose a standard photo.');
    }

    const maxOut = config.maxOutputSide || 2048;
    const prepared = await optimizeOversizedImageIfNeeded(file, decoded, detectedMime, maxOut);

    const uploaded = await uploadMediaWithProgress(
      prepared.blob,
      file.name,
      prepared.mimeType,
      kind,
      onProgress
    );

    return {
      url: uploaded.url,
      width: prepared.width,
      height: prepared.height,
      mimeType: uploaded.mimeType,
      sizeBytes: uploaded.sizeBytes,
      storagePath: uploaded.storagePath,
    };
  } finally {
    URL.revokeObjectURL(decoded.objectUrl);
  }
}

async function inspectVideoAndCaptureThumbnail(file: File): Promise<{
  durationSec: number;
  width: number;
  height: number;
  thumbnailDataUrl: string;
}> {
  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'metadata';

  try {
    await new Promise<void>((resolve, reject) => {
      const timeout = window.setTimeout(() => {
        reject(new Error('Could not read video metadata. Try another MP4 or WebM file.'));
      }, 10000);

      video.onloadeddata = () => {
        window.clearTimeout(timeout);
        resolve();
      };
      video.onerror = () => {
        window.clearTimeout(timeout);
        reject(new Error('Video file appears corrupted or uses an unsupported codec.'));
      };
      video.src = objectUrl;
    });

    const durationSec = Number.isFinite(video.duration) ? video.duration : 0;
    const width = video.videoWidth || 1280;
    const height = video.videoHeight || 720;

    if (durationSec <= 0) {
      throw new Error('Video playback duration could not be verified.');
    }

    if (durationSec > VALIDATION_CONFIG.media.socialVideo.maxDurationSec) {
      throw new Error(
        `Video is too long. Maximum duration is ${Math.round(
          VALIDATION_CONFIG.media.socialVideo.maxDurationSec / 60
        )} minutes.`
      );
    }

    // Seek slightly forward to capture a representative thumbnail frame
    const captureTime = Math.min(Math.max(0.2, durationSec * 0.15), Math.max(0.2, durationSec - 0.1));
    await new Promise<void>((resolve) => {
      const fallbackTimer = window.setTimeout(() => resolve(), 1500);
      video.onseeked = () => {
        window.clearTimeout(fallbackTimer);
        resolve();
      };
      try {
        video.currentTime = captureTime;
      } catch {
        window.clearTimeout(fallbackTimer);
        resolve();
      }
    });

    const maxThumbSide = 720;
    const scale = Math.min(1, maxThumbSide / Math.max(width, height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(160, Math.round(width * scale));
    canvas.height = Math.max(90, Math.round(height * scale));
    const ctx = canvas.getContext('2d');
    let thumbnailDataUrl = '';
    if (ctx) {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      thumbnailDataUrl = canvas.toDataURL('image/jpeg', 0.82);
    }

    return { durationSec, width, height, thumbnailDataUrl };
  } finally {
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(objectUrl);
  }
}

export async function processAndUploadVideo(
  file: File,
  onProgress?: (percent: number) => void
): Promise<UploadedVideoResult> {
  const config = VALIDATION_CONFIG.media.socialVideo;

  if (file.size <= 0) {
    throw new Error('The selected video file is empty.');
  }
  if (file.size > config.maxBytes) {
    throw new Error(`Video exceeds the ${formatBytesMB(config.maxBytes)} size limit.`);
  }

  const detectedMime = await detectFileMagicSignature(file);
  if (!detectedMime || !config.allowedMimeTypes.includes(detectedMime)) {
    throw new Error('Unsupported or corrupted video file. Upload a valid MP4 or WebM video.');
  }

  const inspected = await inspectVideoAndCaptureThumbnail(file);
  const uploaded = await uploadMediaWithProgress(
    file,
    file.name,
    detectedMime,
    'social-video',
    onProgress
  );

  return {
    url: uploaded.url,
    thumbnailDataUrl: inspected.thumbnailDataUrl,
    durationSec: inspected.durationSec,
    durationLabel: formatDurationLabel(inspected.durationSec),
    width: inspected.width,
    height: inspected.height,
    mimeType: uploaded.mimeType,
    sizeBytes: uploaded.sizeBytes,
    fileName: file.name,
  };
}

export async function processAndUploadAdvocacyFile(
  file: File,
  onProgress?: (percent: number) => void
): Promise<UploadedAdvocacyFileResult> {
  const config = VALIDATION_CONFIG.media.advocacyEvidence;
  if (file.size <= 0) {
    throw new Error('The selected file is empty.');
  }

  const detectedMime = await detectFileMagicSignature(file);
  if (!detectedMime) {
    throw new Error('Unsupported or corrupted file. Upload JPEG, PNG, WebP, MP4, WebM, or PDF.');
  }

  if (config.allowedImageMimeTypes.includes(detectedMime)) {
    if (file.size > config.maxImageBytes) {
      throw new Error(`Evidence image exceeds the ${formatBytesMB(config.maxImageBytes)} limit.`);
    }
    const decoded = await decodeAndInspectImage(file);
    try {
      const prepared = await optimizeOversizedImageIfNeeded(file, decoded, detectedMime, 2048);
      const uploaded = await uploadMediaWithProgress(
        prepared.blob,
        file.name,
        prepared.mimeType,
        'advocacy-evidence',
        onProgress
      );
      return {
        name: file.name,
        kind: 'image',
        previewUrl: uploaded.url,
        mimeType: uploaded.mimeType,
        sizeBytes: uploaded.sizeBytes,
        storagePath: uploaded.storagePath,
      };
    } finally {
      URL.revokeObjectURL(decoded.objectUrl);
    }
  }

  if (config.allowedVideoMimeTypes.includes(detectedMime)) {
    if (file.size > config.maxVideoBytes) {
      throw new Error(`Evidence video exceeds the ${formatBytesMB(config.maxVideoBytes)} limit.`);
    }
    const inspected = await inspectVideoAndCaptureThumbnail(file);
    const uploaded = await uploadMediaWithProgress(
      file,
      file.name,
      detectedMime,
      'advocacy-evidence',
      onProgress
    );
    return {
      name: file.name,
      kind: 'video',
      previewUrl: uploaded.url,
      thumbnailUrl: inspected.thumbnailDataUrl || undefined,
      mimeType: uploaded.mimeType,
      sizeBytes: uploaded.sizeBytes,
      storagePath: uploaded.storagePath,
    };
  }

  if (config.allowedDocumentMimeTypes.includes(detectedMime)) {
    if (file.size > config.maxDocumentBytes) {
      throw new Error(`PDF document exceeds the ${formatBytesMB(config.maxDocumentBytes)} limit.`);
    }
    const uploaded = await uploadMediaWithProgress(
      file,
      file.name,
      detectedMime,
      'advocacy-evidence',
      onProgress
    );
    return {
      name: file.name,
      kind: 'document',
      previewUrl: uploaded.url,
      mimeType: uploaded.mimeType,
      sizeBytes: uploaded.sizeBytes,
      storagePath: uploaded.storagePath,
    };
  }

  throw new Error('Unsupported file type. Upload JPEG, PNG, WebP, MP4, WebM, or PDF.');
}
