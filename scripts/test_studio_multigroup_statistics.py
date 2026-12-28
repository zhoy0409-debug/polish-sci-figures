"""Multi-group and binary-outcome procedures: Tukey, Dunnett, Dunn and Fisher.

Reference values were obtained independently with statsmodels 0.14
(pairwise_tukeyhsd, confint_proportions_2indep 'newcomb') and scikit-posthocs
(posthoc_dunn with Holm adjustment); they are fixed here so the tests need
only this repository's own requirements.
"""
from __future__ import annotations
import json
import math
import sys
import unittest
from pathlib import Path

from scipy import stats

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'skills/polish-sci-figures/scripts'))
from studio_statistics import analyze, holm, recommendations

BASE = {'mode': 'raw', 'group': 'group', 'value': 'value', 'unit': 'unit',
        'design': 'independent', 'family': 'all_pairs', 'design_confirmed': True,
        'unit_role': 'independent_experimental_unit'}
DOSE = {'Control': [4.1, 5.0, 4.6, 5.3, 4.8, 4.4], 'LowDose': [5.2, 5.9, 6.1, 5.5, 6.4, 5.8],
        'MidDose': [6.8, 7.4, 6.1, 7.9, 7.0], 'HighDose': [8.9, 7.7, 9.4, 8.1, 8.8, 9.0, 8.3]}
TIED = {'A': [1, 2, 2, 3, 4, 4], 'B': [2, 3, 4, 4, 5, 6], 'C': [5, 6, 6, 7, 8, 9, 9]}


# Unbalanced 3 x 2 design (cell sizes 4-8), cross-checked with statsmodels.
TWO_WAY = [['unit', 'group', 'factor', 'value'],
    ["u0", "Control", "WT", "5.027"],
    ["u1", "Control", "WT", "6.088"],
    ["u2", "Control", "WT", "5.98"],
    ["u3", "Control", "WT", "4.592"],
    ["u4", "Control", "WT", "4.762"],
    ["u5", "Control", "WT", "4.578"],
    ["u6", "Drug", "WT", "6.656"],
    ["u7", "Drug", "WT", "6.155"],
    ["u8", "Drug", "WT", "6.798"],
    ["u9", "Drug", "WT", "4.722"],
    ["u10", "Drug", "WT", "7.453"],
    ["u11", "Combo", "WT", "6.823"],
    ["u12", "Combo", "WT", "7.444"],
    ["u13", "Combo", "WT", "6.791"],
    ["u14", "Combo", "WT", "6.597"],
    ["u15", "Combo", "WT", "7.27"],
    ["u16", "Combo", "WT", "7.56"],
    ["u17", "Combo", "WT", "6.738"],
    ["u18", "Control", "KO", "4.978"],
    ["u19", "Control", "KO", "5.649"],
    ["u20", "Control", "KO", "4.404"],
    ["u21", "Control", "KO", "3.888"],
    ["u22", "Control", "KO", "5.416"],
    ["u23", "Control", "KO", "4.564"],
    ["u24", "Drug", "KO", "3.764"],
    ["u25", "Drug", "KO", "4.649"],
    ["u26", "Drug", "KO", "4.926"],
    ["u27", "Drug", "KO", "4.345"],
    ["u28", "Drug", "KO", "4.106"],
    ["u29", "Drug", "KO", "5.329"],
    ["u30", "Drug", "KO", "6.018"],
    ["u31", "Drug", "KO", "5.113"],
    ["u32", "Combo", "KO", "7.805"],
    ["u33", "Combo", "KO", "8.708"],
    ["u34", "Combo", "KO", "8.974"],
    ["u35", "Combo", "KO", "8.16"]]


def rows_for(values, facet=None):
    header = ['group', 'unit', 'value'] + (['facet'] if facet else [])
    return [header] + [[name, f'{facet or ""}{name}{i}', str(v)] + ([facet] if facet else [])
                       for name, group in values.items() for i, v in enumerate(group)]


def run(values, method, **extra):
    return analyze({}, rows_for(values), {**BASE, 'method': method, **extra})['analysis']


def pairs(analysis):
    return {(c['group_a'], c['group_b']): c for c in analysis['primary_test']['pairwise']}


