---
author: a
---

# 从结果段到返修

适用于 Figure Studio 0.17.0 与 Suite v1.21.0。可用[示例工程](../demo/first-figure/README.md)练习。五种画法展示同一批合成观测，不能视为独立验证。操作前保留一份完整工程。

## 从哪一步开始

首页可直接选择 **用表格作图**、**导入图片组图** 或 **打开工程**。已有工程会保留可用的来源、图形和编辑状态。只想改一处时，直接选中目标对象，按需打开向导。

从 **导出** 选择要交付的内容。**保存图片** 生成成图，**投稿设置** 用于核对最终尺寸和格式，**源数据 Excel** 打开待选表，**分享副本** 用于给合作者看图和批注。需要继续分析时另存完整工程。

### 0.17.0 常用操作

- **第一次使用**。桌面版首页点“试用示例”，即可在模拟数据上练习。返回首页后可继续最近工程。选中图后右侧显示常用操作，点顶栏分类可看全部工具。按 Ctrl K 搜“配对”打开表格设计核对。选中样本后，搜“改点颜色”或“调大散点”直达输入框。
- **核对样本**。指向数据点查看样本和数值。标记重叠时单击，用方向键切换，按回车选择。右侧的“仅此组”和“当前小图”同时控制点大小和颜色。输入百分比或拖动滑块，点 ↺ 恢复默认大小。可粘贴十六进制色号。单击“查看原表”核对记录。能确认与原表一一对应的样本点，其位置由数据决定。旧工程出现偏移时，在“检查与导出”中点“核对位置”，恢复后仍可撤销。
- **导入或替换**。在空白画布粘贴带列名的数据，或选择本机表格。遇到编号空白差异时，先核对来源。百分比与普通数值混排时，请对照单元格样例。确认后使用原始存储值，不会自动乘以或除以 100。更换失败时选择“恢复上一份数据和设置”可继续原来的工作。
- **核对工作表**。切换工作表后，先检查表头与隐藏行。只有新表沿用相同研究设计和单位时，才选择“沿用上张表的设计和背景”。遇到缺失配对，可选择“只看待核对”。有来源坐标时，按工作表和单元格地址返回原表核实。
- **确认比较**。同一对象前后测量时，在表头和右侧确认表中核对编号、测量列、研究设计和重复结构。检查成对记录以及差值方向。配对点和连线的位置随数据变化。哑铃图可换用显示编号，原始标识仍可能出现在工程、表格或其他标签中，分享前须另行核实。单击缺失项回到原记录。两独立组的估计图请核对参照组和差值方向。更改参照会改变差值符号，调整表格行序不会改变已确认的方向。
- **替换数据**。粘贴行数比原表少时，保留剩余行或替换整表的选择会影响样本量。长表中对象和条件的组合唯一时，换序与数值更改分列显示。核对组别、编号和各组变化后再重算。联动旧稿发生冲突时逐格核对。行标识、结构不兼容或变动超过 500 格时，请解除联动后分别核实。
- **复核标注**。选中已生成的统计结果查看来源。旧工程中手改的结果与来源不一致时，先核对并恢复，再调整格式。尺长由标定换算，放大图需核对对应视野。编辑荧光图可返回同组通道，裁剪时预览同视野的范围。

