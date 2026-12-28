# polish-sci-figures · 产品指南

**[下载 Figure Studio 编辑器｜Windows 10/11 x64](https://github.com/zhoy0409-debug/polish-sci-figures/releases/download/v1.18.0/polish-sci-figures-Studio-0.14.0-Setup-x64.exe)**。双击 Setup 安装，从桌面或开始菜单打开。绘图和编辑可离线使用。

**[在 Claude / Codex 中使用 AI Skill](docs/platform-installation.md)**。按宿主安装单入口 Skill，然后在会话中选择并调用。

其他下载 · [Windows 便携版](https://github.com/zhoy0409-debug/polish-sci-figures/releases/download/v1.18.0/polish-sci-figures-Studio-0.14.0-Portable-x64.zip) · [三技能源码包](https://github.com/zhoy0409-debug/polish-sci-figures/releases/download/v1.18.0/sci-figure-suite-v1.18.0.zip) · [SHA-256](https://github.com/zhoy0409-debug/polish-sci-figures/releases/download/v1.18.0/SHA256SUMS.txt) · [macOS 预览版](docs/local-device-trial.md#中文)

**Figure Studio 0.14.0 · Suite 1.18.0**。选中样本，直接输入点大小或色号。切换到当前小图时，可见原先是否有多种颜色。用投稿检查恢复旧工程中被手动移动的样本点。配对图用原始条件名标明差值方向，荧光组图重排时按需展开标题。在 **检查与导出** 中按投稿尺寸预览，桌面版还可复检成品 PDF。[从结果段规划组图](docs/research-workflow.md)，将面板和数据对应起来，再核对图注及返修记录。分享前可以查看工程所含材料，另存只读预览或文字可编辑副本。打开[示例工程](demo/first-figure/README.md)，用 24 条合成观测比较三种图形。[发行说明](docs/release-notes-v1.18.0.md#中文) · [使用向导](docs/figure-studio-usage-guide.md)。

首页按手头材料选 **用表格作图**、**导入图片组图** 或 **打开工程**。有工程就从原图继续，向导按需使用。粘贴 Excel 单元格后先核对空行和覆盖范围。荧光图改名时检查自动更新的标题，手改标题可选择保留或同步。

**导出** 菜单提供 **保存图片**、**投稿设置**、**源数据 Excel** 和 **分享副本**。提交源表时逐张勾选，复核独立单位、重复结构和测量单位。只给合作者看图时先检查副本中可见的标识。[原生 TIFF 与显示范围](docs/figure-studio-native-tiff.md) · [简明介绍](docs/windows-next-stable-summary.zh-CN.md) · [操作指南](docs/figure-review.zh-CN.md) · [历史实测范围](docs/qa/windows-next-stable/installed-collaborative-20261101.md)

Windows安装版实操及官方0.1.25→0.1.26编辑器内升级已通过所列检查；[验收记录](docs/qa/photo-correction/windows-0.1.26/README.md)列明数据保护、性能结果和未完成事项。

Figure Studio 0.14.0 保留拍摄照片的一键矫正、标尺拉正和一键校色；先在画布预览，不满意可微调或取消，保留原图并支持一次撤销。首次运行 Setup 安装，以后从受支持的编辑器内更新。[Windows 安装包](https://github.com/zhoy0409-debug/polish-sci-figures/releases/download/v1.18.0/polish-sci-figures-Studio-0.14.0-Setup-x64.exe) · [本版说明](docs/release-notes-v1.18.0.md#中文) · [使用入门](desktop/QUICKSTART.zh-CN.md) · [照片操作指南](docs/figure-studio-photo-correction.md)。

照片功能、容量与科学适用范围见[照片指南](docs/figure-studio-photo-correction.md)；本轮实际检查与全部性能批次见[验收报告](docs/figure-studio-photo-correction-validation.md)。

[2026-10-18 发布后更新验收](https://github.com/zhoy0409-debug/polish-sci-figures/blob/main/docs/qa/live-preview/postrelease-20261018/README.md)：原官方 0.1.20／0.1.21 → 0.1.22 更新、工程自动恢复和正常清理均已实测通过。


[首页](README.md) · [English](README.en.md) · [中文](README.zh-CN.md)

1.4.22 减少大型 SVG 中少量选区的全图扫描和重复的选择刷新；确认时保留真实草稿渲染，最终仍执行规范校验，保留完整八卡色板。输入法选词与编辑的确认、取消分别处理；坐标轴无效数值保留上一有效范围，直至修正、明确清空或取消。保留 Carbon Atelier、Pearl Pro、[图片工具](docs/figure-studio-image-tools.md)、[专业坐标轴](docs/figure-studio-axes-round2.md)及[智能选图](docs/figure-discovery.md)。本版范围见[发行说明](docs/release-notes-v1.4.22.md#中文)、[验收记录](docs/live-preview-validation.md)和[Windows 输入法观察](docs/windows-native-ime-acceptance.md)。

**从数据到组图：可编辑模板、明确的统计分析、可逆的精细排版。**

polish-sci-figures 把科研绘图、图像规范化和组图质控放在同一工作流中。普通用户可直接安装 **Figure Studio**，在浏览器中编辑；AI 用户继续使用三个配套技能，从数据分析到最终交付。两种入口使用同一套本地图形与分析代码。

[![Skill checks](https://github.com/zhoy0409-debug/polish-sci-figures/actions/workflows/python-app.yml/badge.svg)](https://github.com/zhoy0409-debug/polish-sci-figures/actions/workflows/python-app.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

**套件 v1.18.0 · Figure Studio 0.14.0**

[v1.18.0 正式发行 / Downloads](https://github.com/zhoy0409-debug/polish-sci-figures/releases/tag/v1.18.0) · [中文入门](desktop/QUICKSTART.zh-CN.md) · [English quick start](desktop/QUICKSTART.en.md) · [本版说明](docs/release-notes-v1.18.0.md#中文)

## 选择入口 / Choose your workflow

| 你的工作方式 | 从这里开始 | 本机要求 |
| --- | --- | --- |
| 直接预览、换数据、编辑和排版 | Figure Studio Windows 安装包 | Windows 10/11 x64；无需 Codex、Python、账号或 API 密钥 |
| Claude 中直接上传技能 | [自包含技能上传包](https://github.com/zhoy0409-debug/polish-sci-figures/releases) | 宿主支持技能与代码执行；参见 [平台安装](docs/platform-installation.md) |
| 让 AI 分析数据、生成候选图、完成质控 | 源码 ZIP 内的三项技能 | 支持技能的 AI 环境，以及套件 Python 依赖 |
| 已有 SVG，希望手动精修 | AI/CLI 生成自包含 Studio 页面 | 页面可离线编辑；重新计算数据需本机引擎 |

- [安装即用](#安装即用)
- [外观与当前选中](#外观与当前选中)
- [可编辑的图形仓库](#可编辑的图形仓库)
- [从数据更新到最终排版](#从数据更新到最终排版)
- [统计分析与证据边界](#统计分析与证据边界)
- [文献作图实例](#文献作图实例)
- [图片查重](#图片查重)
- [AI 与命令行工作流](#ai-与命令行工作流)
- [验证范围与当前边界](#验证范围与当前边界)
- [官方发行与许可](#官方发行与许可)

## 安装即用

1. **首次使用选择 Setup 安装版：** 从 [v1.18.0 正式发行页](https://github.com/zhoy0409-debug/polish-sci-figures/releases/tag/v1.18.0)下载 [polish-sci-figures-Studio-0.14.0-Setup-x64.exe](https://github.com/zhoy0409-debug/polish-sci-figures/releases/download/v1.18.0/polish-sci-figures-Studio-0.14.0-Setup-x64.exe)，直接运行安装，无需解压。
2. 安装后从桌面或开始菜单打开 **polish-sci-figures Studio** 快捷方式。启动窗口会打开默认浏览器中的编辑器。
3. 选择 **从模板开始**，浏览真实预览，再将示例数据替换为自己的数据；也可导入现有图片、SVG 或选定的 PDF 页面。受支持的原生文字与矢量路径保留编辑能力；PDF 特效可能需要局部图片图层或整页外观图像。详见[转换边界](docs/release-v1.4.3.md#本版更新)，导出前请检查字体替代效果。
4. 编辑完成后导出 SVG / PNG / TIFF，并用 **保存** 下载可继续编辑的 JSON 备份。

**后续升级留在编辑器内完成：更新 → 下载并准备更新 → 保存工程并勾选确认 → 安装并重新打开。** 受支持的安装版无需每次手动找包、解压或替换目录。

便携版为 `polish-sci-figures-Studio-0.14.0-Portable-x64.zip`。完整解压后运行 `Figure Studio.exe`，保留旁边的 `_internal` 文件夹。桌面包自带绘图与统计运行环境，可离线使用。数据表支持单元格编辑、直接粘贴 Excel 区域及导入 CSV/TSV。要导入 XLSX，请在 **智能选图** 中选择工作表和表头行，核对预览后导入。

关闭浏览器不会关闭本机服务；使用结束时关闭启动小窗口。自动保存位于所用浏览器的本地存储中，清理网站数据、切换浏览器或使用隐私窗口可能丢失记录。**重要工程请下载 JSON 备份。** 详见 [中文入门](desktop/QUICKSTART.zh-CN.md)。

## 外观与当前选中

在**外观 → 界面主题**选择 Carbon Atelier 或 Pearl Pro，并单独设置**画布周边**。图纸仍为白色，偏好保存在当前浏览器中，不改作品、配色、原始图片或工程撤销记录。右侧标明当前选中的对象类别，优先显示相关设置，其他分组仍可展开；**查找功能**／**Ctrl + K** 可跳转到已有工具，包括外观设置。具体入口与降动效操作见[外观指南](docs/figure-studio-appearance.md#中文)。

## 局部放大与软件更新

选中位图，点击**局部放大**并框选需要展示的细节。生成的放大窗可以移动、缩放，切换 2× / 3× / 4×，并调整边框和连接线。选中放大图，打开 **标注与测量 → 物理比例尺与标定**。沿原图已知标尺划线并输入实际长度（μm），也可以用原图完整视野的实际宽度标定。勾选 **显示比例尺**，选 **自动** 即可按标定计算线长。若重新标定后原有尺长过长，可逐个调整相关放大图的尺长，也可取消本次标定。SVG 保留嵌入的原始像素与可编辑放大窗元素；TIFF 按所选输出分辨率导出。

顶部**更新**入口查询 GitHub 官方版本，不发送图片、表格或工程。Windows 安装版可选择**下载并准备更新**，等待完整性校验，保存工程备份并勾选确认，再选择**安装并重新打开**；安装程序沿用受支持的当前位置，成功后重新打开应用，无需自行解压或替换文件。安装需要用户确认，断网不影响本地工作。**0.1.8 或更早版本需先手动安装一次已发布的当前版本。** 安装版 0.1.9 已支持应用内更新；若因长文件路径在准备阶段失败，请关闭应用后手动运行当前安装程序。0.14.0 保留了 0.1.10 加入的长路径修复。[版本说明与平台范围](docs/release-notes-v1.18.0.md#中文)。

便携版、源码运行及未识别的自定义副本不会被强制覆盖。需要后续应用内升级时，先保存工程 JSON、退出旧副本，运行一次官方 Setup 并采用默认安装位置，再从桌面或开始菜单的正式快捷方式打开，载入工程备份。若仍不支持，应按具体提示处理，不能绕过安全与安装位置检查；Mac/Android 开发预览仍按各自手动步骤安装。

**导入后，直接编辑。** 将文件夹中的工程 JSON、PDF、SVG 或图片直接拖入画布、顶部或侧栏。高亮格子显示图片的实际导入位置，已有小图会保留；一份工程文件经确认后打开整个工作区，同时拖入的其他图形再依次加入。多份图片按队列导入，PDF 逐份预览并选页。拖入 CSV/TSV 会进入数据处理流程。XLSX 工作簿请从 **智能选图** 打开。双击原生文字修改，点击外部完成；选中文字后即可使用文字格式控件。编辑器内建立的组合可用**取消组合**拆开；导入 SVG 保留原有变换与裁剪，其中支持的文字、图形可直接点选。图片内文字和已转为轮廓的字形不能作为原生文字修改。

**复制可编辑文字和组图的一部分。** 在同一份导入的可编辑 PDF/SVG 图内，选中需要的文字、坐标轴和图形，点击**复制**或**剪切**。直接点**粘贴元素**会添加到当前小图；先选其他小图或空格，再粘贴即可改变目标。已有图形和母版边界保持原位，粘贴到空格也保留原有行列尺寸。支持的元素仍可编辑，**撤销**可恢复剪切或移除一次粘贴。选择范围和目标位置由你决定，程序不会自动拆图。可编辑对象使用编辑器内部剪贴板；浏览器允许时，所选文字还会以纯文本复制到系统剪贴板，系统权限被拒绝不影响内部复制。转移画面不会生成新的统计分析，或继承源数据表及统计联动关系，需要重算时请使用原数据。

调整布局时，选中一个或多个对象，拖动周围控制点即可缩放。角点默认保持比例，边点调整宽或高；快捷栏可选择**自动比例**、**锁定比例**或**自由缩放**。整张小图使用顶部**缩放整图**，或点**适合格子**等比适配。左侧列表每张小图旁的垃圾桶可直接删除，**撤销**能恢复可编辑内容；删掉最后一张后会留下可继续编辑的空白画布。

**直接改文字、排小图。** 选中文字后打开**文字间距**，设置最终成图 pt 字间距和倍数行距；输入即预览，点击外部完成一次可撤销修改。**格式刷**把所选文字的样式应用到下一处点击的文字；**吸色笔**从图形取色，应用到已选图形。Shift + 点击可多选小图进行对齐，按 **Delete** 删除所选小图；空格仅可删除整条空白行或列，不会拆掉仍有图的行列。图号可加入图内元素的共同选择。完成后可锁定小图、元素或图号，让其在后续网格调整中保留画布位置和外观，解锁后再继续编辑。

点击**格式刷**旁的箭头，可分别选择字体、字号、加粗／斜体、文字颜色和间距。**保留原字体**会复制导入字体名称及回退列表，不受字体菜单限制，也不会安装缺失字体；需要明确替换时，在设置中选择 Arial 或 Times New Roman。无法支持的颜色样式保留目标颜色，其他勾选格式仍会应用。快速字号输入框在离开焦点时应用修改，可以接着调整其他属性。

对齐图标展开六种对齐方式；选择至少三个可编辑对象后，还可使用水平或垂直等距分布。对齐后的选择保持激活，可以接着用方向键微调，并从调整后的当前位置继续缩放。

**集中调整相关部分。** 在**属性 → 按组成部分统一调整**中选择坐标轴与刻度线、刻度数字、坐标轴标题或图例文字，修改当前小图或整张组图。拖动可识别数值轴的端点，可按原映射补充刻度，数据位置不变；拖动网格边界即可调整行高列宽。支持的统计比较以可编辑标注留在数据旁，不再生成很长的结果附录。[坐标轴能力与边界](docs/figure-studio-axes-round2.md)。

## 可编辑的图形仓库

当前提供 **218 个可编辑模板起点**：191 个表格驱动模板，以及 15 个基于观察数据的 ROC / PR 展示和 12 个已有 ROC 结果展示。每个起点都附输入要求和示例预览；示例数据明确标注，插入模板不会把示例冒充为用户结果。

| 科学问题 | 图形示例 | 输入边界 |
| --- | --- | --- |
| 分布与组间比较 | 原始点、箱线、雨云、小提琴、效应量与区间、分面比较 | 观察值、组别及真实实验单位；推断需确认设计 |
| 关系、时间与剂量 | 散点、轨迹、时间带、剂量反应、分解与诊断图 | 原始观察值或模板要求的拟合结果 |
| 分类与诊断表现 | ROC、PR、阈值、混淆矩阵、置信带、部分 AUC、交叉验证等 | 根据模板提供预测观察值或已计算结果；并非所有方法自动拟合 |
| 组学与矩阵 | 热图、火山图、曼哈顿图、富集图、GSEA、基因组覆盖轨迹 | 对应数值矩阵、统计结果或轨迹数据 |
| 生存、综合与模型解释 | 生存曲线与风险表、森林图、SHAP、PCA、列线图 | 原始生存记录或明确的模型、汇总和解释结果 |
| 组成与连接关系 | 组成图、UpSet、流向图、网络及结构图 | 集合成员、组成、边或流量等相应数据 |

预览、应用后的图形与替换数据后的输出共用渲染器。适合当前数据的候选优先展示，完整仓库提供跨类别搜索、分类浏览和放大预览。兼容候选由明确的数据与科学含义约束，不能因为列名相同就任意切换。

模板数量不是 218 种统计模型，也不意味着任意数据、标签长度和尺寸都已人工验收。[输入合同与实现说明](skills/polish-sci-figures/references/figure_studio.md#original-editable-gallery-2026-10-12) 记录具体边界；旧 1–124 参考编号仍可通过 `template_router.py` 查找对应科学工作流。

以下为合成数据示范，用于展示组合能力，不是生物学证据：

![Synthetic bioinformatics composite](demo/composite_showcase/Figure_1_Bioinformatics.png)

<details>
<summary>基础研究与测序组图示范</summary>

![Synthetic basic-research composite](demo/composite_showcase/Figure_2_Basic_research.png)

![Synthetic sequencing composite](demo/composite_showcase/Figure_3_Sequencing.png)

各面板使用独立的合成示例，不能跨图推断样本对应关系。[第二、三张组图的排版与模拟脚本](https://github.com/zhoy0409-debug/polish-sci-figures/blob/main/demo/composite_showcase/typeset_showcase.py)

</details>

## 从数据更新到最终排版

- **数据与图形相连。** 粘贴表格或导入 CSV/TSV，检查标出的单元格，再选择 **更新图形**；也可启用自动更新。无效修改保留草稿和上一版有效图形，有效的极端值不会被删去；当前数据绑定的比较分析同步重算。本机服务断线时保留工程和数据草稿，重新连接后继续操作。
- **母版可调整。** 拖动换位、跨行跨列、增添行列、调整间距；支持的模板按真实尺寸重绘，其他素材保留原有比例。指定分面比较可拆成横排独立面板，保留原比较家族的统计记录。
- **直接编辑对象。** 框选、多选、对齐、分组与锁定；移动已有对象，插入文字、线条和形状，使用方向键微调。双击文本可就地编辑，字符级加粗、斜体、上下标保留科学记号的局部格式。
- **更容易放置标注。** 水平线和垂直线在拖动端点时保持方向；自由直线靠近水平或垂直方向时自动吸附，也可按 Shift 限定角度。比较括号工具便于手动标注；插入文字后直接在落点编辑。
- **快速调整样本点和误差棒。** 样本点可选实心、空心，或分别设置填充色与描边色；误差棒可跟随组色，或固定为黑色、灰色、自定义色。独立开关一键隐藏和恢复，不删除数据或样式设置。滑块实时调整点大小、描边粗细；误差棒保留仅上、仅下、双向、端帽长度及线宽选择，仍以真实估计值和区间为依据。
- **细节有对应控制。** 支持的轴可调整真实范围、首组间距和数据坐标参考线；热图可切换连续配色、显示真实格值并调整数字格式。比例尺需用户提供校准，图号可自动编号或手动编辑。
- **组别太远可直接收紧。** 属性页的统一组间距滑块可实时平移支持的横向或纵向分类图整组元素，已有柱形图也使用这一入口。散点和区间保持大小，比较标注与连接线同步调整；一次撤销恢复之前的间距。连续数值轴、矩阵及空间不足的图形不会被强行移动。
- **修改可追回。** 撤销、重做、命名版本、项目总览和外观预设支持连续工作；跨图粘贴外观保留目标数据、统计和校准信息。
- **图与图之间的间距分开调整。** 左侧分别设置横向、纵向间距；需要更紧凑时启用“自动收紧留白”，按可见内容收掉外部空白，保留字形与图形大小。跨格小图或跨图标注暂保留原留白并提示。
- **按出版尺寸输出。** 右键小图所在单元格，选择“单图另存为…”可导出 SVG、无损 RGB TIFF 或 PNG；整组 TIFF 选择顶部 **导出 → TIF**。单图按当前单元格裁切，保留图号、统计标注、条件表及当前编辑。导出框锁定纵横比，可设宽度（mm），栅格格式可选 600 / 900 / 1200 dpi，并显示实际像素尺寸。SVG 保留已有矢量和活文字；TIFF 按所选 dpi 栅格化矢量，不会补回低分辨率原图缺失的细节。

中文和 English 界面可切换；用户自己的数据、项目名和图内文字不会被擅自翻译。完整功能说明见 [Figure Studio](skills/polish-sci-figures/references/figure_studio.md)。

## 统计分析与证据边界

统计引导会识别常见的数据列，按适用性和分析目标排列方法，并简要说明每种方法比较什么。确认独立或配对设计及实验单位后，选择方法即可计算结果、预览图内标注；自动识别不合适时，仍可展开高级列映射进行调整。

**Figure Studio 0.1.6：** 在**标注**页选择统计样式，右键菜单也打开同一个位置。缺少比较结果时，先按引导完成分析；已有有效结果时可直接切换受支持的样式，无需重复计算。统计样式和条件表控件不再分散重复出现在多个页签中。

分组柱图（`grouped_observations`）和分面箱线图（`compare_facet_boxes`）将比较标注放在对应组或分面上方。锚点随组间距、数据重绘、字号和小图尺寸更新；文字较大时按需要错层排布。自动生成的线和文字仍可分别编辑、拖动。此定位依赖明确的组别和有效比较，连续坐标轴或不受支持的导入图形不会自动套用同样的括号。

原始数据分析要求用户确认独立或配对设计，并明确组别、数值与真实实验单位。配对数据需要可匹配的对象编号；独立数据没有编号列时，需确认每行代表不同的实验单位。软件不会从行号猜测独立性，也不会将技术重复当成独立样本。当前交互分析支持：

| 设计 | 方法 | 主要比较目标 |
| --- | --- | --- |
| 独立组 | Welch *t* 检验 | 均值差异 |
| 独立组 | Mann–Whitney *U* 检验 | 分布或秩差异，通常不等同于中位数检验 |
| 独立组（三组及以上） | 单因素方差分析 + Tukey HSD | 全部两两均值差异；要求各组方差相近 |
| 独立组（三组及以上） | 单因素方差分析 + Dunnett 检验 | 各组均值与同一对照组的差异；要求各组方差相近 |
| 独立组（三组及以上） | Kruskal–Wallis 检验 + Dunn 检验 | 多组秩差异的两两比较（Holm 校正） |
| 独立组（是／否结局） | Fisher 精确检验 | 两组比例的差异 |
| 独立组 + 分层列（第二因素） | 双因素方差分析 | 两个主效应与交互作用，以及各分层内的组间差异 |
| 配对 | 配对 *t* 检验 | 配对均值差异 |
| 配对 | Wilcoxon 符号秩检验 | 配对差值的秩位置；需相应方法假设 |
| 配对（是／否结局） | McNemar 检验 | 同一样本在两种条件下的比例差异 |

选择全部两两比较或与指定对照比较时，**一次 Holm 校正覆盖本次请求的全部比较，包括各分面**；Tukey 与 Dunnett 使用各自的校正方法，多个分面时再按分面数校正。三组及以上时，多组方法会自动出现在推荐中，并同时给出总体检验结果；配对的三个及以上条件会随配对 *t* 检验给出重复测量方差分析（Greenhouse–Geisser 校正），随 Wilcoxon 检验给出 Friedman 检验。不同分面不会被合并成跨分面比较。方法按设计与估计目标推荐，不按最小 *P* 值推荐。完整两两结果可切换字母分组、井号、星号和具体 *P* 值；总体 ANOVA 的 *P* 值不能冒充两两结果，共享字母也不证明等效。

已有比较结果可按列映射接入，须声明方法及数值是否已校正。外部结果与拆分分面保存的结果在对应数据改变后会失效并提示更新，不沿用旧显著性。SHAP、GSEA、模型区间、诊断综合等结果类模板负责规范呈现已有结果，不代替上游专业模型。详情见 [本机分析协议与方法边界](skills/polish-sci-figures/references/figure_studio.md#analyze-observations-or-connect-comparison-results)。

原技能的独立、配对、多组、关系、生存与剂量等工作流继续保留其各自分析合同。显微图先按真实校准规范化，再进入组图；不要从图片外观反推比例尺。

## 文献作图实例

在 Figure Studio 0.1.6 中展开**图表类型 → 文献作图实例**，再点击**查找文献实例**。此区域默认收起，展开本身不会启动检索。研究主题可填写简短关键词，也可留空。此可选检索只在主动查找时连接 Europe PMC，发送预设的图型检索词和手动填写的主题，不发送数据表、测量值、图片或工程内容。文献服务断网时，本地作图、统计分析和编辑仍可使用。

结果展示论文信息和原文链接。标为**图注提及此图型**，表示在可访问的全文图注中找到了对应图型词，此时才展示该图的图号与链接；当前数据还具备兼容的本地图型时，才提供**用我的数据预览**。先查看效果，再决定是否应用，应用后可撤销。未核实的结果只展示论文信息，不推断图号，也不提供数据预览操作。

图注匹配说明论文采用了某类图形，不代表其实验设计或分析方法适合当前数据。

## 图片查重

交付前检查是否把同一张图片放了两次。Figure Studio 可检查当前组图、选中的图片或本地图片批次，无需拆散小图编组。每批 2–60 张栅格图像在本机比较，也能读取 SVG 中嵌入的图片，展示完全重复及旋转、翻转、缩放或裁剪后的疑似重叠。

在图片清单中选择检查对象，再通过 **查看详情** 放大、平移、切换匹配连线或对齐叠加比较。布局变化后仍可定位画布中的两张图片，每对图片都能记录复核判断和备注。记录随工程保存并写入导出报告；原始图片保留在工程中，不嵌入复核报告。单个工程文件导入和导出上限为 200 MB。

检查不会修改或删除图片。标出的图片需要结合原图和采集记录复核，未检出不代表排除了所有重复。[操作指南](docs/image-duplicate-check.md#中文)说明了原图查看格式、TIFF／高位深预览，以及源图片变化时的提示。

AI / 命令行入口：

```bash
python sci_figures.py duplicates image-a.png image-b.tif figure.svg --out image-check
```

## AI 与命令行工作流

三个技能保留原来的分工，Figure Studio 是同一产品的可视化入口，不是必须安装的第四个技能。

**Claude 用户：** 下载 [已发布的自包含技能包](https://github.com/zhoy0409-debug/polish-sci-figures/releases)，直接按平台的技能上传入口导入。单入口包内置完整三技能工作流与 CLI，无需重新打包。此前 v1.4.1 已修复旧上传包内含多个 `SKILL.md` 导致 Claude 拒绝的问题，已在 Claude 实际调用技能绘图，PNG 视觉检查通过；HTML 交付与下载链路的具体验证范围见平台指南。Claude Code 也可使用个人或项目技能目录。具体步骤、官方依据与宿主验证状态见 [平台安装指南](docs/platform-installation.md)。

| 技能 | 负责内容 |
| --- | --- |
| [`make-sci-data-figures`](skills/make-sci-data-figures/SKILL.md) | 数据与设计核查、统计记录、候选图、图形仓库与可重绘数据包 |
| [`standardize-sci-images`](skills/standardize-sci-images/SKILL.md) | 显微 / 病理图像规范化、统一显示设置、权威校准比例尺与处理审计 |
| [`polish-sci-figures`](skills/polish-sci-figures/SKILL.md) | 精修与组图、Figure Studio、文字与几何检查、最终尺寸质控 |

从 [v1.18.0 正式发行页](https://github.com/zhoy0409-debug/polish-sci-figures/releases/tag/v1.18.0)下载 `sci-figure-suite-v1.18.0.zip`，解压后打开包含 `sci_figures.py` 的目录；三项技能都在源码内。AI/CLI 路径需要自行安装依赖；Windows 桌面包已包含运行环境。

```powershell
python -m pip install -r requirements.txt
New-Item -ItemType Directory -Force "$HOME/.agents/skills" | Out-Null
Copy-Item -Recurse -Force ./skills/make-sci-data-figures "$HOME/.agents/skills/"
Copy-Item -Recurse -Force ./skills/standardize-sci-images "$HOME/.agents/skills/"
Copy-Item -Recurse -Force ./skills/polish-sci-figures "$HOME/.agents/skills/"
```

在支持技能的 AI 环境中，不必编写专业提示词。Claude 用户先在输入框旁点击 `+` → Skills → polish-sci-figures 选择技能；其他宿主按其入口启用。上传表格后可以直接说：

> 帮我把这张表画成适合论文的图，给我几个合适的样式选一下。

安装成功不保证普通请求会自动调用技能。先从菜单选择，再使用日常表达，无需记忆专业调用语法。

技能会自动检查字体和依赖，再读表、筛出少量适合的候选，并说明各自能看出什么。设计不清楚时，只确认会影响分析的事实，例如“这两列是同一批对象处理前后，还是两批不同对象？”颜色、字号和位置等后续修改可在编辑器中直接完成，无需反复调用 AI。

保留整套技能以便相互调用。macOS / Linux 可将这三个目录复制到 `~/.agents/skills/`；具体技能目录以所用 AI 工具的配置为准。桌面安装包当前只提供 Windows x64 版。

### 检查数据与生成模板

```bash
python sci_figures.py doctor --font Arial
python sci_figures.py inspect data.xlsx --sheet 0 --json
python sci_figures.py route docs/media/demo-observations.csv --structure group-comparison --group group --value value --unit unit --design independent --order Control,Treatment --font "DejaVu Sans"
python skills/make-sci-data-figures/scripts/gallery_cli.py --list
python skills/make-sci-data-figures/scripts/gallery_cli.py --view compare_raincloud --input observations.csv --out results/raincloud
```

分组比较时用 `--order` 列出所有组，每组只写一次，参照组放在最前。Excel 文件可用 `--sheet` 传入工作表名或从 0 开始的序号。把有前导零的编号存为文本。只换色时会核对原表，数据变更后请重新生成分析。这些检查已包含在套件 v1.18.0 中。

`inspect` / `route` 提供结构证据和待确认项，不擅自执行推断设计。图形仓库 CLI 的表格须符合所选模板列合同；例如雨云图使用 `group,unit,value`。CLI 数据巡检接受 CSV/TSV/XLSX；模板 CLI 使用 CSV。

### 交付可继续编辑的页面

```bash
python sci_figures.py studio results/raincloud panel2.svg --out figure-studio.html
python sci_figures.py studio-serve figure-studio.html --port 8767
python sci_figures.py qa final.svg --font Arial
```

一个候选目录成为一个小图。生成的 HTML 可离线进行布局和外观编辑；数据重算需启动本机服务，桌面版会自动启动它。原始数据、分析与配方保存在数据包中，浏览器差异不会自动重写 Python/R 源码。AI 接回工程时应保留用户选择，再做终稿检查。

## 验证范围与当前边界

已有验证记录包含输入合同、真实重绘、数据替换、SVG 文本与尺寸、统计绑定、撤销和本机服务；浏览器场景包括对象编辑、热图数值与配色、统计重算、分面拆分、轴设置、字符格式和导出。详细记录见[验证记录](docs/figure-studio-validation.md)与[构建说明](desktop/BUILD.md)。历史 1.4.22 性能及输入法验收范围，见其[发行说明](docs/release-notes-v1.4.22.md#中文)。

这些记录不是所有模板、数据、标签长度、导入 SVG 或浏览器均已视觉验收的声明。自动边界检查不能代替实际尺寸下的可读性、图例含义、重叠和期刊要求检查。统一精确绘图区仅应用于明确支持的模板；其余素材使用已有画布或本身几何，避免非等比拉伸。

- **桌面运行环境：** Windows 10/11 x64 分发目标，冻结的 CPython 3.12 运行时；实际测试环境与结果以发行记录为准。
- **技能与 CLI：** CI 配置覆盖 Python 3.10 / 3.12 / 3.14 和 Windows / macOS / Ubuntu；本版最终 CI 状态见页首检查链接，不能把矩阵配置当成已完成测试。
- **输出：** Studio 当前提供 SVG、PNG、TIFF 和工程 JSON；PDF 可使用适合的原绘图流程处理，尚无编辑器 PDF 导出按钮。
- **输入图像：** 普通 PNG/JPEG 的内部文字不能自动转为独立可编辑对象。SVG 支持受限的静态子集，不执行脚本或外部资源。
- **分析：** 重复测量、层级、协变量调整、复杂预测模型等需明确的专业工作流；界面不会凭图形形式补造统计结果。

自动保存与本机计算不等于云端备份。桌面编辑与分析在本机进行，官方项目链接只有点击时才打开。源码版的[可选文献检索](#文献作图实例)同样只在主动查找时联网，不发送研究数据。AI 工作流所用的 Codex、其他 AI 环境或外部服务有各自的数据处理规则。

## 官方发行与许可

[zhoy0409-debug/polish-sci-figures](https://github.com/zhoy0409-debug/polish-sci-figures) 是本项目唯一的官方维护与发布入口。维护版本通过该仓库 Releases 分发；安装包、便携包和技能套件保持各自的版本标识。

本项目继续采用 [MIT License](LICENSE)，保留版权与许可声明。打包的第三方组件附有各自许可说明，不能把它们一概称为 MIT。官方标识、固定仓库入口和 SHA-256 校验值方便核对来源与文件，不是 DRM，也不保证软件不能被复制；校验值不是发布者数字签名。当前构建未做代码签名，Windows 可能显示未知发布者或信誉提示。

引用信息见 [CITATION.cff](CITATION.cff)。感谢 Gliese-876 提出的运行时依赖与源码可移植性检查建议；原技能的贡献与许可记录继续保留。
