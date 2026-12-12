# 配置与同标签页刷新恢复

本地入口仍为 `http://127.0.0.1:5173/` 和 `https://posepulse.local:8443/`；本次未发布。配置按浏览器 origin 保存，因此 localhost 与 LAN HTTPS 的配置各自独立。

## 行为

- 检测/叠加开关、完整网格或轮廓样式、比例与时间阈值、单脸验证模式和运行位置自动保存在 `posepulse-settings-v1`。只保存允许的配置字段；类型或范围不正确的字段回到默认值，支持旧的无版本平铺配置。损坏/未知版本配置使用默认值，存储被阻止时当前页面仍可用并提示无法保存。
- 摄像头成功获得轨道并开始预览后，才在当前标签页的 sessionStorage 写入 `{version:1,running:true}` 运行意图。没有权限状态、媒体、图像、关键点或设备身份信息。
- 同一标签页真正 reload 时，先消费该意图，再查询浏览器 camera 权限。`granted` 才自动恢复；`denied` 或 `prompt` 不调用 getUserMedia，显示手动开启说明。权限无法查询时，仅基于同标签页此前成功启动和 reload 证据尝试一次标准 getUserMedia；失败就清除意图，不继续重试。页面处于后台时，恢复检查等回到前台才开始。
- 正常新导航、新标签页默认关闭摄像头，即使 opener 复制了 sessionStorage，也会清除继承的运行意图。没有 localStorage 事件、跨标签页命令或共享摄像头启动机制。
- 点击停止、取消、启动失败、轨道 ended 或权限撤销会清除运行意图。额外的负向 history.state 标记只表示“不要恢复”，防止旧 session key 删除失败时仍被误用；不会将 history 当作授权或正向启动证据，其他历史状态字段保留。
- pagehide、卸载和 React cleanup 只释放轨道、辅助读取器与推理，不把刷新误认为用户点击停止。StrictMode 的首轮 effect 会取消，自动恢复在后续任务开始；同步 start 锁和代次检查阻止重复 getUserMedia 与迟到响应。正在查询权限时用户停止也会取消后续启动。
- 浏览器 back/forward cache 返回与 reload 区分：已释放的摄像头保持关闭，并提示手动开启。刷新重置会话统计，事件文字历史仍按原逻辑保存。

## 本次验证

`npm test` 共 57 项通过（包括原有回归），TypeScript/Vite 静态构建通过。新增检查覆盖配置全量恢复、无版本迁移、非法/损坏数据、被阻止的存储、StrictMode 下每次 reload 一次请求、fresh/复制标签页、停止、拒绝/待确认权限、权限查询不支持时的一次尝试、撤销、异步检查期间停止、后台等待前台，以及删除旧意图失败时停止保护。

实际安装的 Chrome headless 经当前 LAN HTTPS 正常应用入口完成测试，输入是官方正样本绘制的真实 canvas MediaStream，未使用用户摄像头：

- 首次页面未启动，授权状态预设为 granted 也不会启动。
- 选择脸/手叠加、单脸验证、仅轮廓、main backend、60% 阈值，成功启动后 reload 全部恢复，且 reload 新文档只有一次 getUserMedia 调用，实际模型再次绘制 478 点。
- 停止后 reload 请求数为 0。
- opener 新标签页和该新标签页再次 reload 请求数均为 0。
- 模拟不支持 camera 权限查询时，一次 reload 尝试；模拟拒绝后下一次 reload 请求数为 0。

复现命令：`npm run check:reload`。默认测试 5173；`FACE_CHECK_BASE` 可指定 LAN 地址，`ALLOW_SELF_SIGNED_TEST=1` 仅允许独立测试上下文忽略当前代理的自签名证书错误，不修改系统/手机信任配置。

## 手机边界

真实 iPhone/Android 硬件权限与 autoplay 尚未实测。浏览器是否保留权限、是否允许非手势 getUserMedia/video.play、sessionStorage 是否在隐私模式可用，由浏览器控制。无法查询权限的浏览器在这次有依据的恢复尝试中仍可能显示自己的授权 UI，或要求用户点击；失败后应用只提供开启说明，不绕过提示或继续尝试。证书/安全上下文或 OS 权限有问题也不能由保存设置解决。

关闭标签页、浏览器清理或恢复会话、站点存储被清除、URL origin 改变，以及 back/forward 返回不承诺自动开启；无法确认导航类型时显示手动开启说明。未在真实手机后台重载或系统杀进程情形验证。浏览器原生权限不会被本应用保存或伪造。

参考：[sessionStorage 与 opener 复制](https://developer.mozilla.org/en-US/docs/Web/API/Window/sessionStorage)、[权限查询不支持时的 TypeError](https://developer.mozilla.org/en-US/docs/Web/API/Permissions/query)、[getUserMedia 权限与限制](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia)。
