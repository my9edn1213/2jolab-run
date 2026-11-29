import type { LearnerProgress, LearningSession } from "../domain/types";

const DB_NAME = "2jolab-run";
const DB_VERSION = 1;
const SESSIONS = "sessions";
const PROGRESS = "progress";

export interface SessionRepository {
  save(session: LearningSession): Promise<void>;
  getById(id: string): Promise<LearningSession | null>;
  listByContent(contentId: string): Promise<LearningSession[]>;
  getActive(): Promise<LearningSession | null>;
}

export interface ProgressRepository {
  get(contentId: string): Promise<LearnerProgress | null>;
  save(progress: LearnerProgress): Promise<void>;
}

function assertSessionInvariants(session: LearningSession): void {
  const unique = new Set(session.heardQuestionIds).size;
  if (session.listenedCount !== unique) {
    throw new Error(
      `listenedCount (${session.listenedCount}) must equal unique heardQuestionIds (${unique})`,
    );
  }
  if (session.listenedCount < 0) {
    throw new Error("listenedCount must be >= 0");
  }
}

function openDb(factory: IDBFactory = indexedDB): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = factory.open(DB_NAME, DB_VERSION);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB open failed"));
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(SESSIONS)) {
        const store = db.createObjectStore(SESSIONS, { keyPath: "id" });
        store.createIndex("by-startedAt", "startedAt", { unique: false });
        store.createIndex("by-contentId", "contentId", { unique: false });
      }
      if (!db.objectStoreNames.contains(PROGRESS)) {
        db.createObjectStore(PROGRESS, { keyPath: "contentId" });
      }
    };
    req.onsuccess = () => resolve(req.result);
  });
}

function reqToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB request failed"));
  });
}

export function createSessionRepository(
  factory: IDBFactory = indexedDB,
): SessionRepository {
  return {
    async save(session) {
      assertSessionInvariants(session);
      const db = await openDb(factory);
      try {
        const tx = db.transaction(SESSIONS, "readwrite");
        await reqToPromise(tx.objectStore(SESSIONS).put(session));
      } finally {
        db.close();
      }
    },
    async getById(id) {
      const db = await openDb(factory);
      try {
        const tx = db.transaction(SESSIONS, "readonly");
        const result = await reqToPromise(
          tx.objectStore(SESSIONS).get(id),
        );
        return (result as LearningSession | undefined) ?? null;
      } finally {
        db.close();
      }
    },
    async listByContent(contentId) {
      const db = await openDb(factory);
      try {
        const tx = db.transaction(SESSIONS, "readonly");
        const index = tx.objectStore(SESSIONS).index("by-contentId");
        const rows = await reqToPromise(index.getAll(contentId));
        const sessions = rows as LearningSession[];
        // startedAt ascending
        return sessions.sort((a, b) => a.startedAt.localeCompare(b.startedAt));
      } finally {
        db.close();
      }
    },
    async getActive() {
      const db = await openDb(factory);
      try {
        const tx = db.transaction(SESSIONS, "readonly");
        const rows = await reqToPromise(tx.objectStore(SESSIONS).getAll());
        const actives = (rows as LearningSession[])
          .filter((s) => s.status === "active")
          .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
        return actives[0] ?? null;
      } finally {
        db.close();
      }
    },
  };
}

export function createProgressRepository(
  factory: IDBFactory = indexedDB,
): ProgressRepository {
  return {
    async get(contentId) {
      const db = await openDb(factory);
      try {
        const tx = db.transaction(PROGRESS, "readonly");
        const result = await reqToPromise(
          tx.objectStore(PROGRESS).get(contentId),
        );
        return (result as LearnerProgress | undefined) ?? null;
      } finally {
        db.close();
      }
    },
    async save(progress) {
      const unique = new Set(progress.completedQuestionIds);
      if (unique.size !== progress.completedQuestionIds.length) {
        throw new Error("completedQuestionIds must not contain duplicates");
      }
      const db = await openDb(factory);
      try {
        const tx = db.transaction(PROGRESS, "readwrite");
        await reqToPromise(tx.objectStore(PROGRESS).put(progress));
      } finally {
        db.close();
      }
    },
  };
}

/** In-memory repositories for contract tests (no IndexedDB). */
export function createMemorySessionRepository(
  initial: LearningSession[] = [],
): SessionRepository {
  const map = new Map<string, LearningSession>(
    initial.map((s) => [s.id, structuredClone(s)]),
  );
  return {
    async save(session) {
      assertSessionInvariants(session);
      map.set(session.id, structuredClone(session));
    },
    async getById(id) {
      const s = map.get(id);
      return s ? structuredClone(s) : null;
    },
    async listByContent(contentId) {
      return [...map.values()]
        .filter((s) => s.contentId === contentId)
        .sort((a, b) => a.startedAt.localeCompare(b.startedAt))
        .map((s) => structuredClone(s));
    },
    async getActive() {
      const actives = [...map.values()]
        .filter((s) => s.status === "active")
        .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
      return actives[0] ? structuredClone(actives[0]) : null;
    },
  };
}

export function createMemoryProgressRepository(
  initial: LearnerProgress[] = [],
): ProgressRepository {
  const map = new Map<string, LearnerProgress>(
    initial.map((p) => [p.contentId, structuredClone(p)]),
  );
  return {
    async get(contentId) {
      const p = map.get(contentId);
      return p ? structuredClone(p) : null;
    },
    async save(progress) {
      const unique = new Set(progress.completedQuestionIds);
      if (unique.size !== progress.completedQuestionIds.length) {
        throw new Error("completedQuestionIds must not contain duplicates");
      }
      map.set(progress.contentId, structuredClone(progress));
    },
  };
}
