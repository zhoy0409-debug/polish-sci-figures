---
author: a
---

# 科研组图、批量修改与论文图集

适用于 Figure Studio 0.6.0。可在顶部“项目”菜单或 Ctrl+K 功能检索中打开下列工具。已有工程可直接使用，编辑前建议保存原工程。

## 科研组图模板

1. 导入小图，或从数据表建立图表。显微图可先通过[多通道荧光组图](fluorescence.md)合成。
2. 选择与材料相符的模板。格子按现有小图数量重复或截短，条带、时间线、森林图等可跨列。更换某个位置会对调两张小图。左侧角色名是排版提示，原图标题和数据不会被改写。
3. 检查排列、图号与可读性。确认后可以一次撤销。已锁定的面板、待处理数据草稿和无法可靠迁移的独立标注会阻止重排。自动图号跟随视觉顺序，手工图号请自行核对。
4. 可将当前画布的连续网格另存为本机模板，复用列数和跨列关系。模板不保存图像、数据、手动尺寸或偏移。复杂跨行网格请保留完整工程。

| 模板 | 默认排列顺序 |
| --- | --- |
| Western blot 与定量 | 条带、定量 |
| 多通道免疫荧光与定量 | 核染、通道 1、通道 2、合并、定量 |
| HE、IHC 与定量 | HE 全景、局部、IHC、阳性面积 |
| 流式门控与统计 | 门控、对照、处理、统计 |
| 测序与差异分析 | 样本质控、PCA、火山图、热图、富集分析 |
| 生存曲线与森林图 | 生存曲线、森林图 |
| 动物实验与终点 | 实验时间线、表型、时间曲线、终点 |
| 配对病理图 | 全景、高倍视野 |

## 批量修改指令

选择整图或指定面板，输入下列任一示例并点“解析并预览”。确认前逐图核对更改数和未匹配项。未识别的指令、重复设置或不明确的面板编号会中止本次操作。

- `统一字体 Arial，字号 8 pt，保护 B 和 D`
- `Control 蓝色，Treatment 红色，误差棒加粗`
- `排成 2 行 3 列，间距 8 pt`
- `比例尺右下角`

本机仅解析支持的句式，不发送文本、图片或数据。排版需要全选。组名区分大小写，支持六位十六进制色值。无法可靠识别分组时保持原色。正文文字的样式只应用于可编辑文本，跳过受保护内容、富文本和位图内部文字。误差棒要求图表提供相应结构信息。移动已有比例尺不改标定或长度。请注意字体安装情况以及各图表的有效输出尺寸。

## 论文图集

打开“论文图集”，选择当前画布、已收录在本机总览中的工程，或另选本地工程 JSON。用箭头调整顺序，选择主图或补图。临时导入只用于本次检查。本机仅记忆已选本地工程的标识、顺序和分区。

“检查所选图”按各自输出尺寸读取工程快照。展开每张图可以查看投稿检查和所选格式的文件复核结果。检查项按小图和类型归并，警告优先，展开可看逐条说明。工具对照有明确名称和颜色的分组，并标出跨图的相同内嵌图片源。原图与有意使用的放大图可能重复，需人工确认。重新压缩、裁剪、旋转或重新着色后的图片可能漏检。无分组元数据的图不会被强行配对。

下载检查记录可保留分组名称、图名、复核结果和图像摘要。对外发送前请核对这些信息。主图和补图分别命名为 `Fig_1.svg` 和 `Fig_S1.svg` 等独立文件。浏览器如限制多次下载，可逐图点击保存。可选 SVG、PNG 或 TIFF。切换格式后重新检查，位图沿用各工程的尺寸与 DPI。核对入选图数和载入失败的文件后再保存。高分辨率图集占用内存较多，可分批处理。若数据尚未确认、统计过期、图片关联失效或导出文件无法复核，请先回到相应工程核实。

## English

Open **Project** or use **Ctrl+K**. Choose **Figure templates** to map existing panels to scientific layouts, review swaps and undo the whole change in one step. Saved templates retain the contiguous column structure only.

In **Batch commands**, try `Font Arial, size 8 pt, protect B and D`, `Control blue, Treatment red` or `Grid 2x3, gap 8 pt`. Commands are parsed locally. Check the target list and preview before applying.

Use **Paper figures** to order local projects, review each at its own size and save separate SVG, PNG or TIFF files. Review findings grouped by panel and category, with warnings first. Check the number of included projects and any rejected files. Run the checks again after changing format. Matching uses named groups and identical embedded image sources. Review every flag manually. A clean report cannot establish image originality or journal acceptance.
