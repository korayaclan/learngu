"use client";

// "Yazarak çalış" modu: anlamdan kelimeyi yaz → (yanlışsa bir kez doğru yaz) → örnek cümleyi dinleyip yaz → puan.
// Plan: docs/yol-haritasi/09-yazarak-kelime.md · karşılaştırma kuralları: lib/typing.ts

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Lightbulb, Volume2 } from "lucide-react";
import { useFillLang, useT } from "@/components/i18n-provider";
import { TargetKeys, useTargetInput } from "@/components/target-keys";
import { Button } from "@/components/ui/button";
import type { useSpeechSynthesis } from "@/hooks/use-speech-synthesis";
import type { CardDTO } from "@/lib/card-types";
import {
  clozeSentence,
  compareTyped,
  correctPrefixLength,
  isComplete,
  isSpellingSlip,
  suggestRating,
  type Grade,
  type LetterState,
} from "@/lib/typing";
import { cn } from "@/lib/utils";

type Phase = "word" | "wordOk" | "fix" | "sentence" | "rate";

const SLOW = 0.7;

const RATING_STYLE: Record<Grade, string> = {
  1: "border-red-300 hover:bg-red-50 dark:hover:bg-red-950",
  2: "border-orange-300 hover:bg-orange-50 dark:hover:bg-orange-950",
  3: "border-green-300 hover:bg-green-50 dark:hover:bg-green-950",
  4: "border-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950",
};

/** Telefon klavyesinin otomatik düzeltmesi ve büyük harfi oyunu bozar */
const NO_AUTOCORRECT = {
  autoCapitalize: "none",
  autoCorrect: "off",
  autoComplete: "off",
  spellCheck: false,
} as const;

