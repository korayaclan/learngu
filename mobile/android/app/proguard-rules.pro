# Learngu Android R8 / ProGuard kuralları
# Capacitor eklentileri ve JavaScript köprüsü reflection ile çağrıldığı için korunur.

-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod

# Yerel Learngu eklentileri (AppUpdaterPlugin, MainActivity)
-keep class app.learngu.android.** { *; }

# Capacitor çekirdek ve resmi/topluluk eklentileri
-keep @com.getcapacitor.annotation.CapacitorPlugin public class * {
    @com.getcapacitor.PluginMethod public *;
    public <init>();
}
-keep class com.getcapacitor.** { *; }
-keep class com.capacitorjs.** { *; }
-keep class com.getcapacitor.community.** { *; }

# AndroidX WebKit / FileProvider
-keep class androidx.core.content.FileProvider { *; }
-dontwarn org.apache.cordova.**
