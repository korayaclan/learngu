<p align="center">
  <img src="public/icons/learngu-1024.png" width="96" alt="Learngu logo" />
</p>

<h1 align="center">Learngu CE — Android Community Edition</h1>

<p align="center"><b>English</b> · <a href="README.tr.md">Türkçe</a></p>

<p align="center">
  Independent, standalone <b>Android APK community edition</b> of <a href="https://github.com/berke-turk/learngu"><b>Learngu</b></a> by Berke Türk.<br/>
  No PC or server required · Free &amp; open source (GNU AGPL-3.0) · Your data stays on your phone
</p>

<p align="center">
  <a href="https://github.com/korayaclan/learngu/releases/latest"><b>⬇️ Download Android APK (Learngu CE)</b></a> ·
  <a href="https://github.com/korayaclan/learngu/issues"><b>🐛 Report Android Issue</b></a> ·
  <a href="https://github.com/berke-turk/learngu">💻 Original Desktop Project</a> ·
  <a href="#-take-a-tour">Tour</a>
</p>

> [!NOTE]
> **Community Edition Notice:** This repository maintains **Learngu CE** (`io.github.korayaclan.learngu`), an unofficial community Android build of [berke-turk/learngu](https://github.com/berke-turk/learngu). Please open all Android-specific bug reports and feature requests in [korayaclan/learngu/issues](https://github.com/korayaclan/learngu/issues).

### 📱 Android Community Edition Highlights
- **Standalone ~1.7 MB Signed APK:** Runs directly on your Android phone — no computer, terminal, or backend server needed.
- **Full Study Flow:** Daily plan, 3D flip &amp; swipe FSRS flashcards, collapsible grammar lessons with completed history, listening + reading, and 52 speaking scenarios.
- **Flexible AI &amp; Offline Mode:** Works offline for flashcards, placement test, progress, and Cyrillic alphabet; connect your own API key (**Gemini, Groq, OpenRouter, Claude, OpenAI**, or any OpenAI-compatible endpoint) for AI lessons, readings, and speaking coach.
- **Private &amp; Secure:** Local IndexedDB storage, Android Keystore (AES-256-GCM) encrypted API keys, JSON backup export/import, and HTTPS-enforced networking.
- **Mobile-First Polish:** Light &amp; Dark themes, custom themed pickers, native speech-to-text / text-to-speech, and one-tap **In-App Updates**.

---

## 💻 Original Learngu Overview

<p align="center"><img src="docs/images/en-today.png" alt="Learngu Today screen" width="720" /></p>

---

Every day Learngu builds a personal study plan for you: vocabulary review, a grammar lesson, listening + reading and speaking practice. Rules and mistake explanations come in **your native language** (Turkish, Spanish, Portuguese, German, Russian, Arabic, Hindi, Chinese, Japanese, Korean… 17 languages in total), while the practice itself is fully in **English**. Every mistake you make is saved, and the next day's lesson targets your weakest topic.

The AI (Qwen3) and the voice (Kokoro) run on your computer. There is no account, no subscription and no cloud server.

## 👀 Take a tour

### 🗓️ Your daily plan

Open the app and your day is ready: word review → a lesson on your weakest topic → listening + reading → conversation. Press **Continue** and the app takes you to the next block. The ring fills up as you study, and the streak keeps you coming back (10 minutes or one block a day is enough to keep it).

### 🗣️ Conversation coach

<p align="center"><img src="docs/images/en-speak.png" alt="Conversation scenarios" width="49%" /> <img src="docs/images/en-chat.png" alt="A conversation with corrections" width="49%" /></p>

**52 real-life scenarios** in five groups: daily life, travel, living abroad, work and social. The coach plays the role (an interviewer, a barista, a landlord, a teammate, a doctor…) and **corrects every message you send**: what was wrong, the right form, a short explanation in your language and a more natural way to say it. New words go straight to your cards. Stuck? **"I don't know what to say"** shows the question in your language and three sample answers, from simple to advanced. If you write in your own language, the coach shows you how to say it in English.

### 📖 Daily lesson

<p align="center"><img src="docs/images/en-lesson.png" alt="A daily lesson" width="720" /></p>

Every day a lesson is prepared on the topic where you make the most mistakes (Present Perfect, prepositions, articles…), or on a topic you choose: a short explanation in your language, 5 example sentences you can listen to and 10 exercises (multiple choice, fill in the gap, translation). A different but correct answer is accepted; a wrong one gets an explanation based on what you actually wrote. Generated questions go through automatic quality checks, and you can flag the rare broken one with **"This question is wrong"**.

### 🎧 Listening + reading

<p align="center"><img src="docs/images/en-read.png" alt="Listening and reading" width="720" /></p>

A short text at your level, on a topic you pick. First you **listen without seeing it** and answer the listening questions; then the text opens and you read it, at slow, normal or fast speed. 7 comprehension questions, and the key words of the text can go to your cards in one tap.

### ✨ Select anywhere: listen, translate, add to cards

<p align="center"><img src="docs/images/en-translate.png" alt="Select text to translate it" width="720" /></p>

Select any English text in the app. **🔊** reads just that part aloud; the **language button** translates it into your language based on the sentence it is in, with a short note for idioms and phrasal verbs. **+ Add to cards** puts it in your review list.

### ⌨️ Word cards: flip them or type them

<p align="center"><img src="docs/images/en-typing.png" alt="Type it mode: type the word" width="49%" /> <img src="docs/images/en-dictation.png" alt="Type it mode: type the sentence you hear" width="49%" /></p>

Words come back with **spaced repetition (FSRS)**: just before you would forget them. Choose how to study:

- **🃏 Flashcards:** see the word, recall its meaning, rate yourself (Again · Hard · Good · Easy).
- **⌨️ Type it:** see the meaning (and an emoji for concrete words) and type the English word. If it is wrong, you type it correctly once. Then the example sentence is read aloud and you **type what you hear**, with its translation underneath. The app suggests a rating, and spelling slips like *recieve* are saved as mistakes.

### 📚 My words

<p align="center"><img src="docs/images/en-words.png" alt="My words list" width="720" /></p>

Every word you have collected, with its emoji, meaning, example sentence and translation. Search, filter (new, learning, learned, often forgotten), sort, select any words and press **Practice now** to study them right away. You can also fix a meaning or an example.

### 📈 Placement test and progress

<p align="center"><img src="docs/images/en-progress.png" alt="Progress screen" width="720" /></p>

A 20–25 minute placement test (30 multiple-choice questions and 3 speaking questions) finds your CEFR level (A1–C1) and your weak topics. The progress screen shows your level path to B2, study time, the last 7 days and your most common mistake types.

### 🌍 Your language, your computer

<p align="center"><img src="docs/images/en-setup.png" alt="Setup: native language and AI model" width="720" /></p>

On first launch you pick your native language and an AI model. The app checks your graphics card and recommends **Qwen3 8B** or **4B**; it is downloaded once and then everything works offline. You can also use your own `.gguf` model, a Claude API key, or **ChatGPT, Gemini or any OpenAI-compatible API** (OpenRouter, Ollama, LM Studio). Cloud APIs are paid per use and need internet, but give clearly better lessons and corrections than the local model, especially for the beta languages.

### 👨‍👩‍👧 Profiles and new languages (beta)

Several people can use the same computer: each **profile** has its own name, native language, target language, cards, lessons and progress (no password, made for families). Besides English you can now learn **French** and **Russian** — both are **beta**:

- **French (beta):** lessons, readings, cards and all 52 conversation scenarios in French, with French-specific mistake types (le/la, du/de la, avoir/être, subjonctif, tu/vous) and an accent bar (é è à ç œ) for typing.
- **Russian (beta):** everything above in Russian, plus a **Cyrillic alphabet course** (33 letters in 6 short steps), an on-screen Cyrillic keyboard and Latin → Cyrillic typing (privet → привет).
- There is no placement test for these yet: you pick your level yourself.
- Reading aloud uses your device's own French/Russian voice (on Windows: Settings → Time & language → Speech → Add voices). The local AI voice (Kokoro) is English only for now.

Beta means newly added and less tested than English: the local model makes more mistakes in these languages (a cloud API such as Claude, ChatGPT or Gemini helps a lot). Please [open an issue](../../issues) when you see one.

## 🧭 How to use it

1. **Install.** Download `Learngu-Setup-x.y.z.exe` from [Releases](../../releases/latest) and run it. Windows may show "Windows protected your PC" because the app is not code-signed yet: click **More info → Run anyway**.
2. **First launch.** Pick your native language (you can change it later in Settings), then let the app download the recommended model:
   - **Qwen3 8B** (~5 GB): best quality; 8 GB+ of graphics memory recommended.
   - **Qwen3 4B** (~2.5 GB): lighter, for weak graphics cards or computers without one. Its explanations are noticeably weaker.
3. **Find your level.** Take the placement test (or skip it and start at A2). Press **"I don't know"** instead of guessing: the result is more accurate.
4. **Study every day.** On the Today screen press **Continue**: word review → lesson → listening + reading → conversation. Time is counted automatically while you are active.
5. **Word cards.** Flashcards: **Space** shows the meaning, **1–4** rate it. Type it: boxes fill as you type, **Enter** accepts the suggested rating. Open **📚 My words** to search your words or practice any of them again.
6. **Conversation.** Pick a scenario (start with A1+ if you are a beginner), answer in English, read the corrections and repeat the natural version out loud.
7. **Anywhere in the app,** select a word you don't know: listen to it, translate it, add it to your cards.

**Tips:** a little every day beats a lot once a week (7 × 30 minutes > 3 hours in one day). Repeat corrections out loud. Don't be afraid of mistakes: each one becomes part of tomorrow's lesson.

📘 The full user guide with every screen explained: [English (PDF)](docs/Learngu-User-Guide.pdf) · [Türkçe (PDF)](docs/Learngu-Kullanim-Kilavuzu.pdf)

## 🍎 Using it on a Mac

There is no Mac installer yet, but Learngu runs on a Mac from source, and setting it up takes about 15 minutes. On a Mac with an Apple chip (M1, M2, M3, M4…) the local model uses the Mac's graphics (Metal) and runs well. Learngu has not been tested on a Mac yet: if something goes wrong, please [open an issue](../../issues).

**You need:**
- a Mac with an Apple chip. 16 GB of memory is recommended; with 8 GB, pick the lighter 4B model.
- about 10 GB of free disk space.
- an internet connection for the first setup. After that it works offline.

Intel Macs work too, but the local model is slow on them; connect a ChatGPT or Gemini API there instead, from the **AI** link at the bottom of the Today screen.

**1. Install Node.js.** Download the macOS installer (`.pkg`) for **Node.js 24** from [nodejs.org](https://nodejs.org) and install it.

**2. Open Terminal.** Press `Cmd + Space`, type `Terminal` and press Enter.

**3. Download and set up Learngu.** Paste these lines into Terminal one at a time and press Enter after each:

```bash
git clone https://github.com/berke-turk/learngu.git
cd learngu
npm install
cp .env.example .env.local
npx prisma migrate deploy
npm run app
```

- If the Mac asks to install the **command line developer tools** at the first line, click **Install**, wait for it to finish, then run the line again.
- `npm install` and `npm run app` take a few minutes the first time. When Terminal shows **Ready**, it's done.

**4. Open it.** Go to **http://127.0.0.1:3000** in Chrome or Safari. Pick your native language and let the app download the model, as described in [How to use it](#-how-to-use-it).

Keep the Terminal window open while you study. To close Learngu, press `Ctrl + C` in Terminal.

**Next time,** open Terminal and run:

```bash
cd learngu
npm start
```

**Updating to a new version:**

```bash
cd learngu
git pull
npm install
npx prisma migrate deploy
npm run app
```

Your words, progress, settings and models are kept. They live inside the `learngu` folder (`prisma/dev.db` and `.learngu/`), so don't delete that folder.

**Good to know:**
- **Voice input works here.** In the browser you can answer the conversation coach out loud (Chrome works best). The browser's speech service turns your voice into text: Google in Chrome, Apple in Safari. Everything else stays on your Mac.
- **Reading aloud in French and Russian** uses the Mac's own voices, which are good. If a voice is missing, add it in **System Settings → Accessibility → Spoken Content → System voice → Manage Voices**.
- `npm run desktop` opens Learngu in its own window instead of the browser, but voice input does not work there.
- If `npm install` fails with a build error, run `xcode-select --install` in Terminal and try again.
- To use it from your phone too, see [TELEFON.md](TELEFON.md) (in Turkish).

## System requirements

| | Minimum | Recommended |
|---|---|---|
| Operating system | Windows 10/11 64-bit, or macOS ([from source](#-using-it-on-a-mac)) | Mac with an Apple chip |
| RAM | 8 GB | 16 GB |
| Graphics card | not required (runs slowly) | Vulkan support (NVIDIA, AMD, Intel), 8 GB memory |
| Disk | 5 GB | 10 GB |

## Privacy

- Your database, settings and downloaded models stay on your computer only: `%APPDATA%\Learngu`.
- With the local model, your text is never sent to any server. The internet is only used to download the models the first time (from Hugging Face).
- If you choose the Claude API, requests go to Anthropic and are billed to your own API key.
- To measure the quality of the AI output, the app saves its AI calls and your 👍/👎 feedback in the **local** database. These records never leave your computer.

## Known limitations

- **Voice input (microphone) is not in the desktop app yet.** The browser's speech recognition does not work in Electron, so in the conversation coach and the placement test you answer by typing for now. A local Whisper solution is planned: [docs/yol-haritasi/06-telaffuz.md](docs/yol-haritasi/06-telaffuz.md) (in Turkish).
- There is only a Windows installer for now. macOS ([guide](#-using-it-on-a-mac)) and Linux run from source; packaging contributions are welcome.
- The interface is in English and Turkish (Turkish speakers get the Turkish UI, everyone else English); explanations are in 17 languages. Adding a new UI language is easy: see [CONTRIBUTING.md](CONTRIBUTING.md).
- The quality of the local model's explanations depends on the language: good in widely spoken languages such as Turkish, Spanish or German; for less common languages the 8B model or the Claude API is recommended.
- French and Russian are in **beta**: the local model makes more mistakes in them than in English, there is no placement test, and reading aloud needs a French/Russian voice on your device.
- The local 8B model sometimes produces a weak translation or an odd question. The quality checks catch most of them; you can flag the rest with "This question is wrong".

## Running from source

Requirements: [Node.js 24](https://nodejs.org), Git.

```powershell
git clone https://github.com/berke-turk/learngu.git
cd learngu
npm install
copy .env.example .env.local   # Linux/macOS: cp .env.example .env.local
npx prisma migrate deploy
npm run app
```

Open `http://127.0.0.1:3000` in your browser. If `LOCAL_MODEL_PATH` in `.env.local` is empty, the app opens the setup screen (`/setup`) and downloads the model into `.learngu/models`.

| Command | What it does |
|---|---|
| `npm run dev` | Development server (hot reload) |
| `npm run app` | Production build + server (`http://127.0.0.1:3000`) |
| `npm run desktop` | Builds and opens the app in an Electron window |
| `npm run dist` | Builds the Windows installer into `dist/` |
| `npm run dataset` | Exports the AI call logs as training data |

To use it from your phone: [TELEFON.md](TELEFON.md) (in Turkish).

## Tech stack

- **App:** Next.js 16 (App Router), React 19, Tailwind CSS 4, shadcn/ui
- **Database:** SQLite + Prisma 7
- **AI:** a local GGUF model through [node-llama-cpp](https://github.com/withcatai/node-llama-cpp). Output is forced into the JSON schema with a grammar (GBNF) generated from it. Optional Claude API.
- **Voice:** [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) (kokoro-js, on the CPU)
- **Desktop:** Electron. The Next.js server runs in a separate process on the bundled Node.js (`electron/`).

The AI prompts are in `lib/prompts/`; the quality-check pipeline is in `lib/lesson-quality.ts` and `lib/reading.ts`.

## Contributing

Contributions are welcome! The roadmap, with a detailed plan for each item, is in [docs/yol-haritasi](docs/yol-haritasi/00-ozet.md) (in Turkish).

The easiest way to help: translate the interface into your language ([CONTRIBUTING.md](CONTRIBUTING.md)).

1. Open an issue describing what you want to do (not needed for small fixes).
2. Fork the repository, create a branch and make your change.
3. Make sure `npx tsc --noEmit` and `npm run lint` pass.
4. Open a pull request.

## Built with Claude

Learngu was developed together with [Claude](https://claude.ai), Anthropic's AI assistant, using [Claude Code](https://claude.com/claude-code): from the architecture and the AI prompts to the desktop installer and the translations. Learngu is an independent open-source project; it is not affiliated with or endorsed by Anthropic.

## License

Learngu is released under the [GNU AGPL-3.0](LICENSE). You may use, modify and share the code. If you distribute a modified version, or make it available to others on a server, you must share its source code under the same license. This keeps Learngu, and everything built on it, free and open for everyone.

The models and tools it uses have their own licenses: Qwen3 (Apache 2.0), Kokoro-82M (Apache 2.0), Node.js (MIT), Electron (MIT).
