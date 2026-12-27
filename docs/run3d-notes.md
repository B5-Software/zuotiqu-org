# 做题区快跑 3D 合入说明

## 目标

把单独的 3D 版《做题区快跑》（React + Three.js + Vite，预构建为单文件 HTML）合入 `zuotiqu-org`，成为站内页面，并与原来的经典 2D 版 `/run` 并存。

## 结构

| 路径 | 说明 |
| --- | --- |
| `src/pages/run3d.astro` | 站内页 `/run3d`：页面头部、工具栏（重新载入 / 全屏 / 新窗口）、内联游戏 iframe、2D/3D 版本切换、六城追兵图鉴、规则速览 |
| `public/run3d/play/index.html` | 3D 版快跑构建产物：单文件、JS/CSS 全部内联（约 1.06 MB，gzip 约 300 KB） |
| `public/run3d/play/models/abstract_character_rigged.glb` | 主角 GLB（941 KB），同源加载，无外网请求 |

- `run3d.astro` 在构建时读取 `public/run3d/play/index.html`，在 `<head>` 后注入 `<base href="/run3d/play/" />`，再把整份 HTML 作为 `srcdoc` 内联进 `#run3d-frame`。所以 `/run3d` 的页面源码里就是完整的游戏，不额外请求一个 HTML 文件。
- 因为 `srcdoc` 文档的地址是 `about:srcdoc`，`<base>` 让游戏里相对路径 `./models/abstract_character_rigged.glb` 稳定解析到 `/run3d/play/models/...`（无论访问的是 `/run3d` 还是 `/run3d/`）。
- 同一份 `index.html` 也随 `public/` 发布到 `/run3d/play/`，页面上的「新窗口打开」和冒烟测试都会用到它；即使 `srcdoc` 在某些环境出问题，也可以直接打开独立页。
- 经典 2D 版 `/run` 未改动逻辑，只加了顶部 2D/3D 版本切换标签；首页模块卡片、导航「更多整活」下拉、页脚、关于页与隐私说明补充了 3D 版入口和说明。
- **纯架空与去现实化**：六座城市的显示名为字母代称 **B市 / S市 / Z市 / H市 / X市 / W市**（上海与深圳拼音首字母同为 S，深圳取「圳」的 Z 以示区分）；内部 `CityId`、城市文件名与音频键为 `bj / sh / sz / hs / xa / wlmq`（文件 `cities/bj.ts` 等）；地标列表、分区名、传送门与路牌文本中的现实地名、街区、江河、品牌名全部改为通用的虚构描述。
- **架空声明**：`/run3d` 页头下方有醒目的「架空声明」提示框；游戏内标题页、加载页、操作说明与设置页也都有「纯架空虚构作品 · 城市均为字母代称 · 无任何现实影射 · 如有雷同纯属巧合」的声明；站内页的六城图鉴与模块卡片文案同样只使用字母代称。
- **相机修复**：X市（XA）阶梯/高台场景中相机高度改为跟随脚下地面（腾空时只跟随 35% 跳跃高度），不再钻进高台导致画面被挡。
- **追兵始终在追**：此前分数高于达标线时 `rate = -1.2`，追兵会一路退到 58 m 上限并停在原地（看起来「没有追」）；现在改为始终存在正向追赶速度（领先时 ×0.45 放缓但不为零），低于达标线额外加速；高「自我」通过 `freed` 可把追兵拖慢甚至甩开。开场距离 46 m、受击 2 m、答题卡推远 0.2 m，并用模拟脚本核对 6 城通关/失败结果与改动前一致，同时追兵距离全程持续收紧（例：BJ 46→30 m，SH 46→25 m，HS 46→12 m）。

## 交互细节

- 「全屏游玩」调用 `stage.requestFullscreen()`；不支持元素全屏的环境（如 iOS Safari）退化为固定铺满视口的伪全屏，右上角按钮或 `Esc` 退出。
- 进入全屏后会把焦点交给 iframe，键盘（`A/D`、`W/S`、`空格`、`E`、`Esc/P`）直接生效。
- 「重新载入」对 `srcdoc` 重新赋值以整页重载游戏。
- 3D 版不写 `localStorage`，与 2D 版的最高分/音效偏好互不影响。

## 更新 3D 版游戏

在 3D 版快跑项目里 `npm run build`，把产物的 `dist/index.html` 和 `dist/models/` 覆盖到本仓库 `public/run3d/play/`（不需要 `_headers`），再 `npm run build` 验证即可。

## 验证

- `npm run typecheck`、`npm test`、`npm run build` 通过。
- `scripts/smoke-e2e.mjs` 增加了 `/run3d` 内联页、`/run3d/play/` 独立页与 `/run` 经典版的检查。
- 已在无头浏览器中确认：`/run3d` 的 `srcdoc` iframe 内游戏标题页出现、可点击「开始考试」进入 3D 场景，模型从 `/run3d/play/models/` 同源加载，桌面与手机尺寸均可玩。
