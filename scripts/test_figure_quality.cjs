'use strict';
const assert=require('node:assert/strict'),quality=require('../skills/polish-sci-figures/assets/figure-studio/figure-quality.js');
{
  const spec={group:'condition',subject:'unit',value:'y',design:'paired'};
  const result={design:'paired',group_order:['A','B'],group_n:{A:2,B:2}};
  const rows=[['unit','condition','y'],['01','A','5'],['01','B','4'],['02','B','1'],['02','A','3']];
  const check=(r=result,s=spec,t=rows)=>quality.sampleReview(r,s,t);
  assert.equal(check().pairs,2);
  assert.equal(check({...result,group_n:{A:1,B:2}}).status,'conflict');
  assert.equal(check(result,spec,[...rows,rows[1]]).issue.row,5);
  assert.equal(check(result,spec,rows.slice(0,-1)).status,'conflict');
  assert.equal(check(result,{...spec,subject:null}).status,'recorded');
  assert.equal(check({...result,group_n:{A:2}}).status,'unavailable');
  const independent={...result,design:'independent'},cfg={...spec,design:'independent'};
  assert.equal(check(independent,cfg).status,'conflict');
  assert.equal(check(independent,cfg,rows.map((r,i)=>i?[String(i),...r.slice(1)]:r)).units,4);
  const wide=[['unit','before','after'],['01','1','4'],['1','4','3'],['A','3','1'],['B','5','6']];
  for(const view of ['compare_paired_lines','compare_paired_change','paired_dumbbell']){
    const recipe={family:'gallery',parameters:{view}};
    assert.deepEqual(check({view},recipe,wide),{status:'paired',pairs:4,subject:'unit',wide:true});
    assert.equal(check({},recipe,wide).status,'unavailable');
    assert.equal(check({view},recipe,[...wide,['C','2','']]).status,'conflict');
    assert.equal(check({view},recipe,[...wide,['A\u200b','3','4']]).issue.first,3);
    assert.equal(check({view},recipe,[...wide,['A ','3','4']]).issue.row,5);
  }
  assert.equal(check(result,spec,rows.map((r,i)=>i===2?['01\u200b','B','4']:r)).status,'conflict');
}
const target={panel:'panel-0',variant:0,key:'e1'},text=(id,x,sizePt=10)=>({id,kind:'text',target:{...target,key:'e'+id},text:'Measured text',sizePt,box:{x,y:10,width:30,height:12},color:'#999999'});
const manifest={paper:{x:0,y:0,width:180,height:120},items:[text('1',10,6),text('2',20),text('3',175)],panels:[{id:'panel-0',bound:false}]},result=quality.inspect(manifest);
assert.equal(result.issues.filter(i=>i.code==='small-text').length,1);
assert.equal(result.issues.filter(i=>i.code==='text-overlap').length,1);
assert.equal(result.issues.filter(i=>i.code==='outside-canvas').length,1);
assert.equal(result.issues.filter(i=>i.code==='text-contrast').length,0,'Unknown background must not become a fabricated contrast finding');
assert.equal(result.coverage.find(i=>i.check==='统计与数据设计').status,'unverifiable');
assert.throws(()=>quality.profile({minTextPt:NaN}));assert.throws(()=>quality.inspect({items:[]}));
const confirmed=quality.inspect({...manifest,items:[{...text('1',10),background:'#ffffff',opaque:true}],panels:[{id:'panel-0',bound:true,analysis:{primary_estimand:{ci95:[2,1]}}}]});
assert(confirmed.issues.some(i=>i.code==='text-contrast'));assert(confirmed.issues.some(i=>i.code==='invalid-interval'));
assert.equal(quality.contrast('#000000','#ffffff'),21);assert.equal(quality.contrast('unknown','#fff'),null);
const crowded=quality.inspect({...manifest,items:Array.from({length:5000},(_,i)=>text(String(i),10))});assert.equal(crowded.summary.overlapComplete,false,'Saturation must be visible, never a false complete result');
console.log('PASS final-size rules, missing scientific evidence, interval validation, known-background contrast and bounded overlap coverage');

assert(quality.inspect({...manifest,items:[],panels:[{id:'panel-0',bound:true,analysis:{primary_estimand:{ci95:{0:1,1:2,length:2}}}}]}).issues.some(i=>i.code==='invalid-interval'),'Malformed structured interval must be reported without crashing');
