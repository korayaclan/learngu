import { Capacitor, CapacitorHttp, registerPlugin, type PluginListenerHandle } from "@capacitor/core";

/** Güncellemelerin kontrol edildiği GitHub deposu (fork veya upstream). */
export const UPDATE_REPO = "korayaclan/learngu";

/** Build zamanı yedek değerleri (native tarafta PackageManager'dan okunur). */
export const FALLBACK_VERSION_NAME = "0.4.16";
export const FALLBACK_VERSION_CODE = 36;

export type SecureSecrets = {
  anthropicKey?: string;
  openaiKey?: string;
};

interface AppUpdaterPluginInterface {
  getSecureSecrets(): Promise<SecureSecrets>;
  setSecureSecrets(options: SecureSecrets): Promise<void>;
  clearSecureSecrets(): Promise<void>;
  setSystemBarBackground(options: { color: string }): Promise<void>;
  shareBackupFile(options: { fileName: string; content: string; title?: string }): Promise<{ status: "shared" }>;
  getAppVersion(): Promise<{ versionName: string; versionCode: number }>;
  downloadAndInstall(options: {
    url: string;
    fileName: string;
    expectedSha256?: string;
  }): Promise<{ status: "installing" | "permission_required" }>;
  installDownloaded(options: { fileName: string }): Promise<{ status: "installing" | "permission_required" }>;
  addListener(
    eventName: "downloadProgress",
    listenerFunc: (info: { progress: number; downloadedBytes: number; totalBytes: number }) => void,
  ): Promise<PluginListenerHandle>;
}

const AppUpdater = registerPlugin<AppUpdaterPluginInterface>("AppUpdater");

export async function getNativeSecureSecrets(): Promise<SecureSecrets | null> {
  if (!Capacitor.isNativePlatform()) return null;
  try {
    return await AppUpdater.getSecureSecrets();
  } catch {
    return null;
  }
}

export async function setNativeSecureSecrets(secrets: SecureSecrets): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false;
  try {
    await AppUpdater.setSecureSecrets(secrets);
    return true;
  } catch {
    return false;
  }
}

export async function clearNativeSecureSecrets(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await AppUpdater.clearSecureSecrets();
  } catch {
    // eski native sürümde sessizce yoksay
  }
}

export async function setSystemBarBackground(color: string): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await AppUpdater.setSystemBarBackground({ color });
  } catch {
    // eski native sürümde sessizce yoksay
  }
}

export async function shareBackupFile(fileName: string, content: string, title?: string): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false;
  await AppUpdater.shareBackupFile({ fileName, content, title });
  return true;
}

export type InstalledVersion = {
  versionName: string;
  versionCode: number;
};

export type UpdateInfo = {
  available: boolean;
  current: InstalledVersion;
  latestVersion: string;
  latestBuildCode: number;
  tagName: string;
  releaseUrl: string;
  apkUrl: string | null;
  apkName: string;
  apkSize: number;
  apkSha256: string | null;
  notes: string;
  publishedAt: string | null;
};

export async function getInstalledVersion(): Promise<InstalledVersion> {
  if (Capacitor.isNativePlatform()) {
    try {
      return await AppUpdater.getAppVersion();
    } catch {
      // yedek değerlere düş
    }
  }
  return { versionName: FALLBACK_VERSION_NAME, versionCode: FALLBACK_VERSION_CODE };
}

function parseBuildCode(body: string, assetName: string, tagName: string): number {
  const marker = body.match(/versionCode\s*:\s*(\d+)/i);
  if (marker) return Number(marker[1]);
  const assetMatch = assetName.match(/-b(\d+)-/i);
  if (assetMatch) return Number(assetMatch[1]);
  const tagMatch = tagName.match(/android\.(\d+)/i);
  if (tagMatch) return Number(tagMatch[1]);
  return 0;
}

