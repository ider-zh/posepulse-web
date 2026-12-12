export type ReadableCameraFrame = { timestamp: number; close: () => void };
type TrackProcessor = { readable: ReadableStream<ReadableCameraFrame> };
type ProcessorConstructor = new (options: {
  track: MediaStreamTrack;
  maxBufferSize: number;
}) => TrackProcessor;
export type CaptureDiagnostics = {
  source: "video" | "track-processor";
  hiddenResults: number;
  acceptedFrames: number;
  droppedFrames: number;
  note: string;
};
export const initialCapture: CaptureDiagnostics = {
  source: "video",
  hiddenResults: 0,
  acceptedFrames: 0,
  droppedFrames: 0,
  note: "等待摄像头",
};
// A timestamp clock rejects repeated frames and stale queued frames without assuming an epoch shared with performance.now().
export class FrameClock {
  private anchor: { timestamp: number; at: number } | null = null;
  private last = -Infinity;
  private lastAt: number | null = null;
  capture(timestamp: number, at: number, maxAge: number): number | null {
    if (!Number.isFinite(timestamp) || timestamp <= this.last) return null;
    this.last = timestamp;
    if (this.lastAt !== null && at - this.lastAt > maxAge) {
      this.lastAt = at;
      this.anchor = { timestamp, at };
      return null;
    }
    this.lastAt = at;
    this.anchor ??= { timestamp, at };
    const expected =
      this.anchor.at + (timestamp - this.anchor.timestamp) / 1000;
    if (at - expected > maxAge || expected - at > maxAge) return null;
    return Math.min(at, expected);
  }
}
// Chrome currently exposes this API in Window; other implementations may not. Never polyfill fake frames.
export function openTrackFrames(track: MediaStreamTrack) {
  const Constructor = (
    globalThis as unknown as {
      MediaStreamTrackProcessor?: ProcessorConstructor;
    }
  ).MediaStreamTrackProcessor;
  if (!Constructor || !track.clone) return null;
  const auxiliary = track.clone();
  try {
    const reader = new Constructor({
      track: auxiliary,
      maxBufferSize: 1,
    }).readable.getReader();
    let closed = false;
    return {
      reader,
      close: () => {
        if (closed) return;
        closed = true;
        void reader
          .cancel()
          .catch(() => {})
          .finally(() => {
            try {
              reader.releaseLock();
            } catch {
              /* pending read settling */
            }
          });
        auxiliary.stop();
      },
    };
  } catch {
    auxiliary.stop();
    return null;
  }
}
