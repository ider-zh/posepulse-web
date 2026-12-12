# 验证记录

最新 Sonner 增量：16 文件、94 项测试和构建通过；本机真实 Chrome／模型链路渲染 4 个手势 Toast 与 1 个行为 Toast，单根节点、无重复或刷新补播、移动端停止按钮不被遮挡。当前 LAN 网络地址变化未恢复，不能把本机结果当作最终 LAN 验证；截图、数据与边界见 [SONNER-NOTIFICATIONS.md](SONNER-NOTIFICATIONS.md)。

最新手势通知／日志增量：16 文件、93 项测试通过，构建通过；真实 LAN 浏览器手模型链路确认 4 条记录、1 次受控 Notification API 尝试与 0 次权限申请，刷新记录保留且无旧提醒补播，13 音效试听不生成事件。OS 通知 API 为受控模拟，实机横幅未验证；详见 [GESTURE-NOTIFICATIONS.md](GESTURE-NOTIFICATIONS.md)。

最新 Earshot／七手势增量：15 个测试文件、85 项通过；构建通过。26 个真实生成候选筛选为 13 个单声道 MP3、95,233 字节，编码后统一响度检查与全部文件浏览器解码／播放通过；正常入口实际 HandLandmarker 点赞、食指向上与 V 字到事件、视觉及所选音效链路通过。详细来源、测量和手机听感／准确率边界见 [EARSHOT-GESTURES.md](EARSHOT-GESTURES.md)，以下较早阶段的原始正弦音与三手势记录为历史行为。

最新统一入口／手势音效增量：13 文件 75 项测试和构建通过；实际 LAN HTTPS 的桌面 Chrome 竖屏动态图像流验证脸＋双手、自动 Worker 回退、保留轨道、配置迁移和刷新恢复；真实 HandLandmarker 点赞正反例到事件和 Web Audio 调度验证通过。详细证据与 Android/iOS 未验证边界见 [UNIFIED-RUNTIME.md](UNIFIED-RUNTIME.md)。以下记录为历史阶段，其中平台选择与手机隔离 UI 已被移除。

最新配置/刷新恢复增量：57 项测试及构建通过，并通过实际 LAN HTTPS 正常入口的 Chrome/canvas MediaStream 测试，验证配置恢复、每次刷新一次摄像头调用、停止不恢复、复制的新标签页不启动和权限查询不支持时的一次尝试；详见 [RELOAD-RESTORATION.md](RELOAD-RESTORATION.md)。真实手机权限与自动播放限制仍需现场验证。

## 最新手机验证增量

单元/DOM 回归已扩展到 42 项；TypeScript 与静态构建通过。新增真实 Chrome 正样本检查通过实际 `https://posepulse.local:8443/` 的 Worker 与主线程路径，均为 1 脸、478 点、有效网格且无外部请求。正常应用入口也通过真实 canvas MediaStream 正样本验证，重试及兼容路径切换保持同一轨道和一次 getUserMedia 调用（测试替代输入，不是真实权限对话框）。已明确区分这些真实浏览器/合成视频检查与尚未验证的手机硬件摄像头、iOS 行为；详见 [PHONE-VERIFICATION.md](PHONE-VERIFICATION.md)。

此前“没有浏览器正样本验证”的限制已由上述独立 headless Chrome 测试补足；用户手机、移动端视觉和实际隐藏标签页仍未验证。历史检查如下。

日期：2026-12-10。本节记录本仓库当时的本地联调增强，保持原有 `http://127.0.0.1:5173/` Vite 服务可用，当时未推送该批改动。`AGENTS.md` 和 `legacy/` 未改动；后续发布记录见本文末尾。

## 本次自动检查

