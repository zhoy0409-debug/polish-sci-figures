'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const assets=path.join(__dirname,'../skills/polish-sci-figures/assets/figure-studio'),api=require(path.join(assets,'research-discovery.js')),registry=require(path.join(assets,'chart-knowledge.json'));
const base={design:'independent',data_level:'raw',outcome_type:'continuous',unit_confirmed:true,technical_replicates:'no',nesting:'none'};
const independent=[['unit','group','value'],['a','Control','1.1'],['b','Control','1.4'],['c','Control','1.3'],['d','Treatment','1.8'],['e','Treatment','2.1'],['f','Treatment','2.2']];
const paired=[['unit','group','value'],...['a','b','c'].flatMap((u,i)=>[[u,'Before',String(1+i*.3)],[u,'After',String(2+i*.2)]])];
for(const [source,design] of [[independent,'independent'],[paired,'paired']]){
 const rows=source.map((row,i)=>i?[row[0],row[1],['0','1.0','1e0','0.0'][i%4]]:row);
 const result=api.discover({rows,declarations:{...base,design,pair_order:['Before','After']}},registry);
 assert.equal(result.candidates.length,0);
 assert.ok(result.profile.confirmation_needed.includes('binary_continuous_conflict'));
}
{
 const sources=require(path.join(assets,'data-sources.js'));
 const declarations={...base,design:'paired',pair_order:['Before','After']};
 const first=api.discover({rows:paired,declarations},registry).candidates[0];
 const asset={table:{sha256:'k',rows:first.rendering.rows},discovery:{tableKey:'k',sourceRows:paired,declarations,chartId:first.chart_id}};
 const updated=paired.map(r=>r.slice());
 updated[1][0]=updated[2][0]='NA';updated[2][2]='8.25';
 const refreshed=sources.mapSource(asset,updated,registry,api);
 assert.equal(refreshed.rows[1][refreshed.rows[0].indexOf('after')],'8.25');
 assert.equal(refreshed.rows[1][refreshed.rows[0].indexOf('unit')],'NA');
 assert.equal(refreshed.rows.length,4);
 assert.equal(paired[2][2],'2');
 updated[2][2]='NA';
 assert.throws(()=>sources.mapSource(asset,updated,registry,api));
 assert.equal(api.profile(updated).columns.value.missing,1);
 assert.equal(api.profile(updated).columns.unit.missing,0);
 assert.equal(sources.delimiter('unit,"note\ttext",value\n1,x,2'),',');
 assert.equal(sources.delimiter('unit\tlabel\tvalue\n1\tx\t2'),'\t');
}
const technical=[['group','experiment','value'],...['Control','Treatment'].flatMap((g,j)=>[1,2,3].flatMap(e=>[1,2,3].map(r=>[g,'E'+e,String(1+j+.1*e+.02*r)])))];
const longitudinal=[['unit','group','time','value'],...['a','b','c','d'].flatMap((u,i)=>[0,1,3].map(day=>[u,i<2?'Control':'Treatment',String(day),String(1+i*.2+day*.3)]))];
const omics=[['feature','log2fc','adjusted_p'],['G1','1.5','.01'],['G2','-.4','.2'],['G3','-2.1','.001']];
const summary=[['group','mean','sd','n'],['Control','1.4','.3','3'],['Treatment','2.1','.4','3']];
const roc=[['unit','outcome','score'],['a','0','.1'],['b','0','.4'],['c','0','.6'],['d','1','.5'],['e','1','.8'],['f','1','.9']];
const cases={independent:{rows:independent,declarations:base},paired:{rows:paired,declarations:{...base,design:'paired',pair_order:['Before','After']}},technical:{rows:technical,declarations:{...base,design:'technical',technical_replicates:'yes',nesting:'experiment'}},longitudinal:{rows:longitudinal,declarations:{...base,design:'repeated'}},omics:{rows:omics,declarations:{data_level:'results',effect_threshold:1,p_threshold:.05}},summary:{rows:summary,declarations:{data_level:'summary'}},roc:{rows:roc,declarations:{...base,outcome_type:'binary',positive_class:'1'}}};
const run=input=>api.discover(input,registry),ids=result=>result.candidates.map(c=>c.chart_id);
{
 const effect=(rows,reference_group)=>run({rows,goal:'effect',declarations:{...base,reference_group}}).candidates.find(c=>c.chart_id==='estimation_graphic');
 const reversed=[independent[0],...independent.slice(1).reverse()];
 for(const rows of [independent,reversed]){
  const c=effect(rows);
  assert.deepEqual(c.rendering.recipe.order,['Control','Treatment']);
  assert.equal(c.rendering.recipe.studio_view,c.chart_id);
  assert.equal(c.trace.reference_group.source,'inferred_unverified');
  assert.match(c.estimand.en,/Mean difference/);
  assert.match(c.reason.en,/Welch–Satterthwaite/);
  assert.match(c.limitation.en,/Bootstrap/);
  const swapped=effect(rows,'Treatment');
  assert.deepEqual(swapped.rendering.recipe.order,['Treatment','Control']);
  assert.equal(swapped.trace.reference_group.source,'declared');
  assert.equal(effect(rows,'absent'),undefined);
 }
 assert.deepEqual(api.comparisonOrder(['Active','Control']),['Control','Active']);
 assert.deepEqual(api.comparisonOrder(['Z','B']),api.comparisonOrder(['B','Z']));
 const anonymous=effect(independent.map(([u,g,v],i)=>[u,i?g==='Control'?'Z':'B':g,v]));
 assert.equal(anonymous.trace.reference_group.source,'inferred_unverified');
 const sourceAPI=require(path.join(assets,'data-sources.js')),selected=effect(independent,'Treatment');
 const panel={table:{sha256:'fixture',rows:selected.rendering.rows},discovery:{chartId:selected.chart_id,goal:'effect',
  tableKey:'fixture',sourceRows:independent,declarations:{...base,reference_group:'Treatment'}}};
 const refresh=sourceAPI.mapSource(panel,reversed,registry,api);
 assert.equal(refresh.discovery.trace.reference_group.value,'Treatment');
 assert.equal(refresh.discovery.declarations.reference_group,'Treatment');
 assert.throws(()=>sourceAPI.mapSource(panel,reversed.map(r=>r.map(v=>v==='Treatment'?'Renamed':v)),registry,api));
 // v1.16 saved the direction in recipe.order but did not declare a reference.
 const legacy={...panel,recipe:{design:'independent',group:'group',order:['Treatment','Control']},
  analysis:{group_order:['Treatment','Control']},discovery:{...panel.discovery,declarations:base}};
 const retained=sourceAPI.mapSource(legacy,reversed,registry,api);
 assert.equal(retained.discovery.trace.reference_group.value,'Treatment');
 assert.equal(retained.discovery.trace.reference_group.source,'saved_order');
 assert.equal(retained.discovery.declarations.reference_group,'Treatment');
 assert.equal(legacy.discovery.declarations.reference_group,undefined);
 for(const label of ['Treatment','Control']){
  const renamed=reversed.map(row=>row.map(v=>v===label?'Other':v));
  assert.throws(()=>sourceAPI.mapSource(legacy,renamed,registry,api),/组别|comparison/);
 }
 for(const contrary of [{analysis:{group_order:['Control','Treatment']}},
   {discovery:{...legacy.discovery,declarations:{...base,reference_group:'Control'}}}]){
  assert.throws(()=>sourceAPI.mapSource({...legacy,...contrary},reversed,registry,api));
  assert.throws(()=>sourceAPI.refreshRecipe({...legacy,...contrary}));
 }
 for(const rows of [independent,reversed]){
  const selection=run({rows,goal:'effect',declarations:{...base,reference_group:'Treatment'}});
  for(const item of selection.candidates){
   const recipe=item.rendering.recipe;
   assert.deepEqual(recipe.group_order||recipe.order,['Treatment','Control']);
   assert.deepEqual(item.rendering.rows.slice(1).map(row=>row[1]),rows.slice(1).map(row=>row[0]));
   if(item.chart_id==='estimation_graphic')assert.equal(recipe.bootstrap_order,'unit-id-v1');
  }
 }
 const source=[['group','unit','value'],...['Before','After'].flatMap((label,j)=>[3,5,2,6,4].map((v,i)=>[label,'P0'+(i+1),j?[2,0,3,'',2][i]:v]))];
 const order=['Before','After'],roles=api.profile(source).roles,pairs=api.pairedReview(source,roles,order);
 assert.equal(pairs.issues,1);assert.equal(pairs.pairs[3].cells[1][0].row,9);
 assert.equal(pairs.pairs[1].delta,-5);assert.equal(pairs.pairs[3].delta,undefined);
 assert.equal(api.pairedReview(source,roles,[...order].reverse()).pairs[1].delta,5);
 assert.equal(api.pairedReview([...source,source[1]],roles,order).pairs[0].issue,'duplicate_cells');
 assert.equal(api.pairedReview(source.slice(0,-1),roles,order).issues,2);
 assert.equal(run({rows:source,declarations:cases.paired.declarations}).candidates.length,0);
 source[9][2]=1;
 assert.equal(run({rows:source,declarations:cases.paired.declarations}).candidates[0].rendering.rows[2][2],'0');
}
const unknown=run({rows:independent});assert.equal(unknown.candidates.length,0);assert.equal(unknown.profile.unit_id.source,'inferred_unverified');assert.equal(unknown.profile.design.source,'unknown');
const small=run(cases.independent);assert.ok(small.candidates.length>=3);assert.equal(ids(small)[0],'compare_strip_median');assert.ok(ids(small).includes('estimation_graphic'));assert.ok(!ids(small).some(id=>/violin|raincloud|density/.test(id)));assert.equal(small.profile.sample_size_by_group.value.Control.valid,3);
const question=run({rows:independent,declarations:{...base,research_question:'比较效应量差值'}});assert.equal(ids(question)[0],'estimation_graphic');assert.equal(question.profile.research_purpose.source,'inferred_unverified');assert.equal(run({rows:independent,declarations:{research_question:'同一患者前后差值'}}).profile.design.source,'unknown','question keywords never establish study design');
const multiPurpose=independent.map((r,i)=>i?[...r,String(i),String(i*.4)]:[...r,'x','y']);assert.equal(run({rows:multiPurpose,declarations:{...base,research_question:'exposure response association'}}).candidates[0].kind,'relationship','purpose precedes an unrelated but feasible comparison');
const pairedResult=run(cases.paired);assert.ok(ids(pairedResult).includes('compare_paired_change'));assert.ok(!ids(pairedResult).some(id=>/^compare_(strip|mean|box)/.test(id)));assert.deepEqual(pairedResult.candidates[0].rendering.rows[1],['a','1','2']);
{
 const pair_order=['Drug','Placebo'];
 const rows=paired.map(r=>r.map(v=>v==='Before'?'Placebo':v==='After'?'Drug':v));
 const result=run({rows,declarations:{...cases.paired.declarations,pair_order}});
 assert.ok(result.candidates.length>=2);
 for(const item of [...result.candidates,...result.other_eligible]){
  assert.deepEqual(item.rendering.recipe.pair_labels,pair_order);
  assert.deepEqual(item.trace.pair_order,pair_order);
  assert.deepEqual(item.rendering.rows[1],['a','2','1']);
 }
 const wide=run({rows:[['unit','T0','T4'],['a','1','5'],['b','2','0'],['c','3','9']],
  declarations:{...base,design:'paired',roles:{unit:'unit',before:'T4',after:'T0'}}});
 assert.deepEqual(wide.candidates[0].rendering.recipe.pair_labels,['T4','T0']);
 assert.deepEqual(wide.candidates[0].rendering.rows[2],['b','0','2']);
}
assert.equal(run({rows:paired,declarations:base}).candidates.length,0,'repeated units are not independent');
assert.equal(run({rows:paired,declarations:{...base,design:'paired'}}).candidates.length,0,'contrast order cannot be guessed');
assert.equal(run({rows:[['unit','v'],['a','1'],['b','2'],['c','3']],declarations:{...base,design:'paired',roles:{unit:'unit',before:'v',after:'v'}}}).candidates.length,0,'one column cannot masquerade as both before and after');
assert.equal(run({rows:[...paired,paired[1]],declarations:cases.paired.declarations}).candidates.length,0);
assert.equal(run({rows:paired.slice(0,-1),declarations:cases.paired.declarations}).candidates.length,0,'no imputed pairs');
const tech=run(cases.technical);assert.deepEqual(ids(tech),['superplot']);assert.equal(tech.profile.sample_size_by_group.value.Control.observations,9);assert.equal(run({rows:technical,declarations:base}).candidates.length,0);
const time=run(cases.longitudinal);assert.equal(time.candidates.length,3);assert.ok(time.candidates.every(c=>c.kind==='longitudinal'));
const sum=run(cases.summary);assert.deepEqual(ids(sum),['summary_mean_sd']);assert.ok(!JSON.stringify(sum.candidates).includes('raincloud'));assert.equal(run({rows:summary,declarations:base}).candidates.length,0);
assert.deepEqual(ids(run(cases.omics)),['volcano']);assert.equal(run({rows:omics,declarations:{data_level:'results'}}).candidates.length,0,'no automatic significance threshold');
assert.deepEqual(ids(run({rows:omics,declarations:{...cases.omics.declarations,nesting:'other'}})),['volcano'],'displaying supplied model results does not refit the nested study');
assert.equal(run({rows:[['feature','sample1','sample2'],['G1','1','2']],declarations:{data_level:'raw'}}).candidates.length,0,'expression matrix cannot imply differential analysis');
assert.deepEqual(ids(run(cases.roc)),['roc']);assert.equal(run({rows:[['auc'],['.9']],declarations:cases.roc.declarations}).candidates.length,0);
assert.equal(run({rows:independent,declarations:{...base,nesting:'other'}}).candidates.length,0);
assert.equal(run({rows:independent,declarations:{...base,outcome_type:'count'}}).candidates.length,0);
const missing=independent.map(r=>r.slice());missing[1][2]='';assert.equal(run({rows:missing,declarations:base}).candidates.length,0);
assert.throws(()=>api.profile([['x','x'],['1','2']]));assert.throws(()=>api.profile([['x'],['1','2']]));
const hostile=api.profile([['group','value','__proto__'],['__proto__','1','safe'],['constructor','2','safe']]);assert.equal(hostile.sample_size_by_group.value.__proto__.observations,1);assert.equal(Object.prototype.observations,undefined);assert.equal(hostile.columns.__proto__.type,'categorical');
assert.equal(api.publicQueryAllowed('cell viability',independent,['SecretProject']),true);
for(const privateText of ['Control','1.1','SecretProject','Jane Doe','PATIENT_42'])assert.equal(api.publicQueryAllowed(privateText,[...independent,['Jane Doe','PATIENT_42','12.34']],['SecretProject']),false,privateText);
const sandbox={module:{exports:{}},fetch(){throw Error('network prohibited');}};vm.createContext(sandbox);vm.runInContext(fs.readFileSync(path.join(assets,'research-discovery.js'),'utf8'),sandbox);
for(const c of Object.values(cases)){const browser=JSON.parse(JSON.stringify(sandbox.module.exports.discover(c,registry)));assert.deepEqual(browser,run(c),'browser and CLI share exact scientific conclusions');assert.equal(browser.network_requests,0);}
if(process.argv.includes('--fixtures')){const target=path.join(__dirname,'fixtures/discovery');fs.mkdirSync(target,{recursive:true});for(const [name,c]of Object.entries(cases)){fs.writeFileSync(path.join(target,name+'.csv'),c.rows.map(r=>r.join(',')).join('\n')+'\n');fs.writeFileSync(path.join(target,name+'.json'),JSON.stringify(c.declarations,null,2)+'\n');}}
console.log('PASS discovery: seven data scenarios, scientific gates, provenance, missingness, invalid inputs, privacy and browser/CLI parity');
module.exports={cases};
