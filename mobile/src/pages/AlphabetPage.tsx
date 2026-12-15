import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AlphabetClient } from "@/app/alphabet/alphabet-client";
import { getActiveProfile, type Profile } from "@/lib/profile";
import { getTargetLanguage } from "@/lib/target-languages";

export function AlphabetPage() {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);

  useEffect(() => {
    let cancelled = false;
    getActiveProfile().then((p) => {
      if (cancelled) return;
      if (!p) {
        router.replace("/profiles");
        return;
      }
      if (getTargetLanguage(p.targetLanguage).code !== "ru") {
        router.replace("/");
        return;
      }
      setProfile(p);
    });
    return () => {
      cancelled = true;
    };
  }, [router]);

  if (!profile) return null;
  return <AlphabetClient profileId={profile.id} />;
}