export function TypingCard({
  card,
  tts,
  busy,
  onRate,
}: {
  card: CardDTO;
  tts: ReturnType<typeof useSpeechSynthesis>;
  busy: boolean;
  onRate: (rating: Grade, typing?: { typed: string }) => void;
}) {
  const m = useT().cards;
  const t = m.typing;
  const L = useFillLang();
  const word = card.front;
  const letters = useMemo(() => [...word], [word]);
  const cloze = useMemo(() => clozeSentence(card.example, word), [card.example, word]);

  const [phase, setPhase] = useState<Phase>("word");
  const [typed, setTyped] = useState("");
  const [firstAttempt, setFirstAttempt] = useState<string | null>(null);
  const [hints, setHints] = useState(0);
  const [usedAudio, setUsedAudio] = useState(false);
  const [gaveUp, setGaveUp] = useState(false);
  const [synonym, setSynonym] = useState(false);
  const [firstMs, setFirstMs] = useState(0);

  const inputRef = useRef<HTMLInputElement>(null);
  const keys = useTargetInput();
  const startRef = useRef(0);
  useEffect(() => {
    startRef.current = performance.now();
  }, []);

  // Her adımda yazma alanına odaklan (rate adımında klavye kısayolları devrede)
  useEffect(() => {
    if (phase !== "rate") inputRef.current?.focus();
  }, [phase]);

  const { speak, autoRead } = tts;

  const afterWord = useCallback(() => {
    setTyped("");
    setPhase(card.example ? "sentence" : "rate");
  }, [card.example]);

  // Doğru yazınca kelime okunur ve kısa bir "Doğru!" anından sonra cümleye geçilir
  useEffect(() => {
    if (phase !== "wordOk") return;
    if (autoRead) speak(word);
    const id = setTimeout(afterWord, 900);
    return () => clearTimeout(id);
  }, [phase, word, autoRead, speak, afterWord]);

  // Cümle adımı başlayınca cümle okunur (dikte)
  useEffect(() => {
    if (phase === "sentence") speak(card.example);
  }, [phase, card.example, speak]);

  const check = useCallback(
    (value: string) => {
      setFirstMs(performance.now() - startRef.current);
      if (isComplete(word, value)) {
        setPhase("wordOk");
        return;
      }
      setFirstAttempt(value);
      setTyped("");
      setPhase("fix");
    },
    [word],
  );

  function onWordInput(value: string) {
    const v = [...value].slice(0, letters.length).join("");
    setTyped(v);
    // Bütün kutular dolunca kendiliğinden kontrol et
    if ([...v].length === letters.length) check(v);
  }

  function onFixInput(value: string) {
    const v = [...value].slice(0, letters.length).join("");
    setTyped(v);
    if (isComplete(word, v)) afterWord();
  }

  function onSentenceInput(value: string) {
    const v = [...value].slice(0, [...card.example].length + 3).join("");
    setTyped(v);
    if (isComplete(card.example, v)) {
      setTyped(card.example);
      setPhase("rate");
    }
  }

  function hint() {
    const k = correctPrefixLength(word, typed);
    const next = letters.slice(0, k + 1).join("");
    setHints((h) => h + 1);
    setTyped(next);
    if (k + 1 >= letters.length) check(next);
    inputRef.current?.focus();
  }

  function listenWord() {
    setUsedAudio(true);
    speak(word);
    inputRef.current?.focus();
  }

  function dontKnow() {
    setGaveUp(true);
    setFirstMs(performance.now() - startRef.current);
    setTyped("");
    setPhase("fix");
  }

  function acceptSynonym() {
    setSynonym(true);
    afterWord();
  }

  const result = {
    firstTryCorrect: firstAttempt === null && !gaveUp,
    slip: firstAttempt !== null && isSpellingSlip(word, firstAttempt),
    hints,
    usedAudio,
    gaveUp,
    synonym,
    ms: firstMs,
  };
  const suggested = suggestRating(result, word);

  const rate = useCallback(
    (g: Grade) => {
      if (busy) return;
      // Yazım hatası kaydı için ilk deneme gönderilir (eşanlamlı kabul edildiyse gönderilmez)
      onRate(g, firstAttempt && !synonym ? { typed: firstAttempt } : undefined);
    },
    [busy, onRate, firstAttempt, synonym],
  );

  // Puan adımında: Enter önerilen puan, 1–4 seçim
  useEffect(() => {
    if (phase !== "rate") return;
    function onKey(e: KeyboardEvent) {
      if ((e.target as HTMLElement).closest("input, textarea")) return;
      if (e.key === "Enter") {
        e.preventDefault();
        rate(suggested);
      } else if (["1", "2", "3", "4"].includes(e.key)) {
        rate(Number(e.key) as Grade);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, rate, suggested]);

  // İlk denemede renk yok (blind); düzeltmede harf harf; sonra hepsi doğru
  const wordStates: LetterState[] =
    phase === "fix" ? compareTyped(word, typed) : letters.map(() => (phase === "word" ? "pending" : "correct"));
  const wordShown = phase === "word" || phase === "fix" ? typed : word;

  return (
    <div className="flex w-full flex-col items-center gap-4">
      {/* İpucu: emoji + ana dildeki anlam */}
      <div className="flex flex-col items-center gap-1.5">
        {card.emoji && (
          <span className="text-6xl leading-none" aria-hidden>
            {card.emoji}
          </span>
        )}
        {(() => {
          const mWarn = card.back.match(/^(.*?)\s*\(\s*(⚠️[^)]+)\)\s*$/);
          const cleanMeaning = mWarn ? mWarn[1].trim() : card.back;
          const trapNote = mWarn ? mWarn[2].trim() : null;
          return (
            <>
              <p className="text-2xl font-semibold leading-snug">{cleanMeaning}</p>
              {trapNote && (
                <p className="rounded-full bg-amber-500/12 px-3 py-1 text-xs font-medium text-amber-900 ring-1 ring-amber-500/25 dark:text-amber-200">
                  {trapNote}
                </p>
              )}
            </>
          );
        })()}
        {phase === "word" && <p className="text-muted-foreground text-sm">{L(t.typeWord)}</p>}
      </div>

      {/* Kelime kutuları; görünmez giriş alanı üstlerinde (dokununca klavye açılır) */}
      <div className="relative w-full">
        <LetterBoxes
          letters={letters}
          shown={wordShown}
          states={wordStates}
          ghost={phase === "fix" ? letters : null}
          blind={phase === "word"}
          caret={phase === "word" || phase === "fix" ? [...typed].length : -1}
        />
        {(phase === "word" || phase === "fix") && (
          <input
            ref={inputRef}
            value={typed}
            onChange={(e) => {
              const v = keys.transform(e.target.value);
              if (phase === "word") onWordInput(v);
              else onFixInput(v);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && phase === "word" && typed.trim()) {
                e.preventDefault();
                check(typed);
              }
            }}
            aria-label={`${t.inputLabel} · ${t.letters(letters.filter((c) => c !== " ").length)}`}
            className="absolute inset-0 h-full w-full cursor-text opacity-0"
            {...NO_AUTOCORRECT}
          />
        )}
      </div>

      {(phase === "word" || phase === "fix") && <TargetKeys inputRef={inputRef} input={keys} />}

      {phase === "word" && (
        <>
          <p className="text-muted-foreground text-xs">{t.letters(letters.filter((c) => c !== " ").length)}</p>
          <div className="flex flex-wrap justify-center gap-2">
            <Button variant="outline" size="sm" className="gap-1.5" onClick={listenWord}>
              <Volume2 className="size-3.5" aria-hidden />
              <span>{t.listen}</span>
            </Button>
            <Button variant="outline" size="sm" className="gap-1.5" onClick={hint}>
              <Lightbulb className="size-3.5" aria-hidden />
              <span>{t.hintLetter}</span>
            </Button>
            <Button variant="ghost" size="sm" onClick={dontKnow}>
              {t.dontKnow}
            </Button>
            <Button size="sm" disabled={!typed.trim()} onClick={() => check(typed)}>
              {t.check}
            </Button>
          </div>
        </>
      )}

      {phase === "wordOk" && <p className="font-semibold text-green-700 dark:text-green-400">✓ {t.correct}</p>}

      {phase === "fix" && (
        <div className="flex flex-col items-center gap-2 text-center">
          <p className="text-sm">{gaveUp ? t.wordIs : t.notQuite}</p>
          {firstAttempt && (
            <p className="text-muted-foreground text-sm">
              {t.youWrote}
              <span className="font-mono line-through">{firstAttempt}</span>
            </p>
          )}
          <div className="flex flex-wrap justify-center gap-2">
            <Button variant="outline" size="sm" className="gap-1.5" onClick={() => speak(word)}>
              <Volume2 className="size-3.5" aria-hidden />
              <span>{m.readAloud}</span>
            </Button>
            {firstAttempt && !isSpellingSlip(word, firstAttempt) && (
              <Button variant="ghost" size="sm" onClick={acceptSynonym}>
                {t.synonym}
              </Button>
            )}
          </div>
        </div>
      )}

      {phase === "sentence" && (
        <Sentence
          example={card.example}
          translation={card.exampleTr}
          target={cloze}
          typed={typed}
          inputRef={inputRef}
          onInput={(v) => onSentenceInput(keys.transform(v))}
          tts={tts}
          onSkip={() => setPhase("rate")}
        />
      )}
      {phase === "sentence" && <TargetKeys inputRef={inputRef} input={keys} />}

      {phase === "rate" && (
        <>
          {card.example && (
            <div className="flex flex-col gap-1">
              <p className="text-muted-foreground italic" data-speak>
                {card.example}
              </p>
              {card.exampleTr && <p className="text-muted-foreground/80 text-sm">{card.exampleTr}</p>}
            </div>
          )}
          <p className="text-sm font-medium">{t.rateTitle}</p>
          <div className="grid w-full grid-cols-4 gap-2">
            {([1, 2, 3, 4] as Grade[]).map((g) => (
              <button
                key={g}
                type="button"
                disabled={busy}
                onClick={() => rate(g)}
                className={cn(
                  "flex flex-col items-center rounded-lg border-2 px-1 py-2 text-sm transition-colors disabled:opacity-50",
                  RATING_STYLE[g],
                  g === suggested && "ring-primary ring-2 ring-offset-2",
                )}
              >
                <span className="font-medium">{m.ratings[g]}</span>
                <span className="text-muted-foreground text-xs">{card.intervals[g]}</span>
                {g === suggested && <span className="text-primary text-[10px] font-semibold">{t.suggested}</span>}
              </button>
            ))}
          </div>
          <p className="text-muted-foreground hidden text-xs sm:block">{t.rateKeys}</p>
        </>
      )}
    </div>
  );
}

