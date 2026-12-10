import { useEffect, useRef, useState } from "react";
import {
  Engine,
  type Evidence,
  type Settings,
  type PulseEvent,
} from "./engine";
export function useObserver(
  settings: Settings,
  onEvents: (events: PulseEvent[]) => void,
) {
  const video = useRef<HTMLVideoElement>(null);
  const worker = useRef<Worker | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const generation = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const watchdog = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const config = useRef(settings),
    sink = useRef(onEvents);
  config.current = settings;
  sink.current = onEvents;
  const engine = useRef(new Engine());
  const [status, setStatus] = useState("idle");
  const [message, setMessage] = useState("准备好时，开启你的观察时段。");
  const [evidence, setEvidence] = useState<Evidence | null>(null);
  const [latency, setLatency] = useState(0);
  function release() {
    generation.current++;
    clearTimeout(timer.current);
    clearTimeout(watchdog.current);
    worker.current?.terminate();
    worker.current = null;
    stream.current?.getTracks().forEach((t) => {
      t.onended = null;
      t.stop();
    });
    stream.current = null;
    if (video.current) video.current.srcObject = null;
    engine.current.resetTracking();
  }
  function stop(text = "摄像头已关闭，统计保留。") {
    release();
    setEvidence(null);
    setStatus("idle");
    setMessage(text);
  }
  useEffect(() => () => release(), []);
  useEffect(() => {
    engine.current.resetTracking();
    setEvidence(null);
  }, [settings]);
  useEffect(() => {
    const pause = () => {
      if (document.hidden && stream.current)
        stop("页面进入后台，已停止观察以避免过期结果。");
    };
    document.addEventListener("visibilitychange", pause);
    return () => document.removeEventListener("visibilitychange", pause);
  }, []);
  async function start() {
    stop();
    const token = generation.current;
    setStatus("loading");
    setMessage("请求摄像头并加载推理模型…首次需要下载模型");
    try {
      if (!navigator.mediaDevices?.getUserMedia)
        throw new Error("请使用 HTTPS 或 localhost，并确认浏览器支持摄像头");
      const media = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 640 },
          height: { ideal: 480 },
          frameRate: { ideal: 15 },
        },
        audio: false,
      });
      if (token !== generation.current) {
        media.getTracks().forEach((t) => t.stop());
        return;
      }
      stream.current = media;
      media
        .getTracks()
        .forEach(
          (t) =>
            (t.onended = () => stop("摄像头连接中断，人数与动作状态未知。")),
        );
      video.current!.srcObject = media;
      await video.current!.play();
      if (token !== generation.current) return;
      // MediaPipe's WASM loader uses importScripts, so this is a bundled classic worker.
      const w = new Worker(
        new URL(`${import.meta.env.BASE_URL}inference.js`, document.baseURI),
      );
      worker.current = w;
      let lastVideoTime = -1,
        frozenSince = performance.now();
      const fail = (text: string) => {
        if (token === generation.current) stop(text);
      };
      const arm = (ms: number) => {
        clearTimeout(watchdog.current);
        watchdog.current = setTimeout(
          () => fail("模型或检测超时，已释放摄像头。请检查网络后重试。"),
          ms,
        );
      };
      const sample = async () => {
        if (token !== generation.current || !video.current || !worker.current)
          return;
        const v = video.current;
        if (v.readyState < 2) {
          fail("摄像头没有可用画面，检测已停止。");
          return;
        }
        if (v.currentTime === lastVideoTime) {
          engine.current.resetTracking();
          setEvidence(null);
          setMessage("等待新画面 · 当前状态未知");
          if (performance.now() - frozenSince > 3000)
            fail("摄像头画面停滞，已停止观察。");
          else timer.current = setTimeout(() => void sample(), 250);
          return;
        }
        lastVideoTime = v.currentTime;
        frozenSince = performance.now();
        const captured = performance.now();
        try {
          const image = await createImageBitmap(v);
          if (token !== generation.current) {
            image.close();
            return;
          }
          arm(8000);
          w.postMessage(
            { type: "frame", image, captured, range: config.current.range },
            [image],
          );
        } catch (error) {
          fail(`无法读取画面：${String(error)}`);
        }
      };
      w.onmessage = ({ data }) => {
        if (token !== generation.current) return;
        clearTimeout(watchdog.current);
        if (data.type === "error") {
          fail(`模型检测失败：${data.message}`);
          return;
        }
        if (data.type === "ready") {
          setStatus("running");
          setMessage("观察中 · 所有画面仅在本机处理");
          void sample();
          return;
        }
        if (data.type === "result") {
          const age = performance.now() - data.captured;
          if (age > 1800) {
            engine.current.resetTracking();
            setEvidence(null);
            setMessage("设备推理较慢，结果已过期 · 状态未知");
          } else {
            setEvidence(data.evidence);
            setLatency(Math.round(age));
            setMessage("观察中 · 所有画面仅在本机处理");
            const events = engine.current.update(
              data.evidence,
              data.captured,
              config.current,
            );
            if (events.length) sink.current(events);
          }
          timer.current = setTimeout(() => void sample(), 250);
        }
      };
      w.onerror = () => fail("推理线程无法启动，请检查浏览器与网络后重试。");
      arm(90000);
      w.postMessage({
        type: "init",
        wasmBase: new URL(`${import.meta.env.BASE_URL}wasm`, document.baseURI)
          .href,
      });
    } catch (error) {
      if (token === generation.current)
        stop(
          `无法启动：${error instanceof Error ? error.message : String(error)}。请检查网站摄像头权限后重试。`,
        );
    }
  }
  return {
    video,
    engine: engine.current,
    status,
    message,
    evidence,
    latency,
    start,
    stop,
  };
}
