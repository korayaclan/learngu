# Learngu Android (Bağımsız APK)

Learngu'nun bilgisayar veya ek sunucu gerektirmeyen, tamamen telefon içinde çalışan Android sürümüdür.

## Nasıl çalışır?

- **Yerel veri:** Profillerin, FSRS kelime kartların, derslerin, okuma metinlerin, hataların ve sohbet geçmişin telefonunda (IndexedDB) saklanır. Kurulum ekranından JSON olarak yedekleyip geri yükleyebilirsin.
- **Yapay zekâ:** Masaüstündeki 2,5–5 GB'lık yerel GGUF modeli yerine doğrudan telefonundan bulut API'lerine bağlanır:
  - **Gemini (Google)** — ücretsiz katman mevcut (`aistudio.google.com/apikey`)
  - **OpenRouter** (`openrouter.ai/keys`)
  - **Groq** (`console.groq.com/keys`)
  - **ChatGPT (OpenAI)** (`platform.openai.com/api-keys`)
  - **Claude (Anthropic)** (`console.anthropic.com`)
  - **Özel OpenAI Uyumlu** (kendi sunucun veya yerel ağdaki Ollama)
- **Ses ve mikrofon:** İngilizce, Fransızca ve Rusça sesli okuma Android'in yerleşik TTS (metinden sese) motoruyla, konuşma pratiği ise Android'in yerleşik konuşma tanıma (mikrofon) motoruyla çalışır.
- **Paylaşılan çekirdek:** `mobile/` alt uygulaması, üst dizindeki Learngu arayüz bileşenlerini (`components/`, `app/*/*-client.tsx`), promptları (`lib/prompts/`), FSRS kart motorunu (`lib/cards.ts`), ders/okuma kalite hattını (`lib/lesson.ts`, `lib/reading.ts`), konuşma koçunu (`lib/coach.ts`) ve çevirileri (`lib/i18n/`) doğrudan paylaşır. Masaüstü/web sürümüne dokunulmaz.

## APK İndirme (GitHub Actions)

Depoda `.github/workflows/android-apk.yml` iş akışı hazırdır:

1. GitHub'da **Actions → Android APK Build** sekmesine git.
2. En son başarılı çalışmaya tıkla (veya **Run workflow** ile manuel başlat).
3. Alt kısımdaki **Artifacts** bölümünden `learngu-android-debug-apk` dosyasını indir, zip'ten çıkar ve telefonuna kur.

> Android, Play Store dışından yüklenen APK'lar için "Bilinmeyen kaynaklardan uygulama yükle" izni ister.

## Kaynak Koddan Derleme

Gerekenler: Node.js 22+, Java 21 (JDK), Android SDK (API 35/36).

```bash
cd mobile
npm install
npm run android:apk
```

Üretilen APK yolu:

```text
mobile/android/app/build/outputs/apk/debug/app-debug.apk
```

### İmzalı Release APK

```bash
cd mobile
npm run android:release
```

## Lisans

Bu Android uyarlaması, Learngu'nun geri kalanıyla aynı [GNU AGPL-3.0](LICENSE) lisansı altındadır.
