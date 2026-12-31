'use strict';
const assert=require('node:assert/strict');
const sources=require('../skills/polish-sci-figures/assets/figure-studio/data-sources.js');
{
 const rows=[['id','value'],['A','9'],['B','3']];
 const input=[{name:'A',rows:[rows[0],['A','10'],rows[2]]},{name:'B',rows:[rows[0],['A','11'],['B','4']]}];
 const changes=sources.draftPlan(rows,input,['id']);
 assert.deepEqual(changes.map(d=>[d.r,d.c,d.choice]),[[1,1,null],[2,1,0]]);
 assert.deepEqual(changes[0].choices.map(c=>c.value),['10','11']);
 assert.equal(sources.draftPlan(rows,[{name:'A',rows:[rows[0],rows[2],rows[1]]}],['id']),null);
 assert.equal(sources.draftPlan(rows,[{name:'A',rows:rows.slice(0,2)}]),null);
 const delta='analysis.primary_estimand.estimate · 2.4750000000000014 → -3.6557142857142857';
 assert.match(sources.summaryLabel(delta),/2\.475 → -3\.656$/);
 assert.match(sources.summaryLabel('analysis.primary_estimand.ci95.1 · 1.334567 → 3.24442'),/95% CI/);
 assert.match(sources.summaryLabel('analysis.primary_test.p_value · 0.0499999 → 0.2'),/0\.0499999/);
}
const trace=require('../skills/polish-sci-figures/assets/figure-studio/data-trace.js');
const hash=digit=>digit.repeat(64);
const sheet=sha256=>({kind:'xlsx',sheet:'A',name:'same.xlsx',sha256});
const first=sheet(hash('1'));
const second=sources.revision(sheet(hash('2')),first.sha256,[{source:first}]);
const third=sources.revision(sheet(hash('3')),first.sha256,[{source:second}]);
const imported=sheet(hash('2'));
const candidates=sources.candidates([third,imported,sheet(hash('4')),
 {...imported,workbookFamily:hash('f')},{...imported,kind:'csv'}].map(source=>({source})),first.sha256);
