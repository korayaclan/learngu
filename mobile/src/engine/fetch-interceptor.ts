import { setRawFetch } from "./ai";
import { handleLocalApi } from "./api-router";

let installed = false;

/**
 * Göreli `/api/*` çağrılarını yerel cihaz içi Learngu motoruna yönlendirir.
 * Dış HTTPS istekleri (bulut yapay zekâ API'leri vb.) doğrudan gerçek ağa gider.
 */
export function installFetchInterceptor() {
  if (installed || typeof window === "undefined") return;
  installed = true;

  const originalFetch = window.fetch.bind(window);
  setRawFetch(originalFetch);

  window.fetch = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const rawUrl =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;

    if (rawUrl.startsWith("/api/")) {
      return handleLocalApi(rawUrl, init);
    }
    try {
      const parsed = new URL(rawUrl, window.location.origin);
      if (parsed.origin === window.location.origin && parsed.pathname.startsWith("/api/")) {
        return handleLocalApi(`${parsed.pathname}${parsed.search}`, init);
      }
    } catch {
      // geçersiz URL, olduğu gibi ilet
    }
    return originalFetch(input, init);
  };
}
