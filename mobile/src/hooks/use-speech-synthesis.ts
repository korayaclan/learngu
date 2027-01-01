import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Capacitor } from "@capacitor/core";
import { TextToSpeech } from "@capacitor-community/text-to-speech";
import { useTargetLanguage } from "@/components/i18n-provider";
import { ACCENT_CHANGED_EVENT, getEnglishAccent, type EnglishAccent } from "../engine/study-helpers";

const AUTO_KEY = "speak.autoRead";
const STOP_OTHERS = "tts:stop-others";
const RATE_KEY = "speak.rate";

export function pickDeviceVoice(lang: string): SpeechSynthesisVoice | null {
  if (typeof window === "undefined" || !window.speechSynthesis) return null;
  const base = lang.split("-")[0].toLowerCase();
  const voices = window.speechSynthesis
    .getVoices()
    .filter((v) => v.lang.toLowerCase().replace("_", "-").startsWith(base));
  if (!voices.length) return null;
  const score = (v: SpeechSynthesisVoice) =>
    (/natural|neural|online|premium|enhanced/i.test(v.name) ? 4 : 0) +
    (v.lang.toLowerCase().replace("_", "-") === lang.toLowerCase().replace("_", "-") ? 3 : 0) +
    (v.localService ? 1 : 0);
  return [...voices].sort((a, b) => score(b) - score(a))[0];
}

function subscribeVoices(cb: () => void) {
  if (typeof window === "undefined" || !window.speechSynthesis) return () => {};
  window.speechSynthesis.addEventListener("voiceschanged", cb);
  return () => window.speechSynthesis.removeEventListener("voiceschanged", cb);
}

export function useDeviceVoiceAvailable(lang: string) {
  const native = Capacitor.isNativePlatform();
  const webAvailable = useSyncExternalStore(
    subscribeVoices,
    () => Boolean(pickDeviceVoice(lang)),
    () => true,
  );
  return native || webAvailable;
}

/**
 * Android yerel TTS (Google Speech Services / sistem sesi) + tarayıcı Web Speech yedeği.
 * İngilizce, Fransızca ve Rusça dahil tüm hedef dillerde cihazda çevrimdışı sesli okuma sağlar.
 */
export function useSpeechSynthesis(_voice?: string) {
  const target = useTargetLanguage();
  const native = Capacitor.isNativePlatform();
  const [accent, setAccentState] = useState<EnglishAccent>(() => getEnglishAccent());
  const effectiveLang = target.bcp47.toLowerCase().startsWith("en") ? accent : target.bcp47;
  const deviceVoice = useDeviceVoiceAvailable(effectiveLang);
  const [speakingText, setSpeakingText] = useState<string | null>(null);
  const [loadingText, setLoadingText] = useState<string | null>(null);
  const [autoRead, setAutoReadState] = useState(
    () => typeof window === "undefined" || localStorage.getItem(AUTO_KEY) !== "false",
  );
  const [rate, setRateState] = useState(
    () => (typeof window !== "undefined" && Number(localStorage.getItem(RATE_KEY))) || 0.95,
  );

  useEffect(() => {
    const onAccent = () => setAccentState(getEnglishAccent());
    window.addEventListener(ACCENT_CHANGED_EVENT, onAccent);
    return () => window.removeEventListener(ACCENT_CHANGED_EVENT, onAccent);
  }, []);

  const runRef = useRef(0);
  const idRef = useRef(Symbol("tts"));

  const stop = useCallback(() => {
    runRef.current++;
    if (native) {
      void TextToSpeech.stop().catch(() => {});
    } else if (typeof window !== "undefined" && window.speechSynthesis?.speaking) {
      window.speechSynthesis.cancel();
    }
    setSpeakingText(null);
    setLoadingText(null);
  }, [native]);

  useEffect(() => {
    const onOther = (e: Event) => {
      if ((e as CustomEvent<symbol>).detail !== idRef.current) stop();
    };
    window.addEventListener(STOP_OTHERS, onOther);
    return () => window.removeEventListener(STOP_OTHERS, onOther);
  }, [stop]);

  useEffect(() => () => stop(), [stop]);

  const speak = useCallback(
    async (text: string, langOrVoiceOverride?: string, speedOverride?: number) => {
      const clean = text.trim();
      if (!clean) return;
      const speed = speedOverride ?? rate;
      const lang =
        langOrVoiceOverride && /^[a-z]{2}(-[A-Za-z]{2})?$/.test(langOrVoiceOverride)
          ? langOrVoiceOverride
          : effectiveLang;
      stop();
      const run = ++runRef.current;
      window.dispatchEvent(new CustomEvent(STOP_OTHERS, { detail: idRef.current }));
      setSpeakingText(text);

      if (native) {
        try {
          await TextToSpeech.speak({
            text: clean,
            lang,
            rate: speed,
            pitch: 1.0,
            volume: 1.0,
          });
        } catch (err) {
          console.warn("Android TTS hatası:", err);
        } finally {
          if (run === runRef.current) setSpeakingText((t) => (t === text ? null : t));
        }
        return;
      }

      const synth = typeof window !== "undefined" ? window.speechSynthesis : null;
      if (!synth) {
        setSpeakingText(null);
        return;
      }
      const u = new SpeechSynthesisUtterance(clean);
      u.lang = lang;
      const dv = pickDeviceVoice(lang);
      if (dv) u.voice = dv;
      u.rate = speed;
      u.onend = u.onerror = () => {
        if (run === runRef.current) setSpeakingText((t) => (t === text ? null : t));
      };
      synth.speak(u);
    },
    [effectiveLang, native, rate, stop],
  );

  const setAutoRead = useCallback((v: boolean) => {
    setAutoReadState(v);
    localStorage.setItem(AUTO_KEY, String(v));
  }, []);

  const setRate = useCallback((v: number) => {
    setRateState(v);
    localStorage.setItem(RATE_KEY, String(v));
  }, []);

  return {
    supported: native || deviceVoice,
    deviceVoiceMissing: !native && !deviceVoice,
    speak,
    stop,
    speakingText,
    loadingText,
    autoRead,
    setAutoRead,
    rate,
    setRate,
  };
}
