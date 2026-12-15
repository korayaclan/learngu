"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, X } from "lucide-react";
import { cn } from "@/lib/utils";

export type ThemedSelectOption = {
  value: string;
  label: string;
  /** Sağda veya altta gösterilecek kısa ek bilgi (ör. "önerilen", zayıflık puanı). */
  badge?: string;
};

type ThemedSelectProps = {
  id?: string;
  value: string;
  options: ThemedSelectOption[];
  onChange: (value: string) => void;
  title?: string;
  ariaLabel?: string;
  disabled?: boolean;
  size?: "default" | "sm" | "xs";
  className?: string;
};

/**
 * Android WebView'ın koyu gri sistem <select> penceresi yerine LearnGu'nun açık/koyu temasıyla
 * birebir uyumlu, dokunmatik dostu alt sayfa (bottom sheet) / modal seçici.
 */
export function ThemedSelect({
  id,
  value,
  options,
  onChange,
  title,
  ariaLabel,
  disabled = false,
  size = "default",
  className,
}: ThemedSelectProps) {
  const [open, setOpen] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const headingId = useId();
  const current = options.find((o) => o.value === value);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    // Seçili öğeyi görünür alana kaydır
    requestAnimationFrame(() => {
      listRef.current?.querySelector<HTMLElement>("[data-selected='true']")?.scrollIntoView({ block: "nearest" });
    });
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const sizeClass =
    size === "xs"
      ? "h-8 rounded-lg px-2.5 text-xs gap-1"
      : size === "sm"
        ? "h-9 rounded-lg px-3 text-sm gap-1.5"
        : "h-10 w-full rounded-xl px-3.5 text-sm gap-2";

  return (
    <>
      <button
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel ?? title}
        onClick={() => !disabled && setOpen(true)}
        className={cn(
          "border-input bg-background text-foreground hover:border-primary/45 focus-visible:border-primary focus-visible:ring-primary/20 inline-flex items-center justify-between border text-left font-medium transition-colors outline-none focus-visible:ring-2 disabled:pointer-events-none disabled:opacity-50",
          sizeClass,
          className,
        )}
      >
        <span className="min-w-0 truncate">
          {current ? (
            <>
              {current.label}
              {current.badge ? <span className="text-muted-foreground font-normal"> · {current.badge}</span> : null}
            </>
          ) : (
            value
          )}
        </span>
        <ChevronDown
          className={cn(
            "text-muted-foreground shrink-0 transition-transform duration-150",
            size === "xs" ? "size-3.5" : "size-4",
            open && "rotate-180",
          )}
          aria-hidden
        />
      </button>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 backdrop-blur-[2px] sm:items-center sm:p-4"
            onClick={() => setOpen(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby={title ? headingId : undefined}
              onClick={(e) => e.stopPropagation()}
              className="bg-card text-card-foreground ring-foreground/10 flex max-h-[75dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl shadow-2xl ring-1 sm:rounded-3xl"
            >
              {/* Tutamaç (mobil) */}
              <div className="flex justify-center pt-2.5 pb-1 sm:hidden" aria-hidden>
                <span className="bg-muted-foreground/25 h-1 w-10 rounded-full" />
              </div>

              <div className="border-border/60 flex items-center justify-between gap-3 border-b px-5 py-3">
                <span id={headingId} className="font-heading text-base font-bold">
                  {title ?? ariaLabel ?? ""}
                </span>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Kapat"
                  className="text-muted-foreground hover:bg-muted hover:text-foreground inline-flex size-8 items-center justify-center rounded-full transition-colors"
                >
                  <X className="size-4" />
                </button>
              </div>

              <div ref={listRef} role="listbox" className="flex flex-col gap-1 overflow-y-auto p-3 pb-6 sm:pb-3">
                {options.map((opt) => {
                  const selected = opt.value === value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      data-selected={selected ? "true" : undefined}
                      onClick={() => {
                        onChange(opt.value);
                        setOpen(false);
                      }}
                      className={cn(
                        "flex w-full items-center justify-between gap-3 rounded-xl px-3.5 py-3 text-left text-sm transition-colors",
                        selected
                          ? "bg-primary/12 text-primary ring-primary/30 font-semibold ring-1"
                          : "text-foreground hover:bg-muted/70",
                      )}
                    >
                      <div className="flex min-w-0 flex-col gap-0.5">
                        <span className="leading-snug">{opt.label}</span>
                        {opt.badge && (
                          <span
                            className={cn(
                              "text-xs font-normal",
                              selected ? "text-primary/80" : "text-muted-foreground",
                            )}
                          >
                            {opt.badge}
                          </span>
                        )}
                      </div>
                      <span
                        className={cn(
                          "inline-flex size-5 shrink-0 items-center justify-center rounded-full transition-colors",
                          selected ? "bg-primary text-primary-foreground" : "border-muted-foreground/30 border",
                        )}
                        aria-hidden
                      >
                        {selected && <Check className="size-3.5 stroke-[2.5]" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
