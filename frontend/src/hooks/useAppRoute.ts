import { useCallback, useEffect, useMemo, useState } from 'react';
import { resolveAppRoute, type AppRoute } from '../appRoutes';

export interface AppLocation {
  pathname: string;
  search: string;
  hash: string;
}

interface NavigateOptions {
  replace?: boolean;
  preserveScroll?: boolean;
}

function readWindowLocation(): AppLocation {
  if (typeof window === 'undefined') {
    return { pathname: '/', search: '', hash: '' };
  }

  return {
    pathname: window.location.pathname,
    search: window.location.search,
    hash: window.location.hash,
  };
}

function toAppLocation(url: URL): AppLocation {
  return {
    pathname: url.pathname,
    search: url.search,
    hash: url.hash,
  };
}

export function useAppRoute(): {
  location: AppLocation;
  route: AppRoute;
  navigate: (to: string, options?: NavigateOptions) => void;
} {
  const [location, setLocation] = useState<AppLocation>(readWindowLocation);

  useEffect(() => {
    function handlePopState() {
      setLocation(readWindowLocation());
    }

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigate = useCallback((to: string, options: NavigateOptions = {}) => {
    const url = new URL(to, window.location.origin);
    const nextLocation = toAppLocation(url);
    const nextUrl = `${nextLocation.pathname}${nextLocation.search}${nextLocation.hash}`;
    const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;

    if (options.replace) {
      window.history.replaceState(null, '', nextUrl);
    } else if (nextUrl !== currentUrl) {
      window.history.pushState(null, '', nextUrl);
    }

    setLocation(nextLocation);

    if (!options.preserveScroll && !nextLocation.hash) {
      window.scrollTo(0, 0);
    }
  }, []);

  const route = useMemo(() => resolveAppRoute(location.pathname), [location.pathname]);

  return { location, route, navigate };
}
