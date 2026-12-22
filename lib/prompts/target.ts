import type { Script } from "@/lib/languages";
import { mistakeTypesFor, type MistakeType } from "@/lib/mistake-types";

/**
 * Hedef dile (öğrenilen dil) özel prompt parçaları. Prompt üreticileri (lib/prompts/*) dilin adını,
 * hata türlerini, konuşma üslubunu ve örnek cevapları buradan alır. Örneklerdeki açıklamalar Türkçe
 * yazılıdır; ana dil Türkçe değilse lib/prompts/lang.ts examplesNote() bunu modele söyler.
 *
 * Yeni dil eklemek: bu dosyaya bir paket, lib/mistake-types.ts'e hata türleri, lib/target-languages.ts'te
 * `available: true`. Ayrıntılar: docs/yol-haritasi/10-profiller-ve-hedef-dil.md
 */
export type TargetPack = {
  code: "en" | "fr" | "ru";
  /** İngilizce adı: "English", "French" */
  name: string;
  /** Tarayıcı konuşma tanıma ve sesler için BCP 47 kodu */
  bcp47: string;
  /** Hedef dil metinlerinde izin verilen Latin dışı yazılar (Rusça: Kiril) */
  scripts: Script[];
  mistakeTypes: [MistakeType, ...MistakeType[]];
  /** Günlük derste anlatılan konular ve modele verilen kısa ipucu. Sıra, hiç hata kaydı yokken izlenen müfredat sırasıdır. */
  lessonTopics: Partial<Record<MistakeType, string>>;
  coach: {
    /** Gündelik konuşma üslubu (reply alanı için) */
    style: string;
    /** Düzeltmede bakılacak tipik hatalar */
    checkFor: string;
    /** Rol yeri bu dilin konuşulduğu bir yerde değilse */
    settingNote: string;
    /** Üç örnek: hatalı mesaj, doğru mesaj, ana dilde mesaj */
    examples: string;
    /** Fazla düzeltmeyi önleyen not */
    falsePositiveNote: string;
    /** Türkçe konuşan öğrenenlere özel tipik L1 girişim ve nazik yeniden ifade (gentle recast) notu */
    trL1Note?: string;
  };
  hint: { example: string };
  card: {
    baseForm: string;
    examples: string;
    enrichExamples: string;
  };
  translate: {
    grammarPieces: string;
    examples: string;
  };
  lesson: {
    blankRules: string;
    exampleExercises: string;
    answerCheckExamples: string;
    feedbackExamples: string;
    verifyExample: string;
  };
  reading: {
    levels: Record<string, { words: string; style: string }>;
    trueFalse: [string, string];
    yesNo: [string, string];
    explanationExample: string;
    keyWordExample: string;
  };
};