function compareSemver(a: string, b: string): number {
  const pa = a.replace(/^v/i, "").split("-")[0].split(".").map((n) => Number(n) || 0);
  const pb = b.replace(/^v/i, "").split("-")[0].split(".").map((n) => Number(n) || 0);
  for (let i = 0; i < 3; i++) {
    if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) - (pb[i] ?? 0);
  }
  return 0;
}

type GitHubRelease = {
  tag_name?: string;
  name?: string;
  html_url?: string;
  body?: string;
  published_at?: string;
  assets?: { name?: string; browser_download_url?: string; size?: number; digest?: string | null }[];
};

export async function checkForUpdate(): Promise<UpdateInfo> {
  const current = await getInstalledVersion();
  const url = `https://api.github.com/repos/${UPDATE_REPO}/releases/latest`;
  let rel: GitHubRelease;

  if (Capacitor.isNativePlatform()) {
    const res = await CapacitorHttp.request({
      url,
      method: "GET",
      headers: { Accept: "application/vnd.github+json", "User-Agent": "Learngu-Android" },
      connectTimeout: 15_000,
      readTimeout: 20_000,
    });
    if (res.status < 200 || res.status >= 300) {
      throw new Error(`Güncelleme kontrolü başarısız (HTTP ${res.status})`);
    }
    rel = (typeof res.data === "string" ? JSON.parse(res.data) : res.data) as GitHubRelease;
  } else {
    const res = await fetch(url, { headers: { Accept: "application/vnd.github+json" } });
    if (!res.ok) throw new Error(`Güncelleme kontrolü başarısız (HTTP ${res.status})`);
    rel = (await res.json()) as GitHubRelease;
  }

  const tagName = rel.tag_name ?? "";
  const body = rel.body ?? "";
  const apk = (rel.assets ?? []).find((a) => a.name?.toLowerCase().endsWith(".apk"));
  const apkName = apk?.name ?? "Learngu-android.apk";
  const latestBuildCode = parseBuildCode(body, apkName, tagName);
  const latestVersion = tagName.replace(/^v/i, "").split("-")[0] || current.versionName;

  const newerByCode = latestBuildCode > 0 && latestBuildCode > current.versionCode;
  const newerBySemver = compareSemver(latestVersion, current.versionName) > 0;
  const apkSha256 =
    typeof apk?.digest === "string" && apk.digest.toLowerCase().startsWith("sha256:")
      ? apk.digest.slice(7).trim().toLowerCase()
      : null;

  return {
    available: Boolean(apk?.browser_download_url && (newerByCode || newerBySemver)),
    current,
    latestVersion,
    latestBuildCode,
    tagName,
    releaseUrl: rel.html_url ?? `https://github.com/${UPDATE_REPO}/releases`,
    apkUrl: apk?.browser_download_url ?? null,
    apkName,
    apkSize: apk?.size ?? 0,
    apkSha256,
    notes: body.replace(/<!--[\s\S]*?-->/g, "").trim(),
    publishedAt: rel.published_at ?? null,
  };
}

export async function downloadAndInstallUpdate(
  info: UpdateInfo,
  onProgress?: (pct: number) => void,
): Promise<"installing" | "permission_required" | "opened_browser"> {
  if (!info.apkUrl) throw new Error("İndirilebilir APK dosyası bulunamadı.");
  if (!Capacitor.isNativePlatform()) {
    window.open(info.apkUrl, "_blank", "noopener,noreferrer");
    return "opened_browser";
  }

  const handle = await AppUpdater.addListener("downloadProgress", ({ progress }) => {
    onProgress?.(progress);
  });
  try {
    const res = await AppUpdater.downloadAndInstall({
      url: info.apkUrl,
      fileName: info.apkName,
      expectedSha256: info.apkSha256 ?? undefined,
    });
    return res.status;
  } finally {
    await handle.remove().catch(() => {});
  }
}

export async function retryInstallUpdate(fileName: string): Promise<"installing" | "permission_required"> {
  const res = await AppUpdater.installDownloaded({ fileName });
  return res.status;
}
