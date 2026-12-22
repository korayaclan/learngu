import {
  PrismaClientKnownRequestError,
  type AiCall,
  type AiLabel,
  type Card,
  type Conversation,
  type Lesson,
  type Mistake,
  type Profile,
  type Reading,
  type StudySession,
} from "./prisma-types";

/**
 * Android/tarayıcı üzerinde çalışan, Prisma istemci sözleşmesiyle uyumlu yerel veritabanı.
 * Bellek içi tabloları IndexedDB'de (yedek olarak localStorage'da) kalıcı olarak saklar.
 * Böylece upstream lib/cards.ts, lib/coach.ts, lib/lesson.ts, lib/reading.ts, lib/placement.ts,
 * lib/dashboard.ts, lib/learning.ts ve lib/study.ts dosyaları değiştirilmeden mobilde çalışır.
 */

const IDB_NAME = "learngu-db";
const IDB_STORE = "snapshot";
const IDB_KEY = "v1";
const LS_FALLBACK_KEY = "learngu.db.v1";

type TableName =
  | "profile"
  | "studySession"
  | "mistake"
  | "card"
  | "conversation"
  | "lesson"
  | "reading"
  | "aiCall"
  | "aiLabel";

type TableMap = {
  profile: Profile;
  studySession: StudySession;
  mistake: Mistake;
  card: Card;
  conversation: Conversation;
  lesson: Lesson;
  reading: Reading;
  aiCall: AiCall;
  aiLabel: AiLabel;
};

type SerializedStore = {
  version: 1;
  nextIds: Record<TableName, number>;
  tables: Record<TableName, Record<string, unknown>[]>;
};

const DATE_FIELDS: Record<TableName, string[]> = {
  profile: ["lastStudyDate", "placementAt", "lastUsedAt", "createdAt", "updatedAt"],
  studySession: ["createdAt"],
  mistake: ["createdAt"],
  card: ["due", "lastReview", "firstReviewedAt", "createdAt"],
  conversation: ["createdAt", "updatedAt"],
  lesson: ["createdAt"],
  reading: ["createdAt"],
  aiCall: ["createdAt"],
  aiLabel: ["createdAt", "updatedAt"],
};

const ALL_TABLES: TableName[] = [
  "profile",
  "studySession",
  "mistake",
  "card",
  "conversation",
  "lesson",
  "reading",
  "aiCall",
  "aiLabel",
];

function emptyStore(): { nextIds: Record<TableName, number>; tables: { [K in TableName]: TableMap[K][] } } {
  return {
    nextIds: {
      profile: 1,
      studySession: 1,
      mistake: 1,
      card: 1,
      conversation: 1,
      lesson: 1,
      reading: 1,
      aiCall: 1,
      aiLabel: 1,
    },
    tables: {
      profile: [],
      studySession: [],
      mistake: [],
      card: [],
      conversation: [],
      lesson: [],
      reading: [],
      aiCall: [],
      aiLabel: [],
    },
  };
}

let state = emptyStore();
let initPromise: Promise<void> | null = null;
let persistChain: Promise<void> = Promise.resolve();
const listeners = new Set<() => void>();

export function subscribeDb(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function notifyDb() {
  for (const fn of listeners) {
    try {
      fn();
    } catch {
      // dinleyici hatası veritabanını etkilemesin
    }
  }
}

let cachedIdb: IDBDatabase | null = null;
let persistTimer: ReturnType<typeof setTimeout> | null = null;

function openIdb(): Promise<IDBDatabase> {
  if (cachedIdb) return Promise.resolve(cachedIdb);
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const idb = req.result;
      if (!idb.objectStoreNames.contains(IDB_STORE)) {
        idb.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => {
      cachedIdb = req.result;
      cachedIdb.onclose = () => {
        cachedIdb = null;
      };
      resolve(cachedIdb);
    };
    req.onerror = () => reject(req.error);
  });
}

