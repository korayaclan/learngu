"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useIntlLocale, useLocale, useT } from "@/components/i18n-provider";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { useSpeechRecognition } from "@/hooks/use-speech-recognition";
import { useSpeechSynthesis } from "@/hooks/use-speech-synthesis";
import { useStudyTimer } from "@/hooks/use-study-timer";
import { api } from "@/lib/api-client";
import type { PlacementResultDTO, PlacementStateDTO, PlacementTestDTO } from "@/lib/placement-types";
import { cn } from "@/lib/utils";

type Step = "intro" | "mc" | "speaking" | "submitting" | "result";

/** Yarım kalan test sayfa yenilenince kaybolmasın. */
type Progress = {
  test: PlacementTestDTO;
  answers: Record<string, number | null>;
  speaking: Record<string, string>;
  step: "mc" | "speaking";
  index: number;
};
const STORAGE_KEY = "placement.progress";

function saveProgress(p: Progress | null) {
  if (p) localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
  else localStorage.removeItem(STORAGE_KEY);
}

export function PlacementClient() {
  const t = useT().placement;
  const common = useT().common;
  const [state, setState] = useState<PlacementStateDTO | null>(null);
  const [freshTest, setFreshTest] = useState<PlacementTestDTO | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [step, setStep] = useState<Step>("intro");
  const [result, setResult] = useState<PlacementResultDTO | null>(null);
  const [error, setError] = useState<string | null>(null);
  useStudyTimer("test");

  useEffect(() => {
    api<{ state: PlacementStateDTO; test: PlacementTestDTO }>("/api/placement")
      .then(({ state, test }) => {
        setState(state);
        setFreshTest(test);
        setResult(state.lastResult);
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) {
          const p = JSON.parse(saved) as Progress;
          setProgress(p);
          setStep(p.step);
        } else if (state.lastResult) {
          setStep("result");
        }
      })
      .catch((e: Error) => setError(e.message));
  }, []);

  function update(p: Progress) {
    setProgress(p);
    setStep(p.step);
    saveProgress(p);
  }

  function start() {
    if (!freshTest) return;
    update({ test: freshTest, answers: {}, speaking: {}, step: "mc", index: 0 });
    window.scrollTo({ top: 0 });
  }

  async function submit(p: Progress) {
    setStep("submitting");
    setError(null);
    try {
      const r = await api<PlacementResultDTO>("/api/placement", {
        method: "POST",
        body: JSON.stringify({ answers: p.answers, speaking: p.speaking }),
      });
      saveProgress(null);
      setProgress(null);
      setResult(r);
      setStep("result");
      window.scrollTo({ top: 0 });
    } catch (e) {
      setError((e as Error).message);
      setStep("speaking"); // cevaplar kayıtlı; tekrar denenebilir
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4 p-4 sm:p-6">
      <h1 className="text-3xl font-extrabold">{t.title}</h1>

      {error && (
        <div className="border-destructive/50 bg-destructive/10 text-destructive rounded-md border px-3 py-2 text-sm">
          {error}
        </div>
      )}

      {!state && !error && <p className="text-muted-foreground">{common.loading}</p>}

      {state && step === "intro" && <Intro state={state} onStart={start} />}

      {progress && step === "mc" && <MultipleChoice progress={progress} onChange={update} />}

      {progress && step === "speaking" && (
        <Speaking
          progress={progress}
          onChange={update}
          onSubmit={() => submit(progress)}
          onSkipSpeaking={() => submit({ ...progress, speaking: {} })}
        />
      )}

      {step === "submitting" && (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-10 text-center">
            <p className="animate-pulse text-lg font-medium">{t.evaluating}</p>
            <p className="text-muted-foreground text-sm">{t.evaluatingHint}</p>
          </CardContent>
        </Card>
      )}

      {result && step === "result" && <Result result={result} onRetake={() => setStep("intro")} />}
    </main>
  );
}

