package app.learngu.android;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.content.pm.SigningInfo;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

@CapacitorPlugin(name = "AppUpdater")
public class AppUpdaterPlugin extends Plugin {
    private static final String KEYSTORE_PROVIDER = "AndroidKeyStore";
    private static final String KEY_ALIAS = "learngu_api_keys_v1";
    private static final String SECURE_PREFS = "learngu_secure_prefs";
    private static final String PREF_CIPHERTEXT = "secrets_v1";
    private static final String AES_GCM = "AES/GCM/NoPadding";
    private static final int GCM_IV_LENGTH = 12;
    private static final int GCM_TAG_BITS = 128;

    private final ExecutorService executor = Executors.newSingleThreadExecutor();

    private SecretKey getOrCreateSecretKey() throws Exception {
        KeyStore ks = KeyStore.getInstance(KEYSTORE_PROVIDER);
        ks.load(null);
        if (ks.containsAlias(KEY_ALIAS)) {
            KeyStore.Entry entry = ks.getEntry(KEY_ALIAS, null);
            if (entry instanceof KeyStore.SecretKeyEntry) {
                return ((KeyStore.SecretKeyEntry) entry).getSecretKey();
            }
        }
        KeyGenerator keyGen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE_PROVIDER);
        KeyGenParameterSpec spec = new KeyGenParameterSpec.Builder(
            KEY_ALIAS,
            KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT
        )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .build();
        keyGen.init(spec);
        return keyGen.generateKey();
    }

    private String encryptString(String plain) throws Exception {
        Cipher cipher = Cipher.getInstance(AES_GCM);
        cipher.init(Cipher.ENCRYPT_MODE, getOrCreateSecretKey());
        byte[] iv = cipher.getIV();
        byte[] cipherBytes = cipher.doFinal(plain.getBytes(StandardCharsets.UTF_8));
        byte[] combined = new byte[iv.length + cipherBytes.length];
        System.arraycopy(iv, 0, combined, 0, iv.length);
        System.arraycopy(cipherBytes, 0, combined, iv.length, cipherBytes.length);
        return Base64.encodeToString(combined, Base64.NO_WRAP);
    }

    private String decryptString(String encoded) throws Exception {
        byte[] combined = Base64.decode(encoded, Base64.NO_WRAP);
        if (combined.length <= GCM_IV_LENGTH) {
            return "{}";
        }
        byte[] iv = new byte[GCM_IV_LENGTH];
        byte[] cipherBytes = new byte[combined.length - GCM_IV_LENGTH];
        System.arraycopy(combined, 0, iv, 0, GCM_IV_LENGTH);
        System.arraycopy(combined, GCM_IV_LENGTH, cipherBytes, 0, cipherBytes.length);
        Cipher cipher = Cipher.getInstance(AES_GCM);
        cipher.init(Cipher.DECRYPT_MODE, getOrCreateSecretKey(), new GCMParameterSpec(GCM_TAG_BITS, iv));
        byte[] plainBytes = cipher.doFinal(cipherBytes);
        return new String(plainBytes, StandardCharsets.UTF_8);
    }

    @PluginMethod
    public void getSecureSecrets(PluginCall call) {
        try {
            SharedPreferences prefs = getContext().getSharedPreferences(SECURE_PREFS, Context.MODE_PRIVATE);
            String encoded = prefs.getString(PREF_CIPHERTEXT, null);
            if (encoded == null || encoded.isEmpty()) {
                call.resolve(new JSObject());
                return;
            }
            String json = decryptString(encoded);
            call.resolve(new JSObject(json));
        } catch (Exception e) {
            // Anahtar bozulduysa veya sıfırlandıysa uygulamayı kilitlemeden boş dön
            call.resolve(new JSObject());
        }
    }

    @PluginMethod
    public void setSecureSecrets(PluginCall call) {
        try {
            JSObject payload = new JSObject();
            String anthropicKey = call.getString("anthropicKey", "");
            String openaiKey = call.getString("openaiKey", "");
            if (anthropicKey != null && !anthropicKey.isEmpty()) {
                payload.put("anthropicKey", anthropicKey);
            }
            if (openaiKey != null && !openaiKey.isEmpty()) {
                payload.put("openaiKey", openaiKey);
            }
            SharedPreferences prefs = getContext().getSharedPreferences(SECURE_PREFS, Context.MODE_PRIVATE);
            if (payload.length() == 0) {
                prefs.edit().remove(PREF_CIPHERTEXT).apply();
            } else {
                prefs.edit().putString(PREF_CIPHERTEXT, encryptString(payload.toString())).apply();
            }
            call.resolve();
        } catch (Exception e) {
            call.reject("Şifreli anahtar kaydedilemedi: " + e.getMessage());
        }
    }

    @PluginMethod
    public void clearSecureSecrets(PluginCall call) {
        SharedPreferences prefs = getContext().getSharedPreferences(SECURE_PREFS, Context.MODE_PRIVATE);
        prefs.edit().remove(PREF_CIPHERTEXT).apply();
        call.resolve();
    }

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

    private static final String ALLOWED_REPO_PATH_PREFIX = "/korayaclan/learngu/releases/download/";

    private boolean isAllowedDownloadUrl(URL url, boolean isInitial) {
        if (url == null || !"https".equalsIgnoreCase(url.getProtocol())) {
            return false;
        }
        String host = url.getHost() != null ? url.getHost().toLowerCase(Locale.ROOT) : "";
        String path = url.getPath() != null ? url.getPath() : "";
        if (isInitial) {
            return "github.com".equals(host) && path.startsWith(ALLOWED_REPO_PATH_PREFIX);
        }
        if ("github.com".equals(host)) {
            return path.startsWith(ALLOWED_REPO_PATH_PREFIX);
        }
        return host.endsWith(".githubusercontent.com");
    }

    private String toHex(byte[] bytes) {
        StringBuilder sb = new StringBuilder(bytes.length * 2);
        for (byte b : bytes) {
            sb.append(String.format(Locale.ROOT, "%02x", b));
        }
        return sb.toString();
    }

    private String computeSha256(File file) throws Exception {
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        try (InputStream in = new FileInputStream(file)) {
            byte[] buf = new byte[16384];
            int n;
            while ((n = in.read(buf)) != -1) {
                digest.update(buf, 0, n);
            }
        }
        return toHex(digest.digest());
    }

    @PluginMethod
    public void downloadAndInstall(PluginCall call) {
        final String urlStr = call.getString("url");
        final String rawName = call.getString("fileName", "learngu-update.apk");
        final String rawExpectedSha = call.getString("expectedSha256", "");
        final String expectedSha256 = rawExpectedSha != null
            ? rawExpectedSha.replaceFirst("(?i)^sha256:", "").trim().toLowerCase(Locale.ROOT)
            : "";
        if (urlStr == null || urlStr.trim().isEmpty()) {
            call.reject("İndirme adresi (url) gerekli.");
            return;
        }
        try {
            URL initial = new URL(urlStr);
            if (!isAllowedDownloadUrl(initial, true)) {
                call.reject("Güvenlik nedeniyle yalnızca resmi GitHub Releases (HTTPS) bağlantıları kabul edilir.");
                return;
            }
        } catch (Exception e) {
            call.reject("Geçersiz indirme adresi.");
            return;
        }
        final String safeName = rawName.replaceAll("[^a-zA-Z0-9._-]", "_");

        executor.execute(() -> {
            HttpURLConnection conn = null;
            File tmpFile = null;
            File apkFile = null;
            try {
                File dir = new File(getContext().getCacheDir(), "updates");
                if (!dir.exists()) {
                    dir.mkdirs();
                }
                apkFile = new File(dir, safeName);
                tmpFile = new File(dir, safeName + ".part");

                String currentUrl = urlStr;
                for (int redirects = 0; redirects < 6; redirects++) {
                    URL u = new URL(currentUrl);
                    if (!isAllowedDownloadUrl(u, redirects == 0)) {
                        throw new SecurityException("Güvenli olmayan yönlendirme engellendi.");
                    }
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
                        URL nextUrl = new URL(u, loc);
                        if (!isAllowedDownloadUrl(nextUrl, false)) {
                            throw new SecurityException("İzin verilmeyen indirme sunucusuna yönlendirme engellendi.");
                        }
                        currentUrl = nextUrl.toString();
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

                if (!expectedSha256.isEmpty()) {
                    String actualSha256 = computeSha256(tmpFile);
                    if (!actualSha256.equals(expectedSha256)) {
                        tmpFile.delete();
                        throw new SecurityException("İndirilen dosyanın SHA-256 doğrulaması başarısız oldu.");
                    }
                }

                verifyDownloadedApk(tmpFile);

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
                if (tmpFile != null && tmpFile.exists()) {
                    tmpFile.delete();
                }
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
        try {
            verifyDownloadedApk(apkFile);
        } catch (Exception e) {
            apkFile.delete();
            call.reject("APK güvenlik doğrulaması başarısız: " + e.getMessage());
            return;
        }
        triggerInstall(apkFile, call);
    }

    @SuppressWarnings("deprecation")
    private Set<String> getCertSha256Set(PackageInfo info) throws Exception {
        Set<String> hashes = new HashSet<>();
        if (info == null) {
            return hashes;
        }
        Signature[] sigs = null;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P && info.signingInfo != null) {
            SigningInfo si = info.signingInfo;
            sigs = si.hasMultipleSigners() ? si.getApkContentsSigners() : si.getSigningCertificateHistory();
        } else {
            sigs = info.signatures;
        }
        if (sigs == null) {
            return hashes;
        }
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        for (Signature sig : sigs) {
            if (sig != null) {
                hashes.add(toHex(md.digest(sig.toByteArray())));
                md.reset();
            }
        }
        return hashes;
    }

    @SuppressWarnings("deprecation")
    private void verifyDownloadedApk(File apkFile) throws Exception {
        Context ctx = getContext();
        PackageManager pm = ctx.getPackageManager();
        int sigFlag = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
            ? PackageManager.GET_SIGNING_CERTIFICATES
            : PackageManager.GET_SIGNATURES;

        PackageInfo archiveInfo = pm.getPackageArchiveInfo(apkFile.getAbsolutePath(), sigFlag);
        if (archiveInfo == null) {
            throw new SecurityException("İndirilen APK okunamadı veya bozuk.");
        }
        if (!ctx.getPackageName().equals(archiveInfo.packageName)) {
            throw new SecurityException("APK paket kimliği mevcut uygulamayla eşleşmiyor.");
        }

        PackageInfo installedInfo = pm.getPackageInfo(ctx.getPackageName(), sigFlag);
        Set<String> installedCerts = getCertSha256Set(installedInfo);
        Set<String> archiveCerts = getCertSha256Set(archiveInfo);

        if (installedCerts.isEmpty() || archiveCerts.isEmpty() || !installedCerts.equals(archiveCerts)) {
            throw new SecurityException("APK imza sertifikası mevcut uygulamayla eşleşmiyor.");
        }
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
