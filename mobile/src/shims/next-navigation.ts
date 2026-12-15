import { useMobileRouter } from "../router";

export function useRouter() {
  return useMobileRouter().router;
}

export function usePathname() {
  return useMobileRouter().pathname;
}

export function useSearchParams() {
  return useMobileRouter().searchParams;
}

export function redirect(href: string): never {
  const clean = href.startsWith("/") ? href : `/${href}`;
  window.history.replaceState(null, "", `#${clean}`);
  window.dispatchEvent(new HashChangeEvent("hashchange"));
  throw new Error(`REDIRECT:${href}`);
}
