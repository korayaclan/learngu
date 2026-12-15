/**
 * Uzun süren AI üretim işlemlerini (Günlük ders, Dinleme+okuma, Kelime kartı)
 * sayfa değişimlerinden bağımsız olarak takip eden hafif arka plan görev yöneticisi.
 * Kullanıcı başka sekmeye geçse bile işlem sürer, üst şeritten izlenebilir veya iptal edilebilir.
 */

export type BgTaskKind = "lesson" | "reading" | "card";
export type BgTaskStatus = "running" | "done" | "error" | "cancelled";

export type BgTask = {
  id: number;
  kind: BgTaskKind;
  labelTr: string;
  labelEn: string;
  doneTr: string;
  doneEn: string;
  href: string;
  startedAt: number;
  finishedAt: number | null;
  status: BgTaskStatus;
  error?: string;
};

export class CancelledTaskError extends Error {
  constructor() {
    super("İşlem iptal edildi.");
    this.name = "CancelledTaskError";
  }
}

let nextTaskId = 1;
let tasks: BgTask[] = [];
const cancelledIds = new Set<number>();
const listeners = new Set<() => void>();

function emit() {
  for (const fn of listeners) {
    try {
      fn();
    } catch {
      // dinleyici hatası motoru etkilemesin
    }
  }
}

export function subscribeBgTasks(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getBgTasks(): readonly BgTask[] {
  return tasks;
}

export function startBgTask(opts: {
  kind: BgTaskKind;
  labelTr: string;
  labelEn: string;
  doneTr: string;
  doneEn: string;
  href: string;
}): number {
  const id = nextTaskId++;
  // Aynı türde eski tamamlanmış/hatalı bildirimi temizle
  tasks = [
    ...tasks.filter((t) => !(t.kind === opts.kind && t.status !== "running")),
    {
      id,
      kind: opts.kind,
      labelTr: opts.labelTr,
      labelEn: opts.labelEn,
      doneTr: opts.doneTr,
      doneEn: opts.doneEn,
      href: opts.href,
      startedAt: Date.now(),
      finishedAt: null,
      status: "running",
    },
  ];
  emit();
  return id;
}

export function isBgTaskCancelled(id: number): boolean {
  return cancelledIds.has(id);
}

/** Aktif bir ders/okuma/kart üretimi iptal edildiyse kalan AI çağrılarını hemen kesmek için. */
export function isAiTaskCancelled(aiTask?: string): boolean {
  if (!aiTask) return false;
  let kind: BgTaskKind | null = null;
  if (aiTask.startsWith("lesson.")) kind = "lesson";
  else if (aiTask.startsWith("reading.")) kind = "reading";
  else if (aiTask === "cards.draft") kind = "card";
  if (!kind) return false;
  // Bu türde hâlâ çalışan bir görev varsa iptal edilmemiştir
  const active = tasks.find((t) => t.kind === kind && t.status === "running");
  if (active) return cancelledIds.has(active.id);
  // Yakın zamanda (son 60 sn) iptal edilmiş aynı tür görev varsa ara adımı durdur
  const recentCancelled = tasks.find(
    (t) => t.kind === kind && t.status === "cancelled" && t.finishedAt !== null && Date.now() - t.finishedAt < 60_000,
  );
  return Boolean(recentCancelled);
}

export function cancelBgTask(id: number) {
  cancelledIds.add(id);
  tasks = tasks.map((t) =>
    t.id === id && t.status === "running"
      ? { ...t, status: "cancelled", finishedAt: Date.now() }
      : t,
  );
  emit();
  // İptal bildirimi kısa süre sonra kendiliğinden kaybolsun
  setTimeout(() => {
    tasks = tasks.filter((t) => !(t.id === id && t.status === "cancelled"));
    emit();
  }, 2500);
}

export function completeBgTask(id: number, overrides?: { doneTr?: string; doneEn?: string }) {
  if (cancelledIds.has(id)) return;
  tasks = tasks.map((t) =>
    t.id === id
      ? {
          ...t,
          status: "done",
          finishedAt: Date.now(),
          doneTr: overrides?.doneTr ?? t.doneTr,
          doneEn: overrides?.doneEn ?? t.doneEn,
        }
      : t,
  );
  emit();
}

export function failBgTask(id: number, error: string) {
  if (cancelledIds.has(id)) return;
  tasks = tasks.map((t) =>
    t.id === id
      ? {
          ...t,
          status: "error",
          finishedAt: Date.now(),
          error,
        }
      : t,
  );
  emit();
}

export function dismissBgTask(id: number) {
  tasks = tasks.filter((t) => t.id !== id);
  emit();
}

export function dismissDoneTasksForPath(pathname: string) {
  const before = tasks.length;
  tasks = tasks.filter((t) => !(t.status === "done" && t.href === pathname));
  if (tasks.length !== before) emit();
}

/** Testler için görev listesini sıfırlar. */
export function __resetBgTasksForTest() {
  tasks = [];
  cancelledIds.clear();
  nextTaskId = 1;
}
