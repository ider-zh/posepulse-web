# PosePulse

中文、响应式、纯浏览器的视觉习惯观察工具。React + TypeScript + Vite，Tailwind CSS、shadcn/ui 风格的可编辑 Radix Button/Checkbox 组件及 Lucide 图标。无需账户或后端，不上传或录制摄像头画面，不做人脸身份识别或生物特征匹配。

## 本地使用

需要 Node.js 22.12+（推荐 Node 24 LTS）与 npm。

```sh
npm ci
npm run dev
```

访问终端显示的 `http://127.0.0.1:5173/`，点击「开启摄像头」后授权。初次启动会下载 Google 官方模型，需要互联网；下载失败会显示错误并释放摄像头，可检查网络后重试。没有隐式摄像头或通知权限请求。通知被拒绝时应用内提醒、事件记录与统计继续工作。系统通知需点击「启用系统通知」，浏览器或操作系统仍可能抑制通知。

点击「停止观察」、取消启动、后台切换、卸载页面、摄像头断开或推理超时都会释放媒体轨道与 Worker。刷新页面会重置会话统计；本浏览器最多保留 100 条事件文字、类型和时间，可点击「清空记录」。无痕或存储不可用时仍可使用当前会话。不开麦克风。

## 检测规则与限制

默认开启人数、离开/无人、手脸近似重叠；其他选项默认关闭。

| 项目             | 实现与边界                                                                                                                                                                                                                                                              |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 当前人数         | EfficientDet Lite0 的 person 检测框数，置信度至少 0.45，最多 20 个物体结果；并非精确人口统计。零表示模型未检测到人，摄像头失败和过期结果显示未知。关闭人数显示不影响其他规则所需的人体检测。                                                                            |
| 画面无人         | 仅在当前连续观察段中曾检测到人后触发。持续至少 700ms 确认事件，600ms 稳定恢复才结束。启动时空画面不计离开。                                                                                                                                                             |
| 有人但未检测到脸 | 无人检测的嵌套选项。有人且 Face Landmarker 未检出脸，不能解释为离开。转头、逆光与遮挡都可能触发。                                                                                                                                                                       |
| 手脸近似重叠     | 单人且恰好一张脸时，手关键点进入脸的二维包围范围。范围可扩展脸宽的 0–60%。只反映投影重叠，不判断真实接触或遮挡。多人或脸不可用时未知。                                                                                                                                  |
| 疑似看手机       | 单人单脸、检测到 cell phone，物体中心靠近脸，且鼻与眼的竖向几何差超过阈值。没有眼动/注视模型，不能确认看屏幕，正脸拿手机等也可能误报。记录次数和有效持续时间。                                                                                                          |
| 估计饮水         | 单人单脸、单个连续可见 cup/bottle。相邻采样中心位移小于画面归一化 0.25；必须先见到远离嘴部，再靠近嘴、停留至少 1 秒、最后仍可见地稳定撤离至少 600ms 才计一次。物体丢失、跳变、多人、脸丢失、中断均取消周期。不是实际吞咽/饮水量检测，物体检测框中心与嘴的距离只是近似。 |

所有模型处理同一张 `ImageBitmap`，在 Worker 内同步串行执行，完成后关闭 bitmap。主线程仅有一帧在途，每轮结果后等待 250ms；推理年龄超过 1800ms 的结果丢弃。画面时间戳不前进时立即清除跟踪并显示未知，3 秒停滞后停止。检测间隔超过 1800ms、设置变化、停止或失去证据均清除候选与当前时段。只在相邻两次有效正证据且事件已确认后累加时间，不回填去抖期、不把停机和失联时间算进统计，因此是保守的有效观察时长。当前无人时长与累计无人时长分别展示。

`Engine.update` 生成的同一事件源驱动会话计数、应用内提醒、系统通知与本地历史。系统通知有独立 10 秒冷却，不会影响事件计数或记录。饮水只在撤离完成时产生事件。没有录像、帧或关键点存储。未知并不代表动作未发生。

遮挡、运动模糊、光照、取景、相机方向、设备算力、多人关联与模型训练分布会影响可靠性。以上功能供个人辅助观察，不能用于健康诊断、考勤或对人的决定。启发式手机和饮水的真实摄像头准确率尚未验证。

## 模型与资产来源

运行时使用锁定的 `@mediapipe/tasks-vision@0.10.32`。`npm ci` 的 postinstall 从此包复制 WASM/JS 到 `public/wasm/`，生产构建一并部署，不依赖外部 JS CDN。predev/prebuild 用 esbuild 将推理入口打包为 classic Worker，兼容 MediaPipe WASM loader 的 `importScripts`（避免 module Worker 加载器限制），且不修改上游包。Worker 的绝对 WASM 资源路径由页面传入，支持静态子路径。模型文件从 Google 官方公开存储下载，版本固定为 1：

- [EfficientDet Lite0 float16](https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/float16/1/efficientdet_lite0.tflite)
- [Face Landmarker float16](https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task)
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
