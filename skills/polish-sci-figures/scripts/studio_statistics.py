"""Bounded, explicit-design statistical comparisons for Figure Studio.

No model is inferred from a plot or from the resulting P values. Unit identity,
design and the comparison family must be confirmed before raw-data analysis.
References: scipy.stats.ttest_ind, ttest_rel, mannwhitneyu, wilcoxon;
statsmodels.stats.multitest.multipletests (Holm step-down adjustment).
Multi-group procedures: scipy.stats.f_oneway with tukey_hsd (Tukey-Kramer) or
dunnett; scipy.stats.kruskal with Dunn's rank-sum comparisons (Dunn 1964, tie
corrected); scipy.stats.fisher_exact for binary outcomes with a Newcombe
hybrid-score interval for the difference of proportions (Newcombe 1998).
Paired designs: exact McNemar test on discordant pairs with Newcombe's
paired-difference interval (1998, method 10); three or more paired conditions
also report scipy.stats.friedmanchisquare or a one-way repeated-measures ANOVA
with the Greenhouse-Geisser correction as their omnibus test.
Two factors: a fixed-effects two-way ANOVA with interaction, Type III sums of
squares from sum-to-zero contrasts (the convention of SAS, SPSS and Prism for
unbalanced data), followed by simple-effect comparisons within each level of
the second factor that use the model's pooled error.
"""
from __future__ import annotations

import csv
import hashlib
import inspect
import io
import itertools
import math
import re
import warnings
from decimal import Decimal, localcontext

import numpy as np
import scipy
from scipy import stats

MAX_ROWS = 10000
MAX_GROUPS = 10
MAX_FACETS = 12
MAX_COMPARISONS = 120
MAX_PERMUTATION_WORK = 20_000_000
SEED = 18731
METHOD_NAMES = {
    'welch': 'Welch two-sample t-test',
    'mannwhitney': 'Mann–Whitney U distribution test',
    'paired_t': 'Paired t-test',
    'wilcoxon': 'Wilcoxon signed-rank test',
    'tukey': 'One-way ANOVA with Tukey HSD comparisons',
    'dunnett': 'One-way ANOVA with Dunnett comparisons',
    'dunn': 'Kruskal–Wallis test with Dunn comparisons',
    'fisher': 'Fisher exact test',
    'mcnemar': 'McNemar exact test',
    'twoway': 'Two-way ANOVA',
}
METHOD_DESIGNS = {'welch': 'independent', 'mannwhitney': 'independent',
                  'paired_t': 'paired', 'wilcoxon': 'paired',
                  'tukey': 'independent', 'dunnett': 'independent',
                  'dunn': 'independent', 'fisher': 'independent', 'mcnemar': 'paired',
                  'twoway': 'independent'}
BINARY_METHODS = {'independent': 'fisher', 'paired': 'mcnemar'}
# Procedures that analyse every group of a facet together. Their comparison
# family is part of the method: Tukey is all-pairs, Dunnett is many-to-one.
GROUP_METHODS = {'tukey': 'all_pairs', 'dunnett': 'control', 'dunn': None}
TEST_NAMES = {
    'tukey': 'One-way ANOVA; Tukey HSD pairwise comparisons',
    'dunnett': 'One-way ANOVA; Dunnett comparisons with control',
    'dunn': 'Kruskal–Wallis test; Dunn pairwise comparisons, Holm-adjusted',
    'twoway': 'Two-way ANOVA; comparisons within each facet from the pooled error, Holm-adjusted',
}
RAW_KEYS = {'mode', 'group', 'value', 'unit', 'design', 'method', 'family',
            'control', 'facet', 'order', 'design_confirmed', 'unit_role', 'goal',
            'filter_column', 'filter_value', 'unit_mode', 'outcome_type'}
RESULT_KEYS = {'mode', 'group_a', 'group_b', 'p_value', 'method_label',
               'adjustment', 'correction_method', 'family', 'control', 'facet',
               'order', 'results_confirmed'}


def fail(zh, en):
    raise ValueError(f'{zh} / {en}')


def table_hash(rows):
    """Canonical CSV digest, identical to the server's newly written data.csv."""
    stream = io.StringIO(newline='')
    csv.writer(stream).writerows(rows)
    return hashlib.sha256(stream.getvalue().encode('utf-8')).hexdigest()


def validate_rows(rows):
    if not isinstance(rows, list) or not 2 <= len(rows) <= MAX_ROWS + 1:
        fail('需要表头及 1–10000 行数据', 'Expected a header and 1–10000 data rows')
    header = rows[0]
    if (not isinstance(header, list) or not 1 <= len(header) <= 100 or
            any(not isinstance(x, str) or not x.strip() for x in header) or
            len(set(header)) != len(header)):
        fail('列名必须非空且唯一', 'Column names must be nonempty and unique')
    if any(not isinstance(row, list) or len(row) != len(header) or
           any(not isinstance(x, str) or len(x) > 1000 for x in row) for row in rows[1:]):
        fail('数据表必须矩形且单元格不超过 1000 字符', 'Expected a rectangular string table; cell limit 1000 characters')
    return header


def _column(config, key, header, optional=False):
    value = config.get(key)
    if optional and value in (None, ''):
        return None
    if not isinstance(value, str) or value not in header:
        fail(f'请选择有效的 {key} 列', f'Choose a valid {key} column')
    return header.index(value)


def _text(raw, key, line):
    text = raw.strip()
    if not text or len(text) > 200:
        fail(f'第 {line} 行 {key} 为空或过长', f'Row {line}: {key} must contain 1–200 characters')
    return text


def _number(raw, key, line):
    try:
        value = float(raw)
    except (TypeError, ValueError):
        fail(f'第 {line} 行 {key} 不是数值；未删除任何行', f'Row {line}: {key} is not numeric; no rows were dropped')
    if not math.isfinite(value):
        fail(f'第 {line} 行 {key} 含缺失值或非有限值', f'Row {line}: {key} contains a missing or nonfinite value')
    return value


def holm(values):
    """Holm-adjusted P in original order, monotone in ascending raw P."""
    values = list(values)
    if any(not math.isfinite(p) or not 0 <= p <= 1 for p in values):
        fail('P 值必须在 0–1 之间', 'P values must be finite and between 0 and 1')
    output = [0.0] * len(values)
    running = 0.0
    for rank, index in enumerate(sorted(range(len(values)), key=values.__getitem__)):
        running = max(running, min(1.0, values[index] * (len(values) - rank)))
        output[index] = running
    return output


