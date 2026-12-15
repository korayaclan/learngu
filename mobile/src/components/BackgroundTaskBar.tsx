import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CheckCircle2, X } from "lucide-react";
import { useLocale } from "@/components/i18n-provider";
import {
  cancelBgTask,
  dismissBgTask,
  dismissDoneTasksForPath,
  getBgTasks,
  subscribeBgTasks,
  type BgTask,
} from "../engine/bg-tasks";

/**
 * Ders, Okuma veya Kelime kartı üretimi sürerken ekranı kilitlemeden üstte görünen ince durum şeridi.
 * Kullanıcı başka sekmelere geçse de işlem arka planda devam eder; hazır olunca tek dokunuşla açabilir
 * veya istediği an "İptal" ile durdurabilir.
 */
export function BackgroundTaskBar() {
  const pathname = usePathname();
  const locale = useLocale();
  const isTr = locale === "tr";
  const [tasks, setTasks] = useState<readonly BgTask[]>(() => getBgTasks());
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    setTasks(getBgTasks());
    return subscribeBgTasks(() => setTasks([...getBgTasks()]));
  }, []);

  // Kullanıcı zaten ilgili sekmedeyse tamamlanan bildirimi otomatik kapat
  useEffect(() => {
    dismissDoneTasksForPath(pathname);
  }, [pathname, tasks.length]);

  const hasRunning = tasks.some((t) => t.status === "running");
  useEffect(() => {
    if (!hasRunning) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [hasRunning]);

  // Aynı sekmedeki tamamlanmış görevleri gösterme (kullanıcı zaten sonucu görüyor)
  const visible = tasks.filter((t) => !(t.status === "done" && t.href === pathname) && t.status !== "error");
  if (visible.length === 0) return null;

  return (
    <div className="mx-auto flex w-full max-w-2xl shrink-0 flex-col gap-1.5 px-3 pt-1.5 sm:px-6">
      {visible.map((task) => {
        if (task.status === "running") {
          const secs = Math.max(0, Math.floor((now - task.startedAt) / 1000));
          return (
            <div
              key={task.id}
              role="status"
              aria-live="polite"
              className="bg-primary/10 ring-primary/30 text-foreground flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs ring-1"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="bg-primary size-2 shrink-0 animate-pulse rounded-full" aria-hidden />
                <div className="min-w-0">
                  <p className="truncate font-semibold">
                    {isTr ? task.labelTr : task.labelEn}{" "}
                    <span className="text-muted-foreground font-normal tabular-nums">({secs} {isTr ? "sn" : "s"})</span>
                  </p>
                  <p className="text-muted-foreground truncate text-[11px]">
                    {isTr
                      ? "Diğer sekmelere geçebilirsin, arka planda devam eder."
                      : "You can switch tabs — it keeps preparing in the background."}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => cancelBgTask(task.id)}
                className="bg-card/90 ring-foreground/15 hover:bg-destructive/10 hover:text-destructive shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 transition-colors"
              >
                {isTr ? "İptal" : "Cancel"}
              </button>
            </div>
          );
        }

        if (task.status === "done") {
          return (
            <div
              key={task.id}
              role="status"
              className="bg-success/15 ring-success/35 text-foreground flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs ring-1"
            >
              <div className="flex min-w-0 items-center gap-2">
                <CheckCircle2 className="text-success size-4 shrink-0" aria-hidden />
                <span className="truncate font-semibold">{isTr ? task.doneTr : task.doneEn}</span>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <Link
                  href={task.href}
                  onClick={() => dismissBgTask(task.id)}
                  className="bg-primary text-primary-foreground rounded-full px-2.5 py-1 text-[11px] font-semibold"
                >
                  {isTr ? "Aç →" : "Open →"}
                </Link>
                <button
                  type="button"
                  onClick={() => dismissBgTask(task.id)}
                  aria-label={isTr ? "Kapat" : "Dismiss"}
                  className="text-muted-foreground hover:text-foreground inline-flex size-6 items-center justify-center rounded-full"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            </div>
          );
        }

        // cancelled
        return (
          <div
            key={task.id}
            role="status"
            className="bg-muted/80 ring-foreground/10 text-muted-foreground flex items-center justify-between gap-2 rounded-xl px-3 py-1.5 text-xs ring-1"
          >
            <span>{isTr ? "Hazırlama iptal edildi." : "Preparation cancelled."}</span>
          </div>
        );
      })}
    </div>
  );
}
