import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Settings } from "lucide-react";
import { useLocale } from "@/components/i18n-provider";
import { activeProviderLabel } from "../engine/settings";

/**
 * Her ana ekranda üstte duran ince yardımcı çubuk:
 * Kullanıcı hangi sekmede olursa olsun tek dokunuşla API / Ayarlar ekranına (/setup) ulaşabilir.
 */
export function TopSettingsBar() {
  const pathname = usePathname();
  const locale = useLocale();
  const isTr = locale === "tr";
  const [provider, setProvider] = useState<string | null>(() => activeProviderLabel());

  useEffect(() => {
    const sync = () => setProvider(activeProviderLabel());
    sync();
    window.addEventListener("learngu:settings-changed", sync);
    window.addEventListener("learngu:profile-changed", sync);
    return () => {
      window.removeEventListener("learngu:settings-changed", sync);
      window.removeEventListener("learngu:profile-changed", sync);
    };
  }, [pathname]);

  if (pathname === "/setup" || pathname.startsWith("/profiles")) return null;

  return (
    <header className="bg-background/85 border-border/60 sticky top-0 z-30 border-b backdrop-blur-md">
      <div className="mx-auto flex h-11 w-full max-w-2xl items-center justify-between px-4 sm:px-6">
        <Link href="/profiles" className="text-muted-foreground hover:text-foreground text-xs font-medium transition-colors">
          {isTr ? "👤 Profil" : "👤 Profile"}
        </Link>
        <Link
          href="/setup"
          className="bg-card ring-foreground/10 hover:bg-accent inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ring-1 transition-colors"
        >
          <span
            aria-hidden
            className={provider ? "bg-success size-2 rounded-full" : "size-2 rounded-full bg-amber-500"}
          />
          <Settings className="size-3.5" aria-hidden />
          <span>{provider ? `API: ${provider}` : isTr ? "API Ayarları" : "API Settings"}</span>
        </Link>
      </div>
    </header>
  );
}