def recommendations(design, goal='mean', groups=2, family='all_pairs', outcome_type='continuous', facet=False):
    """Order by declared design/estimand, never by observed significance.

    With three or more independent groups the matching multi-group procedure
    follows each two-sample method; two-group requests are unchanged.
    """
    if design not in ('independent', 'paired') or goal not in ('mean', 'distribution'):
        return []
    if outcome_type == 'binary':
        methods = [BINARY_METHODS[design]]
    elif design == 'paired':
        methods = ['paired_t', 'wilcoxon']
        if goal == 'distribution':
            methods.reverse()
    else:
        many = isinstance(groups, int) and groups >= 3
        mean = ['welch'] + (['twoway'] if facet else []) + ((['dunnett', 'tukey'] if family == 'control' else ['tukey', 'dunnett']) if many else [])
        rank = ['mannwhitney'] + (['dunn'] if many else [])
        methods = rank if outcome_type == 'ordinal' else rank + mean if goal == 'distribution' else mean + rank
    conditions = {
        'tukey': ('多组均值的全部两两比较；单因素方差分析后用 Tukey HSD 控制整体错误率，要求各组方差相近。', 'All pairwise mean comparisons after one-way ANOVA; Tukey HSD controls the family-wise error rate and assumes similar group variances.'),
        'dunnett': ('各组均值分别与同一对照组比较；Dunnett 法控制整体错误率，要求各组方差相近。', 'Compare each group mean with one control; Dunnett controls the family-wise error rate and assumes similar group variances.'),
        'dunn': ('多组分布的秩比较；Kruskal–Wallis 检验后用 Dunn 法两两比较并作 Holm 校正。', 'Rank comparison of several distributions; Dunn comparisons after Kruskal–Wallis with Holm adjustment.'),
        'twoway': ('同时分析组别与分层两个因素及其交互作用；各分层内的组间比较使用模型的合并误差，要求各单元格方差相近。', 'Analyse the group factor, the facet factor and their interaction together; comparisons within each facet use the model pooled error and assume similar cell variances.'),
        'mcnemar': ('比较同一研究单位在两种条件下的是／否比例；只使用结果不一致的配对，精确计算。', 'Compare yes/no proportions of the same units under two conditions; exact, using the discordant pairs only.'),
        'fisher': ('比较独立组的是／否比例；适用于小样本，不依赖大样本近似。', 'Compare yes/no proportions between independent groups; exact, without a large-sample approximation.'),
        'welch': ('比较独立研究单位的均值；不要求组间等方差。', 'Compare means of independent experimental units without assuming equal variances.'),
        'mannwhitney': ('比较独立样本的分布；不能一般性解释为中位数检验。', 'Compare independent distributions; this is not generally a test of medians.'),
        'paired_t': ('比较同一研究单位的平均差值；小样本时需关注差值分布。', 'Compare mean within-unit differences; examine the difference distribution in small samples.'),
        'wilcoxon': ('比较配对差值的符号秩；位置解释要求差值分布对称。', 'Signed-rank comparison of paired differences; a location interpretation requires symmetric differences.'),
    }
    return [{'method': key, 'rank': index + 1, 'name': METHOD_NAMES[key],
             'reason_zh': conditions[key][0], 'reason_en': conditions[key][1]}
            for index, key in enumerate(methods)]


def _order(observed, config):
    order = config.get('order')
    if order is None:
        return list(dict.fromkeys(observed))
    if (not isinstance(order, list) or any(not isinstance(x, str) or not x.strip() for x in order)
            or len(order) != len(set(order)) or set(order) != set(observed)):
        fail('分组顺序必须与实际组别完整对应', 'Group order must match every observed group exactly')
    return list(order)


def _pairs(order, config):
    if not 2 <= len(order) <= MAX_GROUPS:
        fail('每个分面需要 2–10 个组别', 'Each facet requires 2–10 groups')
    if config['family'] == 'all_pairs':
        return list(itertools.combinations(range(len(order)), 2))
    control = config.get('control')
    if not isinstance(control, str) or control not in order:
        fail('请选择实际存在的对照组', 'Choose an observed control group')
    c = order.index(control)
    return [(c, j) for j in range(len(order)) if j != c]


def _base_config(config, allowed):
    if not isinstance(config, dict) or set(config) - allowed:
        fail('统计配置包含未知字段', 'Statistics configuration contains unknown fields')
    if config.get('family') not in ('all_pairs', 'control'):
        fail('请明确比较族：全部两两比较或对照组比较', 'Declare all-pairs or control comparisons')


def _permutation_method():
    """Keep the same seeded Generator across SciPy's random_state/rng APIs."""
    parameters = inspect.signature(stats.PermutationMethod).parameters
    keyword = 'rng' if 'rng' in parameters else 'random_state'
    # Passing an integer to the legacy API would select RandomState instead of
    # Generator and change the seeded Monte Carlo assignments.
    return stats.PermutationMethod(n_resamples=9999, batch=128,
                                   **{keyword: np.random.default_rng(SEED)})


