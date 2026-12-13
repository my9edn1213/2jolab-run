import type { Choice, LearningContent, Question, QuestionPack } from "../domain/types";

const CHOICE_KEYS = ["A", "B", "C"] as const;

export class ContentLoadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ContentLoadError";
  }
}

/** Resolve a content asset path against the Vite base URL. */
export function withBase(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const base = import.meta.env.BASE_URL;
  return `${base}${path.replace(/^\//, "")}`;
}

function assertChoices(raw: unknown, index: number): Record<Choice, string> {
  if (!raw || typeof raw !== "object") {
    throw new ContentLoadError(`items[${index}].choices must be an object`);
  }
  const record = raw as Record<string, unknown>;
  const choices = {} as Record<Choice, string>;
  for (const key of CHOICE_KEYS) {
    const value = record[key];
    if (typeof value !== "string" || value.trim().length < 1) {
      throw new ContentLoadError(`items[${index}].choices.${key} must be a non-empty string`);
    }
    choices[key] = value;
  }
  return choices;
}

function assertQuestion(raw: unknown, index: number): Question {
  if (!raw || typeof raw !== "object") {
    throw new ContentLoadError(`items[${index}] must be an object`);
  }
  const q = raw as Record<string, unknown>;
  if (typeof q.id !== "string" || q.id.length < 1) {
    throw new ContentLoadError(`items[${index}].id must be a non-empty string`);
  }
  if (typeof q.order !== "number" || !Number.isInteger(q.order) || q.order < 0) {
    throw new ContentLoadError(`items[${index}].order must be a non-negative integer`);
  }
  if (typeof q.audioUrl !== "string" || q.audioUrl.length < 1) {
    throw new ContentLoadError(`items[${index}].audioUrl must be a non-empty string`);
  }
  if (typeof q.transcript !== "string" || q.transcript.length < 1) {
    throw new ContentLoadError(`items[${index}].transcript must be a non-empty string`);
  }
  if (q.correctChoice !== "A" && q.correctChoice !== "B" && q.correctChoice !== "C") {
    throw new ContentLoadError(`items[${index}].correctChoice must be A, B, or C`);
  }
  const question: Question = {
    id: q.id,
    order: q.order,
    audioUrl: withBase(q.audioUrl),
    transcript: q.transcript,
    choices: assertChoices(q.choices, index),
    correctChoice: q.correctChoice,
  };
  if (typeof q.promptLabel === "string") {
    question.promptLabel = q.promptLabel;
  }
  if (q.packId !== undefined) {
    if (typeof q.packId !== "string" || q.packId.length < 1) {
      throw new ContentLoadError(`items[${index}].packId must be a non-empty string`);
    }
    question.packId = q.packId;
  }
  return question;
}

function parsePacks(raw: unknown): QuestionPack[] {
  if (!Array.isArray(raw) || raw.length < 1) {
    throw new ContentLoadError("packs must be a non-empty array");
  }
  const seen = new Set<string>();
  return raw.map((entry, index) => {
    if (!entry || typeof entry !== "object") {
      throw new ContentLoadError(`packs[${index}] must be an object`);
    }
    const p = entry as Record<string, unknown>;
    if (typeof p.id !== "string" || p.id.length < 1 || p.id === "all") {
      throw new ContentLoadError(`packs[${index}].id must be a non-empty string other than "all"`);
    }
    if (seen.has(p.id)) throw new ContentLoadError(`duplicate pack id "${p.id}"`);
    seen.add(p.id);
    if (typeof p.title !== "string" || p.title.length < 1) {
      throw new ContentLoadError(`packs[${index}].title must be a non-empty string`);
    }
    const pack: QuestionPack = { id: p.id, title: p.title };
    if (typeof p.description === "string") pack.description = p.description;
    return pack;
  });
}

export function parseLearningContent(raw: unknown): LearningContent {
  if (!raw || typeof raw !== "object") {
    throw new ContentLoadError("manifest must be an object");
  }
  const m = raw as Record<string, unknown>;
  if (typeof m.id !== "string" || m.id.length < 1) {
    throw new ContentLoadError("id must be a non-empty string");
  }
  if (typeof m.title !== "string" || m.title.length < 1) {
    throw new ContentLoadError("title must be a non-empty string");
  }
  if (m.part !== "part2") {
    throw new ContentLoadError('part must be "part2"');
  }
  if (!Array.isArray(m.items) || m.items.length < 1) {
    throw new ContentLoadError("items must be a non-empty array");
  }
  const items = m.items.map(assertQuestion);
  const ids = new Set<string>();
  for (const item of items) {
    if (ids.has(item.id)) throw new ContentLoadError(`duplicate item id "${item.id}"`);
    ids.add(item.id);
  }
  const content: LearningContent = {
    id: m.id,
    title: m.title,
    part: "part2",
    items,
  };
  if (m.packs !== undefined) {
    const packs = parsePacks(m.packs);
    const packIds = new Set(packs.map((pack) => pack.id));
    for (const item of items) {
      if (item.packId === undefined) item.packId = packs[0]!.id;
      if (!packIds.has(item.packId)) {
        throw new ContentLoadError(`items "${item.id}" uses unknown pack "${item.packId}"`);
      }
    }
    content.packs = packs;
  }
  return content;
}

export async function loadLearningContent(
  url = `${import.meta.env.BASE_URL}content/part2-sample.json`,
): Promise<LearningContent> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new ContentLoadError(`Failed to fetch content: ${res.status}`);
  }
  const json: unknown = await res.json();
  return parseLearningContent(json);
}
