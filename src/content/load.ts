import type { LearningContent, Question } from "../domain/types";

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
  const question: Question = {
    id: q.id,
    order: q.order,
    audioUrl: withBase(q.audioUrl),
    transcript: q.transcript,
  };
  if (typeof q.promptLabel === "string") {
    question.promptLabel = q.promptLabel;
  }
  return question;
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
  return {
    id: m.id,
    title: m.title,
    part: "part2",
    items: m.items.map(assertQuestion),
  };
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