def _pair_test(a, b, method, permutation_budget):
    """Effect direction is group b minus group a throughout."""
    x = np.asarray([v[0] for v in a.values()], dtype=float)
    y = np.asarray([v[0] for v in b.values()], dtype=float)
    if METHOD_DESIGNS[method] == 'independent':
        # Table sorting must not change seeded Monte Carlo assignments (or the
        # order of floating-point reductions). This sorts local copies only.
        x.sort(); y.sort()
    if min(len(x), len(y)) < 2:
        fail('每组至少需要 2 个独立研究单位或完整配对', 'Each group requires at least two experimental units or complete pairs')
    notes = []
    if np.ptp(x) == 0 or np.ptp(y) == 0:
        notes.append({'zh': '至少一组观测值恒定；请确认测量精度与数据来源。', 'en': 'At least one group is constant; verify measurement precision and source data.'})
    if np.ptp(np.concatenate([x, y])) == 0:
        fail('所有观测值相同，无法估计差异的不确定性', 'All observations are identical; uncertainty of a difference cannot be estimated')
    extra = {}
    with warnings.catch_warnings(record=True) as caught, np.errstate(over='raise', invalid='raise', divide='raise'):
        warnings.simplefilter('always')
        try:
            if method == 'welch':
                if np.var(x, ddof=1) == 0 and np.var(y, ddof=1) == 0:
                    fail('两组均为恒定值，无法计算 Welch 检验', 'Both groups are constant; Welch variance cannot be estimated')
                test = stats.ttest_ind(y, x, equal_var=False, nan_policy='raise', alternative='two-sided')
                ci = test.confidence_interval(confidence_level=.95)
                extra = {'estimate': float(np.mean(y) - np.mean(x)), 'estimand': 'mean(group_b) - mean(group_a)',
                         'ci95': [float(ci.low), float(ci.high)], 'ci_scope': 'unadjusted pairwise 95% CI',
                         'degrees_of_freedom': float(test.df), 'p_method': 'Welch-Satterthwaite'}
            elif method == 'mannwhitney':
                ties = len(set(np.concatenate([x, y]))) < len(x) + len(y)
                if min(len(x), len(y)) < 10 and (ties or len(x) + len(y) > 50):
                    if len(x) + len(y) > 200:
                        fail('小样本秩检验需要置换计算；本地界面最多支持合计 200 个单位', 'Small-sample rank-test permutation is limited to 200 combined units in this local interface')
                    permutation_budget[0] += 9999 * (len(x) + len(y))
                    if permutation_budget[0] > MAX_PERMUTATION_WORK:
                        fail('本次小样本置换计算超出本地计算上限；请缩小预先指定的比较族', 'Small-sample permutations exceed this local computation limit; reduce the prespecified comparison family')
                    pm = _permutation_method()
                    label = 'permutation, up to 9999 resamples, seed 18731'
                else:
                    pm = 'exact' if min(len(x), len(y)) <= 8 and not ties else 'asymptotic'
                    label = pm + ('; tie and continuity correction' if pm == 'asymptotic' else '')
                # A two-sided comparison is invariant to exchanging group labels.
                # Canonicalize the permutation pools as well as within-pool order.
                swap = (len(x), tuple(x)) < (len(y), tuple(y))
                first, second = (x, y) if swap else (y, x)
                test = stats.mannwhitneyu(first, second, alternative='two-sided', method=pm, nan_policy='raise')
                u_b = len(x) * len(y) - test.statistic if swap else test.statistic
                extra = {'estimate': float(u_b / (len(x) * len(y))), 'statistic': float(u_b),
                         'estimand': 'Pr(group_b > group_a) + 0.5 Pr(tie)', 'p_method': label}
            else:
                # Align by identity, not table row order. Decimal subtraction preserves
                # exact ties in user-provided decimal measurements without rounding data.
                keys = sorted(a)
                x = np.asarray([a[k][0] for k in keys]); y = np.asarray([b[k][0] for k in keys])
                with localcontext() as context:
                    context.prec = 1100
                    difference = np.asarray([float(Decimal(b[k][1]) - Decimal(a[k][1])) for k in keys])
                if method == 'paired_t':
                    if np.ptp(difference) == 0:
                        fail('配对差值恒定，无法估计配对 t 检验的方差', 'Paired differences are constant; paired-t variance cannot be estimated')
                    test = stats.ttest_1samp(difference, 0, nan_policy='raise', alternative='two-sided')
                    ci = test.confidence_interval(confidence_level=.95)
                    extra = {'estimate': float(np.mean(difference)), 'estimand': 'mean(group_b - group_a)',
                             'ci95': [float(ci.low), float(ci.high)], 'ci_scope': 'unadjusted pairwise 95% CI',
                             'degrees_of_freedom': float(test.df), 'p_method': 'paired t on within-unit differences'}
                else:
                    if not np.any(difference):
                        fail('所有配对差值均为零，不能计算符号秩检验', 'All paired differences are zero; signed-rank inference is undefined')
                    nonzero = difference[difference != 0]
                    tied = len(set(abs(nonzero))) < len(nonzero) or len(nonzero) != len(difference)
                    if tied and len(difference) <= 30:
                        permutation_budget[0] += 9999 * len(difference)
                        if permutation_budget[0] > MAX_PERMUTATION_WORK:
                            fail('本次小样本置换计算超出本地计算上限；请缩小预先指定的比较族', 'Small-sample permutations exceed this local computation limit; reduce the prespecified comparison family')
                        pm = _permutation_method()
                        label = 'permutation, up to 9999 sign flips, seed 18731'
                    else:
                        # SciPy <1.15 calls the normal approximation 'approx';
                        # newer releases retain that alias for 'asymptotic'.
                        pm = 'exact' if not tied and len(difference) <= 50 else 'approx'
                        label = 'exact' if pm == 'exact' else 'asymptotic'
                    test = stats.wilcoxon(difference, alternative='two-sided', zero_method='wilcox',
                                          method=pm, nan_policy='raise')
                    extra = {'descriptive_median_difference': float(np.median(difference)),
                             'estimand': 'signed ranks of within-unit differences', 'p_method': label,
                             'zero_differences': int(len(difference) - len(nonzero))}
                extra['difference_computation'] = 'decimal subtraction of supplied numeric text'
        except (FloatingPointError, OverflowError) as exc:
            fail('数值范围或精度无法稳定支持本次检验', 'Numeric range or precision prevents stable inference')
    if not math.isfinite(float(test.statistic)) or not math.isfinite(float(test.pvalue)):
        fail('本次检验未得到有限结果，请检查数据变异与样本数', 'The test did not produce finite results; check variation and sample sizes')
    for item in caught:
        notes.append({'zh': '统计引擎提示：' + str(item.message), 'en': str(item.message)})
    return {'p_raw': float(test.pvalue), 'statistic': float(test.statistic),
            'n_a': len(x), 'n_b': len(y), **extra}, notes


def _spread_note(spread, smallest, zh, en):
    """Report clearly unequal standard deviations, allowing for small-sample noise.

    A twofold ratio is the usual rule of thumb, but with fewer than ten units
    per group equal-variance samples exceed it often by chance, so the note
    then waits for a threefold ratio.
    """
    limit = 2 if smallest >= 10 else 3
    if min(spread) > 0 and max(spread) / min(spread) <= limit:
        return []
    ratio = '' if min(spread) == 0 else f'{max(spread) / min(spread):.1f}'
    return [{'zh': zh.format('有一组为恒定值' if not ratio else f'最大与最小标准差相差 {ratio} 倍'),
             'en': en.format('one of them is constant' if not ratio else f'the largest standard deviation is {ratio} times the smallest')}]


def _seeded(function):
    """Seed keyword for SciPy's random_state/rng transition, as a Generator."""
    keyword = 'rng' if 'rng' in inspect.signature(function).parameters else 'random_state'
    return {keyword: np.random.default_rng(SEED)}


def _wilson(successes, n):
    z = stats.norm.ppf(.975)
    p = successes / n
    centre, half = p + z * z / (2 * n), z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))
    return (centre - half) / (1 + z * z / n), (centre + half) / (1 + z * z / n)


def _fisher_test(a, b):
    """Exact two-sided test of two independent proportions; direction b - a."""
    x = np.asarray([v[0] for v in a.values()], dtype=float)
    y = np.asarray([v[0] for v in b.values()], dtype=float)
    if min(len(x), len(y)) < 2:
        fail('每组至少需要 2 个独立研究单位或完整配对', 'Each group requires at least two experimental units or complete pairs')
    if np.any((x != 0) & (x != 1)) or np.any((y != 0) & (y != 1)):
        fail('是／否结局只能包含 0 和 1', 'A yes/no outcome may contain only 0 and 1')
    ya, yb = int(x.sum()), int(y.sum())
    if ya + yb in (0, len(x) + len(y)):
        fail('所有观测值相同，无法估计差异的不确定性', 'All observations are identical; uncertainty of a difference cannot be estimated')
    test = stats.fisher_exact([[yb, len(y) - yb], [ya, len(x) - ya]], alternative='two-sided')
    pa, pb = ya / len(x), yb / len(y)
    (la, ua), (lb, ub) = _wilson(ya, len(x)), _wilson(yb, len(y))
    low = pb - pa - math.sqrt((pb - lb) ** 2 + (ua - pa) ** 2)
    high = pb - pa + math.sqrt((ub - pb) ** 2 + (pa - la) ** 2)
    odds = float(test.statistic)
    return {'p_raw': float(test.pvalue), 'n_a': len(x), 'n_b': len(y),
            'events_a': ya, 'events_b': yb, 'proportion_a': pa, 'proportion_b': pb,
            'estimate': pb - pa, 'estimand': 'proportion(group_b) - proportion(group_a)',
            'ci95': [max(-1.0, low), min(1.0, high)], 'ci_scope': 'unadjusted pairwise 95% CI',
            'ci_method': 'Newcombe hybrid score', 'odds_ratio': odds if math.isfinite(odds) else None,
            'p_method': 'Fisher exact, two-sided'}, []


