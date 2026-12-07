import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { NavigationType, useLocation, useNavigate, useNavigationType } from 'react-router-dom';

interface HistoryEntry {
  key: string;
  pathname: string;
  search: string;
}

interface SavedScrollSnapshot {
  scrollY: number;
  anchorPostId?: string;
  anchorOffsetTop?: number;
}

interface NavigationHistoryContextValue {
  canGoBack: boolean;
  lastNavigationType: NavigationType;
  goBack: () => void;
  captureHomeAnchor: (postId?: string, element?: HTMLElement | null) => void;
  notifyContentReady: () => void;
}

const NavigationHistoryContext = createContext<NavigationHistoryContextValue | null>(null);
const HOME_SCROLL_STORAGE_KEY = 'syntonia_home_scroll_snapshot';

function detectTopVisibleFeedAnchor(): {
  anchorPostId?: string;
  anchorOffsetTop?: number;
} {
  const nodes = document.querySelectorAll<HTMLElement>('[data-feed-post-id]');
  for (let i = 0; i < nodes.length; i++) {
    const el = nodes[i];
    const rect = el.getBoundingClientRect();
    if (rect.bottom > 80 && rect.top < window.innerHeight) {
      return {
        anchorPostId: el.dataset.feedPostId,
        anchorOffsetTop: Math.round(rect.top),
      };
    }
  }
  return {};
}