- **改一列数值**。右键数据图打开绘图表。粘贴 Excel 区域时，中间的空行占原位置。先核对首尾样本、被覆盖的值和留空位置。行号按当前绘图表计算，第一行为表头，筛选后可能与工作簿不同。跨组重复编号须核实研究设计。重跑前比较联动图和标注，保留主分析自身的效应估计和区间。
- **改一张图**。改视野或通道名称时检查联动标题。手工改过的标题可保留或同步。换来源时另查裁剪、通道强度与标尺。WB 调整单行尺寸后检查标题、条件与泳道是否对应。
- **改一句话**。同一面板可逐句定位。改动自由标注后复核受影响的面板。三项复核可只读检查 Word 与 Quarto 引用。按图号导出规划前展开原句预览，核对主图和补图。跨图共用的句子默认排除，确需交付时再勾选。
- **按图交付**。在“结果与面板”填写图号、独立单位和重复结构。通过“导出 → 源数据 Excel”勾选表，补充测量单位。切换复核页签会保留勾选和备注，关闭窗口前请导出。Excel 的 Index 表分别列出编号列名、独立单位与重复结构、核对状态和测量说明。用面板和单元格范围对账，结合 Analysis 核对主分析及图上标注。可选 Blots 表只记录完整原膜编号，原图需另附。常规测量值如 11.0 可直接计算并保留显示精度。核对文本编号、前导零和超长数字，交付前核实共享范围、精度和期刊要求。
- **返修和交流**。审稿原话与现图号分开保存。在“分享副本”展开离线定点批注，先指定面板，再点击画面填写意见。批注文件包含整张预览图和意见，需单独保存。同一快照合并时按编号去重。双方处理状态不一致时，逐条决定保留本地状态或采用传入状态。更改固定文字清单后须重新生成并比对画面。固定后的文字仍可见，敏感信息应先从图中移除。
- **复用实验室布局**。打开科研组图模板，填写模板名称与位置用途，在实验室模板交换中记录通道顺序、配色和检查要点。导出网格、间距、全图字体与说明。导入后先看预览。新图需重新关联标定、图像、样本和统计结果。

### 成品检查

从图片导出预览进入投稿预检，点“预览并导出”继续使用本次尺寸、格式和分辨率。点“恢复工程尺寸”可回到整图。

按 Ctrl K 或 ⌘ K 搜“显示样本量”，查看当前小图的分组记录。独立设计核对编号是否唯一，配对设计核对同一对象的两次测量是否齐全。记录条数、独立单位数和配对数可能不同。若原表与分析不一致，先定位记录，保留未解决的问题。

搜“改成箱线图”可预览当前小图已有的候选图。选择“返回”放弃预览。搜“宽度 85 mm”打开整图导出窗口，选择格式后再下载。这里的宽度是成品宽度，与显微图的比例尺无关。

重算未完成时，先等待更新或解决数据问题。检查后分别核对自动发现项、需人工核实的内容和成品。桌面版支持选择本机 PDF 复检文字尺寸和页面边界。嵌入图片、已转曲的文字及复杂裁剪须另行目检。

在桌面版或本机服务打开“检查与导出 → 复检成品 PDF”，选择实际导出的文件（不超过 20 MB、60 页）。更改最小字号或期刊要求后，使用原文件重新检查。按“字号与线宽阈值”里的最小字号逐页核对文字，查看疑似叠字、越界和线条穿字。单击问题在成品页上查看位置，按左右方向键逐处核实。报告只包含检查结果，不包含页面文字或原图。选择文件不会更新工程或替代画布检查。调整字号阈值后需重新选取 PDF。

需要页面标框预览时可使用 Skill。以下命令从套件根目录运行，报告和预览目录使用新路径。

~~~sh
python scripts/audit_rendered_pdf.py final.pdf --out review.json --preview review-pages --studio-report figure-quality-report.json
~~~

在“保存检查报告”后，可用上面的命令沿用最小字号。没有报告时省略 `--studio-report figure-quality-report.json`，通用阈值为 8 pt。也可单独用 `--min-pt` 指定核实过的期刊阈值。

报告给出页码、原生文字框坐标和疑似问题。原点在页面左下方，单位为 pt。按实际期刊要求设置最小字号，例如已确认下限为 5 pt 时用 `--min-pt 5` 替换报告选项。对照原预览和标框副本核对叠字、越界、过小文字及路径穿字。图片、转曲字和嵌套对象仍需目检。

