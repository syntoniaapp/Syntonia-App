import React, { createContext, useCallback, useContext, useState } from 'react';
import { PropertyGalleryItem } from '../types/syntonia';

export interface MediaViewerItem {
  type: 'image' | 'video';
  url?: string;
  svgVariant?: PropertyGalleryItem['svgVariant'];
  caption?: string;
  title?: string;
  duration?: string;
}

interface MediaViewerState {
  isOpen: boolean;
  items: MediaViewerItem[];
  activeIndex: number;
  onIndexSync?: (index: number) => void;
}

interface MediaViewerContextValue {
  state: MediaViewerState;
  openMediaViewer: (
    items: MediaViewerItem[],
    initialIndex?: number,
    onIndexSync?: (index: number) => void
  ) => void;
  closeMediaViewer: () => void;
  setMediaViewerIndex: (index: number) => void;
}

const MediaViewerContext = createContext<MediaViewerContextValue | null>(null);

export const MediaViewerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<MediaViewerState>({
    isOpen: false,
    items: [],
    activeIndex: 0,
  });

  const openMediaViewer = useCallback(
    (
      items: MediaViewerItem[],
      initialIndex = 0,
      onIndexSync?: (index: number) => void
    ) => {
      if (!items || items.length === 0) return;
      const safeIndex = Math.max(0, Math.min(initialIndex, items.length - 1));
      setState({
        isOpen: true,
        items,
        activeIndex: safeIndex,
        onIndexSync,
      });
    },
    []
  );

  const closeMediaViewer = useCallback(() => {
    setState((prev) => ({ ...prev, isOpen: false }));
  }, []);

  const setMediaViewerIndex = useCallback((index: number) => {
    setState((prev) => {
      if (prev.items.length === 0) return prev;
      const wrapped = ((index % prev.items.length) + prev.items.length) % prev.items.length;
      if (prev.onIndexSync) {
        prev.onIndexSync(wrapped);
      }
      return { ...prev, activeIndex: wrapped };
    });
  }, []);

  return (
    <MediaViewerContext.Provider
      value={{ state, openMediaViewer, closeMediaViewer, setMediaViewerIndex }}
    >
      {children}
    </MediaViewerContext.Provider>
  );
};

export function useMediaViewer() {
  const ctx = useContext(MediaViewerContext);
  if (!ctx) {
    throw new Error('useMediaViewer must be used inside MediaViewerProvider');
  }
  return ctx;
}
