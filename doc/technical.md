# Technical

## 1. 技术栈

- Vite 6 + TypeScript 5，工程构建 `base: "./"`。
- Three.js 0.174 WebGLRenderer、OrbitControls、GLTFLoader、AnimationMixer 与 Raycaster。
- Lottie Web 5.13 用于复原原作入口动画。
- DOM/CSS 负责入口、节目单式标题、平台 HUD、Google Material `touch_app` 幽灵手、拨杆定位环、三轮机械计数窗、漆木积分仪表、排行榜、局部暖灯、纸票与错误恢复。
- Web Audio API 合成拉杆、启动、轮盘 tick、结果与第三次高潮音效。
- `IntersectionObserver`、Page Visibility API 和动态 `import()` 控制信息流预加载资源。
- `public/aigram-bridge.js` 连接 Aigram 排行榜、跨用户主页与 `score_beat` 通知 API；浏览器直开时不请求平台接口。

## 2. 目录结构

- `index.html`：画布、入口、节目单标题、HUD、幽灵手、拨杆定位环、三轮计数窗、积分仪表、冠军入口、完整榜单和错误状态的 DOM 合同。
- `src/main.ts`：可见区激活、动态加载、基线/产品分流、幽灵演示、三轮计分、排行榜与恢复。
- `src/CarnivalExperience.ts`：原 GLB 加载、材质映射、相机、OrbitControls、拉杆命中、转盘惯性和结果牌动画。
- `src/audio.ts`：只在真实用户输入后启用的合成音效。
- `src/style.css`：响应式视觉系统、入口、HUD、幽灵、高潮、错误与 reduced-motion。
- `public/assets/`：原作者 GLB、三张场景贴图、入口背景与 Lottie JSON。
- `public/aigram-bridge.js`：平台维护的 vanilla JS 双通道 API 桥，覆盖 iOS WKWebView 与 web/Android postMessage。
- `upstream/codepen-srcdoc.html`：2026-07-24 固化的 CodePen 原始源码快照。
- `upstream/ATTRIBUTION.md`：原作者、来源、源码时间和许可说明。
- `_qa/ui/`：390×844、320×568 的基线、产品、触摸、自由相机、结果与高潮证据。
- `_qa/ui/rules-v2/`：本轮默认近景镜头与三轮积分结算的手机复验证据。
- `_qa/ui/ui-refine-v3/`：拨杆定位、标题、计数窗与新积分仪表的首轮和匹配复验证据。

## 3. 核心模块

`main.ts` 在产品模式下先保持 6.2 kB 的轻量入口；只有根节点实际进入可见区，才动态加载 308 kB 的 Lottie chunk 和 612 kB 的 Three.js/场景逻辑 chunk。GLB 与贴图也在此时请求。页面离开可见区或进入后台后，`setActive(false)` 取消 RAF；回到前台后从当前状态继续。`pagehide` 释放 Lottie、OrbitControls、几何体、材质、贴图与 renderer。

`CarnivalExperience` 将作者 GLB 中的命名节点重新连接到运行时职责：`wheel` 使用独立转盘贴图，`shadow` 使用透明投影贴图，其余模型使用烘焙主贴图；`hitarea` 只做不可见命中；`result_panelAction` 交给 AnimationMixer 正反播放。产品模式仅在竖屏改变 FOV、相机 X/Z 和 Orbit target，默认相机 Z 从旧版 6.7 改为 5.9；`?baseline=1` 保持原 FOV 35 与原镜头目标。OrbitControls 的单指旋转、双指缩放/平移和距离范围 4–7 均保留。

输入统一使用 Pointer Events。捕获阶段先用 Raycaster 判断拉杆命中：命中时停止事件传给 OrbitControls并接管当前 pointer；未命中时完全保留自由相机。拉杆向下 24 px 以上才启动，拖动距离映射到 `0.14–0.40` 的角速度；每个 60 Hz 等效帧减去 `0.001`，跨越 36° 区间播放 tick，停止后计算 1–10 并打开原结果牌。键盘 Space 走同一转盘路径。

产品状态记录 `roundValues`、`progress`、`roundLocked` 和赛前个人最高分。场景进入后将 GLB 拨杆中心投影到屏幕坐标，先显示无文字黄铜定位环；幽灵手通过 `demoPull()` 改变真实拉杆 rotation，结束时调用同一 `spin()`，但 `onSpinEnd` 的 `countsTowardRound=false`，因此演示既无音频也不计分。玩家首次触摸后定位环与幽灵手一起退场。三次真实结果直接求和；第三次停止后 `setInputEnabled(false)` 锁定拉杆，在舞台下沿显示 3.2 秒横向算式与高对比总分，同时触发转盘后方局部暖灯、最多 18 张 DOM 纸票和上行和弦，结束后自动清空并解锁。

排行榜以永久 UUID `ccf5fbef-ae5a-4e54-9999-2fd24c786fc2` 为 `session_id`。进入平台后拉取 50 行榜单并显示冠军小票；结算通过 `/rank/score/save` 提交整数分，平台保留最高分。完整榜单渲染名次、头像、名字与分数，无头像使用首字母；自身不重复头像并显示 `YOU/你`，其他用户行用 `onClick` 调用 `openAigramProfile()`。每局首次真实旋转前快照个人纪录；新分刷新个人纪录后重新拉榜，只向分数位于 `(preRunBest, newScore)` 的最高对手发送一次 `score_beat`，所有网络失败静默，不阻塞本地结算。

## 4. 扩展点

- 调整转盘速度、拉杆阈值、相机限制：修改 `src/CarnivalExperience.ts`。
- 调整三次求和规则、结算时长、排行榜通知、幽灵时机、纸票数量或激活门槛：修改 `src/main.ts`。
- 修改颜色、HUD、安全区、动画或窄屏布局：修改 `src/style.css` 与 `doc/visual.md`。
- 替换原作资产时必须保持 GLB 节点命名合同，并同步更新 `public/assets/`、`upstream/ATTRIBUTION.md` 和许可证通知。
- 调整音高、包络、并发或静音策略：修改 `src/audio.ts`。
- 添加平台存档或新的社交事件时，沿用当前永久 UUID 和 `public/aigram-bridge.js`，禁止生成新的 `session_id`。
- 修改发布信息时同步维护 `meta.json`、`public/THIRD_PARTY_NOTICES.txt`、`public/poster.png` 与 `upstream/ATTRIBUTION.md`。