| 手里的材料 | 第一个动作 | 需要自己判断的地方 |
| --- | --- | --- |
| Results 或图注 | 在“项目 → 科研规划与复核”填写图号，粘贴结果段，预览阅读顺序，点选每项核对来源 | 科学问题、原句、分析单位与面板是否匹配 |
| Excel 或 CSV | 拖到画布，先选工作表、列和表头，再建立图表 | 独立样本、配对、技术重复以及纳入范围 |
| 显微图片 | 打开“多通道荧光组图”，核对视野和通道后添加 | 原始标定和组间显示设置 |
| 已有图形 | 导入 SVG 或图片，查看“小图来源与可编辑范围” | 位图中的标签不能当作独立文字编辑 |
| 待投稿组图 | 先做“三项复核”，再运行图形质检和成品复检 | 目标期刊、最终尺寸、无法自动判定的事项 |
| 审稿意见 | 打开“图形质检 → 图注、正文与返修” | 旧图号与新面板、实际改动和回复是否一致 |

## 练习一　用一段 Results 建立面板记录

1. 打开示例工程，进入“项目 → 科研规划与复核”。在科学问题中填写“处理组与对照组的测量值有何差异”，图号填 2。粘贴两句示例文字“图2A 展示两组原始观测。图2B 展示效应估计。”。
2. 点“预览面板建议”。程序按句子、显式图号及少量关键词生成候选记录。确认后才替换下方草稿，画布不会重排。示例只有一个当前面板，其他候选是可切换视图。若没有独立的 B，保留空位或明确新增关联图。不要把第二种画法当新增样本。
3. 选择小图和证据作用，按真实设计填写实验单位与重复结构。若动物是已核实的独立单位，3 只动物各 5 个视野应分别记录 3 只动物和 15 个视野。仅有视野数时不能推断动物数量。核对后勾选当前关联。
4. 箭头只调整规划的阅读顺序。保存规划后，用顶部“保存”下载完整工程。下次打开可定位原句、小图或表格。替换、改号或排版改变时，旧确认可能失效。请回到“三项复核”确认。
5. “投稿材料”可以下载规划，或预览并导入同一工程的规划。导入会清空外部确认标记，须重新核对。外部文件不会执行命令、替换数据或修改图面。

## 练习二　从异常点回查数据

在示例工程的原始点视图，打开数据工作台。选择可定位的行号查看图中对应标记，或使用选点模式从图回到表。支持的汇总标记会列出参与记录。只对有可靠映射的图型和同源数据建立联系，图中位置不能作为样本身份。参阅[数据来源与变更](data-sources.md)。

重新选择工作簿后，核对参与更新的图、工作表、调整过的字段和未变化的记录。先看样本量、效应估计及其区间、主检验与校正比较，再展开余下差异。外部统计过期时应重新核实或明确解除关联。一次撤销后检查原图和来源都已恢复。

## 练习三　重新编辑影像

双击荧光合并图，检查原视野、通道和比例尺。只改尺长时，原图像标定应保留。改变裁剪范围时核实局部放大仍对应原始区域。换源后如无法保留对应关系，先处理被提示的放大区域。详见[多通道荧光](fluorescence.md)。

在蛋白印迹工具中调整泳道顺序后，逐列核对原膜、样本、标题、剂量和条件。自动重排只适用于来源明确的列。来自不同膜的配对、曝光和拼接边界仍需作者判断。详见[WB 工作流程](figure-studio-western-blot.zh-CN.md)。

## 练习四　逐条返修

使用每行一条的意见，保留 R1.2 等编号，指定要检查的图号。核对正文样本量时看清图号、面板与组名。对无法确定归属的文字人工确认。编辑意见后原说明需重新审核。可主动存本机草稿、单独保存返修记录，并在同工程导入。完整工程也不默认保存审稿意见。导出的回复草稿需与实际修改逐条核实。

## 交付前的文件选择

