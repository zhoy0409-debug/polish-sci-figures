# 数据来源、更新和分析复现

## 在 Figure Studio 刷新已有图

1. 选中已经绑定数据表的小图，打开“数据工作台”。“从文件刷新”可选择 XLSX、CSV 或 TSV。此功能需要本地绘图服务。程序不会在后台监视文件，也不会靠文件名自动关联图形。
2. 选择 Excel 工作表和表头行。再次打开同一工程时，上次选过的工作表、表头和读取选项可供核对。工作表名称有变时请重新选择。隐藏行要明确选择包含或排除，带纯零格式的数字编号可选原值或补零后的显示值。请检查重复编号提示，尤其是原值 1、显示值 001 和原本就是文本的 001 同时出现时。
3. 公式只读上次保存的结果，每次刷新都需重新确认。若公式没有缓存或单元格报错，请在可信工作簿中修正、重算并保存，或提供已核对的值。复杂数字格式只读原值，编号应先在源文件中存为文本。
4. 在预览中检查文件指纹、读取设置、行数与变动样例，以及将更新的小图。只有明确建立联动关系的小图一起更新。存在完整且唯一的已声明对象编号时按编号比较，否则按行位置比较。表头调序时按原列名匹配。遇到改名或多出的列，逐项核对新列、样例和未使用的列。需为每个原列指定唯一的新列。缺少必要列时请取消刷新并核对原表。
5. 点“重跑并比对”，查看每张图的分析变化。点“确认替换”后才修改工程。任一图锁定、数据无效或计算失败时整组保留原状。可一次撤销整组更新。只想复算当前表时，直接点工作台的“重跑并比对”，无需重新选择文件。

工程保存原始版本、当前表、源文件名、文件 SHA-256、按原始单元格字符串计算的表格 SHA-256，以及所选工作表和导入规则。粘贴数据记录粘贴内容指纹。用户修改过的表格可能与源文件不同。工程含实际表格内容，分享前请核查是否需要去标识化。刷新记录不包含文件访问句柄、工作簿二进制内容或未选工作表的内容。

## 在命令行确认 Excel 读取规则

在仓库根目录运行以下示例，按实际文件和表头替换参数。

```sh
python sci_figures.py inspect data.xlsx --sheet Results --json
```

若结果包含 `workbook_review`，请先核对风险。以下为 `rules.json` 示例。表头行和编号列均从 1 开始计数。多工作表文件必须通过 `--sheet` 指定工作表名称或从 0 开始的索引。

```json
{
  "headerRow": 2,
  "choices": {
    "hidden": "exclude",
    "ids": {"2": "display"},
    "formulas": "cached"
  }
}
```

示例读取第 2 行作为表头，排除隐藏数据行，按第 2 列的补零格式读取编号，并使用已核对的公式缓存。请只提供适用于该工作表的字段。`hidden` 可选 `include` 或 `exclude`。编号列可选 `raw` 或 `display`。没有核对过公式结果时应省略 `formulas`。

```sh
python sci_figures.py inspect data.xlsx --sheet Results --excel-options rules.json --json
python sci_figures.py discover data.xlsx --sheet Results --excel-options rules.json --context design.json --json
python sci_figures.py route data.xlsx --sheet Results --excel-options rules.json --structure group-comparison --design independent --group group --unit unit --value value --order Control,Treatment --json
```

以上命令复用同一份读取规则。`route` 在检验通过后返回带读取选项的绘图命令。`figure_workbench.py`、`data_family_workbench.py` 和 `advanced_template_workbench.py` 的绘图命令也接受 `--excel-options`。重新配色时会检查原文件指纹、工作表和导入选项。关于 `design.json` 的填写方法，请见[智能选图说明](figure-discovery.md)。

XLSX 工作簿上限为 2 MB，选定数据区最多 10,000 行观测、100 列，每格最多 1,000 个字符。大表请先导出核对后的 UTF-8 CSV 或 TSV。对象编号、组名和其他标识字段保留文本 `NA`、`N/A`、`NULL`、`001` 和 `1` 的区别。数值列的缺失值不会当成零。缺失必需数值时，智能选图和工作台会要求处理，命令行分析沿用各工作流已声明的缺失处理规则。

## 只读重放工程

```sh
python sci_figures.py replay demo/first-figure/first-figure.json --json
```

`replay` 默认只读取当前活动小图的内嵌数据、绘图配方及已确认且仍与当前数据绑定的统计设置。它不会执行工程内的脚本或命令，不会按工程内的路径读取外部数据，也不会改写工程。

| 状态 | 含义 |
| --- | --- |
| `matched` | 已保存的分析字段与本次重算一致 |
| `changed` | 分析结果有变化，报告列出变化字段 |
| `blocked` | 有未提交草稿、统计记录已失效、来源指纹不符或计算失败 |
| `skipped` | 缺少可复算的配方、内嵌表格或已有分析记录 |

结果只覆盖内嵌表格和分析记录。纯图片、外部模型的拟合过程、手工图面编辑和最终印刷视觉效果均需单独核查。对于外部提供的分析结果，只能核对绘图环节。数值比较采用相对容差 `1e-10`，忽略更新时间、文件名和字体等显示元数据。出现变化、阻断或没有任何可比对项目时，命令返回非零退出码。

### 核对指定文件

`python sci_figures.py replay figure.json --source results.xlsx --json` 会额外检查本地源文件。可重复使用 `--source`，每个 CSV、TSV 或 XLSX 文件最大 2 MB。按文件名或文件指纹定位活动小图，并按已保存的工作表、表头、读取选项及列映射核对数据。文件字节有变化但所选数据相同会提示复核。数据有变化、映射失效或找不到对应来源时检查失败。外部核对报告不列出单元格内容，不会自动刷新或覆盖工程。
