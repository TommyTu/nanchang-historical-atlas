# 豫章图志 · 南昌古风历史交互式舆图

基于 **D3.js v7**（`d3.contours` 山地等高线晕染、`d3.Delaunay` Voronoi 坊巷院落、矢量缩放与曲线水名）与 **Rough.js**（手绘古建实景立面与双线城垣）构建的南昌（前202年—2026年）古风历史交互式舆图。

## 核心特性

- **零外部 CDN 单文件架构**：已将 D3.js v7、Rough.js 与编译压缩后的 Tailwind CSS 完整内联至单一静态 `index.html`，离线及全球各地均能秒开渲染，并自带「宣纸日间 / 泥金夜间」双色切换与古风朱印图标。
- **史志校核编年体系**：参照《南昌市志》《南昌府志》《汉书》《晋书》《水经注》《唐书》《宋史》《元史》《明史》，覆盖 **15 个细分年代**（含清前西汉、东汉、吴晋、南朝隋、初盛唐、中晚唐、南唐、北宋、南宋、元代、明代 11 阶段）、**27 处古今地标手绘实景**（新增梅岭与新建县治，保留滕王阁 1926—1988 年焚毁遗迹状态与 1989 年“明三暗七”重建、绳金塔、铁柱/西山双万寿宫、西湖孺子亭、东湖佑民寺、南唐长春殿、青云谱、牛行车站、老/新八一大桥与复兴大桥）、**62 项史志编年大事**（44 项清前大事 + 18 项清至当代大事）与**明洪武七门砖城**。
- **严谨空间几何与注记避让**：采用平滑径向卡托克投影凸显老城七门格局与赣江—鄱阳湖水域关系；264 块城内坊巷院落零重叠避让江河九湖；全屏幕空间智能防碰撞标签与朱砂弯弧箭头指引。

## 源码结构与本地构建

- `index.html`：已预编译的零 CDN 单文件上线入口，可直接通过 GitHub Pages 提供服务。
- `src/`：源码目录，包含交互与史志数据 [`app.js`](src/app.js)、页面结构 [`template.html`](src/template.html) 与样式入口 [`input.css`](src/input.css)。
- `scripts/`：自动化脚本，包含打包 [`build.js`](scripts/build.js) 与无头 DOM / 空间防重叠自检 [`verify.js`](scripts/verify.js)。

如需本地修改并重新生成 `index.html`：

```bash
npm install && npm test
```

## 部署到 GitHub Pages（`TommyTu`）

仓库已包含 `index.html`、`.nojekyll` 与 `.github/workflows/deploy-pages.yml`：

1. **项目子站点（推荐）**  
   创建公开仓库 [`TommyTu/nanchang-historical-atlas`](https://github.com/TommyTu/nanchang-historical-atlas)，将本仓库 `main` 分支推送至远程并在 **Settings → Pages → Source** 中选择 **GitHub Actions**（或直接选择 `Deploy from branch: main / (root)`）。  
   发布地址：<https://tommytu.github.io/nanchang-historical-atlas/>

2. **个人主页根域名站点**  
   如希望直接访问 `https://tommytu.github.io/`，可将仓库命名为 `TommyTu/TommyTu.github.io` 后推送 `main` 分支并启用 Pages。
