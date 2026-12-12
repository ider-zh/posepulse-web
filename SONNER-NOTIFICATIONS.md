# Sonner 事件通知本地交付（2026-12-11）

本次未推送远程，原摄像头适配、手势视觉效果、Earshot 音效、本地日志、系统通知授权与冷却均保留。`AGENTS.md` 未修改。

## 实现与操作

- 使用真实 `sonner@2.0.8`，精确版本写入 package.json 和 lock。新增 `src/components/ui/sonner.tsx`，依据 [官方 Radix Sonner 文档](https://ui.shadcn.com/docs/components/radix/sonner) 与 [shadcn/ui Tailwind v4 包装模板](https://ui.shadcn.com/r/styles/new-york-v4/sonner.json) 适配，使用 Sonner 原组件和 Lucide 图标。应用固定深色主题，直接使用现有 Tailwind 主题色，不引入 Next、next-themes 或第二套 Toast 库。
- `App` 根部只挂一个 Toaster。桌面右上，手机顶部安全区加 16px 边距，最多显示两个通知；实际移动视口检查未遮挡摄像头停止按钮。通知约 4 秒，可用「关闭通知」按钮关闭，支持 Sonner 的 Alt+T 聚焦。文字包含手势／检测名称和确认时间；系统 reduced motion 下不做进出动画。
- 只有 `EventFeed.accept()` 返回的新规范事件才进入 `showLiveEventToasts()`。七种手势用 success Toast，行为检测用 info Toast；ID 为 `posepulse-event:<原事件 ID>`，共用原去重入口和本地日志，未新增事件来源或重复存储。识别保持期重复回调、已关闭 Toast 的同一事件再次送入，都不会再次显示。
- 旧的 4 秒自定义手势临时提醒及其计时器已移除；旧侧栏不再承接行为事件文案。保留实时识别／确认状态、检测面板、权限与音频状态。实时手势状态文本不再作为第二个事件 live region，事件播报由 Sonner 承担；原手势卡片事件效果仍独立保留。
- 历史加载、刷新、筛选、配置变更和声音试听都不调用 Toast 入口，不补发旧记录。OS 通知仍独立使用原有显式授权流程，识别不申请权限；OS 冷却、拒绝或失败不影响 Sonner 或日志。音效失败也不阻止事件记录和 Toast。

复测：打开 `http://127.0.0.1:5173/`，刷新后开启摄像头与「识别手势」，保持任一支持手势确认；顶部应出现 Sonner，卡片保留确认状态和原效果，记录仍只有一条。松开后可再次确认。启用其他行为检测后，确认事件也走同一 Sonner。音效试听、查看旧历史和刷新不应产生通知。

## 验证与证据

- 安装包与官方 npm 元数据 SHA512 完整性一致；lock 的 resolved 仍为官方 npm URL。`npm ls sonner next-themes next --depth=0` 仅列出 sonner 2.0.8。未改变 npm 凭据或 registry 配置。
- `npm test`：16 文件、94 项通过。新增／改造回归实际挂载真实 Sonner 并查询其 Toast DOM，不 mock Sonner：七种手势与行为事件、稳定 ID、重复批次／回调、一个 Toaster 根节点、关闭后的同事件不重现、旧历史静默、日志持久化、OS 权限／冷却／失败以及音效预览静默。测试仅补齐 jsdom 缺失的 matchMedia；关闭按钮通过 click 事件验证，实际渲染仍由 Sonner 执行。
- `npm run build`：TypeScript 和静态构建通过。主 JS 为 514.56 KB（gzip 165.89 KB），Vite 发出超过 500 KB 的单包体积提示，未构建失败；没有引入新的服务端依赖。
- `scripts/check-gesture-browser.mjs` 在本机 5173 正常入口，以桌面 Chrome 的 390×844 touch 视口，使用官方图像组成动态 canvas MediaStream，经真实 Worker／WASM／HandLandmarker 确认四次手势，再经真实 ObjectDetector 检测到人、随后检测空画面，确认一个行为事件。实际渲染 **5 个 Sonner Toast（4 手势 + 1 行为）**，仅一个根节点，1 次摄像头请求、5 次音效播放（含试听）、0 次通知权限请求、无页面错误；Native Notification API 为受控模拟。旧记录刷新后保留 4 条手势和 1 条行为，没有 Toast／音效补播。
- 实测 Toast 背景 rgb(12,20,27)，动画 none、transition 0s，摄像头停止按钮与 Toast 矩形不重叠。已查看移动截图，名称、时间与关闭按钮可读。测试夹具修正了人数文本含单位的等待条件，并等待多帧有效的人物结果完成模型预热，再测试离开；空场景逐帧变化以提供真实的新 canvas 帧，未伪造模型或生产摄像头结果。
- 音效浏览器检查继续验证全部 13 个真实文件的解码、播放、选择恢复与零音量；增加了实际 Sonner DOM 为空的断言，确认试听不产生 Toast、日志或系统通知。

保存的本地证据（测试输入均为公开官方夹具，不是机主摄像头）：

- [手势通知截图](test-results/sonner/gesture.png)
- [行为通知截图](test-results/sonner/behavior.png)
- [浏览器结果摘要](test-results/sonner/browser.json)

复跑浏览器：先 `npm run prepare:models`，再 `npm run check:gestures` 与 `npm run check:sounds`。默认使用 5173；通过 `FACE_CHECK_BASE` 可改为已确认可达的 LAN 地址。自签名证书场景的 `ALLOW_SELF_SIGNED_TEST=1` 只影响隔离测试上下文。

## LAN 环境与未验证边界

原 `https://posepulse.local:8443/` 在本次早期仍可用于实际手势 Toast 检查并截屏；最终验证期间网络改变，当前 WLAN 为 `??????`，旧 IP 已不在本机网卡，旧 8443 代理仍绑定旧 IP，旧 URL 不再可达。协调会话已核实当前为公用网络，并向机主确认切回原网络还是允许重新开放；本次没有擅自更改网络、重新开放服务或改证书。最终完整模型／Toast 结果来自仍正常的 5173，应与 LAN 重新验证分开理解。

未验证实际手机浏览器／刘海安全区、真实摄像头准确率、实际 OS 横幅或扬声器听感。浏览器视口模拟不替代手机硬件验证；原有这些边界仍保留。网络恢复后可在同一应用版本重跑 LAN 检查。
