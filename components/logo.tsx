import { useId } from "react";
import { BRAND, MARK } from "@/lib/brand";
import { cn } from "@/lib/utils";

/** Learngu işareti (konuşma balonu içinde "g"). Geometri: lib/brand.ts */
export function LogoMark({ className, title }: { className?: string; title?: string }) {
  const id = useId();
  const c = BRAND.colors;
  return (
    <svg viewBox="0 0 64 64" className={cn("size-8 shrink-0", className)} role={title ? "img" : undefined} aria-hidden={!title}>
      {title && <title>{title}</title>}
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={c.violet} />
          <stop offset="1" stopColor={c.indigo} />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="15" fill={`url(#${id})`} />
      <path d={MARK.bubble} fill="#fff" />
      <circle {...MARK.gBowl} fill="none" stroke={c.indigo} strokeWidth={MARK.stroke} />
      <path d={MARK.gStem} fill="none" stroke={c.indigo} strokeWidth={MARK.stroke} strokeLinecap="round" />
      <circle cx={MARK.dot.cx} cy={MARK.dot.cy} r={MARK.dot.r} fill={c.coral} stroke={c.indigo} strokeWidth={MARK.dot.ring} />
    </svg>
  );
}

/** İşaret + "learngu" yazısı ("gu" vurgulu). */
export function Logo({
  className,
  markClassName,
  textClassName,
}: {
  className?: string;
  markClassName?: string;
  textClassName?: string;
}) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <LogoMark className={markClassName} />
      <span className={cn("font-heading text-xl leading-none font-extrabold tracking-tight", textClassName)}>
        learn<span className="text-primary">gu</span>
      </span>
    </span>
  );
}
