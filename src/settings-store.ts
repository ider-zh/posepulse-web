import { defaults, type Settings } from "./engine";
export const SETTINGS_KEY = "posepulse-settings-v1";
export const CAMERA_INTENT_KEY = "posepulse-camera-session-v1";
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const numberRanges = {
  range: [0, 0.2],
  overlapThreshold: [1, 60],
  faceHoldMs: [0, 1500],
  resultMaxAgeMs: [500, 3000],
  sampleMs: [100, 1000],
} as const;
const record = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);
// A negative-only history guard protects Stop even if an existing session key cannot be removed.
const STOP_GUARD = "posepulseCameraStoppedV1";
function suppressed() {
  try {
    return record(history.state) && history.state[STOP_GUARD] === true;
  } catch {
    return false;
  }
}
function suppress(value: boolean) {
  try {
    const old: unknown = history.state;
    if (old !== null && !record(old)) return;
    const next = { ...(old ?? {}) };
    if (value) Object.assign(next, { [STOP_GUARD]: true });
    else delete (next as Record<string, unknown>)[STOP_GUARD];
    history.replaceState(next, "");
  } catch {
    /* History may also be unavailable in restricted browsers. */
  }
}
export function validateSettings(input: unknown): Settings {
  const result = { ...defaults };
  if (!record(input)) return result;
  for (const key of Object.keys(defaults) as (keyof Settings)[]) {
    const value = input[key];
    if (typeof defaults[key] === "boolean" && typeof value === "boolean")
      Object.assign(result, { [key]: value });
    else if (key === "faceBackend" && (value === "worker" || value === "main"))
      result.faceBackend = value;
    else if (
      key in numberRanges &&
      typeof value === "number" &&
      Number.isFinite(value)
    ) {
      const [min, max] = numberRanges[key as keyof typeof numberRanges];
      if (value >= min && value <= max) Object.assign(result, { [key]: value });
    }
  }
  // Retire platform/debug overrides while preserving effective face visibility and content choices.
  if(input.faceVerification===true)result.faceOverlay=true;
  result.faceVerification=false;result.faceBackend='worker';result.phone=false;
  return result;
}
export function loadSettings(store?: Store): Settings {
  try {
    const value: unknown = JSON.parse(
      (store ?? localStorage).getItem(SETTINGS_KEY) ?? "null",
    );
    if (!record(value)) return { ...defaults };
    if (value.version === 1) return validateSettings(value.settings);
    // Migrate a legacy unversioned flat settings object; future versions are not interpreted.
    return value.version === undefined
      ? validateSettings(value)
      : { ...defaults };
  } catch {
    return { ...defaults };
  }
}
export function saveSettings(settings: Settings, store?: Store) {
  try {
    (store ?? localStorage).setItem(
      SETTINGS_KEY,
      JSON.stringify({ version: 1, settings: validateSettings(settings) }),
    );
    return true;
  } catch {
    return false;
  }
}
export function rememberCameraRunning(store?: Store) {
  try {
    (store ?? sessionStorage).setItem(
      CAMERA_INTENT_KEY,
      JSON.stringify({ version: 1, running: true }),
    );
    suppress(false);
    return true;
  } catch {
    return false;
  }
}
export function forgetCameraRunning(store?: Store) {
  suppress(true);
  try {
    (store ?? sessionStorage).removeItem(CAMERA_INTENT_KEY);
  } catch {
    /* Optional persistence must not block Stop. */
  }
}
export function takeReloadIntent(
  navigationType: string,
  store?: Store,
): boolean {
  const blocked = suppressed();
  suppress(true);
  try {
    const target = store ?? sessionStorage;
    const value: unknown = JSON.parse(
      target.getItem(CAMERA_INTENT_KEY) ?? "null",
    );
    target.removeItem(CAMERA_INTENT_KEY);
    return (
      !blocked &&
      navigationType === "reload" &&
      record(value) &&
      value.version === 1 &&
      value.running === true
    );
  } catch {
    forgetCameraRunning(store);
    return false;
  }
}
export function navigationType() {
  try {
    const current = (
      performance.getEntriesByType("navigation")[0] as
        PerformanceNavigationTiming | undefined
    )?.type;
    if (current) return current;
    const legacy = (
      performance as Performance & { navigation?: { type: number } }
    ).navigation?.type;
    return legacy === 1 ? "reload" : legacy === 0 ? "navigate" : "unknown";
  } catch {
    return "unknown";
  }
}
export async function cameraPermission(): Promise<PermissionStatus | null> {
  try {
    return await navigator.permissions.query({
      name: "camera" as PermissionName,
    });
  } catch {
    return null;
  }
}