def _mcnemar_test(a, b):
    """Exact McNemar test for paired yes/no outcomes; direction b - a."""
    keys = sorted(a)
    x = np.asarray([a[k][0] for k in keys], dtype=float)
    y = np.asarray([b[k][0] for k in keys], dtype=float)
    if len(keys) < 2:
        fail('每组至少需要 2 个独立研究单位或完整配对', 'Each group requires at least two experimental units or complete pairs')
    if np.any((x != 0) & (x != 1)) or np.any((y != 0) & (y != 1)):
        fail('是／否结局只能包含 0 和 1', 'A yes/no outcome may contain only 0 and 1')
    n = len(keys)
    both, only_a = int(((x == 1) & (y == 1)).sum()), int(((x == 1) & (y == 0)).sum())
    only_b, neither = int(((x == 0) & (y == 1)).sum()), int(((x == 0) & (y == 0)).sum())
    if only_a + only_b == 0:
        fail('所有配对的结果都一致，无法检验两种条件的差异', 'Every pair has the same outcome under both conditions; a difference cannot be tested')
    test = stats.binomtest(only_b, only_a + only_b, .5, alternative='two-sided')
    pa, pb = (both + only_a) / n, (both + only_b) / n
    (la, ua), (lb, ub) = _wilson(both + only_a, n), _wilson(both + only_b, n)
    # Newcombe (1998) method 10: square-and-add with the continuity-corrected
    # phi coefficient of the paired table.
    margins = (both + only_a) * (only_b + neither) * (both + only_b) * (only_a + neither)
    numerator = both * neither - only_a * only_b
    if numerator > 0:
        numerator = max(numerator - n / 2, 0)
    phi = numerator / math.sqrt(margins) if margins else 0.0
    low = pb - pa - math.sqrt(max(0.0, (pb - lb) ** 2 - 2 * phi * (pb - lb) * (ua - pa) + (ua - pa) ** 2))
    high = pb - pa + math.sqrt(max(0.0, (ub - pb) ** 2 - 2 * phi * (ub - pb) * (pa - la) + (pa - la) ** 2))
    return {'p_raw': float(test.pvalue), 'n_a': n, 'n_b': n,
            'events_a': both + only_a, 'events_b': both + only_b,
            'discordant_a': only_a, 'discordant_b': only_b,
            'proportion_a': pa, 'proportion_b': pb,
            'estimate': pb - pa, 'estimand': 'proportion(group_b) - proportion(group_a), paired',
            'ci95': [max(-1.0, low), min(1.0, high)], 'ci_scope': 'unadjusted pairwise 95% CI',
            'ci_method': 'Newcombe paired score (method 10)',
            'p_method': 'exact binomial test of discordant pairs, two-sided'}, []


def _paired_omnibus(groups, order, method):
    """Omnibus test across three or more paired conditions, or None.

    The pairwise tests remain the basis of every annotation; this adds the
    overall test that reports usually state beside them.
    """
    keys = sorted(groups[order[0]])
    matrix = np.asarray([[groups[g][k][0] for g in order] for k in keys], dtype=float)
    n, k = matrix.shape
    notes = []
    try:
        with warnings.catch_warnings(), np.errstate(over='raise', invalid='raise', divide='raise'):
            warnings.simplefilter('ignore')
            if method == 'wilcoxon':
                test = stats.friedmanchisquare(*matrix.T)
                omnibus = {'name': 'Friedman test', 'statistic': float(test.statistic), 'statistic_label': 'χ²',
                           'degrees_of_freedom': [k - 1], 'p': float(test.pvalue)}
                if n < 10:
                    notes.append({'zh': '研究单位少于 10 个；Friedman 检验的卡方近似较粗略。', 'en': 'Fewer than ten units; the chi-square approximation of the Friedman test is rough.'})
            else:
                grand = matrix.mean()
                ss_condition = n * float(((matrix.mean(axis=0) - grand) ** 2).sum())
                ss_unit = k * float(((matrix.mean(axis=1) - grand) ** 2).sum())
                ss_error = float(((matrix - grand) ** 2).sum()) - ss_condition - ss_unit
                if n < 2 or ss_error <= 0:
                    return None, notes
                f = (ss_condition / (k - 1)) / (ss_error / ((k - 1) * (n - 1)))
                covariance = np.cov(matrix, rowvar=False)
                centred = covariance - covariance.mean(axis=0) - covariance.mean(axis=1)[:, None] + covariance.mean()
                epsilon = float(np.trace(centred) ** 2 / ((k - 1) * (centred ** 2).sum()))
                epsilon = min(1.0, max(1 / (k - 1), epsilon))
                df = [epsilon * (k - 1), epsilon * (k - 1) * (n - 1)]
                omnibus = {'name': 'Repeated-measures ANOVA, Greenhouse–Geisser corrected', 'statistic': float(f),
                           'statistic_label': 'F', 'degrees_of_freedom': df, 'epsilon': epsilon,
                           'p': float(stats.f.sf(f, *df)),
                           'p_uncorrected': float(stats.f.sf(f, k - 1, (k - 1) * (n - 1)))}
    except (FloatingPointError, OverflowError, ValueError):
        return None, notes
    if not math.isfinite(omnibus['statistic']) or not math.isfinite(omnibus['p']):
        return None, notes
    return omnibus, notes


def _effect_coding(index, levels):
    """Sum-to-zero contrast columns: the last level is minus the others."""
    columns = np.zeros((len(index), levels - 1))
    for row, level in enumerate(index):
        if level < levels - 1:
            columns[row, level] = 1.0
        else:
            columns[row, :] = -1.0
    return columns


