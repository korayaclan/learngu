import { getActiveProfile } from "./profile";
import { messagesFor, uiLocale, type Locale, type Messages } from "@/lib/i18n";
import { getLanguage, guessLanguage, type Language } from "@/lib/languages";

export async function getSavedNativeLanguage(): Promise<string | null> {
  const profile = await getActiveProfile();
  return profile?.nativeLanguage ?? null;
}

export async function getNativeLanguage(): Promise<Language> {
  const saved = await getSavedNativeLanguage();
  if (saved) return getLanguage(saved);
  const navLang = typeof navigator !== "undefined" ? navigator.language : "tr";
  return getLanguage(guessLanguage(navLang) ?? "tr");
}

export async function getLocale(): Promise<Locale> {
  return uiLocale((await getNativeLanguage()).code);
}

export async function getT(): Promise<Messages> {
  return messagesFor(await getLocale());
}

export async function getNativeLanguageForAI(): Promise<Language> {
  const profile = await getActiveProfile();
  return getLanguage(profile?.nativeLanguage);
}

export async function pageMetadata(key: Exclude<keyof Messages["meta"], "description">) {
  const t = await getT();
  return { title: `${t.meta[key]} · Learngu` };
}
