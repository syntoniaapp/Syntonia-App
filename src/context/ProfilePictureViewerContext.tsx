import React, { createContext, useCallback, useContext, useState } from 'react';

export interface ProfilePictureViewerPayload {
  imageUrl?: string;
  alt: string;
  ownerUserId?: string;
  ownerUsername?: string;
  isOwn?: boolean;
  onAvatarUpdated?: (newUrl: string) => void;
  onAvatarRemoved?: () => void;
}

interface ProfilePictureViewerState {
  isOpen: boolean;
  target: ProfilePictureViewerPayload | null;
}

interface ProfilePictureViewerContextValue {
  state: ProfilePictureViewerState;
  openProfilePictureViewer: (payload: ProfilePictureViewerPayload) => void;
  closeProfilePictureViewer: () => void;
  updateViewerImageUrl: (newUrl: string) => void;
  clearViewerImageUrl: () => void;
}

export function normalizeProfilePictureUrl(value: unknown): string | undefined {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  if (
    trimmed &&
    (trimmed.startsWith('https://') ||
      trimmed.startsWith('http://') ||
      trimmed.startsWith('/'))
  ) {
    return trimmed;
  }
  return undefined;
}

const ProfilePictureViewerContext = createContext<ProfilePictureViewerContextValue | null>(null);

export const ProfilePictureViewerProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [state, setState] = useState<ProfilePictureViewerState>({
    isOpen: false,
    target: null,
  });

  const openProfilePictureViewer = useCallback((payload: ProfilePictureViewerPayload) => {
    const safeUrl = normalizeProfilePictureUrl(payload.imageUrl);
    // Never open an empty viewer for another member; allow own profile to add a new picture.
    if (!safeUrl && !payload.isOwn) return;
    setState({
      isOpen: true,
      target: {
        ...payload,
        imageUrl: safeUrl,
      },
    });
  }, []);

  const closeProfilePictureViewer = useCallback(() => {
    setState((prev) => ({ ...prev, isOpen: false }));
  }, []);

  const updateViewerImageUrl = useCallback((newUrl: string) => {
    const safeUrl = normalizeProfilePictureUrl(newUrl);
    if (!safeUrl) return;
    setState((prev) =>
      prev.target
        ? {
            ...prev,
            target: {
              ...prev.target,
              imageUrl: safeUrl,
            },
          }
        : prev
    );
  }, []);

  const clearViewerImageUrl = useCallback(() => {
    setState((prev) =>
      prev.target
        ? {
            ...prev,
            target: {
              ...prev.target,
              imageUrl: undefined,
            },
          }
        : prev
    );
  }, []);

  return (
    <ProfilePictureViewerContext.Provider
      value={{
        state,
        openProfilePictureViewer,
        closeProfilePictureViewer,
        updateViewerImageUrl,
        clearViewerImageUrl,
      }}
    >
      {children}
    </ProfilePictureViewerContext.Provider>
  );
};

export function useProfilePictureViewer() {
  const ctx = useContext(ProfilePictureViewerContext);
  if (!ctx) {
    throw new Error('useProfilePictureViewer must be used inside ProfilePictureViewerProvider');
  }
  return ctx;
}
