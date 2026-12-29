# 用一张表比较三种画法 · One table, three views

**[下载可编辑工程 first-figure.json](https://github.com/zhoy0409-debug/polish-sci-figures/raw/refs/heads/main/demo/first-figure/first-figure.json)** · [查看原始 CSV](../../docs/media/demo-observations.csv) · [安装 Figure Studio](../../README.md#figure-studio)

| 每个点在哪里？ | 两组如何分布？ | 两组相差多少？ |
|:---:|:---:|:---:|
| [![原始点、均值和 95% 置信区间](points.svg)](points.svg) | [![雨云图显示观测值和分布形状](distribution.svg)](distribution.svg) | [![估计图显示处理组减对照组的均值差](difference.svg)](difference.svg) |
| Observations and means | Distributions | Mean difference |

## 在编辑器中试用

1. 下载上面的 JSON 文件。如果浏览器直接显示文字，按 Ctrl+S 或 ⌘S 保存为 `first-figure.json`。
2. 在 Figure Studio 中选择 **项目 → 打开工程**。工程内含数据和五张候选图，打开时先显示右侧的估计图。按 Ctrl K 或 ⌘ K 搜“改成箱线图”，还可试用小提琴图。
3. 切换图形，试着改颜色或字号。选择 **保存** 可留下一份能继续编辑的工程，导出 SVG 可得到矢量图。

表中有 24 个合成观测值，两组各 12 个独立单位。`Control` 是参照组。估计图右侧给出 `Treatment` 减 `Control` 的均值差 **2.48**，95% 置信区间为 **1.95–3.00**，采用 Welch 方法。换图时可以核对差值方向和单位数。示例仅用于演示软件。

**想用 AI 试一次？** 选择已安装的 [Claude / Codex Skill](../../docs/platform-installation.md)，附上上面的 CSV，再输入下面这段话。

> 这是合成数据。每个 unit 是一个独立观测单位，group 是分组，value 是连续指标。以 Control 为参照，比较 Treatment 和 Control。给我看原始点图、雨云图和均值差估计图，保留 95% 置信区间，先不标显著性星号。

## Try it in English

1. [Save the editable JSON project](https://github.com/zhoy0409-debug/polish-sci-figures/raw/refs/heads/main/demo/first-figure/first-figure.json). If it opens as text, save the page as `first-figure.json`.
2. In Figure Studio, choose **Project → Open project**. Start with the estimation plot, then compare the other four views. Press Ctrl K or ⌘ K and search for “box plot” to preview it. All observations are embedded.
3. Change a color or a label. Save a copy to keep editing, or export an SVG for a vector figure.

The table contains 12 independent synthetic units per group. The difference in means (Treatment minus Control) is **2.48** with a Welch 95% confidence interval of **1.95–3.00**. These data illustrate the software only.

To try the [AI workflow](../../docs/platform-installation.en.md), attach the [CSV](../../docs/media/demo-observations.csv) and use this prompt.

> Each unit is independent. Compare value by group, with Control as the reference. Show the individual observations, a raincloud plot and an estimation plot of Treatment minus Control. Include 95% confidence intervals and omit significance stars.

## Rebuild from source

With the [Python dependencies](../../requirements.txt) installed, run the following command from the repository root. It regenerates the example project and the three SVG previews in this directory.

```bash
python demo/first-figure/build.py
```

The following command checks the column roles, measurement scale and group order and prints a plotting command. Run it in the current suite directory.

```bash
python sci_figures.py route docs/media/demo-observations.csv --structure group-comparison --group group --value value --unit unit --design independent --order Control,Treatment --outcome-type continuous --font "DejaVu Sans" --outdir results/first-figure
```

## 核对示例来源 / Check the sample source

在完整套件根目录运行以下命令，检查内嵌分析和配套 CSV。This read-only check compares the saved analysis and the original data.

```sh
python sci_figures.py replay demo/first-figure/first-figure.json --source docs/media/demo-observations.csv --json
```
