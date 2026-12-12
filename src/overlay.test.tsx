// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { LandmarkOverlay } from "./landmark-overlay";
import { OcclusionPanel } from "./occlusion-panel";
import { defaults } from "./engine";
import { unknownOcclusion, type Analysis } from "./occlusion";
afterEach(cleanup);
describe("overlays and percentage at the UI boundary", () => {
  it("draws both official finger skeletons and keeps anatomical side labels readable under mirroring", () => {
    const points = Array.from({ length: 21 }, (_, i) => ({
      x: 0.1 + i * 0.02,
      y: 0.2 + i * 0.02,
      visibility: 0,
    }));
    render(
      <LandmarkOverlay
        data={{
          width: 640,
          height: 480,
          face: [],
          pose: [],
          hands: [
            { landmarks: points, side: "Left", score: 0.9 },
            { landmarks: points, side: "Right", score: 0.8 },
          ],
        }}
        face={false}
        pose={false}
        hands={true}
      />,
    );
    const svg = screen.getByRole("img");
    expect(svg.querySelectorAll('[data-feature="hand"]')).toHaveLength(2);
    expect(svg.querySelectorAll("circle")).toHaveLength(42);
    expect(
      screen.getByText("左手（模型）").parentElement?.getAttribute("transform"),
    ).toContain("scale(-1 1)");
    expect(screen.getByText("右手（模型）")).toBeTruthy();
  });
  it("draws official mesh and feature contours when face visibility defaults to zero", () => {
    const points = Array.from({ length: 478 }, (_, i) => ({
      x: 0.2 + (i % 20) * 0.02,
      y: 0.2 + Math.floor(i / 20) * 0.02,
      visibility: 0,
    }));
    const view = render(
      <LandmarkOverlay
        data={{ width: 640, height: 480, face: [points], pose: [] }}
        face={true}
        pose={false}
        mesh={true}
      />,
    );
    const svg = screen.getByRole("img");
    expect(svg.querySelectorAll("circle")).toHaveLength(478);
    for (const feature of ["mesh", "eyes", "irises", "nose", "lips", "oval"])
      expect(
        svg.querySelector(`[data-feature="${feature}"]`)?.getAttribute("d")
          ?.length,
      ).toBeGreaterThan(0);
    view.rerender(
      <LandmarkOverlay
        data={{ width: 640, height: 480, face: [points], pose: [] }}
        face={true}
        pose={false}
        mesh={false}
      />,
    );
    expect(svg.querySelector('[data-feature="mesh"]')).toBeNull();
    expect(svg.querySelector('[data-feature="eyes"]')).toBeTruthy();
  });
  it("scales normalized landmarks using the source aspect ratio, independently toggles layers and clears missing data", () => {
    const data = {
      width: 640,
      height: 480,
      face: [[{ x: 0.25, y: 0.5 }]],
      pose: [[{ x: 0.5, y: 0.25, visibility: 0.9 }]],
    };
    const view = render(
      <LandmarkOverlay data={data} face={true} pose={false} />,
    );
    const svg = screen.getByRole("img", { name: "实时关键点叠加" });
    expect(svg.getAttribute("viewBox")).toBe("0 0 640 480");
    expect(svg.getAttribute("preserveAspectRatio")).toBe("xMidYMid meet");
    expect(svg.querySelector("circle")?.getAttribute("cx")).toBe("160");
    expect(svg.querySelector("circle")?.getAttribute("cy")).toBe("240");
    view.rerender(<LandmarkOverlay data={data} face={false} pose={true} />);
    expect(svg.querySelector("circle")?.getAttribute("cx")).toBe("320");
    view.rerender(<LandmarkOverlay data={null} face={true} pose={true} />);
    expect(screen.queryByRole("img")).toBeNull();
  });
  it("hides low-visibility pose points and stale-empty layers", () => {
    const data = {
      width: 480,
      height: 640,
      face: [],
      pose: [[{ x: 0.5, y: 0.5, visibility: 0.1 }]],
    };
    render(<LandmarkOverlay data={data} face={true} pose={true} />);
    expect(screen.getByRole("img").querySelectorAll("circle")).toHaveLength(0);
  });
  it("shows a real zero below a high event threshold, and explains unknown evidence", () => {
    const analysis: Analysis = {
      occlusion: {
        percent: 0,
        reason: "同帧有效脸部，未检测到手（0%）",
        faceSource: "current",
        faceAgeMs: 0,
      },
      diagnostics: {
        counts: { people: 0, faces: 1, hands: 0, poses: null },
        models: {
          objects: "ready",
          face: "ready",
          hands: "ready",
          pose: "off",
        },
        errors: [],
      },
    };
    const props = {
      settings: { ...defaults, overlapThreshold: 60 },
      analysis,
      latency: 100,
      status: "running",
      change: () => {},
      retry: () => {},
    };
    const view = render(<OcclusionPanel {...props} />);
    expect(screen.getByLabelText("实时近似遮挡比例").textContent).toBe("0.0%");
    expect(screen.getByText(/事件阈值 ≥ 60%/)).toBeTruthy();
    view.rerender(
      <OcclusionPanel
        {...props}
        analysis={{
          ...analysis,
          occlusion: unknownOcclusion("脸部参考已过期"),
        }}
      />,
    );
    expect(screen.getByLabelText("实时近似遮挡比例").textContent).toBe("未知");
    expect(screen.getByText("脸部参考已过期")).toBeTruthy();
  });
});
