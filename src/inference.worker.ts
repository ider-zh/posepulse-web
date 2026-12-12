/// <reference lib="webworker" />
import { createVisionRunner } from "./vision-runner";
const runner = createVisionRunner((data) => self.postMessage(data), "worker");
self.onmessage = ({ data }) => {
  void runner.handle(data);
};