const EN: TargetPack = {
  code: "en",
  name: "English",
  bcp47: "en-US",
  scripts: [],
  mistakeTypes: mistakeTypesFor("en"),
  lessonTopics: {
    past_simple: "past simple: finished actions at a specific past time, regular/irregular verbs, did/didn't",
    present_perfect: "present perfect (have/has + V3): experiences, since/for, just/already/yet, vs past simple",
    articles: "articles a / an / the / no article",
    prepositions: "prepositions of time and place (in/on/at), and common verb + preposition pairs",
    questions: "forming questions: auxiliaries (do/does/did, have, be), wh- questions, indirect questions",
    verb_tenses: "choosing the right tense: present simple vs continuous, past continuous, future (will / going to)",
    plurals_countables: "countable vs uncountable nouns: much/many, a few/a little, some/any, plural forms",
    modals: "modal verbs: can/could, should, must/have to, might/may, would",
    subject_verb_agreement: "subject-verb agreement: he/she/it + -s, there is/are, everyone/each + singular",
    word_order: "English word order: subject-verb-object, adverb position, adjective order",
    gerund_infinitive: "gerund vs infinitive after verbs (enjoy doing, want to do, stop doing/to do)",
    conditionals: "conditionals: zero, first, second (if + past, would), and unless",
    pronouns: "pronouns: subject/object/possessive, reflexive, it vs there",
    collocations: "common collocations at work: make/do, take/have, fix a bug, meet a deadline",
    register: "formal vs informal English in emails and meetings",
  },
  coach: {
    style: "Use everyday spoken English: contractions (I'm, you've, that's), short sentences, natural fillers (well, actually, you know, by the way).",
    checkFor: "tense, subject-verb agreement, articles, prepositions, word order, wrong word",
    settingNote: "",
    examples: `Example — learner says: "Yesterday I have finished the API and the tests was green."
{"learnerUsedNativeLanguage":false,"corrections":[{"original":"Yesterday I have finished","corrected":"Yesterday I finished","type":"present_perfect","explanationTr":"'Yesterday' gibi geçmişteki belirli bir zamanı gösteren ifadelerle present perfect değil past simple kullanılır."},{"original":"the tests was","corrected":"the tests were","type":"subject_verb_agreement","explanationTr":"'tests' çoğul olduğu için 'was' değil 'were' kullanılır."}],"betterVersion":"I finished the API yesterday, and all the tests passed.","newWords":[{"word":"pass (a test)","meaningTr":"(testten) geçmek","example":"All the unit tests passed on the first run."}],"reply":"Oh nice, green tests are the best feeling! Mine are always red on the first try, haha."}

Example — learner says: "I reviewed the pull request and left two comments."
This message is correct, so there are no corrections and betterVersion repeats it:
{"learnerUsedNativeLanguage":false,"corrections":[],"betterVersion":"I reviewed the pull request and left two comments.","newWords":[],"reply":"Ah, thanks for that. Honestly, a second pair of eyes always helps."}

Example — learner writes in their native language (here Turkish): "bilmiyorum ne diyeceğimi, 3 yıldır backend yapıyorum"
Writing in the native language is not a mistake to correct. Give the English version in betterVersion, and in "reply" stay in character and kindly invite them to try saying it in English:
{"learnerUsedNativeLanguage":true,"corrections":[],"betterVersion":"I'm not sure what to say. I've been working as a backend developer for three years.","newWords":[{"word":"backend developer","meaningTr":"backend geliştirici","example":"I've been a backend developer for three years."}],"reply":"Hey, no worries, take your time! Just try it in English, even if it is not perfect."}`,
    falsePositiveNote:
      'Past simple ("I fixed", "I deployed") is correct for finished past actions — never change it to past perfect unless another past event requires it.',
    trL1Note: `TURKISH L1 INTERFERENCE CHECKLIST (apply gently, only when a real error occurs):
- Articles (a/an/the/Ø): watch missing articles before singular countable nouns ("I bought book" → "I bought a book", "I am engineer" → "I am an engineer") and extra "the" with general plurals/uncountables ("The life is hard" → "Life is hard").
- Prepositions: watch "-de/-e/-den" direct transfers ("in Monday" → "on Monday", "married with" → "married to", "apologized from" → "apologized to", "wait me" → "wait for me", "listen me" → "listen to me").
- Auxiliaries & word order: check missing do/does/did in questions/negatives ("You like coffee?" → "Do you like coffee?", "I didn't went" → "I didn't go") and SOV word order ("I yesterday went" → "I went yesterday").
- Tense/aspect & -miş: finished past time ("yesterday/ago/in 2022") blocks present perfect; "since/for" ongoing states need present perfect; Turkish evidential "-miş" maps to lexical markers ("apparently", "I heard that", "it turns out").
- Existential/dummy subjects & pronouns: "var/yok" → "there is/are" (never "has"), weather/time → "it is...", watch he/she confusion ("o"), and uncountable false plurals (advice, information, news, furniture, luggage, homework).
- False friends & politeness: catch "actually/şu anda", "sensible/sensitive", "sympathetic/sempatik", "receipt/reçete", "open the light" → "turn on the light", "drink medicine" → "take medicine", and abrupt "I want..." → "I'd like..., please".`,
  },
  hint: {
    example: `Example — partner's last message: "Could you start by telling me a little about yourself?"
{"questionTr":"Bana biraz kendinden bahsederek başlayabilir misin?","suggestions":[{"level":"simple","en":"I'm Deniz, and I'm a backend developer from Turkey.","tr":"Ben Deniz, Türkiye'den bir backend geliştiriciyim."},{"level":"medium","en":"Sure. I'm a backend developer with three years of experience, and I mostly work with Node.js.","tr":"Tabii. Üç yıllık deneyime sahip bir backend geliştiriciyim ve çoğunlukla Node.js ile çalışıyorum."},{"level":"advanced","en":"Of course. I've been working as a backend developer for about three years, mainly building APIs with Node.js. Lately I've been focusing on performance and scalability.","tr":"Tabii ki. Yaklaşık üç yıldır backend geliştirici olarak çalışıyorum, çoğunlukla Node.js ile API'ler geliştiriyorum. Son zamanlarda performans ve ölçeklenebilirliğe odaklanıyorum."}],"usefulPhrases":[{"en":"I've been working as ... for ... years","tr":"... yıldır ... olarak çalışıyorum"},{"en":"Lately I've been focusing on ...","tr":"Son zamanlarda ...'e odaklanıyorum"}]}`,
  },
  card: {
    baseForm: 'base form (verbs without "to", nouns singular)',
    examples: `Examples — learner typed: "deploys"
{"front":"deploy","back":"(yazılımı) canlıya almak, dağıtmak","example":"We usually deploy new features on Tuesday morning.","exampleTr":"Yeni özellikleri genelde salı sabahı canlıya alırız.","emoji":""}
Learner typed: "umbrella"
{"front":"umbrella","back":"şemsiye","example":"Take an umbrella, it's going to rain this afternoon.","exampleTr":"Şemsiye al, öğleden sonra yağmur yağacak.","emoji":"☂️"}`,
    enrichExamples: `Word: "umbrella" (şemsiye) · Example: "Take an umbrella, it's going to rain."
{"emoji":"☂️","exampleTr":"Şemsiye al, yağmur yağacak."}
Word: "bottleneck" (darboğaz) · Example: "The database is the main bottleneck in our system."
{"emoji":"","exampleTr":"Sistemimizdeki asıl darboğaz veritabanı."}`,
  },
  translate: {
    grammarPieces: '"have been", "is going to", "used to", "would have"',
    examples: `Sentence: "You're ⟦calling about⟧ the apartment on Linden Street, right?"
{"translationTr":"(bir konu) için aramak","baseForm":"call about","noteTr":"\\"call about something\\": bir konu hakkında telefonla aramak."}

Sentence: "Let's ⟦touch base⟧ after the standup."
{"translationTr":"görüşmek, durum hakkında konuşmak","baseForm":"touch base","noteTr":"\\"touch base\\": kısa bir görüşmeyle birbirini bilgilendirmek."}

Sentence: "⟦She has been⟧ waiting for the bus since nine."
{"translationTr":"-den beri ...-iyor (hâlâ süren eylem)","baseForm":"have been + -ing","noteTr":"Present perfect continuous: geçmişte başlayıp hâlâ süren eylem. 'She has been waiting since nine' = 'Dokuzdan beri bekliyor.'"}

Sentence: "We are ⟦going to⟧ release the app next month."
{"translationTr":"-ecek, -acak (planlanmış gelecek)","baseForm":"be going to","noteTr":"\\"be going to + fiil\\": önceden planlanmış bir gelecek eylem."}

Sentence: "⟦I went to the office yesterday.⟧"
{"translationTr":"Dün ofise gittim.","baseForm":"","noteTr":""}

Sentence: "⟦Great. Are you free on Friday afternoon?⟧"
{"translationTr":"Harika. Cuma öğleden sonra müsait misin?","baseForm":"","noteTr":""}

Sentence: "The tests ⟦keep breaking⟧ after every merge."
{"translationTr":"sürekli bozulmak","baseForm":"keep + -ing","noteTr":"\\"keep + fiil-ing\\": bir şeyi sürekli, tekrar tekrar yapmak."}

Sentence: "The ⟦apartments⟧ are near the station."
{"translationTr":"daireler","baseForm":"apartment","noteTr":""}`,
  },
  lesson: {
    blankRules: `  - In multiple_choice, the two wrong options must be grammatically WRONG in that sentence (e.g. "are" vs "is" for a singular noun), not just a different but still correct tense. Keep all options in the same tense and only change the point being practised.
  - Add a time word or context (yesterday, since 2021, every day, right now) whenever the tense would otherwise be open.`,
    exampleExercises: `{"kind":"multiple_choice","prompt":"I ___ three pull requests today.","options":["reviewed","have reviewed","am reviewing"],"answer":"have reviewed","explanationTr":"'today' henüz bitmemiş bir zaman dilimi, bu yüzden present perfect kullanılır."}
{"kind":"fill_blank","prompt":"We ___ the bug yet. (not fix)","options":[],"answer":"haven't fixed","explanationTr":"'yet' olumsuz present perfect ile kullanılır."}
{"kind":"translate","prompt":"Bu projede iki yıldır çalışıyorum.","options":[],"answer":"I have been working on this project for two years.","explanationTr":"Geçmişte başlayıp devam eden durum için present perfect continuous + for kullanılır."}`,
    answerCheckExamples: `Example — Turkish sentence: "Onun adı Sarah." Learner: "Her name Sarah."
{"corrected":"Her name is Sarah.","explanationTr":"İngilizcede 'to be' fiili atlanmaz: 'Her name is Sarah.'"}
Example — Exercise: "There ___ a bug in the code yesterday." Learner: "There was a bug in the code yesterday."
{"corrected":"There was a bug in the code yesterday.","explanationTr":"Tekil 'a bug' ve 'yesterday' için 'was' doğru."}`,
    feedbackExamples: `Example — Exercise: "They ___ the meeting yesterday. (cancel)" Learner: "are cancelled" Correct: "cancelled"
Correct parts: cancelled / Wrong form: (none) / Extra: are / Missing: (none)
{"feedbackTr":"'cancelled' doğru, ama 'are' fazla: 'are cancelled' şimdiki zamanda edilgen yapı olur (iptal edilir). 'yesterday' geçmişi gösterdiği için sadece 'cancelled' yeterli."}
Example — Exercise: "She ___ (work) here since 2021." Learner: "works" Correct: "has worked"
Correct parts: (none) / Wrong form: works → worked / Extra: (none) / Missing: has
{"feedbackTr":"'works' geniş zaman, ama 'since 2021' geçmişte başlayıp hâlâ süren bir durumu anlatıyor. Bunun için present perfect gerekir: 'has' + 'worked'."}`,
    verifyExample: '(for example "deployed" and "was deploying" with "yesterday")',
  },
  reading: {
    levels: {
      A1: {
        words: "90-130",
        style:
          "Very simple English: present simple and a little past simple, short sentences (max 12 words), the most common 1000 words, no idioms.",
      },
      A2: {
        words: "130-180",
        style: "Simple English: present, past and future (will / going to), short sentences, common words, very few idioms.",
      },
      B1: {
        words: "180-250",
        style: "Clear standard English: all common tenses, some linking words (however, because, although), a few useful phrasal verbs.",
      },
      B2: { words: "250-320", style: "Natural English like a magazine article: varied tenses, passive, phrasal verbs and collocations." },
      C1: { words: "300-380", style: "Rich, natural English like a quality newspaper." },
    },
    trueFalse: ["True", "False"],
    yesNo: ["Yes", "No"],
    explanationExample: `"Metinde 'She moved to Berlin in 2019' yazıyor."`,
    keyWordExample: `"look forward to" → "dört gözle beklemek"`,
  },
};

