const STORAGE_KEY = "2jolab-run:gps-enabled";

/** GPS distance is on unless the runner turned it off. */
export function loadGpsEnabled(storage?: Storage): boolean {
  try {
    const source = storage ?? (typeof localStorage === "undefined" ? undefined : localStorage);
    return source?.getItem(STORAGE_KEY) !== "off";
  } catch {
    return true;
  }
}

export function saveGpsEnabled(enabled: boolean, storage?: Storage): void {
  try {
    const source = storage ?? (typeof localStorage === "undefined" ? undefined : localStorage);
    source?.setItem(STORAGE_KEY, enabled ? "on" : "off");
  } catch {
    // Settings are a convenience; losing one is fine.
  }
}
