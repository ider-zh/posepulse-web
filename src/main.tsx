import {EventSnapshots} from "./event-snapshots";
import {PeopleTimeline,loadTimeline,saveTimeline,TIMELINE_KEY} from "./timeline";
import {GraphicalTimeline} from "./graphical-timeline";
import {Toaster} from "./components/ui/sonner";
import {showLiveEventToasts} from "./event-toasts";
import {EventFeed,NotificationRouter,deliveryText,EVENTS_KEY,loadHistory,saveHistory,isGestureEvent,loadSystemNotifications,saveSystemNotifications} from "./event-feed";
import {GesturePanel} from "./gesture-panel";
import {GestureAudio} from "./gesture-audio";
import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Activity,
  Camera,
  CameraOff,
  ShieldCheck,
  Bell,
  ArrowUpRight,
  ScanFace,
  Users,
  Clock3,
  Coffee,
  History,
  SlidersHorizontal,
} from "lucide-react";
import { Button } from "./components/ui/button";
import { Checkbox } from "./components/ui/checkbox";
import { labels, type Settings, type PulseEvent } from "./engine";
import { useObserver } from "./use-observer";
import "./style.css";
import { LandmarkOverlay } from "./landmark-overlay";
import { OcclusionPanel } from "./occlusion-panel";
import { FaceVerificationPanel } from "./face-verification-panel";
import { loadSettings, saveSettings } from "./settings-store";
import { enableFaceAndHands } from "./model-requirements";
const duration = (ms: number) =>
  `${Math.floor(ms / 60000)
    .toString()
    .padStart(2, "0")}:${Math.floor((ms / 1000) % 60)
    .toString()
    .padStart(2, "0")}`;