async function readIdb(): Promise<SerializedStore | null> {
  try {
    const idb = await openIdb();
    return await new Promise((resolve, reject) => {
      const tx = idb.transaction(IDB_STORE, "readonly");
      const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
      req.onsuccess = () => resolve((req.result as SerializedStore | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

async function writeIdb(data: SerializedStore): Promise<void> {
  try {
    const idb = await openIdb();
    await new Promise<void>((resolve, reject) => {
      const tx = idb.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).put(data, IDB_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    try {
      localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(data));
    } catch {
      // depolama kotası doldu
    }
  }
}

function serializeStore(): SerializedStore {
  const tables = {} as Record<TableName, Record<string, unknown>[]>;
  for (const name of ALL_TABLES) {
    tables[name] = state.tables[name].map((row) => {
      const out: Record<string, unknown> = { ...row };
      for (const f of DATE_FIELDS[name]) {
        const val = out[f];
        if (val instanceof Date) out[f] = val.toISOString();
      }
      return out;
    });
  }
  return { version: 1, nextIds: { ...state.nextIds }, tables };
}

function hydrateStore(raw: SerializedStore) {
  const next = emptyStore();
  for (const name of ALL_TABLES) {
    const rows = Array.isArray(raw.tables?.[name]) ? raw.tables[name] : [];
    const hydrated = rows.map((row) => {
      const copy: Record<string, unknown> = { ...row };
      for (const f of DATE_FIELDS[name]) {
        const val = copy[f];
        if (typeof val === "string") copy[f] = new Date(val);
      }
      return copy;
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (next.tables as any)[name] = hydrated;
    const maxId = hydrated.reduce((m, r) => Math.max(m, Number(r.id ?? 0)), 0);
    next.nextIds[name] = Math.max(Number(raw.nextIds?.[name] ?? 1), maxId + 1);
  }
  state = next;
}

const MAX_AI_CALLS = 200;

function pruneAiCalls(): boolean {
  const calls = state.tables.aiCall;
  if (calls.length <= MAX_AI_CALLS) return false;
  const labelledIds = new Set(state.tables.aiLabel.map((l) => l.callId));
  const removable = calls.length - MAX_AI_CALLS;
  let removed = 0;
  const kept: AiCall[] = [];
  for (const row of calls) {
    if (removed < removable && !labelledIds.has(row.id)) {
      removed++;
      continue;
    }
    kept.push(row);
  }
  if (removed > 0) {
    state.tables.aiCall = kept;
    return true;
  }
  return false;
}

export async function initDb(): Promise<void> {
  if (!initPromise) {
    initPromise = (async () => {
      let saved = await readIdb();
      if (!saved) {
        try {
          const raw = localStorage.getItem(LS_FALLBACK_KEY);
          if (raw) saved = JSON.parse(raw) as SerializedStore;
        } catch {
          // yoksay
        }
      }
      if (saved && saved.version === 1) {
        hydrateStore(saved);
        if (pruneAiCalls()) {
          persist();
        }
      }
      if (typeof document !== "undefined") {
        document.addEventListener("visibilitychange", () => {
          if (document.visibilityState === "hidden") flushPersistNow();
        });
        window.addEventListener("pagehide", flushPersistNow);
      }
    })();
  }
  return initPromise;
}

function flushPersistNow() {
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  const snap = serializeStore();
  persistChain = persistChain.then(() => writeIdb(snap));
}

function persist() {
  notifyDb();
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    persistTimer = null;
    const snap = serializeStore();
    persistChain = persistChain.then(() => writeIdb(snap));
  }, 80);
}

export async function exportDatabaseSnapshot(): Promise<string> {
  await initDb();
  return JSON.stringify(serializeStore(), null, 2);
}

export async function importDatabaseSnapshot(json: string): Promise<void> {
  await initDb();
  const parsed = JSON.parse(json) as SerializedStore;
  if (!parsed || parsed.version !== 1 || !parsed.tables) {
    throw new Error("Geçersiz Learngu yedek dosyası.");
  }
  hydrateStore(parsed);
  persist();
  await persistChain;
}

// ── Prisma Sorgu Motoru ──────────────────────────────────────────

type WhereFilter = Record<string, unknown>;

function flattenWhere(where?: WhereFilter): WhereFilter {
  if (!where) return {};
  const out: WhereFilter = {};
  for (const [k, v] of Object.entries(where)) {
    if (
      (k === "profileId_date_block" || k === "profileId_front" || k === "callId_source_reason") &&
      v &&
      typeof v === "object"
    ) {
      Object.assign(out, v);
    } else {
      out[k] = v;
    }
  }
  return out;
}

function cmpVal(a: unknown): number | string | boolean | null {
  if (a instanceof Date) return a.getTime();
  if (a === undefined || a === null) return null;
  if (typeof a === "number" || typeof a === "string" || typeof a === "boolean") return a;
  return String(a);
}

function matchesCondition(val: unknown, cond: unknown): boolean {
  if (cond === undefined) return true;
  if (cond === null) return val === null || val === undefined;
  if (cond instanceof Date) {
    return val instanceof Date ? val.getTime() === cond.getTime() : false;
  }
  if (typeof cond === "object" && !Array.isArray(cond)) {
    const obj = cond as Record<string, unknown>;
    const v = cmpVal(val);
    if ("equals" in obj && v !== cmpVal(obj.equals)) return false;
    if ("not" in obj) {
      const target = obj.not;
      if (target === null) {
        if (val === null || val === undefined) return false;
      } else if (v === cmpVal(target)) {
        return false;
      }
    }
    if ("in" in obj && Array.isArray(obj.in)) {
      if (!obj.in.some((item) => cmpVal(item) === v)) return false;
    }
    if ("notIn" in obj && Array.isArray(obj.notIn)) {
      if (obj.notIn.some((item) => cmpVal(item) === v)) return false;
    }
    const insensitive = obj.mode === "insensitive";
    if ("contains" in obj && typeof obj.contains === "string") {
      if (typeof val !== "string") return false;
      const hay = insensitive ? val.toLowerCase() : val;
      const needle = insensitive ? obj.contains.toLowerCase() : obj.contains;
      if (!hay.includes(needle)) return false;
    }
    if ("startsWith" in obj && typeof obj.startsWith === "string") {
      if (typeof val !== "string") return false;
      const hay = insensitive ? val.toLowerCase() : val;
      const needle = insensitive ? obj.startsWith.toLowerCase() : obj.startsWith;
      if (!hay.startsWith(needle)) return false;
    }
    if ("endsWith" in obj && typeof obj.endsWith === "string") {
      if (typeof val !== "string") return false;
      const hay = insensitive ? val.toLowerCase() : val;
      const needle = insensitive ? obj.endsWith.toLowerCase() : obj.endsWith;
      if (!hay.endsWith(needle)) return false;
    }
    if ("lte" in obj) {
      const t = cmpVal(obj.lte);
      if (v === null || t === null || !(v <= t)) return false;
    }
    if ("lt" in obj) {
      const t = cmpVal(obj.lt);
      if (v === null || t === null || !(v < t)) return false;
    }
    if ("gte" in obj) {
      const t = cmpVal(obj.gte);
      if (v === null || t === null || !(v >= t)) return false;
    }
    if ("gt" in obj) {
      const t = cmpVal(obj.gt);
      if (v === null || t === null || !(v > t)) return false;
    }
    return true;
  }
  return cmpVal(val) === cmpVal(cond);
}

function matchesWhere(row: Record<string, unknown>, rawWhere?: WhereFilter): boolean {
  const where = flattenWhere(rawWhere);
  for (const [k, v] of Object.entries(where)) {
    if (k === "OR" && Array.isArray(v)) {
      if (!v.some((sub) => matchesWhere(row, sub as WhereFilter))) return false;
      continue;
    }
    if (k === "AND" && Array.isArray(v)) {
      if (!v.every((sub) => matchesWhere(row, sub as WhereFilter))) return false;
      continue;
    }
    if (!matchesCondition(row[k], v)) return false;
  }
  return true;
}

type OrderSpec = Record<string, "asc" | "desc">;

function sortRows<T extends Record<string, unknown>>(rows: T[], orderBy?: OrderSpec | OrderSpec[]): T[] {
  if (!orderBy) return rows;
  const specs = Array.isArray(orderBy) ? orderBy : [orderBy];
  return [...rows].sort((a, b) => {
    for (const spec of specs) {
      for (const [field, dir] of Object.entries(spec)) {
        const av = cmpVal(a[field]);
        const bv = cmpVal(b[field]);
        if (av === bv) continue;
        if (av === null) return dir === "asc" ? -1 : 1;
        if (bv === null) return dir === "asc" ? 1 : -1;
        const diff = av < bv ? -1 : 1;
        return dir === "asc" ? diff : -diff;
      }
    }
    return 0;
  });
}

function cloneRow<T>(row: T): T {
  const out = { ...row } as Record<string, unknown>;
  for (const [k, v] of Object.entries(out)) {
    if (v instanceof Date) out[k] = new Date(v.getTime());
  }
  return out as T;
}

function applySelect<T extends Record<string, unknown>>(row: T, select?: Record<string, boolean>): T {
  if (!select) return cloneRow(row);
  const out: Record<string, unknown> = {};
  for (const [k, on] of Object.entries(select)) {
    if (on) {
      const v = row[k];
      out[k] = v instanceof Date ? new Date(v.getTime()) : v;
    }
  }
  return out as T;
}

function applyDefaults(table: TableName, data: Record<string, unknown>, id: number): Record<string, unknown> {
  const now = new Date();
  switch (table) {
    case "profile":
      return {
        id,
        name: "",
        avatar: "🙂",
        nativeLanguage: null,
        targetLanguage: "en",
        cefrLevel: "A2",
        levelProgress: 0,
        dailyGoalMinutes: 30,
        learningGoal: "general",
        requestRetention: 0.9,
        streakDays: 0,
        lastStudyDate: null,
        placementDone: false,
        placementAt: null,
        placementResult: null,
        lastUsedAt: now,
        createdAt: now,
        updatedAt: now,
        ...data,
      };
    case "studySession":
      return {
        id,
        minutes: 0,
        completed: false,
        createdAt: now,
        ...data,
      };
    case "mistake":
      return {
        id,
        flaggedWrong: false,
        conversationId: null,
        aiCallId: null,
        createdAt: now,
        ...data,
      };
    case "card":
      return {
        id,
        example: "",
        exampleTr: null,
        emoji: null,
        due: now,
        stability: 0,
        difficulty: 0,
        elapsedDays: 0,
        scheduledDays: 0,
        learningSteps: 0,
        reps: 0,
        lapses: 0,
        state: 0,
        lastReview: null,
        firstReviewedAt: null,
        createdAt: now,
        ...data,
      };
    case "conversation":
      return {
        id,
        messages: "[]",
        score: null,
        feedbackSummary: null,
        createdAt: now,
        updatedAt: now,
        ...data,
      };
    case "lesson":
      return {
        id,
        score: null,
        aiCallId: null,
        createdAt: now,
        ...data,
      };
    case "reading":
      return {
        id,
        score: null,
        aiCallId: null,
        createdAt: now,
        ...data,
      };
    case "aiCall":
      return {
        id,
        system: "",
        history: "[]",
        output: null,
        error: null,
        createdAt: now,
        ...data,
      };
    case "aiLabel":
      return {
        id,
        corrected: null,
        createdAt: now,
        updatedAt: now,
        ...data,
      };
  }
}

function applyUpdatePatch(table: TableName, row: Record<string, unknown>, data: Record<string, unknown>) {
  const next = { ...row };
  for (const [k, v] of Object.entries(data)) {
    if (v === undefined) continue;
    if (v && typeof v === "object" && !(v instanceof Date) && "increment" in v) {
      next[k] = Number(next[k] ?? 0) + Number((v as { increment: number }).increment);
    } else {
      next[k] = v;
    }
  }
  if (table === "profile" || table === "conversation" || table === "aiLabel") {
    next.updatedAt = new Date();
  }
  return next;
}

function applyInclude(table: TableName, row: Record<string, unknown>, include?: Record<string, unknown>) {
  if (!include) return row;
  const out = { ...row };
  if (table === "profile" && include._count && typeof include._count === "object") {
    const pid = Number(row.id);
    out._count = {
      cards: state.tables.card.filter((c) => c.profileId === pid).length,
      lessons: state.tables.lesson.filter((l) => l.profileId === pid).length,
      conversations: state.tables.conversation.filter((c) => c.profileId === pid).length,
    };
  }
  return out;
}

type WithProfileCount<T> = T & { _count: { cards: number; lessons: number; conversations: number } };

function makeModel<K extends TableName>(name: K) {
  type Row = TableMap[K];
  const rows = () => state.tables[name] as unknown as Record<string, unknown>[];

  return {
    async findUnique(args: {
      where: WhereFilter;
      select?: Record<string, boolean>;
      include?: Record<string, unknown>;
    }): Promise<Row | null> {
      await initDb();
      const found = rows().find((r) => matchesWhere(r, args.where));
      if (!found) return null;
      const withInc = applyInclude(name, found, args.include);
      return applySelect(withInc, args.select) as unknown as Row;
    },

    async findUniqueOrThrow(args: {
      where: WhereFilter;
      select?: Record<string, boolean>;
      include?: Record<string, unknown>;
    }): Promise<Row> {
      const found = await this.findUnique(args);
      if (!found) throw new PrismaClientKnownRequestError(`Record not found in ${name}`, "P2025");
      return found;
    },

    async findFirst(
      args: { where?: WhereFilter; orderBy?: OrderSpec | OrderSpec[]; select?: Record<string, boolean> } = {},
    ): Promise<Row | null> {
      await initDb();
      const filtered = rows().filter((r) => matchesWhere(r, args.where));
      const sorted = sortRows(filtered, args.orderBy);
      if (!sorted.length) return null;
      return applySelect(sorted[0], args.select) as unknown as Row;
    },

    async findMany(
      args: {
        where?: WhereFilter;
        orderBy?: OrderSpec | OrderSpec[];
        take?: number;
        select?: Record<string, boolean>;
        include?: Record<string, unknown>;
      } = {},
    ): Promise<WithProfileCount<Row>[]> {
      await initDb();
      const filtered = rows().filter((r) => matchesWhere(r, args.where));
      let sorted = sortRows(filtered, args.orderBy);
      if (typeof args.take === "number") sorted = sorted.slice(0, args.take);
      return sorted.map((r) => applySelect(applyInclude(name, r, args.include), args.select)) as unknown as WithProfileCount<Row>[];
    },

    async create(args: { data: Record<string, unknown>; select?: Record<string, boolean> }): Promise<Row> {
      await initDb();
      const id = state.nextIds[name]++;
      const created = applyDefaults(name, args.data, id);
      rows().push(created);
      if (name === "aiCall") pruneAiCalls();
      persist();
      return applySelect(created, args.select) as unknown as Row;
    },

    async createMany(args: { data: Record<string, unknown>[] }): Promise<{ count: number }> {
      await initDb();
      for (const item of args.data) {
        const id = state.nextIds[name]++;
        rows().push(applyDefaults(name, item, id));
      }
      if (args.data.length) persist();
      return { count: args.data.length };
    },

    async update(args: {
      where: WhereFilter;
      data: Record<string, unknown>;
      select?: Record<string, boolean>;
    }): Promise<Row> {
      await initDb();
      const list = rows();
      const idx = list.findIndex((r) => matchesWhere(r, args.where));
      if (idx < 0) throw new PrismaClientKnownRequestError(`Record not found in ${name}`, "P2025");
      list[idx] = applyUpdatePatch(name, list[idx], args.data);
      persist();
      return applySelect(list[idx], args.select) as unknown as Row;
    },

    async updateMany(args: { where?: WhereFilter; data: Record<string, unknown> }): Promise<{ count: number }> {
      await initDb();
      const list = rows();
      let count = 0;
      for (let i = 0; i < list.length; i++) {
        if (matchesWhere(list[i], args.where)) {
          list[i] = applyUpdatePatch(name, list[i], args.data);
          count++;
        }
      }
      if (count) persist();
      return { count };
    },

    async upsert(args: {
      where: WhereFilter;
      create: Record<string, unknown>;
      update: Record<string, unknown>;
    }): Promise<Row> {
      await initDb();
      const list = rows();
      const idx = list.findIndex((r) => matchesWhere(r, args.where));
      if (idx >= 0) {
        list[idx] = applyUpdatePatch(name, list[idx], args.update);
        persist();
        return cloneRow(list[idx]) as unknown as Row;
      }
      return this.create({ data: args.create });
    },

    async delete(args: { where: WhereFilter }): Promise<Row> {
      await initDb();
      const list = rows();
      const idx = list.findIndex((r) => matchesWhere(r, args.where));
      if (idx < 0) throw new PrismaClientKnownRequestError(`Record not found in ${name}`, "P2025");
      const [removed] = list.splice(idx, 1);
      if (name === "profile") {
        const pid = Number(removed.id);
        state.tables.studySession = state.tables.studySession.filter((r) => r.profileId !== pid);
        state.tables.mistake = state.tables.mistake.filter((r) => r.profileId !== pid);
        state.tables.card = state.tables.card.filter((r) => r.profileId !== pid);
        state.tables.conversation = state.tables.conversation.filter((r) => r.profileId !== pid);
        state.tables.lesson = state.tables.lesson.filter((r) => r.profileId !== pid);
        state.tables.reading = state.tables.reading.filter((r) => r.profileId !== pid);
      } else if (name === "aiCall") {
        const cid = Number(removed.id);
        state.tables.aiLabel = state.tables.aiLabel.filter((r) => r.callId !== cid);
      }
      persist();
      return cloneRow(removed) as unknown as Row;
    },

    async deleteMany(args: { where?: WhereFilter } = {}): Promise<{ count: number }> {
      await initDb();
      const list = rows();
      const before = list.length;
      const kept = list.filter((r) => !matchesWhere(r, args.where));
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (state.tables as any)[name] = kept;
      const count = before - kept.length;
      if (count) persist();
      return { count };
    },

    async count(args: { where?: WhereFilter } = {}): Promise<number> {
      await initDb();
      return rows().filter((r) => matchesWhere(r, args.where)).length;
    },

    async groupBy<F extends keyof Row & string>(args: {
      by: F[];
      where?: WhereFilter;
      _count?: { _all?: boolean };
      orderBy?: Record<string, Record<string, "asc" | "desc">>;
      take?: number;
    }): Promise<Array<Pick<Row, F> & { _count: { _all: number } }>> {
      await initDb();
      const filtered = rows().filter((r) => matchesWhere(r, args.where));
      const field = args.by[0];
      const groups = new Map<unknown, number>();
      for (const r of filtered) {
        const key = r[field];
        groups.set(key, (groups.get(key) ?? 0) + 1);
      }
      let out = [...groups.entries()].map(([val, count]) => ({
        [field]: val,
        _count: { _all: count },
      }));
      if (args.orderBy?._count) {
        const dir = Object.values(args.orderBy._count)[0] === "asc" ? 1 : -1;
        out = out.sort((a, b) => (a._count._all - b._count._all) * dir);
      }
      if (typeof args.take === "number") out = out.slice(0, args.take);
      return out as unknown as Array<Pick<Row, F> & { _count: { _all: number } }>;
    },
  };
}

const models = {
  profile: makeModel("profile"),
  studySession: makeModel("studySession"),
  mistake: makeModel("mistake"),
  card: makeModel("card"),
  conversation: makeModel("conversation"),
  lesson: makeModel("lesson"),
  reading: makeModel("reading"),
  aiCall: makeModel("aiCall"),
  aiLabel: makeModel("aiLabel"),
};

type DbModels = typeof models;

export const db = {
  ...models,
  async $transaction<T>(arg: ((tx: DbModels) => Promise<T>) | Promise<unknown>[]): Promise<T> {
    await initDb();
    if (typeof arg === "function") return arg(models);
    return (await Promise.all(arg)) as unknown as T;
  },
};
