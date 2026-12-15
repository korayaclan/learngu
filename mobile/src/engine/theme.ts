import { useEffect, useState } from "react";

const THEME_KEY = "learngu.theme";
export type ThemeMode = "light" | "dark" | "system";

/** Varsayılan tema Windows masaüstü sürümüyle birebir aynı ferah açık temadır; kullanıcı tek dokunuşla Koyu/Sistem seçebilir. */
export function getSavedTheme(): ThemeMode {
  try {
    const raw = localStorage.getItem(THEME_KEY);
    if (raw === "light" || raw === "dark" || raw === "system") return raw;
  } catch {
    // yoksay
  }
  return "light";
}

export function isDarkResolved(mode: ThemeMode): boolean {
  if (mode === "dark") return true;
  if (mode === "light") return false;
  return Boolean(typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)").matches);
}

export function applyTheme(mode: ThemeMode) {
  const dark = isDarkResolved(mode);
  document.documentElement.classList.toggle("dark", dark);
  document.documentElement.style.colorScheme = dark ? "dark" : "light";
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) meta.content = dark ? "#16122b" : "#faf9ff";
}

export function setThemeMode(mode: ThemeMode) {
  try {
    localStorage.setItem(THEME_KEY, mode);
  } catch {
    // yoksay
  }
  applyTheme(mode);
  window.dispatchEvent(new Event("learngu:theme-changed"));
}

export function toggleLightDark() {
  const currentlyDark = document.documentElement.classList.contains("dark");
  setThemeMode(currentlyDark ? "light" : "dark");
}

export function initTheme() {
  applyTheme(getSavedTheme());
  const mq = window.matchMedia?.("(prefers-color-scheme: dark)");
  mq?.addEventListener?.("change", () => {
    if (getSavedTheme() === "system") applyTheme("system");
  });
}

export function useTheme() {
  const [mode, setMode] = useState<ThemeMode>(() => getSavedTheme());
  const [dark, setDark] = useState<boolean>(() => isDarkResolved(getSavedTheme()));

  useEffect(() => {
    const sync = () => {
      const m = getSavedTheme();
      setMode(m);
      setDark(isDarkResolved(m));
    };
    window.addEventListener("learngu:theme-changed", sync);
    const mq = window.matchMedia?.("(prefers-color-scheme: dark)");
    mq?.addEventListener?.("change", sync);
    return () => {
      window.removeEventListener("learngu:theme-changed", sync);
      mq?.removeEventListener?.("change", sync);
    };
  }, []);

  return { mode, dark, setMode: setThemeMode, toggle: toggleLightDark };
}
