# 做题区.org

一个讽刺"唯分数论"和内卷文化的整活网站。我们讽刺的是评价体系，不是做题的人。

## 包含的模块

| 路径 | 模块 | 说明 |
|---|---|---|
| `/wiki` | 黑话 Wiki | 做题区与学生黑话词典，支持搜索、分类、随机，可投稿 |
| `/chaogang` | 超纲解法生成器 | 自己填题目参数，或随机出一题，再配一套用不着的高阶解法；答案用 mathjs 实际计算并校验 |
| `/restart` | 做题区版人生重开 | 自选天赋、按固定总和分配属性，逐年事件、结局与成就，附人生曲线 |
| `/run` | 做题区快跑（经典 2D） | 无尽跑酷，Canvas 2D 实现，支持触屏、键盘与全屏 |
| `/run3d` | 做题区快跑 3D | 纯架空六城 WebGL 第三人称跑酷（城市均以字母代称：B市 / S市 / Z市 / H市 / X市 / W市），以 `iframe srcdoc` 内联页形式挂在站内；与经典 2D 版并存。独立页面在 `/run3d/play/` |
| `/gaokao` | 模拟志愿 | 按省份、分数或位次和选科，给出冲、稳、保参考；全部在浏览器本地计算 |
| `/gaokao/schools` | 院校查询 | 按省份、层次、地区、关键词筛选，查看近几年分数线 |
| `/about`、`/privacy` | 关于与隐私 | 致谢、许可证、隐私说明 |

ZTQI 做题区指数量表是另一个项目。本站把它的 `site/` 静态站同步到 `public/ztqi/`，首页入口默认指向站内 `/ztqi/`。同步后的目录包含量表、研究论文、问卷与答题卡的 PDF/TeX，来源 commit 记录在 [`docs/ztqi-sync.json`](./docs/ztqi-sync.json)。

## 技术栈

- Astro 7 + TypeScript，纯静态输出
- Vitest 做单元测试；`scripts/smoke-e2e.mjs` 用本机浏览器做端到端冒烟测试
- 中文搜索使用 MiniSearch，并自定义 CJK 切词
- 公式渲染使用 KaTeX，题目计算使用 mathjs
- 词条使用 Astro content collections，frontmatter 由 zod 校验
- 3D 版快跑是预构建的单文件 Three.js/React 页面（JS/CSS 内联），放在 `public/run3d/play/`，构建时由 `src/pages/run3d.astro` 读入并用 `srcdoc` 内联进站内页面

## 做题区快跑 3D（内联页）怎么更新

- 站内页：`/run3d` → `src/pages/run3d.astro`（页面头部、全屏/重载工具栏、2D/3D 版本切换、六城图鉴与规则）。
- 游戏本体：`public/run3d/play/index.html`（单个自包含 HTML，JS/CSS 全部内联）与 `public/run3d/play/models/abstract_character_rigged.glb`。
- `src/pages/run3d.astro` 在构建时读取 `public/run3d/play/index.html`，在 `<head>` 注入 `<base href="/run3d/play/" />` 后把整份 HTML 写进 iframe 的 `srcdoc`；模型等相对资源从同源 `/run3d/play/` 加载，不请求外网。
- 同一份 `index.html` 也可直接访问 `/run3d/play/`（页面上的「新窗口打开」）。
- 更新游戏时，把 3D 版快跑项目重新 `npm run build`，用产物 `dist/index.html` 与 `dist/models/` 覆盖 `public/run3d/play/` 即可（不需要带 `_headers`）。
- **架空声明**：3D 版是纯架空虚构作品，城市只用字母代称（B市 / S市 / Z市 / H市 / X市 / W市），地标、分区、人物与事件纯属虚构，无任何现实影射。站内页 `/run3d`、游戏标题页/加载页/操作说明/设置里都写有声明；更新游戏时请保留这些声明与字母代称。

## 本地开发

```bash
npm install
npm run dev        # 开发服务器
npm test           # 单元测试
npm run typecheck  # 类型检查
npm run build      # 构建到 dist/
npm run preview    # 预览构建结果
```

端到端冒烟测试（需要先 `npm run build` 并启动 `npm run preview`）：

```bash
node scripts/smoke-e2e.mjs
```

## 配置

ZTQI 默认使用站内的 `/ztqi/`。如果把它部署在别处，可以复制 `.env.example` 为 `.env` 并填写外部地址：

```
PUBLIC_ZTQI_URL=https://example.com/ztqi
```

更新站内 ZTQI 内容时，从来源仓库同步 `site/`（只同步对外发布的静态站，不复制私有源材料）：

```bash
node scripts/sync-ztqi.mjs                 # 从 B5-Software/ZTQI-dev 克隆后同步
node scripts/sync-ztqi.mjs <本地仓库路径>   # 或使用已有的本地检出
```

## 参与贡献

### 投稿黑话词条

点击 Wiki 页面的"我要补充"会打开 GitHub 投稿模板。词条规范见 [`content/wiki/CONTRIBUTING.md`](./content/wiki/CONTRIBUTING.md)。要点：

- 客观描述，不引战，不放真实个人信息
- 出处必须能查到；查不到就写"待考证"，不要编造
- 带贬义的词必须在 `note` 中说明贬义和语义流变

### 录取数据

由 `scripts/make-demo-gaokao.mjs` 生成、标记为 `demo` 的数据是**虚构演示数据**，仅用于展示功能。

[陕西高校录取实录](https://做题区.org/gaokao/records/)收录了 [2026 年陕西普通类本科录取样本](./public/data/gaokao/shaanxi/2026-samples.json)，共 8 所高校、180 条记录。最低分来自高校官方招生或录取公告，位次范围按陕西省教育考试院当年同科类的一分一段表计算。这不是全省全量数据，不能用来预测 2027 年的录取概率，也不能代替正式志愿填报依据。

收录真实数据需要满足：

- 只使用省级教育考试院、高校招生网和阳光高考等渠道的**官方公开**数据，不爬取商业志愿平台
- 每条记录保留 `sourceUrl`，并按对应数据格式记录采集日期（如 `fetchedAt` 或样本文件元数据中的 `createdAt`）
- 保留原公告的统计口径，区分专业组投档最低分、专业组录取最低分和专业录取最低分；模拟志愿数据的格式与校验规则见 `src/lib/gaokao/schema.ts`

## 隐私

本站不收集个人信息。成绩、选科和志愿只在浏览器本地计算，不会上传。本地只保存 2D 版快跑的最高分和音效开关；3D 版快跑不保存任何数据。详见 [隐私说明](https://做题区.org/privacy)。

## 许可证

- 代码：[MIT](./LICENSE)
- 词条、文案与图像：[CC0 1.0](./LICENSE-CONTENT.md)

## 致谢

- 人生重开的玩法灵感来自 [lifeRestart](https://github.com/VickScarlet/remake)（MIT，版权归神戸小鳥 与 神户小德 所有）。本站的引擎与内容为独立编写。
- 仅标记为演示的数据使用虚构院校名称和分数线；录取实录的院校和数据以所附官方来源为准。