assert.deepEqual(candidates,[{source:imported}]);
assert.equal(sources.workbookKey(third),first.sha256);
assert.equal(sources.workbookKey({kind:'xlsx',sheet:'A',name:'same.xlsx'}),'');
const analysis=v=>({
 summary:Array.from({length:59},(_,i)=>i+v),source_file:'path'+v,
 group_n:{alpha:5+v},primary_test:{p_value:.02*v}
});
const delta=sources.compare(analysis(1),analysis(2));
assert.equal(delta.length,62);
assert.match(delta[1],/^primary_test\.p_value/);
assert.match(delta[2],/^group_n\.alpha/);
assert.match(delta.at(-1),/^summary\.58 /);
const element=tag=>({tag,children:[],append(node){this.children.push(node);},replaceChildren(){this.children=[];}});
global.document={createElement:element};
const comparison=element('section');
sources.showComparison(comparison,delta);
const details=comparison.children.at(-1);
assert.equal(details.tag,'details');
assert.equal(comparison.children.length,8);
details.open=true;details.ontoggle();
const [,list,footer]=details.children;
const [prev,,next]=footer.children;
assert.equal(list.children.length,50);
assert.equal(prev.disabled,true);
next.onclick();
assert.equal(list.children.length,11);
assert.equal(next.disabled,true);
assert.equal(list.children.at(-1).textContent,delta.at(-1));
prev.onclick();
assert.equal(list.children[0].textContent,delta[1]);
delete global.document;
assert.equal(sources.compare({p:1e-30},{p:1e-31}).length,2);
const original=[['id','arm','v'],['b','X','3'],['a','Y','2'],['a','X','1'],['b','Y','4']];
const rows=[['unit','before','after'],['a','1','2'],['b','3','4']];
const roles={unit:'id',group:'arm',value:'v'};
const pairing={roles,pair_order:['X','Y']};
const asset=(data,src=original,declarations=pairing)=>({
 table:{rows:data,source:first,sha256:hash('a')},
 discovery:{sourceRows:src,tableKey:hash('a'),declarations},recipe:{}
});
const paired=asset(rows);
// Refresh compares the saved long table, not the derived plotting rows.
for(const [design,bind]of [['paired',roles],['repeated',{...roles,time:'arm'}]]){
 const declared=asset(rows,original,{roles:bind,design,unit_confirmed:true});
 const changed=[original[0],...original.slice(1).reverse().map(r=>r.slice())];
 changed[1][2]='14';
 const compare=(after=changed)=>sources.compareRows(original,after,declared,true);
 const result=compare();
 assert.deepEqual(result.names,['id','arm']);
 assert.deepEqual([...result.a].filter(([id,r])=>result.b.get(id)[2]!==r[2]).map(([,r])=>r),[['b','Y','4']]);
 assert.deepEqual([...result.b.keys()].reverse(),[...result.a.keys()]);
 for(const invalid of [['b','X','14'],['b','','14'],['b',' X','14']]){
  const bad=compare([changed[0],invalid,...changed.slice(2)]);
  assert.equal(bad.unmatched,true);assert.equal(bad.columns.length,0);
 }
 declared.discovery.declarations.unit_confirmed=false;
 assert.deepEqual(compare().names,[]);
}
{
 const records=[['id','visit','v'],['01','B','1'],['1','B','2']];
 const result=sources.compareRows(records,records,{recipe:{family:'timecourse',unit:'id',time:'visit'}},true);
 assert.equal(result.a.size,2);assert.deepEqual(result.names,['id','visit']);
}
const direct=asset(original);
const project=asset([['group','value'],...original.slice(1).map(r=>r.slice(1))]);
assert.deepEqual(trace.mapping(paired).links,[[],[3,2],[1,4]]);
assert.deepEqual(trace.mapping(project).links,[[0],[1],[2],[3],[4]]);
assert.equal(trace.mapping(asset(rows,original.slice(0,-1))),null);
assert.equal(trace.mapping(asset(rows,[...original.slice(0,-1),original[1]])),null);
assert.equal(trace.mapping(asset(rows,original,{roles})),null);
assert.equal(trace.mapping(asset([rows[0],rows[1],rows[1]])),null);
assert.equal(trace.mapping(asset([rows[0],rows[1],['b','4','3']])),null);
assert.equal(trace.mapping(asset([project.table.rows[0],...project.table.rows.slice(1).reverse()])),null);
const stale=asset(rows);stale.discovery.tableKey=hash('b');
assert.equal(trace.mapping(stale),null);
const shared=(a,b,linked=false)=>trace.shared(a,b,linked,trace.mapping(a),trace.mapping(b));
assert.ok(shared(paired,direct));
assert.ok(shared(paired,project));
for(const diff of [{sheet:'B'},{edited:true},{sha256:hash('b')},{headerRow:2},{choices:{hidden:'omit'}}]){
 const other=asset(original);other.table.source={...first,...diff};
 assert.equal(shared(paired,other),false);
 assert.equal(shared(paired,other,true),false);
}
assert.equal(shared(paired,stale),false);

// Renderer indices are 1-based data rows. A path without a valid declaration,
// duplicate IDs or a changed mark count must never use a nearest-value guess.
const node=id=>({id,closest:()=>null});
const pointA=node('one'),pointB=node('two'),summary=node('f1-mean');
const group={...node('f1-points'),querySelectorAll:tag=>tag==='use'?[pointA,pointB]:[]};
const meta=node('studio-mark-styles');
const svg={dataset:{variant:'0'},querySelectorAll:()=>[meta,group,summary]};
const index=(recordRows,aggregate=[1,2])=>{
 meta.textContent=JSON.stringify({version:1,pointColors:[{kind:'collection',id:'points',recordRows}],
   recordSummaries:[{id:'mean',recordRows:aggregate}]});
 return trace.recordIndex(svg,paired);
};
let lookup=index([2,1]);
assert.deepEqual(lookup.find(pointA).indexes,[2]);
assert.deepEqual(lookup.find(pointB).indexes,[1]);
assert.deepEqual(lookup.find(summary).indexes,[1,2]);
assert.equal(lookup.find(summary).summary,true);
for(const indexes of [[],[0,1],[2,3],[1,1],[1],['1','2'],null])
 assert.equal(index(indexes).find(pointA),null);
