import { useMobileRouter } from "../router";

export function useRouter() {
  const { push, replace, back, refresh } = useMobileRouter();
  return { push, replace, back, refresh };
}

export function usePathname() {
  return useMobileRouter().pathname;
}

export function useSearchParams() {
  return useMobileRouter().searchParams;
}

export function redirect(href: string): never {
  window.location.hash = `#${href.startsWith("/") ? href : `/${href}`}`;
  throw new Error(`REDIRECT:${href}`);
}
