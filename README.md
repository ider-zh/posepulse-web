# PosePulse

PosePulse runs entirely in the browser with local MediaPipe inference, seven gestures, 13 bundled Earshot cues, Sonner notifications and saved settings. See the feature notes linked below for behavior and device limitations.

检测入口与系统通知现已统一。图形时间轴使用同一时间坐标，上方为人数连续色带，下面为饮水、手势与状态事件点；支持最近 30 分钟、1 小时、6 小时、24 小时、7 天，以及向前／向后查看，刻度和密集事件聚合随容器宽度调整。点击标记可逐条查看发生时间与截图结果。断帧及未观测间隔显示未知，最近 100 条事件与 200 段人数状态保存在本浏览器。看手机检测已停用，既往手机事件隐藏，其余历史保留。

「连接到工作区」就是选择本地截图目录：默认关闭，点击时通过原生 `showDirectoryPicker({mode:'readwrite'})` 请求读写授权，连接后显示实际目录名并可更换或断开。新确认事件的 JPEG 按本地日期／事件类型保存到该目录，时间轴显示保存中、成功、跳过或失败。取消、拒绝、不支持或磁盘写入失败不影响事件；刷新后需重新连接，不静默落盘、不补存历史、不上传图像。需支持 File System Access 的桌面浏览器与 localhost／HTTPS 来源。使用步骤与边界见 [TIMELINE-SNAPSHOTS.md](TIMELINE-SNAPSHOTS.md)。

中文、响应式、纯浏览器的视觉习惯观察工具。React + TypeScript + Vite，Tailwind CSS、shadcn/ui 风格的可编辑 Radix Button/Checkbox 组件及 Lucide 图标。无需账户或后端，不上传或录制摄像头画面，不做人脸身份识别或生物特征匹配。

## 本地使用

需要 Node.js 22.12+（推荐 Node 24 LTS）与 npm。

```sh
npm ci
npm run dev
```

访问终端显示的 `http://127.0.0.1:5173/`，首次点击「开启摄像头」后授权。四个模型已随仓库提供，准备脚本校验固定哈希，缺失或损坏时才重新下载；浏览器从应用同源加载模型和 WASM。模型加载失败有独立错误与重试入口，保留已授权摄像头。只有原标签页刷新且满足权限条件时尝试恢复先前明确启动的摄像头。全部事件共用一个系统通知开关；权限由「启用系统通知」按钮申请，被拒绝时应用内提醒、事件记录与统计继续工作。

点击「停止观察」、取消启动、卸载页面或摄像头轨道结束会释放原媒体轨道、辅助克隆轨道、帧读取器与 Worker。后台切换或窗口失焦不会停止或重新申请已授权的摄像头；浏览器仍可能暂停供帧，缺帧时显示未知，返回后恢复采样。刷新页面会重置会话统计；本浏览器最多保留 100 条事件文字、类型和时间，可点击「清空记录」。不开麦克风。

## 检测规则与限制

默认开启人数、离开/无人、手脸近似重叠事件与实时比例显示。脸部、身体、双手叠加独立切换且默认关闭；身体使用按需加载的 Pose Landmarker Lite。

| 项目             | 实现与边界                                                                                                                                                                                                                                                              |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 当前人数         | EfficientDet Lite0 的 person 检测框数，置信度至少 0.45；模型最多输出 40 个物体候选。不是精确人口统计。零表示模型未检测到人，摄像头失败和过期结果显示未知。关闭人数显示后不新增已知人数区间，其余规则仍可使用人物证据。 |
| 画面无人         | 仅在当前连续观察段中曾检测到人后触发。持续至少 700ms 确认事件，600ms 稳定恢复才结束。启动时空画面不计离开。                                                                                                                                                             |
| 有人但未检测到脸 | 无人检测的嵌套选项。有人且 Face Landmarker 未检出脸，不能解释为离开。转头、逆光与遮挡都可能触发。                                                                                                                                                                       |
| 手脸近似重叠     | 显示手凸包并集占脸凸包的近似二维面积百分比；无手时可为真实 0%，证据不足显示具体未知原因。与事件阈值独立，默认 5% 持续 700ms 产生事件。支持短时最近脸轮廓（默认 900ms，仅当前有手），不把人体模型漏检直接作为比例未知条件；多人仍未知。                                  |
| 看手机检测       | 已停用；既往手机事件不在时间轴显示，其余历史保留。 |
| 估计饮水         | cup、bottle、wine glass 候选分数至少 0.25，需容器与手、单脸嘴部关联；人物模型漏为 0 时可用单脸补充关联。按实际推理帧宽高换算像素距离，比较容器边缘与上下唇及嘴角，支持侧拿和倾斜接触。靠嘴至少 600ms 后确认，可从有效靠嘴输入起步，稳定可见撤离 350ms 才记录一次。最近嘴部／持杯参考最多 1100ms；不确定容器期间最多保留 min(1600ms, 结果有效期) 的候选，缺失时间不计入确认。无杯瓶的手碰脸不计饮水，多人、长期丢失与过期帧重置候选。 |

