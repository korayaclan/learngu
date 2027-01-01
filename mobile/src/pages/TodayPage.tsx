import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AudioLines, ChevronRight, Headphones } from "lucide-react";
import { AlphabetHomeCard } from "@/app/alphabet/alphabet-home-card";
import { BetaBadge } from "@/components/beta-badge";
import { BlockIcon } from "@/components/block-icon";
import { useLocale, useT } from "@/components/i18n-provider";
import { Logo } from "@/components/logo";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { getToday, type TodayBlock } from "@/lib/dashboard";
import { INTL_LOCALE, type Messages } from "@/lib/i18n";
import { getActiveProfile, type Profile } from "@/lib/profile";
import { needsSetup } from "@/lib/settings";
import { getTargetLanguage } from "@/lib/target-languages";
import { cn } from "@/lib/utils";
import { useMobileRouter } from "../router";

const ISSUES_URL = "https://github.com/berke-turk/learngu/issues";

type TodayData = Awaited<ReturnType<typeof getToday>>;

function languageName(code: string, locale: keyof typeof INTL_LOCALE) {
  try {
    const n = new Intl.DisplayNames([INTL_LOCALE[locale]], { type: "language" }).of(code);
    return n ? n.charAt(0).toLocaleUpperCase(INTL_LOCALE[locale]) + n.slice(1) : null;
  } catch {
    return null;
  }
}

