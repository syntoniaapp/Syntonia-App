import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { useLocation, useNavigate, useNavigationType } from 'react-router-dom';

interface HistoryEntry {
  key: string;
  pathname: string;
  search: string;
}

interface NavigationHistoryContextValue {
  canGoBack: boolean;
  goBack: () => void;
}

const NavigationHistoryContext = createContext<NavigationHistoryContextValue | null>(null);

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
  const scrollPositionsRef = useRef<Map<string, number>>(new Map());
  const isProgrammaticScrollRef = useRef<boolean>(false);

  const [canGoBack, setCanGoBack] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      if (isProgrammaticScrollRef.current) return;
      scrollPositionsRef.current.set(activeKeyRef.current, window.scrollY);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useLayoutEffect(() => {
    const prevKey = activeKeyRef.current;
    const prevPath = activePathRef.current;
    const nextKey = location.key;

    if (prevKey === nextKey) {
      return;
    }

    if (!isProgrammaticScrollRef.current) {
      scrollPositionsRef.current.set(prevKey, window.scrollY);
    }

    activeKeyRef.current = nextKey;
    activePathRef.current = location.pathname;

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
      window.scrollTo({ top: 0, behavior: 'auto' });
      requestAnimationFrame(() => {
        isProgrammaticScrollRef.current = false;
      });
      return;
    }

    if (navigationType === 'REPLACE') {
      const prevScroll = scrollPositionsRef.current.get(prevKey) ?? window.scrollY;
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
        requestAnimationFrame(() => {
          isProgrammaticScrollRef.current = false;
        });
      }
      setCanGoBack(indexRef.current > 0);
      return;
    }

    // POP navigation (back / forward)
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

    const savedScroll = scrollPositionsRef.current.get(nextKey) ?? 0;
    isProgrammaticScrollRef.current = true;
    const restore = () => {
      window.scrollTo({ top: savedScroll, behavior: 'auto' });
    };
    restore();
    requestAnimationFrame(() => {
      restore();
      setTimeout(() => {
        restore();
        isProgrammaticScrollRef.current = false;
      }, 60);
    });
  }, [location.key, location.pathname, location.search, navigationType]);

  const goBack = useCallback(() => {
    if (indexRef.current > 0) {
      navigate(-1);
    } else {
      navigate('/', { replace: true });
    }
  }, [navigate]);

  return (
    <NavigationHistoryContext.Provider value={{ canGoBack, goBack }}>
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
