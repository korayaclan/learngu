"use client";

// "Kelimelerim": bütün kartlar. Ara, süz, sırala; seçtiklerini hemen tekrar sırasına al; düzelt ya da sil.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useIntlLocale, useT } from "@/components/i18n-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ThemedSelect } from "@/components/ui/themed-select";
import { useSpeechSynthesis } from "@/hooks/use-speech-synthesis";
import { api } from "@/lib/api-client";
import type { CardListItem } from "@/lib/card-types";
import { cn } from "@/lib/utils";
import { fuzzyMatches } from "@/mobile/src/engine/study-helpers";

type Filter = "all" | "new" | "learning" | "learned" | "hard";
type Sort = "recent" | "due" | "lapses" | "alpha";

const FILTERS: Record<Filter, (c: CardListItem) => boolean> = {
  all: () => true,
  new: (c) => c.state === 0,
  learning: (c) => c.state === 1 || c.state === 3,
  learned: (c) => c.state === 2,
  hard: (c) => c.lapses >= 2,
};

const SORTS: Record<Sort, (a: CardListItem, b: CardListItem) => number> = {
  recent: (a, b) => b.createdAt.localeCompare(a.createdAt),
  due: (a, b) => a.due.localeCompare(b.due),
  lapses: (a, b) => b.lapses - a.lapses || a.front.localeCompare(b.front),
  alpha: (a, b) => a.front.localeCompare(b.front, "en"),
};

const STATE_CLASS: Record<number, string> = {
  0: "border-blue-300",
  1: "border-red-300",
  2: "border-green-300",
  3: "border-orange-300",
};

/** "3 gün sonra", "yarın", "in 2 hours" */
function relative(iso: string, intl: string, now: number) {
  const diff = new Date(iso).getTime() - now;
  const rtf = new Intl.RelativeTimeFormat(intl, { numeric: "auto" });
  const min = Math.round(diff / 60000);
  if (Math.abs(min) < 60) return rtf.format(min, "minute");
  const h = Math.round(min / 60);
  if (Math.abs(h) < 24) return rtf.format(h, "hour");
  const d = Math.round(h / 24);
  if (Math.abs(d) < 31) return rtf.format(d, "day");
  const mo = Math.round(d / 30);
  if (Math.abs(mo) < 12) return rtf.format(mo, "month");
  return rtf.format(Math.round(d / 365), "year");
}

