"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Square, Volume2, X } from "lucide-react";
import { useSpeechSynthesis } from "@/hooks/use-speech-synthesis";
import { api } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import { useNativeLanguage, useT } from "@/components/i18n-provider";
import { getLanguage } from "@/lib/languages";

type Selected = { text: string; context: string; voice?: string; x: number; y: number };

type Translation = { translationTr: string; baseForm: string; noteTr: string; callId: number | null };

type Panel = {
  text: string;
  result?: Translation;
  error?: string;
  rating?: "good" | "bad";
  card?: { state: "adding" } | { state: "done"; message: string } | { state: "error"; message: string };
};

const WORD_CHAR = /[\p{L}\p{N}'’-]/u;

/**
 * Sürükleyerek seçerken kelime kolayca yarıdan kesilir ("e you looking").
 * Seçimin iki ucunu kelime sınırına genişletip metni döndürür; ekrandaki seçime dokunmaz.
 */
function wholeWords(range: Range) {
  const r = range.cloneRange();
  const { startContainer: sc, endContainer: ec } = r;
  if (sc.nodeType === Node.TEXT_NODE) {
    const t = sc.textContent ?? "";
    let i = r.startOffset;
    while (i > 0 && WORD_CHAR.test(t[i - 1]) && WORD_CHAR.test(t[i] ?? "")) i--;
    r.setStart(sc, i);
  }
  if (ec.nodeType === Node.TEXT_NODE) {
    const t = ec.textContent ?? "";
    let i = r.endOffset;
    while (i < t.length && WORD_CHAR.test(t[i]) && WORD_CHAR.test(t[i - 1] ?? "")) i++;
    r.setEnd(ec, i);
  }
  return r.toString().replace(/\s+/g, " ").trim();
}

const MAX_CHARS = 600;
const MAX_CARD_CHARS = 40; // uzun cümleler kart olmaz; kelime ve kalıplar olur
const BUTTON = 36;
const TOOLBAR_W = BUTTON * 2 + 4;
const PANEL_W = 320;

/**
 * Seçili metin araçları: İngilizce bir metnin bir kısmını seçince altında iki düğme çıkar.
 * - 🔊 yalnızca seçilen kısmı seslendirir (telaffuz çalışmak için)
 * - TR seçilen kelimeyi, kalıbı ya da cümleyi bağlamına göre Türkçeye çevirir; istenirse kartlara ekler
 * Yalnızca `data-speak` ile işaretli (İngilizce) alanlarda çalışır.
 * Ses: en yakın `data-speak-voice` (ör. sohbetteki karakterin sesi), yoksa varsayılan.
 */
export function SelectionSpeaker() {
  const m = useT();
  const t = m.selection;
  const native = useNativeLanguage();
  const nativeName = getLanguage(native).name;
  const tts = useSpeechSynthesis("af_heart");
  const [sel, setSel] = useState<Selected | null>(null);
  useEffect(() => {
    window.dispatchEvent(new CustomEvent("learngu:word-selected", { detail: sel?.text ?? "" }));
  }, [sel?.text]);
  const [panel, setPanel] = useState<Panel | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  // Düğmeye basılırken (özellikle dokunmatikte) seçim kaybolabilir; o an araç çubuğunu gizleme.
  const pressing = useRef(false);
  const playing = useRef(false);
  const panelText = useRef<string | null>(null);
  const cache = useRef(new Map<string, Translation>());

  useEffect(() => {
    panelText.current = panel?.text ?? null;
  }, [panel]);

  const read = useCallback(() => {
    const s = window.getSelection();
    const text = s?.rangeCount ? wholeWords(s.getRangeAt(0)) : "";
    const area = (n: Node | null | undefined) =>
      (n instanceof Element ? n : n?.parentElement)?.closest<HTMLElement>("[data-speak]") ?? null;
    const a = area(s?.anchorNode);

    if (!s || !s.rangeCount || !text || text.length > MAX_CHARS || !a || a !== area(s.focusNode)) {
      // Seçim yokken araç çubuğu; basılıyorsa, ses çalıyorsa ya da çeviri paneli açıksa kalır.
      if (!pressing.current && !playing.current && !panelText.current) setSel(null);
      return;
    }
    if (panelText.current && panelText.current !== text) setPanel(null); // yeni seçim: eski çeviri kapanır
    const range = s.getRangeAt(0);
    const rects = range.getClientRects();
    const last = rects[rects.length - 1] ?? range.getBoundingClientRect();
    setSel({
      text,
      context: (a.textContent ?? "").replace(/\s+/g, " ").trim(),
      voice: a.closest<HTMLElement>("[data-speak-voice]")?.dataset.speakVoice || undefined,
      // Seçimin bittiği satırın hemen altı (telefonda sistemin kopyala menüsü genelde üstte çıkar)
      x: Math.min(window.innerWidth - TOOLBAR_W - 4, Math.max(4, last.right - TOOLBAR_W / 2)),
      y: Math.min(window.innerHeight - BUTTON - 4, last.bottom + 6),
    });
  }, []);

  const close = useCallback(() => {
    setPanel(null);
    panelText.current = null;
    if (!window.getSelection()?.toString().trim()) setSel(null);
  }, []);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(read, 120);
    };
    const release = () => {
      pressing.current = false;
    };
    // Panelin dışına basınca panel kapanır (yeni bir seçim de böyle başlar).
    const outside = (e: PointerEvent) => {
      if (panelText.current && !rootRef.current?.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && panelText.current) close();
    };
    document.addEventListener("selectionchange", schedule);
    window.addEventListener("scroll", schedule, true);
    window.addEventListener("resize", schedule);
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", release);
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("selectionchange", schedule);
      window.removeEventListener("scroll", schedule, true);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("pointerup", release);
      window.removeEventListener("pointercancel", release);
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("keydown", onKey);
    };
  }, [read, close]);

  // Okuma bitince seçim de kalmadıysa araç çubuğunu kaldır.
  useEffect(() => {
    playing.current = Boolean(tts.speakingText || tts.loadingText);
    if (!playing.current) read();
  }, [tts.speakingText, tts.loadingText, read]);

  async function translate(s: Selected) {
    if (panel?.text === s.text) return close(); // ikinci basış: kapat
    const key = `${s.text}\n${s.context}`;
    const cached = cache.current.get(key);
    panelText.current = s.text;
    setPanel({ text: s.text, result: cached });
    if (cached) return;
    try {
      const result = await api<Translation>("/api/translate", {
        method: "POST",
        body: JSON.stringify({ text: s.text, context: s.context }),
      });
      cache.current.set(key, result);
      setPanel((p) => (p?.text === s.text ? { ...p, result } : p));
    } catch (e) {
      setPanel((p) => (p?.text === s.text ? { ...p, error: (e as Error).message } : p));
    }
  }

  async function rate(rating: "good" | "bad") {
    const callId = panel?.result?.callId;
    if (!panel || !callId) return;
    const next = panel.rating === rating ? null : rating;
    setPanel({ ...panel, rating: next ?? undefined });
    await api(`/api/ai-calls/${callId}/rating`, { method: "POST", body: JSON.stringify({ rating: next }) }).catch(
      () => undefined,
    );
  }

  async function addToCards() {
    if (!panel?.result) return;
    const word = panel.result.baseForm.trim() || panel.text;
    const text = panel.text;
    setPanel({ ...panel, card: { state: "adding" } });
    try {
      const card = await api<{ front: string; back: string; created: boolean }>("/api/cards", {
        method: "POST",
        body: JSON.stringify({ word }),
      });
      const message = card.created ? t.addedToCards(card.front, card.back) : t.alreadyInCards(card.front);
      setPanel((p) => (p?.text === text ? { ...p, card: { state: "done", message } } : p));
    } catch (e) {
      setPanel((p) => (p?.text === text ? { ...p, card: { state: "error", message: (e as Error).message } } : p));
    }
  }

  const [isCompact, setIsCompact] = useState(false);

  useEffect(() => {
    const check = () => {
      const coarse = window.matchMedia?.("(pointer: coarse)").matches ?? false;
      setIsCompact(coarse || window.innerWidth < 640);
    };
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  if (!sel) return null;
  const active = tts.speakingText === sel.text;
  const loading = tts.loadingText === sel.text;
  const open = panel?.text === sel.text ? panel : null;
  // Masaüstünde ekranın alt kısmındaysa panel araç çubuğunun üstünde açılır.
  const above = sel.y > window.innerHeight - 260;
  const panelLeft = Math.min(window.innerWidth - Math.min(PANEL_W, window.innerWidth - 8) - 4, Math.max(4, sel.x + TOOLBAR_W - PANEL_W));

  const pressGuard = (e: React.PointerEvent) => {
    e.preventDefault(); // seçimi bozmadan bas
    pressing.current = true;
  };

  const dismissAll = () => {
    pressing.current = false;
    tts.stop();
    setPanel(null);
    panelText.current = null;
    setSel(null);
    try {
      window.getSelection()?.removeAllRanges();
    } catch {
      // ignore
    }
  };

  const translationContent = open && (
    <>
      <div className="flex items-start justify-between gap-2">
        <p className="text-muted-foreground line-clamp-2 italic">“{open.text}”</p>
        <button
          type="button"
          onClick={close}
          className="text-muted-foreground hover:text-foreground -mt-1 px-1"
          aria-label={t.closeTranslation}
        >
          ✕
        </button>
      </div>

      {open.error ? (
        <p className="text-destructive">{open.error}</p>
      ) : !open.result ? (
        <p className="text-muted-foreground animate-pulse">{t.translating}</p>
      ) : (
        <>
          <p className="text-base font-medium">{open.result.translationTr}</p>
          {open.result.baseForm && open.result.baseForm.toLowerCase() !== open.text.toLowerCase() && (
            <p className="text-muted-foreground text-xs">
              {t.baseForm}
              <span className="text-foreground font-medium">{open.result.baseForm}</span>
            </p>
          )}
          {open.result.noteTr && <p className="text-muted-foreground">{open.result.noteTr}</p>}

          <div className="flex items-center justify-between gap-2 border-t pt-2">
            {open.result.baseForm || open.text.length <= MAX_CARD_CHARS ? (
              open.card?.state === "done" ? (
                <span className="text-xs text-green-700 dark:text-green-400">{open.card.message}</span>
              ) : (
                <button
                  type="button"
                  onClick={addToCards}
                  disabled={open.card?.state === "adding"}
                  className="text-primary text-xs font-semibold underline disabled:opacity-50"
                >
                  {open.card?.state === "adding" ? t.preparingCard : m.common.addToCards}
                </button>
              )
            ) : (
              <span />
            )}
            {open.result.callId && (
              <span className="flex">
                {(
                  [
                    { value: "good", icon: "👍", label: t.goodTranslation },
                    { value: "bad", icon: "👎", label: t.badTranslation },
                  ] as const
                ).map((o) => (
                  <button
                    key={o.value}
                    type="button"
                    onClick={() => rate(o.value)}
                    aria-label={o.label}
                    aria-pressed={open.rating === o.value}
                    title={o.label}
                    className={cn(
                      "rounded-md px-1 py-0.5 text-xs transition",
                      open.rating === o.value
                        ? "bg-muted opacity-100"
                        : "opacity-30 grayscale hover:opacity-80 hover:grayscale-0",
                    )}
                  >
                    {o.icon}
                  </button>
                ))}
              </span>
            )}
          </div>
          {open.card?.state === "error" && <p className="text-destructive text-xs">{open.card.message}</p>}
        </>
      )}
    </>
  );

  // Mobilde / dokunmatikte Android seçim tutamaçlarıyla ve sistem kopyala menüsüyle çakışmaması için
  // araç çubuğu alt gezinti çubuğunun hemen üstünde sabit ve ferah bir kapsül olarak açılır.
  if (isCompact) {
    return (
      <div
        ref={rootRef}
        className="pointer-events-none fixed inset-x-0 z-[70] flex flex-col items-center gap-2 px-3 select-none"
        style={{ bottom: "calc(var(--nav-bottom, 4.75rem) + 0.75rem)" }}
      >
        {open && (
          <div
            role="dialog"
            aria-label={t.translation}
            className="bg-popover text-popover-foreground pointer-events-auto flex w-full max-w-md flex-col gap-2 rounded-2xl border p-3.5 text-sm shadow-xl"
          >
            {translationContent}
          </div>
        )}
        <div
          role="toolbar"
          aria-label={t.selected}
          className="bg-popover/95 text-popover-foreground ring-foreground/12 pointer-events-auto flex w-full max-w-md items-center gap-2 rounded-full px-3 py-1.5 shadow-lg ring-1 backdrop-blur-md"
        >
          <span className="text-muted-foreground min-w-0 flex-1 truncate pl-1 text-xs italic">“{sel.text}”</span>
          <button
            type="button"
            className={cn(
              "bg-muted/80 hover:bg-muted inline-flex h-8 shrink-0 items-center gap-1 rounded-full px-3 text-xs font-semibold transition-colors",
              loading && "animate-pulse",
            )}
            onPointerDown={pressGuard}
            onClick={() => {
              pressing.current = false;
              if (active || loading) tts.stop();
              else tts.speak(sel.text, sel.voice);
            }}
            aria-label={active ? t.stopReading : t.speakSelection}
            title={active ? t.stop : t.speakSelected}
          >
            <span>
              {active && !loading ? (
                <Square className="size-3.5 fill-current" aria-hidden />
              ) : (
                <Volume2 className="size-4" aria-hidden />
              )}
            </span>
          </button>
          <button
            type="button"
            className={cn(
              "inline-flex h-8 shrink-0 items-center gap-1 rounded-full px-3 text-xs font-semibold transition-colors",
              open ? "bg-primary text-primary-foreground" : "bg-primary/12 text-primary hover:bg-primary/20",
            )}
            onPointerDown={pressGuard}
            onClick={() => {
              pressing.current = false;
              void translate(sel);
            }}
            aria-label={t.translateLabel(nativeName)}
            aria-expanded={Boolean(open)}
            title={t.translationTitle(nativeName)}
          >
            <span lang="en">{native.toUpperCase()}</span>
          </button>
          <button
            type="button"
            onPointerDown={pressGuard}
            onClick={dismissAll}
            className="text-muted-foreground hover:text-foreground inline-flex size-7 shrink-0 items-center justify-center rounded-full text-xs"
            aria-label={t.closeTranslation}
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div ref={rootRef}>
      <div
        className="fixed z-[60] flex gap-1 select-none"
        style={{ left: sel.x, top: sel.y }}
        role="toolbar"
        aria-label={t.selected}
      >
        <button
          type="button"
          style={{ width: BUTTON, height: BUTTON }}
          className={cn(
            "bg-background hover:bg-muted flex items-center justify-center rounded-full border text-base shadow-md transition-colors",
            loading && "animate-pulse",
          )}
          onPointerDown={pressGuard}
          onClick={() => {
            pressing.current = false;
            if (active || loading) tts.stop();
            else tts.speak(sel.text, sel.voice);
          }}
          aria-label={active ? t.stopReading : t.speakSelection}
          title={active ? t.stop : t.speakSelected}
        >
          {active && !loading ? (
            <Square className="size-3.5 fill-current" aria-hidden />
          ) : (
            <Volume2 className="size-4" aria-hidden />
          )}
        </button>
        <button
          type="button"
          style={{ width: BUTTON, height: BUTTON }}
          className={cn(
            "flex items-center justify-center rounded-full border text-xs font-semibold shadow-md transition-colors",
            open ? "bg-primary text-primary-foreground" : "bg-background hover:bg-muted",
          )}
          onPointerDown={pressGuard}
          onClick={() => {
            pressing.current = false;
            void translate(sel);
          }}
          aria-label={t.translateLabel(nativeName)}
          aria-expanded={Boolean(open)}
          title={t.translationTitle(nativeName)}
        >
          <span lang="en">{native.toUpperCase()}</span>
        </button>
      </div>

      {open && (
        <div
          role="dialog"
          aria-label={t.translation}
          className="bg-popover text-popover-foreground fixed z-[60] flex flex-col gap-2 rounded-lg border p-3 text-sm shadow-lg"
          style={{
            left: panelLeft,
            width: Math.min(PANEL_W, window.innerWidth - 8),
            ...(above ? { bottom: window.innerHeight - sel.y + 6 } : { top: sel.y + BUTTON + 6 }),
          }}
        >
          {translationContent}
        </div>
      )}
    </div>
  );
}