def _two_way(jobs, group_name, facet_name):
    """Fixed-effects two-way ANOVA with interaction and simple-effect tests.

    ``jobs`` holds one (item, groups, pairs) entry per facet. Returns the
    pairwise results per facet, the ANOVA table and notes. Effect direction
    is group b minus group a within a facet.
    """
    order = jobs[0][0]['group_order']
    if len(jobs) < 2:
        fail('双因素方差分析需要分层列含有至少两个水平', 'Two-way ANOVA requires a facet column with at least two levels')
    if any(set(item['group_order']) != set(order) for item, _, _ in jobs):
        fail('每个分层须包含相同的全部组别，才能估计交互作用', 'Every facet must contain the same complete set of groups to estimate the interaction')
    seen = set()
    for _, groups, _ in jobs:
        units = {unit for observations in groups.values() for unit in observations}
        if seen & units:
            fail('同一研究单位出现在多个分层中；这是重复测量设计，不适用此独立样本的双因素方差分析', 'A unit appears in several facets; that is a repeated-measures design, which this independent two-way ANOVA does not cover')
        seen |= units
    cells, values, a_index, b_index = {}, [], [], []
    for b, (_, groups, _) in enumerate(jobs):
        for a, name in enumerate(order):
            cell = np.sort(np.asarray([v[0] for v in groups[name].values()], dtype=float))
            if len(cell) < 2:
                fail('每个组别与分层的组合至少需要 2 个独立研究单位', 'Every group-by-facet cell requires at least two experimental units')
            cells[a, b] = cell
            values.extend(cell); a_index.extend([a] * len(cell)); b_index.extend([b] * len(cell))
    y = np.asarray(values)
    levels_a, levels_b, total = len(order), len(jobs), len(values)
    error_df = total - levels_a * levels_b
    notes = []
    with warnings.catch_warnings(), np.errstate(over='raise', invalid='raise', divide='raise'):
        warnings.simplefilter('ignore')
        try:
            xa, xb = _effect_coding(a_index, levels_a), _effect_coding(b_index, levels_b)
            xab = np.einsum('ni,nj->nij', xa, xb).reshape(total, -1)
            one = np.ones((total, 1))

            def rss(*blocks):
                design = np.hstack(blocks)
                return float(((y - design @ np.linalg.lstsq(design, y, rcond=None)[0]) ** 2).sum())
            error_ss = sum(float(((cell - cell.mean()) ** 2).sum()) for cell in cells.values())
            if error_ss <= 0:
                fail('各单元格均为恒定值，无法估计组内方差', 'Every cell is constant; within-cell variance cannot be estimated')
            mse = error_ss / error_df
            terms = [('group', group_name, levels_a - 1, rss(one, xb, xab)),
                     ('facet', facet_name, levels_b - 1, rss(one, xa, xab)),
                     ('interaction', f'{group_name} × {facet_name}', (levels_a - 1) * (levels_b - 1), rss(one, xa, xb))]
            effects = []
            for term, label, df, reduced in terms:
                ss = max(0.0, reduced - error_ss)
                f = (ss / df) / mse
                effects.append({'term': term, 'label': label, 'sum_of_squares': ss, 'degrees_of_freedom': df,
                                'mean_square': ss / df, 'f': float(f), 'p': float(stats.f.sf(f, df, error_df)),
                                'partial_eta_squared': ss / (ss + error_ss)})
            critical = float(stats.t.ppf(.975, error_df))
            results = []
            for b, (_, _, pairs) in enumerate(jobs):
                facet_results = []
                for i, j in pairs:
                    first, second = cells[i, b], cells[j, b]
                    estimate = float(second.mean() - first.mean())
                    se = math.sqrt(mse * (1 / len(first) + 1 / len(second)))
                    t = estimate / se
                    facet_results.append({'p_raw': float(2 * stats.t.sf(abs(t), error_df)), 'statistic': float(t),
                                          'n_a': len(first), 'n_b': len(second), 'estimate': estimate,
                                          'estimand': 'mean(group_b) - mean(group_a) within this facet',
                                          'ci95': [estimate - critical * se, estimate + critical * se],
                                          'ci_scope': 'unadjusted pairwise 95% CI', 'degrees_of_freedom': float(error_df),
                                          'p_method': 't with the two-way ANOVA pooled error'})
                results.append(facet_results)
        except (FloatingPointError, OverflowError, np.linalg.LinAlgError):
            fail('数值范围或精度无法稳定支持本次检验', 'Numeric range or precision prevents stable inference')
    numbers = [e[k] for e in effects for k in ('f', 'p')] + [r[k] for facet in results for r in facet for k in ('statistic', 'p_raw')]
    if any(not math.isfinite(v) for v in numbers):
        fail('本次检验未得到有限结果，请检查数据变异与样本数', 'The test did not produce finite results; check variation and sample sizes')
    notes.extend(_spread_note([float(np.std(cell, ddof=1)) for cell in cells.values()], min(len(cell) for cell in cells.values()),
                              '各组合的波动大小不一致（{}）；此方法假定方差相近，可改用 Welch t 检验（Holm 校正）在各分层内比较。',
                              'The group-by-facet cells vary unequally ({}); this procedure assumes similar variances. Consider Welch t-tests with Holm adjustment within each facet.'))
    sizes = {len(cell) for cell in cells.values()}
    table = {'name': 'Two-way ANOVA', 'sums_of_squares': 'Type III, sum-to-zero contrasts',
             'factor_a': group_name, 'factor_b': facet_name, 'effects': effects,
             'residual': {'sum_of_squares': error_ss, 'degrees_of_freedom': error_df, 'mean_square': mse},
             'balanced': len(sizes) == 1, 'observations': total}
    return results, table, notes


