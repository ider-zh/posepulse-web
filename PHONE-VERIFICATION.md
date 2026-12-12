# 手机脸部验证（本地交付，未发布）

此文保留历史排查证据；手动手机验证和运行位置开关已由统一自动入口取代。当前复测请使用 [UNIFIED-RUNTIME.md](UNIFIED-RUNTIME.md)，旧设置会迁移到脸部与手部共存的普通模式。

## 立即复测

刷新 `https://posepulse.local:8443/`，勾选摄像头下方「单脸手机验证（仅脸部模型）」，再开启摄像头。已经开启的摄像头可直接切换模式，无需重开或再次授权。该模式使用同一个 pinned Face Landmarker，`VIDEO / detectForVideo`、最多 1 张脸，自动显示面部网格；暂停其他模型与行为检测。退出模式恢复原有设置。

界面显示模型源 URL、下载/字节校验/初始化/就绪/推理阶段、采样和 Worker 已收帧数、脸数、点数、推理用时、接收时年龄及缺失原因。点击「重试推理（保留摄像头）」会重建推理实例，保留授权流与原摄像头轨道。Worker 运行位置明确报 OffscreenCanvas/WebGL2 错误时，可选择「主线程兼容验证（前台）」；该选项只在单脸验证模式使用，不将主线程性能等同于 Worker。

## 同源模型

- 手机 URL：`https://posepulse.local:8443/models/face_landmarker.task`
- HTTP 200，`Content-Type: application/octet-stream`
- 3,758,596 字节
- SHA-256：`64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff`
- 原始来源：`https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task`

`assets/face-model.json` 固定来源、长度和哈希。电脑运行 `npm run prepare:face` 准备文件，predev/prebuild 自动执行；已存在且哈希正确时不访问外网。运行时只从当前站点加载脸部模型，前端再次校验字节数和 SHA-256；不自动回退 Google。手机在单脸模式不需要访问 Google，WASM/JS 也来自当前站点。其他普通检测模型仍保留原有来源。

Vite 的该 `.task` 路由显式返回二进制 MIME，缺失时返回 404 文本而非 SPA HTML。生产静态部署也应把 `.task` 设为 `application/octet-stream`。模型文件在 `public/models/`，不提交大二进制；构建时由固定脚本准备并复制到 dist。

## 正样本与已完成的真实浏览器检查

在电脑运行 `npm run check:face`，需要已安装 Chrome。准备脚本从 MediaPipe 官方资产下载固定的 `portrait.jpg`（176,561 字节，SHA-256 `a6f11efaa834706db23f275b6115058fa87fc7f14362681e6abe14e82749de3e`），只用于本地测试；不是用户图像。

手机也可打开 `https://posepulse.local:8443/face-check.html`，点击「运行正样本验证」，无需摄像头权限。`?backend=main` 是主线程兼容测试。测试页与正常应用共用实际模型加载器、Worker、WASM、观测契约和面部叠加组件。它发送 3 个有真实递增时间戳的正样本帧，过期首帧不会伪造为新鲜输出。

本次使用这台电脑上安装的真实 Chrome headless，经实际 LAN HTTPS 地址验证：

- Worker：1 脸、478 点、可绘制完整网格，最终结果年龄 104ms；其他模型未启用，无页面错误或外部请求。
- 主线程：1 脸、478 点、可绘制网格，最终结果年龄 62ms；其他模型未启用，无页面错误或外部请求。
- 正常 `/` 入口：仅将 `getUserMedia` 替换为官方人像绘制的真实 canvas MediaStream，其余应用、采样、Worker、WASM、模型、ObservationV1 和 React 绘制路径全部实际执行；检测到 1 脸、478 点。重试推理与切到主线程后仍是原轨道，getUserMedia 总调用次数为 1，停止可正常执行。

该 HTTPS 代理证书未被电脑的 Windows/curl 默认信任；上述独立测试上下文显式忽略了该自签名测试证书错误，未修改系统或手机的信任配置。因此测试证明实际 HTTPS 资源传输和模型执行，不证明手机证书信任状态正常。

## 已复现与仍待证实

已复现：最初同源模型路径 HTTP 200 却返回 `text/html` SPA 页面，未部署本地模型；现已修正，并通过真实 LAN 下载哈希与浏览器内哈希校验。原代码还依赖外部 Google 模型来源，单脸验证现在没有这个依赖。但没有观测用户手机原始请求失败日志，不能把“手机无法访问 Google”断言为唯一原因。

没有在实际 iPhone/Safari 上执行本次模型，也没有用用户真实摄像头验证精度。官方 Web 示例列出 iOS 16+，不等于本应用所有 Worker 路径在所有 iOS 版本都受支持。上游记录过 Safari Worker 的 OffscreenCanvas/WebGL 和 document 回退问题；本版本显式提供 canvas、探测 Worker WebGL2，并在失败时显示具体信息，提供已在桌面真实验证的 HTMLCanvasElement 主线程前台路径。不是按浏览器名称盲目更换模型或保证兼容。

若手机正样本通过而摄像头仍零脸，应进一步查看采样帧是否增长、画面是否新鲜、脸在画面中的大小和光线，以及结果年龄；若点数有 478 但不绘制，检查年龄/显示状态。若下载校验通过但初始化失败，记录显示的具体 WebGL/WASM 错误。无需发送摄像头画面或关键点。

参考：[官方 Face Landmarker Web 示例要求](https://github.com/google-ai-edge/mediapipe-samples/blob/main/examples/face_landmarker/js/README.md)、[detectForVideo API](https://ai.google.dev/edge/api/mediapipe/js/tasks-vision.facelandmarker)、[上游 iOS Worker 问题](https://github.com/google-ai-edge/mediapipe/issues/5292)。
