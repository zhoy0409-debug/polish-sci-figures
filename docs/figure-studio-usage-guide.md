# Figure Studio：找到功能并完成一次操作

首次打开点 **使用向导**。已有工程从顶部 **向导 → 使用向导** 进入；工具页标题旁的 **怎么用** 直接打开当前工具的步骤。向导不是强制流程，可随时关闭。

在 **全部功能与操作步骤** 搜索任务，例如“箭头”“空格”“TIFF”“组合”“磁吸”。选中功能后点 **打开并保留操作提示**，步骤会留在画布上方，边看边做。点提示标题可折叠，再点展开；**收起提示** 只隐藏说明，不修改作品。功能检索 **Ctrl + K** 用于直接打开工具，向导用于查操作步骤。

工具需要特定对象时，先在画布选中它。原生 SVG 文字和图元可单独编辑；PNG 和扫描 PDF 内部的文字、线条不能拆开改。请先保留或取消当前预览，再从向导进入另一个工具；关闭向导本身会保留正在做的预览。

## 选中对象后直接操作

**一张表画多张图。** 在桌面版打开示例工程，选中数据图，点“编辑数据 → 多图数据联动”，在新增图的图型中选择雨云图，点“新增联动图”。也可以勾选已有的相同数据表并保存。编辑表格后，点“预览并更新”核对变更和目标。仅在标识列完整且唯一时按标识比较，其余情况按行位置比较。取消勾选可解除联动。工程外的 Excel 文件不会自动刷新。

**同步样式和检查成图。** 选中图表后打开“整图格式刷”，选择来源和目标。核对同名组的实际含义后再同步颜色。设置导出尺寸，展开“导出”，点“投稿预检”查看详情。各项检查仅覆盖能够读取的对象。请单独核对图片中已合并的文字和标记。

**导入 Excel。** 在“智能选图”选择工作表和表头，核对隐藏行、补零编号和公式。公式结果来自上次保存的工作簿。若结果缺失或过期，请在 Excel 重算并保存后重新导入。复杂编号格式建议先存成文本。

桌面编辑器右侧的常用操作会随选择变化。选中原图后可直接加比例尺、绘制放大图或调色。选中文字后可改字号、颜色或使用格式刷。选中有源数据的图表，可打开数据表和配色工具。操作过程中需要切换工具时，点「返回」即可回到工具列表。

- **批量调色**　按住 Shift 逐张点选图片，点「批量调色」，在「应用到」中核对所选图片和张数。选择适合的显示模式，预览后再应用。一次撤销可恢复整批调整。
- **重新标定**　选中原图或放大图，点「比例尺」。若原有尺长放不下，核对受影响的原图和放大图，采用建议或逐个选择合适的尺长。取消会保留原来的设置。
- **导入 Excel**　桌面版「数据与智能选图」支持 XLSX。选数据所在的工作表，再输入列名所在的行号，按回车查看预览。工作表切换后请重新确认表头和实验设计。编号含前导零时请在原表中保存为文本。

## 常见任务

新导入的 OME-TIFF 若具有可靠的物理像素尺寸和单位，确认建议的原图全宽即可标定。已确认的标定会随工程保存。重新打开未标定的旧工程时，可以重新导入原始 TIFF 获取建议，也可以手动标定。

