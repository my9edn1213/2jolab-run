import { DEFAULT_AGE } from "./score";

export interface HeartSettings {
  age: number;
  hrMaxOverride: number | null;
  cuesEnabled: boolean;
}

const STORAGE_KEY = "2jolab-run:heart-settings";

export function defaultHeartSettings(): HeartSettings {
  return { age: DEFAULT_AGE, hrMaxOverride: null, cuesEnabled: true };
}

export function sanitizeHeartSettings(raw: unknown): HeartSettings {
  const base = defaultHeartSettings();
  if (!raw || typeof raw !== "object") return base;
  const record = raw as Record<string, unknown>;
  const age = Number(record.age);
  if (Number.isFinite(age)) base.age = Math.min(100, Math.max(10, Math.round(age)));
  const override = record.hrMaxOverride;
  if (typeof override === "number" && override >= 80 && override <= 230) {
    base.hrMaxOverride = Math.round(override);
  }
  if (typeof record.cuesEnabled === "boolean") base.cuesEnabled = record.cuesEnabled;
  return base;
}

export function loadHeartSettings(storage?: Storage): HeartSettings {
  try {
    const source = storage ?? (typeof localStorage === "undefined" ? undefined : localStorage);
    if (!source) return defaultHeartSettings();
    const text = source.getItem(STORAGE_KEY);
    if (!text) return defaultHeartSettings();
    return sanitizeHeartSettings(JSON.parse(text));
  } catch {
    return defaultHeartSettings();
  }
}

export function saveHeartSettings(settings: HeartSettings, storage?: Storage): void {
  const source = storage ?? (typeof localStorage === "undefined" ? undefined : localStorage);
  if (!source) return;
  source.setItem(STORAGE_KEY, JSON.stringify(sanitizeHeartSettings(settings)));
}
