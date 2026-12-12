import {captureFreshFrame} from "./event-snapshots";
import {GestureEpisodes} from "./gestures";
import { useEffect, useRef, useState } from "react";
import {
  Engine,
  type Evidence,
  type Settings,
  type PulseEvent,
} from "./engine";
import type { OverlayData } from "./landmark-overlay";
import { unknownOcclusion, type Analysis } from "./occlusion";
import { FrameClock, openTrackFrames, initialCapture } from "./media-frames";
import {
  analysisFromObservation,
  overlaysFromObservation,
  type ObservationV1,
} from "./observation";
import { MainFaceRunner } from "./main-face-runner";
import type { FaceStage } from "./face-runtime";
import type { HandStage } from "./hand-runtime";
import {RuntimePolicy} from './runtime-policy';
import {handHealth,type HandHealth} from './hand-health';
import {
  cameraPermission,
  forgetCameraRunning,
  rememberCameraRunning,
  takeReloadIntent,
  navigationType,
} from "./settings-store";
export function useObserver(
  settings: Settings,
  onEvents: (events: PulseEvent[]) => void,
) {
  const video = useRef<HTMLVideoElement>(null);
  const lastFreshFrame = useRef(-Infinity);
  const worker = useRef<Worker | MainFaceRunner | null>(null);
  const retryCurrent = useRef<(() => void) | null>(null);
  const [faceStage, setFaceStage] = useState<FaceStage | null>(null);
  const [handStage, setHandStage] = useState<HandStage | null>(null);
  const runtimePolicy=useRef(new RuntimePolicy());
  const [runtime,setRuntime]=useState(()=>runtimePolicy.current.snapshot());
  const [handStatus,setHandStatus]=useState<HandHealth|null>(null);
  const [resultReason, setResultReason] = useState("等待推理结果");
  const stream = useRef<MediaStream | null>(null);
  const starting = useRef(false);
  const permissionCleanup = useRef<(() => void) | null>(null);
  const [restoreNote, setRestoreNote] = useState(
    "摄像头恢复仅限原标签页刷新；新标签页默认关闭。",
  );
  const generation = useRef(0);
  const epoch = useRef(0);
  const resume = useRef<(() => void) | null>(null);
  const frameCallback = useRef<number | null>(null);
  const closeFrames = useRef<(() => void) | null>(null);
  const captureStats = useRef({ ...initialCapture });
  const [capture, setCapture] = useState(initialCapture);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const watchdog = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const config = useRef(settings),
    sink = useRef(onEvents);
  config.current = settings;
  sink.current = onEvents;
  const engine = useRef(new Engine());
  const gestures = useRef(new GestureEpisodes());
  const [gestureStatus,setGestureStatus]=useState(()=>gestures.current.snapshot());
  const [status, setStatus] = useState("idle");
  const [message, setMessage] = useState("准备好时，开启你的观察时段。");
  const [evidence, setEvidence] = useState<Evidence | null>(null);
  const [latency, setLatency] = useState(0);
  const [overlays, setOverlays] = useState<OverlayData | null>(null);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const overlayExpiry = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  function release() {
    generation.current++;
    starting.current = false;
    permissionCleanup.current?.();
    permissionCleanup.current = null;
    resume.current = null;
    retryCurrent.current = null;
    closeFrames.current?.();
    closeFrames.current = null;
    if (
      frameCallback.current !== null &&
      video.current?.cancelVideoFrameCallback
    )
      video.current.cancelVideoFrameCallback(frameCallback.current);
    frameCallback.current = null;
    clearTimeout(timer.current);
    clearTimeout(watchdog.current);
    clearTimeout(overlayExpiry.current);
    worker.current?.terminate();
    worker.current = null;
    stream.current?.getTracks().forEach((t) => {
      t.onended = null;
      t.onmute = null;
      t.onunmute = null;
      t.stop();
    });
    stream.current = null;
    if (video.current) video.current.srcObject = null;
    engine.current.resetTracking();gestures.current.reset();setGestureStatus(gestures.current.snapshot());
  }
  function stop(text = "摄像头已关闭，统计保留。") {
    forgetCameraRunning();
    setRestoreNote("摄像头已停止；刷新不会自动开启，需再次点击开启。");
    release();
    setEvidence(null);
    setOverlays(null);
    setAnalysis(null);
    setFaceStage(null);
    setHandStage(null);
    setHandStatus(null);
    setResultReason("摄像头未开启");
    setStatus("idle");
    setMessage(text);
  }
  useEffect(() => {
    const hide = () => release();
    const show = (event: PageTransitionEvent) => {
      if (event.persisted) {
        forgetCameraRunning();
        setStatus("idle");
        setEvidence(null);
        setOverlays(null);
        setAnalysis(null);
        setMessage("页面从浏览器缓存返回，摄像头已释放；请点击开启。");
      }
    };
    window.addEventListener("pagehide", hide);
    window.addEventListener("pageshow", show);
    return () => {
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("pageshow", show);
      release();
    };
  }, []);
  useEffect(() => {
    const navigation = navigationType();
    if (navigation !== "reload") {
      takeReloadIntent(navigation);
      if (navigation === "unknown")
        setRestoreNote("浏览器无法确认同标签页刷新，请点击开启摄像头。");
      return;
    }
    let cancelled = false;
    let attempted = false;
    const scheduledGeneration = generation.current;
    const run = () => {
      if (cancelled || attempted || generation.current !== scheduledGeneration)
        return;
      if (document.hidden) {
        setRestoreNote("本标签页已刷新，返回前台后再检查摄像头恢复条件。");
        return;
      }
      attempted = true;
      void (async () => {
        if (cancelled || generation.current !== scheduledGeneration) return;
        if (!takeReloadIntent(navigation)) return;
        const token = generation.current;
        setRestoreNote("正在检查本标签页的摄像头恢复条件…");
        const permission = await cameraPermission();
        if (cancelled || token !== generation.current) return;
        if (permission && permission.state !== "granted") {
          const text =
            permission.state === "denied"
              ? "摄像头权限已拒绝，未自动开启；请在网站权限中允许后点击开启。"
              : "浏览器需要重新确认摄像头权限，请点击开启；不会自动弹出授权。";
          setRestoreNote(text);
          setMessage(text);
          return;
        }
        setRestoreNote(
          permission
            ? "原标签页权限仍有效，正在恢复…"
            : "浏览器无法查询摄像头权限，基于本标签页此前成功启动记录仅尝试恢复一次。",
        );
        await start("resume");
      })();
    };
    const timer = setTimeout(run, 0);
    document.addEventListener("visibilitychange", run);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", run);
    };
  }, []);
  useEffect(() => {
    epoch.current++;
    engine.current.resetTracking();gestures.current.reset();setGestureStatus(gestures.current.snapshot());
    setEvidence(null);
    setOverlays(null);
    setAnalysis(null);
    setHandStatus(null);
    clearTimeout(overlayExpiry.current);
    resume.current?.();
    setResultReason("设置已更新，等待新模式的有效输出");
  }, [settings]);
  useEffect(() => {
    const recover = () => {
      if (!stream.current) return;
      epoch.current++;
      engine.current.resetTracking();gestures.current.reset();setGestureStatus(gestures.current.snapshot());
      setEvidence(null);
      setOverlays(null);
      setAnalysis(null);
      setMessage(
        document.hidden
          ? "摄像头会话保留 · 后台画面由浏览器尽力提供"
          : "摄像头会话保留 · 正在恢复新画面采样",
      );
      resume.current?.();
    };
    document.addEventListener("visibilitychange", recover);
    window.addEventListener("focus", recover);
    return () => {
      document.removeEventListener("visibilitychange", recover);
      window.removeEventListener("focus", recover);
    };
  }, []);
  async function start(mode: "explicit" | "resume" = "explicit") {
    if (starting.current || stream.current) return;
    stop();
    starting.current = true;
    runtimePolicy.current=new RuntimePolicy();setRuntime(runtimePolicy.current.snapshot());
    setRestoreNote(
      mode === "resume"
        ? "正在恢复原标签页的摄像头…"
        : "等待摄像头启动，成功后会记住本标签页运行意图。",
    );
    captureStats.current = { ...initialCapture };
    setCapture({ ...initialCapture });
    const token = generation.current;
    setStatus("loading");
    setMessage(
      mode === "resume"
        ? "正在恢复原标签页已授权的摄像头…"
        : "请求摄像头并加载推理模型…首次需要下载模型",
    );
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
      const stored = rememberCameraRunning();
      setRestoreNote(
        !stored
          ? "浏览器无法保存本标签页运行意图；当前摄像头可用，刷新后需手动开启。"
          : mode === "resume"
            ? "已恢复本标签页摄像头；显式停止或权限撤销后不再自动开启。"
            : "本标签页刷新会按权限条件恢复摄像头；新标签页不会自动开启。",
      );
      void cameraPermission().then((permission) => {
        if (!permission || token !== generation.current || !stream.current)
          return;
        let previous = permission.state;
        const changed = () => {
          const revoked =
            permission.state === "denied" ||
            (previous === "granted" && permission.state === "prompt");
          previous = permission.state;
          if (revoked) {
            setRestoreNote("摄像头权限已撤销，不会自动重新申请。");
            stop("摄像头权限已撤销，观察已停止。");
          }
        };
        if (permission.state === "denied") {
          changed();
          return;
        }
        permission.addEventListener?.("change", changed);
        permissionCleanup.current = () =>
          permission.removeEventListener?.("change", changed);
      });
      // MediaPipe's WASM loader uses importScripts, so this is a bundled classic worker.
      const wantedBackend = () => runtimePolicy.current.backend;
      const makeEndpoint = () => {
        if(wantedBackend()==='main')return new MainFaceRunner();
        try{return new Worker(
              new URL(
                `${import.meta.env.BASE_URL}inference.js`,
                document.baseURI,
              ),
            );}catch(error){runtimePolicy.current.fallback(`Worker 启动失败：${String(error)}`);setRuntime(runtimePolicy.current.snapshot());return new MainFaceRunner();}
      };
      let activeBackend = wantedBackend();
      let w = makeEndpoint();
      activeBackend=wantedBackend();
      worker.current = w;
      let lastVideoTime = -1,
        busy = false,
        ready = false,
        processorActive = false,
        nextSampleAt = 0;
      const fail = (text: string) => {
        if (token === generation.current) stop(text);
      };
      const adapt=(reason:string)=>{if(!runtimePolicy.current.fallback(reason))return false;setRuntime(runtimePolicy.current.snapshot());retryCurrent.current?.();return true;};
      const pauseInference = (text: string) => {
        if (token !== generation.current) return;
        ready = false;
        busy = false;
        w.terminate();
        clearTimeout(timer.current);
        clearTimeout(watchdog.current);
        clearTimeout(overlayExpiry.current);
        engine.current.resetTracking();gestures.current.reset();setGestureStatus(gestures.current.snapshot());
        setEvidence(null);
        setOverlays(null);
        setAnalysis(null);
        setStatus("running");
        setResultReason(text);
        setMessage(`摄像头会话保留 · ${text}；可重试推理，运行环境由应用自动选择`);
        setFaceStage((previous) => ({
          ...previous,
          stage: "推理已暂停",
          source:
            previous?.source ??
            new URL(
              `${import.meta.env.BASE_URL}models/face_landmarker.task`,
              document.baseURI,
            ).href,
          backend: activeBackend,
          mode: config.current.multiFace ? "IMAGE" : "VIDEO",
          framesReceived: previous?.framesReceived ?? 0,
          error: text,
        }));
      };
      const arm = (ms: number) => {
        clearTimeout(watchdog.current);
        watchdog.current = setTimeout(() => {
          if (document.hidden) {
            setMessage("摄像头会话保留 · 浏览器正在限制后台推理，返回后恢复");
            arm(90000);
          } else if(!adapt(`${activeBackend} 线程推理超时`))pauseInference("模型或检测超时");
        }, ms);
      };
      const submit = async (source: ImageBitmapSource, captured: number) => {
        if (busy || !ready || token !== generation.current) return;
        busy = true;
        const sampleEpoch = epoch.current,
          sampleSettings = config.current,
          hiddenAtCapture = document.hidden;
        const endpoint = w;
        const bitmapStarted=performance.now();
        try {
          const image = await createImageBitmap(source);
          if (token !== generation.current || endpoint !== w) {
            image.close();
            return;
          }
          const preview=video.current;
          if(processorActive&&preview?.videoWidth&&preview.videoHeight&&Math.abs(image.width/image.height-preview.videoWidth/preview.videoHeight)>.05){image.close();busy=false;processorActive=false;closeFrames.current?.();captureStats.current.source='video';captureStats.current.note='轨道帧与预览方向不一致，自动改用视频源；摄像头会话保留';setCapture({...captureStats.current});timer.current=setTimeout(()=>void sample(),0);return;}
          arm(8000);
          captureStats.current.acceptedFrames++;
          setCapture({ ...captureStats.current });
          w.postMessage(
            {
              type: "frame",
              image,
              captured,
              timeOriginMs: performance.timeOrigin,
              settings: sampleSettings,
              epoch: sampleEpoch,
              hiddenAtCapture,
              bitmapMs:performance.now()-bitmapStarted,
              videoWidth:video.current?.videoWidth??0,videoHeight:video.current?.videoHeight??0,
            },
            [image],
          );
        } catch (error) {
          busy = false;
          if(processorActive){processorActive=false;closeFrames.current?.();captureStats.current.source='video';captureStats.current.note=`轨道帧读取失败，自动回退视频源：${String(error)}`;setCapture({...captureStats.current});setTimeout(()=>void sample(),0);return;}
          if (endpoint === w) pauseInference(`无法读取画面：${String(error)}`);
        }
      };
      const sample = async () => {
        if (token !== generation.current || !video.current || !worker.current)
          return;
        if (busy || !ready) return;
        if (processorActive) return;
        const v = video.current;
        const track = media.getVideoTracks()[0];
        if (track?.readyState === "ended") {
          fail("摄像头轨道已结束，可能设备断开或权限撤销。");
          return;
        }
        if (
          v.readyState < 2 ||
          track?.muted ||
          v.currentTime === lastVideoTime
        ) {
          engine.current.resetTracking();gestures.current.reset();setGestureStatus(gestures.current.snapshot());
          setEvidence(null);
          setOverlays(null);
          setAnalysis((prev) =>
            prev
              ? {
                  ...prev,
                  occlusion: unknownOcclusion("摄像头画面停滞，等待新画面"),
                }
              : null,
          );
          setMessage(
            track?.muted
              ? "摄像头轨道仍在运行，但浏览器或系统暂停供帧 · 当前未知"
              : document.hidden
                ? "摄像头会话保留 · 后台暂未提供新画面，当前未知"
                : "摄像头会话保留 · 等待新画面，当前未知",
          );
          timer.current = setTimeout(
            () => void sample(),
            Math.max(250, config.current.sampleMs),
          );
          return;
        }
        lastVideoTime = v.currentTime;
        const captured = performance.now();
        await submit(v, captured);
      };
      const handleMessage = ({ data }: { data: any }) => {
        if (token !== generation.current) return;
        if(data.type==='runtime-capabilities'){
          if(!data.data.usable){const reason=`${data.data.backend} 运行能力不可用：${data.data.reason}`;if(!adapt(reason))pauseInference(reason);}
          else if(activeBackend==='worker'){runtimePolicy.current.reason='Worker / OffscreenCanvas / WebGL2 实际检查通过';setRuntime(runtimePolicy.current.snapshot());}
          return;
        }
        if (data.type === "face-stage") {
          setFaceStage(data.data);
          if(data.data.error&&adapt(String(data.data.error)))return;
          return;
        }
        if (data.type === "hand-stage") {
          setHandStage(data.data);
          if(data.data.error&&adapt(String(data.data.error)))return;
          return;
        }
        clearTimeout(watchdog.current);
        if (data.type === "loading-model") {
          setMessage(`正在加载${data.name}模型…`);
          arm(90000);
          return;
        }
        if (data.type === "error") {
          if(!adapt(String(data.message)))pauseInference(`模型检测失败：${data.message}`);
          return;
        }
        if (data.type === "ready") {
          ready = true;
          setStatus("running");
          setMessage("观察中 · 所有画面仅在本机处理");
          void sample();
          return;
        }
        if (data.type === "result") {
          const observation = data.observation as ObservationV1;
          if (
            observation?.schema !== "posepulse.observation" ||
            observation.version !== 1
          ) {
            fail("推理协议版本不匹配，请刷新页面");
            return;
          }
          const failures=Object.values(observation.models).filter(f=>f.status==='error').map(f=>f.reason??'').join('; ');
          if(failures&&adapt(failures))return;
          const health=handHealth(observation,config.current,performance.now(),data.timing);
          data = {
            captured: observation.frame.capturedAtMs,
            epoch: observation.frame.epoch,
            hiddenAtCapture: observation.frame.hiddenAtCapture,
            evidence: observation.evidence,
            analysis: analysisFromObservation(observation),
            overlays: overlaysFromObservation(
              observation,
              config.current,
              performance.now(),
            ),
          };
          busy = false;
          nextSampleAt = performance.now() + config.current.sampleMs;
          const age = performance.now() - data.captured;
          setLatency(Math.round(age));
          const maxAge = config.current.resultMaxAgeMs;
          if (data.epoch !== epoch.current) {
            setHandStatus({...health,valid:false,renderedHands:0,reason:'设置已变更，旧帧未采用'});
            timer.current = setTimeout(
              () => void sample(),
              config.current.sampleMs,
            );
            return;
          }
          setHandStatus(health);
          if (age > maxAge || age < 0) {
            setResultReason(
              `结果过期：${Math.round(age)}ms，最大允许 ${maxAge}ms；下一帧会继续推理`,
            );
            engine.current.resetTracking();gestures.current.reset();setGestureStatus(gestures.current.snapshot());
            setEvidence(null);
            setOverlays(null);
            setAnalysis({
              ...data.analysis,
              occlusion: unknownOcclusion(
                `结果已过期（${Math.round(age)}ms / 上限 ${maxAge}ms）`,
              ),
            });
            setMessage("设备推理较慢，结果已过期 · 状态未知");
          } else {
            const faces = observation.models.face.value;
            setResultReason(
              observation.models.face.status === "error"
                ? (observation.models.face.reason ?? "脸部模型错误")
                : faces?.length
                  ? `有效结果：${faces.length} 张脸 / ${faces[0].length} 点`
                  : "本帧模型未检测到脸；检查取景、光线和验证模式",
            );
            if (data.hiddenAtCapture && document.hidden)
              captureStats.current.hiddenResults++;
            setCapture({ ...captureStats.current });
            lastFreshFrame.current = data.captured;
            setEvidence(data.evidence);
            setAnalysis(data.analysis);
            setOverlays(data.overlays ?? null);
            clearTimeout(overlayExpiry.current);
            overlayExpiry.current = setTimeout(
              () => {
                setOverlays(null);
                setEvidence(null);
                setHandStatus(previous=>previous?{...previous,valid:false,renderedHands:0,ageMs:Math.round(performance.now()-previous.capturedAt),reason:'等待新帧，旧结果已过期，未绘制'}:null);
                engine.current.resetTracking();gestures.current.reset();setGestureStatus(gestures.current.snapshot());
                setMessage(
                  document.hidden
                    ? "摄像头会话保留 · 后台暂无新鲜推理结果，浏览器可能暂停供帧"
                    : "摄像头会话保留 · 等待新的有效画面",
                );
                setAnalysis((prev) =>
                  prev
                    ? {
                        ...prev,
                        occlusion: unknownOcclusion(
                          `等待新结果，超过 ${config.current.resultMaxAgeMs}ms 有效期`,
                        ),
                      }
                    : null,
                );
              },
              Math.max(0, maxAge - age),
            );
            setLatency(Math.round(age));
            setMessage("观察中 · 所有画面仅在本机处理");
            const events = engine.current.update(
              data.evidence,
              data.captured,
              config.current,
            );
            events.push(...gestures.current.update(observation,config.current.gestureRecognition,performance.now()));
            setGestureStatus(gestures.current.snapshot());
            if (events.length) sink.current(events);
          }
          timer.current = setTimeout(
            () => void sample(),
            config.current.sampleMs,
          );
        }
      };
      const wake = () => {
        if (token !== generation.current) return;
        if (busy || !ready) return;
        if (processorActive) return;
        clearTimeout(timer.current);
        timer.current = setTimeout(
          () => void sample(),
          Math.max(0, nextSampleAt - performance.now()),
        );
      };
      resume.current = () => {
        if (activeBackend !== wantedBackend()) {
          retryCurrent.current?.();
          return;
        }
        if (busy) arm(90000);
        else wake();
      };
      media.getVideoTracks().forEach((track) => {
        track.onmute = () => {
          epoch.current++;
          engine.current.resetTracking();gestures.current.reset();setGestureStatus(gestures.current.snapshot());
          setEvidence(null);
          setOverlays(null);
          setAnalysis(null);
          setMessage("摄像头轨道仍在运行，但浏览器或系统暂停供帧 · 当前未知");
        };
        track.onunmute = wake;
      });
      const preview = video.current;
      if (preview?.requestVideoFrameCallback) {
        const freshFrame = () => {
          if (token !== generation.current || !video.current) return;
          wake();
          frameCallback.current =
            video.current.requestVideoFrameCallback(freshFrame);
        };
        frameCallback.current = preview.requestVideoFrameCallback(freshFrame);
      }
      const trackFrames = openTrackFrames(media.getVideoTracks()[0]);
      if (trackFrames) {
        processorActive = true;
        closeFrames.current = trackFrames.close;
        captureStats.current.source = "track-processor";
        captureStats.current.note =
          "直接读取摄像头 VideoFrame，与预览绘制无关；后台仍受浏览器限制";
        const clock = new FrameClock();
        void (async () => {
          try {
            while (token === generation.current && processorActive) {
              const item = await trackFrames.reader.read();
              if (item.done) break;
              const frame = item.value;
              try {
                if (token !== generation.current || !processorActive) break;
                const now = performance.now();
                const captured = clock.capture(
                  frame.timestamp,
                  now,
                  config.current.resultMaxAgeMs,
                );
                if (captured === null) {
                  captureStats.current.droppedFrames++;
                  continue;
                }
                if (
                  !busy &&
                  ready &&
                  now >= nextSampleAt &&
                  !media.getVideoTracks()[0].muted
                )
                  await submit(frame as unknown as ImageBitmapSource, captured);
              } finally {
                frame.close();
              }
            }
          } catch (error) {
            captureStats.current.note = `帧读取不可用，回退视频采样：${String(error)}`;
          } finally {
            trackFrames.close();
            if (token === generation.current) {
              processorActive = false;
              captureStats.current.source = "video";
              setCapture({ ...captureStats.current });
              wake();
            }
          }
        })();
      } else
        captureStats.current.note =
          "当前环境不提供轨道帧读取；使用视频时间戳与帧回调尽力采样";
      setCapture({ ...captureStats.current });
      const handleError = (error: any) => {const reason=`${activeBackend} 推理线程无法启动：${error.message??'请检查 Worker 与 WASM 资源'}`;if(!adapt(reason))pauseInference(reason);};
      const bindEndpoint=()=>{const endpoint=w;endpoint.onmessage=(event:any)=>{if(endpoint===w)handleMessage(event);};endpoint.onerror=(event:any)=>{if(endpoint===w)handleError(event);};};
      const initialize = () => {
        arm(90000);
        w.postMessage(
          {
            type: "init",
            wasmBase: new URL(
              `${import.meta.env.BASE_URL}wasm`,
              document.baseURI,
            ).href,
            faceModelUrl: new URL(
              `${import.meta.env.BASE_URL}models/face_landmarker.task`,
              document.baseURI,
            ).href,
            handModelUrl: new URL(
              `${import.meta.env.BASE_URL}models/hand_landmarker.task`,
              document.baseURI,
            ).href,
          },
          [],
        );
      };
      retryCurrent.current = () => {
        epoch.current++;
        w.terminate();
        ready = false;
        busy = false;
        clearTimeout(timer.current);
        clearTimeout(overlayExpiry.current);
        setOverlays(null);
        setEvidence(null);
        setAnalysis(null);
        setFaceStage(null);
        setHandStage(null);
        setHandStatus(null);
        engine.current.resetTracking();gestures.current.reset();setGestureStatus(gestures.current.snapshot());
        activeBackend = wantedBackend();
        w = makeEndpoint();
        worker.current = w;
        activeBackend=wantedBackend();bindEndpoint();
        setResultReason("正在重试推理，尚无新结果");
        setMessage("摄像头会话保留 · 正在重新初始化推理");
        initialize();
      };
      bindEndpoint();initialize();
    } catch (error) {
      if (token === generation.current) {
        stop(
          `无法启动：${error instanceof Error ? error.message : String(error)}。请检查网站摄像头权限后重试。`,
        );
        if (mode === "resume")
          setRestoreNote(
            "自动恢复未成功，已取消运行意图；请点击开启确认摄像头权限，不会连续重试。",
          );
      }
    } finally {
      if (token === generation.current) starting.current = false;
    }
  }
  return {
    video,
    captureEventFrame: () => captureFreshFrame(video.current, lastFreshFrame.current, config.current.resultMaxAgeMs),
    engine: engine.current,
    status,
    message,
    evidence,
    latency,
    overlays,
    analysis,
    capture,
    faceStage,
    handStage,
    handStatus,runtime,gestureStatus,
    resultReason,
    restoreNote,
    retryInference: () => retryCurrent.current?.(),
    start,
    stop,
  };
}
