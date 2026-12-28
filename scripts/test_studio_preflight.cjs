'use strict';
const assert=require('node:assert/strict');
const Q=require('../skills/polish-sci-figures/assets/figure-studio/figure-quality.js');
const analysis={design:'independent',group_order:['Control','Drug'],group_n:{Control:2,Drug:1},rows_dropped_for_missing_group_or_outcome:0,primary_test:{p_value:0}};
const recipe={group:'g',subject:'id',value:'v',design:'independent'};
const rows=[['g','id','v'],['Control','001',2],['Control','1',4],['Drug','B',3]];
const binding=Q.bindingSummary(analysis,recipe,rows);
assert.deepEqual(binding.groups.map(g=>g.observed),[2,1]);assert(!binding.invalidP);
assert(Q.bindingSummary({...analysis,primary_test:{p_value:1.05}},recipe,rows).invalidP);
assert(!JSON.stringify(binding).includes('001'));
for(const b of [
  Q.bindingSummary(analysis,recipe,[...rows,rows[1]]),
  Q.bindingSummary(analysis,recipe,[...rows,['Control','003','']]),
  Q.bindingSummary({...analysis,design:'paired'},recipe,rows),
  Q.bindingSummary({...analysis,rows_dropped_for_missing_group_or_outcome:1},recipe,rows),
  Q.bindingSummary(analysis,{},rows)
])assert(!b.groups.some(g=>Object.hasOwn(g,'observed')),'Do not infer n from incomplete or repeated units');
const panel=(id,label,paint)=>({id,bound:true,binding,visibleGroups:[{name:'Control',label,paint,labelTarget:{panel:id,key:'e2',variant:0},paintTarget:{panel:id,key:'e3',variant:0}}]});
const inspect=(panels,fields={})=>Q.inspect({paper:{x:0,y:0,width:150,height:70},items:[],panels,...fields});
const a=panel('panel-1','Control','#ae1234'),b=panel('panel-2','Control (n = 4)','#3faede');
const report=inspect([a,b]);
for(const [field,code] of [['displacedPoints','displaced-points'],['contrastConflict','contrast-conflict'],['pairMismatch','pair-direction']]){
  assert(inspect([{id:'panel-0',bound:false,[field]:1}]).issues.some(i=>i.code===code));
}
assert(report.issues.some(i=>i.code==='group-colour'&&i.target.panel==='panel-2'&&i.related.panel==='panel-1'));
assert(report.issues.some(i=>i.code==='sample-label'));
assert(!report.issues.some(i=>i.code==='group-label'||i.code==='sample-size'));
assert(inspect([panel('panel-3','Drug','#ae1234')]).issues.some(i=>i.code==='group-label'));
assert(inspect([{...a,binding:Q.bindingSummary({...analysis,group_n:{Control:3,Drug:1}},recipe,rows)}]).issues.some(i=>i.code==='sample-size'));
const stale=inspect([a,{...b,draft:true,stale:true,linkChanged:true,annotationRequested:true}]);
assert.deepEqual(new Set(stale.issues.map(i=>i.code)),new Set(['data-draft','stale-statistics','linked-data','missing-annotation']));
assert.equal(Q.effectiveDpi({a:0,b:2,c:-2,d:0},1,.12,.06),300);
assert.equal(Q.effectiveDpi({a:1,b:0,c:0,d:1},.5,.24,.12),600);
assert.equal(Q.effectiveDpi({a:1,b:0,c:0,d:0},1,.12,.12),null);
const raster=inspect([],{
  output:{dpi:600},images:[{id:'a',dpi:300,widthUm:50},{id:'b',dpi:null},{id:'c',dpi:600}],
  insetWarnings:[{id:'i',target:{annotation:'annotation-2'}}]
});
assert.deepEqual(raster.issues.map(i=>i.code),['image-dpi','scale-unavailable']);
assert.equal(raster.scientific.calibrated,1);
assert.equal(raster.coverage.find(i=>i.check==='图像有效分辨率').status,'partial');
console.log('PASS independent sample checks, data and annotation conflicts, grouped colours, calibration and effective resolution');
