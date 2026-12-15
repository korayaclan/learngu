"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { BetaBadge } from "@/components/beta-badge";
import { LangBadge } from "@/components/lang-badge";
import { Logo } from "@/components/logo";
import { useIntlLocale, useT } from "@/components/i18n-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ThemedSelect } from "@/components/ui/themed-select";
import { LANGUAGES } from "@/lib/languages";
import { AVATARS, type ProfileDTO } from "@/lib/profile-types";
import { getTargetLanguage, TARGET_LANGUAGES } from "@/lib/target-languages";
import { cn } from "@/lib/utils";

type Form = {
  id: number | null;
  name: string;
  avatar: string;
  nativeLanguage: string;
  targetLanguage: string;
};

/** Dil adı arayüz dilinde ("Fransızca" / "French"); tarayıcı desteklemiyorsa kayıttaki ad. */
function useLanguageName() {
  const intl = useIntlLocale();
  return useMemo(() => {
    let names: Intl.DisplayNames | null = null;
    try {
      names = new Intl.DisplayNames([intl], { type: "language" });
    } catch {}
    return (code: string, fallback: string) => {
      const n = names?.of(code);
      return n && n !== code ? n.charAt(0).toLocaleUpperCase(intl) + n.slice(1) : fallback;
    };
  }, [intl]);
}

function guessNative(): string {
  if (typeof navigator === "undefined") return "en";
  const code = navigator.language.slice(0, 2).toLowerCase();
  return LANGUAGES.some((l) => l.code === code) ? code : "en";
}