export function WordsClient() {
  const m = useT();
  const t = m.cards.list;
  const intl = useIntlLocale();
  const router = useRouter();
  const tts = useSpeechSynthesis("af_heart");
  const [cards, setCards] = useState<CardListItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<Sort>("recent");
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [openId, setOpenId] = useState<number | null>(null);
  const [now, setNow] = useState(0);

  const load = useCallback(async () => {
    try {
      const list = await api<CardListItem[]>("/api/cards/list");
      setNow(Date.now());
      setCards(list);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    api<CardListItem[]>("/api/cards/list")
      .then((list) => {
        setNow(Date.now());
        setCards(list);
      })
      .catch((e: Error) => setError(e.message));
  }, []);

  const counts = useMemo(() => {
    const out = {} as Record<Filter, number>;
    for (const f of Object.keys(FILTERS) as Filter[]) out[f] = cards?.filter(FILTERS[f]).length ?? 0;
    return out;
  }, [cards]);

  const shown = useMemo(() => {
    if (!cards) return [];
    const q = query.trim();
    return cards
      .filter(FILTERS[filter])
      .filter((c) => !q || fuzzyMatches(c.front, q, intl) || fuzzyMatches(c.back, q, intl))
      .sort(SORTS[sort]);
  }, [cards, filter, query, sort, intl]);

  function toggle(id: number) {
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function practice(ids: number[]) {
    setError(null);
    setNotice(null);
    try {
      const { count } = await api<{ count: number }>("/api/cards/requeue", {
        method: "POST",
        body: JSON.stringify({ ids }),
      });
      // Tekrar sırası zaten bekleyen ya da yeni kartlar için de kartlar ekranına git: orada sıradalar
      const allNew = cards?.filter((c) => ids.includes(c.id)).every((c) => c.state === 0);
      if (count === 0 && allNew) {
        setNotice(t.newAlready);
        return;
      }
      router.push("/cards");
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function remove(c: CardListItem) {
    if (!confirm(m.cards.confirmDelete(c.front))) return;
    try {
      await api(`/api/cards/${c.id}`, { method: "DELETE" });
      setSelected((s) => {
        const next = new Set(s);
        next.delete(c.id);
        return next;
      });
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-3xl font-extrabold">{m.meta.words}</h1>
        <Link href="/cards" className="text-muted-foreground hover:text-foreground text-sm underline">
          {t.back}
        </Link>
      </div>

      {error && (
        <div className="border-destructive/50 bg-destructive/10 text-destructive rounded-md border px-3 py-2 text-sm">
          {error}
        </div>
      )}
      {notice && <div className="bg-muted rounded-md px-3 py-2 text-sm">{notice}</div>}

      {!cards ? (
        <p className="text-muted-foreground">{m.common.loading}</p>
      ) : cards.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center">
            <p className="text-lg font-medium">{t.none}</p>
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="flex flex-col gap-2">
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.search}
              aria-label={t.search}
            />
            <div className="flex flex-wrap items-center gap-2">
              {(Object.keys(FILTERS) as Filter[]).map((f) => (
                <button
                  key={f}
                  type="button"
                  aria-pressed={filter === f}
                  onClick={() => setFilter(f)}
                  className={cn(
                    "rounded-full border px-3 py-1 text-sm transition-colors",
                    filter === f ? "bg-primary text-primary-foreground border-primary" : "hover:bg-muted",
                  )}
                >
                  {t.filters[f]} <span className="opacity-70">{counts[f]}</span>
                </button>
              ))}
              <div className="text-muted-foreground ml-auto flex items-center gap-1.5 text-sm">
                <span>{t.sortLabel}</span>
                <ThemedSelect
                  title={t.sortLabel}
                  size="xs"
                  value={sort}
                  onChange={(v) => setSort(v as Sort)}
                  options={(Object.keys(SORTS) as Sort[]).map((s) => ({
                    value: s,
                    label: t.sorts[s],
                  }))}
                />
              </div>
            </div>
          </div>

          {/* Seçim çubuğu */}
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setSelected(new Set(shown.map((c) => c.id)))}
              disabled={shown.length === 0}
            >
              {t.selectShown}
            </Button>
            {selected.size > 0 && (
              <>
                <span className="text-muted-foreground">{t.selected(selected.size)}</span>
                <Button variant="ghost" size="sm" onClick={() => setSelected(new Set())}>
                  {t.clearSelection}
                </Button>
                <Button size="sm" className="ml-auto" onClick={() => practice([...selected])}>
                  {t.practice(selected.size)}
                </Button>
              </>
            )}
          </div>

          {shown.length === 0 ? (
            <p className="text-muted-foreground py-6 text-center">{t.noMatch}</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {shown.map((c) => (
                <WordRow
                  key={c.id}
                  card={c}
                  now={now}
                  intl={intl}
                  open={openId === c.id}
                  selected={selected.has(c.id)}
                  onToggleOpen={() => setOpenId((id) => (id === c.id ? null : c.id))}
                  onToggleSelect={() => toggle(c.id)}
                  onPractice={() => practice([c.id])}
                  onDelete={() => remove(c)}
                  onSaved={load}
                  tts={tts}
                />
              ))}
            </ul>
          )}
        </>
      )}
    </main>
  );
}

function WordRow({
  card: c,
  now,
  intl,
  open,
  selected,
  onToggleOpen,
  onToggleSelect,
  onPractice,
  onDelete,
  onSaved,
  tts,
}: {
  card: CardListItem;
  now: number;
  intl: string;
  open: boolean;
  selected: boolean;
  onToggleOpen: () => void;
  onToggleSelect: () => void;
  onPractice: () => void;
  onDelete: () => void;
  onSaved: () => Promise<void>;
  tts: ReturnType<typeof useSpeechSynthesis>;
}) {
  const m = useT();
  const t = m.cards.list;
  const [editing, setEditing] = useState(false);
  const due = new Date(c.due).getTime() <= now;

  return (
    <li className={cn("bg-card rounded-lg border transition-colors", selected && "border-primary bg-primary/5")}>
      <div className="flex items-center gap-3 px-3 py-2">
        <input
          type="checkbox"
          checked={selected}
          onChange={onToggleSelect}
          aria-label={c.front}
          className="accent-primary size-4 shrink-0"
        />
        <button type="button" onClick={onToggleOpen} aria-expanded={open} className="flex min-w-0 flex-1 items-center gap-3 text-left">
          {c.emoji ? (
            <span className="w-8 shrink-0 text-center text-2xl" aria-hidden>
              {c.emoji}
            </span>
          ) : (
            <span
              aria-hidden
              className="bg-primary/12 text-primary ring-primary/20 inline-flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ring-1"
            >
              {(c.front.trim()[0] ?? "?").toLocaleLowerCase("en")}
            </span>
          )}
          <span className="min-w-0 flex-1">
            <span className="block truncate font-semibold">{c.front}</span>
            <span className="text-muted-foreground block truncate text-sm">{c.back}</span>
          </span>
          <span className="hidden shrink-0 flex-col items-end gap-1 text-xs sm:flex">
            <Badge variant="outline" className={STATE_CLASS[c.state]}>
              {t.states[c.state]}
            </Badge>
            {c.state !== 0 && (
              <span className={cn("text-muted-foreground", due && "font-medium text-orange-600 dark:text-orange-400")}>
                {due ? t.dueNow : t.next(relative(c.due, intl, now))}
              </span>
            )}
          </span>
        </button>
        <button
          type="button"
          onClick={() => (tts.speakingText === c.front ? tts.stop() : tts.speak(c.front))}
          className="text-muted-foreground hover:text-foreground shrink-0"
          aria-label={m.cards.readAloud}
        >
          {tts.loadingText === c.front ? "⏳" : tts.speakingText === c.front ? "⏹" : "🔊"}
        </button>
      </div>

      {open && (
        <div className="flex flex-col gap-3 border-t px-3 py-3 text-sm">
          {/* Dar ekranda durum satırı burada */}
          <div className="flex flex-wrap items-center gap-2 text-xs sm:hidden">
            <Badge variant="outline" className={STATE_CLASS[c.state]}>
              {t.states[c.state]}
            </Badge>
            {c.state !== 0 && <span className="text-muted-foreground">{due ? t.dueNow : t.next(relative(c.due, intl, now))}</span>}
          </div>

          {editing ? (
            <EditForm card={c} onDone={() => setEditing(false)} onSaved={onSaved} />
          ) : (
            <>
              {c.example && (
                <div className="flex flex-col gap-0.5">
                  <p className="flex items-start gap-2 italic">
                    <span data-speak>{c.example}</span>
                    <button
                      type="button"
                      onClick={() => tts.speak(c.example)}
                      className="text-muted-foreground hover:text-foreground shrink-0 not-italic"
                      aria-label={m.cards.readAloud}
                    >
                      🔊
                    </button>
                  </p>
                  {c.exampleTr && <p className="text-muted-foreground">{c.exampleTr}</p>}
                </div>
              )}
              <p className="text-muted-foreground text-xs">
                {m.cards.sources[c.source] ?? c.source}
                {c.lapses > 0 && ` · ${t.forgotten(c.lapses)}`}
                {c.lapses >= 6 && (
                  <span className="ml-1.5 inline-flex items-center rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-800 ring-1 ring-amber-500/30 dark:text-amber-300">
                    Leech · Zor Kart
                  </span>
                )}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" onClick={onPractice}>
                  {t.practiceOne}
                </Button>
                <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
                  {t.edit}
                </Button>
                <Button size="sm" variant="ghost" className="text-destructive" onClick={onDelete}>
                  {m.cards.delete}
                </Button>
              </div>
            </>
          )}
        </div>
      )}
    </li>
  );
}

function EditForm({ card, onDone, onSaved }: { card: CardListItem; onDone: () => void; onSaved: () => Promise<void> }) {
  const m = useT();
  const t = m.cards.list;
  const [back, setBack] = useState(card.back);
  const [example, setExample] = useState(card.example);
  const [exampleTr, setExampleTr] = useState(card.exampleTr ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!back.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      // Örnek değişip çeviri elle değiştirilmediyse çeviri gönderilmez: sunucu yeniden çevirtir
      const exampleChanged = example.trim() !== card.example;
      const trChanged = exampleTr.trim() !== (card.exampleTr ?? "");
      await api(`/api/cards/${card.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          back,
          example,
          ...((trChanged || !exampleChanged) && { exampleTr }),
        }),
      });
      await onSaved();
      onDone();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-2">
      <label className="flex flex-col gap-1">
        <span className="text-muted-foreground text-xs">{t.meaning}</span>
        <Input value={back} onChange={(e) => setBack(e.target.value)} />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-muted-foreground text-xs">{t.example}</span>
        <Textarea rows={2} value={example} onChange={(e) => setExample(e.target.value)} />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-muted-foreground text-xs">{t.exampleTr}</span>
        <Textarea rows={2} value={exampleTr} onChange={(e) => setExampleTr(e.target.value)} />
      </label>
      {error && <p className="text-destructive text-sm">{error}</p>}
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={busy || !back.trim()}>
          {t.save}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onDone}>
          {m.common.cancel}
        </Button>
      </div>
    </form>
  );
}
