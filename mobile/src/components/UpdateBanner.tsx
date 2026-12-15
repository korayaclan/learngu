import { useEffect, useState } from "react";
import { Download, RefreshCw, X } from "lucide-react";
import { useLocale } from "@/components/i18n-provider";
import { Button } from "@/components/ui/button";
import { checkForUpdate, downloadAndInstallUpdate, retryInstallUpdate, type UpdateInfo } from "../engine/updater";

let checkedThisSession = false;

/**
 * Uygulama açıldığında arka planda yeni Android sürümünü kontrol eder;
 * yeni bir sürüm varsa üstte tek dokunuşla indirip kuran şık bir şerit gösterir.
 */
export function UpdateBanner() {
  const locale = useLocale();
  const isTr = locale === "tr";
  const [info, setInfo] = useState<UpdateInfo | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [phase, setPhase] = useState<"idle" | "downloading" | "permission" | "error">("idle");
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (checkedThisSession) return;
    checkedThisSession = true;
    const timer = setTimeout(() => {
      checkForUpdate()
        .then((res) => {
          if (res.available) setInfo(res);
        })
        .catch(() => {
          // çevrimdışıysa sessizce yoksay
        });
    }, 1500);
    return () => clearTimeout(timer);
  }, []);

  if (!info || dismissed) return null;

  async function startUpdate() {
    if (!info) return;
    setPhase("downloading");
    setProgress(0);
    setError(null);
    try {
      const status = await downloadAndInstallUpdate(info, setProgress);
      if (status === "permission_required") {
        setPhase("permission");
      } else {
        setPhase("idle");
      }
    } catch (e) {
      setError((e as Error).message);
      setPhase("error");
    }
  }

  async function retryInstall() {
    if (!info) return;
    try {
      const status = await retryInstallUpdate(info.apkName);
      if (status === "installing") setPhase("idle");
    } catch (e) {
      setError((e as Error).message);
      setPhase("error");
    }
  }

  return (
    <div className="bg-primary/10 border-primary/20 shrink-0 border-b">
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-1.5 px-3 py-1.5 text-xs sm:px-6">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <span aria-hidden className="shrink-0">✨</span>
            <p className="truncate font-semibold">
              {isTr ? `Yeni sürüm: v${info.latestVersion}` : `New version: v${info.latestVersion}`}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {phase === "downloading" ? (
              <span className="text-primary font-semibold tabular-nums">
                {isTr ? `%${progress}` : `${progress}%`}
              </span>
            ) : phase === "permission" ? (
              <Button size="xs" className="h-7 rounded-full px-3 text-xs" onClick={() => void retryInstall()}>
                <RefreshCw className="size-3" />
                {isTr ? "Kur" : "Install"}
              </Button>
            ) : (
              <Button size="xs" className="h-7 rounded-full px-3 text-xs" onClick={() => void startUpdate()}>
                <Download className="size-3" />
                {isTr ? "Güncelle" : "Update"}
              </Button>
            )}
            {phase !== "downloading" && (
              <button
                type="button"
                onClick={() => setDismissed(true)}
                aria-label={isTr ? "Kapat" : "Dismiss"}
                className="text-muted-foreground hover:text-foreground inline-flex size-6 items-center justify-center rounded-full"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>
        </div>

        {phase === "downloading" && (
          <div className="bg-muted h-1.5 overflow-hidden rounded-full">
            <div className="bg-primary h-full rounded-full transition-[width]" style={{ width: `${progress}%` }} />
          </div>
        )}
        {phase === "permission" && (
          <p className="text-muted-foreground text-[11px]">
            {isTr
              ? "Ayarlarda Learngu için bilinmeyen uygulama iznini açtıktan sonra 'Kur'a dokun."
              : "Enable 'Install unknown apps' for Learngu in Settings, then tap Install."}
          </p>
        )}
        {error && <p className="text-destructive text-[11px]">{error}</p>}
      </div>
    </div>
  );
}