assert.equal(index([1,2],[3]).find(summary),null);
svg.querySelectorAll=()=>[meta,group,summary,node('points')];
assert.equal(index([1,2]).find(pointB),null);
{
 // Two records share the first measurement. Source order is not screen order.
 const sample=asset([rows[0],['a','7','2'],['b','7','3']],undefined,{});delete sample.discovery;
 sample.recipe={family:'gallery',pair_labels:['After','Before']};
 sample.variants=[{name:'paired_dumbbell'}];
 const left=[node('blue1'),node('blue2')],right=[node('red1'),node('red2')];
 const points=(side,dots)=>({...node('studio-mark-0-points-'+side),querySelectorAll:s=>s==='use'?dots:[]});
 const a=points(1,left),b=points(2,right);
 const path=d=>({...node(''),getAttribute:k=>k==='d'?d:null});
 const links=[path('M 70 90 L 30 90'),path('M 70 80 L 20 80')];
 const lines={...node('LineCollection_1'),querySelectorAll:()=>links};
 const tick=(i,label)=>({...node('ytick_'+i),querySelector:s=>s==='text'?{textContent:label}:{getAttribute:()=>100-10*i}});
 const colors=[{kind:'collection',id:a.id,centers:[[70,90],[70,80]]},{kind:'collection',id:b.id,centers:[[30,90],[20,80]]}];
 const run=(labels=['b','a'])=>{
  meta.textContent=JSON.stringify({version:1,pointColors:colors});
  svg.querySelectorAll=()=>[a,b,meta,lines,...labels.map((name,k)=>tick(k+1,name))];
  return trace.recordIndex(svg,sample);
 };
 for(const legacy of [true,false]){
  if(!legacy){colors.forEach(e=>e.recordRows=[2,1]);lines.id='studio-pair-links';}
  const evidence=run();
  assert.deepEqual(trace.identity(sample,evidence.find(left[0])),{sample:'b',group:'After',value:'7'});
  assert.deepEqual(trace.identity(sample,evidence.find(right[1])),{sample:'a',group:'Before',value:'2'});
  assert.deepEqual(evidence.find(links[0]).indexes,[2]);
  assert.equal(evidence.find(links[1]).paired.field,'link');
  if(legacy){
   assert.equal(run(['a','b']).find(left[0]),null);
   assert.equal(run(['b','b']).find(right[0]),null);
  }
 }
 links[0]=path('M 70 90 L 35 90');
 assert.equal(run().find(links[0]),null);
 colors[0].recordRows=[1,2];assert.equal(run().find(links[1]),null);
}
console.log('PASS workbook history, comparison priorities, source projection, paired records, verified mark mapping and ambiguous input rejection');

{
 const original=[['ID','Time','Measure'],['a','B','7'],['a','A','5']];
 const source={kind:'xlsx',sheet:"Group A",headerRow:3,choices:{hidden:'exclude'},worksheetRows:[3,5,8]};
 const asset={recipe:{},table:{rows:[['unit','before','after'],['a','5','7']],source,sha256:'ok'},
  discovery:{sourceRows:original,tableKey:'ok',declarations:{roles:{unit:'ID',group:'Time',value:'Measure'},pair_order:['A','B']}}};
 const cells=field=>trace.sourceCells(asset,{paired:{field},indexes:[1]},trace.mapping(asset));
 assert.deepEqual(cells('delta'),["'Group A'!C8","'Group A'!C5"]);
 source.mapping={targets:original[0],indices:[0,1,26]};
 assert.deepEqual(cells('after'),["'Group A'!AA5"]);
 source.edited=true;assert.deepEqual(cells('before'),[]);
 source.edited=false;source.worksheetRows=null;assert.deepEqual(cells('before'),[]);
 source.choices.hidden='include';assert.deepEqual(cells('link'),["'Group A'!AA5","'Group A'!AA4"]);
 asset.discovery.tableKey='stale';assert.deepEqual(cells('delta'),[]);
}
