import { describe, it, expect } from "vitest";
import { defaults } from "./engine";
import {
  SETTINGS_KEY,
  CAMERA_INTENT_KEY,
  loadSettings,
  saveSettings,
  validateSettings,
  rememberCameraRunning,
  forgetCameraRunning,
  takeReloadIntent,
} from "./settings-store";
function memory() {
  const values = new Map<string, string>();
  return {
    getItem: (k: string) => values.get(k) ?? null,
    setItem: (k: string, v: string) => {
      values.set(k, v);
    },
    removeItem: (k: string) => {
      values.delete(k);
    },
  };
}
describe("validated settings and tab-only camera intent", () => {
  it("restores all selected configuration while excluding unknown or sensitive fields", () => {
    const store = memory();
    const selected = {
      ...defaults,
      faceOverlay: true,
      poseOverlay: true,
      handsOverlay: true,
      faceMesh: false,
      multiFace: true,
      faceVerification: true,
      faceBackend: "main" as const,
      overlapThreshold: 37,
      sampleMs: 500,
    };
    expect(saveSettings(selected, store)).toBe(true);
    expect(loadSettings(store)).toEqual({...selected,faceVerification:false,faceBackend:'worker'});
    expect(validateSettings({faceVerification:true,faceBackend:'main',handsOverlay:true,overlapThreshold:17})).toEqual({...defaults,faceOverlay:true,handsOverlay:true,overlapThreshold:17});
    const clean = validateSettings({
      ...selected,
      permissions: "granted",
      landmarks: [[1]],
      running: true,
    });
    expect(clean).not.toHaveProperty("permissions");
    expect(clean).not.toHaveProperty("landmarks");
    expect(clean).not.toHaveProperty("running");
  });
  it("migrates valid legacy flat options and rejects corrupt fields and future versions", () => {
    const store = memory();
    store.setItem(
      SETTINGS_KEY,
      JSON.stringify({
        faceOverlay: true,
        faceBackend: "bad",
        range: 999,
        phone: "yes",
        sampleMs: 100,
      }),
    );
    expect(loadSettings(store)).toEqual({
      ...defaults,
      faceOverlay: true,
      sampleMs: 100,
    });
    store.setItem(SETTINGS_KEY, "{broken");
    expect(loadSettings(store)).toEqual(defaults);
    store.setItem(
      SETTINGS_KEY,
      JSON.stringify({ version: 99, settings: { faceOverlay: true } }),
    );
    expect(loadSettings(store)).toEqual(defaults);
  });
  it("consumes running intent only for a reload, clears copied fresh-tab intent and honors stop", () => {
    const store = memory();
    rememberCameraRunning(store);
    expect(takeReloadIntent("navigate", store)).toBe(false);
    expect(takeReloadIntent("reload", store)).toBe(false);
    rememberCameraRunning(store);
    expect(takeReloadIntent("reload", store)).toBe(true);
    expect(takeReloadIntent("reload", store)).toBe(false);
    rememberCameraRunning(store);
    forgetCameraRunning(store);
    expect(takeReloadIntent("reload", store)).toBe(false);
    expect(store.getItem(CAMERA_INTENT_KEY)).toBeNull();
  });
  it("keeps use functional when storage is blocked or malformed", () => {
    const blocked = {
      getItem: () => {
        throw Error("blocked");
      },
      setItem: () => {
        throw Error("blocked");
      },
      removeItem: () => {
        throw Error("blocked");
      },
    };
    expect(loadSettings(blocked)).toEqual(defaults);
    expect(saveSettings(defaults, blocked)).toBe(false);
    expect(rememberCameraRunning(blocked)).toBe(false);
    expect(takeReloadIntent("reload", blocked)).toBe(false);
    expect(() => forgetCameraRunning(blocked)).not.toThrow();
    const store = memory();
    store.setItem(CAMERA_INTENT_KEY, "not JSON");
    expect(takeReloadIntent("reload", store)).toBe(false);
  });
});
