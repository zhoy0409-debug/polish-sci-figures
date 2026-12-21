# Figure Studio 0.2.9 · Suite 1.6.8

**[下载 Windows 10/11 x64 安装包](https://github.com/zhoy0409-debug/polish-sci-figures/releases/download/v1.6.8/polish-sci-figures-Studio-0.2.9-Setup-x64.exe)** · **[下载 Claude / Codex 单入口 Skill](https://github.com/zhoy0409-debug/polish-sci-figures/releases/download/v1.6.8/polish-sci-figures-v1.6.8-skill.zip)**

## 中文

这次更新修复了可能改变绘图数据或统计结果的几个问题。

- **Excel 工作表**。命令行选定的工作表会传给实际绘图命令。分析记录和绘图配方会保存表名或序号，换色和重绘时继续使用。
- **样本编号**。文本编号 `001` 和 `1` 会保留各自的身份。需要保留前导零时，请在 Excel 中把编号存为文本。数值单元格的显示格式无法恢复原始文本。
- **组间比较**。命令行会要求明确分组顺序，参照组排在第一位。顺序有重复、配对不完整或独立样本编号重复时，先提示核对数据。
- **仅换色**。绘图工具会核对原文件。如果文件已变化或旧工程缺少核对信息，请恢复原文件，或用新数据重新生成分析。在编辑器里主动替换数据仍会重新计算。

**建议复核**　如果之前使用过包含多个工作表的 Excel 文件、带前导零的编号，或修改原表后仅换过颜色，请对照原始数据核查工作表、样本数和效应方向。更新不会自动改写已保存的图和结果。

安装前请保存当前工程。升级后在 **项目 → 打开工程** 载入 [24 条合成数据的示例工程](https://github.com/zhoy0409-debug/polish-sci-figures/blob/v1.6.8/demo/first-figure/README.md)，比较原始点图、雨云图和均值差估计图。

[Skill 安装说明](https://github.com/zhoy0409-debug/polish-sci-figures/blob/v1.6.8/docs/platform-installation.md) · [三技能源码包](https://github.com/zhoy0409-debug/polish-sci-figures/releases/download/v1.6.8/sci-figure-suite-v1.6.8.zip) · [Windows 便携版](https://github.com/zhoy0409-debug/polish-sci-figures/releases/download/v1.6.8/polish-sci-figures-Studio-0.2.9-Portable-x64.zip)

## English

**[Windows installer](https://github.com/zhoy0409-debug/polish-sci-figures/releases/download/v1.6.8/polish-sci-figures-Studio-0.2.9-Setup-x64.exe)** · **[Claude / Codex Skill](https://github.com/zhoy0409-debug/polish-sci-figures/releases/download/v1.6.8/polish-sci-figures-v1.6.8-skill.zip)** · [Installation guide](https://github.com/zhoy0409-debug/polish-sci-figures/blob/v1.6.8/docs/platform-installation.en.md)

- Plotting commands preserve the selected Excel sheet and record it for later redraws.
- Text IDs such as `001` and `1` remain distinct. Store IDs as text in the original workbook if leading zeros matter.
- Group comparisons require an explicit reference order. Duplicate groups, repeated independent IDs and incomplete pairs are flagged before plotting.
- Palette changes verify the original input file. Explicit data replacement in Studio still triggers a fresh analysis.

If an earlier figure used a multi-sheet workbook, zero-padded IDs or a changed source file during recoloring, check the sheet, sample counts and effect direction against the original data. Saved results are never updated automatically.

Save your project before upgrading. To try the [editable synthetic example](https://github.com/zhoy0409-debug/polish-sci-figures/blob/v1.6.8/demo/first-figure/README.md), choose **Project → Open project**. macOS 15+ builds for Apple Silicon and Intel remain ad-hoc signed previews.

[Checksums](https://github.com/zhoy0409-debug/polish-sci-figures/releases/download/v1.6.8/SHA256SUMS.txt) · [Validation record](https://github.com/zhoy0409-debug/polish-sci-figures/releases/download/v1.6.8/VALIDATION.json)
