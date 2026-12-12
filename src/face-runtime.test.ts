import { describe, it, expect, vi } from "vitest";
import { loadFaceBytes, nextVideoTimestamp } from "./face-runtime";
import { modelRequirements } from "./model-requirements";
import { defaults } from "./engine";
describe("same-origin face startup verification", () => {
  it("rejects SPA HTML with an actionable source error", async () => {
    const fetcher = vi.fn().mockResolvedValue(
      new Response("<html>SPA</html>", {
        headers: { "content-type": "text/html" },
      }),
    );
    await expect(
      loadFaceBytes(
        "https://lan/models/face_landmarker.task",
        vi.fn(),
        fetcher,
      ),
    ).rejects.toThrow("SPA HTML");
  });
  it("rejects truncated model bytes and reports expected size", async () => {
    const fetcher = vi.fn().mockResolvedValue(
      new Response(new Uint8Array([1, 2]), {
        headers: { "content-type": "application/octet-stream" },
      }),
    );
    await expect(
      loadFaceBytes(
        "https://lan/models/face_landmarker.task",
        vi.fn(),
        fetcher,
      ),
    ).rejects.toThrow("3758596");
  });
  it("gives useful LAN errors instead of retrying Google", async () => {
    const fetcher = vi.fn().mockRejectedValue(new TypeError("fetch failed"));
    await expect(
      loadFaceBytes(
        "https://lan/models/face_landmarker.task",
        vi.fn(),
        fetcher,
      ),
    ).rejects.toThrow("HTTPS 证书");
    expect(fetcher).toHaveBeenCalledOnce();
  });
  it("isolates one face model and guarantees increasing VIDEO timestamps", () => {
    expect(
      modelRequirements({
        ...defaults,
        poseOverlay: true,
        handsOverlay: true,
        faceVerification: true,
      }),
    ).toEqual({ face: true, hands: false, pose: false, objects: false });
    expect(nextVideoTimestamp(100, 100)).toBe(101);
    expect(nextVideoTimestamp(90, 101)).toBe(102);
  });
});
