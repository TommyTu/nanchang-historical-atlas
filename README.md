# 历史双城古风舆图集 · 南昌（豫章图志）× 哈尔滨（松花图志）

基于 **D3.js v7**（`d3.contours` 山地等高线晕染、`d3.Delaunay` Voronoi 坊巷院落、矢量缩放与曲线水名）与 **Rough.js**（手绘古建实景立面与城垣）构建的中国城市古风历史交互式舆图集，顶部导航支持 **南昌 / 哈尔滨** 一键切换。

## 在线站点

- **南昌 · 豫章图志（主入口 `/`）**：<https://tommytu.github.io/nanchang-historical-atlas/>  
  `index.html`（前202年—2026年 · **15 个细分年代**、**27 处手绘古今地标**、**62 项史志编年大事**）
- **哈尔滨 · 松花图志（`/harbin/`）**：<https://tommytu.github.io/nanchang-historical-atlas/harbin/>  
  `harbin/index.html`（1115年—2026年 · **14 个细分年代**、**26 处手绘建筑地标**、**60 项史志编年大事**）

## 核心特性

- **零外部 CDN 单文件架构**：D3.js v7、Rough.js 与编译压缩后的 Tailwind CSS 完整内联至各自独立的静态入口（`index.html` 与 `harbin/index.html`），均自带「宣纸日间 / 泥金夜间」双色切换与朱印图章。
- **严谨史志与建筑形态演进**：
  - **南昌**：参校《南昌市志》《南昌府志》《汉书》《晋书》《水经注》《唐书》《宋史》《元史》《明史》，含明洪武七门砖城、滕王阁 1926—1988 年焚毁遗迹及 1989 年重建形态、绳金塔、双万寿宫等。
  - **哈尔滨**：参校《金史》《清史稿》《黑龙江志稿》《滨江县志》《哈尔滨市志》《阿城县志》，含金上京会宁府曲尺双城遗址（1115）、清代呼兰与阿勒楚喀八旗城垣、滨洲铁路桥（1901/2016 玻璃栈道形态）、哈尔滨站（1899 新艺术运动 / 1960 现代站 / 2018 复古复原）、圣尼古拉教堂（1900—1966）、圣索菲亚教堂（1907 木堂 / 1923 大穹顶）、兆麟公园（1963 首届冰灯）、防洪胜利纪念塔（1958）、老道外中华巴洛克、731 遗址、冰雪大世界（2022 雪花摩天轮）、哈尔滨大剧院与 2025 双亚冬之城。
- **精准空间几何与零重叠注记**：平滑径向卡托克投影凸显核心老城与水系格局；城内 Voronoi 坊巷院落零涉水避让；全屏幕防碰撞标签与朱砂弯弧箭头指示。

## 源码结构与本地构建

- `index.html`、`harbin/index.html`：预编译零 CDN 单文件上线入口，直接由 GitHub Pages 提供服务。
- `src/`：南昌源码（[`app.js`](src/app.js)、[`template.html`](src/template.html)、[`input.css`](src/input.css)）。
- `src/harbin/`：哈尔滨源码（[`app.js`](src/harbin/app.js)、[`template.html`](src/harbin/template.html)）。
- `scripts/`：同时打包双城的 [`build.js`](scripts/build.js) 及无头 DOM / 空间防重叠校验脚本 [`verify.js`](scripts/verify.js) 与 [`verify-harbin.js`](scripts/verify-harbin.js)。

本地修改后一键重新打包与双城全面校核：

```bash
npm install && npm test
```
