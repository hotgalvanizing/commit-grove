# Commit Grove · 代码森林

输入用户名和年份，或导入现有数据，在浏览器里生成可拆装的 GitHub 3D 贡献年历。黑色底座长期复用，柱板和带年份的铭牌可独立替换。默认示例使用模拟数据。项目灵感来自 [VibeSkyline](https://vibeskyline.com/)，为独立实现，与 GitHub 和 VibeSkyline 均无隶属关系。

[在线生成模型](https://hotgalvanizing.github.io/commit-grove/) · [打印与装配](#打印与装配) · [数据与隐私](#数据隐私和可用性)

[![Commit Grove 公开示例，使用模拟贡献数据](docs/preview.png)](https://hotgalvanizing.github.io/commit-grove/)

## 更换铭牌

进入「模型设置 → 铭牌样式」，点击「放大对比」或黑色铭牌缩略图，即可用当前文字和年份查看三个实际轮廓。选择后，模型与导出文件会一起更新。切换柱体、查询其他年份或导入数据时保留所选样式，重置恢复简约款。

| 样式 | 外观与数据 |
| --- | --- |
| 简约 | 默认排版。图标和用户名靠左，年份靠右。 |
| 波形 | 每周一条白线，按该周已有柱子的平均高度绘制，缺少整周记录时留空。波形表现柱高变化，无法反推原始贡献次数。 |
| 年份章 | 图标、用户名和白色圆角年份章整体居中，镂空数字透出黑底。 |

三款共用同一底座与卡边。已有底座时，可在导出面板只勾选「侧面铭牌」。波形、年份章的铭牌和装配文件名分别带有 `-wave` 和 `-stamp`，简约款沿用原文件名。特别长的文字会分两行，波形款文字可用空间较小，建议先检查切片结果。

## 更新本站

本仓库用 `main` 维护源码，GitHub Pages 从 `gh-pages` 分支根目录发布。只更新 `main` 不会改变线上版本。在本地 `main` 提交改动并通过测试后，可用以下命令同步两个分支。

```bash
npm test && git push --atomic origin main main:gh-pages
```

## 部署到自己的 GitHub Pages

GitHub Free 可用公开仓库托管。无需自建服务器、数据库、域名或站点密钥。建议新建空仓库，避免覆盖已有网站。[官方托管说明](https://docs.github.com/zh/pages/getting-started-with-github-pages/what-is-github-pages) 和 [发布设置](https://docs.github.com/zh/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)。

1. 在 GitHub 新建公开仓库，如 `commit-grove`。
2. 如有已打包的单文件公开版，只把该版的 `index.html` 上传到仓库根目录即可。如需维护源码，则上传本项目根目录中的 `index.html`、`style.css`、`logo.svg`、`src/`、`vendor/` 与 `.nojekyll`，保留目录关系。两种方式任选其一。将文件提交至 `main` 分支。
3. 进入仓库 **Settings → Pages → Build and deployment**，选择 **Deploy from a branch**，选 **main** 和 **/ (root)** 后保存。
4. 在 Pages 设置页查看实际发布地址。通常为 `https://你的用户名.github.io/commit-grove/`。部署完成后用示例账号验证查询及 ZIP 下载。

仅上传用于公开展示的文件。不要把个人预览版、个人数据、原始 3MF 或密钥提交到公开仓库。直接上传 ZIP 不能替代解压后的站点文件。

## 本地使用与开发

单文件公开版可直接双击打开。模块化源码请在项目目录运行 `python3 -m http.server 8000 --bind 127.0.0.1`，再访问 [本地网页](http://127.0.0.1:8000/)。这个命令仅用于本机调试。源码可直接部署，所有运行时依赖均已包含。

- 运行回归测试可用 Node.js 22 或更新版本执行 `npm test`，不需要先安装依赖。
- 若要重新打包为单文件，使用 Python 3 和 esbuild 0.25.5 执行 `python3 tools/standalone.py ../Commit-Grove-Pages/index.html`。可用 `--esbuild` 指定可执行文件。打包过程会把样式、图标、代码和第三方许可都嵌入 HTML。
- 主要文件分工如下。

| 文件 | 功能 |
| --- | --- |
| src/app.js、src/view.js | 控件、日历联动、本地三角网格预览 |
| src/contributions.js、src/import3mf.js | 在线日历、本地文件读取 |
| src/calendar.js | 日期网格和柱高映射 |
| src/model/ | 参数化托板、底座和铭牌 |
| src/export.js | 3MF 和 ZIP 导出 |

## 数据、隐私和可用性

查询公开贡献使用 [github-contributions-api](https://github.com/grubersjoe/github-contributions-api)。仅点击「生成模型」时通过 HTTPS 发出所选用户名和年份。外部服务可以看到访客 IP，可能缓存、限流或暂时不可用，结果以可公开查看到的贡献日历为准。网站加载时不会自动向该接口查询。网页无需个人访问令牌，也没有上传文件、统计脚本或云存储功能。GitHub Pages 自身有常规访问日志。

无法联网时可直接使用下列本地文件。导入视图可下载按所选年份生成的模拟 CSV。

- 原始 VibeSkyline GitHub Core 3MF，v2 材质组、3 mm 网格、最多 8 MiB。保留原始柱高和相对位置。文件名可识别年份，铭牌文字自行填写。导入柱高无法还原每日贡献次数。其他切片工程、本站输出的部件 3MF 及经切片器另存的文件不属于该输入格式。
- JSON 可用公开接口响应或 GitHub GraphQL 的 contributionCalendar 数据，包含 weeks、contributionDays、date、contributionCount。也可导入由 date、count 字段组成的数组。文本文件上限 4 MiB。
- CSV 支持 `date,count` 或 `date,height_mm`。每行一个 ISO 日期及对应的非负整数贡献数或 0.2 至 100 mm 的实测柱高，行内以英文逗号分隔。

示例使用模拟数据。

```csv
date,count
2026-01-01,2
2026-01-02,0
2026-01-03,18
```

## 打印与装配

- 原始计数采用平方根映射，最高日对应所选柱高。零贡献日保留 0.4 mm 矮柱，未提供记录的日期留空。正常计数按 0.2 mm 取整。直接导入高度时默认保留原值。每周从周日开始，周六靠近铭牌，52 至 54 列均匹配同一底座。
- 「导出模型」可以只选一个部件下载通用 3MF，或选多个打包为 ZIP。「组装预览」仅供查看。尺寸单位为毫米，在切片器中按 100% 原尺寸分别排盘，确认耗材映射、层高和机器设置。网页不提供 G-code。
- 黑色底座打印一次。柱板厚 2 mm，放入深 1.8 mm 的槽，名义单边间隙 0.30 mm。背面左侧定位耳对准凹口，底面两个孔可顶出。依靠重力落座，搬运时请托住。
- 铭牌保留黑底、白字两个部件的相对位置，字朝上放平。黑底高 1.6 mm，白字高 0.6 mm。首层及后续层高若都为 0.2 mm，第 9 层起用白色。轻弯扣入斜面凹槽，从底部靠前的孔轻推拆出。
- 切片前留意过高的细柱、长用户名的细笔画和打印公差。尚未验证实际装配及多次拆装寿命。

## 第三方材料

3MF 压缩及解压使用 [fflate 0.8.4](https://github.com/101arrowz/fflate)，保留 [MIT 许可](vendor/fflate-LICENSE.txt)。铭牌轮廓使用 Ubuntu Sans 和 Ubuntu Mono 的派生数据，见 [字体许可](src/model/FONT-LICENCE.txt)。GitHub 图形标志权利归 GitHub 所有。