def _group_tests(groups, order, pairs, method, control):
    """Analyse all groups of one facet together; effect direction is b - a.

    Returns the comparisons in ``pairs`` order, the omnibus test and notes.
    Tukey and Dunnett P values are already adjusted within this family; Dunn
    returns unadjusted P values for the caller's Holm step.
    """
    if len(order) < 3:
        fail('此方法用于三组及以上；两组请选择两样本检验', 'This procedure is for three or more groups; choose a two-sample test for two groups')
    # Sorted local copies keep floating-point reductions and seeded integration
    # independent of table row order.
    samples = [np.sort(np.asarray([v[0] for v in groups[g].values()], dtype=float)) for g in order]
    if min(len(x) for x in samples) < 2:
        fail('每组至少需要 2 个独立研究单位或完整配对', 'Each group requires at least two experimental units or complete pairs')
    pooled = np.concatenate(samples)
    if np.ptp(pooled) == 0:
        fail('所有观测值相同，无法估计差异的不确定性', 'All observations are identical; uncertainty of a difference cannot be estimated')
    notes = []
    if any(np.ptp(x) == 0 for x in samples):
        notes.append({'zh': '至少一组观测值恒定；请确认测量精度与数据来源。', 'en': 'At least one group is constant; verify measurement precision and source data.'})
    total, results = len(pooled), []
    with warnings.catch_warnings(record=True) as caught, np.errstate(over='raise', invalid='raise', divide='raise'):
        warnings.simplefilter('always')
        try:
            if method == 'dunn':
                omnibus_test = stats.kruskal(*samples, nan_policy='raise')
                ranks = stats.rankdata(pooled)
                bounds = np.cumsum([0] + [len(x) for x in samples])
                mean_rank = [float(ranks[bounds[i]:bounds[i + 1]].mean()) for i in range(len(samples))]
                _, counts = np.unique(pooled, return_counts=True)
                tie_term = float(((counts ** 3 - counts).sum()) / (12 * (total - 1)))
                base = total * (total + 1) / 12 - tie_term
                for a, b in pairs:
                    z = (mean_rank[b] - mean_rank[a]) / math.sqrt(base * (1 / len(samples[a]) + 1 / len(samples[b])))
                    results.append({'p_raw': float(2 * stats.norm.sf(abs(z))), 'statistic': float(z),
                                    'n_a': len(samples[a]), 'n_b': len(samples[b]),
                                    'mean_rank_a': mean_rank[a], 'mean_rank_b': mean_rank[b],
                                    'estimand': 'mean rank(group_b) - mean rank(group_a), ranks pooled over all groups',
                                    'p_method': "Dunn z, tie-corrected normal approximation"})
                omnibus = {'name': 'Kruskal–Wallis test', 'statistic': float(omnibus_test.statistic), 'statistic_label': 'H',
                           'degrees_of_freedom': [len(samples) - 1], 'p': float(omnibus_test.pvalue)}
                if min(len(x) for x in samples) < 5:
                    notes.append({'zh': '部分组少于 5 个单位；Dunn 法的正态近似在小样本下较粗略。', 'en': 'Some groups have fewer than five units; the normal approximation behind Dunn comparisons is rough in small samples.'})
            else:
                spread = [float(np.std(x, ddof=1)) for x in samples]
                if max(spread) == 0:
                    fail('各组均为恒定值，无法估计组内方差', 'Every group is constant; within-group variance cannot be estimated')
                omnibus_test = stats.f_oneway(*samples)
                omnibus = {'name': 'One-way ANOVA', 'statistic': float(omnibus_test.statistic), 'statistic_label': 'F',
                           'degrees_of_freedom': [len(samples) - 1, total - len(samples)], 'p': float(omnibus_test.pvalue)}
                notes.extend(_spread_note(spread, min(len(x) for x in samples),
                                          '各组的波动大小不一致（{}）；此方法假定方差相近，可改用 Welch t 检验（Holm 校正）。',
                                          'The groups vary unequally ({}); this procedure assumes similar variances. Consider Welch t-tests with Holm adjustment.'))
                if method == 'tukey':
                    test = stats.tukey_hsd(*samples)
                    interval = test.confidence_interval(confidence_level=.95)
                    for a, b in pairs:
                        results.append({'p_family': float(test.pvalue[b, a]), 'statistic': float(test.statistic[b, a]),
                                        'n_a': len(samples[a]), 'n_b': len(samples[b]),
                                        'estimate': float(samples[b].mean() - samples[a].mean()),
                                        'estimand': 'mean(group_b) - mean(group_a)',
                                        'ci95': [float(interval.low[b, a]), float(interval.high[b, a])],
                                        'ci_scope': 'simultaneous 95% CI within this comparison family',
                                        'degrees_of_freedom': float(total - len(samples)),
                                        'p_method': 'Tukey-Kramer studentized range'})
                else:
                    c = order.index(control)
                    others = [j for j in range(len(order)) if j != c]
                    test = stats.dunnett(*[samples[j] for j in others], control=samples[c],
                                         alternative='two-sided', **_seeded(stats.dunnett))
                    interval = test.confidence_interval(confidence_level=.95)
                    position = {j: i for i, j in enumerate(others)}
                    for a, b in pairs:
                        i = position[b]
                        results.append({'p_family': float(test.pvalue[i]), 'statistic': float(test.statistic[i]),
                                        'n_a': len(samples[a]), 'n_b': len(samples[b]),
                                        'estimate': float(samples[b].mean() - samples[a].mean()),
                                        'estimand': 'mean(group_b) - mean(group_a)',
                                        'ci95': [float(interval.low[i]), float(interval.high[i])],
                                        'ci_scope': 'simultaneous 95% CI within this comparison family',
                                        'degrees_of_freedom': float(total - len(samples)),
                                        'p_method': 'Dunnett multivariate t; quasi-Monte Carlo integration, seed 18731'})
        except (FloatingPointError, OverflowError):
            fail('数值范围或精度无法稳定支持本次检验', 'Numeric range or precision prevents stable inference')
    values = [omnibus['statistic'], omnibus['p']] + [r['statistic'] for r in results] + [r.get('p_raw', r.get('p_family')) for r in results]
    if any(not math.isfinite(v) for v in values):
        fail('本次检验未得到有限结果，请检查数据变异与样本数', 'The test did not produce finite results; check variation and sample sizes')
    if method != 'dunn':
        # A family-wise adjusted P lies between the unadjusted pooled-variance
        # P and its Bonferroni multiple. Enforcing these exact bounds keeps a
        # very small P from being reported as zero (or as seed-dependent
        # noise) once it falls below the precision of the numerical integral.
        family_size = len(order) * (len(order) - 1) // 2 if method == 'tukey' else len(order) - 1
        error_df = total - len(samples)
        within = math.sqrt(sum(float(((x - x.mean()) ** 2).sum()) for x in samples) / error_df)
        for result in results:
            t = result['estimate'] / (within * math.sqrt(1 / result['n_a'] + 1 / result['n_b']))
            unadjusted = float(2 * stats.t.sf(abs(t), error_df))
            bounded = min(max(result['p_family'], unadjusted), min(1.0, family_size * unadjusted))
            if bounded != result['p_family']:
                result['p_method'] += '; limited by the exact unadjusted and Bonferroni bounds'
            result['p_family'] = bounded
    for item in caught:
        notes.append({'zh': '统计引擎提示：' + str(item.message), 'en': str(item.message)})
    return results, omnibus, notes


