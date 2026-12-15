import { useEffect, useState } from "react";
import { PlacementClient } from "@/app/placement/placement-client";
import { SelfLevelClient } from "@/app/placement/self-level-client";
import { useLocale } from "@/components/i18n-provider";
import { INTL_LOCALE } from "@/lib/i18n";
import { getActiveProfile, type Profile } from "@/lib/profile";
import { getTargetLanguage } from "@/lib/target-languages";
import { useMobileRouter } from "../router";

export function PlacementPage() {
  const { refreshKey } = useMobileRouter();
  const locale = useLocale();
  const [profile, setProfile] = useState<Profile | null | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    getActiveProfile().then((p) => {
      if (!cancelled) setProfile(p);
    });
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  if (profile === undefined) return null;

  const target = getTargetLanguage(profile?.targetLanguage);
  if (target.code === "en") return <PlacementClient />;

  let name: string = target.native;
  try {
    name = new Intl.DisplayNames([INTL_LOCALE[locale]], { type: "language" }).of(target.code) ?? target.native;
  } catch {
    // yedek ad
  }
  return <SelfLevelClient languageName={name} current={profile?.cefrLevel ?? "A1"} alphabet={target.alphabetCourse} />;
}
