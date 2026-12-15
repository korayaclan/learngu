<p align="center">
  <img src="public/icons/learngu-1024.png" width="96" alt="Learngu logosu" />
</p>

<h1 align="center">Learngu CE — Android Topluluk Sürümü</h1>

<p align="center"><a href="README.md">English</a> · <b>Türkçe</b></p>

<p align="center">
  Berke Türk'ün açık kaynaklı <a href="https://github.com/berke-turk/learngu"><b>Learngu</b></a> projesinin bağımsız <b>Android APK topluluk sürümü</b>.<br/>
  PC veya sunucu gerektirmez · Ücretsiz &amp; açık kaynak (GNU AGPL-3.0) · Verilerin yalnızca telefonunda kalır
</p>

<p align="center">
  <a href="https://github.com/korayaclan/learngu/releases/latest"><b>⬇️ Android APK İndir (Learngu CE)</b></a> ·
  <a href="https://github.com/korayaclan/learngu/issues"><b>🐛 Android Sorunu Bildir</b></a> ·
  <a href="https://github.com/berke-turk/learngu">💻 Orijinal Masaüstü Proje</a> ·
  <a href="#-özellik-turu">Özellik turu</a>
</p>

> [!NOTE]
> **Topluluk Sürümü Notu:** Bu depo, [berke-turk/learngu](https://github.com/berke-turk/learngu) projesinin bağımsız Android topluluk sürümü olan **Learngu CE** (`io.github.korayaclan.learngu`) uygulamasını barındırır. Android'e özel tüm hata bildirimlerini ve önerileri lütfen [korayaclan/learngu/issues](https://github.com/korayaclan/learngu/issues) üzerinden iletin.

### 📱 Android Topluluk Sürümü Öne Çıkanlar
- **Bağımsız ~1.7 MB İmzalı APK:** Bilgisayar, terminal veya arka uç sunucusu olmadan doğrudan Android telefonunda çalışır.
- **Tam Çalışma Akışı:** Günlük program, 3D çevirme &amp; kaydırmalı FSRS kelime kartları, katlanabilir konu anlatımlı ve geçmişli günlük dersler, dinleme + okuma ve 52 senaryolu konuşma koçu.
- **Esnek Yapay Zekâ &amp; Çevrimdışı Mod:** Kartlar, seviye testi, ilerleme ve Kiril alfabesi API olmadan çalışır; ders, okuma ve konuşma koçu için kendi API anahtarını (**Gemini, Groq, OpenRouter, Claude, OpenAI** veya OpenAI-uyumlu herhangi bir servis) bağlayabilirsin.
- **Gizlilik &amp; Güvenlik:** Verilerin yerel veritabanında kalır; API anahtarları Android Keystore (AES-256-GCM) ile şifrelenir, JSON yedekleme/geri yükleme desteklenir.
- **Mobil Deneyim:** Açık &amp; Koyu tema, temaya uyumlu özel seçiciler, cihaz sesiyle okuma/dinleme ve tek dokunuşla **uygulama içi güncelleme**.

---

## 💻 Orijinal Learngu Hakkında

<p align="center"><img src="docs/images/tr-today.png" alt="Learngu Bugün ekranı" width="720" /></p>

---

Learngu her gün sana kişisel bir çalışma programı hazırlar: kelime tekrarı, gramer dersi, dinleme + okuma ve konuşma pratiği. Kurallar ve hata açıklamaları **senin ana dilinde** (Türkçe, İspanyolca, Portekizce, Almanca, Rusça, Arapça, Hintçe, Çince, Japonca, Korece… toplam 17 dil), pratik tamamen **İngilizce**. Yaptığın her hata kaydedilir; ertesi günün dersi en zayıf olduğun konudan gelir.

Yapay zekâ (Qwen3) ve ses (Kokoro) bilgisayarında çalışır. Hiçbir hesap, abonelik ya da bulut sunucusu yoktur.

## 👀 Özellik turu

### 🗓️ Günlük programın

Uygulamayı açınca günün hazır: kelime tekrarı → en zayıf konundan ders → dinleme + okuma → konuşma. **Devam et**'e basınca seni sıradaki bloğa götürür. Halka çalıştıkça dolar; seri her gün geri gelmeni sağlar (günde 10 dakika ya da bir blok seriyi korur).

### 🗣️ Konuşma koçu

<p align="center"><img src="docs/images/tr-speak.png" alt="Konuşma senaryoları" width="49%" /> <img src="docs/images/tr-chat.png" alt="Düzeltmeli bir konuşma" width="49%" /></p>

Beş grupta **52 gerçek hayat senaryosu**: günlük hayat, seyahat, yurt dışında yaşam, iş ve sosyal. Koç rolü üstlenir (mülakatçı, barista, ev sahibi, takım arkadaşı, doktor…) ve **her mesajını düzeltir**: yanlış ifade, doğrusu, ana dilinde kısa açıklama ve daha doğal söyleyiş. Yeni kelimeler doğrudan kartlarına gider. Takıldın mı? **"Ne diyeceğimi bilmiyorum"** sorunun ana dilindeki karşılığını ve basitten ileriye 3 örnek cevap gösterir. Kendi dilinde yazarsan koç bunun İngilizcesini gösterir.

### 📖 Günlük ders

<p align="center"><img src="docs/images/tr-lesson.png" alt="Günlük ders" width="720" /></p>

Her gün en çok hata yaptığın konudan (Present Perfect, edatlar, artikeller…) ya da senin seçtiğin konudan bir ders hazırlanır: ana dilinde kısa anlatım, sesli dinleyebileceğin 5 örnek cümle ve 10 alıştırma (çoktan seçmeli, boşluk doldurma, çeviri). Farklı ama doğru cevap kabul edilir; yanlış cevaba senin yazdığına göre açıklama gelir. Üretilen sorular otomatik kalite kontrolünden geçer; nadiren hatalı bir soru çıkarsa **"Bu soru hatalı"** ile işaretlersin.

### 🎧 Dinleme + okuma

<p align="center"><img src="docs/images/tr-read.png" alt="Dinleme ve okuma" width="720" /></p>

Seçtiğin konuda, seviyene uygun kısa bir metin. Önce **metni görmeden dinler** ve dinleme sorularını cevaplarsın; sonra metin açılır ve okursun (yavaş, normal ya da hızlı). 7 anlama sorusu var; metnin önemli kelimelerini tek dokunuşla kartlarına ekleyebilirsin.

### ✨ Her yerde seç: dinle, çevir, karta ekle

<p align="center"><img src="docs/images/tr-translate.png" alt="Metni seçip çevirmek" width="720" /></p>

Uygulamadaki herhangi bir İngilizce metni seç. **🔊** yalnızca o kısmı okur; **dil düğmesi** (TR, ES, DE…) onu bulunduğu cümleye göre ana diline çevirir, deyim ve phrasal verb'lerde kısa bir not ekler. **+ Kartlara ekle** ile tekrar listene girer.

### ⌨️ Kelime kartları: çevir ya da yaz

<p align="center"><img src="docs/images/tr-typing.png" alt="Yazarak modu: kelimeyi yaz" width="49%" /> <img src="docs/images/tr-dictation.png" alt="Yazarak modu: duyduğun cümleyi yaz" width="49%" /></p>

Kelimeler **aralıklı tekrar (FSRS)** ile, tam unutmak üzereyken geri gelir. Nasıl çalışacağını sen seçersin:

- **🃏 Kartla:** kelimeyi gör, anlamını hatırla, kendini puanla (Tekrar · Zor · İyi · Kolay).
- **⌨️ Yazarak:** anlamı (somut kelimelerde bir de emoji) görür, İngilizcesini yazarsın. Yanlışsa bir kez doğru yazarsın. Sonra örnek cümle okunur ve **duyduğunu yazarsın**; altında çevirisi durur. Puanı uygulama önerir, *recieve* gibi yazım hataların kaydedilir.

### 📚 Kelimelerim

<p align="center"><img src="docs/images/tr-words.png" alt="Kelimelerim listesi" width="720" /></p>

Topladığın bütün kelimeler: emojisi, anlamı, örnek cümlesi ve çevirisiyle. Ara, süz (yeni, öğreniliyor, öğrenildi, sık unutulan), sırala; istediklerini seçip **Şimdi tekrar et** ile hemen çalış. Anlamı ya da örneği de düzeltebilirsin.

### 📈 Seviye testi ve ilerleme

<p align="center"><img src="docs/images/tr-progress.png" alt="İlerleme ekranı" width="720" /></p>

20–25 dakikalık seviye testi (30 çoktan seçmeli soru ve 3 konuşma sorusu) CEFR seviyeni (A1–C1) ve zayıf konularını bulur. İlerleme ekranı B2'ye giden yolunu, çalışma süreni, son 7 günü ve en sık hata türlerini gösterir.

### 🌍 Senin dilin, senin bilgisayarın

<p align="center"><img src="docs/images/tr-setup.png" alt="Kurulum: ana dil ve yapay zekâ modeli" width="720" /></p>

İlk açılışta ana dilini ve yapay zekâ modelini seçersin. Uygulama ekran kartını inceleyip **Qwen3 8B** ya da **4B** önerir; model bir kez indirilir, sonra her şey internetsiz çalışır. İstersen kendi `.gguf` modelini, bir Claude API anahtarını ya da **ChatGPT, Gemini veya OpenAI uyumlu başka bir API'yi** (OpenRouter, Ollama, LM Studio) da kullanabilirsin. Bulut API'ler kullandıkça ücretlidir ve internet ister, ama özellikle beta dillerde yerel modelden belirgin şekilde daha iyi ders ve düzeltme verir.

### 👨‍👩‍👧 Profiller ve yeni diller (beta)

Aynı bilgisayarı birden fazla kişi kullanabilir: her **profilin** kendi adı, ana dili, hedef dili, kartları, dersleri ve ilerlemesi var (şifre yok, aile kullanımı için). İngilizcenin yanında artık **Fransızca** ve **Rusça** da öğrenebilirsin; ikisi de **beta**:

- **Fransızca (beta):** dersler, okumalar, kartlar ve 52 sohbet senaryosunun hepsi Fransızca; Fransızcaya özel hata türleri (le/la, du/de la, avoir/être, subjonctif, tu/vous) ve yazarken aksan çubuğu (é è à ç œ).
- **Rusça (beta):** bunların hepsi Rusça; ayrıca **Kiril alfabe kursu** (33 harf, 6 kısa adım), ekran Kiril klavyesi ve Latin harfleriyle yazınca Kiril'e çeviri (privet → привет).
- Bu diller için henüz seviye testi yok: seviyeni kendin seçiyorsun.
- Sesli okuma cihazının kendi Fransızca/Rusça sesiyle yapılır (Windows'ta: Ayarlar → Saat ve dil → Konuşma → Ses ekle). Yerel yapay zekâ sesi (Kokoro) şimdilik yalnızca İngilizce.

Beta, yeni eklendi ve İngilizce kadar test edilmedi demek: yerel model bu dillerde daha çok hata yapıyor (Claude, ChatGPT ya da Gemini gibi bir bulut API çok fark ettirir). Bir hata görürsen lütfen [bildir](../../issues).

## 🧭 Nasıl kullanılır

1. **Kur.** [Releases](../../releases/latest) sayfasından `Learngu-Setup-x.y.z.exe`'yi indir ve çalıştır. Uygulama henüz imzalı olmadığı için Windows "Windows bilgisayarınızı korudu" diyebilir: **Ek bilgi → Yine de çalıştır**.
2. **İlk açılış.** Ana dilini seç (sonra Ayarlar'dan değiştirebilirsin) ve önerilen modelin inmesine izin ver:
   - **Qwen3 8B** (~5 GB): en iyi kalite, 8 GB+ ekran kartı belleği önerilir.
   - **Qwen3 4B** (~2,5 GB): daha hafif; zayıf ekran kartı ya da ekran kartsız bilgisayar için. Açıklamaları belirgin şekilde daha zayıf.
3. **Seviyeni bul.** Seviye testini yap (ya da atlayıp A2'den başla). Bilmediğin soruda tahmin etme, **"Bilmiyorum"**a bas: sonuç daha doğru çıkar.
4. **Her gün çalış.** Bugün ekranında **Devam et**'e bas: kelime tekrarı → ders → dinleme + okuma → konuşma. Süre, ekranda aktif olduğun sürece kendiliğinden sayılır.
5. **Kelime kartları.** Kartla: **Boşluk** anlamı gösterir, **1–4** puanlar. Yazarak: yazdıkça kutular dolar, **Enter** önerilen puanı seçer. **📚 Kelimelerim**'den kelimelerini arayabilir, istediğini tekrar çalışabilirsin.
6. **Konuşma.** Bir senaryo seç (yeni başlıyorsan A1+ ile başla), İngilizce cevap ver, düzeltmeleri oku ve doğal halini sesli tekrar et.
7. **Uygulamanın her yerinde** bilmediğin bir kelimeyi seç: dinle, çevir, karta ekle.

**İpuçları:** her gün biraz, haftada bir çok çalışmaktan iyidir (7 × 30 dakika > bir günde 3 saat). Düzeltmeleri sesli tekrar et. Hata yapmaktan korkma: her hata yarının dersinin parçası olur.

📘 Her ekranın anlatıldığı tam kılavuz: [Türkçe (PDF)](docs/Learngu-Kullanim-Kilavuzu.pdf) · [English (PDF)](docs/Learngu-User-Guide.pdf)

## 🍎 Mac'te kullanım

Mac için henüz kurulum dosyası yok, ama Learngu Mac'te kaynak koddan çalışıyor ve kurulumu yaklaşık 15 dakika sürüyor. Apple işlemcili (M1, M2, M3, M4…) bir Mac'te yerel model Mac'in ekran kartını (Metal) kullanır ve iyi çalışır. Learngu henüz bir Mac'te denenmedi: bir sorun çıkarsa lütfen [GitHub'da bildir](../../issues).

**Gerekenler:**
- Apple işlemcili bir Mac. 16 GB bellek önerilir; 8 GB'ta daha hafif olan 4B modelini seç.
- yaklaşık 10 GB boş disk.
- ilk kurulum için internet. Sonrasında internetsiz çalışır.

Intel işlemcili Mac'lerde de çalışır ama yerel model yavaş kalır; orada Bugün ekranının altındaki **Yapay zekâ** bağlantısından ChatGPT ya da Gemini API'si bağla.

**1. Node.js'i kur.** [nodejs.org](https://nodejs.org) adresinden **Node.js 24**'ün macOS kurulum dosyasını (`.pkg`) indir ve kur.

**2. Terminal'i aç.** `Cmd + Boşluk`'a bas, `Terminal` yaz ve Enter'a bas.

**3. Learngu'yu indir ve kur.** Bu satırları Terminal'e tek tek yapıştır, her birinden sonra Enter'a bas:

```bash
git clone https://github.com/berke-turk/learngu.git
cd learngu
npm install
cp .env.example .env.local
npx prisma migrate deploy
npm run app
```

- İlk satırda Mac **komut satırı geliştirici araçlarını** kurmak isterse **Yükle**'ye bas, bitmesini bekle ve satırı tekrar çalıştır.
- `npm install` ve `npm run app` ilk seferde birkaç dakika sürer. Terminal'de **Ready** yazınca hazır.

**4. Aç.** Chrome ya da Safari'de **http://127.0.0.1:3000** adresine git. Ana dilini seç ve modelin inmesine izin ver; gerisi [Nasıl kullanılır](#-nasıl-kullanılır) bölümündeki gibi.

Çalışırken Terminal penceresini açık bırak. Learngu'yu kapatmak için Terminal'de `Ctrl + C`'ye bas.

**Sonraki açılışlarda** Terminal'i aç ve şunu çalıştır:

```bash
cd learngu
npm start
```

**Yeni sürüme güncelleme:**

```bash
cd learngu
git pull
npm install
npx prisma migrate deploy
npm run app
```

Kelimelerin, ilerlemen, ayarların ve modellerin korunur. Hepsi `learngu` klasörünün içinde (`prisma/dev.db` ve `.learngu/`) durduğu için bu klasörü silme.

**Bilmen gerekenler:**
- **Burada sesli cevap verebilirsin.** Tarayıcıda konuşma koçuna mikrofonla cevap verebilirsin (en iyi Chrome'da çalışır). Sesini yazıya tarayıcının konuşma servisi çevirir: Chrome'da Google, Safari'de Apple. Geri kalan her şey Mac'inde kalır.
- **Fransızca ve Rusça sesli okuma** Mac'in kendi seslerini kullanır, bunlar iyidir. Ses eksikse **Sistem Ayarları → Erişilebilirlik → Seslendirilen İçerik → Sistem sesi → Sesleri Yönet** bölümünden ekle.
- `npm run desktop` Learngu'yu tarayıcı yerine kendi penceresinde açar, ama orada sesli cevap çalışmaz.
- `npm install` bir derleme hatasıyla durursa Terminal'de `xcode-select --install` çalıştır ve tekrar dene.
- Telefondan da kullanmak için: [TELEFON.md](TELEFON.md).

## Sistem gereksinimleri

| | En az | Önerilen |
|---|---|---|
| İşletim sistemi | Windows 10/11 64 bit ya da macOS ([kaynak koddan](#-macte-kullanım)) | Apple işlemcili Mac |
| RAM | 8 GB | 16 GB |
| Ekran kartı | gerekmez (yavaş çalışır) | Vulkan destekli (NVIDIA, AMD, Intel), 8 GB bellek |
| Disk | 5 GB | 10 GB |

## Gizlilik

- Veritabanın, ayarların ve indirilen modeller yalnızca bilgisayarında durur: `%APPDATA%\Learngu`.
- Yerel modelle çalışırken metinlerin hiçbir sunucuya gönderilmez. İnternet yalnızca modelleri ilk kez indirmek için kullanılır (Hugging Face).
- Claude API'yi seçersen istekler Anthropic'e gider ve kendi API anahtarınla ücretlendirilir.
- Uygulama, yapay zekâ çıktılarının kalitesini ölçmek için çağrıları ve senin verdiğin 👍/👎 geri bildirimlerini **yerel** veritabanına kaydeder. Bu kayıtlar bilgisayarından çıkmaz.

## Bilinen sınırlar

- **Sesli konuşma (mikrofon) masaüstü uygulamasında henüz yok.** Tarayıcının konuşma tanıması Electron'da çalışmıyor; konuşma koçunda ve seviye testinde şimdilik yazarak cevap veriyorsun. Yerel Whisper ile çözüm planlandı: [docs/yol-haritasi/06-telaffuz.md](docs/yol-haritasi/06-telaffuz.md).
- Şimdilik yalnızca Windows kurulum dosyası var. macOS ([kılavuz](#-macte-kullanım)) ve Linux kaynak koddan çalışır; paketleme katkılarına açığız.
- Arayüz Türkçe ve İngilizce (ana dili Türkçe olmayanlar İngilizce arayüz görür); açıklamalar 17 dilde. Yeni bir arayüz dili eklemek kolay: bkz. [CONTRIBUTING.md](CONTRIBUTING.md).
- Yerel modelin açıklama kalitesi dile göre değişir: Türkçe, İspanyolca, Almanca gibi yaygın dillerde iyi; daha az yaygın dillerde 8B model ya da Claude API önerilir.
- Fransızca ve Rusça **beta**: yerel model bu dillerde İngilizceden daha çok hata yapar, seviye testi yok ve sesli okuma için cihazda Fransızca/Rusça ses gerekir.
- Yerel 8B model bazen zayıf çeviri ya da tuhaf soru üretebilir. Kalite kontrolü bunların çoğunu yakalar; yakalayamadıklarını "Bu soru hatalı" ile işaretleyebilirsin.

## Kaynak koddan çalıştırma

Gerekenler: [Node.js 24](https://nodejs.org), Git.

```powershell
git clone https://github.com/berke-turk/learngu.git
cd learngu
npm install
copy .env.example .env.local   # Linux/macOS: cp .env.example .env.local
npx prisma migrate deploy
npm run app
```

Tarayıcıda `http://127.0.0.1:3000` adresini aç. `.env.local` içinde `LOCAL_MODEL_PATH` boşsa uygulama kurulum ekranını (`/setup`) açar ve modeli `.learngu/models` altına indirir.

| Komut | Ne yapar |
|---|---|
| `npm run dev` | Geliştirme sunucusu (anında yenileme) |
| `npm run app` | Üretim derlemesi + sunucu (`http://127.0.0.1:3000`) |
| `npm run desktop` | Derleyip Electron penceresinde açar |
| `npm run dist` | Windows kurulum dosyasını `dist/` altına üretir |
| `npm run dataset` | Yapay zekâ kayıtlarını eğitim verisi olarak dışa aktarır |

Telefondan kullanmak için: [TELEFON.md](TELEFON.md).

## Teknik yapı

- **Uygulama:** Next.js 16 (App Router), React 19, Tailwind CSS 4, shadcn/ui
- **Veritabanı:** SQLite + Prisma 7
- **Yapay zekâ:** [node-llama-cpp](https://github.com/withcatai/node-llama-cpp) ile yerel GGUF modeli. Çıktılar JSON şemasından üretilen bir dilbilgisiyle (GBNF) şemaya zorlanır. İsteğe bağlı Claude API.
- **Ses:** [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) (kokoro-js, işlemcide)
- **Masaüstü:** Electron. Next.js sunucusu paketle gelen Node.js ile ayrı bir süreçte çalışır (`electron/`).

Yapay zekâ promptları `lib/prompts/`, kalite kontrol hattı `lib/lesson-quality.ts` ve `lib/reading.ts` içinde.

## Katkı

Katkılarını bekliyoruz! Yapılacakların listesi ve her biri için ayrıntılı plan: [docs/yol-haritasi](docs/yol-haritasi/00-ozet.md).

En kolay katkı: arayüzü kendi diline çevirmek ([CONTRIBUTING.md](CONTRIBUTING.md)).

1. Bir issue açıp ne yapmak istediğini anlat (küçük düzeltmeler için gerek yok).
2. Depoyu fork'la, bir dal aç, değişikliğini yap.
3. `npx tsc --noEmit` ve `npm run lint` temiz geçsin.
4. Pull request aç.

## Claude ile geliştirildi

Learngu, Anthropic'in yapay zekâ asistanı [Claude](https://claude.ai) ile birlikte, [Claude Code](https://claude.com/claude-code) kullanılarak geliştirildi: mimariden yapay zekâ promptlarına, masaüstü kurulum dosyasından çevirilere kadar. Learngu bağımsız bir açık kaynak projesidir; Anthropic ile bağlantılı değildir ve Anthropic tarafından desteklenmez.

## Lisans

Learngu [GNU AGPL-3.0](LICENSE) lisansıyla dağıtılır. Kodu kullanabilir, değiştirebilir ve paylaşabilirsin. Değiştirilmiş bir sürümü dağıtırsan ya da bir sunucuda başkalarının kullanımına açarsan, kaynak kodunu da aynı lisansla paylaşman gerekir. Böylece Learngu ve ondan türeyen her şey herkes için ücretsiz ve açık kalır.

Kullanılan modeller ve araçlar kendi lisanslarına tabidir: Qwen3 (Apache 2.0), Kokoro-82M (Apache 2.0), Node.js (MIT), Electron (MIT).
