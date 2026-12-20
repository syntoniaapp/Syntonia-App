import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Camera, CheckCircle2, Loader2, Trash2, X } from 'lucide-react';
import { useSyntonia } from '../../context/SyntoniaContext';
import {
  normalizeProfilePictureUrl,
  useProfilePictureViewer,
} from '../../context/ProfilePictureViewerContext';
import { processAndUploadImage } from '../../services/mediaService';
import { DURATION_FAST, EASE_SMOOTH } from './MotionPrimitives';

export const ProfilePictureViewer: React.FC = () => {
  const { user, isDemoAuthenticated, updateProfile } = useSyntonia();
  const {
    state,
    closeProfilePictureViewer,
    updateViewerImageUrl,
    clearViewerImageUrl,
  } = useProfilePictureViewer();
  const prefersReduced = useReducedMotion();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const isMountedRef = useRef(true);
  const openSessionRef = useRef(0);

  const [imageFailed, setImageFailed] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [confirmingRemove, setConfirmingRemove] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const { isOpen, target } = state;

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    openSessionRef.current += 1;
    setImageFailed(false);
    setUploading(false);
    setUploadProgress(0);
    setConfirmingRemove(false);
    setRemoving(false);
    setActionError(null);
    setActionSuccess(null);
  }, [isOpen, target?.ownerUserId, target?.ownerUsername]);

  useEffect(() => {
    setImageFailed(false);
  }, [target?.imageUrl]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeProfilePictureViewer();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [closeProfilePictureViewer, isOpen]);

  // Verify ownership against the signed-in user so another member's picture is never editable.
  const matchesOwnId = Boolean(
    user.id && target?.ownerUserId && target.ownerUserId === user.id
  );
  const matchesOwnUsername = Boolean(
    !target?.ownerUserId &&
      user.username &&
      target?.ownerUsername &&
      target.ownerUsername.replace(/^@+/, '').toLowerCase() ===
        user.username.replace(/^@+/, '').toLowerCase()
  );
  const canEdit = Boolean(
    isDemoAuthenticated && target?.isOwn && (matchesOwnId || matchesOwnUsername)
  );
  const activeImageUrl = normalizeProfilePictureUrl(target?.imageUrl);
  const hasPicture = Boolean(activeImageUrl);
  const isBusy = uploading || removing;
  const shouldRenderDialog = Boolean(isOpen && target && (hasPicture || canEdit));

  const handleOpenFilePicker = () => {
    if (!canEdit || isBusy) return;
    setConfirmingRemove(false);
    setActionError(null);
    setActionSuccess(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !canEdit || !target || isBusy) return;

    const sessionId = openSessionRef.current;
    const isStillCurrent = () => isMountedRef.current && openSessionRef.current === sessionId;

    setUploading(true);
    setUploadProgress(0);
    setActionError(null);
    setActionSuccess(null);

    try {
      const uploaded = await processAndUploadImage(file, 'avatar-image', (pct) => {
        if (isStillCurrent()) {
          setUploadProgress(pct);
        }
      });
      await updateProfile({ avatarUrl: uploaded.url });
      target.onAvatarUpdated?.(uploaded.url);
      if (!isStillCurrent()) return;
      updateViewerImageUrl(uploaded.url);
      setImageFailed(false);
      setConfirmingRemove(false);
      setActionSuccess('Profile picture updated.');
    } catch (err) {
      if (!isStillCurrent()) return;
      setActionError(
        err instanceof Error
          ? err.message
          : 'Unable to update your profile picture. Please try another photo.'
      );
    } finally {
      if (isStillCurrent()) {
        setUploading(false);
        setUploadProgress(0);
      }
    }
  };

  const handleConfirmRemove = async () => {
    if (!canEdit || !target || isBusy || !hasPicture) return;

    const sessionId = openSessionRef.current;
    const isStillCurrent = () => isMountedRef.current && openSessionRef.current === sessionId;

    setRemoving(true);
    setActionError(null);
    setActionSuccess(null);

    try {
      await updateProfile({ avatarUrl: '' });
      target.onAvatarRemoved?.();
      if (!isStillCurrent()) return;
      clearViewerImageUrl();
      setConfirmingRemove(false);
      setImageFailed(false);
      setActionSuccess('Profile picture removed. Your initials are now displayed.');
    } catch (err) {
      if (!isStillCurrent()) return;
      setActionError(
        err instanceof Error
          ? err.message
          : 'Unable to remove your profile picture right now. Please try again.'
      );
    } finally {
      if (isStillCurrent()) {
        setRemoving(false);
      }
    }
  };

  return (
    <AnimatePresence>
      {shouldRenderDialog && target && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={target.alt ? `${target.alt} profile picture` : 'Profile picture viewer'}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: DURATION_FAST, ease: 'easeOut' }}
          className="fixed inset-0 z-[75] bg-slate-950/92 backdrop-blur-sm flex items-center justify-center p-4 sm:p-8"
          onClick={closeProfilePictureViewer}
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              closeProfilePictureViewer();
            }}
            aria-label="Close profile picture viewer"
            className="fixed top-4 right-4 sm:top-6 sm:right-6 z-10 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          <motion.div
            initial={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
            animate={prefersReduced ? { opacity: 1 } : { opacity: 1, scale: 1 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
            transition={{ duration: 0.2, ease: EASE_SMOOTH }}
            className="flex flex-col items-center justify-center gap-4 max-w-full max-h-full"
          >
            {!hasPicture ? (
              <div
                onClick={(e) => e.stopPropagation()}
                className="rounded-2xl bg-slate-900/90 border border-white/15 px-7 py-8 text-center text-sm text-slate-100 shadow-2xl max-w-sm space-y-1.5"
              >
                <p className="font-display font-semibold text-base text-white">
                  No profile picture set
                </p>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Your initials are now shown across Syntonía. You can upload a new photo anytime.
                </p>
              </div>
            ) : imageFailed ? (
              <div
                onClick={(e) => e.stopPropagation()}
                className="rounded-xl bg-slate-900/90 border border-white/15 px-6 py-8 text-center text-sm text-slate-200 shadow-2xl"
              >
                Unable to load this profile picture.
              </div>
            ) : (
              <img
                src={activeImageUrl}
                alt={target.alt}
                onClick={(e) => e.stopPropagation()}
                onError={() => setImageFailed(true)}
                className="max-h-[72vh] max-w-[92vw] sm:max-w-[78vw] w-auto h-auto object-contain rounded-xl shadow-2xl select-none"
              />
            )}

            {canEdit && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="flex flex-col items-center gap-2.5 max-w-md w-full"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  className="hidden"
                  onChange={(e) => void handleFileChange(e)}
                />

                {confirmingRemove && hasPicture ? (
                  <div className="w-full max-w-sm rounded-xl bg-slate-900/95 border border-rose-400/35 px-4 py-3 text-center space-y-3 shadow-xl">
                    <p className="text-xs text-slate-100 leading-relaxed">
                      Remove your profile picture? Your initials will be displayed instead.
                    </p>
                    <div className="flex items-center justify-center gap-2.5">
                      <button
                        type="button"
                        disabled={removing}
                        onClick={() => {
                          setConfirmingRemove(false);
                          setActionError(null);
                        }}
                        className="px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={removing}
                        onClick={() => void handleConfirmRemove()}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer"
                      >
                        {removing ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>Removing...</span>
                          </>
                        ) : (
                          <span>Confirm Remove</span>
                        )}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={handleOpenFilePicker}
                      className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-white text-[#0B1238] hover:bg-slate-100 disabled:opacity-65 text-sm font-semibold shadow-lg transition-colors cursor-pointer"
                    >
                      {uploading ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>
                            Uploading{uploadProgress > 0 ? ` ${uploadProgress}%` : '...'}
                          </span>
                        </>
                      ) : (
                        <>
                          <Camera className="w-4 h-4" />
                          <span>{hasPicture ? 'Change Profile Picture' : 'Add Profile Picture'}</span>
                        </>
                      )}
                    </button>

                    {hasPicture && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setActionError(null);
                          setActionSuccess(null);
                          setConfirmingRemove(true);
                        }}
                        className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-rose-600/90 hover:bg-rose-600 disabled:opacity-65 text-white text-sm font-semibold shadow-lg transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                        <span>Remove Profile Picture</span>
                      </button>
                    )}
                  </div>
                )}

                {actionError && (
                  <p
                    role="alert"
                    className="text-xs text-rose-200 bg-rose-950/75 border border-rose-400/35 rounded-lg px-3 py-1.5 text-center"
                  >
                    {actionError}
                  </p>
                )}

                {actionSuccess && (
                  <p
                    role="status"
                    className="inline-flex items-center gap-1.5 text-xs text-emerald-200 bg-emerald-950/75 border border-emerald-400/35 rounded-lg px-3 py-1.5 text-center"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>{actionSuccess}</span>
                  </p>
                )}
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
