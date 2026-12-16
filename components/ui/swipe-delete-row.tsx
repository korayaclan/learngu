"use client";

import { useRef, useState } from "react";
import { Trash2 } from "lucide-react";
import { useT } from "@/components/i18n-provider";
import { cn } from "@/lib/utils";

const SWIPE_DELETE_THRESHOLD = 115;

/**
 * Sola kaydırdıkça kademeli açılan kırmızı silme alanı ve eşik geçilince
 * animasyonlu silme desteği sunan dokunmatik satır kapsayıcısı.
 */
export function SwipeDeleteRow({
  disabled = false,
  onSelect,
  onDelete,
  className,
  children,
}: {
  disabled?: boolean;
  onSelect: () => void;
  onDelete: () => void;
  className?: string;
  children: React.ReactNode;
}) {
  const t = useT().lesson;
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const dragRef = useRef<{
    startX: number;
    startY: number;
    pointerId: number;
    locked: "x" | "y" | null;
    dragX: number;
  } | null>(null);
  const suppressClickRef = useRef(false);

  const absX = Math.abs(dragX);
  const progress = Math.min(1, absX / SWIPE_DELETE_THRESHOLD);
  const readyToDelete = absX >= SWIPE_DELETE_THRESHOLD;

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (disabled || deleting || (e.pointerType === "mouse" && e.button !== 0)) return;
    suppressClickRef.current = false;
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      pointerId: e.pointerId,
      locked: null,
      dragX: 0,
    };
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId || deleting) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (!d.locked) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (dx < 0 && Math.abs(dx) > Math.abs(dy) * 1.15) {
        d.locked = "x";
        suppressClickRef.current = true;
        setDragging(true);
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
      } else {
        d.locked = "y";
        return;
      }
    }
    if (d.locked === "x") {
      const raw = Math.min(0, dx);
      const next =
        raw < -SWIPE_DELETE_THRESHOLD
          ? -SWIPE_DELETE_THRESHOLD + (raw + SWIPE_DELETE_THRESHOLD) * 0.35
          : raw;
      d.dragX = next;
      setDragX(next);
    }
  }

  function finishSwipe(e: React.PointerEvent<HTMLDivElement>, cancelled: boolean) {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    dragRef.current = null;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    setDragging(false);

    if (!cancelled && d.locked === "x" && Math.abs(d.dragX) >= SWIPE_DELETE_THRESHOLD) {
      setDeleting(true);
      setDragX(-480);
      window.setTimeout(() => {
        onDelete();
      }, 220);
    } else {
      setDragX(0);
    }
  }

  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-2xl ring-1 transition-[max-height,opacity,margin] duration-200",
        readyToDelete || deleting ? "ring-destructive/60" : "ring-foreground/10",
        deleting ? "max-h-0 opacity-0" : "max-h-28 opacity-100",
        className,
      )}
    >
      <div
        aria-hidden
        className={cn(
          "absolute inset-0 flex items-center justify-end px-5 transition-colors duration-150",
          readyToDelete || deleting ? "bg-destructive text-white" : "bg-destructive/15 text-destructive",
        )}
      >
        <div
          className="flex items-center gap-2 text-xs font-semibold transition-transform duration-150"
          style={{
            opacity: deleting ? 1 : Math.max(0.2, progress),
            transform: `scale(${readyToDelete ? 1.08 : 0.8 + progress * 0.22})`,
          }}
        >
          <span>{readyToDelete ? t.swipeDeleteRelease : t.swipeDeletePull}</span>
          <Trash2 className="size-4 shrink-0" />
        </div>
      </div>

      <div
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-disabled={disabled}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(e) => finishSwipe(e, false)}
        onPointerCancel={(e) => finishSwipe(e, true)}
        onClick={() => {
          if (suppressClickRef.current) {
            suppressClickRef.current = false;
            return;
          }
          if (!disabled && !deleting) onSelect();
        }}
        onKeyDown={(e) => {
          if (!disabled && !deleting && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            onSelect();
          }
        }}
        style={{
          transform: `translate3d(${dragX}px, 0, 0)`,
          transition: dragging ? "none" : "transform 220ms cubic-bezier(0.22, 1, 0.36, 1)",
          touchAction: "pan-y",
        }}
        className={cn(
          "bg-card hover:bg-accent/40 relative flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left select-none",
          disabled && "pointer-events-none opacity-60",
        )}
      >
        {children}
      </div>
    </div>
  );
}