export function TodayPage() {
  const router = useRouter();
  const { refreshKey } = useMobileRouter();
  const locale = useLocale();
  const m = useT();
  const [data, setData] = useState<{ profile: Profile; today: TodayData } | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const profile = await getActiveProfile();
      if (cancelled) return;
      if (!profile) {
        router.replace("/profiles?new=1");
        return;
      }
      if (!profile.nativeLanguage) {
        router.replace(`/profiles?edit=${profile.id}`);
        return;
      }
      const today = await getToday();
      if (cancelled) return;
      if (!today.placementDone) {
        router.replace("/placement");
        return;
      }
      setData({ profile, today });
    })();
    return () => {
      cancelled = true;
    };
  }, [router, refreshKey]);

  if (!data) {
    return (
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4 p-4 sm:p-6">
        <p className="text-muted-foreground">{m.common.loading}</p>
      </main>
    );
  }

  const { profile, today: t } = data;
  const target = getTargetLanguage(profile.targetLanguage);
  const targetName = languageName(target.code, locale) ?? target.native;
  const now = new Date(t.date);
  const date = now.toLocaleDateString(INTL_LOCALE[locale], {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  const pct = t.plannedMinutes ? Math.round((t.doneMinutes / t.plannedMinutes) * 100) : 0;
  const greeting = m.today.greeting(now.getHours());

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4 p-4 sm:p-6">
      <section className="brand-glow -mx-4 -mt-4 flex flex-col gap-4 px-4 pt-6 pb-2 sm:-mx-6 sm:-mt-6 sm:rounded-b-3xl sm:px-6">
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <Logo markClassName="size-8" textClassName="text-2xl" />
            <p className="text-muted-foreground text-sm font-medium capitalize">{date}</p>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-3xl font-extrabold">
              {greeting}
              {profile.name ? ` ${profile.name}` : ""} 👋
            </h1>
            <div className="flex items-center gap-2 text-sm">
              <span
                title={m.today.longestStreak(t.streak.longest)}
                className="bg-coral/15 text-foreground inline-flex items-center gap-1 rounded-full px-3 py-1 font-semibold"
              >
                🔥 {m.today.streakDays(t.streak.current)}
              </span>
              <Link
                href="/progress"
                className="bg-card ring-foreground/10 hover:bg-accent inline-flex items-center gap-1 rounded-full px-3 py-1 font-semibold ring-1 transition-colors"
              >
                {t.level}
                {t.nextLevel && (
                  <span className="text-muted-foreground font-medium">
                    → {t.nextLevel} {m.common.percent(t.levelProgress)}
                  </span>
                )}
              </Link>
            </div>
          </div>
        </div>

        <Card>
          <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-5">
            <div className="flex items-center gap-4 sm:contents">
              <ProgressRing pct={pct} label={m.today.progressLabel} percent={m.common.percent} />
              <div className="flex min-w-0 flex-1 flex-col gap-0.5 sm:hidden">
                <p className="text-lg font-bold">
                  {t.doneMinutes}{" "}
                  <span className="text-muted-foreground font-medium">/ {m.common.minutes(t.plannedMinutes)}</span>
                </p>
                <p className="text-muted-foreground text-sm">
                  {t.remainingMinutes > 0
                    ? m.today.minutesLeft(t.remainingMinutes, !t.streak.todayDone && t.streak.current > 0)
                    : m.today.allDone}
                </p>
              </div>
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-3">
              <div className="hidden sm:block">
                <p className="text-lg font-bold">
                  {t.doneMinutes}{" "}
                  <span className="text-muted-foreground font-medium">/ {m.common.minutes(t.plannedMinutes)}</span>
                </p>
                <p className="text-muted-foreground text-sm">
                  {t.remainingMinutes > 0
                    ? m.today.minutesLeft(t.remainingMinutes, !t.streak.todayDone && t.streak.current > 0)
                    : m.today.allDone}
                </p>
              </div>
              {t.next?.href ? (
                <Link
                  href={t.next.href}
                  className={cn(
                    buttonVariants({ size: "lg" }),
                    "h-auto min-h-11 w-full whitespace-normal rounded-full px-5 py-2.5 text-center shadow-[0_10px_24px_-10px_oklch(0.5_0.235_283/0.65)] sm:w-fit",
                  )}
                >
                  <BlockIcon block={t.next.key} className="size-4 shrink-0" />
                  <span>
                    {(t.doneMinutes === 0 ? m.today.startWith : m.today.continueWith)(
                      m.blocks[t.next.key as keyof Messages["blocks"]],
                    )}
                  </span>
                </Link>
              ) : (
                <p className="text-sm">{m.today.blocksDone}</p>
              )}
            </div>
          </CardContent>
        </Card>
      </section>

      {needsSetup() && (
        <div className="bg-card ring-primary/25 flex flex-wrap items-center justify-between gap-3 rounded-2xl p-3.5 text-sm ring-1">
          <div className="min-w-0 flex-1">
            <p className="font-semibold">
              {locale === "tr" ? "Çevrimdışı mod (API bağlı değil)" : "Offline mode (no API connected)"}
            </p>
            <p className="text-muted-foreground text-xs">
              {locale === "tr"
                ? "Kartlar (kelime = anlam), Seviye Testi, İlerleme ve Alfabe API olmadan çalışır. Ders, Okuma ve Konuşma koçu için ücretsiz bir API anahtarı ekleyebilirsin."
                : "Cards (word = meaning), Placement Test, Progress and Alphabet work without an API. Add a free API key for AI Lessons, Reading and Speaking Coach."}
            </p>
          </div>
          <Link href="/setup" className={buttonVariants({ size: "sm" })}>
            {locale === "tr" ? "API Ekle" : "Add API"}
          </Link>
        </div>
      )}

      {target.beta && (
        <p className="rounded-xl border border-amber-300/60 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
          <BetaBadge className="mr-1.5 align-middle" />
          {m.profiles.betaNote(targetName)}{" "}
          <a href={ISSUES_URL} target="_blank" rel="noreferrer" className="font-semibold underline">
            {m.profiles.betaReport}
          </a>
        </p>
      )}

      {target.alphabetCourse && <AlphabetHomeCard profileId={profile.id} />}

      <Link
        href="/live"
        className="bg-card ring-primary/20 hover:bg-accent/60 flex items-center justify-between gap-3 rounded-2xl p-3.5 ring-1 transition-colors"
      >
        <div className="flex min-w-0 items-center gap-3">
          <span className="bg-primary/12 text-primary flex size-10 shrink-0 items-center justify-center rounded-xl">
            <AudioLines className="size-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <p className="truncate text-sm font-bold">
                {locale === "tr" ? "Canlı Sesli Sohbet" : "Live Voice Chat"}
              </p>
              <span className="bg-primary/10 text-primary rounded-full px-1.5 py-0.5 text-[10px] font-bold">
                {needsSetup() ? (locale === "tr" ? "API" : "API") : "LIVE"}
              </span>
            </div>
            <p className="text-muted-foreground truncate text-xs">
              {needsSetup()
                ? locale === "tr"
                  ? "Ücretsiz API anahtarı ekleyince aktif olur"
                  : "Activates when you add a free API key"
                : locale === "tr"
                  ? "AI ile karşılıklı, yazmadan sesli konuş"
                  : "Hands-free spoken conversation with AI"}
            </p>
          </div>
        </div>
        <ChevronRight className="text-muted-foreground size-4 shrink-0" aria-hidden />
      </Link>

      <Link
        href="/practice"
        className="bg-card ring-foreground/10 hover:bg-accent/60 flex items-center justify-between gap-3 rounded-2xl p-3.5 ring-1 transition-colors"
      >
        <div className="flex min-w-0 items-center gap-3">
          <span className="bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 flex size-10 shrink-0 items-center justify-center rounded-xl">
            <Headphones className="size-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <p className="truncate text-sm font-bold">
                {locale === "tr" ? "Çevrimdışı Pratik" : "Offline Practice"}
              </p>
              <span className="bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 rounded-full px-1.5 py-0.5 text-[10px] font-bold">
                {locale === "tr" ? "API YOK" : "OFFLINE"}
              </span>
            </div>
            <p className="text-muted-foreground truncate text-xs">
              {locale === "tr"
                ? "Boşluk Doldurma · Dikte · Kulak Eğitimi"
                : "Cloze · Dictation · Ear Training"}
            </p>
          </div>
        </div>
        <ChevronRight className="text-muted-foreground size-4 shrink-0" aria-hidden />
      </Link>

      <h2 className="mt-2 text-lg font-bold">{m.today.program}</h2>
      <ol className="grid gap-3 sm:grid-cols-2">
        {t.blocks.map((b, i) => (
          <li key={b.key}>
            <BlockRow block={b} index={i + 1} isNext={t.next?.key === b.key} m={m} />
          </li>
        ))}
      </ol>
    </main>
  );
}