const FR: TargetPack = {
  code: "fr",
  name: "French",
  bcp47: "fr-FR",
  scripts: [],
  mistakeTypes: mistakeTypesFor("fr"),
  lessonTopics: {
    fr_gender: "noun gender: le/la, un/une, typical endings (-tion, -age, -ment), and agreement of the article",
    fr_articles: "definite, indefinite and partitive articles: le/la/les, un/une/des, du/de la/des, and de after negation (pas de café)",
    fr_passe_compose: "passé composé: avoir or être (DR MRS VANDERTRAMP verbs, reflexive verbs), regular and common irregular past participles",
    fr_imparfait: "imparfait vs passé composé: background/habit vs completed event (je lisais quand il a appelé)",
    fr_verb_tenses: "present tense conjugation of regular -er/-ir/-re verbs and être, avoir, aller, faire; futur proche (aller + infinitive)",
    fr_agreement: "agreement: adjectives in gender and number, past participle with être, and with a preceding direct object",
    fr_negation: "negation: ne ... pas / plus / jamais / rien / personne, position with compound tenses and infinitives",
    fr_questions: "questions: est-ce que, intonation, inversion, and question words (où, quand, comment, pourquoi, quel)",
    fr_pronouns: "object pronouns: le/la/les, lui/leur, y, en, and their position before the verb",
    fr_prepositions: "prepositions: à/de with contractions (au, du), en/au/aux with countries, dans/en for time, chez",
    fr_conditional: "conditionnel présent and si-clauses: si + présent → futur, si + imparfait → conditionnel; polite requests (je voudrais)",
    fr_subjunctive: "subjonctif présent after il faut que, vouloir que, avant que, pour que, and common emotion verbs",
    fr_word_order: "word order: adjective position (BAGS adjectives before the noun), adverb position, pronoun order",
    collocations: "common collocations at work: prendre une décision, faire une réunion, poser une question, avoir besoin de",
    register: "tu vs vous, formal vs informal French in emails and meetings (Bonjour / Salut, Cordialement)",
  },
  coach: {
    style:
      "Use everyday spoken French: short sentences, natural fillers (bon, alors, en fait, tu sais, du coup, ah bon ?), and tu or vous exactly as fits the role (vous with strangers, staff and in formal situations; tu with friends and colleagues of the same age). Use standard written spelling (je suis, not chuis).",
    checkFor:
      "gender and articles (le/la, du/de la, pas de), agreement, avoir vs être in passé composé, verb conjugation, tense choice, prepositions, object pronouns, negation, wrong word",
    settingNote:
      "The role-play takes place in a French-speaking place (France, Belgium, Switzerland or Québec): adapt any city, street or company name in the role to a French-speaking one. You speak ONLY French in \"reply\".",
    examples: `Example — learner says: "Hier je suis fini l'API et les tests était verts."
{"learnerUsedNativeLanguage":false,"corrections":[{"original":"je suis fini","corrected":"j'ai fini","type":"fr_passe_compose","explanationTr":"'finir' passé composé'de 'être' ile değil 'avoir' ile kurulur: 'j'ai fini'."},{"original":"les tests était","corrected":"les tests étaient","type":"fr_verb_tenses","explanationTr":"Özne çoğul ('les tests') olduğu için fiil de çoğul çekilir: 'étaient'."}],"betterVersion":"Hier, j'ai fini l'API et tous les tests sont passés au vert.","newWords":[{"word":"passer au vert","meaningTr":"(testler) yeşile dönmek, geçmek","example":"Après la correction, tous les tests sont passés au vert."}],"reply":"Ah, super ! Des tests verts, c'est le meilleur moment de la journée. Les miens échouent toujours au premier essai."}

Example — learner says: "J'ai relu la pull request et j'ai laissé deux commentaires."
This message is correct, so there are no corrections and betterVersion repeats it:
{"learnerUsedNativeLanguage":false,"corrections":[],"betterVersion":"J'ai relu la pull request et j'ai laissé deux commentaires.","newWords":[],"reply":"Merci, c'est sympa. Franchement, un deuxième regard, ça aide toujours."}

Example — learner writes in their native language (here Turkish): "bilmiyorum ne diyeceğimi, 3 yıldır backend yapıyorum"
Writing in the native language is not a mistake to correct. Give the French version in betterVersion, and in "reply" stay in character and kindly invite them to try saying it in French:
{"learnerUsedNativeLanguage":true,"corrections":[],"betterVersion":"Je ne sais pas trop quoi dire. Je suis développeur backend depuis trois ans.","newWords":[{"word":"depuis","meaningTr":"-den beri","example":"Je travaille ici depuis trois ans."}],"reply":"Pas de souci, prends ton temps ! Essaie de le dire en français, même si ce n'est pas parfait."}`,
    falsePositiveNote:
      "In informal situations a missing \"ne\" (je sais pas) is normal spoken French: do not flag it; in formal situations, do flag it. Elision (j'ai, l'API, qu'il) and a missing accent on a capital letter are not mistakes. The passé composé is correct for finished past actions — do not change it to the passé simple.",
  },
  hint: {
    example: `Example — partner's last message: "Vous pouvez commencer par vous présenter un peu ?"
{"questionTr":"Biraz kendinizi tanıtarak başlayabilir misiniz?","suggestions":[{"level":"simple","en":"Je m'appelle Deniz et je suis développeur backend.","tr":"Adım Deniz ve backend geliştiricisiyim."},{"level":"medium","en":"Bien sûr. Je suis développeur backend depuis trois ans et je travaille surtout avec Node.js.","tr":"Tabii. Üç yıldır backend geliştiricisiyim ve çoğunlukla Node.js ile çalışıyorum."},{"level":"advanced","en":"Bien sûr. Ça fait environ trois ans que je travaille comme développeur backend, principalement sur des API en Node.js. Ces derniers temps, je me concentre sur la performance.","tr":"Tabii. Yaklaşık üç yıldır backend geliştirici olarak çalışıyorum, çoğunlukla Node.js ile API'ler geliştiriyorum. Son zamanlarda performansa odaklanıyorum."}],"usefulPhrases":[{"en":"Ça fait ... ans que je travaille comme ...","tr":"... yıldır ... olarak çalışıyorum"},{"en":"Ces derniers temps, je me concentre sur ...","tr":"Son zamanlarda ...'e odaklanıyorum"}]}`,
  },
  card: {
    baseForm:
      "dictionary form (verbs in the infinitive, nouns singular WITH their article showing the gender: le/la, or l' + (m.)/(f.))",
    examples: `Examples — learner typed: "déploie"
{"front":"déployer","back":"(yazılımı) canlıya almak, dağıtmak","example":"On déploie généralement les nouvelles fonctionnalités le mardi matin.","exampleTr":"Yeni özellikleri genelde salı sabahı canlıya alırız.","emoji":""}
Learner typed: "parapluie"
{"front":"le parapluie","back":"şemsiye","example":"Prends un parapluie, il va pleuvoir cet après-midi.","exampleTr":"Şemsiye al, öğleden sonra yağmur yağacak.","emoji":"☂️"}`,
    enrichExamples: `Word: "le parapluie" (şemsiye) · Example: "Prends un parapluie, il va pleuvoir."
{"emoji":"☂️","exampleTr":"Şemsiye al, yağmur yağacak."}
Word: "le goulot d'étranglement" (darboğaz) · Example: "La base de données est le principal goulot d'étranglement."
{"emoji":"","exampleTr":"Asıl darboğaz veritabanı."}`,
  },
  translate: {
    grammarPieces: '"est en train de", "vient de", "va + infinitive", "aurait dû"',
    examples: `Sentence: "Vous ⟦appelez pour⟧ l'appartement rue des Lilas, c'est ça ?"
{"translationTr":"(bir şey) için aramak","baseForm":"appeler pour","noteTr":"\\"appeler pour quelque chose\\": bir konu için telefon etmek."}

Sentence: "On ⟦fait le point⟧ après la réunion ?"
{"translationTr":"durumu gözden geçirmek, değerlendirmek","baseForm":"faire le point","noteTr":"\\"faire le point\\": nerede olunduğunu konuşup durumu değerlendirmek."}

Sentence: "Elle ⟦vient de⟧ partir."
{"translationTr":"az önce, henüz (yeni olmuş eylem)","baseForm":"venir de + infinitif","noteTr":"\\"venir de + mastar\\": az önce olmuş bir eylem. 'Elle vient de partir' = 'Az önce çıktı.'"}

Sentence: "Nous ⟦allons⟧ lancer l'application le mois prochain."
{"translationTr":"-ecek, -acak (yakın gelecek)","baseForm":"aller + infinitif","noteTr":"\\"aller + mastar\\" (futur proche): yakın ya da planlanmış gelecek."}

Sentence: "⟦Je suis allé au bureau hier.⟧"
{"translationTr":"Dün ofise gittim.","baseForm":"","noteTr":""}

Sentence: "⟦Super. Tu es libre vendredi après-midi ?⟧"
{"translationTr":"Süper. Cuma öğleden sonra boş musun?","baseForm":"","noteTr":""}

Sentence: "Il ⟦en⟧ a acheté trois."
{"translationTr":"ondan, onlardan (miktar)","baseForm":"en","noteTr":"\\"en\\": daha önce geçen bir şeyin miktarını anlatırken onun yerini tutar: 'Üç tane aldı.'"}

Sentence: "Les ⟦appartements⟧ sont près de la gare."
{"translationTr":"daireler","baseForm":"l'appartement (m.)","noteTr":""}`,
  },
  lesson: {
    blankRules: `  - In multiple_choice, the two wrong options must be grammatically WRONG in that sentence (e.g. "le" vs "la" for a feminine noun, "suis" vs "ai" as the auxiliary), not just a different but still correct form. Keep the options parallel and only change the point being practised.
  - Add a time word or context (hier, depuis 2021, tous les jours, en ce moment) whenever the tense would otherwise be open.
  - Write French with all its accents (é, è, à, ç...) and with elision where French requires it (j'ai, l'équipe, qu'il).`,
    exampleExercises: `{"kind":"multiple_choice","prompt":"Hier, nous ___ allés au cinéma.","options":["avons","sommes","étions"],"answer":"sommes","explanationTr":"'aller' hareket bildiren ve passé composé'de 'être' ile kurulan fiillerdendir."}
{"kind":"fill_blank","prompt":"Je ne bois pas ___ café le soir. (de / du)","options":[],"answer":"de","explanationTr":"Olumsuz cümlede 'du/de la/des' yerine 'de' kullanılır: 'pas de café'."}
{"kind":"translate","prompt":"İki yıldır bu projede çalışıyorum.","options":[],"answer":"Je travaille sur ce projet depuis deux ans.","explanationTr":"Süren bir durum için Fransızcada şimdiki zaman + 'depuis' kullanılır."}`,
    answerCheckExamples: `Example — Turkish sentence: "Onun adı Sarah." Learner: "Elle appelle Sarah."
{"corrected":"Elle s'appelle Sarah.","explanationTr":"İsim söylerken dönüşlü fiil kullanılır: 's'appeler' → 'Elle s'appelle Sarah.'"}
Example — Exercise: "Il y ___ un bug dans le code hier." Learner: "Il y avait un bug dans le code hier."
{"corrected":"Il y avait un bug dans le code hier.","explanationTr":"Geçmişteki bir durumu anlatmak için 'il y avait' doğru."}`,
    feedbackExamples: `Example — Exercise: "Ils ___ la réunion hier. (annuler)" Learner: "sont annulé" Correct: "ont annulé"
Correct parts: annulé / Wrong form: sont → ont / Extra: (none) / Missing: (none)
{"feedbackTr":"'annulé' doğru, ama yardımcı fiil yanlış: 'annuler' passé composé'de 'être' değil 'avoir' ile kurulur, yani 'ont annulé'."}
Example — Exercise: "Elle ___ (travailler) ici depuis 2021." Learner: "a travaillé" Correct: "travaille"
Correct parts: (none) / Wrong form: travaillé → travaille / Extra: a / Missing: (none)
{"feedbackTr":"'depuis 2021' hâlâ süren bir durumu anlatıyor; Fransızcada bunun için passé composé değil şimdiki zaman kullanılır: 'travaille'."}`,
    verifyExample: '(for example "a fait" and "faisait" with "hier")',
  },
  reading: {
    levels: {
      A1: {
        words: "80-120",
        style:
          "Very simple French: présent and a little passé composé, short sentences (max 12 words), the most common 1000 words, no idioms.",
      },
      A2: {
        words: "120-170",
        style: "Simple French: présent, passé composé, imparfait for descriptions and futur proche, short sentences, common words.",
      },
      B1: {
        words: "170-240",
        style: "Clear standard French: all common tenses, linking words (pourtant, parce que, même si), some pronouns y and en.",
      },
      B2: { words: "240-310", style: "Natural French like a magazine article: varied tenses, subjunctive where natural, idiomatic expressions." },
      C1: { words: "290-370", style: "Rich, natural French like a quality newspaper (Le Monde style)." },
    },
    trueFalse: ["Vrai", "Faux"],
    yesNo: ["Oui", "Non"],
    explanationExample: `"Metinde 'Elle s'est installée à Lyon en 2019' yazıyor."`,
    keyWordExample: `"avoir hâte de" → "dört gözle beklemek"`,
  },
};

