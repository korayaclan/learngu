import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ProfilesClient } from "@/app/profiles/profiles-client";
import { listProfileDTOs } from "@/lib/profile";
import type { ProfileDTO } from "@/lib/profile-types";
import { useMobileRouter } from "../router";

export function ProfilesPage() {
  const params = useSearchParams();
  const { refreshKey } = useMobileRouter();
  const [profiles, setProfiles] = useState<ProfileDTO[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    listProfileDTOs().then((list) => {
      if (!cancelled) setProfiles(list);
    });
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  if (!profiles) return null;

  const raw = params.get("next") ?? "/";
  const next = raw.startsWith("/") && !raw.startsWith("//") && !raw.startsWith("/profiles") ? raw : "/";
  const editStr = params.get("edit");
  const edit = editStr ? Number(editStr) : null;

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 p-4 sm:p-6">
      <ProfilesClient
        key={`${refreshKey}-${profiles.length}-${edit ?? ""}`}
        profiles={profiles}
        next={next}
        startNew={params.get("new") === "1" || profiles.length === 0}
        editId={edit}
      />
    </main>
  );
}