/** Harf kutuları: kelimeler kendi içinde bölünmeden satıra sığar. */
function LetterBoxes({
  letters,
  shown,
  states,
  ghost,
  blind,
  caret,
}: {
  letters: string[];
  shown: string;
  states: LetterState[];
  /** Düzeltme adımında doğru harfler soluk gösterilir, üzerine yazılır */
  ghost: string[] | null;
  /** İlk denemede renk yok: yazdığın kontrol edilene kadar doğru/yanlış görünmez */
  blind: boolean;
  caret: number;
}) {
  const typedChars = [...shown];
  const groups: number[][] = [[]];
  letters.forEach((c, i) => {
    if (c === " ") groups.push([]);
    else groups[groups.length - 1].push(i);
  });
  return (
    <div className="flex w-full flex-wrap justify-center gap-x-4 gap-y-2" aria-hidden>
      {groups.map((g, gi) => {
        const isLong = g.length >= 9;
        return (
          <div
            key={gi}
            className={cn(
              "flex max-w-full justify-center",
              isLong ? "w-full gap-[3px] sm:w-auto sm:gap-1" : "gap-1",
            )}
          >
            {g.map((i) => {
              const ch = typedChars[i];
              const state = states[i];
              return (
                <span
                  key={i}
                  className={cn(
                    "flex items-center justify-center rounded-md border-b-4 font-mono transition-colors",
                    isLong
                      ? "h-10 min-w-0 max-w-9 flex-1 text-lg sm:h-12 sm:w-10 sm:flex-none sm:text-2xl"
                      : "h-12 w-9 text-2xl sm:w-10",
                    "bg-muted/50 border-muted-foreground/30",
                    i === caret && "border-primary",
                    !blind &&
                      state === "correct" &&
                      "border-green-500 bg-green-50 text-green-800 dark:bg-green-950 dark:text-green-300",
                    !blind &&
                      state === "wrong" &&
                      "border-red-500 bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300",
                  )}
                >
                  {ch ?? (ghost ? <span className="text-muted-foreground/40">{ghost[i]}</span> : "")}
                </span>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

/** Dikte: cümle soluk görünür, kartın kelimesi gizli; duyduğunu üzerine yazarsın. */
function Sentence({
  example,
  translation,
  target,
  typed,
  inputRef,
  onInput,
  tts,
  onSkip,
}: {
  example: string;
  /** Ana dildeki çevirisi: duyduğunu anlamaya yardım eder (İngilizcesini vermez) */
  translation: string | null;
  target: ReturnType<typeof clozeSentence>;
  typed: string;
  inputRef: React.RefObject<HTMLInputElement | null>;
  onInput: (v: string) => void;
  tts: ReturnType<typeof useSpeechSynthesis>;
  onSkip: () => void;
}) {
  const t = useT().cards.typing;
  const chars = [...example];
  const states = compareTyped(example, typed);
  const typedLen = [...typed].length;
  const hiddenFrom = target ? [...target.before].length : -1;
  const hiddenTo = target ? hiddenFrom + [...target.target].length : -1;

  return (
    <div className="flex w-full flex-col items-center gap-3">
      <p className="text-sm font-medium">{t.sentenceTitle}</p>
      <div className="relative w-full">
        <p
          className="bg-muted/40 rounded-lg px-4 py-3 text-left font-mono text-lg leading-relaxed break-words"
          aria-hidden
        >
          {chars.map((c, i) => {
            const hidden = i >= hiddenFrom && i < hiddenTo && i >= typedLen;
            return (
              <span
                key={i}
                className={cn(
                  i === typedLen && "border-primary border-b-2",
                  i >= typedLen && "text-muted-foreground/50",
                  states[i] === "correct" && "text-green-700 dark:text-green-400",
                  states[i] === "wrong" && "rounded-sm bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300",
                )}
              >
                {hidden ? (c === " " ? " " : "_") : c}
              </span>
            );
          })}
        </p>
        <input
          ref={inputRef}
          value={typed}
          onChange={(e) => onInput(e.target.value)}
          aria-label={t.sentenceTitle}
          className="absolute inset-0 h-full w-full cursor-text opacity-0"
          {...NO_AUTOCORRECT}
        />
      </div>
      {translation && <p className="text-muted-foreground text-sm">{translation}</p>}
      <div className="flex flex-wrap justify-center gap-2">
        <Button variant="outline" size="sm" className="gap-1.5" onClick={() => tts.speak(example)}>
          <Volume2 className="size-3.5" aria-hidden />
          <span>{t.listenAgain}</span>
        </Button>
        <Button variant="outline" size="sm" onClick={() => tts.speak(example, undefined, SLOW)}>
          🐢 {t.slow}
        </Button>
        <Button variant="ghost" size="sm" onClick={onSkip}>
          {t.skipSentence}
        </Button>
      </div>
    </div>
  );
}
