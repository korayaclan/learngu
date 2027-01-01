# Data & Content Licenses

This document tracks the licensing and provenance of offline language data bundled with **Learngu CE**.

## `mobile/src/data/starter-decks.ts`

- **License:** GNU AGPL-3.0-or-later (same as the repository)
- **Provenance:** Original, hand-curated Turkish → English starter decks created specifically for Learngu CE to address documented Turkish L1 interference patterns:
  - **Yalancı Eşdeğerler (False Friends)** — 40 cards
  - **`in / on / at` & Fiil + Edat Kalıpları** — 30 cards
  - **`make / do` & Hafif Fiiller** — 25 cards
  - **Sahte Çoğullar & `-miş` Köprüleri** — 25 cards
- **Explicit Exclusions:** No proprietary lists (such as Oxford 3000/5000) or unverified subtitle corpora (such as OpenSubtitles/OPUS) are included.

## `mobile/src/data/minimal-pairs.ts` & `mobile/src/data/cloze-sentences.ts`

- **License:** GNU AGPL-3.0-or-later (same as the repository)
- **Provenance:** Original content created specifically for Learngu CE v0.6.0:
  - **Minimal Pairs (`minimal-pairs.ts`)** — 30 Turkish → English ear-training pairs (`/ɪ/–/iː/`, `/æ/–/e/`, `/w/–/v/`, `/θ/–/t,s/`, `/ʊ/–/uː/`, `/ŋ/–/n/`)
  - **Cloze & Dictation Pool (`cloze-sentences.ts`)** — 45 A1–B2 sentences targeting Turkish EFL pain points (`in/on/at`, `a/an/the`, `make/do`, verb+preposition, `since/for`, `there is/are`, `do/does/did`)

## Planned / Future External Datasets

When external open datasets are added in future releases, keep them under `data/` with explicit attribution here:

- **NGSL / NGSL-Spoken 1.2** — CC BY-SA 4.0
- **CEFR-J Wordlist 1.5** — TUFS attribution required
- **Tatoeba (`tur`–`eng` text sentences)** — CC BY 2.0 FR / CC0
- **CMU Pronouncing Dictionary (CMUdict)** — BSD-2-Clause
- **Kaikki.org / Wiktextract (filtered subset)** — CC BY-SA
