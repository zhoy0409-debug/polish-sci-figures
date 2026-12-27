---
author: a
---

# 从结果段到返修

适用于 Figure Studio 0.9.0 与 Suite v1.13.0。可用[示例工程](../demo/first-figure/README.md)练习。三个候选图共享同一批合成观测，不代表三次独立验证。操作前保留一份完整工程。

## 从哪一步开始

### 0.9.0 常用操作

- **改一列数值**。右键数据图打开数据表，查看编号提示。行号按当前绘图表计算，第一行为表头，导入时跳行或筛选后可能与原工作簿不同。不同组中的相同编号需要核实研究设计。重跑前比较受影响的图和标注，确认后重开核实。主分析保留自己的效应估计与区间。
- **改一张图**。改视野或通道名称时保留原图关联。真正换组要检查裁剪位置、通道强度与标尺。WB 调整单行尺寸后检查各行的标题、条件和泳道指向。
- **改一句话**。同一个面板可逐句定位。改动自由标注后重新核对相关面板。位置归属有歧义时请核对所有可能受影响的面板。可在三项复核中读取 Word 或 Quarto 文稿来检查引用，不会回写原稿。
- **按图交付**。填写图号后进入投稿材料，勾选所需面板，填写单位或必要说明。Excel 的 Index 表标明面板、单元格范围、主分析与所选标注。当前图的工作表按面板分段，Analysis 保留详细字段。可选 Blots 表只记录研究者填写的完整原膜编号，原图需另附。较长编号、带前导零的字符串与需要保留末位零的数值可能按文字保存。按期刊要求核实共享范围、原始文件与精度。
- **返修和交流**。审稿原话与现图号分开保存。选择项目中的分享副本，展开离线定点批注，先指定面板，再点击画面和填写意见。导出后合作者可在相同位置打开、添加意见并回传。合并同一快照时按内部编号去重。批注文件包含整张预览图和批注文案，请在关闭前单独保存。固定到背景的文字仍然可见，敏感信息应先从图中移除。
- **复用实验室布局**。打开科研组图模板，填写模板名称与位置用途，在实验室模板交换中记录通道顺序、配色和检查要点。导出网格、间距、全图字体与说明。导入后先看预览。新图需重新关联标定、图像、样本和统计结果。

### 成品检查

在编辑器按最终尺寸检查直线和可采样的曲线，需另看复杂路径、转曲与图片内部。Skill 可直接复检 PDF。以下命令从套件根目录运行，报告和预览目录使用新路径。

~~~sh
python skills/polish-sci-figures/scripts/audit_rendered_pdf.py final.pdf --out review.json --preview review-pages
~~~

报告给出页码、原生文字框坐标和疑似相交路径。原点在页面左下方，单位为 pt。无文字层的页面需人工核对。图片或嵌套对象令检查范围不完整。请同时查看生成的各页预览。

| 手里的材料 | 第一个动作 | 需要自己判断的地方 |
| --- | --- | --- |
| Results 或图注 | 在“项目 → 科研规划与复核”填写图号，粘贴结果段，预览建议 | 科学问题、原句、分析单位与面板是否匹配 |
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

Open **Project → Plan & review figures**. Enter the figure number, question and Results excerpt. Preview sentence-based suggestions. Assign a real panel, an evidence role and the independent unit for each entry. Leave unsupported entries unassigned. The arrows move plan entries only. Apply the plan and save the full project. Recheck changed sources or panels before reuse.

Use **Review** to check scientific context, image integrity and presentation. Run figure checks at the intended output size. Check unresolved items and compare with the journal's current instructions. **Materials** exports a legend draft, a local plan and explicitly selected plotted tables with supported analysis fields. The commands above create a proposed or current plan without writing the input. Import only into the same project and review every link.

Trace supported marks to table rows and use row numbers to highlight plotted measurements. Check the workbook and key statistical changes before applying. For fluorescence panels, revisit the merge, scales and linked crop. For blots, compare headings and conditions against the source lanes. Save peer review notes separately, reload them into the same project and recheck changed references.

Use **Project → Create sharing copy** for a rendered PNG or a single-panel copy with supported editable text. Neither includes a working data table, original microscopy files or undo history. The full project may contain all three. Read the inventory, visible identifiers and any retained text before saving. No content is sent automatically.
