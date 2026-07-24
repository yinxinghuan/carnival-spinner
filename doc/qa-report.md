# Game Visual QA Report

## Context

- Game/build: Carnival Spinner 0.1.0，本地 Vite 产品模式与 `?baseline=1`。
- Review target: 原作视觉复原、真实幽灵拉杆、触摸输入、自由相机、三次高潮、积分可读性与响应式构图。
- Requirements and visual bible: `doc/requirements.md`、`doc/visual.md`。
- Viewports/devices: Chrome 实际 WebGL，390×844 与 320×568，DPR 1 的移动仿真。
- Evidence paths: `_qa/ui/`。

## Executive assessment

- Decision: Pass。
- Strongest quality: 原作者完整 GLB、烘焙主贴图、独立轮盘贴图、静态阴影层和结果牌动画均在真实 Three.js 场景中运行，没有用相似模型重做。
- Largest risk: 4.3 MB 场景资产和 Three.js 运行时；已通过可见后动态 import、IntersectionObserver、后台暂停与 pagehide 释放控制。
- P0/P1/P2 counts after UI v3 recheck: 0 / 0 / 0。

## Scorecard

| Category | Score 1–5 | Evidence | Required action |
|---|---:|---|---|
| Hierarchy | 5 | 标题、转盘、拨杆和舞台下沿积分仪表形成清楚的顺序 | 无 |
| Coherence | 5 | UI 只使用作者场景色与原材料语言 | 无 |
| Readability | 5 | 320×568 仍可辨认拨杆；结算灯光中算式和两位积分保持高对比 | 无 |
| Game feel | 4 | 真实拖杆、惯性、tick、结果牌与三次高潮 | 发布前补真机音频抽查 |
| Asset quality | 5 | 原 GLB 与 4K Blender 烘焙贴图 | 无 |
| Responsive UX | 4 | 两尺寸均保留触控对象与自由相机 | 无 |
| Polish | 5 | 黄铜定位环、机械计数窗、漆木积分仪表和局部灯光属于同一游艺机语汇 | 无 |

平均分 4.71，无低于 3 的分类。

## Findings and iteration

### P1 — 首次竖屏构图裁掉拉杆

- Screen/location: `first-product-390x844.png`。
- Observation: 直接沿用原 FOV 35 时，轮盘占满宽度，原作位于左侧的红球拉杆落到画外；原 CodePen 在同尺寸也有相同裁切。
- Impact: 玩家无法发现或完成主要操作，幽灵手投影到屏外。
- Fix: 只在产品竖屏模式把 FOV 调整到 57（短屏 53），镜头 X/Z 调为 `-0.2 / 6.7`，Orbit target X 调为 `-0.2`；基线仍为原参数。
- Verification: `recheck3-ghost-390x844.png`、`recheck-ghost-320x568.png`。

### P1 — 幽灵手使用对象原点而非可见几何中心

- Screen/location: `first-ghost-390x844.png`、`recheck-ghost-390x844.png`。
- Observation: GLB 的 `hitarea` 与 `lever` 原点不在红球拉杆可见中心，屏幕投影 X 小于 0。
- Impact: 手指动画存在，但不指向实际效果，重复了“只有手指动、没有效果示意”的旧问题。
- Fix: 用 `Box3.setFromObject()` 的世界包围盒中心投影，并以真实 `lever` 为优先目标；幽灵动画同步调用 `demoPull()` 与 `finishDemoPull()`。
- Verification: `recheck3-ghost-390x844.png` 中手指位于红球拉杆；`first-result-390x844.png` 中演示后第一枚票孔点亮。

### P2 — 初始包提前解析 Three.js

- Screen/location: 信息流预加载性能审计。
- Observation: renderer 虽未创建，但静态 import 仍会下载和解析 965 kB 单包。
- Impact: 后排游戏可能在前排游戏运行时抢占网络、解析和内存。
- Fix: Lottie 与 `CarnivalExperience` 均改为可见后动态 import；入口 chunk 降为 6.2 kB，Lottie 308 kB、Three/场景逻辑 612 kB 按需加载。
- Verification: `npm run build` 的 chunk 输出。

### P1 — 三轮结算纸牌遮住拨杆与转盘

