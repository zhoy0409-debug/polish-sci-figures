'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const file=path.join(__dirname,'../skills/polish-sci-figures/assets/figure-studio/studio.js');
const source=fs.readFileSync(file,'utf8'),{statisticsDataProfile:profile,statisticsMethodChoices:choices,History}=require(file);
{
  const {annotationRecord,annotationDescription,annotationMismatch,sourceDataScope}=require(file);
  const orig=require('../demo/first-figure/first-figure.json').project.panels[0].analysis;
  const choice={key:'sensitivity_test',reason:'Private rationale'},options={methodChoice:choice,annotationStyle:'p'};
  const selected=annotationRecord('panel-0',options,orig);
  assert.equal(selected.role,'sensitivity');assert.equal(selected.active,true);
  assert.equal(selected.p_value,orig.sensitivity_test.p_value);
  assert.match(annotationDescription(selected,true),/sensitivity analysis.*Mann.*P = 3\.66 × 10⁻⁵/);
  assert.doesNotMatch(JSON.stringify(selected),/Private rationale|ci95|Welch/);
  assert.equal(annotationRecord('panel-0',{},orig),null);
  assert.equal(annotationRecord('panel-0',{methodChoice:choice},orig).active,false);
  const after={...orig,sensitivity_test:{...orig.sensitivity_test,p_value:.04}};
  assert.equal(annotationMismatch(orig,after,choice),'');
  const active=annotationRecord('panel-4',{...options,comparisonOrigin:'panel-0'},after);
  assert.equal(active.p_value,.04);assert.equal(active.comparisonId,selected.comparisonId);
  for(const changed of [{design:'paired'},{display_p_value:true},{group_order:[...orig.group_order].reverse()},
    {experimental_unit_column:'Different'},{sensitivity_test:null},{sensitivity_test:{...orig.sensitivity_test,p_value:null}},
    {sensitivity_test:{...orig.sensitivity_test,name:'Other'}}])
    assert.match(annotationMismatch(orig,{...orig,...changed},choice,true),/old chart is intact/);
  const state={order:['a','b','c','d','e'],panels:{a:{dataLink:'set'},b:{dataLink:'set'},c:{},d:{},e:{}}};
  const asset=k=>({table:{source:{kind:'xlsx',name:'same.xlsx',sheet:k==='d'?'second':'first',sha256:k==='e'?'unique':'book'}}});
  assert.deepEqual(sourceDataScope(['a'],state,asset),['a','b','c']);
  assert.deepEqual(sourceDataScope(['d'],state,asset),['d']);
  assert.deepEqual(sourceDataScope(['e'],state,asset),['e']);
  assert.throws(()=>sourceDataScope(['z'],state,asset));
}
const rows=[['sample_id','condition','Response'],['p1','Control','1.2'],['p2','Control','2.1'],['p3','Treated','3.2'],['p4','Treated','4.2']];
assert.equal(profile(rows).value,'Response');assert.equal(profile(rows).group,'condition');assert.equal(profile(rows).unit,'sample_id');assert.equal(profile(rows).kind,'continuous');
assert.equal(profile([['group','value'],['A','0'],['B','1']]).kind,'binary');
assert.equal(profile([['group','value'],['A','1'],['B','5']]).kind,'','integers do not identify scientific outcome type');
assert.equal(profile([['group','value'],['A','1.2'],['B','']]).validNumeric,false,'missing cells must be checked, never silently excluded');
assert.equal(profile([['group','value'],['A','yes'],['B','no']]).kind,'categorical');
assert.equal(profile([['group','a','b'],['A','1','2'],['B','3','4']]).value,'','ambiguous numeric columns require a choice');
assert.deepEqual(choices('independent','mean','continuous'),['welch','mannwhitney']);
assert.deepEqual(choices('independent','distribution','continuous'),['mannwhitney','welch']);
assert.deepEqual(choices('paired','mean','continuous'),['paired_t','wilcoxon']);
assert.deepEqual(choices('independent','mean','ordinal'),['mannwhitney']);
for(const kind of ['count','survival','categorical'])assert.deepEqual(choices('independent','mean',kind),[]);
assert.deepEqual(choices('independent','mean','binary'),['fisher'],'independent yes/no outcomes have an exact test');
assert.deepEqual(choices('paired','mean','binary'),['mcnemar'],'paired yes/no outcomes are never analysed as independent proportions');
assert.deepEqual(choices('independent','mean','continuous',2,'control'),['welch','mannwhitney'],'two groups keep the two-sample choices');
assert.deepEqual(choices('independent','mean','continuous',3),['welch','tukey','dunnett','mannwhitney','dunn']);
assert.deepEqual(choices('independent','mean','continuous',5,'control'),['welch','dunnett','tukey','mannwhitney','dunn'],'the declared comparison range orders its matching procedure first');
assert.deepEqual(choices('independent','distribution','continuous',3),['mannwhitney','dunn','welch','tukey','dunnett']);
assert.deepEqual(choices('independent','mean','ordinal',4),['mannwhitney','dunn'],'ordinal scores never receive mean-based procedures');
assert.deepEqual(choices('paired','mean','continuous',4),['paired_t','wilcoxon']);
assert.deepEqual(choices('independent','mean','continuous',2,'all_pairs',true),['welch','twoway','mannwhitney'],'a declared second factor offers the two-way analysis');
assert.deepEqual(choices('independent','distribution','continuous',3,'all_pairs',true),['mannwhitney','dunn','welch','twoway','tukey','dunnett']);
assert.deepEqual(choices('independent','mean','ordinal',3,'all_pairs',true),['mannwhitney','dunn'],'ordinal scores never receive the two-way mean model');
assert.deepEqual(choices('paired','mean','continuous',3,'all_pairs',true),['paired_t','wilcoxon'],'the independent two-way model is not offered for paired data');
{
  // Method cards, names and English wording exist for every offered method.
  const {en}=require(path.join(path.dirname(file),'i18n.js')),table=source.slice(source.indexOf('  const statisticsMethods={'),source.indexOf('  function statisticsOmnibusText('));
  const cards=vm.runInNewContext(table.replace('const statisticsMethods=','statisticsMethods=')+';statisticsMethods');
  for(const key of new Set([2,3].flatMap(n=>['mean','distribution'].flatMap(goal=>['continuous','ordinal','binary'].flatMap(kind=>['independent','paired'].flatMap(design=>choices(design,goal,kind,n,'all_pairs',true))))))){
    assert.equal(cards[key]?.length,3,`method card: ${key}`);
    for(const text of cards[key])assert.ok(en[text],`English wording: ${text}`);
  }
}
assert.deepEqual(choices('paired','mean','ordinal'),[],'paired ranks are not automatically interval-scale differences');
assert.deepEqual(choices('','mean','continuous'),[],'never infer a study design from values');
const copy=x=>JSON.parse(JSON.stringify(x)),base={order:['panel-0'],panels:{'panel-0':{variant:0,edits:{}}}},history=new History(base),asset={table:{rows,sha256:'figure-data'},recipe:{family:'independent'}},nodes={},requests=[];
const node=id=>nodes[id]??={value:id==='statisticsPreviewStyle'?'p':'',disabled:false,hidden:false,textContent:'',options:[]};
const ctx={console,copy,statisticsSession:{id:'panel-0',projectId:'project',source:asset,serial:1},statisticsRequest:0,statisticsReadyReason:()=>'',statisticsConfig:()=>({method:ctx.method,mode:'raw'}),method:'welch',statisticsRows:()=>rows,localEngine:{token:'test'},dataSerial:1,project:{id:'project'},selectedPanel:'panel-0',state:()=>history.current,panel:()=>asset,$:node,T:x=>x,StudioI18n:{language:'en'},statisticsControls:()=>{},statisticsResultSummary:()=>{},clearStatisticalResultEdits:()=>{},statisticalComparisons:()=>({letters:true}),renderStatisticsPreview:()=>{ctx.previews++;},previews:0,engineFetch:()=>new Promise(resolve=>requests.push(resolve)),commit:next=>{history.commit(next);return true;},statisticsInvalidate:()=>{ctx.statisticsSession.pending=null;},dataDrafts:{}};
node('statisticsSource').value='current';node('statisticsDialog').close=()=>{ctx.closed=true;};
ctx.transferStatisticalStyleEdits=()=>{}; // Actual SVG-key transfer is covered by test_studio_statistical_line_editing.cjs.
vm.createContext(ctx);
function load(start,end){vm.runInContext(source.slice(source.indexOf(start),source.indexOf(end,source.indexOf(start))),ctx);}
load('  function statisticsSessionValid(', '  function statisticsPreviewState(');
load('  function statisticsPreviewState(', '  function renderStatisticsPreview(');
load('  async function runStatisticsPreview(', "  $('closeStatistics').onclick");
vm.runInContext(source.split('\n').find(line=>line.startsWith("  $('applyStatistics').onclick=")),ctx);
const result=method=>({ok:true,json:async()=>({config:{method,mode:'raw'},data_sha256:'actual-rows',analysis:{method,primary_test:{pairwise:[{a:0,b:1,p:.04}]},group_order:['Control','Treated']}})});
(async()=>{
 const first=ctx.runStatisticsPreview();ctx.method='mannwhitney';const second=ctx.runStatisticsPreview();
 requests[1](result('mannwhitney'));await second;assert.equal(ctx.statisticsSession.pending.record.analysis.method,'mannwhitney');assert.equal(ctx.previews,1);
 requests[0](result('welch'));await first;assert.equal(ctx.statisticsSession.pending.record.analysis.method,'mannwhitney','late responses cannot replace the selected method');assert.equal(ctx.previews,1);assert.deepEqual(history.current,base,'preview has no effect on undo history or current figure');
 node('statisticsPreviewStyle').value='stars';node('applyStatistics').onclick();assert.equal(history.current.panels['panel-0'].annotationStyle,'stars');assert.equal(history.current.panels['panel-0'].statistics.analysis.method,'mannwhitney');history.undo();assert.deepEqual(history.current,base,'one undo restores the complete pre-analysis figure');history.redo();
 const third=ctx.runStatisticsPreview();ctx.dataSerial++;requests[2](result('mannwhitney'));await third;assert.equal(ctx.statisticsSession.pending,null,'changed figure data invalidates an in-flight result');assert.equal(node('applyStatistics').disabled,true);assert.match(node('statisticsRunStatus').textContent,/已变化/);
 console.log('Novice statistics: column inference, outcome/design gates, ranked choices, real preview staging, stale-response isolation, apply and single undo passed');
})().catch(error=>{console.error(error);process.exitCode=1;});