| 想完成的事 | 到这里找 | 如何确认有效 |
| --- | --- | --- |
| 从数据生成图表 | 数据与图表 → 数据与智能选图 | 核对变量、设计和实验单位；在画布对照后应用或取消 |
| 导入 TIFF | 导入，或向导搜索 TIFF | 选择平面和显示范围，预览后保留；16 位偏暗时调整显示范围 |
| 改文字、保留多个空格 | 文字与对象样式 → 字体与字号 | 双击原生文字编辑，检查空格；段落组中调整行距和字距 |
| 插入单向或双向箭头 | 标注与测量 → 插入文字、线条与形状 | 选箭头后在画布拖动，拖端点改方向；Esc 取消待放置对象 |
| 把 B、C 贴到 A 的高度 | 向导搜索磁吸，或直接拖图号 | 固定 A，只拖 B/C；出线时文字基线同时贴齐，松手保留；Alt 临时跳过 |
| 图片和文字一起移动 | 排版与画布 → 组合与取消组合 | Shift 多选后组合，整体拖动；取消组合恢复单独编辑 |
| 放大图加比例尺 | 选中放大图 → 标注与测量 → 物理比例尺与标定 | 点「沿原图比例尺标定」，在原图上沿尺子两端拖动，输入这段的实际长度（μm）并确认。也可点「按原图全宽标定」。核对放大区域宽度，确认「显示比例尺」和「自动」 |
| 原图加比例尺 | 选中原图 → 标注与测量 → 物理比例尺与标定 | 沿已知长度水平、垂直或斜向划线，或填写完整原图的实际宽度。确认要显示的尺长后点「应用／更新比例尺」。移除原图的尺子会保留标定 |
| 照片校色或图表换色 | 选中对象后的校色／换配色 | 先预览；PNG 图表用显示调整，图元改色需源 SVG 或数据 |
| WB、荧光图像显示 | 图片处理 → WB 或图片显示 | 核对原图与显示参数；显示调整不代替定量归一化 |
| 检查并导出 | 检查与导出 → 图形质检／投稿导出 | 主动检查，核对实际尺寸和 DPI，保留工程备份后导出 |
| 让 AI 只修改一个小图 | 向导搜索 AI，或图形质检中的 AI 协作 | 选目标生成任务，导回预览；目标已变、锁定或工程不匹配时拒绝写入 |

## 保存与恢复

带 **保留／应用** 按钮的工具先确认预览，再保存工程。普通编辑用 **Ctrl Z** 撤销，**Ctrl Y** 或 **Ctrl Shift Z** 重做。重开保存的工程，检查图层、图号、样式和数据；导出的 PNG/TIF 不能替代可编辑工程。

离线 HTML 提供同一套向导。需要重新计算数据、生成模板或执行某些本机分析时，使用桌面编辑器，或按 Skill 交付说明启动本地服务。界面会说明所需条件。

## English

**One table, multiple views.** In the desktop example, choose **Edit data → Link charts**. Select a raincloud plot and add the chart, or link existing identical tables. Review the affected views after editing. Changes are compared by a declared unit identifier when complete and unique, otherwise by row position. Uncheck a chart to unlink it. The project does not monitor external workbooks.

**Match styles and inspect output.** Open **Chart painter**, choose the source and targets, and confirm that matching names represent the same groups before copying colours. Choose output dimensions and open **Export → Preflight**. Review the coverage and verify labels embedded in flattened images separately.

**Excel import.** Choose the sheet and header in **Data & discovery**. Check hidden rows, padded IDs and saved formula results. Recalculate in Excel and save again if results are missing or outdated. Store complex identifiers as text.

The desktop tool list shows quick actions for the current selection. Choose **Scale bar** on an image or inset to calibrate it. Review any bars that no longer fit before confirming. Cancel to keep the previous calibration.

Shift-click images and choose **Batch display**. Check the target count and preview before applying. One undo restores the batch.

In **Data & discovery**, open the XLSX file, select its worksheet, enter the header row number and press Enter to preview the table. Store identifiers with leading zeros as text in Excel.

**Scale bars** · Select the image or linked inset → Annotations & measurement → Physical scale bar & calibration. Trace the original bar and enter its length in μm, or enter the full source width. On the inset, check Show scale bar and choose Automatic.

Open **Usage guide** on the welcome screen, **Guide → Usage guide** in the header, or **How to use** beside a tool title. Search **All functions & steps**, select a task, then choose **Open with on-canvas steps**. Instructions remain above the canvas; collapse their title or dismiss the tips without changing the project. **Ctrl K** opens commands directly.

Select the appropriate canvas object first. Keep or cancel an active preview before starting another tool from the guide. Closing the guide itself preserves the draft. Save an editable project, then reopen it to verify layers, labels and styles. Raster image internals require the source SVG or data for element-level editing. Offline HTML includes the guide; data recomputation and engine-dependent tools require the desktop editor or local service.
