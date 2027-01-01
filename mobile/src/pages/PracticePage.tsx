import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Ear,
  Keyboard,
  Puzzle,
  RotateCcw,
  Shuffle,
  Turtle,
  Volume2,
  XCircle,
} from "lucide-react";
import { useLocale } from "@/components/i18n-provider";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useSpeechSynthesis } from "@/hooks/use-speech-synthesis";
import { compareTyped, isComplete } from "@/lib/typing";
import { cn } from "@/lib/utils";
import { CLOZE_CATEGORY_LABELS, CLOZE_SENTENCES, type ClozeSentence } from "../data/cloze-sentences";
import { MINIMAL_PAIR_LABELS, MINIMAL_PAIRS, type MinimalPair } from "../data/minimal-pairs";
import {
  ACCENT_CHANGED_EVENT,
  getEnglishAccent,
  setEnglishAccent,
  type EnglishAccent,
} from "../engine/study-helpers";

type Tab = "cloze" | "dictation" | "ear";

function shuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function PracticePage() {
  const locale = useLocale();
  const isTr = locale === "tr";
  const [tab, setTab] = useState<Tab>("cloze");
  const { speak, stop, speakingText } = useSpeechSynthesis();
  const [accent, setAccent] = useState<EnglishAccent>(() => getEnglishAccent());

  useEffect(() => {
    const onAccent = () => setAccent(getEnglishAccent());
    window.addEventListener(ACCENT_CHANGED_EVENT, onAccent);
    return () => window.removeEventListener(ACCENT_CHANGED_EVENT, onAccent);
  }, []);

  useEffect(() => () => stop(), [stop, tab]);

  function handleAccent(next: EnglishAccent) {
    setAccent(next);
    setEnglishAccent(next);
  }

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4 p-4 pb-10 sm:p-6">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Link
            href="/"
            className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "h-9 px-2.5")}
            aria-label={isTr ? "Geri" : "Back"}
          >
            <ArrowLeft className="size-4" />
          </Link>
          <div>
            <h1 className="text-xl font-extrabold leading-tight">
              {isTr ? "Çevrimdışı Pratik" : "Offline Practice"}
            </h1>
            <p className="text-muted-foreground text-xs">
              {isTr
                ? "API gerektirmez · tamamen cihazda çalışır"
                : "No API needed · runs 100% on device"}
            </p>
          </div>
        </div>
        <div className="bg-muted inline-flex shrink-0 items-center gap-0.5 rounded-full p-0.5">
          {(["en-US", "en-GB"] as const).map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => handleAccent(code)}
              className={
                accent === code
                  ? "bg-primary text-primary-foreground rounded-full px-2.5 py-1 text-[11px] font-bold transition-colors"
                  : "text-muted-foreground hover:text-foreground rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors"
              }
            >
              {code === "en-US" ? "US" : "UK"}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-muted grid grid-cols-3 gap-1 rounded-2xl p-1">
        {(
          [
            { id: "cloze", icon: Puzzle, label: isTr ? "Boşluk" : "Cloze" },
            { id: "dictation", icon: Keyboard, label: isTr ? "Dikte" : "Dictation" },
            { id: "ear", icon: Ear, label: isTr ? "Kulak" : "Ear" },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={cn(
                "flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-xs font-bold transition-all",
                active
                  ? "bg-background text-primary shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Icon className="size-3.5 shrink-0" aria-hidden />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </div>

      {tab === "cloze" && (
        <ClozeTab
          isTr={isTr}
          accent={accent}
          speakingText={speakingText}
          speak={(t, speed) => void speak(t, accent, speed)}
        />
      )}
      {tab === "dictation" && (
        <DictationTab
          isTr={isTr}
          accent={accent}
          speakingText={speakingText}
          speak={(t, speed) => void speak(t, accent, speed)}
        />
      )}
      {tab === "ear" && (
        <EarTrainingTab
          isTr={isTr}
          accent={accent}
          speak={(t, speed) => void speak(t, accent, speed)}
        />
      )}
    </main>
  );
}

type AudioProps = {
  isTr: boolean;
  accent: EnglishAccent;
  speakingText?: string | null;
  speak: (text: string, speed?: number) => void;
};

function ClozeTab({ isTr, speak }: AudioProps) {
  const [deck, setDeck] = useState<ClozeSentence[]>(() => shuffle(CLOZE_SENTENCES));
  const [index, setIndex] = useState(0);
  const [chosen, setChosen] = useState<string | null>(null);
  const [score, setScore] = useState({ correct: 0, total: 0 });

  const item = deck[index % deck.length];
  const answered = chosen !== null;
  const isCorrect = chosen === item.answer;

  function select(opt: string) {
    if (answered) return;
    setChosen(opt);
    setScore((s) => ({ correct: s.correct + (opt === item.answer ? 1 : 0), total: s.total + 1 }));
    speak(item.full, 0.95);
  }

  function next() {
    setChosen(null);
    setIndex((i) => i + 1);
  }

  function reshuffle() {
    setDeck(shuffle(CLOZE_SENTENCES));
    setIndex(0);
    setChosen(null);
    setScore({ correct: 0, total: 0 });
  }

  const [before, after] = item.sentence.split("___");

  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Badge variant="secondary">{item.level}</Badge>
            <Badge variant="outline">{CLOZE_CATEGORY_LABELS[item.category]}</Badge>
          </div>
          <div className="flex items-center gap-2 text-xs font-semibold tabular-nums">
            <span className="text-muted-foreground">
              {score.correct}/{score.total}
            </span>
            <button
              type="button"
              onClick={reshuffle}
              className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 rounded-full p-1"
              title={isTr ? "Karıştır ve sıfırla" : "Shuffle & reset"}
            >
              <Shuffle className="size-3.5" />
            </button>
          </div>
        </div>

        <p className="text-lg font-semibold leading-relaxed">
          {before}
          <span
            className={cn(
              "mx-1 inline-block min-w-16 rounded-lg border-b-2 px-2 py-0.5 text-center font-bold",
              !answered && "border-primary/60 bg-primary/8 text-primary",
              answered && isCorrect && "border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
              answered && !isCorrect && "border-rose-500 bg-rose-500/15 text-rose-700 dark:text-rose-300",
            )}
          >
            {answered ? item.answer : "…"}
          </span>
          {after}
        </p>

        <p className="text-muted-foreground text-sm">{item.tr}</p>

        <div className="grid grid-cols-3 gap-2">
          {item.options.map((opt) => {
            const picked = chosen === opt;
            const right = opt === item.answer;
            return (
              <button
                key={opt}
                type="button"
                disabled={answered}
                onClick={() => select(opt)}
                className={cn(
                  "rounded-xl border px-3 py-2.5 text-sm font-bold transition-all",
                  !answered && "bg-card hover:bg-accent active:scale-[0.98]",
                  answered && right && "border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
                  answered && picked && !right && "border-rose-500 bg-rose-500/15 text-rose-700 dark:text-rose-300",
                  answered && !picked && !right && "opacity-50",
                )}
              >
                {opt}
              </button>
            );
          })}
        </div>

        {answered && (
          <div className="bg-muted/60 flex flex-col gap-2 rounded-xl p-3 text-sm">
            <div className="flex items-center gap-1.5 font-bold">
              {isCorrect ? (
                <>
                  <CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400" />
                  <span>{isTr ? "Doğru!" : "Correct!"}</span>
                </>
              ) : (
                <>
                  <XCircle className="size-4 text-rose-600 dark:text-rose-400" />
                  <span>
                    {isTr ? `Doğrusu: ${item.answer}` : `Answer: ${item.answer}`}
                  </span>
                </>
              )}
            </div>
            <p className="text-muted-foreground text-xs leading-relaxed">{item.noteTr}</p>
            <div className="flex items-center justify-between gap-2 pt-1">
              <div className="flex gap-1.5">
                <Button type="button" size="sm" variant="outline" onClick={() => speak(item.full, 0.95)}>
                  <Volume2 className="size-3.5" />
                  {isTr ? "Dinle" : "Listen"}
                </Button>
                <Button type="button" size="sm" variant="outline" onClick={() => speak(item.full, 0.75)}>
                  <Turtle className="size-3.5" />
                  0.75x
                </Button>
              </div>
              <Button type="button" size="sm" onClick={next}>
                {isTr ? "Sonraki" : "Next"} →
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function DictationTab({ isTr, speak }: AudioProps) {
  const [deck, setDeck] = useState<ClozeSentence[]>(() => shuffle(CLOZE_SENTENCES));
  const [index, setIndex] = useState(0);
  const [typed, setTyped] = useState("");
  const [checked, setChecked] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [score, setScore] = useState({ correct: 0, total: 0 });

  const item = deck[index % deck.length];
  const letterStates = useMemo(() => compareTyped(item.full, typed), [item.full, typed]);
  const perfect = isComplete(item.full, typed);

  function checkAnswer() {
    if (!typed.trim() || checked) return;
    setChecked(true);
    setScore((s) => ({ correct: s.correct + (perfect ? 1 : 0), total: s.total + 1 }));
  }

  function next() {
    setTyped("");
    setChecked(false);
    setRevealed(false);
    setIndex((i) => i + 1);
  }

  function reshuffle() {
    setDeck(shuffle(CLOZE_SENTENCES));
    setIndex(0);
    setTyped("");
    setChecked(false);
    setRevealed(false);
    setScore({ correct: 0, total: 0 });
  }

  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Badge variant="secondary">{item.level}</Badge>
            <span className="text-muted-foreground text-xs">
              {isTr ? "Dinle ve duyduğun cümleyi yaz" : "Listen and type what you hear"}
            </span>
          </div>
          <div className="flex items-center gap-2 text-xs font-semibold tabular-nums">
            <span className="text-muted-foreground">
              {score.correct}/{score.total}
            </span>
            <button
              type="button"
              onClick={reshuffle}
              className="text-muted-foreground hover:text-foreground rounded-full p-1"
              title={isTr ? "Karıştır ve sıfırla" : "Shuffle & reset"}
            >
              <Shuffle className="size-3.5" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" onClick={() => speak(item.full, 0.95)}>
            <Volume2 className="size-4" />
            {isTr ? "Cümleyi Dinle" : "Play Sentence"}
          </Button>
          <Button type="button" variant="outline" onClick={() => speak(item.full, 0.72)}>
            <Turtle className="size-4" />
            {isTr ? "Yavaş (0.72x)" : "Slow (0.72x)"}
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={() => setRevealed((r) => !r)}>
            {revealed ? (isTr ? "Gizle" : "Hide") : isTr ? "Metni göster" : "Reveal"}
          </Button>
        </div>

        {(revealed || checked) && (
          <div className="bg-muted/60 rounded-xl p-3 text-sm">
            <p className="font-semibold">{item.full}</p>
            <p className="text-muted-foreground mt-0.5 text-xs">{item.tr}</p>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            checkAnswer();
          }}
          className="flex flex-col gap-2"
        >
          <Input
            value={typed}
            onChange={(e) => {
              setTyped(e.target.value);
              if (checked) setChecked(false);
            }}
            placeholder={isTr ? "Duyduğun cümleyi buraya yaz…" : "Type the sentence here…"}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
          />
          {typed.length > 0 && (
            <p className="text-muted-foreground flex flex-wrap font-mono text-xs">
              {[...item.full].map((ch, i) => {
                const st = letterStates[i];
                if (st === "pending") return null;
                return (
                  <span
                    key={i}
                    className={
                      st === "correct"
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "bg-rose-500/20 text-rose-700 dark:text-rose-300"
                    }
                  >
                    {typed[i] ?? ch}
                  </span>
                );
              })}
            </p>
          )}
          <div className="flex items-center justify-between gap-2 pt-1">
            {!checked ? (
              <Button type="submit" disabled={!typed.trim()}>
                {isTr ? "Kontrol Et" : "Check"}
              </Button>
            ) : (
              <div className="flex items-center gap-1.5 text-sm font-bold">
                {perfect ? (
                  <>
                    <CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400" />
                    <span>{isTr ? "Harika, tam doğru!" : "Spot on!"}</span>
                  </>
                ) : (
                  <>
                    <XCircle className="size-4 text-rose-600 dark:text-rose-400" />
                    <span>{isTr ? "Küçük fark var, kontrol et." : "Almost! Compare above."}</span>
                  </>
                )}
              </div>
            )}
            <Button type="button" variant="outline" size="sm" onClick={next}>
              {isTr ? "Sonraki" : "Next"} →
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

function EarTrainingTab({ isTr, speak }: AudioProps) {
  const [deck, setDeck] = useState<MinimalPair[]>(() => shuffle(MINIMAL_PAIRS));
  const [index, setIndex] = useState(0);
  const [targetSide, setTargetSide] = useState<"a" | "b">(() => (Math.random() < 0.5 ? "a" : "b"));
  const [chosen, setChosen] = useState<"a" | "b" | null>(null);
  const [score, setScore] = useState({ correct: 0, total: 0 });

  const pair = deck[index % deck.length];
  const targetWord = targetSide === "a" ? pair.a : pair.b;
  const answered = chosen !== null;
  const isCorrect = chosen === targetSide;

  function playTarget(speed = 0.95) {
    speak(targetWord, speed);
  }

  function pick(side: "a" | "b") {
    if (answered) return;
    setChosen(side);
    setScore((s) => ({ correct: s.correct + (side === targetSide ? 1 : 0), total: s.total + 1 }));
  }

  function next() {
    setChosen(null);
    setTargetSide(Math.random() < 0.5 ? "a" : "b");
    setIndex((i) => i + 1);
  }

  function reshuffle() {
    setDeck(shuffle(MINIMAL_PAIRS));
    setIndex(0);
    setChosen(null);
    setTargetSide(Math.random() < 0.5 ? "a" : "b");
    setScore({ correct: 0, total: 0 });
  }

  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2">
          <Badge variant="outline">
            {isTr ? MINIMAL_PAIR_LABELS[pair.category].tr : MINIMAL_PAIR_LABELS[pair.category].en}
          </Badge>
          <div className="flex items-center gap-2 text-xs font-semibold tabular-nums">
            <span className="text-muted-foreground">
              {score.correct}/{score.total}
            </span>
            <button
              type="button"
              onClick={reshuffle}
              className="text-muted-foreground hover:text-foreground rounded-full p-1"
              title={isTr ? "Karıştır ve sıfırla" : "Shuffle & reset"}
            >
              <Shuffle className="size-3.5" />
            </button>
          </div>
        </div>

        <p className="text-muted-foreground text-sm">
          {isTr
            ? "Sesi dinle ve hangi kelimeyi duyduğunu seç."
            : "Listen closely and pick the word you heard."}
        </p>

        <div className="flex flex-wrap gap-2">
          <Button type="button" onClick={() => playTarget(0.95)}>
            <Volume2 className="size-4" />
            {isTr ? "Sesi Çal" : "Play Word"}
          </Button>
          <Button type="button" variant="outline" onClick={() => playTarget(0.72)}>
            <Turtle className="size-4" />
            {isTr ? "Yavaş" : "Slow"}
          </Button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          {(["a", "b"] as const).map((side) => {
            const word = side === "a" ? pair.a : pair.b;
            const ipa = side === "a" ? pair.ipaA : pair.ipaB;
            const isTarget = side === targetSide;
            const picked = chosen === side;
            return (
              <button
                key={side}
                type="button"
                disabled={answered}
                onClick={() => pick(side)}
                className={cn(
                  "flex flex-col items-center gap-1 rounded-2xl border p-4 text-center transition-all",
                  !answered && "bg-card hover:bg-accent active:scale-[0.98]",
                  answered && isTarget && "border-emerald-500 bg-emerald-500/15",
                  answered && picked && !isTarget && "border-rose-500 bg-rose-500/15",
                  answered && !picked && !isTarget && "opacity-50",
                )}
              >
                <span className="text-xl font-extrabold">{word}</span>
                <span className="text-muted-foreground font-mono text-xs">{ipa}</span>
              </button>
            );
          })}
        </div>

        {answered && (
          <div className="bg-muted/60 flex flex-col gap-2 rounded-xl p-3 text-sm">
            <div className="flex items-center gap-1.5 font-bold">
              {isCorrect ? (
                <>
                  <CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400" />
                  <span>{isTr ? `Doğru! "${targetWord}"` : `Correct! "${targetWord}"`}</span>
                </>
              ) : (
                <>
                  <XCircle className="size-4 text-rose-600 dark:text-rose-400" />
                  <span>
                    {isTr
                      ? `Okunan kelime: "${targetWord}"`
                      : `It was "${targetWord}"`}
                  </span>
                </>
              )}
            </div>
            <p className="text-muted-foreground text-xs leading-relaxed">
              {isTr ? pair.tipTr : pair.tipEn}
            </p>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex gap-1.5">
                <Button type="button" size="sm" variant="outline" onClick={() => speak(pair.a, 0.9)}>
                  <RotateCcw className="size-3.5" />
                  {pair.a}
                </Button>
                <Button type="button" size="sm" variant="outline" onClick={() => speak(pair.b, 0.9)}>
                  <RotateCcw className="size-3.5" />
                  {pair.b}
                </Button>
              </div>
              <Button type="button" size="sm" onClick={next}>
                {isTr ? "Sonraki" : "Next"} →
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
