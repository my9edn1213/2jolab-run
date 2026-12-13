const STORAGE_KEY = "2jolab-run:wake-lock";

/** Keeping the screen on during a session is on unless the runner turned it off. */
export function loadWakeLockEnabled(storage?: Storage): boolean {
  try {
    const source = storage ?? (typeof localStorage === "undefined" ? undefined : localStorage);
    return source?.getItem(STORAGE_KEY) !== "off";
  } catch {
    return true;
  }
}

export function saveWakeLockEnabled(enabled: boolean, storage?: Storage): void {
  try {
    const source = storage ?? (typeof localStorage === "undefined" ? undefined : localStorage);
    source?.setItem(STORAGE_KEY, enabled ? "on" : "off");
  } catch {
    // A setting is a convenience; losing one is fine.
  }
}