class MultiGroupMethods(unittest.TestCase):
    def test_tukey_matches_reference_and_reports_omnibus(self):
        analysis = run(DOSE, 'tukey')
        result = pairs(analysis)
        expected = {('Control', 'LowDose'): (1.1167, 0.0086, 0.2524, 1.9809),
                    ('Control', 'MidDose'): (2.34, None, 1.4336, 3.2464),
                    ('LowDose', 'MidDose'): (1.2233, 0.0060, 0.3169, 2.1297),
                    ('MidDose', 'HighDose'): (1.56, 0.0004, 0.6835, 2.4365)}
        for key, (estimate, p, low, high) in expected.items():
            self.assertAlmostEqual(result[key]['estimate'], estimate, places=4)
            self.assertAlmostEqual(result[key]['ci95'][0], low, places=4)
            self.assertAlmostEqual(result[key]['ci95'][1], high, places=4)
            if p is not None:
                self.assertAlmostEqual(result[key]['p'], p, places=4)
            self.assertTrue(result[key]['ci_scope'].startswith('simultaneous'))
        self.assertEqual(len(result), 6)
        self.assertEqual(analysis['correction'], 'Tukey HSD')
        omnibus = analysis['primary_test']['omnibus']
        reference = stats.f_oneway(*DOSE.values())
        self.assertAlmostEqual(omnibus['statistic'], reference.statistic, places=9)
        self.assertAlmostEqual(omnibus['p'], reference.pvalue, places=15)
        self.assertEqual(omnibus['degrees_of_freedom'], [3, 20])
        json.dumps(analysis, allow_nan=False)

    def test_dunnett_is_seeded_directional_and_family_wise(self):
        first = run(DOSE, 'dunnett', family='control', control='Control')
        second = run(DOSE, 'dunnett', family='control', control='Control')
        self.assertEqual([c['p'] for c in first['primary_test']['pairwise']],
                         [c['p'] for c in second['primary_test']['pairwise']])
        result = pairs(first)
        self.assertEqual(set(result), {('Control', g) for g in ('LowDose', 'MidDose', 'HighDose')})
        low = result[('Control', 'LowDose')]
        self.assertAlmostEqual(low['estimate'], 1.1167, places=4)
        # Many-to-one adjustment lies between the unadjusted pooled-variance
        # comparison and Tukey's all-pairs adjustment of the same contrast.
        tukey = pairs(run(DOSE, 'tukey'))[('Control', 'LowDose')]
        self.assertLess(low['p'], tukey['p'])
        self.assertAlmostEqual(low['p'], 0.0047, delta=0.0006)
        self.assertLess(low['ci95'][0], low['estimate'])
        self.assertGreater(low['ci95'][1], low['estimate'])
        self.assertGreater(low['ci95'][0], tukey['ci95'][0])
        self.assertEqual(first['correction'], 'Dunnett')

    def test_extreme_differences_never_report_zero(self):
        values = {'A': [1.0, 1.1, 0.9, 1.05, 0.95, 1.0], 'B': [9.0, 9.1, 8.9, 9.05, 8.95, 9.0],
                  'C': [20.0, 20.1, 19.9, 20.05, 19.95, 20.0], 'D': [40.0, 40.1, 39.9, 40.05, 39.95, 40.0]}
        for method, extra, size in (('tukey', {}, 6), ('dunnett', {'family': 'control', 'control': 'A'}, 3)):
            for comparison in run(values, method, **extra)['primary_test']['pairwise']:
                pooled = math.sqrt(sum(sum((v - sum(g) / 6) ** 2 for v in g) for g in values.values()) / 20)
                unadjusted = 2 * stats.t.sf(abs(comparison['estimate']) / (pooled * math.sqrt(2 / 6)), 20)
                self.assertGreater(comparison['p'], 0, method)
                self.assertGreaterEqual(comparison['p'], unadjusted * (1 - 1e-9))
                self.assertLessEqual(comparison['p'], size * unadjusted * (1 + 1e-9))

    def test_dunn_ties_holm_and_control_family(self):
        analysis = run({k: v for k, v in TIED.items()}, 'dunn')
        result = pairs(analysis)
        self.assertAlmostEqual(result[('A', 'B')]['p'], 0.265611, places=6)
        self.assertAlmostEqual(result[('A', 'C')]['p'], 0.001632, places=6)
        self.assertAlmostEqual(result[('B', 'C')]['p'], 0.042577, places=6)
        self.assertGreater(result[('A', 'C')]['statistic'], 0)
        raw = [c['p_raw'] for c in analysis['primary_test']['pairwise']]
        self.assertEqual([c['p'] for c in analysis['primary_test']['pairwise']], holm(raw))
        reference = stats.kruskal(*TIED.values())
        self.assertAlmostEqual(analysis['primary_test']['omnibus']['statistic'], reference.statistic, places=12)
        control = run(TIED, 'dunn', family='control', control='A')
        self.assertEqual(set(pairs(control)), {('A', 'B'), ('A', 'C')})
        # Pooled ranks are shared, so only the Holm family changes.
        self.assertEqual(pairs(control)[('A', 'C')]['p_raw'], result[('A', 'C')]['p_raw'])
        ordinal = run(TIED, 'dunn', outcome_type='ordinal', goal='distribution')
        self.assertEqual(ordinal['method'], 'dunn')

    def test_results_do_not_depend_on_row_order(self):
        rows = rows_for(DOSE)
        shuffled = [rows[0]] + rows[:0:-1]
        for method, extra in (('tukey', {}), ('dunn', {}), ('dunnett', {'family': 'control', 'control': 'Control'})):
            config = {**BASE, 'method': method, 'order': list(DOSE), **extra}
            a = analyze({}, rows, config)['analysis']['primary_test']
            b = analyze({}, shuffled, config)['analysis']['primary_test']
            self.assertEqual(a, b, method)

    def test_facets_keep_the_error_rate_of_the_whole_analysis(self):
        rows = rows_for(DOSE, 'liver') + rows_for(DOSE, 'kidney')[1:]
        config = {**BASE, 'method': 'tukey', 'facet': 'facet'}
        analysis = analyze({}, rows, config)['analysis']
        single = pairs(run(DOSE, 'tukey'))
        for facet in analysis['facets']:
            for comparison in facet['primary_test']['pairwise']:
                key = (comparison['group_a'], comparison['group_b'])
                self.assertAlmostEqual(comparison['p'], min(1, 2 * single[key]['p']), places=12)
                self.assertAlmostEqual(comparison['p_family'], single[key]['p'], places=12)
        self.assertIn('Bonferroni across facets', analysis['correction'])

    def test_fisher_exact_proportions_and_newcombe_interval(self):
        values = {'Control': [1, 1] + [0] * 10, 'Treated': [1] * 9 + [0] * 2}
        analysis = run(values, 'fisher', outcome_type='binary')
        result = analysis['primary_test']['pairwise'][0]
        reference = stats.fisher_exact([[9, 2], [2, 10]])
        self.assertAlmostEqual(result['p'], reference.pvalue, places=15)
        self.assertAlmostEqual(result['odds_ratio'], 22.5)
        self.assertEqual((result['events_a'], result['events_b'], result['n_a'], result['n_b']), (2, 9, 12, 11))
        self.assertAlmostEqual(result['estimate'], 9 / 11 - 2 / 12)
        self.assertAlmostEqual(result['ci95'][0], 0.243733, places=6)
        self.assertAlmostEqual(result['ci95'][1], 0.828563, places=6)
        three = run({**values, 'High': [1] * 11 + [0]}, 'fisher', outcome_type='binary')
        raw = [c['p_raw'] for c in three['primary_test']['pairwise']]
        self.assertEqual([c['p'] for c in three['primary_test']['pairwise']], holm(raw))
        # A zero cell gives an undefined odds ratio, never a non-JSON value.
        extreme = run({'A': [0, 0, 0, 0, 0], 'B': [1, 1, 1, 1, 0]}, 'fisher', outcome_type='binary')
        self.assertIsNone(extreme['primary_test']['pairwise'][0]['odds_ratio'])
        json.dumps(extreme, allow_nan=False)

    def test_mcnemar_exact_discordant_pairs_and_paired_interval(self):
        def table(both, only_a, only_b, neither):
            rows, unit = [['group', 'unit', 'value']], 0
            for count, (x, y) in ((both, (1, 1)), (only_a, (1, 0)), (only_b, (0, 1)), (neither, (0, 0))):
                for _ in range(count):
                    rows += [['Before', f'U{unit}', str(x)], ['After', f'U{unit}', str(y)]]
                    unit += 1
            return rows
        config = {**BASE, 'design': 'paired', 'method': 'mcnemar', 'outcome_type': 'binary'}
        result = analyze({}, table(10, 3, 14, 8), config)['analysis']['primary_test']['pairwise'][0]
        self.assertAlmostEqual(result['p'], stats.binomtest(14, 17, .5).pvalue, places=15)
        self.assertAlmostEqual(result['p'], 0.012725830078125, places=15)  # statsmodels mcnemar(exact=True)
        self.assertEqual((result['discordant_a'], result['discordant_b'], result['n_a']), (3, 14, 35))
        self.assertAlmostEqual(result['estimate'], 11 / 35)
        self.assertAlmostEqual(result['ci95'][0], 0.089328, places=6)
        self.assertAlmostEqual(result['ci95'][1], 0.497134, places=6)
        # Pairing is by unit identity, never by row order.
        rows = table(10, 3, 14, 8)
        shuffled = [rows[0]] + rows[:0:-1]
        again = analyze({}, shuffled, {**config, 'order': ['Before', 'After']})['analysis']['primary_test']['pairwise'][0]
        self.assertEqual((again['p'], again['ci95']), (result['p'], result['ci95']))
        with self.assertRaisesRegex(ValueError, 'same outcome under both'):
            analyze({}, table(6, 0, 0, 5), config)
        with self.assertRaisesRegex(ValueError, 'pairing is incomplete'):
            analyze({}, table(4, 2, 3, 2)[:-1], config)
        with self.assertRaisesRegex(ValueError, 'does not match'):
            analyze({}, table(4, 2, 3, 2), {**config, 'method': 'fisher'})
        with self.assertRaisesRegex(ValueError, 'McNemar test \\(paired\\)'):
            analyze({}, table(4, 2, 3, 2), {**config, 'outcome_type': 'continuous'})
        json.dumps(result, allow_nan=False)

    def test_paired_conditions_report_their_omnibus_test(self):
        # Reference: pingouin.rm_anova(correction=True) on the same table gave
        # F = 7.285167, eps = 0.511317, p-GG-corr = 0.008244, p-unc = 0.000703.
        import numpy as np
        rng = np.random.default_rng(3)
        n = 12
        subject = rng.normal(0, 1, n)
        data = {'Base': subject + rng.normal(0, .5, n), 'Week2': subject + .6 + rng.normal(0, .5, n),
                'Week4': subject + 1.1 + rng.normal(0, 1.2, n), 'Week8': subject + 1.5 + rng.normal(0, .4, n)}
        rows = [['group', 'unit', 'value']] + [[g, f'S{i}', repr(float(v))] for g, values in data.items() for i, v in enumerate(values)]
        config = {**BASE, 'design': 'paired', 'method': 'paired_t'}
        anova = analyze({}, rows, config)['analysis']['primary_test']['omnibus']
        self.assertAlmostEqual(anova['statistic'], 7.285167, places=5)
        self.assertAlmostEqual(anova['epsilon'], 0.511317, places=5)
        self.assertAlmostEqual(anova['p'], 0.008244, places=5)
        self.assertAlmostEqual(anova['p_uncorrected'], 0.000703, places=5)
        friedman = analyze({}, rows, {**config, 'method': 'wilcoxon'})['analysis']
        reference = stats.friedmanchisquare(*data.values())
        self.assertEqual(friedman['primary_test']['omnibus']['name'], 'Friedman test')
        self.assertAlmostEqual(friedman['primary_test']['omnibus']['statistic'], reference.statistic, places=10)
        self.assertAlmostEqual(friedman['primary_test']['omnibus']['p'], reference.pvalue, places=12)
        self.assertEqual(len(friedman['primary_test']['pairwise']), 6)
        # Two paired conditions have no omnibus test, and their results are unchanged.
        two = [row for row in rows if row[0] in ('group', 'Base', 'Week8')]
        self.assertNotIn('omnibus', analyze({}, two, config)['analysis']['primary_test'])

    def test_two_way_anova_type_three_and_simple_effects(self):
        # Reference: statsmodels ols('value ~ C(group, Sum) * C(factor, Sum)') with
        # anova_lm(typ=3), and t_test contrasts of the cell-means model.
        config = {**BASE, 'method': 'twoway', 'facet': 'factor'}
        analysis = analyze({}, TWO_WAY, config)['analysis']
        table = analysis['two_way']
        expected = {'group': (44.618898, 2, 47.395886, 5.176421e-10), 'facet': (0.288108, 1, 0.612078, 4.401383e-01),
                    'interaction': (12.194510, 2, 12.953471, 8.807098e-05)}
        for effect in table['effects']:
            ss, df, f, p = expected[effect['term']]
            self.assertAlmostEqual(effect['sum_of_squares'], ss, places=5)
            self.assertEqual(effect['degrees_of_freedom'], df)
            self.assertAlmostEqual(effect['f'], f, places=5)
            self.assertAlmostEqual(effect['p'] / p, 1, places=5)
        self.assertAlmostEqual(table['residual']['sum_of_squares'], 14.121130, places=5)
        self.assertEqual(table['residual']['degrees_of_freedom'], 30)
        self.assertFalse(table['balanced'])
        self.assertEqual([e['label'] for e in table['effects']], ['group', 'factor', 'group × factor'])
        knockout = next(f for f in analysis['facets'] if f['label'] == 'KO')
        contrast = next(c for c in knockout['primary_test']['pairwise'] if (c['group_a'], c['group_b']) == ('Control', 'Combo'))
        self.assertAlmostEqual(contrast['estimate'], 3.59525, places=5)
        self.assertAlmostEqual(contrast['statistic'], 8.11821622, places=6)
        self.assertAlmostEqual(contrast['p_raw'] / 4.6175043463950604e-09, 1, places=6)
        self.assertAlmostEqual(contrast['ci95'][0], 2.690805, places=5)
        self.assertAlmostEqual(contrast['ci95'][1], 4.499695, places=5)
        flat = [c for f in analysis['facets'] for c in f['primary_test']['pairwise']]
        self.assertEqual([c['p'] for c in flat], holm([c['p_raw'] for c in flat]))
        self.assertEqual(len(flat), 6)
        self.assertIn('twoway', [item['method'] for item in analysis['recommendations']])
        json.dumps(analysis, allow_nan=False)
        # Row order and the control family do not change the model.
        shuffled = [TWO_WAY[0]] + TWO_WAY[:0:-1]
        again = analyze({}, shuffled, {**config, 'order': ['Control', 'Drug', 'Combo']})['analysis']['two_way']
        for first, second in zip(table['effects'], sorted(again['effects'], key=lambda e: ['group', 'facet', 'interaction'].index(e['term']))):
            self.assertAlmostEqual(first['f'], second['f'], places=8)
        control = analyze({}, TWO_WAY, {**config, 'family': 'control', 'control': 'Control'})['analysis']
        self.assertEqual(sum(len(f['primary_test']['pairwise']) for f in control['facets']), 4)
        self.assertAlmostEqual(control['two_way']['effects'][2]['f'], 12.953471, places=5)

    def test_two_way_requires_a_complete_independent_design(self):
        config = {**BASE, 'method': 'twoway', 'facet': 'factor'}
        with self.assertRaisesRegex(ValueError, 'facet column as the second factor'):
            analyze({}, TWO_WAY, {**BASE, 'method': 'twoway'})
        with self.assertRaisesRegex(ValueError, 'same complete set of groups'):
            analyze({}, [r for r in TWO_WAY if not (r[1] == 'Combo' and r[2] == 'KO')], config)
        with self.assertRaisesRegex(ValueError, 'at least two levels'):
            analyze({}, [r for r in TWO_WAY if r[2] != 'KO'], config)
        repeated = [TWO_WAY[0]] + [[f'S{i % 6}', r[1], r[2], r[3]] if r[1] == 'Control' else r for i, r in enumerate(TWO_WAY[1:])]
        with self.assertRaisesRegex(ValueError, 'repeated-measures design'):
            analyze({}, repeated, config)
        one_per_cell = [TWO_WAY[0]] + [r for r in TWO_WAY[1:] if not (r[1] == 'Combo' and r[2] == 'KO')] + [next(r for r in TWO_WAY if r[1] == 'Combo' and r[2] == 'KO')]
        with self.assertRaisesRegex(ValueError, 'at least two experimental units'):
            analyze({}, one_per_cell, config)
        with self.assertRaisesRegex(ValueError, 'does not match'):
            analyze({}, TWO_WAY, {**config, 'design': 'paired'})

    def test_method_design_and_outcome_gates(self):
        two = {k: DOSE[k] for k in ('Control', 'LowDose')}
        for method, extra in (('tukey', {}), ('dunn', {}), ('dunnett', {'family': 'control', 'control': 'Control'})):
            with self.assertRaisesRegex(ValueError, 'three or more groups'):
                run(two, method, **extra)
        with self.assertRaisesRegex(ValueError, 'Tukey applies'):
            run(DOSE, 'tukey', family='control', control='Control')
        with self.assertRaisesRegex(ValueError, 'Tukey applies'):
            run(DOSE, 'dunnett')
        with self.assertRaisesRegex(ValueError, 'Fisher exact'):
            run(DOSE, 'fisher')
        with self.assertRaisesRegex(ValueError, 'Fisher exact'):
            run({'A': [0, 1, 1], 'B': [1, 1, 0]}, 'welch', outcome_type='binary')
        with self.assertRaisesRegex(ValueError, '0/1'):
            run({'A': [0, 1, 1], 'B': [1, 1, 0]}, 'welch', outcome_type='continuous')
        with self.assertRaisesRegex(ValueError, 'only 0 and 1'):
            run({'A': [0, 1, 2], 'B': [1, 1, 0]}, 'fisher', outcome_type='binary')
        with self.assertRaisesRegex(ValueError, 'identical'):
            run({'A': [1, 1, 1], 'B': [1, 1, 1]}, 'fisher', outcome_type='binary')
        with self.assertRaisesRegex(ValueError, 'Ordinal'):
            run(TIED, 'tukey', outcome_type='ordinal')
        with self.assertRaisesRegex(ValueError, 'does not match'):
            analyze({}, rows_for(DOSE), {**BASE, 'method': 'tukey', 'design': 'paired'})
        with self.assertRaisesRegex(ValueError, 'within-group variance'):
            run({'A': [1, 1], 'B': [2, 2], 'C': [3, 3]}, 'tukey')

    def test_unequal_spread_is_reported_not_hidden(self):
        values = {'A': [1.0, 1.1, 0.9, 1.05], 'B': [2.0, 6.0, 9.5, 4.0], 'C': [3.0, 3.2, 2.9, 3.1]}
        notes = run(values, 'tukey')['diagnostics']
        self.assertTrue(any('Welch' in note['en'] for note in notes))
        self.assertFalse(any('Welch' in note['en'] for note in run(DOSE, 'tukey')['diagnostics']))
        # Fewer than ten units per group: a ratio between two and three is ordinary sampling noise.
        mild = {'A': [1.0, 2.0, 3.0, 4.0], 'B': [1.0, 3.5, 6.0, 8.5], 'C': [2.0, 3.2, 4.1, 5.3]}
        self.assertFalse(any('Welch' in note['en'] for note in run(mild, 'tukey')['diagnostics']))
        large = {k: [v + i * 1e-6 for i in range(3) for v in values] for k, values in mild.items()}
        self.assertTrue(any('2.5 times' in note['en'] for note in run(large, 'tukey')['diagnostics']))
        self.assertFalse(any('Welch' in note['en'] for note in analyze({}, TWO_WAY, {**BASE, 'method': 'twoway', 'facet': 'factor'})['analysis']['diagnostics']))

    def test_recommendations_follow_groups_family_and_outcome(self):
        names = lambda *args, **kwargs: [item['method'] for item in recommendations(*args, **kwargs)]
        self.assertEqual(names('independent'), ['welch', 'mannwhitney'])
        self.assertEqual(names('independent', 'mean', 4), ['welch', 'tukey', 'dunnett', 'mannwhitney', 'dunn'])
        self.assertEqual(names('independent', 'mean', 4, 'control'), ['welch', 'dunnett', 'tukey', 'mannwhitney', 'dunn'])
        self.assertEqual(names('independent', 'distribution', 3), ['mannwhitney', 'dunn', 'welch', 'tukey', 'dunnett'])
        self.assertEqual(names('independent', 'distribution', 3, outcome_type='ordinal'), ['mannwhitney', 'dunn'])
        self.assertEqual(names('independent', outcome_type='binary'), ['fisher'])
        self.assertEqual(names('paired', outcome_type='binary'), ['mcnemar'])
        self.assertEqual(names('paired', 'mean', 4), ['paired_t', 'wilcoxon'])
        self.assertEqual(names('independent', 'mean', 2, facet=True), ['welch', 'twoway', 'mannwhitney'])
        self.assertEqual(names('paired', 'mean', 3, facet=True), ['paired_t', 'wilcoxon'])
        self.assertEqual([item['rank'] for item in recommendations('independent', 'mean', 3)], [1, 2, 3, 4, 5])
        self.assertTrue(all(item['reason_zh'] and item['reason_en'] for item in recommendations('independent', 'mean', 3)))
        self.assertEqual([item['method'] for item in run(DOSE, 'tukey')['recommendations']],
                         ['welch', 'tukey', 'dunnett', 'mannwhitney', 'dunn'])


if __name__ == '__main__':
    unittest.main(verbosity=2)
