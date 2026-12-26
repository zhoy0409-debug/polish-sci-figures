# Figure Studio 0.6.0 · Suite 1.10.0

**[下载 Windows 10/11 x64 安装包](https://github.com/zhoy0409-debug/polish-sci-figures/releases/download/v1.10.0/polish-sci-figures-Studio-0.6.0-Setup-x64.exe)** · **[Claude / Codex Skill](https://github.com/zhoy0409-debug/polish-sci-figures/releases/download/v1.10.0/polish-sci-figures-v1.10.0-skill.zip)**

## 中文

- **刷新 Excel、CSV 和 TSV**。表头调序时按原列名匹配。改名列可手动指定，预览样例与未使用的列后，再一起更新联动图。缺列或重复指派时暂停更新。
- **荧光组图**。查看当前裁剪区域的原始强度直方图和显示范围外的像素比例。蓝橙提示只用于预览。单通道可显示为灰度，合并图保留通道色。首次预览 16 位 TIFF 时，像素转换不再加载字体管理和表格模块。
- **图形质检**。并排查看原图与灰度或三种色觉模拟效果。两侧可同步放大滚动，模拟结果不写入导出文件。
- **论文图集**。可批量检查及分别保存 SVG、PNG 或 TIFF。每张图使用自己的输出设置，未载入的工程会列出原因。问题按小图和类型折叠，警告优先。
- **Skill**。用 `python sci_figures.py replay figure.json --source results.xlsx --json` 对照工程数据与指定源文件。不会自动访问工程中记录的路径。

Windows 支持从上一稳定版升级。两个架构的 macOS 版本仍为预览版，未经 Apple 公证。

## English

- Review column mappings and sample values before refreshing linked charts. Missing columns and duplicate assignments block the update.
- Inspect fluorescence histograms and out-of-window pixels in the selected crop. Show individual channels in grayscale while retaining the colour merge.
- Compare the original figure with a synchronized grayscale or colour vision preview. Diagnostic overlays stay out of exports.
- Review and save separate SVG, PNG or TIFF files across a manuscript. Review warnings by panel and category and check skipped projects before exporting.
- Use the optional repeatable `replay --source` flag to compare project rows with local source files.

Pixel-only TIFF previews no longer initialize the font manager or table library. Both macOS previews are unnotarized.

[Windows portable](https://github.com/zhoy0409-debug/polish-sci-figures/releases/download/v1.10.0/polish-sci-figures-Studio-0.6.0-Portable-x64.zip) · [Apple Silicon](https://github.com/zhoy0409-debug/polish-sci-figures/releases/download/v1.10.0/polish-sci-figures-Studio-0.6.0-macOS-arm64-Preview.zip) · [Intel Mac](https://github.com/zhoy0409-debug/polish-sci-figures/releases/download/v1.10.0/polish-sci-figures-Studio-0.6.0-macOS-x86_64-Preview.zip) · [Full suite](https://github.com/zhoy0409-debug/polish-sci-figures/releases/download/v1.10.0/sci-figure-suite-v1.10.0.zip) · [SHA-256](https://github.com/zhoy0409-debug/polish-sci-figures/releases/download/v1.10.0/SHA256SUMS.txt) · [Validation](https://github.com/zhoy0409-debug/polish-sci-figures/releases/download/v1.10.0/VALIDATION.json)
