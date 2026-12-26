---
author: a
---

# 科研组图、批量修改与论文图集

适用于 Figure Studio 0.7.0。可在顶部“项目”菜单或 Ctrl+K 功能检索中打开下列工具。已有工程可直接使用，编辑前建议保存原工程。

## 科研组图模板

1. 导入小图，或从数据表建立图表。显微图可先通过[多通道荧光组图](fluorescence.md)合成。
2. 选择与材料相符的模板。在预览小格中拖动交换，或用下拉列表指定位置。内置模板按现有小图数重复。最后一组不完整时，可以点“保留最后一组的空位”，把空位移到缺少材料的位置。每个工程最多 24 个位置。角色名仅用于排版，不改图内标题和数据。
3. 检查排列、图号与可读性。确认后可以一次撤销。已锁定的面板、待处理数据草稿和无法可靠迁移的独立标注会阻止重排。自动图号跟随视觉顺序，手工图号请自行核对。
4. 另存模板时，按画布从左到右、从上到下填写位置用途（可选）。保存的是打开对话框前的画布。要保存刚预览的排列，请先应用再打开模板工具。自定义模板可复用跨行、跨列、空白空间、间距和手动行列尺寸，可选保存图号位置。图像、数据、标定、图号文字和手动偏移不会保存。新工程小图较少时可在下拉框中重排空位。超出模板容量时请选择更大的模板。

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

## 跨工程复用整图样式

打开“整图格式刷”，选择参考小图并勾选需要的样式。展开“跨工程复用样式”，输入名称后保存。打开另一个工程，从“参考小图”列表的“本机样式”选取。按需打开“显示目标缩略图”，勾选目标，逐图核对前后变化再应用。整批修改可一次撤销。

最多在当前浏览器存储区保留 20 个样式。保存分组配色时包含组名，按名称精确匹配，不按出现顺序套用。不包含数据表、图像、统计结果、坐标轴取值范围和标定。无法匹配、锁定或不支持的项目保留原样。清理浏览器数据可能同时删除本机模板和样式。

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

单图和图集分别显示自动发现项、其中会阻断图集导出的项目、人工核实进度以及文件复检状态。展开“人工核实记录”逐项确认，可写简短备注。记录只在当前会话对应的快照与检查条件下复用。改动数据、样式或输出尺寸后需重新检查。即使所有人工项都已勾选，报告仍保留检查范围和限制。单图报告中的“文件未检查”表示尚未检验实际成品。保存后的复检记录仅在本次输出和预检对象、版本、尺寸匹配时附上图形预检摘要。

当前画布的问题可点“定位编辑”返回编辑器。可安全调整的字号和科学记号还可选择“预览修复”，在画布核对后保留或取消。完成后点底部“返回图集并复查”重新检查，图集会恢复所选项、原列表位置和展开的类别。其余工程按打开时的只读快照检查。原工程有变化时请重新加入，避免使用旧快照。临时文件、复核备注和未下载的检查结果不会写入工程。

下载检查记录可保留分组名称、图名、复核结果、人工备注和图像摘要。对外发送前请核对这些信息。主图和补图分别命名为 `Fig_1.svg` 和 `Fig_S1.svg` 等独立文件。浏览器如限制多次下载，可逐图点击保存。可选 SVG、PNG 或 TIFF。切换格式后重新检查，位图沿用各工程的尺寸与 DPI。核对入选图数和载入失败的文件后再保存。高分辨率图集占用内存较多，可分批处理。若数据尚未确认、统计过期、图片关联失效或导出文件无法复核，请先回到相应工程核实。

## English

Open **Project** or use **Ctrl+K**. Use **Figure templates** to assign panels to slots, drag to swap roles and reserve space when a group is incomplete. Save layouts with row and column spans, manual track sizes, gaps and optional label positions. Review changes before applying. Undo restores the previous layout in one step.

In **Chart format painter**, select the desired attributes and open **Reuse across projects**. Save the style and pick it as a reference in another project. Colour settings include explicit group names. Use **Target thumbnails** and review the before and after views before applying.

In **Batch commands**, try `Font Arial, size 8 pt, protect B and D`, `Control blue, Treatment red` or `Grid 2x3, gap 8 pt`. Commands are parsed locally. Check the target list and preview before applying.

Use **Paper figures** to order local projects, review each at its own size and save separate SVG, PNG or TIFF files. Review findings grouped by panel and category, with warnings first. Check the number of included projects and any rejected files. Run the checks again after changing format. Matching uses named groups and identical embedded image sources. Review every flag manually. A clean report cannot establish image originality or journal acceptance.

In **Manual review**, record confirmations and optional notes. They are scoped to the current session, revision and output settings and included in the downloaded reports. For an active canvas issue, choose **Locate & edit** or **Preview fix** where supported. Check the result, accept or cancel the preview, then use **Return & recheck**. Other projects remain read-only snapshots. Add an updated source again to refresh its snapshot.
