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
    <div className="mx-auto w-full max-w-2xl px-4 pt-2 sm:px-6">
      <div className="bg-primary/10 ring-primary/30 flex flex-col gap-2 rounded-2xl p-3 text-sm ring-1">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="font-semibold">
              ✨ {isTr ? `Yeni sürüm hazır: v${info.latestVersion}` : `Update available: v${info.latestVersion}`}
              {info.latestBuildCode > 0 && (
                <span className="text-muted-foreground ml-1.5 text-xs font-normal">(build {info.latestBuildCode})</span>
              )}
            </p>
            {phase === "permission" && (
              <p className="text-muted-foreground mt-0.5 text-xs">
                {isTr
                  ? "Ayarlarda Learngu için bilinmeyen uygulama yükleme iznini açtıktan sonra 'Kur'a dokun."
                  : "Enable 'Install unknown apps' for Learngu in Android Settings, then tap Install."}
              </p>
            )}
            {error && <p className="text-destructive mt-0.5 text-xs">{error}</p>}
          </div>
          {phase !== "downloading" && (
            <button
              type="button"
              onClick={() => setDismissed(true)}
              aria-label={isTr ? "Kapat" : "Dismiss"}
              className="text-muted-foreground hover:text-foreground rounded-full p-1"
            >
              <X className="size-4" />
            </button>
          )}
        </div>

        {phase === "downloading" ? (
          <div className="flex flex-col gap-1">
            <div className="bg-muted h-2 overflow-hidden rounded-full">
              <div className="bg-primary h-full rounded-full transition-[width]" style={{ width: `${progress}%` }} />
            </div>
            <p className="text-muted-foreground text-xs tabular-nums">
              {isTr ? `İndiriliyor… %${progress}` : `Downloading… ${progress}%`}
            </p>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            {phase === "permission" ? (
              <Button size="sm" onClick={() => void retryInstall()}>
                <RefreshCw className="size-3.5" />
                {isTr ? "İndirilen APK'yı kur" : "Install downloaded APK"}
              </Button>
            ) : (
              <Button size="sm" onClick={() => void startUpdate()}>
                <Download className="size-3.5" />
                {isTr ? "İndir ve güncelle" : "Download & update"}
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