def _raw(recipe, rows, config):
    _base_config(config, RAW_KEYS)
    if config.get('design_confirmed') is not True or config.get('unit_role') != 'independent_experimental_unit':
        fail('请确认研究设计及真实独立研究单位；技术重复不能视为独立样本', 'Confirm the design and genuine independent experimental unit; technical replicates are not independent samples')
    design, method = config.get('design'), config.get('method')
    if design not in ('independent', 'paired') or METHOD_DESIGNS.get(method) != design:
        fail('所选方法与研究设计不匹配', 'The selected method does not match the declared design')
    if config.get('goal', 'mean') not in ('mean', 'distribution'):
        fail('请选择均值或分布的分析目标', 'Choose a mean or distribution estimand')
    outcome_type = config.get('outcome_type', 'continuous')
    if outcome_type not in ('continuous', 'ordinal', 'binary'):
        fail('此数据类型需要专门分析；请连接已完成的比较结果', 'This outcome type requires a dedicated analysis; import completed comparison results')
    if outcome_type == 'ordinal' and (method not in ('mannwhitney', 'dunn') or design != 'independent'):
        fail('等级数据不能自动采用均值或配对差值检验', 'Ordinal outcomes cannot automatically use mean or paired-difference tests')
    if (outcome_type == 'binary') != (method in BINARY_METHODS.values()):
        fail('是／否结局使用 Fisher 精确检验（独立组）或 McNemar 检验（配对）；其他数据类型不适用这两种检验', 'Yes/no outcomes use the Fisher exact test (independent groups) or the McNemar test (paired); neither applies to other outcome types')
    if method == 'twoway' and (outcome_type != 'continuous' or config.get('facet') in (None, '')):
        fail('双因素方差分析需要连续测量值，并选择分层列作为第二个因素', 'Two-way ANOVA requires a continuous outcome and a facet column as the second factor')
    if GROUP_METHODS.get(method) not in (None, config['family']):
        fail('Tukey 法用于全部两两比较，Dunnett 法用于各组与对照组比较', 'Tukey applies to all pairwise comparisons and Dunnett to comparisons with one control')
    unit_mode = config.get('unit_mode', 'column')
    if unit_mode not in ('column', 'row') or unit_mode == 'row' and design != 'independent':
        fail('配对分析必须提供真实样本编号，不能按行号配对', 'Paired analysis requires genuine sample IDs; rows cannot establish pairing')
    header = rows[0]
    view = recipe.get('parameters', {}).get('view') if isinstance(recipe.get('parameters'), dict) else None
    filter_index = _column(config, 'filter_column', header, optional=True)
    filter_value = config.get('filter_value')
    if filter_index is not None and (not isinstance(filter_value, str) or not 1 <= len(filter_value.strip()) <= 200):
        fail('请明确筛选值', 'Declare the row-filter value')
    if filter_index is None and filter_value not in (None, ''):
        fail('筛选值需要对应筛选列', 'A filter value requires its filter column')
    if view == 'pca_loadings' and 'role' in header and (config.get('filter_column') != 'role' or filter_value != 'score'):
        fail('PCA 混合表须明确筛选 role = score，载荷不是研究单位', 'Filter the mixed PCA table explicitly to role = score; loadings are not experimental units')
    gi, vi = [_column(config, key, header) for key in ('group', 'value')]
    ui = _column(config, 'unit', header) if unit_mode == 'column' else None
    fi = _column(config, 'facet', header, optional=True)
    if gi == vi or ui is not None and ui in (gi, vi) or fi is not None and fi in (gi, vi, ui):
        fail('分组、结局、单位和分面须映射到不同列', 'Group, outcome, unit and facet must use distinct columns')
    facets = {}
    rows_used = 0
    identifiers = {}
    for line, row in enumerate(rows[1:], 2):
        if filter_index is not None and row[filter_index].strip() != filter_value.strip():
            continue
        rows_used += 1
        label = _text(row[fi], 'facet', line) if fi is not None else ''
        group = _text(row[gi], 'group', line)
        unit = _text(row[ui], 'unit', line) if ui is not None else f'row-{line}'
        if ui is not None:
            # Compare spellings before trimming can create a false pair.
            # Studio's statistics endpoint also runs without the gallery skill.
            key = re.sub(r'[\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff]', '', unit).strip()
            if not key:
                fail(f'第 {line} 行的对象编号不可见', f'Row {line}: invisible unit ID')
            spelling, first = identifiers.setdefault(key, (row[ui], line))
            if spelling != row[ui]:
                fail(f'第 {first}、{line} 行的编号仅有首尾空格或不可见字符差异，请核对原始记录',
                     f'Rows {first} and {line}: check IDs differing only by surrounding spaces or invisible characters')
        value = _number(row[vi], 'value', line)
        groups = facets.setdefault(label, {})
        observations = groups.setdefault(group, {})
        if unit in observations:
            fail(f'第 {line} 行：同一研究单位在同组同分面出现多次', f'Row {line}: a unit occurs repeatedly in the same group and facet; technical replicates require prior unit-level aggregation or a hierarchical model')
        observations[unit] = (value, row[vi].strip())
    if not facets:
        fail('筛选后没有可分析的观测值', 'No observations remain after the declared filter')
    if outcome_type == 'continuous' and all(
            value in (0, 1) for groups in facets.values() for group in groups.values() for value, _ in group.values()):
        fail('结局只有 0/1。请核对列或选择是／否结局。', 'Only 0/1 outcomes observed. Check the column or choose a binary outcome.')
    if len(facets) > MAX_FACETS:
        fail('本地分析最多支持 12 个分面', 'This local analysis supports at most 12 facets')
    output, notes, jobs = [], [], []
    for label, groups in facets.items():
        order = _order(list(groups), config)
        pairs = _pairs(order, config)
        unitsets = [set(groups[g]) for g in order]
        if design == 'independent' and any(unitsets[i] & unitsets[j] for i, j in itertools.combinations(range(len(order)), 2)):
            fail(f'分面 {label or "全部"} 同一单位跨组重复，请确认配对设计', f'Facet {label or "all"}: a unit appears in multiple independent groups; confirm a paired design')
        if design == 'paired' and any(s != unitsets[0] for s in unitsets[1:]):
            fail(f'分面 {label or "全部"} 配对不完整；没有自动删除单位', f'Facet {label or "all"}: pairing is incomplete; no units were silently dropped')
        item = {'label': label, 'group_order': order, 'group_n': {g: len(groups[g]) for g in order},
                'primary_test': {'name': TEST_NAMES.get(method, METHOD_NAMES[method] + '; Holm-adjusted pairwise comparisons'), 'pairwise': []}}
        output.append(item)
        jobs.append((item, groups, pairs))
    if sum(len(pairs) for _, _, pairs in jobs) > MAX_COMPARISONS:
        fail('比较数量超过 120，请按预先指定的研究问题拆分', 'More than 120 comparisons; split according to prespecified research questions')
    flat, permutation_budget, two_way = [], [0], None
    if method == 'twoway':
        two_way_results, two_way, diagnostic = _two_way(jobs, config['group'], config['facet'])
        notes.extend(diagnostic)
    for index, (item, groups, pairs) in enumerate(jobs):
        order = item['group_order']
        if method == 'twoway':
            results = two_way_results[index]
        elif method in GROUP_METHODS:
            results, omnibus, diagnostic = _group_tests(groups, order, pairs, method, config.get('control'))
            item['primary_test']['omnibus'] = omnibus
            notes.extend({**note, 'facet': item['label']} for note in diagnostic)
        else:
            results = []
            for a, b in pairs:
                if method == 'fisher':
                    result, diagnostic = _fisher_test(groups[order[a]], groups[order[b]])
                elif method == 'mcnemar':
                    result, diagnostic = _mcnemar_test(groups[order[a]], groups[order[b]])
                else:
                    result, diagnostic = _pair_test(groups[order[a]], groups[order[b]], method, permutation_budget)
                results.append(result)
                notes.extend({**note, 'facet': item['label'], 'group_a': order[a], 'group_b': order[b]} for note in diagnostic)
            if method in ('paired_t', 'wilcoxon') and len(order) >= 3:
                omnibus, diagnostic = _paired_omnibus(groups, order, method)
                if omnibus:
                    item['primary_test']['omnibus'] = omnibus
                notes.extend({**note, 'facet': item['label']} for note in diagnostic)
        for (a, b), result in zip(pairs, results):
            result.update(a=a, b=b, group_a=order[a], group_b=order[b])
            item['primary_test']['pairwise'].append(result)
            flat.append(result)
    if method in ('tukey', 'dunnett'):
        # Each facet is one single-step family. A Bonferroni factor across
        # facets keeps the error rate of the whole analysis at alpha, matching
        # the all-facet scope of the Holm-adjusted methods.
        for comparison in flat:
            comparison['p'] = min(1.0, comparison['p_family'] * len(output))
        single = 'Tukey HSD' if method == 'tukey' else 'Dunnett'
        correction = single if len(output) == 1 else single + ' within facet; Bonferroni across facets'
    else:
        for comparison, adjusted in zip(flat, holm(c['p_raw'] for c in flat)):
            comparison['p'] = adjusted
        correction = 'Holm'
    group_count = max(len(item['group_order']) for item in output)
    analysis = {'schema': 'studio-statistics/1', 'mode': 'raw', 'design': design,
                'method': method, 'family': config['family'], 'control': config.get('control'),
                'correction': correction, 'correction_scope': 'all_facets', 'comparison_count': len(flat),
                'alternative': 'two-sided', 'alpha': .05, 'rows_used': rows_used,
                'rows_supplied': len(rows) - 1, 'rows_filtered_out': len(rows) - 1 - rows_used,
                'experimental_unit_column': config.get('unit') if ui is not None else None,
                'experimental_unit_mode': unit_mode, 'outcome_type': outcome_type, 'diagnostics': notes,
                'recommendations': recommendations(design, config.get('goal', 'mean'), group_count,
                                                   config['family'], outcome_type, fi is not None),
                'engine': {'library': 'SciPy', 'version': scipy.__version__}}
    if two_way:
        analysis['two_way'] = two_way
    if filter_index is not None:
        analysis['row_filter'] = {'column': config['filter_column'], 'value': filter_value.strip()}
    if view == 'pca_loadings':
        notes.append({'zh': '检验仅针对所选得分坐标，不是 PCA 整体组间分离检验。', 'en': 'This test concerns the selected score coordinate, not overall PCA group separation.'})
    if fi is None:
        analysis.update({k: v for k, v in output[0].items() if k != 'label'})
    else:
        analysis['facet_column'] = config['facet']
        analysis['facets'] = output
    return analysis