function ProgressRing({ pct, label, percent }: { pct: number; label: string; percent: (n: number) => string }) {
  const r = 34;
  const c = 2 * Math.PI * r;
  const value = Math.min(100, Math.max(0, pct));
  return (
    <div
      className="relative size-20 shrink-0 sm:size-24"
      role="progressbar"
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
    >
      <svg viewBox="0 0 80 80" className="size-full -rotate-90">
        <circle cx="40" cy="40" r={r} fill="none" strokeWidth="8" className="stroke-muted" />
        <circle
          cx="40"
          cy="40"
          r={r}
          fill="none"
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - value / 100)}
          className="stroke-primary transition-[stroke-dashoffset] duration-700"
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-lg font-extrabold sm:text-xl">
        {percent(value)}
      </span>
    </div>
  );
}

const STATUS_CLASS: Record<TodayBlock["status"], string> = {
  done: "bg-success/15 text-success",
  in_progress: "bg-coral/15 text-foreground",
  todo: "bg-muted text-muted-foreground",
  soon: "bg-muted text-muted-foreground",
};

function BlockRow({ block: b, index, isNext, m }: { block: TodayBlock; index: number; isNext: boolean; m: Messages }) {
  const status = {
    label: m.today.status[b.status],
    className: STATUS_CLASS[b.status],
  };
  const pct = b.status === "done" ? 100 : Math.min(100, Math.round((b.minutesDone / b.minutes) * 100));
  const content = (
    <div
      className={cn(
        "bg-card ring-foreground/[0.07] flex h-full items-center gap-3 rounded-2xl p-4 ring-1 transition-all",
        b.href && "hover:-translate-y-0.5 hover:shadow-[0_12px_30px_-18px_oklch(0.3_0.1_285/0.4)]",
        isNext && "ring-primary/60 ring-2",
        b.status === "soon" && "opacity-55",
      )}
    >
      <span
        className="flex size-12 shrink-0 items-center justify-center rounded-xl"
        style={{
          background: `color-mix(in oklch, ${b.color} 16%, transparent)`,
          color: b.color,
        }}
        aria-hidden
      >
        <BlockIcon block={b.key} className="size-6" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate font-semibold">
            <span className="text-muted-foreground mr-1 text-xs">{index}.</span>
            {m.blocks[b.key as keyof Messages["blocks"]]}
          </span>
          <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold", status.className)}>
            {status.label}
          </span>
        </div>
        <div className="text-muted-foreground flex items-baseline justify-between gap-2 text-xs">
          <span className="truncate">{b.detail}</span>
          <span className="shrink-0 tabular-nums">
            {b.minutesDone}/{m.common.minutes(b.minutes)}
          </span>
        </div>
        {b.status !== "soon" && (
          <div className="bg-muted h-1.5 overflow-hidden rounded-full">
            <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: b.color }} />
          </div>
        )}
      </div>
    </div>
  );
  return b.href ? (
    <Link href={b.href} className="block h-full rounded-2xl">
      {content}
    </Link>
  ) : (
    content
  );
}
