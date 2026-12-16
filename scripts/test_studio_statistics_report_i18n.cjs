/* Run with NODE_PATH=.cache/studio-dom/node_modules node scripts/test_studio_statistics_report_i18n.cjs. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {JSDOM} = require('jsdom');
const i18n = require('../skills/polish-sci-figures/assets/figure-studio/i18n.js');
const source = fs.readFileSync(path.join(__dirname, '../skills/polish-sci-figures/assets/figure-studio/studio.js'), 'utf8');
const start = source.indexOf('  function statisticsReport(');
const end = source.indexOf('  function statisticsInvalidate(', start);
assert.ok(start >= 0 && end > start);
const record = {binding:'current', data_sha256:'synthetic', config:{}, analysis:{correction:'holm', primary_test:{name:'Synthetic test', pairwise:[{
  group_a:'中文前组', group_b:'中文后组', n_a:12, n_b:13, statistic:1.23456789,
  degrees_of_freedom:23, estimand:'mean_difference', estimate:2.34567891,
  descriptive_median_difference:2, ci95:[1.123456789,3.987654321], p_method:'synthetic', p_raw:0, p:0
}]}}};
const original = JSON.stringify(record);
const document = new JSDOM('').window.document;
// The report shares its omnibus and interval wording with the on-screen summary.
const helpers = [['function statisticalPText(','function statisticalSymbol('],['function statisticalMethodName(','function methodOrder('],['  function statisticsOmnibusText(','  function statisticsRows(']]
  .map(([from,to]) => { const at = source.indexOf(from), stop = source.indexOf(to, at); assert.ok(at >= 0 && stop > at, from); return source.slice(at, stop); }).join('\n');
const report = vm.runInNewContext(helpers+'\n'+source.slice(start,end)+'\nstatisticsReport', {document, StudioI18n:i18n, T:i18n.t});
for (const language of ['en','zh-CN']) {
  i18n.setLanguage(language);
  const output = new JSDOM(report(record,'用户图名')).window.document;
  assert.equal(output.documentElement.lang, language);
  const text = output.body.textContent;
  for (const value of ['用户图名','中文后组 − 中文前组','12 / 13','1.23457','2.34568','23','mean_difference']) assert.ok(text.includes(value), value);
  assert.deepEqual(JSON.parse(output.querySelector('pre').textContent), record);
  if (language === 'en') {
    for (const value of ['Comparisons','Sample size (first / second)','Statistic','Degrees of freedom','Estimand','Estimate','Descriptive median difference','Calculation method','Raw P value','Adjusted P value','1.12346 to 3.98765','Full analysis and provenance','For a reported P of zero']) assert.ok(text.includes(value), value);
    assert.ok(!text.includes('本机计算或导入'));
  } else {
    for (const value of ['比较结果','统计量','自由度','估计值','原始 P 值','校正后 P 值','1.12346 至 3.98765','完整分析与来源记录','遇到 P = 0']) assert.ok(text.includes(value), value);
  }
}
assert.equal(JSON.stringify(record), original, 'report localization must not alter analysis data');
const multi = {binding:'current', data_sha256:'synthetic', config:{}, analysis:{correction:'Tukey HSD', primary_test:{name:'One-way ANOVA; Tukey HSD pairwise comparisons',
  omnibus:{name:'One-way ANOVA', statistic:63.2938, statistic_label:'F', degrees_of_freedom:[3,20], p:2.18e-10},
  pairwise:[{group_a:'A', group_b:'B', n_a:6, n_b:6, statistic:1.1167, estimand:'mean(group_b) - mean(group_a)', estimate:1.1167, ci95:[.2524,1.9809], ci_scope:'simultaneous 95% CI within this comparison family', p_method:'Tukey-Kramer studentized range', p_family:.0086, p:.0086}]}}};
const binary = {binding:'current', data_sha256:'synthetic', config:{}, analysis:{correction:'Holm', primary_test:{name:'Fisher exact test; Holm-adjusted pairwise comparisons',
  pairwise:[{group_a:'A', group_b:'B', n_a:12, n_b:11, events_a:2, events_b:9, estimand:'proportion(group_b) - proportion(group_a)', estimate:.6515, ci95:[.2437,.8286], ci_scope:'unadjusted pairwise 95% CI', odds_ratio:22.5, p_method:'Fisher exact, two-sided', p_raw:.0033, p:.0033}]}}};
for (const [language, omnibus, joint, events, proportion] of [['en','Overall test: One-way ANOVA, F = 63.3, P = 2.18 × 10⁻¹⁰','simultaneous within each set','Events (first / second)','Proportion-difference 95% CIs are individual'],['zh-CN','总体检验：单因素方差分析，F = 63.3，P = 2.18 × 10⁻¹⁰','同一组比较内的联合区间','事件数（前组 / 后组）','比例差的 95% CI 为单项区间']]) {
  i18n.setLanguage(language);
  const first = new JSDOM(report(multi,'Tukey')).window.document.body.textContent;
  for (const value of [omnibus, joint]) assert.ok(first.includes(value), value);
  assert.ok(!/individual intervals|单项区间/.test(first), 'simultaneous intervals are never described as individual');
  const second = new JSDOM(report(binary,'Fisher')).window.document.body.textContent;
  for (const value of [events, proportion, '2 / 9', '22.5']) assert.ok(second.includes(value), value);
  assert.ok(!/Overall test|总体检验|Mean-difference|均值差/.test(second), 'no omnibus or mean wording for a two-proportion test');
}
console.log('Statistical report bilingual rendering, columns, precision, omnibus, interval scope and provenance passed');