def _results(rows, config):
    _base_config(config, RESULT_KEYS)
    adjustment = config.get('adjustment')
    if config.get('results_confirmed') is not True or adjustment not in ('already_adjusted', 'holm', 'none'):
        fail('请确认结果表来源及 P 值是否已校正', 'Confirm result provenance and whether P values were already adjusted')
    description = config.get('method_label')
    if not isinstance(description, str) or not 1 <= len(description.strip()) <= 500:
        fail('请填写真实分析方法', 'Provide the actual analysis method')
    correction = config.get('correction_method')
    if adjustment == 'already_adjusted' and (not isinstance(correction, str) or not correction.strip() or len(correction) > 200 or correction.strip().lower() in ('none', 'no', 'uncorrected')):
        fail('已校正结果需要明确校正方法', 'Already-adjusted results require the correction method')
    if adjustment == 'none' and len(rows) > 2:
        fail('多个比较需要 Holm 校正或明确导入已校正的结果', 'Multiple comparisons require Holm adjustment or explicitly imported adjusted results')
    header = rows[0]
    ai, bi, pi = [_column(config, key, header) for key in ('group_a', 'group_b', 'p_value')]
    fi = _column(config, 'facet', header, optional=True)
    if len({ai, bi, pi}) != 3 or fi in (ai, bi, pi):
        fail('组别与 P 值须使用不同列', 'Group labels and P values require distinct columns')
    facets = {}
    for line, row in enumerate(rows[1:], 2):
        label = _text(row[fi], 'facet', line) if fi is not None else ''
        ga, gb = _text(row[ai], 'group_a', line), _text(row[bi], 'group_b', line)
        p = _number(row[pi], 'p_value', line)
        if ga == gb or not 0 <= p <= 1:
            fail(f'第 {line} 行的比较组别或 P 值无效', f'Row {line}: invalid comparison groups or P value')
        facets.setdefault(label, []).append({'group_a': ga, 'group_b': gb, 'p': p})
    if len(facets) > MAX_FACETS or len(rows) - 1 > MAX_COMPARISONS:
        fail('最多支持 12 个分面、120 个比较', 'At most 12 facets and 120 comparisons are supported')
    output, flat = [], []
    for label, comparisons in facets.items():
        order = _order(list(dict.fromkeys(itertools.chain.from_iterable((c['group_a'], c['group_b']) for c in comparisons))), config)
        required = {tuple(sorted(pair)) for pair in _pairs(order, config)}
        seen = set()
        for comparison in comparisons:
            a, b = order.index(comparison['group_a']), order.index(comparison['group_b'])
            pair = tuple(sorted((a, b)))
            if pair in seen:
                fail('结果表包含重复比较', 'The results table contains duplicate comparisons')
            comparison.update(a=a, b=b)
            if adjustment != 'already_adjusted':
                comparison['p_raw'] = comparison['p']
            seen.add(pair)
        if seen != required:
            fail('结果表未完整覆盖声明的比较族', 'The results table does not exactly cover the declared comparison family')
        flat.extend(comparisons)
        adjustment_label = str(correction) + '-adjusted comparisons' if adjustment == 'already_adjusted' else 'Holm-adjusted comparisons' if adjustment == 'holm' else 'single unadjusted comparison'
        output.append({'label': label, 'group_order': order,
                       'primary_test': {'name': description.strip() + '; ' + adjustment_label, 'pairwise': comparisons}})
    if adjustment == 'holm':
        for comparison, adjusted in zip(flat, holm(c['p_raw'] for c in flat)):
            comparison['p'] = adjusted
    analysis = {'schema': 'studio-statistics/1', 'mode': 'results', 'family': config['family'],
                'correction': correction if adjustment == 'already_adjusted' else 'Holm' if adjustment == 'holm' else 'none',
                'correction_scope': 'as supplied' if adjustment == 'already_adjusted' else 'all_facets',
                'comparison_count': len(flat), 'alpha': .05, 'imported_results': True,
                'diagnostics': [{'zh': 'P = 0 为原表提供的值；请核查数值精度或报告下限。', 'en': 'P = 0 was supplied; verify precision or the reporting limit.'}] if any(c['p'] == 0 for c in flat) else []}
    if fi is None:
        analysis.update({k: v for k, v in output[0].items() if k != 'label'})
    else:
        analysis.update(facet_column=config['facet'], facets=output)
    return analysis


def analyze(recipe, rows, config):
    """Return a new analysis, never mutate submitted data or reuse a prior P value."""
    validate_rows(rows)
    if not isinstance(recipe, dict) or not isinstance(config, dict):
        fail('需要图形配方与明确统计配置', 'A figure recipe and explicit statistics configuration are required')
    mode = config.get('mode', 'raw')
    if mode == 'raw':
        analysis = _raw(recipe, rows, config)
    elif mode == 'results':
        analysis = _results(rows, config)
    else:
        fail('统计模式无效', 'Invalid statistics mode')
    digest = table_hash(rows)
    analysis['data_sha256'] = digest
    return {'analysis': analysis, 'config': {**config, 'mode': mode}, 'data_sha256': digest}