const RU: TargetPack = {
  code: "ru",
  name: "Russian",
  bcp47: "ru-RU",
  scripts: ["cyrillic"],
  mistakeTypes: mistakeTypesFor("ru"),
  lessonTopics: {
    ru_gender: "noun gender from the ending (consonant = masculine, -а/-я = feminine, -о/-е = neuter, -ь either) and он/она/оно",
    ru_verb_forms: "present tense conjugation (1st -ю/-ешь and 2nd -ю/-ишь), past tense by gender and number (-л/-ла/-ло/-ли), future with буду + imperfective",
    ru_cases: "the six cases: prepositional (о, в/на for where), accusative (direct object, в/на for where to), genitive (нет, у меня, after numbers), dative (кому, нравится), instrumental (с, работать кем)",
    ru_prepositions: "в vs на (в офисе / на работе), к + dative, у + genitive, из / с, после + genitive",
    ru_negation: "negation: не before the verb, нет + genitive (нет времени), double negatives (никто не, ничего не)",
    ru_pronouns: "personal pronouns in all cases (меня, мне, мной), possessives (мой/твой/его/её), свой and себя",
    ru_numbers: "numbers and the case after them: 1 + nominative singular, 2-4 + genitive singular, 5+ + genitive plural (один день, два дня, пять дней)",
    ru_agreement: "agreement of adjectives with nouns in gender, number and case (новый проект, новая задача, в новом офисе)",
    ru_aspect: "verb aspect: imperfective for processes and habits, perfective for one finished result (делать / сделать, писать / написать)",
    ru_motion: "verbs of motion: идти/ходить, ехать/ездить, prefixes при-/у-/в-/вы-, пешком vs на машине",
    ru_word_order: "word order: neutral SVO, new information at the end, questions by intonation and question words",
    collocations: "common collocations at work: принять решение, провести встречу, задать вопрос, сдать проект",
    register: "ты vs вы, formal vs informal Russian in emails and meetings (Здравствуйте / Привет, С уважением)",
  },
  coach: {
    style:
      "Use everyday spoken Russian: short sentences, natural fillers (ну, вот, слушай, кстати, короче), and ты or вы exactly as fits the role (вы with strangers, staff and in formal situations; ты with friends and colleagues of the same age). Always write in Cyrillic, never in Latin transliteration.",
    checkFor:
      "case endings after prepositions, verbs and numbers, gender and agreement, verb aspect, conjugation, verbs of motion, в vs на, wrong word",
    settingNote:
      "The role-play takes place in a Russian-speaking city (Moscow, Saint Petersburg, Kazan...): adapt any city, street or company name in the role to a Russian one. You speak ONLY Russian, in Cyrillic, in \"reply\".",
    examples: `Example — learner says: "Вчера я закончил API, и все тесты был зелёные. Я работаю в Москва уже два года."
{"learnerUsedNativeLanguage":false,"corrections":[{"original":"тесты был","corrected":"тесты были","type":"ru_agreement","explanationTr":"Özne çoğul ('тесты') olduğu için geçmiş zaman fiili de çoğul olur: 'были'."},{"original":"в Москва","corrected":"в Москве","type":"ru_cases","explanationTr":"'в' bir yerde bulunmayı anlatınca isim -de haline (предложный падеж) girer: 'в Москве'."}],"betterVersion":"Вчера я закончил API, и все тесты прошли. Я уже два года работаю в Москве.","newWords":[{"word":"пройти (о тестах)","meaningTr":"(testlerden) geçmek","example":"Все тесты прошли с первого раза."}],"reply":"О, отлично! Зелёные тесты — это лучшее чувство. А у меня они всегда падают с первого раза."}

Example — learner says: "Я посмотрел пул-реквест и оставил два комментария."
This message is correct, so there are no corrections and betterVersion repeats it:
{"learnerUsedNativeLanguage":false,"corrections":[],"betterVersion":"Я посмотрел пул-реквест и оставил два комментария.","newWords":[],"reply":"Спасибо! Честно говоря, второй взгляд всегда помогает."}

Example — learner writes in their native language (here Turkish): "bilmiyorum ne diyeceğimi, 3 yıldır backend yapıyorum"
Writing in the native language is not a mistake to correct. Give the Russian version in betterVersion, and in "reply" stay in character and kindly invite them to try saying it in Russian:
{"learnerUsedNativeLanguage":true,"corrections":[],"betterVersion":"Не знаю, что сказать. Я уже три года работаю бэкенд-разработчиком.","newWords":[{"word":"разработчик","meaningTr":"geliştirici","example":"Я работаю бэкенд-разработчиком."}],"reply":"Ничего страшного, не торопись! Попробуй сказать это по-русски, даже если не идеально."}`,
    falsePositiveNote:
      "Russian word order is flexible: do not flag a different but natural order. Writing е instead of ё is normal, not a mistake. Past tense forms depend on the learner's gender (закончил / закончила): accept both. If the learner writes Russian in Latin letters, rewrite it in Cyrillic in betterVersion but do not count the alphabet as a mistake.",
  },
  hint: {
    example: `Example — partner's last message: "Расскажите, пожалуйста, немного о себе."
{"questionTr":"Lütfen biraz kendinizden bahseder misiniz?","suggestions":[{"level":"simple","en":"Меня зовут Дениз, я бэкенд-разработчик из Турции.","tr":"Adım Deniz, Türkiye'den bir backend geliştiricisiyim."},{"level":"medium","en":"Конечно. Я бэкенд-разработчик, у меня три года опыта, и я в основном работаю с Node.js.","tr":"Tabii. Backend geliştiricisiyim, üç yıllık deneyimim var ve çoğunlukla Node.js ile çalışıyorum."},{"level":"advanced","en":"Конечно. Я уже около трёх лет работаю бэкенд-разработчиком, в основном делаю API на Node.js. В последнее время я занимаюсь производительностью.","tr":"Tabii. Yaklaşık üç yıldır backend geliştirici olarak çalışıyorum, çoğunlukla Node.js ile API geliştiriyorum. Son zamanlarda performans üzerinde çalışıyorum."}],"usefulPhrases":[{"en":"Я уже ... года / лет работаю ...","tr":"... yıldır ... olarak çalışıyorum"},{"en":"В последнее время я занимаюсь ...","tr":"Son zamanlarda ... ile uğraşıyorum"}]}`,
  },
  card: {
    baseForm:
      "dictionary form, always in Cyrillic (verbs in the infinitive, nouns in the nominative singular, adjectives in the masculine nominative singular). If the learner typed Russian in Latin letters (zontik), convert it to Cyrillic",
    examples: `Examples — learner typed: "развёртывает"
{"front":"развёртывать","back":"(yazılımı) canlıya almak, dağıtmak","example":"Обычно мы развёртываем новые функции во вторник утром.","exampleTr":"Yeni özellikleri genelde salı sabahı canlıya alırız.","emoji":""}
Learner typed: "zontik"
{"front":"зонтик","back":"şemsiye","example":"Возьми зонтик, днём будет дождь.","exampleTr":"Şemsiye al, öğleden sonra yağmur yağacak.","emoji":"☂️"}`,
    enrichExamples: `Word: "зонтик" (şemsiye) · Example: "Возьми зонтик, будет дождь."
{"emoji":"☂️","exampleTr":"Şemsiye al, yağmur yağacak."}
Word: "узкое место" (darboğaz) · Example: "База данных — главное узкое место в нашей системе."
{"emoji":"","exampleTr":"Sistemimizdeki asıl darboğaz veritabanı."}`,
  },
  translate: {
    grammarPieces: '"собираюсь + infinitive", "надо было", "было бы", a case ending',
    examples: `Sentence: "Вы ⟦звоните насчёт⟧ квартиры на Липовой улице, да?"
{"translationTr":"(bir konu) hakkında aramak","baseForm":"звонить насчёт (+ родительный)","noteTr":"\\"насчёт + -in hali (родительный)\\": bir konu hakkında. 'насчёт квартиры' = 'daire hakkında'."}

Sentence: "Давай ⟦созвонимся⟧ после стендапа."
{"translationTr":"telefonla görüşelim","baseForm":"созвониться","noteTr":"\\"созвониться\\": telefonla ya da görüntülü görüşmek."}

Sentence: "Она ⟦только что⟧ ушла."
{"translationTr":"az önce","baseForm":"только что","noteTr":"Az önce olmuş bir eylem: 'Она только что ушла' = 'Az önce çıktı.'"}

Sentence: "Мы ⟦собираемся⟧ выпустить приложение в следующем месяце."
{"translationTr":"-meyi planlıyoruz, -eceğiz","baseForm":"собираться + инфинитив","noteTr":"\\"собираться + mastar\\": planlanmış gelecek."}

Sentence: "⟦Вчера я ходил в офис.⟧"
{"translationTr":"Dün ofise gittim.","baseForm":"","noteTr":""}

Sentence: "⟦Отлично. Ты свободен в пятницу после обеда?⟧"
{"translationTr":"Harika. Cuma öğleden sonra boş musun?","baseForm":"","noteTr":""}

Sentence: "У меня ⟦нет времени⟧."
{"translationTr":"zamanım yok","baseForm":"нет + родительный","noteTr":"\\"нет\\" (yok) kendinden sonraki ismi -in haline (родительный) sokar: время → времени."}

Sentence: "Эти ⟦квартиры⟧ рядом с вокзалом."
{"translationTr":"daireler","baseForm":"квартира","noteTr":""}`,
  },
  lesson: {
    blankRules: `  - In multiple_choice, the two wrong options must be grammatically WRONG in that sentence (usually the same word with a wrong case ending, e.g. "в Москва" vs "в Москве", or the wrong aspect), not just a different but still correct form. Keep the options parallel and only change the point being practised.
  - Add a time word or context (вчера, каждый день, сейчас, уже два года) whenever the tense or aspect would otherwise be open.
  - Write everything in Cyrillic. Past tense forms depend on gender: if a sentence is about "я" or "ты", accept both forms in the explanation (написал / написала).`,
    exampleExercises: `{"kind":"multiple_choice","prompt":"Я живу в ___ уже два года.","options":["Москве","Москва","Москву"],"answer":"Москве","explanationTr":"'в' bir yerde bulunmayı anlatınca isim -de haline (предложный падеж) girer: 'в Москве'."}
{"kind":"fill_blank","prompt":"Вчера он ___ весь отчёт. (написать)","options":[],"answer":"написал","explanationTr":"Bitmiş, sonucu olan tek bir eylem için tamamlanmış görünüş (совершенный вид) kullanılır: 'написал'."}
{"kind":"translate","prompt":"İki yıldır bu projede çalışıyorum.","options":[],"answer":"Я уже два года работаю над этим проектом.","explanationTr":"Hâlâ süren bir durum için Rusçada şimdiki zaman kullanılır; 'работать над' kendinden sonraki ismi -le haline (творительный) sokar."}`,
    answerCheckExamples: `Example — Turkish sentence: "Onun adı Sarah." Learner: "Её имя есть Сара."
{"corrected":"Её зовут Сара.","explanationTr":"Rusçada şimdiki zamanda 'olmak' fiili (есть) kullanılmaz; isim söylerken 'Её зовут Сара' denir."}
Example — Exercise: "Вчера в коде ___ ошибка." Learner: "Вчера в коде была ошибка."
{"corrected":"Вчера в коде была ошибка.","explanationTr":"'ошибка' dişil olduğu için geçmiş zamanda 'была' doğru."}`,
    feedbackExamples: `Example — Exercise: "Они ___ встречу вчера. (отменить)" Learner: "отменяют" Correct: "отменили"
Correct parts: (none) / Wrong form: отменяют → отменили / Extra: (none) / Missing: (none)
{"feedbackTr":"'отменяют' şimdiki zaman, ama 'вчера' geçmişi gösteriyor. Tek seferlik, bitmiş bir eylem olduğu için tamamlanmış görünüşün geçmiş zamanı gerekir: 'отменили'."}
Example — Exercise: "Я работаю ___ (в Москва)." Learner: "в Москва" Correct: "в Москве"
Correct parts: в / Wrong form: Москва → Москве / Extra: (none) / Missing: (none)
{"feedbackTr":"'в' doğru, ama isim -de haline (предложный падеж) girmeli: 'Москва' → 'Москве'."}`,
    verifyExample: '(for example "делал" and "сделал" with "вчера")',
  },
  reading: {
    levels: {
      A1: {
        words: "70-110",
        style:
          "Very simple Russian: present tense and a little past tense, short sentences (max 10 words), the most common words, mostly nominative, accusative and prepositional cases, no idioms.",
      },
      A2: { words: "110-160", style: "Simple Russian: present, past and future, short sentences, common words, all cases in their basic uses." },
      B1: {
        words: "160-230",
        style: "Clear standard Russian: both aspects, verbs of motion, linking words (однако, потому что, хотя), few participles.",
      },
      B2: { words: "230-300", style: "Natural Russian like a magazine article: participles and gerunds where natural, idiomatic expressions." },
      C1: { words: "280-360", style: "Rich, natural Russian like a quality newspaper." },
    },
    trueFalse: ["Верно", "Неверно"],
    yesNo: ["Да", "Нет"],
    explanationExample: `"Metinde 'В 2019 году она переехала в Казань' yazıyor."`,
    keyWordExample: `"с нетерпением ждать" → "dört gözle beklemek"`,
  },
};

const PACKS: Record<string, TargetPack> = { en: EN, fr: FR, ru: RU };

export function targetPack(code: string | null | undefined): TargetPack {
  return PACKS[code ?? "en"] ?? EN;
}

/**
 * JSON alan adlarındaki "en"/"En" (en, titleEn) tarihsel: içerik hedef dildedir.
 * İngilizce dışındaki hedeflerde modele bunu söyle.
 */
export function targetFieldRule(t: TargetPack): string {
  return t.code === "en"
    ? ""
    : `\nThe learner is learning ${t.name}, not English. Every JSON field whose name is "en" or ends in "En" must be written in ${t.name} (the name is only a legacy label). Never write English unless a field explicitly asks for it.`;
}
