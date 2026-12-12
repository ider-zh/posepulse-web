import type { Settings } from "./engine";
import type { Analysis } from "./occlusion";
import { Button } from "./components/ui/button";
import type { CaptureDiagnostics } from "./media-frames";
type Props = {
  settings: Settings;
  analysis: Analysis | null;
  latency: number;
  status: string;
  change: (key: keyof Settings, value: number) => void;
  retry: () => void;
  capture?: CaptureDiagnostics;
};
export function OcclusionPanel({
  settings,
  analysis,
  latency,
  status,
  change,
  retry,
  capture,
}: Props) {
  const value = analysis?.occlusion;
  const controls: [keyof Settings, string, number, number, number, string][] = [
    ["overlapThreshold", "重叠事件阈值", 1, 60, 1, "%"],
    ["range", "手部轮廓外扩", 0, 0.2, 0.01, "脸宽比例"],
    ["faceHoldMs", "最近脸部轮廓有效期", 0, 1500, 100, "ms"],
    ["resultMaxAgeMs", "采样结果最大年龄", 500, 3000, 100, "ms"],
    ["sampleMs", "推理完成后采样间隔", 100, 1000, 50, "ms"],
  ];
  return (
    <section className="occlusion-panel" aria-label="实时手脸比例与诊断">
      <div className="ratio-heading">
        <div>
          <h2>
            手 / 脸投影面积 <span>近似遮挡比例</span>
          </h2>
          <p>
            {!settings.ratio
              ? "比例显示已关闭；重叠事件开关独立控制"
              : (value?.reason ??
                (status === "idle"
                  ? "未开始观察，没有可用模型结果"
                  : "等待同帧脸部与手部模型结果"))}
          </p>
        </div>
        <output aria-label="实时近似遮挡比例">
          {!settings.ratio
            ? "已关闭"
            : value?.percent === null || value?.percent === undefined
              ? "未知"
              : `${value.percent.toFixed(1)}%`}
        </output>
      </div>
      <p className="ratio-caption">
        {settings.overlap
          ? `事件阈值 ≥ ${settings.overlapThreshold}% · 持续 700ms 确认`
          : "重叠事件已关闭，实时比例仍独立测量"}{" "}
        · 二维手部凸包 / 脸部凸包，无真实深度或接触判断
      </p>
      <details className="local-diagnostics">
        <summary>
          诊断与本地调校{" "}
          <span>后台新结果 {capture?.hiddenResults ?? 0} · Observation v1</span>
        </summary>
        <dl className="model-counts">
          {(
            [
              ["objects", "people", "人数"],
              ["face", "faces", "脸"],
              ["hands", "hands", "手"],
              ["pose", "poses", "身体姿态"],
            ] as const
          ).map(([model, count, label]) => (
            <div key={model}>
              <dt>{label}</dt>
              <dd>
                {analysis?.diagnostics.counts[count] ?? "—"}
                <small>
                  {!analysis
                    ? "等待"
                    : { off: "未启用", ready: "模型正常", error: "模型错误" }[
                        analysis.diagnostics.models[model]
                      ]}
                </small>
              </dd>
            </div>
          ))}
        </dl>
        {capture && (
          <p className="tiny">
            帧来源：
            {capture.source === "track-processor"
              ? "MediaStreamTrackProcessor（独立于预览绘制）"
              : "视频时间戳 / 帧回调"}{" "}
            · 已采样 {capture.acceptedFrames} · 丢弃过期/重复帧{" "}
            {capture.droppedFrames}
            <br />
            {capture.note}
            。后台新结果只在页面隐藏且收到有效新帧推理时增加；缺帧不会当作无人或动作。
          </p>
        )}
        <p className="tiny">
          接收时结果年龄 {analysis ? `${latency}ms` : "未知"} · 脸部来源{" "}
          {value?.faceSource === "current"
            ? "同帧"
            : value?.faceSource === "recent"
              ? `最近 ${value.faceAgeMs}ms`
              : "未知"}{" "}
          · 事件恢复去抖 600ms
        </p>
        {controls.map(([key, label, min, max, step, unit]) => (
          <label className="tuning-control" key={key}>
            <span>
              {label}
              <output>
                {key === "range"
                  ? `${Math.round(Number(settings[key]) * 100)}% 脸宽`
                  : `${settings[key]} ${unit}`}
              </output>
            </span>
            <input
              type="range"
              aria-label={label}
              min={min}
              max={max}
              step={step}
              value={Number(settings[key])}
              onChange={(e) => change(key, Number(e.target.value))}
            />
          </label>
        ))}
        <p className="tiny">
          外扩为 0 时测量原始投影凸包面积。提高事件阈值不会隐藏低比例或
          0%；多人无法关联、模型未启用或结果过期会显示未知。手指张开时凸包可能高估。
        </p>
        {analysis?.diagnostics.errors.length ? (
          <div className="model-error" role="status">
            <p>{analysis.diagnostics.errors.join(" · ")}</p>
            <Button variant="outline" onClick={retry}>
              重试模型（保留摄像头）
            </Button>
          </div>
        ) : null}
      </details>
    </section>
  );
}
