# Technical

## 1. 技术栈

- Vite 6 + TypeScript 5，工程构建 `base: "./"`。
- Three.js 0.174 WebGLRenderer、OrbitControls、GLTFLoader、AnimationMixer 与 Raycaster。
- Lottie Web 5.13 用于复原原作入口动画。
- DOM/CSS 负责入口、平台 HUD、Google Material `touch_app` 幽灵手、票孔进度、高潮曝光、纸票与错误恢复。
- Web Audio API 合成拉杆、启动、轮盘 tick、结果与第三次高潮音效。
- `IntersectionObserver`、Page Visibility API 和动态 `import()` 控制信息流预加载资源。

## 2. 目录结构

- `index.html`：画布、入口、HUD、幽灵手、进度、高潮和错误状态的 DOM 合同。
- `src/main.ts`：可见区激活、动态加载、基线/产品分流、幽灵演示、三次闭环与恢复。
- `src/CarnivalExperience.ts`：原 GLB 加载、材质映射、相机、OrbitControls、拉杆命中、转盘惯性和结果牌动画。
- `src/audio.ts`：只在真实用户输入后启用的合成音效。
- `src/style.css`：响应式视觉系统、入口、HUD、幽灵、高潮、错误与 reduced-motion。
- `public/assets/`：原作者 GLB、三张场景贴图、入口背景与 Lottie JSON。
- `upstream/codepen-srcdoc.html`：2026-07-24 固化的 CodePen 原始源码快照。
- `upstream/ATTRIBUTION.md`：原作者、来源、源码时间和许可说明。
- `_qa/ui/`：390×844、320×568 的基线、产品、触摸、自由相机、结果与高潮证据。

## 3. 核心模块

`main.ts` 在产品模式下先保持 6.2 kB 的轻量入口；只有根节点实际进入可见区，才动态加载 308 kB 的 Lottie chunk 和 612 kB 的 Three.js/场景逻辑 chunk。GLB 与贴图也在此时请求。页面离开可见区或进入后台后，`setActive(false)` 取消 RAF；回到前台后从当前状态继续。`pagehide` 释放 Lottie、OrbitControls、几何体、材质、贴图与 renderer。

`CarnivalExperience` 将作者 GLB 中的命名节点重新连接到运行时职责：`wheel` 使用独立转盘贴图，`shadow` 使用透明投影贴图，其余模型使用烘焙主贴图；`hitarea` 只做不可见命中；`result_panelAction` 交给 AnimationMixer 正反播放。产品模式仅在竖屏改变 FOV、相机 X/Z 和 Orbit target，以同时露出原作在手机上会裁掉的拉杆与结果牌；`?baseline=1` 保持原 FOV 35 与原镜头目标。

输入统一使用 Pointer Events。捕获阶段先用 Raycaster 判断拉杆命中：命中时停止事件传给 OrbitControls并接管当前 pointer；未命中时完全保留自由相机。拉杆向下 24 px 以上才启动，拖动距离映射到 `0.14–0.40` 的角速度；每个 60 Hz 等效帧减去 `0.001`，跨越 36° 区间播放 tick，停止后计算 1–10 并打开原结果牌。键盘 Space 走同一转盘路径。

产品状态只记录当前 0–3 次进度。幽灵手通过 `demoPull()` 改变真实拉杆 rotation，结束时调用与玩家相同的 `spin()`；演示不启用音频。第三次结果触发 1.6 秒曝光、最多 28 张 DOM 纸票和上行和弦，随后清空进度。项目没有平台存档、排行榜或后端接口。

## 4. 扩展点

- 调整转盘速度、拉杆阈值、相机限制：修改 `src/CarnivalExperience.ts`。
- 调整三次闭环、幽灵时机、纸票数量或激活门槛：修改 `src/main.ts`。
- 修改颜色、HUD、安全区、动画或窄屏布局：修改 `src/style.css` 与 `doc/visual.md`。
- 替换原作资产时必须保持 GLB 节点命名合同，并同步更新 `public/assets/`、`upstream/ATTRIBUTION.md` 和许可证通知。
- 调整音高、包络、并发或静音策略：修改 `src/audio.ts`。
- 添加平台存档或排行榜时，需要先生成永久游戏 UUID，再接入 `@shared/runtime`；当前代码没有可复用的 session_id。
- 发布前需要通过后续批量许可任务把完整 MIT 与第三方通知复制到 `public/THIRD_PARTY_NOTICES.txt`，并制作符合平台门禁的正式 `public/poster.png`。
