<p align="center">
  <img src="public/icons/learngu-1024.png" width="96" alt="Learngu CE logosu" />
</p>

<h1 align="center">Learngu CE — Android Topluluk Sürümü</h1>

<p align="center"><a href="README.md">English</a> · <b>Türkçe</b></p>

<p align="center">
  Berke Türk'ün açık kaynaklı <a href="https://github.com/berke-turk/learngu"><b>Learngu</b></a> projesinin bağımsız <b>Android APK topluluk sürümü</b>.<br/>
  PC, sunucu, hesap veya abonelik gerektirmez · Ücretsiz &amp; açık kaynak (GNU AGPL-3.0) · Verilerin yalnızca telefonunda kalır
</p>

<p align="center">
  <a href="https://github.com/korayaclan/learngu/releases/latest"><b>⬇️ Android APK İndir (Learngu CE)</b></a> ·
  <a href="https://github.com/korayaclan/learngu/issues"><b>🐛 Android Sorunu Bildir</b></a> ·
  <a href="#-kurulum-ve-ilk-ayar">📲 Kurulum</a> ·
  <a href="https://github.com/berke-turk/learngu">💻 Masaüstü Sürüm</a>
</p>

<p align="center">
  <img src="docs/images/android/tr-hero.png" alt="Learngu CE Android Topluluk Sürümü tanıtım görseli" width="840" />
</p>

