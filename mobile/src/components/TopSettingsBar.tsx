import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Moon, Settings, Sun } from "lucide-react";
import { BetaBadge } from "@/components/beta-badge";
import { useLocale, useT } from "@/components/i18n-provider";
import { LangBadge } from "@/components/lang-badge";
import { getTargetLanguage } from "@/lib/target-languages";
import { getActiveProfile } from "../engine/profile";
import { activeProviderLabel } from "../engine/settings";
import { useTheme } from "../engine/theme";

type ProfileHeader = {
  name: string;
  avatar: string;
  targetLanguage: string;
};

/**
 * Her ana ekranda üstte duran ince buzlu yardımcı çubuk:
 * - Ana ekranda ("/") aktif profili ve dil rozetini ("Koray EN") gösterir ve profil ekranını açar;
 *   diğer sekmelerde günün saatine göre kişiselleştirilmiş karşılama ("Günaydın Koray", "İyi akşamlar Koray") gösterir.
 * - Sağ üstte tek dokunuş Açık / Koyu tema geçişi + API ve Ayarlar ekranı (/setup).
 */
export function TopSettingsBar() {
  const pathname = usePathname();
  const locale = useLocale();
  const m = useT();
  const isTr = locale === "tr";
  const { dark, toggle } = useTheme();
  const [provider, setProvider] = useState<string | null>(() => activeProviderLabel());
  const [profile, setProfile] = useState<ProfileHeader | null>(null);
  const [hour, setHour] = useState<number>(() => new Date().getHours());

  useEffect(() => {
    const sync = () => {
      setProvider(activeProviderLabel());
      setHour(new Date().getHours());
      void getActiveProfile().then((p) => {
        if (!p) return setProfile(null);
        setProfile((prev) =>
          prev &&
          prev.name === p.name &&
          prev.avatar === p.avatar &&
          prev.targetLanguage === p.targetLanguage
            ? prev
            : { name: p.name, avatar: p.avatar, targetLanguage: p.targetLanguage },
        );
      });
    };
    sync();
    window.addEventListener("learngu:settings-changed", sync);
    window.addEventListener("learngu:profile-changed", sync);
    return () => {
      window.removeEventListener("learngu:settings-changed", sync);
      window.removeEventListener("learngu:profile-changed", sync);
    };
  }, [pathname]);

  if (pathname === "/setup" || pathname === "/live" || pathname.startsWith("/profiles")) return null;

  const isHome = pathname === "/";
  const greeting = m.today.greeting(hour);
  const displayName = profile?.name?.trim() || "";
  const target = profile ? getTargetLanguage(profile.targetLanguage) : null;
  const leftLabel = isHome
    ? displayName || (isTr ? "Profiller" : "Profiles")
    : displayName
      ? `${greeting} ${displayName}`
      : greeting;

  return (
    <header className="bg-background/80 sticky top-0 z-30 shrink-0 backdrop-blur-md">
      <div className="mx-auto flex h-11 w-full max-w-2xl items-center justify-between gap-2 px-3 sm:px-6">
        <Link
          href="/profiles"
          title={m.profiles.switch}
          className="text-foreground/85 hover:text-foreground bg-card/75 ring-foreground/10 inline-flex h-7 min-w-0 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold ring-1 transition-colors"
        >
          <span aria-hidden className="shrink-0 text-sm leading-none">
            {profile?.avatar || "👤"}
          </span>
          <span className="truncate">{leftLabel}</span>
          {isHome && target && <LangBadge code={target.code} />}
          {isHome && target?.beta && <BetaBadge />}
        </Link>
        <div className="flex shrink-0 items-center gap-1.5">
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
            className="bg-card/85 ring-foreground/10 hover:bg-accent inline-flex h-7 max-w-[44vw] items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold ring-1 transition-colors sm:max-w-none sm:px-3"
          >
            <span
              aria-hidden
              className={provider ? "bg-success size-2 shrink-0 rounded-full" : "size-2 shrink-0 rounded-full bg-amber-500"}
            />
            <Settings className="size-3.5 shrink-0" aria-hidden />
            <span className="truncate">{provider ? `API: ${provider}` : isTr ? "API Ayarları" : "API Settings"}</span>
          </Link>
        </div>
      </div>
    </header>
  );
}
