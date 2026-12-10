import React, { useRef, useState } from "react";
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
import { defaults, labels, type Settings, type PulseEvent } from "./engine";
import { useObserver } from "./use-observer";
import "./style.css";
const storage = "posepulse-events-v1";
function loadHistory(): PulseEvent[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(storage) || "[]");
    return Array.isArray(value)
      ? value
          .filter(
            (e) =>
              e &&
              typeof e.id === "string" &&
              typeof e.at === "number" &&
              Object.hasOwn(labels, e.kind) &&
              typeof e.message === "string",
          )
          .slice(0, 100)
      : [];
  } catch {
    return [];
  }
}
const duration = (ms: number) =>
  `${Math.floor(ms / 60000)
    .toString()
    .padStart(2, "0")}:${Math.floor((ms / 1000) % 60)
    .toString()
    .padStart(2, "0")}`;
export function App() {
  const [settings, setSettings] = useState(defaults);
  const [history, setHistory] = useState(loadHistory);
  const [notice, setNotice] = useState("尚未启用系统通知");
  const cooldown = useRef(0);
  const observer = useObserver(settings, (events) => {
    setHistory((prev) => {
      const next = [...events, ...prev].slice(0, 100);
      try {
        localStorage.setItem(storage, JSON.stringify(next));
      } catch {
        /* Session remains usable without storage. */
      }
      return next;
    });
    setNotice(events.map((e) => e.message).join(" · "));
    if (
      Date.now() - cooldown.current > 10000 &&
      "Notification" in window &&
      Notification.permission === "granted"
    ) {
      cooldown.current = Date.now();
      try {
        new Notification("PosePulse 观察提醒", {
          body: events.map((e) => e.message).join(" · "),
        });
      } catch {
        setNotice("系统通知不可用，事件已显示在应用中。");
      }
    }
  });
  const { video, engine, evidence, status, message, latency } = observer;
  const toggle = (key: keyof Settings, value: boolean | number) =>
    setSettings((s) => ({ ...s, [key]: value }));
  async function notifications() {
    if (!("Notification" in window)) {
      setNotice("浏览器不支持系统通知，应用内提醒始终可用。");
      return;
    }
    try {
      const p = await Notification.requestPermission();
      setNotice(
        p === "granted"
          ? "系统通知已启用 · 10 秒提醒冷却"
          : "系统通知未授权 · 继续使用应用内提醒",
      );
    } catch {
      setNotice("系统通知不可用 · 继续使用应用内提醒");
    }
  }
  const options: [keyof Settings, string, string][] = [
    ["count", "当前人数", "显示画面内模型检测到的人数"],
    ["empty", "离开与画面无人", "首次检测到人后，记录无人时段"],
    ["noface", "有人但未检测到脸", "无人检测的子选项；可能是转头或遮挡"],
    ["overlap", "手与脸近似重叠", "根据二维范围估计，无法确认实际遮挡"],
    ["phone", "疑似看手机", "手机靠近脸部与头部几何线索"],
    ["drink", "估计饮水", "杯瓶靠近、停留、撤离的完整周期"],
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
              ? "正在观察"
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
                {status === "running" ? "LIVE / 本地画面" : "CAMERA / 未在观察"}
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
          </section>
          <aside className="panel settings">
            <div className="panel-title">
              <h2>
                <SlidersHorizontal size={18} /> 检测设置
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
                      {(key === "phone" || key === "drink") && <em>启发式</em>}
                    </strong>
                    <small>{desc}</small>
                  </span>
                </label>
              ))}
              <label className="range-label" htmlFor="range">
                手脸范围扩展 <span>{Math.round(settings.range * 100)}%</span>
              </label>
              <input
                id="range"
                type="range"
                min="0"
                max="0.6"
                step="0.05"
                value={settings.range}
                onChange={(e) => toggle("range", +e.target.value)}
                disabled={!settings.overlap}
              />
              <p className="tiny">调整设置会清除当前候选动作，累计统计保留。</p>
            </div>
            <div className="notification">
              <Button variant="outline" onClick={() => void notifications()}>
                <Bell size={15} /> 启用系统通知 <ArrowUpRight size={14} />
              </Button>
              <p role="status">{notice}</p>
            </div>
          </aside>
        </div>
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
                  ? "当前未知 · 需连续可见单个杯瓶与脸"
                  : evidence.drinkNear
                    ? "杯瓶靠近嘴部 · 等待完整撤离"
                    : "杯瓶远离嘴部"}
            </p>
          </div>
        </section>
        <div className="bottom-grid">
          <section className="panel history">
            <div className="panel-title">
              <h2>
                <History size={18} /> 事件记录{" "}
                <span className="tiny">本机最近 100 条</span>
              </h2>
              <Button
                variant="outline"
                onClick={() => {
                  setHistory([]);
                  try {
                    localStorage.removeItem(storage);
                  } catch {
                    /* optional storage */
                  }
                }}
              >
                清空记录
              </Button>
            </div>
            {history.length ? (
              <ol>
                {history.map((e) => (
                  <li key={e.id}>
                    <span className="event-icon">
                      <Activity size={15} />
                    </span>
                    <span>
                      {e.message}
                      <small>
                        规则触发 ·{" "}
                        {e.kind === "drink" ? "完整周期" : "持续至少 0.7 秒"}
                      </small>
                    </span>
                    <time>{new Date(e.at).toLocaleString("zh-CN")}</time>
                  </li>
                ))}
              </ol>
            ) : (
              <div className="empty-history">
                <History size={26} />
                <p>新的观察，从这里开始</p>
                <small>满足检测条件后，事件会自动出现在这里。</small>
              </div>
            )}
          </section>
          <section className="panel details">
            <h2>观察摘要</h2>
            {(["noface", "phone"] as const).map((k) => (
              <div key={k}>
                <span>
                  {labels[k]}
                  {k === "phone" ? "（启发式）" : ""}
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
          仅保存事件文字与时间到本浏览器。画面与关键点不持久保存。
          <span>PosePulse / 01</span>
        </footer>
      </main>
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