> [!NOTE]
> **Topluluk Sürümü Notu:** Bu depo, [berke-turk/learngu](https://github.com/berke-turk/learngu) projesinin bağımsız Android topluluk sürümü olan **Learngu CE** (`io.github.korayaclan.learngu`) uygulamasını barındırır.
> Android'e özel tüm hata bildirimlerini ve önerileri lütfen [korayaclan/learngu/issues](https://github.com/korayaclan/learngu/issues) üzerinden iletin.
> Yerel Qwen3 ve Kokoro ile çalışan **Windows / macOS masaüstü sürümü** için orijinal depoyu ziyaret edin: [berke-turk/learngu](https://github.com/berke-turk/learngu).

---

## ✨ Neler Var?

**Learngu CE**, her gün doğrudan Android telefonunda sana kişisel bir çalışma planı sunar: **kelime tekrarı → günlük gramer dersi → dinleme + okuma → konuşma koçu**. Tüm açıklamalar ve hata düzeltmeleri **senin ana dilinde** (Türkçe dâhil 17 dil) gelir; yaptığın hatalar kaydedilerek sonraki derslerin en zayıf konularına göre şekillenir.

### 🌗 Günün Programı & Açık / Koyu Tema

Uygulamayı açtığında günün hazır: ilerleme halkası, günlük seri ve CEFR seviye takibi (`A1 → C1`). Ferah **Açık tema**, göz yormayan **Koyu tema** veya **Sistem** seçeneği arasında tek dokunuşla geçiş yapabilirsin.

<p align="center">
  <img src="docs/images/android/tr-themes.png" alt="Learngu CE Açık ve Koyu Tema ekranları" width="840" />
</p>

### 📱 Dokunmatik Deneyime Özel 4 Öğrenme Bloğu

<p align="center">
  <img src="docs/images/android/tr-features.png" alt="Learngu CE Android ekranları: Günün Programı, Günlük Dersler, Dinleme + Okuma, Konuşma Koçu" width="840" />
</p>

- **🃏 3D FSRS Kelime Kartları & Yazma Modu:** Dokunarak 3D çevir, **FSRS aralıklı tekrar** algoritmasıyla sola (**Tekrar**) veya sağa (**İyi**) kaydır; istersen **Yazarak çalış** dikte moduna geç. **Kelimelerim** ekranında tüm kartlarını ara, filtrele, sırala ve seçtiklerini hemen tekrara al.
- **📖 Günlük Dersler:** Son 14 gündeki hatalarına göre en zayıf konunu otomatik önerir (ya da temaya uyumlu konu seçiciden istediğin konuyu seçersin). Katlanabilir konu anlatımı, 5 sesli örnek, 10 alıştırma, *"Bilmiyorum / Cevabı göster"* seçeneği ve sola kaydırarak silinebilen **Tamamlanan dersler** geçmişi içerir.
- **🎧 Dinleme + Okuma:** Seviyene uygun metni önce **görmeden dinle** (Yavaş / Normal / Hızlı), dinleme sorularını çöz; ardından metni açıp oku ve yeni kelimeleri tek dokunuşla kartlarına ekle.
- **🗣️ Konuşma Koçu (52 Senaryo):** Günlük hayat, seyahat, yurt dışında yaşam, iş hayatı ve sosyal kategorilerde 52 gerçek hayat senaryosu. Koç her mesajını düzeltir, kısa açıklama ve daha doğal bir ifade sunar; mikrofon ve sesli okuma destekler.
- **✨ Her Yerde Seç:** Uygulama içindeki herhangi bir kelime ya da cümleyi seçerek dinle, bağlamına göre çevir veya tek dokunuşla kartlarına ekle.
- **🌍 Çoklu Profil & Diller:** Tek telefonda birden fazla profil oluşturabilir; **İngilizce**, **Fransızca (beta)** ve **Rusça (beta — Kiril alfabesi kursuyla)** çalışabilirsin.

---

## 📲 Kurulum ve İlk Ayar

1. **APK'yı İndir:** [**Releases**](https://github.com/korayaclan/learngu/releases/latest) sayfasından güncel imzalı `Learngu-CE-*-android.apk` dosyasını (~1.7 MB, Android 8.0+) indir.
2. **Telefona Kur:** İndirdiğin `.apk` dosyasına dokun; gerekirse tarayıcı/dosya yöneticisi için *"Bilinmeyen uygulamaları yükle"* iznini ver.
3. **Hemen Başla (Çevrimdışı veya API ile):**
   - **Çevrimdışı mod (API gerekmez):** Kelime kartları (`kelime = anlam`), Seviye Testi, İlerleme ve Kiril alfabesi API anahtarı olmadan doğrudan çalışır.
   - **Yapay zekâ destekli mod:** **Ayarlar → API** bölümünden kendi anahtarını ekle (**Google Gemini**, **Groq**, **OpenRouter**, **Anthropic Claude**, **OpenAI** veya OpenAI-uyumlu herhangi bir servis).
4. **Uygulama İçi Güncelleme:** Yeni sürüm yayınlandığında üstteki ince bildirim şeridinden **Güncelle** butonuna dokunarak verilerin korunarak doğrudan yükseltebilirsin.

---

## 🔒 Gizlilik ve Güvenlik

- **Verilerin %100 Cihazında:** Hesap, takip veya ara sunucu yok. Profillerin, kartların, derslerin ve ilerlemen yalnızca telefonunda (yerel IndexedDB) saklanır.
- **Şifreli API Anahtarları:** API anahtarların **Android Keystore (AES-256-GCM)** ile şifrelenerek tutulur, düz metin olarak yazılmaz.
- **Güvenli Android Paketi:** İmzalı Release derleme (`debuggable=false`), `allowBackup="false"` ve HTTPS zorunlu ağ güvenliği.
- **Taşınabilir Veri Yedeği:** **Ayarlar → Veri Yedeği** üzerinden tüm verilerini JSON olarak dışa aktarıp dilediğin zaman geri yükleyebilirsin.

---

## 🛠️ Kaynaktan Derleme (Geliştiriciler İçin)

Gereksinimler: **Node.js 22+**, **Java 21**, **Android SDK (API 36)**.

```bash
git clone https://github.com/korayaclan/learngu.git
cd learngu/mobile
npm ci
npm run typecheck
npm test
npm run android:build
# Debug APK:
cd android && ./gradlew assembleDebug
```

Mimari detaylar için [ANDROID.md](ANDROID.md) dosyasına göz atabilirsin.

---

## 💻 Orijinal Masaüstü Proje ve Lisans

- **Orijinal Proje:** **Berke Türk** — [berke-turk/learngu](https://github.com/berke-turk/learngu) (Windows / macOS masaüstü sürümü).
- **Android Topluluk Sürümü:** **Koray Aclan** — [korayaclan/learngu](https://github.com/korayaclan/learngu).
- **Lisans:** [GNU AGPL-3.0-or-later](LICENSE).