export function App() {
  const [settings, setSettings] = useState(loadSettings);
  const [settingsSaved, setSettingsSaved] = useState(true);
  useEffect(() => {
    setSettingsSaved(saveSettings(settings));
  }, [settings]);
  const [history, setHistory] = useState(loadHistory);
  const [snapshots] = useState(() => new EventSnapshots());
  const [, refreshSnapshots] = useState(0);
  const [peopleTimeline] = useState(() => new PeopleTimeline(loadTimeline()));
  const [intervals, setIntervals] = useState(peopleTimeline.rows);
  const timelineStarted = useRef(false);
  const [timelineSaved, setTimelineSaved] = useState(true);
  const feed=useRef<EventFeed|null>(null);if(!feed.current)feed.current=new EventFeed(history);
  const router=useRef(new NotificationRouter());
  const [historySaved,setHistorySaved]=useState(true);
  const [historyFilter,setHistoryFilter]=useState('all');
  const historyHeading=useRef<HTMLHeadingElement>(null);
  const [notificationDelivery,setNotificationDelivery]=useState(deliveryText.empty);
  const [systemNotifications,setSystemNotifications]=useState(loadSystemNotifications);
  const [notificationPreferenceSaved,setNotificationPreferenceSaved]=useState(true);
  const changeSystemNotifications=(enabled:boolean)=>{setSystemNotifications(enabled);setNotificationPreferenceSaved(saveSystemNotifications(enabled));};
  const [audio] = useState(()=>new GestureAudio());
  const [gestureEvent,setGestureEvent]=useState<PulseEvent|null>(null);
  useEffect(()=>{if(!gestureEvent)return;const timer=setTimeout(()=>setGestureEvent(null),1000);return()=>clearTimeout(timer);},[gestureEvent]);
  useEffect(()=>()=>audio.close(),[audio]);
  const [notice, setNotice] = useState("尚未启用系统通知");
  const observer = useObserver(settings, (input) => {
    const events=feed.current!.accept(input.filter(e=>e.kind!=="phone"));if(!events.length)return;
    if (snapshots.enabled) for (const event of events) {
      feed.current!.updateSnapshot(event.id, {status:'pending',detail:'正在保存事件帧'});
      const frame = observer.captureEventFrame?.() ?? Promise.resolve(null);
      void snapshots.save(event, frame).then(result => {
        feed.current!.updateSnapshot(event.id, result);
        setHistory([...feed.current!.rows]); setHistorySaved(saveHistory(feed.current!.rows));
      });
    }
    setHistory([...feed.current!.rows]); setHistorySaved(saveHistory(feed.current!.rows));
    showLiveEventToasts(events);
    try{audio.consume(events);}catch{audio.status='音频播放不可用，手势记录和提醒继续工作';}
    const gesture=events.find(isGestureEvent);if(gesture){setGestureEvent(gesture);}
    const outcome=router.current.deliver(events,systemNotifications);
    setNotificationDelivery(deliveryText[outcome]);
  });
  const { video, engine, evidence, status, message, latency } = observer;
  useEffect(() => {
    if (status !== 'idle' || evidence) timelineStarted.current = true;
    if (!timelineStarted.current) return;
    const at = evidence ? Date.now() - latency : Date.now();
    peopleTimeline.observe(settings.count ? evidence?.people ?? null : null, at, settings.resultMaxAgeMs);
    setIntervals([...peopleTimeline.rows]);
    setTimelineSaved(saveTimeline(peopleTimeline.rows));
  }, [evidence, status, settings.count, settings.resultMaxAgeMs, peopleTimeline]);
  const toggle = (key: keyof Settings, value: boolean | number) =>
    setSettings((s) => ({ ...s, [key]: value }));
  async function notifications() {
    if (!("Notification" in window)) {
      setNotice("浏览器不支持系统通知，应用内提醒始终可用。");
      setNotificationDelivery(deliveryText.unavailable);
      return;
    }
    try {
      const p = await Notification.requestPermission();
      setNotificationDelivery(p==='granted'?'系统通知已授权；只提醒之后的新确认事件':deliveryText.denied);
      setNotice(
        p === "granted"
          ? "系统通知已启用 · 10 秒提醒冷却"
          : "系统通知未授权 · 继续使用应用内提醒",
      );
    } catch {
      setNotice("系统通知不可用 · 继续使用应用内提醒");
      setNotificationDelivery(deliveryText.failed);
    }
  }
  const visibleHistory=history.filter(e=>e.kind!=='phone').filter(e=>historyFilter==='all'||(historyFilter==='gestures'?isGestureEvent(e):!isGestureEvent(e)));
  const gestureCount=history.filter(isGestureEvent).length;
  const showGestureHistory=()=>{setHistoryFilter('gestures');historyHeading.current?.scrollIntoView?.({behavior:'auto',block:'start'});historyHeading.current?.focus({preventScroll:true});};
  const options: [keyof Settings, string, string][] = [
    ["count", "当前人数", "显示画面内模型检测到的人数"],
    ["empty", "离开与画面无人", "首次检测到人后，记录无人时段"],
    ["noface", "有人但未检测到脸", "无人检测的子选项；可能是转头或遮挡"],
    ["overlap", "手与脸近似重叠", "根据二维范围估计，无法确认实际遮挡"],
    ["drink", "估计饮水", "手持杯瓶靠近嘴部、停留、撤离的完整周期"],
    ["gestureRecognition", "识别手势（点赞与比心等）", "与状态检测共用事件、提醒与时间轴"],
  ];
  return (
    <div className="shell">
      <header>
        <a href="./" className="brand">
          <span className="logo">
            <Activity size={24} />
          </span>
          PosePulse<span className="brand-sub">本地视觉观察</span>
        </a>
        <span className="privacy">
          <ShieldCheck size={15} /> 隐私优先 · 纯浏览器运行
        </span>
      </header>
      <main>
        <section className="intro">
          <div>
            <p className="eyebrow">YOUR SPACE. YOUR RHYTHM.</p>
            <h1>
              看见习惯，<span>找回节奏。</span>
            </h1>
            <p className="muted">
              用轻量的本地视觉观察，了解你与屏幕相处的时刻。
            </p>
          </div>
          <span className="session-tag">
            <span className={status === "running" ? "dot live" : "dot"} />
            {status === "running"
              ? evidence
                ? "正在观察"
                : "摄像头已开启"
              : status === "loading"
                ? "正在准备"
                : "待开始"}
          </span>
        </section>
        <div className="workspace">
          <section className="panel camera-panel">
            <div className="panel-title">
              <h2>
                <Camera size={18} /> 实时画面
              </h2>
              <span className="tiny">
                {latency && status === "running"
                  ? `${latency} ms / 采样`
                  : "本机推理"}
              </span>
            </div>
            <div className="viewport">
              <video
                ref={video}
                muted
                playsInline
                aria-label="摄像头实时预览"
                className={status === "idle" ? "invisible" : ""}
              />
              <LandmarkOverlay
                data={observer.overlays}
                face={settings.faceOverlay || settings.faceVerification}
                pose={settings.poseOverlay}
                mesh={settings.faceMesh}
                hands={settings.handsOverlay}
              />
              {status === "idle" && (
                <div className="camera-placeholder">
                  <div className="camera-symbol">
                    <ScanFace size={42} strokeWidth={1} />
                  </div>
                  <h3>给自己一个专注的空间</h3>
                  <p>开启摄像头后，观察将在你的设备上进行</p>
                  <span>不上传 · 不录制 · 不识别身份</span>
                </div>
              )}
              <div className="viewport-label">
                <span className="dot" />{" "}
                {status === "running"
                  ? evidence
                    ? "LIVE / 本地画面"
                    : "CAMERA / 等待新结果"
                  : "CAMERA / 未在观察"}
              </div>
              <div className="corner top-left" />
              <div className="corner bottom-right" />
            </div>
            <div className="camera-footer">
              <p role="status" aria-live="polite">
                {message}
              </p>
              <div className="flex gap-2">
                {status === "idle" ? (
                  <Button onClick={() => void observer.start()}>
                    <Camera size={16} /> 开启摄像头
                  </Button>
                ) : (
                  <Button variant="outline" onClick={() => observer.stop()}>
                    <CameraOff size={16} />{" "}
                    {status === "loading" ? "取消启动" : "停止观察"}
                  </Button>
                )}
              </div>
            </div>
            <p className="camera-restore-note">{observer.restoreNote}</p>
            <FaceVerificationPanel
              stage={observer.faceStage}
              capture={observer.capture}
              age={latency}
              reason={observer.resultReason}
              status={status}
              retry={observer.retryInference}
              multiFace={settings.multiFace}
              onMultiFace={(value) => toggle("multiFace", value)}
              handStage={observer.handStage}
              handStatus={observer.handStatus} runtime={observer.runtime}
              onCombined={() => setSettings((s) => enableFaceAndHands(s))}
            />
            <div className="overlay-controls" aria-label="关键点显示设置">
              <label>
                <Checkbox
                  checked={settings.handsOverlay}
                  onCheckedChange={(v) => {
                    if (v === true && settings.faceVerification)
                      setSettings((s) => enableFaceAndHands(s));
                    else toggle("handsOverlay", v === true);
                  }}
                />
                <span>
                  双手手指骨架 <small>蓝色 · 左右手模型标注</small>
                </span>
              </label>
              <label>
                <Checkbox
                  checked={settings.faceOverlay}
                  onCheckedChange={(v) => toggle("faceOverlay", v === true)}
                />
                <span>
                  脸部关键点 <small>青绿色</small>
                </span>
              </label>
              <label>
                <Checkbox
                  checked={settings.poseOverlay}
                  onCheckedChange={(v) => toggle("poseOverlay", v === true)}
                />
                <span>
                  身体姿态关键点 <small>金色 · 按需加载模型</small>
                </span>
              </label>
              <label>
                <Checkbox
                  checked={settings.ratio}
                  onCheckedChange={(v) => toggle("ratio", v === true)}
                />
                <span>
                  显示实时手脸比例 <small>独立于事件阈值</small>
                </span>
              </label>
            </div>
            {(settings.faceOverlay || settings.faceVerification) && (
              <div className="face-display-options">
                <label>
                  脸部显示样式{" "}
                  <select
                    aria-label="脸部显示样式"
                    value={settings.faceMesh ? "mesh" : "contours"}
                    onChange={(e) =>
                      toggle("faceMesh", e.target.value === "mesh")
                    }
                  >
                    <option value="mesh">完整面部网格 + 五官轮廓</option>
                    <option value="contours">仅五官与脸部轮廓</option>
                  </select>
                </label>
                <p role="status">
                  {observer.overlays?.face.length
                    ? `正在绘制 ${observer.overlays.face.length} 张脸 · ${observer.overlays.face[0].length} 个关键点`
                    : observer.analysis?.diagnostics.models.face === "error"
                      ? "脸部模型出错，展开诊断查看详情并重试"
                      : "脸部显示已开启，但当前没有有效关键点；请查看脸部模型状态、脸数与结果年龄"}
                </p>
              </div>
            )}
            <OcclusionPanel
              settings={settings}
              analysis={observer.analysis}
              latency={latency}
              status={status}
              change={toggle}
              retry={observer.retryInference}
              capture={observer.capture}
            />
          </section>
          <aside className="panel settings">
            <div className="panel-title">
              <h2>
                <SlidersHorizontal size={18} /> 检测与提醒
              </h2>
              <span className="tiny">随时调整</span>
            </div>
            <div className="settings-list">
              {options.map(([key, title, desc]) => (
                <label
                  key={key}
                  className={`setting ${key === "noface" ? "nested" : ""}`}
                >
                  <Checkbox
                    checked={!!settings[key]}
                    disabled={key === "noface" && !settings.empty}
                    onCheckedChange={(v) => toggle(key, v === true)}
                  />
                  <span>
                    <strong>
                      {title}
                      {key === "drink" && <em>启发式</em>}
                    </strong>
                    <small>{desc}</small>
                  </span>
                </label>
              ))}
              <label className="range-label" htmlFor="range">
                重叠事件阈值 <span>{settings.overlapThreshold}%</span>
              </label>
              <input
                id="range"
                type="range"
                min="1"
                max="60"
                step="1"
                value={settings.overlapThreshold}
                onChange={(e) => toggle("overlapThreshold", +e.target.value)}
                disabled={!settings.overlap}
              />
              <p className="tiny">
                {settingsSaved
                  ? "设置自动保存在本浏览器，刷新后恢复。"
                  : "浏览器存储不可用，设置仅在当前页面生效。"}{" "}
                调整设置会清除候选动作，累计统计保留；摄像头恢复仅限原标签页刷新并符合权限条件。
              </p>
            </div>
            <div className="notification">
              <label className="flex items-center gap-2 mb-3"><Checkbox checked={systemNotifications} onCheckedChange={v=>changeSystemNotifications(v===true)}/> 系统通知（全部检测事件）</label>
              <Button variant="outline" onClick={() => void notifications()}>
                <Bell size={15} /> 启用系统通知 <ArrowUpRight size={14} />
              </Button>
              <p role="status">{notice}</p>
              <p className="tiny" role="status">{systemNotifications?notificationDelivery:'系统通知已关闭；Sonner 提醒、独立音效与事件记录保留'}{notificationPreferenceSaved?'':'；通知偏好无法保存'}</p>
            </div>
          </aside>
        </div>
        <section className="panel snapshot-settings p-5 space-y-3" aria-label="本地事件截图">
          <h2>工作区 / 本地事件截图 <span className="tiny">默认关闭</span></h2>
          <p className="tiny">授权后，仅将新确认事件的新鲜摄像头画面保存到所选目录，按日期／事件类型归档。不上传，不补存历史；画面可能包含个人信息。刷新后需重新授权。</p>
          <div className="flex flex-wrap gap-3">
            <Button variant="outline" onClick={()=>void snapshots.choose().then(()=>refreshSnapshots(n=>n+1))}>{snapshots.enabled?'更换工作区目录':'连接到工作区'}</Button>
            {snapshots.enabled&&<Button variant="outline" onClick={()=>{snapshots.disable();refreshSnapshots(n=>n+1);}}>断开工作区</Button>}
          </div>
          <p role="status">{snapshots.message}</p>
          <p className="tiny">此工作区就是你选择的本地截图目录。仅在安全来源（HTTPS 或本机 localhost）且浏览器支持目录选择时可连接；权限取消或被拒绝时不会落盘。刷新后保持关闭，请重新连接。</p>
        </section>
        <section className="panel p-5 space-y-2" aria-label="饮水实时诊断">
          <h2>饮水实时诊断 <span className="tiny">仅本地文字，不保存或上传图像</span></h2>
          <p role="status" data-testid="drink-diagnostics">{!settings.drink?'饮水检测未开启':!evidence?'等待新鲜推理结果；请开启摄像头':engine.drinkPhase==='dwell'?'已确认靠嘴，等待容器可见撤离 350ms':engine.drinkPhase==='near'?`未达到确认时长：靠嘴至少 600ms；${evidence.drinkInfo?.reason??'正在确认'}`:engine.drinkPhase==='withdrawal'?'已确认，正在等待稳定撤离':engine.states.drink.count>0?`已记录 ${engine.states.drink.count} 次；${evidence.drinkInfo?.reason??'等待下一次'}`:evidence.drinkInfo?.reason??'等待容器、手与嘴部关联'}</p>
          <p className="tiny">容器候选（模型输出 ≥0.20，采用 ≥0.25）：{evidence?.drinkInfo?.candidates.join(' / ')||'无'} · 脸 {evidence?.drinkInfo?.faces??'未知'} · 手 {evidence?.drinkInfo?.hands??'未知'} · {evidence?.drinkInfo?.personSource??'等待人物关联'}</p>
          <p className="tiny" data-testid="drink-geometry">杯边缘到嘴唇最近距离 {evidence?.drinkInfo?.distancePx?.toFixed(1)??'未知'}px / 阈值 {evidence?.drinkInfo?.thresholdPx?.toFixed(1)??'未知'}px · 持杯 {evidence?.drinkInfo?.held?'已关联':'未关联'} · 靠嘴 {evidence?.drinkInfo?.near===true?'是':evidence?.drinkInfo?.near===false?'否':'未知'} · 嘴部参考 {evidence?.drinkInfo?.mouthSource??'无'}</p>
          <p className="tiny">靠近累计 {engine.drinkPhase==='near'?Math.max(0,Math.round((engine.last??0)-engine.nearAt)):engine.drinkPhase==='dwell'||engine.drinkPhase==='withdrawal'?'≥600':0}ms / 确认 600ms · 撤离累计 {engine.drinkPhase==='withdrawal'?Math.max(0,Math.round((engine.last??0)-engine.withdrawalAt)):0}ms / 确认 350ms</p>
          <p className="tiny">结果年龄 {latency}ms / 上限 {settings.resultMaxAgeMs}ms · 实际帧间隔 {evidence?.drinkInfo?.frameGapMs??'未知'}ms · 模型处理 {evidence?.drinkInfo?.processingMs??'未知'}ms · 推理后间隔 {settings.sampleMs}ms · 阶段 {engine.drinkPhase} · 已记录 {engine.states.drink.count} 次。仅本地文字诊断；模型完全未识别杯子时不会仅凭手碰脸推断饮水。</p>
        </section>
        <GesturePanel showEnableControl={false} enabled={settings.gestureRecognition} onEnabled={v=>toggle("gestureRecognition",v)} audio={audio} live={observer.gestureStatus} event={gestureEvent} reason={observer.handStatus?.reason}
          onHistory={showGestureHistory} historyCount={gestureCount}/>
        <section className="stats">
          <div className="stat">
            <span>
              <Users size={17} /> 当前人数
            </span>
            <strong>
              {settings.count ? (evidence?.people ?? "未知") : "已关闭"}
              <small>{settings.count && evidence ? "人" : ""}</small>
            </strong>
            <p>模型估计，可能漏检或重复检测</p>
          </div>
          <div className="stat">
            <span>
              <Clock3 size={17} /> 画面无人
            </span>
            <strong>
              {engine.states.empty.count}
              <small>次 / {duration(engine.states.empty.total)}</small>
            </strong>
            <p>
              {!settings.empty
                ? "检测未开启"
                : `当前 ${!evidence || evidence.people === null ? "未知" : duration(engine.states.empty.current)} · 仅统计有效时段`}
            </p>
          </div>
          <div className="stat">
            <span>
              <ScanFace size={17} /> 手脸近似重叠
            </span>
            <strong>
              {engine.states.overlap.count}
              <small>次</small>
            </strong>
            <p>
              {!settings.overlap
                ? "已关闭"
                : evidence?.overlap === null || !evidence
                  ? "当前未知"
                  : evidence.overlap
                    ? "当前接近 / 重叠"
                    : "当前未检测到重叠"}
            </p>
          </div>
          <div className="stat">
            <span>
              <Coffee size={17} /> 估计饮水
            </span>
            <strong>
              {engine.states.drink.count}
              <small>个完整周期</small>
            </strong>
            <p>
              {!settings.drink
                ? "检测未开启"
                : !evidence || evidence.drinkNear === null
                  ? "当前未知 · 需手持单个杯瓶与脸部线索"
                  : evidence.drinkNear
                    ? "杯瓶靠近嘴部 · 等待完整撤离"
                    : "杯瓶远离嘴部"}
            </p>
          </div>
        </section>
        <div className="bottom-grid">
          <section className="panel history" aria-labelledby="event-history-heading">
            <div className="panel-title">
              <h2 id="event-history-heading" ref={historyHeading} tabIndex={-1}>
                <History size={18} /> 事件记录 / 时间轴{" "}
                <span className="tiny">100 条事件 · 200 段人数状态</span>
              </h2>
              <Button
                variant="outline"
                onClick={() => {
                  feed.current!.clear();setHistory([]);peopleTimeline.clear();setIntervals([]);
                  try {
                    localStorage.removeItem(EVENTS_KEY);localStorage.removeItem(TIMELINE_KEY);
                    setHistorySaved(true);
                  } catch {
                    setHistorySaved(false);
                  }
                }}
              >
                清空全部记录
              </Button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 pb-3">
              <label className="tiny">记录筛选 <select aria-label="事件记录筛选" value={historyFilter} onChange={e=>setHistoryFilter(e.target.value)} className="rounded-lg border border-slate-600 bg-slate-900 px-2 py-2"><option value="all">全部事件</option><option value="gestures">仅手势确认</option><option value="behaviors">仅行为观察</option></select></label>
              <span className="tiny">手势 {gestureCount} 条 · 本地最近 100 条，共用一份记录</span>
              {!historySaved&&<p className="tiny" role="status">浏览器存储不可用，记录仅在当前页面保留。</p>}
            </div>
            {(!timelineSaved)&&<p className="tiny px-5" role="status">人数时间轴无法持久保存，仅本次页面保留。</p>}
            <GraphicalTimeline events={visibleHistory} intervals={historyFilter==='gestures'?[]:intervals}/>

          </section>
          <section className="panel details">
            <h2>观察摘要</h2>
            {(["noface"] as const).map((k) => (
              <div key={k}>
                <span>
                  {labels[k]}
                </span>
                <strong>
                  {engine.states[k].count} 次 ·{" "}
                  {duration(engine.states[k].total)}
                </strong>
                <small>
                  {!settings[k] || (k === "noface" && !settings.empty)
                    ? "已关闭"
                    : !evidence || evidence[k] === null
                      ? "当前未知"
                      : evidence[k]
                        ? "当前条件成立"
                        : "当前条件不成立"}
                </small>
              </div>
            ))}
            <p>
              这些是视觉线索，不是行为事实。光线、角度、遮挡与多人场景会影响结果；无法判定时显示未知。无脸不代表离开，零人是模型结果，不代表摄像头故障。
            </p>
          </section>
        </div>
        <footer>
          <ShieldCheck size={15} />{" "}
          事件和人数区间保存在本浏览器。仅主动授权后保存事件截图到本地目录，不上传画面。
          <span>PosePulse / 01</span>
        </footer>
      </main>
      <Toaster/>
    </div>
  );
}
const root = document.getElementById("root");
if (root)
  createRoot(root).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  );