- `npm test`：6 个文件，37 项通过。
- `npm run build`：TypeScript、classic Worker 生成和 Vite 静态生产构建通过。
- 正常 5173 入口、main/use-observer 源模块、`inference.js`、WASM loader 和 WASM 均 HTTP 200；WASM MIME 为 `application/wasm`。
- 5173 返回的 Worker 内容与当前重新生成的 `public/inference.js` 一致，包含新 Observation v1 协议。
- 新增 Pose Landmarker Lite 固定版本官方模型地址 HEAD HTTP 200；其余模型地址在初始版本已验证。
- 本次未新增依赖；初始版本 `npm ci` 与全部依赖 `npm audit` 为 0 漏洞。锁文件、AGENTS 和原型未改动。

覆盖检查：

- 原有离开、去抖、累计/当前计时、未知/中断、完整饮水撤离周期与权限失败回归仍通过。
- 已知 50%/100% 手脸面积、双手并集不重复计数、无手/不重叠真实 0%、无效/缺失/多脸/多人物证据、近期脸部轮廓有效与过期、人体模型漏检不抑制同帧脸手测量、事件阈值不改变实时比例。
- 仅脸、仅身体、仅手、关闭事件但显示比例时，模型需求分别独立，不重复推理。
- SVG source viewBox 与 contain 等比缩放、独立图层、低姿态可见度过滤、缺失结果清空、478 个脸点 visibility=0 仍绘制、官方网格及眼/虹膜/鼻/唇/脸轮廓、双手骨架与可读镜像侧别标签。
- 标准 worker v1 结果 → hook → 实际 overlay 组件的合成端到端路径。
- 相同摄像头轨道在 visibilitychange 后不 stop、不再次 getUserMedia、回到前台恢复采样；显式停止释放，轨道 ended 不自动重启；mute 与画面冻结独立提示。
- 模拟 `document.hidden` 和 ReadableStream/VideoFrame 的 TrackProcessor 新帧：预览时间不前进也可更新检测、累计后台新结果；无新帧时不产生新推理/无人事件，超龄结果与叠加清空；显式停止释放辅助克隆和原轨道。
- 帧时间戳重复、挂起后旧排队帧拒绝；新帧恢复时重新建立时间基准。
- Observation v1 的 observed 空数组、unobserved null 与 error null 可区分；超龄/未来叠加拒绝；脸/身体/手的稳定名称映射完整。

## 根因与修复

原版本没有百分比测量或 UI，只有受“恰好一人”限制的重叠布尔值。现以二维脸凸包和手凸包并集估计面积，比例与事件阈值独立；多人关联仍明确未知，脸部短期估计默认最长 900ms，不伪造本帧脸部点。

面部点不绘制的可复现代码原因：已安装 MediaPipe 的 landmark 解码将未设置 visibility 变成 0，旧 SVG 共用身体 `visibility >= 0.5` 过滤器，导致整张脸被移除。脸和手现在只按有限坐标绘制，并在观测契约中去掉无意义 visibility；身体仍使用可见度过滤。新增标准拓扑连线和绘制状态反馈。

后台摄像头关闭的原因是应用 visibilitychange 主动 stop，以及原三秒冻结即 stop 的路径。现保留授权流，尽力从 feature-detected Window MediaStreamTrackProcessor 的辅助克隆读取真实 VideoFrame，不依赖 preview repaint。缺帧、mute、ended 和未知分别提示。仅在浏览器仍提供实际新帧时继续推理，不绕过暂停/权限限制，不在用户停止后重启。

## 本地验收步骤

1. 打开/刷新 `http://127.0.0.1:5173/`，点击开启摄像头。代码热更新本身会刷新会话，需要重新点一次开启；正常切换标签页无需重开或再授权。
2. 摄像头下方独立开启「脸部关键点」「身体姿态关键点」「双手手指骨架」。脸部显示样式默认「完整面部网格 + 五官轮廓」，可切到仅轮廓。手的左右标注按被摄者身体侧别，显示镜像不交换该标签；模型仍可能误判。
3. 查看实时比例，拿开手应可显示 0%；提高事件阈值仍应保留低比例。展开「诊断与本地调校」检查模型状态/数量、比例原因、时间窗口、帧来源与后台新结果。
4. 切到其他标签停留，再回来查看后台新结果是否增加；若浏览器暂停供帧，应为未知且缺帧不计事件，原轨道保留。点击停止后相机与辅助读取应释放。

