import { describe, expect, it } from "vitest";
import { areaPercentage, measureOcclusion, overlapEvent } from "./occlusion";
import { defaults, Engine, type Evidence } from "./engine";
import { modelRequirements } from "./model-requirements";
const square = (x: number, y: number, w: number, h: number) => [
  { x, y },
  { x: x + w, y },
  { x: x + w, y: y + h },
  { x, y: y + h },
];
const face = square(0.2, 0.2, 0.6, 0.6),
  half = square(0.2, 0.2, 0.3, 0.6);
const input = {
  faces: [face],
  hands: [half],
  people: 1,
  captured: 1000,
  faceHoldMs: 900,
  padding: 0,
};
describe("approximate hand-to-face area", () => {
  it("measures known half coverage and unions hands without double counting", () => {
    expect(areaPercentage(face, [half], 0)).toBe(50);
    expect(areaPercentage(face, [half, half], 0)).toBe(50);
    expect(areaPercentage(face, [face], 0)).toBe(100);
  });
  it("returns real zero for no hands or a non-overlapping hand", () => {
    expect(measureOcclusion({ ...input, hands: [] }).value.percent).toBe(0);
    expect(
      measureOcclusion({ ...input, hands: [square(0, 0, 0.1, 0.1)] }).value
        .percent,
    ).toBe(0);
  });
  it("does not gate a valid same-frame face by person detector false negatives", () => {
    expect(measureOcclusion({ ...input, people: 0 }).value.percent).toBe(50);
    expect(measureOcclusion({ ...input, people: null }).value.percent).toBe(50);
  });
  it("shows unknown for missing, disabled, multiple or invalid face evidence", () => {
    for (const patch of [
      { faces: [] },
      { faces: null },
      { hands: null },
      { hands: [[]] },
      { faces: [face, face] },
      { people: 2 },
      { faces: [[{ x: 0.5, y: 0.5 }]] },
    ])
      expect(measureOcclusion({ ...input, ...patch }).value.percent).toBeNull();
  });
  it("uses a recent face briefly only with current hands and rejects expiry or interruption", () => {
    const recent = measureOcclusion(input).recent;
    const held = measureOcclusion({
      ...input,
      faces: [],
      recent,
      captured: 1500,
    });
    expect(held.value.percent).toBe(50);
    expect(held.value.faceSource).toBe("recent");
    expect(held.value.faceAgeMs).toBe(500);
    expect(
      measureOcclusion({ ...input, faces: [], recent, captured: 2000 }).value
        .percent,
    ).toBeNull();
    expect(
      measureOcclusion({
        ...input,
        faces: [],
        recent,
        hands: [],
        captured: 1500,
      }).value.percent,
    ).toBeNull();
    expect(
      measureOcclusion({ ...input, faces: [], captured: 1500 }).value.percent,
    ).toBeNull();
    expect(
      measureOcclusion({ ...input, faces: [], recent, captured: 900 }).value
        .percent,
    ).toBeNull();
  });
  it("keeps measurement independent of notification/event threshold", () => {
    const measured = measureOcclusion(input).value;
    expect(overlapEvent(measured, 60)).toBe(false);
    expect(measured.percent).toBe(50);
    expect(overlapEvent(measured, 10)).toBe(true);
    expect(measured.percent).toBe(50);
    expect(
      overlapEvent(measureOcclusion({ ...input, faces: [] }).value, 10),
    ).toBeNull();
  });
  it("keeps ratio events independent from an unused person model and clears on unknown", () => {
    const engine = new Engine();
    const e: Evidence = {
      people: null,
      noface: null,
      overlap: true,
      phone: null,
      drinkNear: null,
      vessel: false,
    };
    engine.update(e, 0, defaults);
    engine.update(e, 800, defaults);
    expect(engine.states.overlap.count).toBe(1);
    engine.update({ ...e, overlap: null }, 900, defaults);
    expect(engine.states.overlap.active).toBe(false);
  });
});
describe("independent model activation", () => {
  const off = {
    ...defaults,
    count: false,
    empty: false,
    noface: false,
    ratio: false,
    overlap: false,
    phone: false,
    drink: false,
  };
  it("loads only pose for pose-only overlays", () =>
    expect(modelRequirements({ ...off, poseOverlay: true })).toEqual({
      objects: false,
      face: false,
      hands: false,
      pose: true,
    }));
  it("loads only hands for hands-only overlays", () =>
    expect(modelRequirements({ ...off, handsOverlay: true })).toEqual({
      objects: false,
      face: false,
      hands: true,
      pose: false,
    }));
  it("loads only face for face-only overlays", () =>
    expect(modelRequirements({ ...off, faceOverlay: true })).toEqual({
      objects: false,
      face: true,
      hands: false,
      pose: false,
    }));
  it("measures ratio with event monitoring switched off", () =>
    expect(modelRequirements({ ...off, ratio: true })).toEqual({
      objects: false,
      face: true,
      hands: true,
      pose: false,
    }));
});