各已启用模型处理同一张 ImageBitmap，在 Worker 串行推理一次，完成后关闭 bitmap。每次仅有一帧在途，默认推理后间隔 250ms、结果最大年龄 1800ms，均可在本地诊断调校。支持时从原轨道的辅助克隆通过 MediaStreamTrackProcessor 读取 VideoFrame，与视频预览绘制无关；每帧消费或丢弃后立即 close，不支持时使用视频时间戳和 requestVideoFrameCallback 尽力采样。重复/过期帧、缺帧不产生事件，后台被浏览器暂停不冒充检测；诊断展示帧来源与后台新结果计数。只在相邻两次有效正证据且事件已确认后累加时长，不回填去抖期或失联时间。

`Engine.update` 与手势状态机生成的同一事件流驱动会话计数、应用内提醒、系统通知、本地历史与可选截图。系统通知有独立 10 秒冷却，不会影响事件计数或记录。饮水只在撤离完成时产生事件。默认不保存画面，主动授权截图后仅将新事件帧写入所选本地目录。未知并不代表动作未发生。

「饮水实时诊断」只显示本地文字：容器类别／分数、杯边缘到嘴距离及阈值（px）、持杯与靠嘴状态、当前／最近嘴参考、靠近与撤离累计毫秒、人物关联、实际帧间隔与处理耗时、当前阶段和已记录次数。可据此区分无容器、缺手脸、未靠嘴、确认不足、已确认与已记录；不会采集或回传诊断图像。实际采样周期包含模型耗时与配置的推理后间隔，短于该周期的动作可能完全落在两帧之间。透明杯完全未被物检识别时不靠裸手推断饮水。

遮挡、光照、取景、相机方向、设备算力与模型训练分布会影响可靠性。横竖帧与嘴角接触等可复现几何门槛已修复，仍未确认机主的真实摄像头饮水动作已全部识别；这不是吞咽、饮水量或健康诊断。

## 模型与资产来源

运行时使用锁定的 `@mediapipe/tasks-vision@0.10.32`。`npm ci` 的 postinstall 从此包复制 WASM/JS 到 `public/wasm/`，生产构建一并部署，不依赖外部 JS CDN。predev/prebuild 用 esbuild 将推理入口打包为 classic Worker，兼容 MediaPipe WASM loader 的 `importScripts`（避免 module Worker 加载器限制），且不修改上游包。Worker 的绝对 WASM 资源路径由页面传入，支持静态子路径。模型文件从 Google 官方公开存储下载，版本固定为 1：