Vite 现在 watch Worker 及其依赖，构建成功才通知刷新。测试模式排除该 watcher，避免测试进程不能退出。

## 尚未验证

本轮 CUA browser host 仍返回 `The browser access host is unavailable`，PosePulse 原生 Chrome 窗口抓取返回 minimized。没有获得实际浏览器截图或真实隐藏标签页的视频推理验证，也没有录制用户画面。上述隐藏页检查是 mocked DOM/帧流，不是实际 Chromium 后台行为证明。协调者转述用户已确认前台恢复，但真实后台供帧、手机设备视觉对齐、实际眼/手/姿态精度和通知送达仍需用户现场验证。

观测契约及未来声明式规则示例见 [OBSERVATION.md](OBSERVATION.md)；未提供自定义规则导入/执行功能。

## Baseline publication verification ? 2026-12-12

Verified a clean export of the Git index in an isolated temporary directory: `npm ci` (0 vulnerabilities), `npm test` (16 files / 94 tests passed), and `npm run build` (TypeScript + Vite passed). Four local model byte counts and SHA-256 hashes passed the pinned preparation checks; all 13 bundled MP3 hashes passed the asset tests. Vite reports an advisory for a JavaScript chunk above 500 kB. No new phone hardware verification is claimed.

The committed snapshot includes all source, manifests, lockfile, pinned models and runtime sounds. Generated WASM/worker files are reproduced from dependencies; fixture downloads and Python caches are excluded. Local account paths and LAN addresses were removed or replaced with documented placeholders. Secret-pattern and filename checks found no private keys, local proxy certificates or credential files in the staged snapshot. Remote history is retained by a normal fast-forward push.

## Timeline, workspace screenshots and drinking diagnostics — 2026-12-12

The final staged snapshot was exported to an isolated directory and verified with `npm ci` (0 vulnerabilities), 20 test files / 115 passing tests, and TypeScript + Vite production build. The clean dist contains 26 files, including four hash-verified models, 13 hash-verified MP3s, four package-matching WASM/loader files, the inference Worker and Cloudflare `_headers`; no browser fixtures. Every file is below 25 MiB; the largest is `wasm/vision_wasm_internal.wasm` at 11,453,626 bytes. A Vite JavaScript chunk above 500 kB remains an advisory.

Real Chrome on the normal `http://127.0.0.1:5173/` entry passed the synthetic camera/observation-to-drink timeline path, click-triggered simulated directory authorization with real OPFS JPEG write, interrupted-frame unknown state, screenshot-off/no-replay after reload, 390px layout and served Worker/disk equality. The graph shares one time axis across people, drinking and gestures, offers 30m/1h/6h/24h/7d ranges, resizes ticks and clusters, and exposes individual event/screenshot details. Unit tests cover range boundaries, dense aggregation, known/unknown intervals, settings migration and screenshot failure paths.

Real MediaPipe on the official woman_hands image canvas produced one face and two hands, correctly reported no vessel and recorded zero drinks. Warm processing took approximately 460–760ms per sample in that run; the 250ms setting is an additional post-inference gap. Real HandLandmarker/ObjectDetector fixtures also passed four gesture episodes plus one behavior event through a single Sonner root, independent sound and shared log, with no replay. All 13 MP3s decoded and played in Chrome; zero volume was silent. An earlier gesture check timed out during ongoing development, and the diagnostic rerun completed successfully.

Reproducible geometry tests cover pixel-aspect consistency in portrait/landscape, lip-corner/tilted-container contact, a container beside the face, bare hands without a vessel, short sips, intermittent evidence and bounded lip/grip occlusion. They establish code-level fixes, not a measured real-camera drinking accuracy result. The user's reported camera drinking positive remains unconfirmed; no private camera images were collected. The native OS directory picker remains a manual step; the automated OPFS write used simulated authorization and must not be described as a native-directory authorization test. Cloudflare settings were documented against official build/image/limits docs; no Cloudflare deployment was created.
