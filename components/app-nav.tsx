"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, ChartLine, Headphones, House, Layers, MessagesSquare, type LucideIcon } from "lucide-react";
import { useT } from "@/components/i18n-provider";
import type { Messages } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const ITEMS: {
  href: string;
  label: Exclude<keyof Messages["nav"], "label">;
  icon: LucideIcon;
}[] = [
  { href: "/", label: "today", icon: House },
  { href: "/cards", label: "cards", icon: Layers },
  { href: "/lesson", label: "lesson", icon: BookOpen },
  { href: "/read", label: "read", icon: Headphones },
  { href: "/speak", label: "speak", icon: MessagesSquare },
  { href: "/progress", label: "progress", icon: ChartLine },
];

/**
 * Ana menü (PLAN.md "Ekranlar"): her ekranda altta yüzen buzlu cam sekme çubuğu.
 * Seçili sekmenin arkasındaki "hap" sekmeler arasında kayar. Çubuğun kapladığı alan
 * --nav-bottom (app/globals.css) ile sayfalara bildirilir.
 */
export function AppNav() {
  const pathname = usePathname();
  const t = useT();
  if (pathname === "/login" || pathname === "/setup" || pathname === "/live" || pathname.startsWith("/profiles")) return null;
  const current = ITEMS.findIndex((item) => (item.href === "/" ? pathname === "/" : pathname.startsWith(item.href)));

  return (
    <nav
      aria-label={t.nav.label}
      className="fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-40 mx-auto max-w-xl"
    >
      <div className="glass-bar relative grid grid-cols-6 rounded-[1.75rem] p-1.5">
        {current >= 0 && (
          <span
            aria-hidden
            className="glass-pill absolute inset-y-1.5 left-1.5 w-[calc((100%-0.75rem)/6)] rounded-[1.375rem] transition-transform duration-500 ease-[cubic-bezier(0.32,1.25,0.5,1)]"
            style={{ transform: `translateX(${current * 100}%)` }}
          />
        )}
        {ITEMS.map((item, i) => {
          const on = i === current;
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={on ? "page" : undefined}
              className={cn(
                "relative flex h-14 flex-col items-center justify-center gap-1 rounded-[1.375rem] text-[10.5px] font-semibold tracking-tight transition-colors sm:text-[11px]",
                on ? "text-primary" : "text-foreground/60 hover:text-foreground active:scale-95",
              )}
            >
              <Icon
                aria-hidden
                className={cn("size-[22px] transition-transform duration-300", on && "scale-110")}
                strokeWidth={on ? 2.4 : 1.9}
              />
              <span className="max-w-full truncate px-0.5">{t.nav[item.label]}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