export const NavigationHistoryProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const location = useLocation();
  const navigationType = useNavigationType();
  const navigate = useNavigate();

  const stackRef = useRef<HistoryEntry[]>([
    { key: location.key, pathname: location.pathname, search: location.search },
  ]);
  const indexRef = useRef<number>(0);
  const activeKeyRef = useRef<string>(location.key);
  const activePathRef = useRef<string>(location.pathname);
  const lastNavTypeRef = useRef<NavigationType>(navigationType);

  const scrollPositionsRef = useRef<Map<string, SavedScrollSnapshot>>(new Map());
  const pathFallbackRef = useRef<Map<string, SavedScrollSnapshot>>(new Map());
  const pendingExplicitAnchorRef = useRef<SavedScrollSnapshot | null>(null);

  const isProgrammaticScrollRef = useRef<boolean>(false);
  const cancelRestoreCleanupRef = useRef<(() => void) | null>(null);

  const [canGoBack, setCanGoBack] = useState(false);

  // Prevent browser native popstate scroll restoration from fighting our SPA scroll manager
  useEffect(() => {
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
  }, []);

  // Track active scroll position continuously while user scrolls
  useEffect(() => {
    const handleScroll = () => {
      if (isProgrammaticScrollRef.current) return;
      const existing = scrollPositionsRef.current.get(activeKeyRef.current);
      const nextSnap: SavedScrollSnapshot = {
        scrollY: window.scrollY,
        anchorPostId: existing?.anchorPostId,
        anchorOffsetTop: existing?.anchorOffsetTop,
      };
      scrollPositionsRef.current.set(activeKeyRef.current, nextSnap);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const captureHomeAnchor = useCallback((postId?: string, element?: HTMLElement | null) => {
    if (activePathRef.current !== '/') return;
    const scrollY = window.scrollY;
    let anchorPostId = postId;
    let anchorOffsetTop: number | undefined;

    if (element && postId) {
      anchorOffsetTop = Math.round(element.getBoundingClientRect().top);
    } else if (scrollY > 120) {
      const detected = detectTopVisibleFeedAnchor();
      anchorPostId = detected.anchorPostId;
      anchorOffsetTop = detected.anchorOffsetTop;
    }

    const snap: SavedScrollSnapshot = {
      scrollY,
      anchorPostId,
      anchorOffsetTop,
    };

    pendingExplicitAnchorRef.current = snap;
    scrollPositionsRef.current.set(activeKeyRef.current, snap);
    pathFallbackRef.current.set('/', snap);
    try {
      window.sessionStorage.setItem(HOME_SCROLL_STORAGE_KEY, JSON.stringify(snap));
    } catch {
      // Ignore storage quota issues
    }
  }, []);

  const stopPendingRestore = useCallback(() => {
    if (cancelRestoreCleanupRef.current) {
      cancelRestoreCleanupRef.current();
      cancelRestoreCleanupRef.current = null;
    }
  }, []);

  const restoreScrollForKey = useCallback(
    (targetKey: string, targetPath: string) => {
      stopPendingRestore();

      let saved = scrollPositionsRef.current.get(targetKey);
      if (!saved && targetPath === '/') {
        saved = pathFallbackRef.current.get('/');
        if (!saved) {
          try {
            const raw = window.sessionStorage.getItem(HOME_SCROLL_STORAGE_KEY);
            if (raw) saved = JSON.parse(raw) as SavedScrollSnapshot;
          } catch {
            // Ignore malformed storage
          }
        }
      }

      if (!saved) {
        isProgrammaticScrollRef.current = false;
        return;
      }

      const targetSnap = saved;
      isProgrammaticScrollRef.current = true;

      const applyTargetScroll = () => {
        if (
          targetPath === '/' &&
          targetSnap.anchorPostId &&
          typeof targetSnap.anchorOffsetTop === 'number'
        ) {
          const el = document.querySelector<HTMLElement>(
            `[data-feed-post-id="${CSS.escape(targetSnap.anchorPostId)}"]`
          );
          if (el) {
            const currentRectTop = el.getBoundingClientRect().top;
            const desiredTop = Math.max(
              0,
              Math.round(window.scrollY + currentRectTop - targetSnap.anchorOffsetTop)
            );
            if (Math.abs(window.scrollY - desiredTop) > 1) {
              window.scrollTo({ top: desiredTop, behavior: 'auto' });
            }
            return;
          }
        }

        if (Math.abs(window.scrollY - targetSnap.scrollY) > 1) {
          window.scrollTo({ top: targetSnap.scrollY, behavior: 'auto' });
        }
      };

      // Apply immediately before browser paints next frame
      applyTargetScroll();

      let finished = false;
      let rafId = 0;

      const finish = () => {
        if (finished) return;
        finished = true;
        window.cancelAnimationFrame(rafId);
        window.clearTimeout(endTimer);
        window.removeEventListener('wheel', onUserInterrupt);
        window.removeEventListener('touchstart', onUserInterrupt);
        window.removeEventListener('pointerdown', onUserInterrupt);
        window.removeEventListener('keydown', onKeyInterrupt);
        document.removeEventListener('load', applyTargetScroll, true);
        resizeObserver?.disconnect();
        isProgrammaticScrollRef.current = false;
        cancelRestoreCleanupRef.current = null;
      };

      const onUserInterrupt = () => finish();
      const onKeyInterrupt = (e: KeyboardEvent) => {
        if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(e.key)) {
          finish();
        }
      };

      window.addEventListener('wheel', onUserInterrupt, { passive: true, once: true });
      window.addEventListener('touchstart', onUserInterrupt, { passive: true, once: true });
      window.addEventListener('pointerdown', onUserInterrupt, { passive: true, once: true });
      window.addEventListener('keydown', onKeyInterrupt, { passive: true });
      document.addEventListener('load', applyTargetScroll, true);

      let resizeObserver: ResizeObserver | null = null;
      if (typeof ResizeObserver !== 'undefined' && document.body) {
        resizeObserver = new ResizeObserver(() => {
          applyTargetScroll();
        });
        resizeObserver.observe(document.body);
      }

      rafId = window.requestAnimationFrame(() => {
        applyTargetScroll();
        rafId = window.requestAnimationFrame(() => {
          applyTargetScroll();
        });
      });

      const endTimer = window.setTimeout(finish, 480);
      cancelRestoreCleanupRef.current = finish;
    },
    [stopPendingRestore]
  );

  const notifyContentReady = useCallback(() => {
    if (lastNavTypeRef.current === 'POP') {
      restoreScrollForKey(activeKeyRef.current, activePathRef.current);
    }
  }, [restoreScrollForKey]);

  useLayoutEffect(() => {
    const prevKey = activeKeyRef.current;
    const prevPath = activePathRef.current;
    const nextKey = location.key;

    if (prevKey === nextKey) {
      return;
    }

    stopPendingRestore();

    if (!isProgrammaticScrollRef.current) {
      const explicitSnap = pendingExplicitAnchorRef.current;
      pendingExplicitAnchorRef.current = null;

      let snapToSave: SavedScrollSnapshot;
      if (explicitSnap && prevPath === '/') {
        snapToSave = explicitSnap;
      } else {
        const passiveAnchor =
          prevPath === '/' && window.scrollY > 120 ? detectTopVisibleFeedAnchor() : {};
        snapToSave = {
          scrollY: window.scrollY,
          ...passiveAnchor,
        };
      }

      scrollPositionsRef.current.set(prevKey, snapToSave);
      if (prevPath === '/') {
        pathFallbackRef.current.set('/', snapToSave);
        try {
          window.sessionStorage.setItem(HOME_SCROLL_STORAGE_KEY, JSON.stringify(snapToSave));
        } catch {
          // Ignore storage failures
        }
      }
    } else {
      pendingExplicitAnchorRef.current = null;
    }

    activeKeyRef.current = nextKey;
    activePathRef.current = location.pathname;
    lastNavTypeRef.current = navigationType;

    if (navigationType === 'PUSH') {
      const sliced = stackRef.current.slice(0, indexRef.current + 1);
      sliced.push({
        key: nextKey,
        pathname: location.pathname,
        search: location.search,
      });
      stackRef.current = sliced;
      indexRef.current = sliced.length - 1;
      setCanGoBack(indexRef.current > 0);

      isProgrammaticScrollRef.current = true;
      const hashId = location.hash.length > 1 ? decodeURIComponent(location.hash.slice(1)) : '';
      if (hashId) {
        requestAnimationFrame(() => {
          const targetEl = document.getElementById(hashId);
          if (targetEl) {
            targetEl.scrollIntoView({ behavior: 'smooth' });
          } else {
            window.scrollTo({ top: 0, behavior: 'auto' });
          }
          setTimeout(() => {
            isProgrammaticScrollRef.current = false;
          }, 140);
        });
      } else {
        window.scrollTo({ top: 0, behavior: 'auto' });
        setTimeout(() => {
          isProgrammaticScrollRef.current = false;
        }, 80);
      }
      return;
    }

    if (navigationType === 'REPLACE') {
      const prevScroll = scrollPositionsRef.current.get(prevKey) ?? { scrollY: window.scrollY };
      stackRef.current[indexRef.current] = {
        key: nextKey,
        pathname: location.pathname,
        search: location.search,
      };
      if (prevPath === location.pathname) {
        scrollPositionsRef.current.set(nextKey, prevScroll);
      } else {
        isProgrammaticScrollRef.current = true;
        window.scrollTo({ top: 0, behavior: 'auto' });
        setTimeout(() => {
          isProgrammaticScrollRef.current = false;
        }, 80);
      }
      setCanGoBack(indexRef.current > 0);
      return;
    }

    // POP navigation (Back arrow or browser back/forward)
    let foundIndex = -1;
    for (let i = stackRef.current.length - 1; i >= 0; i--) {
      if (stackRef.current[i].key === nextKey) {
        foundIndex = i;
        break;
      }
    }

    if (foundIndex !== -1) {
      indexRef.current = foundIndex;
    } else {
      stackRef.current = [
        { key: nextKey, pathname: location.pathname, search: location.search },
      ];
      indexRef.current = 0;
    }
    setCanGoBack(indexRef.current > 0);

    restoreScrollForKey(nextKey, location.pathname);
  }, [
    location.hash,
    location.key,
    location.pathname,
    location.search,
    navigationType,
    restoreScrollForKey,
    stopPendingRestore,
  ]);

  const goBack = useCallback(() => {
    if (indexRef.current > 0) {
      navigate(-1);
    } else {
      navigate('/', { replace: true });
    }
  }, [navigate]);

  return (
    <NavigationHistoryContext.Provider
      value={{
        canGoBack,
        lastNavigationType: navigationType,
        goBack,
        captureHomeAnchor,
        notifyContentReady,
      }}
    >
      {children}
    </NavigationHistoryContext.Provider>
  );
};

export function useNavigationHistory(): NavigationHistoryContextValue {
  const ctx = useContext(NavigationHistoryContext);
  if (!ctx) {
    throw new Error('useNavigationHistory must be used inside NavigationHistoryProvider');
  }
  return ctx;
}

export function useRestoreScrollOnReady(isReady: boolean): void {
  const { notifyContentReady } = useNavigationHistory();
  const notifiedRef = useRef(false);

  useEffect(() => {
    if (!isReady) {
      notifiedRef.current = false;
      return;
    }
    if (!notifiedRef.current) {
      notifiedRef.current = true;
      notifyContentReady();
    }
  }, [isReady, notifyContentReady]);
}