function Intro({ state, onStart }: { state: PlacementStateDTO; onStart: () => void }) {
  const t = useT().placement;
  // Masaüstü uygulamada (Electron) tarayıcı konuşma tanıma yok: metinde mikrofondan söz etme
  const micSupported = useSpeechRecognition(() => {}).supported;
  const [skipping, setSkipping] = useState(false);
  const router = useRouter();

  async function skip() {
    setSkipping(true);
    await api("/api/placement/skip", { method: "POST" }).catch(() => {});
    router.push("/");
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{state.lastResult ? t.retake : t.welcome}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm leading-relaxed">
        <p>{t.about}</p>
        <ul className="list-disc pl-5">
          <li>{t.bullet1}</li>
          <li>{micSupported ? t.bullet2 : t.bullet2NoMic}</li>
          <li>{t.bullet3}</li>
        </ul>
        <p className="text-muted-foreground">{t.dontGuess}</p>
        <div className="flex flex-wrap gap-2">
          <Button size="lg" onClick={onStart}>
            {t.start}
          </Button>
          {!state.placementDone && (
            <Button size="lg" variant="outline" onClick={skip} disabled={skipping}>
              {t.skip(state.cefrLevel)}
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function BlankPrompt({ text }: { text: string }) {
  return (
    <p className="text-lg">
      {text.split(/(_{2,})/).map((p, i) =>
        /^_{2,}$/.test(p) ? (
          <span key={i} className="text-primary mx-1 inline-block min-w-12 border-b-2 border-current">
            &nbsp;
          </span>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </p>
  );
}

function MultipleChoice({ progress, onChange }: { progress: Progress; onChange: (p: Progress) => void }) {
  const t = useT().placement;
  const { test, index, answers } = progress;
  const q = test.questions[index];
  const total = test.questions.length;
  const passage = q.passageId ? test.passages.find((p) => p.id === q.passageId) : null;

  function answer(value: number | null) {
    const next = { ...answers, [q.id]: value };
    const done = index + 1 >= total;
    onChange({ ...progress, answers: next, index: done ? 0 : index + 1, step: done ? "speaking" : "mc" });
  }

  return (
    <>
      <ProgressBar value={index} total={total} label={t.question(index + 1, total)} />
      {passage && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">📄 {passage.title}</CardTitle>
          </CardHeader>
          <CardContent data-speak className="leading-relaxed">
            {passage.text}
          </CardContent>
        </Card>
      )}
      <Card>
        <CardContent className="flex flex-col gap-4">
          <BlankPrompt text={q.prompt} />
          <div className="grid gap-2 sm:grid-cols-2">
            {q.options.map((o, i) => (
              <button
                key={`${q.id}-${i}`}
                type="button"
                onClick={() => answer(i)}
                className={cn(
                  "hover:bg-muted rounded-lg border-2 px-3 py-2 text-left transition-colors",
                  answers[q.id] === i && "border-primary",
                )}
              >
                {o}
              </button>
            ))}
          </div>
          <div className="flex items-center justify-between">
            <Button
              variant="ghost"
              size="sm"
              disabled={index === 0}
              onClick={() => onChange({ ...progress, index: index - 1 })}
            >
              {t.back}
            </Button>
            <Button variant="outline" size="sm" onClick={() => answer(null)}>
              {t.dontKnow}
            </Button>
          </div>
        </CardContent>
      </Card>
    </>
  );
}

function Speaking({
  progress,
  onChange,
  onSubmit,
  onSkipSpeaking,
}: {
  progress: Progress;
  onChange: (p: Progress) => void;
  onSubmit: () => void;
  onSkipSpeaking: () => void;
}) {
  const t = useT().placement;
  const locale = useLocale();
  const { test, index } = progress;
  const sq = test.speaking[index];
  const total = test.speaking.length;
  const text = progress.speaking[sq.id] ?? "";
  const words = text.split(/\s+/).filter(Boolean).length;
  const isLast = index + 1 >= total;

  const tts = useSpeechSynthesis("af_heart");
  const micBaseRef = useRef("");
  const setText = (value: string) => onChange({ ...progress, speaking: { ...progress.speaking, [sq.id]: value } });
  const stt = useSpeechRecognition((final, interim) => {
    const spoken = (final + interim).trim();
    const base = micBaseRef.current;
    setText(base && spoken ? `${base} ${spoken}` : base || spoken);
  });

  function toggleMic() {
    if (stt.listening) return stt.stop();
    tts.stop();
    micBaseRef.current = text.trim();
    stt.start();
  }

  function next() {
    stt.stop();
    if (isLast) onSubmit();
    else onChange({ ...progress, index: index + 1 });
  }

  function skipSpeaking() {
    stt.stop();
    tts.stop();
    onSkipSpeaking();
  }

  return (
    <>
      <div className="flex items-end justify-between gap-2">
        <div className="flex-1">
          <ProgressBar value={index} total={total} label={t.speaking(index + 1, total)} />
        </div>
        <Button type="button" variant="outline" size="sm" onClick={skipSpeaking}>
          {t.skipSpeaking}
        </Button>
      </div>
      <Card>
        <CardContent className="flex flex-col gap-3">
          <div className="flex items-start justify-between gap-2">
            <p data-speak className="text-lg font-medium">
              {sq.en}
            </p>
            <button
              type="button"
              onClick={() => (tts.speakingText === sq.en ? tts.stop() : tts.speak(sq.en))}
              className="text-muted-foreground hover:text-foreground shrink-0"
              aria-label={t.listenQuestion}
            >
              {tts.loadingText === sq.en ? "⏳" : tts.speakingText === sq.en ? "⏹" : "🔊"}
            </button>
          </div>
          {locale === "tr" && <p className="text-muted-foreground text-sm">{sq.tr}</p>}
          <Textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={6}
            placeholder={stt.supported ? t.speakPlaceholder : t.typePlaceholder}
          />
          {stt.error && <p className="text-destructive text-sm">{stt.error}</p>}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {stt.supported && (
                <Button variant={stt.listening ? "destructive" : "outline"} onClick={toggleMic}>
                  <span className={cn(stt.listening && "animate-pulse")}>{stt.listening ? t.stop : t.speak}</span>
                </Button>
              )}
              <span className="text-muted-foreground text-xs">{t.words(words)}</span>
            </div>
            <div className="flex gap-2">
              {index > 0 && (
                <Button variant="ghost" onClick={() => onChange({ ...progress, index: index - 1 })}>
                  {t.back}
                </Button>
              )}
              <Button onClick={next}>{isLast ? t.finish : t.next}</Button>
            </div>
          </div>
          {isLast && (
            <p className="text-muted-foreground text-xs">{t.emptySpeaking}</p>
          )}
        </CardContent>
      </Card>
    </>
  );
}

function ProgressBar({ value, total, label }: { value: number; total: number; label: string }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-muted-foreground text-sm">{label}</span>
      <div className="bg-muted h-2 overflow-hidden rounded-full">
        <div className="bg-primary h-full transition-all" style={{ width: `${(value / total) * 100}%` }} />
      </div>
    </div>
  );
}

function Result({ result, onRetake }: { result: PlacementResultDTO; onRetake: () => void }) {
  const t = useT().placement;
  const common = useT().common;
  const intl = useIntlLocale();
  return (
    <>
      <Card className="border-primary/40">
        <CardContent className="flex flex-col items-center gap-3 py-6 text-center">
          <p className="text-muted-foreground text-sm">{t.yourLevel}</p>
          <p className="text-5xl font-bold">{result.cefrLevel}</p>
          {result.nextLevel && (
            <div className="flex w-full max-w-xs flex-col gap-1">
              <div className="bg-muted h-2 overflow-hidden rounded-full">
                <div className="bg-primary h-full" style={{ width: `${result.levelProgress}%` }} />
              </div>
              <span className="text-sm">
                {result.cefrLevel} → {result.nextLevel}: {common.percent(result.levelProgress)}
              </span>
            </div>
          )}
          <p className="text-muted-foreground text-sm">
            {t.mcResult(result.mcCorrect, result.mcTotal)} ·{" "}
            {new Date(result.date).toLocaleDateString(intl, { day: "numeric", month: "long" })}
          </p>
          {result.weakTopics.length > 0 && (
            <div className="flex flex-wrap justify-center gap-1">
              <span className="text-sm">{t.priority}</span>
              {result.weakTopics.map((w) => (
                <Badge key={w.type} variant="secondary">
                  {w.label}
                </Badge>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t.byLevel}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          {result.byLevel.map((l) => (
            <Bar key={l.level} label={l.level} correct={l.correct} total={l.total} />
          ))}
          <hr className="my-1" />
          {result.bySkill.map((s) => (
            <Bar key={s.skill} label={s.label} correct={s.correct} total={s.total} />
          ))}
        </CardContent>
      </Card>

      {result.speaking && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base">{t.speakingTitle}</CardTitle>
            <Badge>{result.speaking.level}</Badge>
          </CardHeader>
          <CardContent className="flex flex-col gap-2 text-sm leading-relaxed">
            <p>👍 {result.speaking.strengthsTr}</p>
            <p>{result.speaking.summaryTr}</p>
            {result.speaking.corrections.map((c, i) => (
              <div key={i} className="bg-muted/50 rounded-md px-3 py-2">
                <p className="line-through opacity-70">{c.original}</p>
                <p className="font-medium">{c.corrected}</p>
                <p className="text-muted-foreground">{c.explanationTr}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {result.review.length > 0 && (
        <details className="rounded-lg border p-3">
          <summary className="cursor-pointer font-medium">{t.review(result.review.length)}</summary>
          <ul className="mt-3 flex flex-col gap-2 text-sm">
            {result.review.map((r, i) => (
              <li key={i} className="bg-muted/50 rounded-md px-3 py-2">
                <p>
                  <Badge variant="outline" className="mr-2">
                    {r.level}
                  </Badge>
                  {r.prompt}
                </p>
                <p>
                  <span className="text-muted-foreground">{t.yourAnswer}</span>
                  {r.given ?? t.dontKnow} · <span className="text-muted-foreground">{t.correct}</span>
                  <span className="font-medium">{r.answer}</span>
                </p>
                <p className="text-muted-foreground">{r.explanationTr}</p>
              </li>
            ))}
          </ul>
        </details>
      )}

      <div className="flex flex-wrap gap-2">
        <Link href="/lesson" className={buttonVariants({ size: "lg" })}>
          {t.startLesson}
        </Link>
        <Link href="/" className={buttonVariants({ size: "lg", variant: "outline" })}>
          {t.home}
        </Link>
        <Button size="lg" variant="ghost" onClick={onRetake}>
          {t.retake}
        </Button>
      </div>
    </>
  );
}

function Bar({ label, correct, total }: { label: string; correct: number; total: number }) {
  const pct = total ? Math.round((correct / total) * 100) : 0;
  return (
    <div className="flex items-center gap-3 text-sm">
      <span className="w-20 shrink-0">{label}</span>
      <div className="bg-muted h-2 flex-1 overflow-hidden rounded-full">
        <div
          className={cn("h-full", pct >= 70 ? "bg-green-500" : pct >= 40 ? "bg-amber-500" : "bg-red-500")}
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="text-muted-foreground w-12 text-right">
        {correct}/{total}
      </span>
    </div>
  );
}