export function ProfilesClient({
  profiles,
  next,
  startNew,
  editId,
}: {
  profiles: ProfileDTO[];
  next: string;
  startNew: boolean;
  editId: number | null;
}) {
  const messages = useT();
  const t = messages.profiles;
  const router = useRouter();
  const langName = useLanguageName();
  const [managing, setManaging] = useState(false);
  const [busy, setBusy] = useState<number | "form" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<Form | null>(() => {
    const editing = editId ? profiles.find((p) => p.id === editId) : null;
    if (editing) return toForm(editing);
    return startNew ? blankForm() : null;
  });
  const firstRun = profiles.length === 0;

  function toForm(p: ProfileDTO): Form {
    return {
      id: p.id,
      name: p.name,
      avatar: p.avatar,
      nativeLanguage: p.nativeLanguage ?? guessNative(),
      targetLanguage: p.targetLanguage,
    };
  }
  function blankForm(): Form {
    return {
      id: null,
      name: "",
      avatar: AVATARS[0],
      nativeLanguage: guessNative(),
      targetLanguage: "en",
    };
  }

  async function call(url: string, method: string, body?: unknown) {
    const res = await fetch(url, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) throw new Error(data.error ?? res.statusText);
    return data;
  }

  async function choose(p: ProfileDTO) {
    if (managing) return setForm(toForm(p));
    setBusy(p.id);
    setError(null);
    try {
      await call("/api/profiles/select", "POST", { id: p.id });
      // Eski tek profil ana dili seçilmeden kaldıysa önce düzenleme
      if (!p.nativeLanguage) {
        setForm(toForm(p));
        return;
      }
      router.replace(next);
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    setBusy("form");
    setError(null);
    try {
      const body = {
        name: form.name,
        avatar: form.avatar,
        nativeLanguage: form.nativeLanguage,
        targetLanguage: form.targetLanguage,
      };
      if (form.id) {
        await call(`/api/profiles/${form.id}`, "PATCH", body);
        setForm(null);
        router.refresh();
      } else {
        await call("/api/profiles", "POST", body); // yeni profil bu tarayıcıda seçilir
        router.replace(next);
        router.refresh();
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function remove(p: ProfileDTO) {
    if (!confirm(t.confirmDelete(p.name || t.unnamed, p.counts.cards, p.counts.lessons))) return;
    setBusy(p.id);
    setError(null);
    try {
      await call(`/api/profiles/${p.id}`, "DELETE");
      setForm(null);
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const nativeOf = (p: ProfileDTO) => {
    const l = LANGUAGES.find((x) => x.code === p.nativeLanguage);
    return l ? langName(l.code, l.native) : "—";
  };
  const targetOf = (code: string) => {
    const l = getTargetLanguage(code);
    return langName(l.code, l.native);
  };

  return (
    <>
      <section className="brand-glow -mx-4 -mt-4 flex flex-col gap-3 px-4 pt-8 pb-2 sm:-mx-6 sm:-mt-6 sm:rounded-b-3xl sm:px-6">
        <Logo markClassName="size-8" />
        <h1 className="text-3xl font-extrabold">{firstRun ? t.welcomeTitle : t.whoTitle}</h1>
        <p className="text-muted-foreground">{firstRun ? t.welcomeHelp : t.whoHelp}</p>
      </section>

      {error && (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      )}

      {!firstRun && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {profiles.map((p) => (
            <div key={p.id} className="relative">
              <button
                type="button"
                onClick={() => choose(p)}
                disabled={busy !== null}
                aria-label={p.name || t.unnamed}
                className={cn(
                  "bg-card ring-foreground/10 hover:ring-primary/60 flex w-full flex-col items-center gap-2 rounded-2xl p-4 text-center ring-1 transition disabled:opacity-60",
                  p.active && "ring-primary/50 ring-2",
                  managing && "animate-[pulse_2.5s_ease-in-out_infinite]",
                )}
              >
                <span className="bg-accent flex size-16 items-center justify-center rounded-2xl text-4xl" aria-hidden>
                  {p.avatar}
                </span>
                <span className="w-full truncate font-bold">{p.name || t.unnamed}</span>
                <span className="text-muted-foreground flex items-center gap-1 text-xs">
                  {t.pairLabel(nativeOf(p), targetOf(p.targetLanguage))}
                  {getTargetLanguage(p.targetLanguage).beta && <BetaBadge />}
                </span>
                <span className="text-muted-foreground text-xs">
                  {t.stats(p.cefrLevel, p.counts.cards)}
                  {p.streakDays > 0 && ` · 🔥${p.streakDays}`}
                </span>
                {p.active && !managing && (
                  <span className="bg-primary/10 text-primary rounded-full px-2 py-0.5 text-[11px] font-semibold">
                    {t.current}
                  </span>
                )}
                {managing && <span className="text-primary text-xs font-semibold">✏️ {t.edit}</span>}
              </button>
            </div>
          ))}
          {!managing && (
            <button
              type="button"
              onClick={() => setForm(blankForm())}
              className="text-muted-foreground hover:text-foreground hover:border-primary/60 flex min-h-40 flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed p-4 font-semibold transition"
            >
              <span className="text-3xl" aria-hidden>
                ＋
              </span>
              {t.add.replace(/^\+\s*/, "")}
            </button>
          )}
        </div>
      )}

      {!firstRun && !form && (
        <div className="flex justify-center">
          <Button variant="ghost" onClick={() => setManaging((m) => !m)}>
            {managing ? t.done : t.manage}
          </Button>
        </div>
      )}

      {form && (
        <Card>
          <CardContent>
            <form onSubmit={save} className="flex flex-col gap-5">
              {!firstRun && <h2 className="text-xl font-bold">{form.id ? t.editTitle : t.newTitle}</h2>}

              <div className="flex flex-col gap-2">
                <label htmlFor="profile-name" className="font-semibold">
                  {t.name}
                </label>
                <Input
                  id="profile-name"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder={t.namePlaceholder}
                  maxLength={40}
                  required
                  autoFocus
                  autoComplete="off"
                />
              </div>

              <fieldset className="flex flex-col gap-2">
                <legend className="mb-2 font-semibold">{t.avatar}</legend>
                <div className="flex flex-wrap gap-1.5">
                  {AVATARS.map((a) => (
                    <button
                      key={a}
                      type="button"
                      aria-pressed={form.avatar === a}
                      onClick={() => setForm({ ...form, avatar: a })}
                      className={cn(
                        "hover:bg-accent flex size-10 items-center justify-center rounded-xl text-2xl transition",
                        form.avatar === a && "bg-primary/15 ring-primary ring-2",
                      )}
                    >
                      {a}
                    </button>
                  ))}
                </div>
              </fieldset>

              <div className="flex flex-col gap-2">
                <label htmlFor="profile-native" className="font-semibold">
                  🌍 {t.native}
                </label>
                <ThemedSelect
                  id="profile-native"
                  title={t.native}
                  value={form.nativeLanguage}
                  onChange={(v) => setForm({ ...form, nativeLanguage: v })}
                  options={LANGUAGES.map((l) => ({
                    value: l.code,
                    label: l.native,
                    badge: langName(l.code, l.name),
                  }))}
                />
                <p className="text-muted-foreground text-xs">{t.nativeHelp}</p>
              </div>

              <fieldset className="flex flex-col gap-2">
                <legend className="mb-2 font-semibold">🎯 {t.target}</legend>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {TARGET_LANGUAGES.map((l) => {
                    const same = l.code === form.nativeLanguage;
                    const disabled = !l.available || same;
                    const selected = form.targetLanguage === l.code;
                    return (
                      <button
                        key={l.code}
                        type="button"
                        disabled={disabled}
                        aria-pressed={selected}
                        onClick={() => setForm({ ...form, targetLanguage: l.code })}
                        className={cn(
                          "ring-foreground/10 flex items-center gap-2 rounded-xl px-3 py-2 text-left ring-1 transition",
                          selected && "bg-primary/10 ring-primary ring-2",
                          !disabled && !selected && "hover:bg-accent",
                          disabled && "cursor-not-allowed opacity-50",
                        )}
                      >
                        <LangBadge code={l.code} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold">{langName(l.code, l.native)}</span>
                          {!l.available && <span className="text-muted-foreground block text-[11px]">{t.soon}</span>}
                          {l.available && l.beta && <BetaBadge className="mt-0.5" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
                {getTargetLanguage(form.targetLanguage).beta && (
                  <p className="text-muted-foreground text-xs">{t.betaPicker}</p>
                )}
              </fieldset>

              <div className="flex flex-wrap items-center gap-2">
                <Button type="submit" disabled={busy !== null || !form.name.trim()}>
                  {busy === "form" ? t.saving : form.id ? t.save : t.create}
                </Button>
                {!firstRun && (
                  <Button type="button" variant="ghost" onClick={() => setForm(null)} disabled={busy !== null}>
                    {messages.common.cancel}
                  </Button>
                )}
                {form.id && profiles.length > 0 && (
                  <Button
                    type="button"
                    variant="ghost"
                    className="text-destructive ml-auto"
                    disabled={busy !== null}
                    onClick={() => {
                      const p = profiles.find((x) => x.id === form.id);
                      if (p) void remove(p);
                    }}
                  >
                    {t.remove}
                  </Button>
                )}
              </div>
            </form>
          </CardContent>
        </Card>
      )}
    </>
  );
}
