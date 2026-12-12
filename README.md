# PosePulse

PosePulse runs entirely in the browser with local MediaPipe inference, seven gestures, 13 bundled Earshot cues, Sonner notifications and saved settings. See the feature notes linked below for behavior and device limitations.

中文、响应式、纯浏览器的视觉习惯观察工具。React + TypeScript + Vite，Tailwind CSS、shadcn/ui 风格的可编辑 Radix Button/Checkbox 组件及 Lucide 图标。无需账户或后端，不上传或录制摄像头画面，不做人脸身份识别或生物特征匹配。

## 本地使用

需要 Node.js 22.12+（推荐 Node 24 LTS）与 npm。

```sh
npm ci
npm run dev
```

访问终端显示的 `http://127.0.0.1:5173/`，首次点击「开启摄像头」后授权。主机的准备脚本首次下载并校验固定的 Google 官方模型；浏览器从应用同源加载模型和 WASM，手机运行无需连接 Google。模型加载失败有独立错误与重试入口，保留已授权摄像头。只有原标签页刷新且满足权限条件时尝试恢复先前明确启动的摄像头。系统通知需点击「启用系统通知」，被拒绝时应用内提醒、事件记录与统计继续工作，浏览器或操作系统仍可能抑制系统通知。

点击「停止观察」、取消启动、卸载页面或摄像头轨道结束会释放原媒体轨道、辅助克隆轨道、帧读取器与 Worker。后台切换或窗口失焦不会停止或重新申请已授权的摄像头；浏览器仍可能暂停供帧，缺帧时显示未知，返回后恢复采样。刷新页面会重置会话统计；本浏览器最多保留 100 条事件文字、类型和时间，可点击「清空记录」。不开麦克风。

## 检测规则与限制

默认开启人数、离开/无人、手脸近似重叠事件与实时比例显示。脸部、身体、双手叠加独立切换且默认关闭；身体使用按需加载的 Pose Landmarker Lite。

| 项目             | 实现与边界                                                                                                                                                                                                                                                              |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 当前人数         | EfficientDet Lite0 的 person 检测框数，置信度至少 0.45，最多 20 个物体结果；并非精确人口统计。零表示模型未检测到人，摄像头失败和过期结果显示未知。关闭人数显示不影响其他规则所需的人体检测。                                                                            |
| 画面无人         | 仅在当前连续观察段中曾检测到人后触发。持续至少 700ms 确认事件，600ms 稳定恢复才结束。启动时空画面不计离开。                                                                                                                                                             |
| 有人但未检测到脸 | 无人检测的嵌套选项。有人且 Face Landmarker 未检出脸，不能解释为离开。转头、逆光与遮挡都可能触发。                                                                                                                                                                       |
| 手脸近似重叠     | 显示手凸包并集占脸凸包的近似二维面积百分比；无手时可为真实 0%，证据不足显示具体未知原因。与事件阈值独立，默认 5% 持续 700ms 产生事件。支持短时最近脸轮廓（默认 900ms，仅当前有手），不把人体模型漏检直接作为比例未知条件；多人仍未知。                                  |
| 疑似看手机       | 单人单脸、检测到 cell phone，物体中心靠近脸，且鼻与眼的竖向几何差超过阈值。没有眼动/注视模型，不能确认看屏幕，正脸拿手机等也可能误报。记录次数和有效持续时间。                                                                                                          |
| 估计饮水         | 单人单脸、单个连续可见 cup/bottle。相邻采样中心位移小于画面归一化 0.25；必须先见到远离嘴部，再靠近嘴、停留至少 1 秒、最后仍可见地稳定撤离至少 600ms 才计一次。物体丢失、跳变、多人、脸丢失、中断均取消周期。不是实际吞咽/饮水量检测，物体检测框中心与嘴的距离只是近似。 |

各已启用模型处理同一张 ImageBitmap，在 Worker 串行推理一次，完成后关闭 bitmap。每次仅有一帧在途，默认推理后间隔 250ms、结果最大年龄 1800ms，均可在本地诊断调校。支持时从原轨道的辅助克隆通过 MediaStreamTrackProcessor 读取 VideoFrame，与视频预览绘制无关；每帧消费或丢弃后立即 close，不支持时使用视频时间戳和 requestVideoFrameCallback 尽力采样。重复/过期帧、缺帧不产生事件，后台被浏览器暂停不冒充检测；诊断展示帧来源与后台新结果计数。只在相邻两次有效正证据且事件已确认后累加时长，不回填去抖期或失联时间。

`Engine.update` 生成的同一事件源驱动会话计数、应用内提醒、系统通知与本地历史。系统通知有独立 10 秒冷却，不会影响事件计数或记录。饮水只在撤离完成时产生事件。没有录像、帧或关键点存储。未知并不代表动作未发生。

遮挡、运动模糊、光照、取景、相机方向、设备算力、多人关联与模型训练分布会影响可靠性。以上功能供个人辅助观察，不能用于健康诊断、考勤或对人的决定。启发式手机和饮水的真实摄像头准确率尚未验证。

## 模型与资产来源

