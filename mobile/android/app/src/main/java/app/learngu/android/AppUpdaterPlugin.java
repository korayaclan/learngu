package app.learngu.android;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "AppUpdater")
public class AppUpdaterPlugin extends Plugin {
    private final ExecutorService executor = Executors.newSingleThreadExecutor();

    @PluginMethod
    public void setSystemBarBackground(PluginCall call) {
        final String colorStr = call.getString("color", "#faf9ff");
        if (getActivity() == null) {
            call.resolve();
            return;
        }
        getActivity().runOnUiThread(() -> {
            try {
                int color = Color.parseColor(colorStr);
                getActivity().getWindow().getDecorView().setBackgroundColor(color);
            } catch (Exception ignored) {
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void getAppVersion(PluginCall call) {
        try {
            Context ctx = getContext();
            PackageInfo info = ctx.getPackageManager().getPackageInfo(ctx.getPackageName(), 0);
            long code = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                ? info.getLongVersionCode()
                : info.versionCode;
            JSObject ret = new JSObject();
            ret.put("versionName", info.versionName != null ? info.versionName : "0.0.0");
            ret.put("versionCode", code);
            call.resolve(ret);
        } catch (PackageManager.NameNotFoundException e) {
            call.reject("Uygulama sürümü okunamadı: " + e.getMessage());
        }
    }

    @PluginMethod
    public void downloadAndInstall(PluginCall call) {
        final String urlStr = call.getString("url");
        final String rawName = call.getString("fileName", "learngu-update.apk");
        if (urlStr == null || urlStr.trim().isEmpty()) {
            call.reject("İndirme adresi (url) gerekli.");
            return;
        }
        final String safeName = rawName.replaceAll("[^a-zA-Z0-9._-]", "_");

        executor.execute(() -> {
            HttpURLConnection conn = null;
            try {
                File dir = new File(getContext().getCacheDir(), "updates");
                if (!dir.exists()) {
                    dir.mkdirs();
                }
                File apkFile = new File(dir, safeName);
                File tmpFile = new File(dir, safeName + ".part");

                String currentUrl = urlStr;
                for (int redirects = 0; redirects < 6; redirects++) {
                    URL u = new URL(currentUrl);
                    conn = (HttpURLConnection) u.openConnection();
                    conn.setInstanceFollowRedirects(false);
                    conn.setConnectTimeout(20000);
                    conn.setReadTimeout(60000);
                    conn.setRequestProperty("User-Agent", "Learngu-Android-Updater");
                    int code = conn.getResponseCode();
                    if (code == HttpURLConnection.HTTP_MOVED_TEMP
                        || code == HttpURLConnection.HTTP_MOVED_PERM
                        || code == HttpURLConnection.HTTP_SEE_OTHER
                        || code == 307
                        || code == 308) {
                        String loc = conn.getHeaderField("Location");
                        conn.disconnect();
                        if (loc == null || loc.isEmpty()) {
                            throw new RuntimeException("Yönlendirme adresi boş.");
                        }
                        currentUrl = new URL(u, loc).toString();
                        continue;
                    }
                    break;
                }

                if (conn == null) {
                    throw new RuntimeException("Bağlantı kurulamadı.");
                }
                int status = conn.getResponseCode();
                if (status < 200 || status >= 300) {
                    throw new RuntimeException("İndirme başarısız (HTTP " + status + ")");
                }

                long total = conn.getContentLengthLong();
                long downloaded = 0;
                int lastPercent = -1;

                try (InputStream in = conn.getInputStream();
                     FileOutputStream out = new FileOutputStream(tmpFile)) {
                    byte[] buffer = new byte[16384];
                    int read;
                    while ((read = in.read(buffer)) != -1) {
                        out.write(buffer, 0, read);
                        downloaded += read;
                        if (total > 0) {
                            int pct = (int) Math.min(100, (downloaded * 100L) / total);
                            if (pct != lastPercent) {
                                lastPercent = pct;
                                JSObject prog = new JSObject();
                                prog.put("progress", pct);
                                prog.put("downloadedBytes", downloaded);
                                prog.put("totalBytes", total);
                                notifyListeners("downloadProgress", prog);
                            }
                        }
                    }
                    out.flush();
                }

                if (apkFile.exists()) {
                    apkFile.delete();
                }
                if (!tmpFile.renameTo(apkFile)) {
                    throw new RuntimeException("APK dosyası kaydedilemedi.");
                }

                JSObject doneProg = new JSObject();
                doneProg.put("progress", 100);
                doneProg.put("downloadedBytes", downloaded);
                doneProg.put("totalBytes", total > 0 ? total : downloaded);
                notifyListeners("downloadProgress", doneProg);

                triggerInstall(apkFile, call);
            } catch (Exception e) {
                call.reject("Güncelleme indirilemedi: " + e.getMessage());
            } finally {
                if (conn != null) {
                    conn.disconnect();
                }
            }
        });
    }

    @PluginMethod
    public void shareBackupFile(PluginCall call) {
        final String rawName = call.getString("fileName", "learngu-yedek.json");
        final String content = call.getString("content");
        final String title = call.getString("title", "Learngu Yedeği");
        if (content == null) {
            call.reject("Yedek içeriği boş.");
            return;
        }
        final String safeName = rawName.replaceAll("[^a-zA-Z0-9._-]", "_");
        executor.execute(() -> {
            try {
                Context ctx = getContext();
                File dir = new File(ctx.getCacheDir(), "backups");
                if (!dir.exists()) {
                    dir.mkdirs();
                }
                File outFile = new File(dir, safeName);
                try (FileOutputStream out = new FileOutputStream(outFile)) {
                    out.write(content.getBytes(java.nio.charset.StandardCharsets.UTF_8));
                    out.flush();
                }

                Uri uri = FileProvider.getUriForFile(ctx, ctx.getPackageName() + ".fileprovider", outFile);
                Intent sendIntent = new Intent(Intent.ACTION_SEND);
                sendIntent.setType("application/json");
                sendIntent.putExtra(Intent.EXTRA_STREAM, uri);
                sendIntent.putExtra(Intent.EXTRA_SUBJECT, safeName);
                sendIntent.setClipData(android.content.ClipData.newRawUri(safeName, uri));
                sendIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);

                Intent chooser = Intent.createChooser(sendIntent, title);
                chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_GRANT_READ_URI_PERMISSION);
                ctx.startActivity(chooser);

                JSObject ret = new JSObject();
                ret.put("status", "shared");
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("Yedek paylaşılamadı: " + e.getMessage());
            }
        });
    }

    @PluginMethod
    public void installDownloaded(PluginCall call) {
        final String rawName = call.getString("fileName", "learngu-update.apk");
        final String safeName = rawName.replaceAll("[^a-zA-Z0-9._-]", "_");
        File apkFile = new File(new File(getContext().getCacheDir(), "updates"), safeName);
        if (!apkFile.exists()) {
            call.reject("İndirilen güncelleme dosyası bulunamadı.");
            return;
        }
        triggerInstall(apkFile, call);
    }

    private void triggerInstall(File apkFile, PluginCall call) {
        Context ctx = getContext();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !ctx.getPackageManager().canRequestPackageInstalls()) {
            Intent permIntent = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES);
            permIntent.setData(Uri.parse("package:" + ctx.getPackageName()));
            permIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(permIntent);
            JSObject ret = new JSObject();
            ret.put("status", "permission_required");
            call.resolve(ret);
            return;
        }

        Uri apkUri = FileProvider.getUriForFile(ctx, ctx.getPackageName() + ".fileprovider", apkFile);
        Intent installIntent = new Intent(Intent.ACTION_VIEW);
        installIntent.setDataAndType(apkUri, "application/vnd.android.package-archive");
        installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        ctx.startActivity(installIntent);

        JSObject ret = new JSObject();
        ret.put("status", "installing");
        call.resolve(ret);
    }
}
