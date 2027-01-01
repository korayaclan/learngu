import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { TextToSpeech } from "@capacitor-community/text-to-speech";
import { useTargetLanguage } from "@/components/i18n-provider";
import { ACCENT_CHANGED_EVENT, getEnglishAccent, type EnglishAccent } from "../engine/study-helpers";
import { pickDeviceVoice } from "./use-speech-synthesis";

const STOP_OTHERS = "tts:stop-others";
const RATE_KEY = "read.rate";

type Chunk = { paragraph: number; text: string };

function chunksOf(paragraphs: string[]): Chunk[] {
  const out: Chunk[] = [];
  paragraphs.forEach((p, paragraph) => {
    const sentences = p.match(/[^.!?]+[.!?]+["')\]]*\s*|[^.!?]+$/g) ?? [p];
    for (const s of sentences) {
      const clean = s.trim();
      if (clean) out.push({ paragraph, text: clean });
    }
  });
  return out;
}

/**
 * Dinleme + okuma metnini Android yerel TTS (veya tarayıcı SpeechSynthesis) ile paragraf paragraf okur.
 */
export function usePassagePlayer(paragraphs: string[], _voice: string) {
  const target = useTargetLanguage();
  const native = Capacitor.isNativePlatform();
  const chunks = useMemo(() => chunksOf(paragraphs), [paragraphs]);
  const [accent, setAccentState] = useState<EnglishAccent>(() => getEnglishAccent());
  const effectiveLang = target.bcp47.toLowerCase().startsWith("en") ? accent : target.bcp47;

  useEffect(() => {
    const onAccent = () => setAccentState(getEnglishAccent());
    window.addEventListener(ACCENT_CHANGED_EVENT, onAccent);
    return () => window.removeEventListener(ACCENT_CHANGED_EVENT, onAccent);
  }, []);

  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [position, setPosition] = useState(-1);
  const [finished, setFinished] = useState(false);
  const [rate, setRateState] = useState(
    () => (typeof window !== "undefined" && Number(localStorage.getItem(RATE_KEY))) || 0.9,
  );

  const runRef = useRef(0);
  const idRef = useRef(Symbol("passage"));

  const stopEngine = useCallback(() => {
    if (native) {
      void TextToSpeech.stop().catch(() => {});
    } else if (typeof window !== "undefined" && window.speechSynthesis?.speaking) {
      window.speechSynthesis.cancel();
    }
  }, [native]);

  const pause = useCallback(() => {
    runRef.current++;
    stopEngine();
    setPlaying(false);
    setLoading(false);
  }, [stopEngine]);

  const speakChunk = useCallback(
    async (text: string, speed: number): Promise<void> => {
      if (native) {
        await TextToSpeech.speak({
          text,
          lang: effectiveLang,
          rate: speed,
          pitch: 1.0,
          volume: 1.0,
        });
        return;
      }
      await new Promise<void>((resolve, reject) => {
        const synth = typeof window !== "undefined" ? window.speechSynthesis : null;
        if (!synth) return reject(new Error("TTS desteklenmiyor"));
        const u = new SpeechSynthesisUtterance(text);
        u.lang = effectiveLang;
        const dv = pickDeviceVoice(effectiveLang);
        if (dv) u.voice = dv;
        u.rate = speed;
        u.onend = () => resolve();
        u.onerror = () => resolve();
        synth.speak(u);
      });
    },
    [effectiveLang, native],
  );

  const play = useCallback(
    async (from?: number) => {
      const run = ++runRef.current;
      stopEngine();
      window.dispatchEvent(new CustomEvent(STOP_OTHERS, { detail: idRef.current }));
      setPlaying(true);
      setFinished(false);
      let i = from ?? (position >= 0 && position < chunks.length ? position : 0);

      try {
        for (; i < chunks.length; i++) {
          if (run !== runRef.current) return;
          setPosition(i);
          setLoading(false);
          await speakChunk(chunks[i].text, rate);
          if (run !== runRef.current) return;
          window.dispatchEvent(new Event("study:active"));
        }
        if (run === runRef.current) {
          setPlaying(false);
          setFinished(true);
          setPosition(-1);
        }
      } catch (err) {
        if (run !== runRef.current) return;
        setPlaying(false);
        setLoading(false);
        console.warn("Metin okunamadı:", err);
      }
    },
    [chunks, position, rate, speakChunk, stopEngine],
  );

  const restart = useCallback(() => {
    void play(0);
  }, [play]);

  const playParagraph = useCallback(
    (paragraph: number) => {
      const i = chunks.findIndex((c) => c.paragraph === paragraph);
      if (i >= 0) void play(i);
    },
    [chunks, play],
  );

  const setRate = useCallback(
    (v: number) => {
      pause();
      setRateState(v);
      localStorage.setItem(RATE_KEY, String(v));
    },
    [pause],
  );

  useEffect(() => {
    const onOther = (e: Event) => {
      if ((e as CustomEvent<symbol>).detail !== idRef.current) pause();
    };
    window.addEventListener(STOP_OTHERS, onOther);
    return () => window.removeEventListener(STOP_OTHERS, onOther);
  }, [pause]);

  useEffect(() => {
    return () => {
      runRef.current++;
      stopEngine();
    };
  }, [stopEngine]);

  return {
    play,
    pause,
    restart,
    playParagraph,
    playing,
    loading,
    finished,
    chunks,
    position,
    paragraph: position >= 0 ? (chunks[position]?.paragraph ?? -1) : -1,
    progress: { current: position >= 0 ? (chunks[position]?.paragraph ?? 0) + 1 : 0, total: paragraphs.length },
    rate,
    setRate,
  };
}
