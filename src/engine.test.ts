import { describe, expect, it } from "vitest";
import { Engine, defaults, type Evidence } from "./engine";
const config = { ...defaults, phone: true, drink: true, noface: true };
const frame = (override: Partial<Evidence> = {}): Evidence => ({
  people: 1,
  noface: false,
  overlap: false,
  phone: false,
  drinkNear: false,
  vessel: true,
  ...override,
});
describe("bounded observation replay", () => {
  it("does not count initial empty, but counts a debounced exit and duration", () => {
    const e = new Engine();
    e.update(frame({ people: 0 }), 0, config);
    e.update(frame({ people: 0 }), 1000, config);
    expect(e.states.empty.count).toBe(0);
    e.update(frame(), 1200, config);
    e.update(frame({ people: 0 }), 1500, config);
    e.update(frame({ people: 0 }), 2300, config);
    e.update(frame({ people: 0 }), 2800, config);
    expect(e.states.empty.count).toBe(1);
    expect(e.states.empty.total).toBe(500);
    expect(e.states.empty.current).toBe(500);
  });
  it("debounces short gestures, requires stable release, and separates episodes", () => {
    const e = new Engine();
    const on = frame({ overlap: true });
    e.update(on, 0, config);
    e.update(frame(), 300, config);
    e.update(on, 500, config);
    expect(e.update(on, 1300, config)).toHaveLength(1);
    e.update(frame(), 1500, config);
    e.update(on, 1700, config);
    expect(e.states.overlap.count).toBe(1);
    e.update(frame(), 1800, config);
    e.update(frame(), 2500, config);
    e.update(on, 2600, config);
    e.update(on, 3400, config);
    expect(e.states.overlap.count).toBe(2);
  });
  it("does not accrue time across missing evidence or stale gaps", () => {
    const e = new Engine();
    const on = frame({ overlap: true });
    e.update(on, 0, config);
    e.update(on, 800, config);
    e.update(on, 1100, config);
    expect(e.states.overlap.total).toBe(300);
    e.update(frame({ people: null, overlap: null }), 1400, config);
    e.update(on, 1800, config);
    expect(e.states.overlap.total).toBe(300);
    e.update(on, 5000, config);
    expect(e.states.overlap.total).toBe(300);
    expect(e.states.overlap.active).toBe(false);
  });
  it("counts drinking only after visible approach, dwell and withdrawal", () => {
    const e = new Engine();
    const near = frame({ drinkNear: true });
    e.update(near, 0, config);
    e.update(near, 1100, config);
    e.update(frame(), 1300, config);
    expect(e.states.drink.count).toBe(0);
    e.update(near, 1500, config);
    e.update(near, 2600, config);
    expect(e.states.drink.count).toBe(0);
    e.update(frame(), 2800, config);
    expect(e.states.drink.count).toBe(0);
    const events = e.update(frame(), 3500, config);
    expect(events.some((v) => v.kind === "drink")).toBe(true);
    expect(e.states.drink.count).toBe(1);
    e.update(frame(), 3700, config);
    expect(e.states.drink.count).toBe(1);
  });
  it("cancels drink cycle on vessel loss, unknown, or multiple people", () => {
    for (const lost of [
      frame({ vessel: false, drinkNear: null }),
      frame({ people: 2, drinkNear: true }),
      frame({ people: null, drinkNear: null }),
    ]) {
      const e = new Engine();
      e.update(frame(), 0, config);
      e.update(frame({ drinkNear: true }), 300, config);
      e.update(frame({ drinkNear: true }), 1400, config);
      e.update(lost, 1600, config);
      e.update(frame(), 1800, config);
      expect(e.states.drink.count).toBe(0);
    }
  });
  it("does not complete a drink on a single withdrawal glitch", () => {
    const e = new Engine();
    const near = frame({ drinkNear: true });
    e.update(frame(), 0, config);
    e.update(near, 300, config);
    e.update(near, 1400, config);
    e.update(frame(), 1600, config);
    e.update(near, 1800, config);
    expect(e.states.drink.count).toBe(0);
    e.update(frame(), 2000, config);
    e.update(frame(), 2700, config);
    expect(e.states.drink.count).toBe(1);
  });
  it("resets candidates when explicitly interrupted and respects nested settings", () => {
    const e = new Engine();
    e.update(frame({ noface: true }), 0, config);
    e.update(frame({ noface: true }), 900, { ...config, empty: false });
    expect(e.states.noface.count).toBe(0);
    e.update(frame({ overlap: true }), 1000, config);
    e.resetTracking();
    e.update(frame({ overlap: true }), 2000, config);
    expect(e.states.overlap.count).toBe(0);
  });
});
