import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Moon, Settings, Sun } from "lucide-react";
import { useLocale } from "@/components/i18n-provider";
import { activeProviderLabel } from "../engine/settings";
import { useTheme } from "../engine/theme";

/**
 * Her ana ekranda üstte duran ince buzlu yardımcı çubuk:
 * - Profil geçişi
 * - Tek dokunuş Açık / Koyu tema geçişi (Windows açık teması + Koyu tema)
 * - Tek dokunuş API ve Ayarlar ekranı (/setup)
 */
export function TopSettingsBar() {
  const pathname = usePathname();
  const locale = useLocale();
  const isTr = locale === "tr";
  const { dark, toggle } = useTheme();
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
    <header className="bg-background/75 sticky top-0 z-30 backdrop-blur-md">
      <div className="mx-auto flex h-11 w-full max-w-2xl items-center justify-between px-4 sm:px-6">
        <Link
          href="/profiles"
          className="text-muted-foreground hover:text-foreground text-xs font-semibold transition-colors"
        >
          {isTr ? "👤 Profil" : "👤 Profile"}
        </Link>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={toggle}
            aria-label={dark ? (isTr ? "Açık temaya geç" : "Switch to light theme") : isTr ? "Koyu temaya geç" : "Switch to dark theme"}
            title={dark ? (isTr ? "Açık tema" : "Light theme") : isTr ? "Koyu tema" : "Dark theme"}
            className="bg-card/85 ring-foreground/10 hover:bg-accent text-foreground inline-flex size-7 items-center justify-center rounded-full ring-1 transition-colors"
          >
            {dark ? <Sun className="size-3.5 text-amber-400" /> : <Moon className="size-3.5 text-primary" />}
          </button>
          <Link
            href="/setup"
            className="bg-card/85 ring-foreground/10 hover:bg-accent inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-xs font-semibold ring-1 transition-colors"
          >
            <span
              aria-hidden
              className={provider ? "bg-success size-2 rounded-full" : "size-2 rounded-full bg-amber-500"}
            />
            <Settings className="size-3.5" aria-hidden />
            <span>{provider ? `API: ${provider}` : isTr ? "API Ayarları" : "API Settings"}</span>
          </Link>
        </div>
      </div>
    </header>
  );
}
