# 本地观测契约 v1（后续自定义规则的输入）

当前只提供 typed observation 和示例；没有导入、eval、脚本执行或自定义规则引擎。类型与稳定名字位于 `src/observation.ts`，Worker 每次只对同一帧运行各个已启用模型一次，产出一个 `ObservationV1`。现有行为事件、诊断与显示均从它消费。它只在当前采样处理链与短时 React/Worker 内存中使用；不写 localStorage、文件、网络或事件历史。

## 帧与可用性

- `schema: "posepulse.observation"`，`version: 1`。
- `frame.capturedAtMs` 是主页面单调时钟毫秒；`timeOriginMs + capturedAtMs` 可换算近似墙钟。`frame.epoch` 在设置改变、可见性恢复或轨道 mute 时变化，旧 epoch 结果丢弃；它不是人的 ID。
- `frame.width/height` 是实际推理图像尺寸，`hiddenAtCapture` 表示采样时是否隐藏。诊断的“后台新结果”只在采样时隐藏且结果到达时仍隐藏、年龄有效时递增。
- `validForMs` 是结果最大年龄，默认 1800ms。超龄、乱序或停止后不能用于动作/叠加。规则还需验证模型字段和所需点可用，不能把缺失证据当作 false 或零。
- `coordinates: "normalized-unmirrored-top-left"`：x 向右，y 向下，按输入宽高归一化。模型原始关键点可能略超出 [0,1]；物体框也可能跨边界。显示时视频和 SVG 同时水平镜像并 contain 等比缩放；数据本身始终不镜像。
- `models.objects/face/hands/pose` 均使用 `{status, value, reason?}`。`observed` 配合 `value: []` 是有效零目标；`unobserved` 配合 `null` 是未启用；`error` 配合 `null` 是模型错误，不能用作“无人”。每次推理缺少的输出不会沿用上帧。

`models.objects.value`：`{label, score, box:{x,y,width,height}}[]`，来自已有 EfficientDet 一次输出，含 person、cell phone、cup、bottle 及其他 COCO 类别；框同样归一化。`models.face/pose.value` 是按目标分组的关键点数组，点包含 `x,y,z?`。只有姿态的 `visibility` 可作可见度线索；脸和手不暴露无意义的 visibility=0。z 的尺度/原点由各模型定义，不能将不同模型的 z 当作共享深度，二维距离须乘 width/height 后再比较像素长度或角度。

`models.hands.value`：`{landmarks, side: "Left"|"Right"|"Unknown", score}[]`。Left/Right 是模型推测的被摄者身体侧别，不是观察者屏幕的左右；本应用只对显示做镜像，因此不交换 side。文本反向补偿保持可读，位置随手骨架镜像。相机驱动若已经镜像原始输入或模型误分类，仍可能错侧；没有手的跨帧身份跟踪。

`evidence` 保留现有事件引擎的三值信号；`occlusion` 包含 `percent:number|null`、`reason`、`faceSource` 和 `faceAgeMs`。比例是脸凸包内被手凸包并集覆盖的 48×48 栅格估计，0 是真实测得的无投影重叠，null 是证据不足；不是物理遮挡概率。事件阈值不改变测量数值。临时使用最近脸轮廓仅限存在当前手、没有多人且年龄不超过配置上限（默认 900ms）；观测契约的 face 字段仍代表本帧实际输出，不伪造检测点。

## 关键点名字

- `FACE_POINTS`：noseTip=1、noseBridge=168、leftEyeOuter=33、leftEyeInner=133、rightEyeOuter=263、rightEyeInner=362、leftIrisCenter=468、rightIrisCenter=473、upperLip=13、lowerLip=14、chin=152、forehead=10。使用前检查数组长度。完整面部拓扑使用 SDK 官方 `FACE_LANDMARKS_TESSELATION`；五官使用官方眼、眉、虹膜、嘴、脸轮廓，鼻部边取自该官方三角拓扑的鼻部索引子集。
- `POSE_NAMES`（33 个）顺序与 SDK 一致，11/12 肩，13/14 肘，15/16 腕，23/24 髋，25/26 膝，27/28 踝，29/30 跟，31/32 足尖；完整列表在类型模块。
- `HAND_NAMES`（每手 21 个）0 wrist；1–4 拇指 cmc/mcp/ip/tip；5–8 食指 mcp/pip/dip/tip；9–12 中指；13–16 无名指；17–20 小指。8/12/16/20 为各指尖，4 为拇指尖。连线用官方 `HAND_CONNECTIONS`，身体使用官方 `POSE_CONNECTIONS`。

## 将来规则的声明式示例（当前不执行）

```json
{
  "name": "手靠近鼻子",
  "requires": ["face", "hands"],
  "when": {
    "distancePx": ["hands[*].index_tip", "face[0].noseTip"],
    "ltFaceWidthRatio": 0.15
  },
  "sustainMs": 700,
  "releaseMs": 600,
  "onUnknown": "cancelCandidate"
}
```

```json
{
  "name": "左肘弯曲后手停留在嘴边",
  "requires": ["pose", "face", "hands"],
  "all": [
    {
      "angleDeg": [
        "pose[0].left_shoulder",
        "pose[0].left_elbow",
        "pose[0].left_wrist"
      ],
      "lt": 70
    },
    {
      "distancePx": ["hands[side=Left].wrist", "face[0].upperLip"],
      "ltFaceWidthRatio": 0.5
    }
  ],
  "sustainMs": 1000,
  "onUnknown": "cancelCandidate"
}
```

这些只是拟议数据示例，不是已支持的导入格式。距离在像素空间计算，角度需三点有效且姿态点有足够 visibility；持续时间仅累计连续有效帧，遇到缺帧/超龄/epoch 变化应取消候选。多人、目标对应关系和左右手误判需将来规则层显式处理，不应直接用数组顺序充当身份。

## 标准来源

- [MediaPipe Hand Landmarker：输出与被摄者侧别](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker)
- [MediaPipe Face Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker)
- [MediaPipe Pose Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker)
- [MediaStreamTrackProcessor](https://developer.mozilla.org/en-US/docs/Web/API/MediaStreamTrackProcessor)：不同浏览器暴露的 realm 不一致。当前特性检测桌面 Chromium 的 Window API；不支持或失败时回退到视频时间戳/帧回调，不会伪造帧或绕过后台限制。