- [EfficientDet Lite0 float16](https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/float16/1/efficientdet_lite0.tflite)
- [Face Landmarker float16](https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task)
- [Pose Landmarker Lite float16](https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task)
- [Hand Landmarker float16](https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task)
- [MediaPipe Web 设置与浏览器支持](https://ai.google.dev/edge/mediapipe/solutions/setup_web)、[Object Detector](https://ai.google.dev/edge/mediapipe/solutions/vision/object_detector)

缺失或损坏的模型下载会向 Google 发送常规资源请求（例如 IP），不携带摄像头内容。完整检出包含全部模型，首次安装 npm 依赖仍需网络。MediaPipe 软件与模型应遵守上游各自的许可及模型说明。面部关键点仅用于几何位置，未生成或保存身份模板。

## 验证与部署

```sh
npm test
npm run build
npm run preview
```

将完整 `dist/` 上传到任意 HTTPS 静态托管（例如 GitHub Pages、Cloudflare Pages、Netlify）。Vite 使用相对 base，可部署到仓库子路径；保留 assets 与 wasm 目录，正确提供 `.wasm` MIME `application/wasm`。直接双击 HTML 的 `file://` 方式不支持媒体/Worker 运行。应用没有服务器 API 或环境密钥。默认不自动开启 GitHub Pages，以免更改仓库设置。

已验证 TypeScript 与生产构建、状态机回放、正常 UI 的 DOM 渲染、默认选项、摄像头权限拒绝、取消启动后迟到的流释放、通知拒绝时回退、嵌套开关。具体记录见 [VERIFICATION.md](VERIFICATION.md)。CI 对每次 push/PR 执行 `npm ci`、测试、构建。

原 HTML/JS/CSS 原型逐字保存在 `legacy/`，项目约定 `AGENTS.md` 保留。实现使用统一同帧证据、明确生命周期和独立事件状态机，避免异步结果混用与过期脸数据。

## Cloudflare Pages（Git 集成）

连接 `ider-zh/posepulse-web`，生产分支 `main`。按照 [Cloudflare 构建配置](https://developers.cloudflare.com/pages/configuration/build-configuration/) 设置：

| 参数 | 值 |
| --- | --- |
| Framework preset | React (Vite) |
| Root directory | 留空，使用 Git 仓库根目录；本项目不是 monorepo 子目录 |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Node | `24`（仓库 `.node-version` 与 GitHub CI 一致；也可显式设置构建变量 `NODE_VERSION=24`） |
| 应用环境变量／Secrets | 无；不需要 API Key 或服务端 |

使用 Pages 自动安装 npm 依赖即可；不要禁用 npm 生命周期脚本。postinstall 复制锁定 MediaPipe 的 WASM/JS，prebuild 校验四个已提交模型并生成 classic Worker，Vite 将 Worker、WASM、模型、13 个 MP3 和 `_headers` 一起复制到 dist。若选择手动安装模式，按 [构建镜像说明](https://developers.cloudflare.com/pages/configuration/build-image/) 设置 `SKIP_DEPENDENCY_INSTALL=1`，并将构建命令改为 `npm ci && npm run build`；常规模式无需此变量。应用最低 Node 22.12，建议明确使用 24，与 CI 保持一致。

当前最大单文件为 `wasm/vision_wasm_internal.wasm`，11,453,626 bytes（约 10.92 MiB），低于 [Pages 单文件 25 MiB 限制](https://developers.cloudflare.com/pages/platform/limits/#file-size)。模型、WASM 与音效均使用同源相对路径；`public/_headers` 为模型设置 `application/octet-stream`、WASM 设置 `application/wasm`、Worker/loader 设置 JavaScript MIME、音效设置 `audio/mpeg`，避免把资源重写成 HTML。只上传完整 dist，勿上传本机证书、测试输出或个人截图。

Pages HTTPS 允许摄像头权限请求；本地目录授权能力仍取决于浏览器。localStorage、通知与目录权限按 origin 隔离，本机偏好不会自动迁移到 Pages 域名。此任务只准备参数与代码，没有创建或发布 Cloudflare 项目。

当前验证包括单元／DOM 回归、构建、图形时间范围与聚合边界、真实 Chrome 合成摄像头到饮水时间轴和 OPFS JPEG 写入（目录授权模拟）、真实 MediaPipe 在官方无容器输入上的反例，以及真实手部／物体模型与 Sonner、13 个音效解码播放。原生操作系统目录选择器、机主真实饮水正例与手机硬件准确率仍需人工复测。

## 关键点叠加与本地诊断

摄像头下方分别开启「脸部关键点」「身体姿态关键点」「双手手指骨架」；脸部可选「完整面部网格 + 五官轮廓」或「仅五官与脸部轮廓」。全部使用 SDK 官方拓扑并与镜像预览等比对齐，过期/停止立即清空。脸部 visibility 不是姿态可见度，不能用该字段的默认 0 过滤脸部点。

「诊断与本地调校」提供各模型状态和数量、结果年龄、脸部参考来源、事件阈值、手轮廓外扩、脸部保持时间、结果年龄上限及采样间隔。改动无需刷新，候选与旧 epoch 结果会清除，累计统计保留；按需启用模型，不重复推理，已加载模型保留到停止会话后释放。

Vite 开发模式自动 watch Worker 及依赖，成功重建后刷新页面，避免旧 public/inference.js；源代码联调刷新会中断当前摄像头会话，需要再次点击开启。生产构建仍由 prebuild 生成同一 classic Worker。

稳定的 typed observation、关键点名称映射、左右手含义与未来规则示例见 [OBSERVATION.md](OBSERVATION.md)；尚未实现自定义规则导入或执行。

## Reproducible runtime assets

The four pinned models in `public/models/` are included in Git. `npm run prepare:models` verifies each byte count and SHA-256 against `assets/*model*.json` and downloads only missing or invalid files. `npm ci` copies WASM from the locked MediaPipe package; `predev` and `prebuild` bundle the inference worker. Generated WASM, workers, build output, browser fixtures, test artifacts, certificates and Python caches are excluded from Git.

The 13 runtime MP3 files in `public/sounds/` are included and checked against `assets/earshot-report.json`. Python/Earshot/FFmpeg are only needed to regenerate sounds, not to run or build the app. For optional regeneration, create `.venv/earshot`, install `assets/earshot-toolchain.txt`, install FFmpeg, and run `scripts/generate-earshot.py --work test-results/earshot-candidates`.

Feature notes: [Unified runtime](UNIFIED-RUNTIME.md), [Gestures and sounds](EARSHOT-GESTURES.md), [Notifications](GESTURE-NOTIFICATIONS.md), [Sonner](SONNER-NOTIFICATIONS.md), [Reload restoration](RELOAD-RESTORATION.md), [Observation contract](OBSERVATION.md). Historical LAN addresses in these notes use the placeholder `posepulse.local`; configure your own HTTPS host and certificate for phone testing.
