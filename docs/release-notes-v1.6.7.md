# Figure Studio 0.2.8 · Suite 1.6.7

**[下载 Figure Studio 编辑器｜Windows 10/11 x64](https://github.com/zhoy0409-debug/polish-sci-figures/releases/download/v1.6.7/polish-sci-figures-Studio-0.2.8-Setup-x64.exe)**。双击安装，从桌面或开始菜单打开，可离线使用。

**[在 Claude / Codex 中使用 AI Skill](https://github.com/zhoy0409-debug/polish-sci-figures/blob/main/docs/platform-installation.md)** · [Skill ZIP](https://github.com/zhoy0409-debug/polish-sci-figures/releases/download/v1.6.7/polish-sci-figures-v1.6.7-skill.zip)。按宿主安装单入口包，保留 suite 目录，再选择 Skill 发出任务。

## 中文

统计向导在原有四种两两检验之外，新增多组、是／否结局、配对多条件和双因素分析。操作流程不变：确认数据含义后，符合数据的方法以卡片列出，点一下即出结果与图形预览。

| 数据 | 新增方法 | 给出的结果 |
| --- | --- | --- |
| 独立，三组及以上 | 单因素方差分析 + Tukey HSD 或 Dunnett | 总体 F 检验、校正后的 P 值、均值差及置信区间 |
| 独立，三组及以上（按排序） | Kruskal–Wallis + Dunn（Holm 校正） | 总体 H 检验、校正后的 P 值 |
| 是／否结局，独立样本 | Fisher 精确检验 | P 值、比例差及 Newcombe 95% 区间、比值比 |
| 是／否结局，同一样本 | McNemar 精确检验 | P 值、配对比例差及 95% 区间、不一致配对数 |
| 配对，三个及以上条件 | 重复测量方差分析（Greenhouse–Geisser 校正）或 Friedman 检验 | 在原有两两结果之上给出总体检验 |
| 独立，带分层列 | 双因素方差分析（含交互作用） | III 型平方和的方差分析表、偏 η²、各分层内经 Holm 校正的组间比较 |

选择 Tukey 或 Dunnett 会同步比较范围；更改比较范围时卡片随之切换。双因素方差分析遇到同一样本跨分层、设计不完整或某组合不足两个样本时，会说明原因而不计算。Tukey 与 Dunnett 的校正 P 值受未校正值和 Bonferroni 上限约束，极端差异不会显示为 P = 0。方差不齐提示在每组不足十个样本时放宽到三倍，并写出实际倍数。粘贴的数据可自动识别样本编号列。

数值与 statsmodels、scikit-posthocs、pingouin 和 SciPy 的结果逐项对照，参考值固定在 `scripts/test_studio_multigroup_statistics.py` 中并纳入持续集成。本版不包含混合效应模型和重复测量的双因素设计。最终包、校验值和各平台验收结果记录在本发行的 VALIDATION.json 中。macOS 仍是 macOS 15+ 临时签名预览包。

[使用向导](figure-studio-usage-guide.md) · [统计方法说明](../skills/polish-sci-figures/references/figure_studio.md)

## English

**[Download Figure Studio editor | Windows 10/11 x64](https://github.com/zhoy0409-debug/polish-sci-figures/releases/download/v1.6.7/polish-sci-figures-Studio-0.2.8-Setup-x64.exe)**. Double-click Setup and open Figure Studio from the desktop or Start menu to work offline.

**[Use the AI Skill in Claude / Codex](https://github.com/zhoy0409-debug/polish-sci-figures/blob/main/docs/platform-installation.en.md)** · [Skill ZIP](https://github.com/zhoy0409-debug/polish-sci-figures/releases/download/v1.6.7/polish-sci-figures-v1.6.7-skill.zip).

The statistics wizard adds multi-group, yes/no, repeated-condition and two-factor analyses to the four pairwise tests. The flow is unchanged: after the data meaning is confirmed, the methods that fit the data appear as cards, and one click gives the results and a figure preview.

| Data | New method | Reported |
| --- | --- | --- |
| Independent, three or more groups | One-way ANOVA with Tukey HSD or Dunnett | Omnibus F test, adjusted P values, mean differences with intervals |
| Independent, three or more groups (ranks) | Kruskal–Wallis with Dunn (Holm-adjusted) | Omnibus H test, adjusted P values |
| Yes/no outcome, independent samples | Fisher exact test | P value, difference in proportions with a Newcombe 95% interval, odds ratio |
| Yes/no outcome, same samples | McNemar exact test | P value, paired difference in proportions with a 95% interval, discordant pairs |
| Paired, three or more conditions | Repeated-measures ANOVA (Greenhouse–Geisser) or Friedman test | Omnibus test above the existing pairwise results |
| Independent with a facet column | Two-way ANOVA with interaction | Type III table, partial η², Holm-adjusted comparisons within each facet |

Choosing Tukey or Dunnett sets the matching comparison range, and changing the range swaps the card. Two-way ANOVA explains, instead of computing, when units are shared between facets, the design is incomplete or a cell has fewer than two units. Tukey and Dunnett adjusted P values are bounded by the unadjusted value and its Bonferroni limit, so extreme differences never print as P = 0. The unequal-spread note waits for a threefold ratio when a group has fewer than ten units, and states the ratio. Pasted data recognises a sample-ID column.

Numbers were compared item by item with statsmodels, scikit-posthocs, pingouin and SciPy; the reference values are fixed in `scripts/test_studio_multigroup_statistics.py` and run in CI. Mixed-effects models and repeated-measures two-factor designs are not included. Final packages, checksums and per-platform acceptance results are recorded in this release's VALIDATION.json. macOS remains an ad-hoc-signed preview for macOS 15+.

Secondary downloads: [Windows portable](https://github.com/zhoy0409-debug/polish-sci-figures/releases/download/v1.6.7/polish-sci-figures-Studio-0.2.8-Portable-x64.zip), [suite sources](https://github.com/zhoy0409-debug/polish-sci-figures/releases/download/v1.6.7/sci-figure-suite-v1.6.7.zip), [SHA-256](https://github.com/zhoy0409-debug/polish-sci-figures/releases/download/v1.6.7/SHA256SUMS.txt), [M-series Mac preview](https://github.com/zhoy0409-debug/polish-sci-figures/releases/download/v1.6.7/polish-sci-figures-Studio-0.2.8-macOS-arm64-Preview.zip), [Intel Mac preview](https://github.com/zhoy0409-debug/polish-sci-figures/releases/download/v1.6.7/polish-sci-figures-Studio-0.2.8-macOS-x86_64-Preview.zip).
