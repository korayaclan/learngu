import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { App as CapApp } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";

type RouteState = {
  pathname: string;
  search: string;
};

function parseHash(rawHash: string): RouteState {
  const stripped = rawHash.replace(/^#/, "");
  const normalized = stripped.startsWith("/") ? stripped : `/${stripped}`;
  const qIndex = normalized.indexOf("?");
  if (qIndex < 0) return { pathname: normalized || "/", search: "" };
  return {
    pathname: normalized.slice(0, qIndex) || "/",
    search: normalized.slice(qIndex + 1),
  };
}

function toHash(href: string): string {
  const clean = href.startsWith("/") ? href : `/${href}`;
  return `#${clean}`;
}

export type StableRouter = {
  push: (href: string) => void;
  replace: (href: string) => void;
  back: () => void;
  refresh: () => void;
};

type RouterContextValue = {
  pathname: string;
  searchParams: URLSearchParams;
  refreshKey: number;
  router: StableRouter;
  push: (href: string) => void;
  replace: (href: string) => void;
  back: () => void;
  refresh: () => void;
};

const RouterContext = createContext<RouterContextValue | null>(null);

export function RouterProvider({ children }: { children: React.ReactNode }) {
  const [route, setRoute] = useState<RouteState>(() => parseHash(window.location.hash));
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const sync = () => setRoute(parseHash(window.location.hash));
    window.addEventListener("hashchange", sync);
    window.addEventListener("popstate", sync);
    return () => {
      window.removeEventListener("hashchange", sync);
      window.removeEventListener("popstate", sync);
    };
  }, []);

  const push = useCallback((href: string) => {
    const nextHash = toHash(href);
    const next = parseHash(nextHash);
    if (window.location.hash !== nextHash) {
      window.history.pushState(null, "", nextHash);
    }
    setRoute((prev) =>
      prev.pathname === next.pathname && prev.search === next.search ? prev : next,
    );
    window.scrollTo(0, 0);
  }, []);

  const replace = useCallback((href: string) => {
    const nextHash = toHash(href);
    const next = parseHash(nextHash);
    if (window.location.hash !== nextHash) {
      window.history.replaceState(null, "", nextHash);
    }
    setRoute((prev) =>
      prev.pathname === next.pathname && prev.search === next.search ? prev : next,
    );
    window.scrollTo(0, 0);
  }, []);

  const back = useCallback(() => {
    window.history.back();
  }, []);

  const refresh = useCallback(() => {
    setRefreshKey((k) => k + 1);
  }, []);

  // Kararlı router nesnesi: useEffect([router]) bağımlılıklarında asla sonsuz döngüye girmez.
  const router = useMemo<StableRouter>(
    () => ({ push, replace, back, refresh }),
    [push, replace, back, refresh],
  );

  // Android donanım/hareket geri tuşu: ana ekranda değilse geri git, ana ekrandaysa uygulamayı arka plana al.
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const handlePromise = CapApp.addListener("backButton", ({ canGoBack }) => {
      const current = parseHash(window.location.hash).pathname;
      if (current === "/" || !canGoBack) {
        void CapApp.minimizeApp();
      } else {
        window.history.back();
      }
    });
    return () => {
      void handlePromise.then((h) => h.remove());
    };
  }, []);

  const searchParams = useMemo(() => new URLSearchParams(route.search), [route.search]);

  const value = useMemo<RouterContextValue>(
    () => ({
      pathname: route.pathname,
      searchParams,
      refreshKey,
      router,
      push,
      replace,
      back,
      refresh,
    }),
    [route.pathname, searchParams, refreshKey, router, push, replace, back, refresh],
  );

  return <RouterContext.Provider value={value}>{children}</RouterContext.Provider>;
}

export function useMobileRouter() {
  const ctx = useContext(RouterContext);
  if (!ctx) throw new Error("useMobileRouter must be used within RouterProvider");
  return ctx;
}
