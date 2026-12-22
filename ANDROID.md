# Learngu Android (Bağımsız APK)

Learngu'nun bilgisayar veya ek sunucu gerektirmeyen, tamamen telefon içinde çalışan Android sürümüdür.

## Özellikler

- **API'siz başlangıç (çevrimdışı mod):** Uygulama API anahtarı girmeden doğrudan açılır. Profiller, Seviye Testi (çoktan seçmeli), FSRS Kelime Kartları (`kelime = anlam` ile elle ekleme), Kiril Alfabesi Kursu ve İlerleme tamamen çevrimdışı çalışır.
- **Güncel Bulut Yapay Zekâ API'leri:** Üst çubuktaki **⚙️ API Ayarları** bölümünden istediğin zaman ekleyip değiştirebilirsin:
  - **Gemini (Google)** — `gemini-3.8-flash`, `gemini-3.5-flash-lite` (ücretsiz katman)
  - **OpenRouter** — `openrouter/free` (kredi kartsız ücretsiz yönlendirici)
  - **Groq** — `qwen/qwen3.8-27b`, `openai/gpt-oss-120b`, `openai/gpt-oss-20b` (önerilen — ücretsiz, çok hızlı)
  - **ChatGPT (OpenAI)** — `gpt-5.4-mini`, `gpt-5-mini`, `gpt-4.1-mini`
  - **Claude (Anthropic)** — `claude-sonnet-5-5`, `claude-haiku-5-5`, `claude-sonnet-4-6`
  - **DeepSeek** — `deepseek-flash`, `deepseek-v4-pro`
  - **Mistral** — `mistral-small-latest`, `mistral-large-latest`
  - **Özel OpenAI Uyumlu** — GitHub Models, Cerebras, Ollama, LM Studio vb.
- **Uygulama İçi Güncelleme (In-App Update):** Yeni sürüm yayınlandığında otomatik kontrol edilir; üst şeritten veya **Ayarlar → Uygulama Güncellemeleri** bölümünden tek dokunuşla indirip veri kaybı olmadan doğrudan üzerine kurabilirsin.
- **Windows teması (Açık + Koyu):** Windows masaüstü sürümündeki **Plus Jakarta Sans** yazı tipi ve lavanta-mor palet gömülüdür; üst çubuktaki **☀️ / 🌙** düğmesiyle tek dokunuşta açık/koyu tema değiştirilebilir.
- **Yerel ses ve mikrofon:** Android'in yerleşik TTS ve konuşma tanıma motorlarıyla çalışır.
- **Paylaşılan çekirdek:** `mobile/` alt uygulaması, üst dizindeki Learngu arayüz bileşenlerini (`components/`, `app/*/*-client.tsx`), promptları (`lib/prompts/`), FSRS kart motorunu (`lib/cards.ts`), ders/okuma kalite hattını (`lib/lesson.ts`, `lib/reading.ts`), konuşma koçunu (`lib/coach.ts`) ve çevirileri (`lib/i18n/`) doğrudan paylaşır. Masaüstü/web sürümüne dokunulmaz.

## APK İndirme (GitHub Releases)

En güncel APK dosyasını doğrudan **Releases** sayfasından indirip kurabilirsin. Sabit imza anahtarı (`mobile/android/app/learngu-debug.keystore`) kullanıldığı için sonraki güncellemeler paket çakışması olmadan mevcut uygulamanın üzerine kurulur.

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

## Lisans

Bu Android uyarlaması, Learngu'nun geri kalanıyla aynı [GNU AGPL-3.0](LICENSE) lisansı altındadır.
