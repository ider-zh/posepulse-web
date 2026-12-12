import { createVisionRunner } from "./vision-runner";
// Same on-demand pipeline in the foreground compatibility realm; no duplicate model inference.
export class MainFaceRunner {
  onmessage: ((event: { data: any }) => void) | null = null;
  onerror: ((event: any) => void) | null = null;
  private runner = createVisionRunner(
    (data) => this.onmessage?.({ data }),
    "main",
  );
  postMessage(data: any, _transfer?: Transferable[]) {
    void this.runner
      .handle(data)
      .catch((error) =>
        this.onmessage?.({ data: { type: "error", message: String(error) } }),
      );
  }
  terminate() {
    this.runner.close();
  }
}
