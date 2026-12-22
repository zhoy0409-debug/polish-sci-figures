# Figure Studio 0.2.10 · Suite 1.6.9

**[下载 Windows 10/11 x64 安装包](https://github.com/zhoy0409-debug/polish-sci-figures/releases/download/v1.6.9/polish-sci-figures-Studio-0.2.10-Setup-x64.exe)** · **[下载 Claude / Codex 单入口 Skill](https://github.com/zhoy0409-debug/polish-sci-figures/releases/download/v1.6.9/polish-sci-figures-v1.6.9-skill.zip)**

## 中文

**给放大图加比例尺**　选中放大图，打开 **标注与测量 → 物理比例尺与标定**。现在可以在同一个面板查看关联原图、完成标定和设置尺长。

1. 原图上已有比例尺时，点 **沿原图比例尺标定**，在原图上从尺子的一端拖到另一端，输入这段的实际长度（μm）。如果已知完整视野的物理宽度，也可以用 **按原图全宽标定**。
2. 核对原图全宽和放大区域宽度，确认 **显示比例尺** 已勾选，长度选择 **自动**。需要在原图上另加比例尺时，选中原图并点 **应用／更新比例尺**。

没有可靠标定时，编辑器会留空并提示下一步。移除原图上的可编辑比例尺后，关联放大图仍保留标定。原图中已经印上的比例尺不会被擦除。

**火山图**　长编号、引线和图例按成图尺寸与字体排版。文本编号如 `001` 和 `1` 分别保留。零效应只标注一次，不归入上调或下调。没有符合条件的上调或下调特征时，排序图明确标为探索性展示。

**更新方法**　Windows 安装版先保存工程，点 **更新 → 下载并准备更新**，确认已保存后选 **安装并重新打开**。便携版和 Skill 请分别下载新版。旧工程和已导出的图不会自动重绘。

[Skill 安装说明](https://github.com/zhoy0409-debug/polish-sci-figures/blob/v1.6.9/docs/platform-installation.md) · [三技能源码包](https://github.com/zhoy0409-debug/polish-sci-figures/releases/download/v1.6.9/sci-figure-suite-v1.6.9.zip) · [Windows 便携版](https://github.com/zhoy0409-debug/polish-sci-figures/releases/download/v1.6.9/polish-sci-figures-Studio-0.2.10-Portable-x64.zip)

[macOS 15+ 预览版与安装说明](https://github.com/zhoy0409-debug/polish-sci-figures/blob/v1.6.9/docs/local-device-trial.md#中文) · [操作指南](https://github.com/zhoy0409-debug/polish-sci-figures/blob/v1.6.9/docs/figure-studio-usage-guide.md)

## English

**[Windows installer](https://github.com/zhoy0409-debug/polish-sci-figures/releases/download/v1.6.9/polish-sci-figures-Studio-0.2.10-Setup-x64.exe)** · **[Claude / Codex Skill](https://github.com/zhoy0409-debug/polish-sci-figures/releases/download/v1.6.9/polish-sci-figures-v1.6.9-skill.zip)** · [Installation guide](https://github.com/zhoy0409-debug/polish-sci-figures/blob/v1.6.9/docs/platform-installation.en.md)

**Scale bars**　Select a source image or its linked inset and open **Annotations & measurement → Physical scale bar & calibration**. Trace a known bar on the original and enter its length in μm, or enter the full physical width of the original field. Verify the displayed widths and choose **Show scale bar → Automatic** on the inset. Removing an editable source bar preserves the calibration of linked insets.

**Volcano plots**　Labels and legends adapt to the final size and font. Zero-padded text IDs remain distinct. Zero effects receive a single neutral label. When no directional hits pass the thresholds, the ranking is marked as exploratory.

**Upgrade**　Save the project before using the installed Windows editor’s **Update** menu. Download portable and Skill editions separately. Previously saved figures are unchanged. [Apple Silicon and Intel builds for macOS 15+](https://github.com/zhoy0409-debug/polish-sci-figures/blob/v1.6.9/docs/local-device-trial.md) remain ad-hoc signed previews.

[Checksums](https://github.com/zhoy0409-debug/polish-sci-figures/releases/download/v1.6.9/SHA256SUMS.txt) · [Validation record](https://github.com/zhoy0409-debug/polish-sci-figures/releases/download/v1.6.9/VALIDATION.json)