- Screen/location: `_qa/ui/rules-v2/three-spin-score-390x844.png`。
- Observation: 过亮的大面积纸牌居中覆盖场景，拨杆、转盘大部和原结果牌同时消失；全屏 `screen` 混合暖闪进一步洗白纸面。
- Impact: 玩家刚完成三次操作时反而失去机械对象与最终积分的视觉联系，界面像独立网页卡片而不是嘉年华设备。
- Fix: 结算改为舞台下沿的深酒红漆木积分仪表，横向分隔算式与总分；高潮改成位于转盘后方的低强度局部暖灯，移除全屏混合。
- Verification: `_qa/ui/ui-refine-v3/recheck-finale-390x844.png`、`recheck-finale-320x568.png`。

### P1 — 拨杆在暗部缺少持续锚点

- Screen/location: `_qa/ui/rules-v2/initial-camera-390x844.png`、`initial-camera-320x568.png`。
- Observation: 红色球头虽然在镜头内，但面积小且贴近旧摊位暗部；幽灵手退场后难以再次定位。
- Impact: 玩家理解了“拉动”却可能找不到下一次触摸目标。
- Fix: 首次真实操作前，将 GLB `lever` 包围盒中心投影到屏幕，并显示 58 px 无文字黄铜定位环；幽灵手仍驱动真实拨杆。玩家首次触摸后两者一起退场。
- Verification: `_qa/ui/ui-refine-v3/first-pass-idle-390x844.png`、`first-pass-idle-320x568.png`。

### P2 — 结算首帧层级残留

- Screen/location: `_qa/ui/ui-refine-v3/first-pass-finale-390x844.png`、`first-pass-finale-320x568.png`。
- Observation: 三枚计数窗沿用了入场 transition delay，在积分仪表升起的最初半秒仍从其下方透出；标题层级也低于高潮层。
- Impact: 结算画面显得叠层粗糙。
- Fix: `is-finale` 状态立即隐藏计数窗并取消 transition；标题提升至稳定的 HUD 层级。
- Verification: `_qa/ui/ui-refine-v3/recheck-finale-390x844.png`、`recheck-finale-320x568.png`。

## Foundation audit

- Functional emoji icons: 无。
- Icon-family consistency: 幽灵为 Google Material Symbols Rounded `touch_app`；重试为同线宽 SVG。
- Touch targets: 重试 48×48；GLB 拉杆有独立大命中网格。
- Contrast and color independence: 文字对深色背景可读；三次进度同时使用填充、光晕和缩放。
- Focus and input behavior: enter 与 retry 有 focus-visible；Space 可辅助触发。
- State coverage: 基线入口、产品加载、幽灵、旋转、结果、高潮、错误和恢复均有实现。
- Localization and overflow: 只有短标题和错误中英文；320×568 无横向 DOM 溢出。

## Art-direction audit

- Palette and typography: 沿用旧红、奶油白、煤黑、氧化青；产品层使用 Aleo。
- Composition: 手机产品构图同时保留左侧拉杆、中央轮盘和右侧结果牌。
- Asset perspective/lighting/detail: 全部来自同一 Blender 场景和烘焙 UV。
- UI/world integration: 无通用卡片、设备外框或播放按钮；新增 UI 使用节目单标题、黄铜机械窗和漆木仪表。
- Motion and VFX: 原机械动画优先；产品高潮使用最多 18 张纸票和转盘后方局部暖灯。

## Iteration evidence

- First-pass captures: `first-product-390x844.png`、`first-ghost-390x844.png`、`first-ghost-320x568.png`。
- Fixes completed: 竖屏镜头、幽灵世界坐标、按需 chunk、HUD 避让 guest shell。
- Matched recheck captures: `recheck3-ghost-390x844.png`、`recheck-ghost-320x568.png`、`recheck-finale-390x844.png`。
- UI v3 first pass: `_qa/ui/ui-refine-v3/first-pass-idle-390x844.png`、`first-pass-idle-320x568.png`、`first-pass-finale-390x844.png`、`first-pass-finale-320x568.png`。
- UI v3 matched recheck: `_qa/ui/ui-refine-v3/recheck-finale-390x844.png`、`recheck-finale-320x568.png`。
- Interaction evidence: `manual-spin-320x568.png`、`orbit-before-320x568.png`、`orbit-after-320x568.png`。
- Remaining exceptions: Chrome 扩展自身输出的 MetaMask listener warning 与游戏无关；本地游戏 URL 无 console error。

## Final recommendation

- Final average: 4.71。
- Categories below 3: 0。
- Decision: UI v3 本地视觉与交互复验通过，可进入构建、发布与线上 bundle 验证。
