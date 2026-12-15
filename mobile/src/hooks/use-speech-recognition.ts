import { useCallback, useEffect, useRef, useState } from "react";
import { Capacitor, type PluginListenerHandle } from "@capacitor/core";
import { SpeechRecognition } from "@capacitor-community/speech-recognition";
import { useFillLang, useTargetLanguage, useT } from "@/components/i18n-provider";

type RecognitionResult = { isFinal: boolean; 0: { transcript: string } };
type RecognitionEvent = { resultIndex: number; results: ArrayLike<RecognitionResult> };
type RecognitionErrorEvent = { error: string };
interface WebRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: RecognitionEvent) => void) | null;
  onerror: ((e: RecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type WebRecognitionCtor = new () => WebRecognition;

function getWebCtor(): WebRecognitionCtor | undefined {
  if (typeof window === "undefined") return undefined;
  const w = window as unknown as {
    SpeechRecognition?: WebRecognitionCtor;
    webkitSpeechRecognition?: WebRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

/**
 * Android yerel konuşma tanıma (@capacitor-community/speech-recognition) + tarayıcı Web Speech yedeği.
 * Konuşma koçunda ve seviye testinde mikrofonla canlı konuşma imkânı sunar.
 */
export function useSpeechRecognition(onText: (final: string, interim: string) => void) {
  const messages = useT().speech;
  const lang = useTargetLanguage().bcp47;
  const fill = useFillLang();
  const native = Capacitor.isNativePlatform();

  const [supported, setSupported] = useState<boolean>(() => (native ? true : Boolean(getWebCtor())));
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onTextRef = useRef(onText);
  const fillRef = useRef(fill);
  const messagesRef = useRef(messages);
  const webRecRef = useRef<WebRecognition | null>(null);
  const finalRef = useRef("");
  const lastPartialRef = useRef("");
  const listenersRef = useRef<PluginListenerHandle[]>([]);
  const nativeActiveRef = useRef(false);

  useEffect(() => {
    onTextRef.current = onText;
    fillRef.current = fill;
    messagesRef.current = messages;
  });

  useEffect(() => {
    if (!native) return;
    SpeechRecognition.available()
      .then(({ available }) => setSupported(Boolean(available)))
      .catch(() => setSupported(false));
  }, [native]);

  const clearNativeListeners = useCallback(async () => {
    const handles = listenersRef.current.splice(0);
    await Promise.all(handles.map((h) => h.remove().catch(() => {})));
  }, []);

  const stop = useCallback(() => {
    if (native) {
      nativeActiveRef.current = false;
      void SpeechRecognition.stop().catch(() => {});
      setListening(false);
      return;
    }
    webRecRef.current?.stop();
  }, [native]);

  useEffect(() => {
    return () => {
      if (native) {
        nativeActiveRef.current = false;
        void SpeechRecognition.stop().catch(() => {});
        void clearNativeListeners();
      } else {
        webRecRef.current?.abort();
      }
    };
  }, [native, clearNativeListeners]);

  const start = useCallback(async () => {
    setError(null);
    finalRef.current = "";
    lastPartialRef.current = "";

    if (native) {
      if (nativeActiveRef.current) return;
      try {
        const perm = await SpeechRecognition.checkPermissions();
        if (perm.speechRecognition !== "granted") {
          const req = await SpeechRecognition.requestPermissions();
          if (req.speechRecognition !== "granted") {
            setError(fillRef.current(messagesRef.current.errors["not-allowed"] ?? "Mikrofon izni verilmedi."));
            return;
          }
        }
        await clearNativeListeners();
        nativeActiveRef.current = true;
        setListening(true);

        const partialHandle = await SpeechRecognition.addListener("partialResults", (data) => {
          const best = data.matches?.[0] ?? "";
          if (best) {
            lastPartialRef.current = best;
            onTextRef.current("", best);
          }
        });
        const stateHandle = await SpeechRecognition.addListener("listeningState", (data) => {
          if (data.status === "stopped") {
            nativeActiveRef.current = false;
            setListening(false);
            if (lastPartialRef.current) {
              onTextRef.current(lastPartialRef.current, "");
            }
          }
        });
        listenersRef.current.push(partialHandle, stateHandle);

        const res = await SpeechRecognition.start({
          language: lang,
          maxResults: 1,
          partialResults: true,
          popup: false,
        });
        if (res?.matches?.[0]) {
          lastPartialRef.current = res.matches[0];
          onTextRef.current(res.matches[0], "");
        }
      } catch (err) {
        nativeActiveRef.current = false;
        setListening(false);
        const msg = err instanceof Error ? err.message : String(err);
        if (!/cancel|abort|no match|speech/i.test(msg)) {
          setError(fillRef.current(messagesRef.current.generic(msg)));
        }
      }
      return;
    }

    const Ctor = getWebCtor();
    if (!Ctor || webRecRef.current) return;
    const rec = new Ctor();
    rec.lang = lang;
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) finalRef.current += r[0].transcript;
        else interim += r[0].transcript;
      }
      onTextRef.current(finalRef.current, interim);
    };
    rec.onerror = (e) => {
      if (e.error !== "no-speech" && e.error !== "aborted") {
        const m = messagesRef.current;
        setError(fillRef.current(m.errors[e.error] ?? m.generic(e.error)));
      }
    };
    rec.onend = () => {
      webRecRef.current = null;
      setListening(false);
    };
    webRecRef.current = rec;
    rec.start();
    setListening(true);
  }, [native, lang, clearNativeListeners]);

  return { supported, listening, error, start, stop };
}
