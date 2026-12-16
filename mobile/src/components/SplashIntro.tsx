import { useEffect, useRef, useState } from "react";
import { LogoMark } from "@/components/logo";
import { cn } from "@/lib/utils";

let splashDone = false;

export function isSplashIntroDone(): boolean {
  return splashDone;
}

type Phase = "init" | "enter" | "expand" | "dock" | "exit" | "done";

/**
 * Uygulama ilk açıldığında bir kez oynayan canlı, vektör-netliğinde açılış animasyonu.
 * 1. Vektör LearnGu logosu + "learngu" yazısı yumuşak mor-mercan ışıltıyla belirir.
 * 2. Altta "Community Edition" açılır.
 * 3. "Community Edition" yukarı çekilip logonun sağına "CE" rozeti olarak yerleşir.
 * 4. Yumuşakça solup ana ekrana geçer (dokunarak anında geçilebilir).
 */
export function SplashIntro() {
  const [phase, setPhase] = useState<Phase>(() => {
    if (splashDone) return "done";
    if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      splashDone = true;
      return "done";
    }
    return "init";
  });
  const timersRef = useRef<number[]>([]);

  function finish() {
    for (const id of timersRef.current) window.clearTimeout(id);
    timersRef.current = [];
    if (!splashDone) {
      splashDone = true;
      window.dispatchEvent(new Event("learngu:splash-done"));
    }
    setPhase("done");
  }

  useEffect(() => {
    if (phase === "done") return;

    const raf = window.requestAnimationFrame(() => setPhase("enter"));
    timersRef.current = [
      window.setTimeout(() => setPhase("expand"), 550),
      window.setTimeout(() => setPhase("dock"), 1700),
      window.setTimeout(() => setPhase("exit"), 2850),
      window.setTimeout(() => finish(), 3300),
    ];

    return () => {
      window.cancelAnimationFrame(raf);
      for (const id of timersRef.current) window.clearTimeout(id);
      timersRef.current = [];
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (phase === "done") return null;

  const entered = phase !== "init";
  const showSubtitle = phase === "expand";
  const dockedCe = phase === "dock" || phase === "exit";
  const exiting = phase === "exit";

  return (
    <div
      role="presentation"
      onClick={finish}
      className={cn(
        "bg-background fixed inset-0 z-100 flex flex-col items-center justify-center overflow-hidden select-none transition-[opacity,transform] duration-450 ease-out",
        exiting ? "pointer-events-none scale-[1.03] opacity-0" : "scale-100 opacity-100",
      )}
    >
      {/* Canlı marka ışıltısı (Açık & Koyu tema uyumlu) */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(62% 48% at 50% 42%, oklch(0.58 0.24 282 / 0.24), transparent 72%), radial-gradient(46% 36% at 72% 28%, oklch(0.72 0.17 38 / 0.16), transparent 68%)",
        }}
      />

      <div
        className={cn(
          "relative z-10 flex flex-col items-center transition-all duration-600 ease-[cubic-bezier(0.22,1,0.36,1)]",
          entered ? "translate-y-0 scale-100 opacity-100" : "translate-y-3 scale-90 opacity-0",
        )}
      >
        {/* Ana logo satırı: [LogoMark] learngu [CE] */}
        <div className="flex items-center gap-3.5">
          <div className="relative">
            <div
              aria-hidden
              className="bg-primary/35 absolute -inset-2 rounded-[26px] blur-xl transition-opacity duration-600"
              style={{ opacity: entered ? 0.9 : 0 }}
            />
            <LogoMark className="relative size-16 rounded-2xl shadow-[0_14px_32px_-8px_oklch(0.48_0.24_282/0.55)]" />
          </div>

          <div className="flex items-center">
            <span className="font-heading text-foreground text-4xl leading-none font-extrabold tracking-tight">
              learn<span className="text-primary">gu</span>
            </span>

            {/* Community Edition daraldığında logonun sağına çekilen CE rozeti */}
            <span
              className={cn(
                "bg-primary text-primary-foreground inline-flex items-center justify-center overflow-hidden rounded-lg font-extrabold tracking-wider whitespace-nowrap shadow-[0_6px_18px_-4px_oklch(0.5_0.24_282/0.6)] transition-all duration-550 ease-[cubic-bezier(0.22,1,0.36,1)]",
                dockedCe
                  ? "ml-2.5 max-w-14 scale-100 px-2 py-1 text-xs opacity-100"
                  : "ml-0 max-w-0 scale-75 px-0 py-1 text-xs opacity-0",
              )}
            >
              CE
            </span>
          </div>
        </div>

        {/* Önce altta beliren, sonra yukarı çekilip CE'ye dönüşen Community Edition yazısı */}
        <div
          className={cn(
            "overflow-hidden transition-all duration-550 ease-[cubic-bezier(0.22,1,0.36,1)]",
            showSubtitle ? "mt-3.5 max-h-10 translate-y-0 opacity-100" : "mt-0 max-h-0 -translate-y-2 opacity-0",
          )}
        >
          <span
            lang="en"
            className="text-primary/85 dark:text-primary/90 inline-block text-xs font-bold tracking-[0.22em]"
          >
            COMMUNITY EDITION
          </span>
        </div>
      </div>
    </div>
  );
}