运行时使用锁定的 `@mediapipe/tasks-vision@0.10.32`。`npm ci` 的 postinstall 从此包复制 WASM/JS 到 `public/wasm/`，生产构建一并部署，不依赖外部 JS CDN。predev/prebuild 用 esbuild 将推理入口打包为 classic Worker，兼容 MediaPipe WASM loader 的 `importScripts`（避免 module Worker 加载器限制），且不修改上游包。Worker 的绝对 WASM 资源路径由页面传入，支持静态子路径。模型文件从 Google 官方公开存储下载，版本固定为 1：

- [EfficientDet Lite0 float16](https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/float16/1/efficientdet_lite0.tflite)
- [Face Landmarker float16](https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task)
- [Pose Landmarker Lite float16](https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task)
- [Hand Landmarker float16](https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task)
- [MediaPipe Web 设置与浏览器支持](https://ai.google.dev/edge/mediapipe/solutions/setup_web)、[Object Detector](https://ai.google.dev/edge/mediapipe/solutions/vision/object_detector)

这些下载会向 Google 发送常规资源请求（例如 IP），不携带摄像头内容。首次下载需要可访问上述域名；不承诺离线模型缓存。MediaPipe 软件与模型应遵守上游各自的许可及模型说明。面部关键点仅用于几何位置，未生成或保存身份模板。

## 验证与部署

```sh
npm test
npm run build
npm run preview
```

将完整 `dist/` 上传到任意 HTTPS 静态托管（例如 GitHub Pages、Cloudflare Pages、Netlify）。Vite 使用相对 base，可部署到仓库子路径；保留 assets 与 wasm 目录，正确提供 `.wasm` MIME `application/wasm`。直接双击 HTML 的 `file://` 方式不支持媒体/Worker 运行。应用没有服务器 API 或环境密钥。默认不自动开启 GitHub Pages，以免更改仓库设置。

已验证 TypeScript 与生产构建、状态机回放、正常 UI 的 DOM 渲染、默认选项、摄像头权限拒绝、取消启动后迟到的流释放、通知拒绝时回退、嵌套开关。具体记录见 [VERIFICATION.md](VERIFICATION.md)。CI 对每次 push/PR 执行 `npm ci`、测试、构建。

原工作区未被更改或初始化 Git；原 HTML/JS/CSS 原型逐字保存在 `legacy/`，项目约定 `AGENTS.md` 原样保留。沿用了原型的本地 MediaPipe、手脸几何估计、低频采样及提醒思路；改用统一同帧证据、明确生命周期和独立事件状态机，避免旧原型异步结果混用与过期脸数据。

## 关键点叠加与本地诊断

摄像头下方分别开启「脸部关键点」「身体姿态关键点」「双手手指骨架」；脸部可选「完整面部网格 + 五官轮廓」或「仅五官与脸部轮廓」。全部使用 SDK 官方拓扑并与镜像预览等比对齐，过期/停止立即清空。脸部 visibility 不是姿态可见度，不能用该字段的默认 0 过滤脸部点。

「诊断与本地调校」提供各模型状态和数量、结果年龄、脸部参考来源、事件阈值、手轮廓外扩、脸部保持时间、结果年龄上限及采样间隔。改动无需刷新，候选与旧 epoch 结果会清除，累计统计保留；按需启用模型，不重复推理，已加载模型保留到停止会话后释放。

Vite 开发模式自动 watch Worker 及依赖，成功重建后刷新页面，避免旧 public/inference.js；源代码联调刷新会中断当前摄像头会话，需要再次点击开启。生产构建仍由 prebuild 生成同一 classic Worker。

稳定的 typed observation、关键点名称映射、左右手含义与未来规则示例见 [OBSERVATION.md](OBSERVATION.md)；尚未实现自定义规则导入或执行。

## Reproducible runtime assets

The four pinned models in `public/models/` are included in Git. `npm run prepare:models` verifies each byte count and SHA-256 against `assets/*model*.json` and downloads only missing or invalid files. `npm ci` copies WASM from the locked MediaPipe package; `predev` and `prebuild` bundle the inference worker. Generated WASM, workers, build output, browser fixtures, test artifacts, certificates and Python caches are excluded from Git.

The 13 runtime MP3 files in `public/sounds/` are included and checked against `assets/earshot-report.json`. Python/Earshot/FFmpeg are only needed to regenerate sounds, not to run or build the app. For optional regeneration, create `.venv/earshot`, install `assets/earshot-toolchain.txt`, install FFmpeg, and run `scripts/generate-earshot.py --work test-results/earshot-candidates`.

Feature notes: [Unified runtime](UNIFIED-RUNTIME.md), [Gestures and sounds](EARSHOT-GESTURES.md), [Notifications](GESTURE-NOTIFICATIONS.md), [Sonner](SONNER-NOTIFICATIONS.md), [Reload restoration](RELOAD-RESTORATION.md), [Observation contract](OBSERVATION.md). Historical LAN addresses in these notes use the placeholder `posepulse.local`; configure your own HTTPS host and certificate for phone testing.
