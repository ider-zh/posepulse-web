// @vitest-environment jsdom
import { afterEach, describe, it, expect } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { defaults } from "./engine";
import {
  modelRequirements,
  faceVideoEnabled,
  enableFaceAndHands,
} from "./model-requirements";
import { LandmarkOverlay } from "./landmark-overlay";
import {
  overlaysFromObservation,
  field,
  type ObservationV1,
} from "./observation";
import { unknownOcclusion } from "./occlusion";
afterEach(cleanup);
describe("ordinary face and both-hand workflow", () => {
  it("enables face and hands together without requiring exclusive verification", () => {
    const s = {
      ...defaults,
      faceOverlay: true,
      handsOverlay: true,
      faceVerification: false,
    };
    expect(modelRequirements(s)).toEqual({
      objects: true,
      face: true,
      hands: true,
      pose: false,
    });
    expect(faceVideoEnabled(s)).toBe(true);
    expect(modelRequirements({ ...s, faceVerification: true })).toEqual({
      objects: false,
      face: true,
      hands: false,
      pose: false,
    });
  });
  it("exits diagnostic isolation without losing other selections or the compatibility backend", () => {
    const previous = {
      ...defaults,
      faceVerification: true,
      faceBackend: "main" as const,
      phone: true,
      poseOverlay: true,
      overlapThreshold: 27,
      multiFace: true,
    };
    const next = enableFaceAndHands(previous);
    expect(next).toEqual({
      ...previous,
      faceVerification: false,
      faceOverlay: true,
      faceMesh: true,
      handsOverlay: true,
      multiFace: false,
    });
    expect(modelRequirements(next).pose).toBe(true);
  });
  it("preserves explicit multiple-face IMAGE behavior while allowing hands independently", () => {
    const s = {
      ...defaults,
      multiFace: true,
      faceOverlay: true,
      handsOverlay: true,
    };
    expect(faceVideoEnabled(s)).toBe(false);
    expect(modelRequirements(s).hands).toBe(true);
    expect(faceVideoEnabled({ ...s, faceVerification: true })).toBe(true);
  });
  it("renders a normal observation as a mesh plus two separate skeletons, with independent switches", () => {
    const face = Array.from({ length: 478 }, (_, i) => ({
        x: 0.2 + (i % 20) * 0.02,
        y: 0.2 + Math.floor(i / 20) * 0.02,
      })),
      hand = Array.from({ length: 21 }, (_, i) => ({
        x: 0.1 + i * 0.02,
        y: 0.2 + i * 0.02,
      }));
    const o: ObservationV1 = {
      schema: "posepulse.observation",
      version: 1,
      coordinates: "normalized-unmirrored-top-left",
      frame: {
        capturedAtMs: 100,
        timeOriginMs: 0,
        width: 640,
        height: 960,
        epoch: 1,
        hiddenAtCapture: false,
      },
      validForMs: 1800,
      models: {
        face: field([face], "ready"),
        hands: field(
          [
            { landmarks: hand, side: "Left", score: 0.9 },
            { landmarks: hand, side: "Right", score: 0.9 },
          ],
          "ready",
        ),
        objects: field([], "ready"),
        pose: field([], "off"),
      },
      evidence: {
        people: 0,
        noface: null,
        overlap: false,
        phone: null,
        drinkNear: null,
        vessel: false,
      },
      occlusion: unknownOcclusion("fixture"),
    };
    const s = {
      ...defaults,
      faceVerification: false,
      faceOverlay: true,
      handsOverlay: true,
    };
    const data = overlaysFromObservation(o, s, 200);
    const view = render(
      <LandmarkOverlay data={data} face={true} pose={false} hands={true} />,
    );
    const svg = screen.getByRole("img");
    expect(svg.querySelectorAll('[data-feature="mesh"]')).toHaveLength(1);
    expect(svg.querySelectorAll('[data-feature="hand"]')).toHaveLength(2);
    expect(svg.querySelectorAll("circle")).toHaveLength(520);
    view.rerender(
      <LandmarkOverlay data={data} face={true} pose={false} hands={false} />,
    );
    expect(svg.querySelectorAll('[data-feature="hand"]')).toHaveLength(0);
    expect(svg.querySelectorAll('[data-feature="mesh"]')).toHaveLength(1);
    view.rerender(
      <LandmarkOverlay data={data} face={false} pose={false} hands={true} />,
    );
    expect(svg.querySelectorAll('[data-feature="hand"]')).toHaveLength(2);
    expect(svg.querySelectorAll('[data-feature="mesh"]')).toHaveLength(0);
  });
});
