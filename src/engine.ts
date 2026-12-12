import type { SnapshotStatus } from "./event-snapshots";
import type {DrinkInfo} from './drink-evidence';
import { gestureLabels, type Gesture } from "./gestures";
export const labels = {
  empty: "画面无人",
  noface: "有人但未检测到脸",
  overlap: "手脸近似重叠",
  phone: "疑似看手机",
  drink: "估计饮水",
  ...gestureLabels,
};
export type Kind = "empty" | "noface" | "overlap" | "phone" | "drink";
export type Settings = {
  gestureRecognition: boolean;
  count: boolean;
  empty: boolean;
  noface: boolean;
  overlap: boolean;
  phone: boolean;
  drink: boolean;
  range: number;
  faceOverlay: boolean;
  faceMesh: boolean;
  multiFace: boolean;
  faceVerification: boolean;
  faceBackend: "worker" | "main";
  poseOverlay: boolean;
  handsOverlay: boolean;
  ratio: boolean;
  overlapThreshold: number;
  faceHoldMs: number;
  resultMaxAgeMs: number;
  sampleMs: number;
};
export const defaults: Settings = {
  gestureRecognition: false,
  count: true,
  empty: true,
  noface: false,
  overlap: true,
  phone: false,
  drink: false,
  range: 0,
  faceOverlay: false,
  faceMesh: true,
  multiFace: false,
  faceVerification: false,
  faceBackend: "worker",
  poseOverlay: false,
  handsOverlay: false,
  ratio: true,
  overlapThreshold: 5,
  faceHoldMs: 900,
  resultMaxAgeMs: 1800,
  sampleMs: 250,
};
export type Evidence = {
  people: number | null;
  noface: boolean | null;
  overlap: boolean | null;
  phone: boolean | null;
  drinkNear: boolean | null;
  vessel: boolean;
  drinkHeld?: boolean;
  drinkPerson?: boolean;
  drinkInfo?: DrinkInfo;
};
export type PulseEvent = {
  id: string;
  kind: Kind | Gesture;
  at: number;
  message: string;
  snapshot?: SnapshotStatus;
};
type Episode = {
  candidate: number | null;
  active: boolean;
  count: number;
  total: number;
  current: number;
  off: number | null;
};
const fresh = (): Episode => ({
  candidate: null,
  active: false,
  count: 0,
  total: 0,
  current: 0,
  off: null,
});
export class Engine {
  states = {
    empty: fresh(),
    noface: fresh(),
    overlap: fresh(),
    phone: fresh(),
    drink: fresh(),
  };
  seen = false;
  last: number | null = null;
  previous: Partial<Record<Kind, boolean | null>> = {};
  drinkPhase: "idle" | "away" | "near" | "dwell" | "withdrawal" = "idle";
  nearAt = 0;
  withdrawalAt = 0;
  drinkMissingAt: number | null = null;
  lastDrinkAt: number | null = null;
  resetTracking() {
    this.last = null;
    this.previous = {};
    this.seen = false;
    this.drinkPhase = "idle";
    this.drinkMissingAt = null;
    Object.values(this.states).forEach((s) => {
      s.active = false;
      s.candidate = null;
      s.off = null;
      s.current = 0;
    });
  }
  update(e: Evidence, now: number, config: Settings): PulseEvent[] {
    const events: PulseEvent[] = [];
    const elapsed = this.last === null ? 0 : now - this.last;
    if (elapsed > config.resultMaxAgeMs || elapsed < 0) this.resetTracking();
    if (e.people === null) this.seen = false;
    const dt =
      this.last === null ? 0 : Math.min(config.resultMaxAgeMs, elapsed);
    this.last = now;
    if (e.people !== null && e.people > 0) this.seen = true;
    const values: Record<Kind, boolean | null> = {
      empty: e.people === null ? null : this.seen && e.people === 0,
      noface: e.noface,
      overlap: e.overlap,
      phone: null,
      drink: e.drinkNear,
    };
    const emit = (kind: Kind) =>
      events.push({
        id: `${now}-${kind}`,
        kind,
        at: Date.now(),
        message: labels[kind],
      });
    for (const kind of ["empty", "noface", "overlap", "phone"] as Kind[]) {
      const s = this.states[kind];
      const enabled = kind !== "phone" && config[kind] && (kind !== "noface" || config.empty);
      const value = enabled ? values[kind] : null;
      // Time is accrued only between two consecutive positive, bounded-age observations.
      if (value === true && this.previous[kind] === true && s.active) {
        s.total += dt;
        s.current += dt;
      }
      if (value === null) {
        s.active = false;
        s.candidate = null;
        s.off = null;
        s.current = 0;
      } else if (value) {
        s.off = null;
        if (!s.active) {
          s.candidate ??= now;
          if (now - s.candidate >= 700) {
            s.active = true;
            s.count++;
            s.current = 0;
            emit(kind);
          }
        }
      } else {
        s.candidate = null;
        s.off ??= now;
        if (now - s.off >= 600) {
          s.active = false;
          s.current = 0;
        }
      }
      this.previous[kind] = value;
    }
    // A full cycle requires a visible vessel away, approach, dwell, then visible withdrawal.
    if (!config.drink || (e.people !== 1 && !e.drinkPerson) || (e.people !== null && e.people > 1)) {
      this.drinkPhase = "idle"; this.drinkMissingAt = null;
    } else if (!e.vessel || e.drinkNear === null || e.drinkHeld === false) {
      this.drinkMissingAt ??= now - dt;
      if (now - this.drinkMissingAt > Math.min(1600,config.resultMaxAgeMs)) this.drinkPhase = "idle";
    } else {
      if (this.drinkMissingAt !== null) {
        const gap = now - this.drinkMissingAt;
        if (gap > Math.min(1600,config.resultMaxAgeMs)) this.drinkPhase = "idle";
        // Missing frames never contribute dwell/withdrawal duration.
        this.nearAt += gap; this.withdrawalAt += gap;
        this.drinkMissingAt = null;
      }
      if (!e.drinkNear) {
      if (this.drinkPhase === "dwell") {
        this.drinkPhase = "withdrawal";
        this.withdrawalAt = now;
      } else if (this.drinkPhase === "withdrawal") {
        if (now - this.withdrawalAt >= 350) {
          this.states.drink.count++;
          this.lastDrinkAt = now;
          emit("drink");
          this.drinkPhase = "away";
        }
      } else this.drinkPhase = "away";
    } else if (this.drinkPhase === "away" || this.drinkPhase === "idle") {
      this.drinkPhase = "near";
      this.nearAt = now;
    } else if (this.drinkPhase === "near" && now - this.nearAt >= 600)
      this.drinkPhase = "dwell";
    else if (this.drinkPhase === "withdrawal") this.drinkPhase = "dwell";
    }
    return events;
  }
}