| 文件 | 用途和内容 |
| --- | --- |
| 完整工程 JSON | 自留的可恢复工程，可能含已撤销图片、源表、原始文件名、历史、规划原句和草稿 |
| 只读 PNG | 按 300 dpi 计算像素的画面预览，超过 1600 万像素或单边 12000 像素时等比缩小，不附原始数据或编辑历史 |
| 文字可编辑副本 | 新工程中的单一面板，保留可提取的文字，其他图形重新渲染成背景。不能重新计算、恢复通道和编辑原始矢量曲线。若像素复核不一致，改用 PNG |
| 规划 JSON | 面板编号、对应的原句、证据作用、确认记录、版本、分组、方法及数量。不附原表和图像 |
| Source Data JSON | 仅含主动勾选的绘图表及支持的分析字段。可能包含样本标识，须先核实共享权限。按目标期刊要求另行整理原始数据 |
| 图注草稿和返修记录 | 用于共同核对，仍需核实内容、图号、单位和投稿要求 |

打开“项目 → 制作分享副本”可检查工程材料和将要交付的成图。文字可编辑副本还会列出将保留的文字。检查个人信息、可识别图像与画外文字后再保存。此操作只在本机生成文件，不会自动上传或代替内容匿名化。

## Skill 与编辑器交换

用 Node.js 18+ 和本地 Python，在套件根目录运行。单入口安装时先进入 suite 目录。路径含空格时加引号。

~~~sh
python sci_figures.py project-ops evidence figure.json --results results.txt --figure 2 --out proposed.json
python sci_figures.py project-ops evidence figure.json --out current.json
~~~

第一条以 UTF-8 结果段生成候选规划。每次处理一张图，最多 24 条、18,000 个字符。第二条读取现有规划，未建规划时列出当前非空小图。始终使用新输出文件。导入前核对 projectId。只有 plan 部分可作为建议，缺失或无法唯一识别的面板留空。面板关联需作者确认。默认不向外发送。

## English

Start with a file or paste cells with headers. Check ID differences at the source. For mixed percentage formats, review the stored numbers before accepting. Chart tiles preview on click. PDF placement estimates assume uniform scaling of the whole page.

Start with **Plot data**, **Import images** or **Open project**. A saved project can be edited directly. Use the guide only when needed. When you paste cells from Excel, check the affected identifiers and any blank rows before applying. When you rename a fluorescence channel or field, review the updated titles and decide whether to keep manually edited titles.

Open **Export** and choose **Save image**, **Publication settings**, **Source data · Excel** or **Share a copy**. Select only approved tables. Entries persist while switching tabs in the dialog. Export before closing it. The workbook separates the ID column, independent unit and replication, review status and measurement notes. Compare the plotted annotation with the primary analysis. Recount numeric measurements in the exported table, including values displayed as 11.0. Check leading zeros and long identifiers separately.

Preview the actual sentences before exporting a plan. Check supplementary references separately. Excerpts shared by multiple figures require explicit inclusion. Rebuild the editable copy after changing the labels to flatten. Flattened text remains visible. When merging comments, resolve conflicting statuses before saving the updated snapshot.

Open **Project → Plan & review figures**. Enter the figure number, question and Results excerpt. Preview sentence-based suggestions. Assign a real panel, an evidence role and the independent unit for each entry. Leave unsupported entries unassigned. The arrows move plan entries only. Apply the plan and save the full project. Recheck changed sources or panels before reuse.

Use **Review** to check scientific context, image integrity and presentation. Run figure checks at the intended output size. Check unresolved items and compare with the journal's current instructions. **Materials** exports a legend draft, a local plan and explicitly selected plotted tables with supported analysis fields. The commands above create a proposed or current plan without writing the input. Import only into the same project and review every link.

Trace supported marks to table rows and use row numbers to highlight plotted measurements. Check the workbook and key statistical changes before applying. For fluorescence panels, revisit the merge, scales and linked crop. For blots, compare headings and conditions against the source lanes. Save peer review notes separately, reload them into the same project and recheck changed references.

Use **Project → Create sharing copy** for a rendered PNG or a single-panel copy with supported editable text. Neither includes a working data table, original microscopy files or undo history. The full project may contain all three. Read the inventory, visible identifiers and any retained text before saving. No content is sent automatically.
