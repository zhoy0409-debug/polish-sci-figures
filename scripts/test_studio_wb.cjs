'use strict';
const assert=require('node:assert/strict'),WB=require('../skills/polish-sci-figures/assets/figure-studio/western-blot.js'),D=require('../skills/polish-sci-figures/assets/figure-studio/wb-detect.js');
const source={id:'s1',name:'SYNTHETIC',href:'data:image/png;base64,AAAA',width:640,height:360,sha256:'a'.repeat(64),exposure:'2 s',sampleSet:'A'},m=WB.empty();m.sources=[source];const row=WB.addRow(m,source.id,{cx:320,cy:120,width:540,height:40});assert(WB.validate(m));assert.deepEqual(WB.corners(row,source),[{x:50,y:100},{x:590,y:100},{x:590,y:140},{x:50,y:140}]);assert.throws(()=>WB.corners({...row,angle:45},source),/四角/);assert.throws(()=>WB.validate({...m,lanes:new Array(25).fill('')}));
const anchors=[{y:60,kDa:100},{y:300,kDa:25}];assert(Math.abs(WB.estimateMass(anchors,180)-50)<1e-12);for(const y of [0,400,NaN])assert.throws(()=>WB.estimateMass(anchors,y));assert.throws(()=>WB.estimateMass([{y:1,kDa:10},{y:1,kDa:5}],1));assert.throws(()=>WB.estimateMass([{y:1,kDa:10},{y:2,kDa:20}],1.5));
source.lanes=[{left:50,right:230,name:'a'},{left:230,right:410,name:'b'},{left:410,right:590,name:'c'}];row.laneOrder=[0,2,1];assert(WB.validate(m));row.laneOrder=[0,0];assert.throws(()=>WB.validate(m));row.laneOrder=[0,3];assert.throws(()=>WB.validate(m));delete row.laneOrder;source.lanes[1].left=200;assert.throws(()=>WB.validate(m));source.lanes[1].left=230;
row.laneOrder=[0,2,1];source.origin={native:{page:1}};const frozen=WB.snapshot(m);row.laneOrder[0]=1;source.origin.native.page=2;assert.equal(frozen.rows[0].laneOrder[0],0);assert.equal(frozen.sources[0].origin.native.page,1);delete row.laneOrder;row.protein='Changed';source.lanes[0].name='Changed';assert.equal(frozen.rows[0].protein,'');assert.equal(frozen.sources[0].lanes[0].name,'a');assert.equal(frozen.sources[0].href,source.href);
const w=320,h=180,data=new Uint8ClampedArray(w*h*4);for(let i=0;i<data.length;i+=4){data[i]=data[i+1]=data[i+2]=220;data[i+3]=255;}for(const top of [55,120])for(let lane=0;lane<6;lane++)for(let y=top;y<top+6;y++)for(let x=35+lane*43;x<55+lane*43;x++){const i=4*(y*w+x);data[i]=data[i+1]=data[i+2]=30;}const suggestion=D.analyze({width:w,height:h,data});assert.equal(suggestion.status,'suggestions');assert.equal(suggestion.bands.length,2);assert.equal(suggestion.lanes.length,6);assert(Math.abs(suggestion.angle)<=.5);assert.equal(suggestion.audit.confirmed,false);assert.equal(suggestion.audit.quantitative,false);const blank=D.analyze({width:w,height:h,data:new Uint8ClampedArray(w*h*4).fill(200)});assert.equal(blank.status,'manual-recommended');assert.equal(blank.bands.length,0);
console.log('WB contracts: crop geometry, calibration, no extrapolation, unique source lanes, immutable snapshots and declared synthetic detection fixtures passed; no independent accuracy claim.');

const unknown=WB.snapshot(m);unknown.sources[0].exposure='';assert(WB.warnings(unknown,'en').length>0);assert(!/[\u4e00-\u9fff]/.test(WB.warnings(unknown,'en').join(' ')));
{
  const model=WB.snapshot(frozen);
  model.lanes=['a','b','c'];model.conditions=[{name:'Dose',values:['zero','one','two']}];
  model.groups=[{label:'A',start:1,end:2}];
  const before=JSON.stringify(model),review=WB.laneReview(model);
  assert.equal(review.pending,true);
  assert.equal(review.issues.find(i=>i.column===1).expected,'c');assert.equal(review.rows[0].cells[1].sourceIndex,2);
  assert.equal(WB.warnings(model,'en').some(v=>v.includes('source lanes')),true);
  const planned=WB.headerPlan(model,model.rows[0].id);
  assert.deepEqual(planned.lanes,['a','c','b']);
  assert.deepEqual(planned.conditions[0].values,['zero','two','one']);
  assert.deepEqual(planned.groups,model.groups);assert.equal(JSON.stringify(model),before);
  model.groups=[{label:'A',start:0,end:1}];assert.equal(WB.headerPlan(model,model.rows[0].id),null);
  Object.assign(model,planned);model.laneApproval=WB.laneReview(model).signature;
  assert.equal(WB.laneReview(model).confirmed,true);assert.equal(WB.laneReview(model).pending,false);
  for(const change of [
    v=>v.conditions[0].values[1]='0',v=>v.lanes[1]='other',v=>v.rows[0].laneOrder=[2,0,1],
    v=>v.sources[0].lanes[2].name='edited',v=>v.sources[0].lanes[2].left+=1,v=>v.groups[0].end=1
  ]){
    const copy=WB.snapshot(model);change(copy);assert.equal(WB.laneReview(copy).pending,true);
  }
  const duplicate=WB.snapshot(model);duplicate.lanes[0]='b';assert.equal(WB.headerPlan(duplicate,duplicate.rows[0].id),null);
  model.sources.push({...model.sources[0],id:'s2',name:'Second',lanes:[...model.sources[0].lanes].reverse()});
  model.rows.push({...model.rows[0],sourceId:'s2',id:'r2'});
  assert.ok(WB.laneReview(model).issues.some(i=>i.sourceId==='s2'&&i.kind==='name'));
  console.log('PASS WB lane order, heading and condition remap, group continuity, review invalidation and per-source checks');
}
{
  const source={lanes:[{left:20,right:40},{left:60,right:90}]};
  const row={width:100,cx:50,angle:0,output:{width:100,height:10}};
  for(const scale of [.25,.5,1]){
    row.displayScale=scale;
    const whole=WB.rowLayout(row,source,2);
    assert.equal(whole.lanes[0].center,100+430*scale*.3);
    assert.equal(whole.lanes[1].center,100+430*scale*.75);
    const segments=[{sourceLane:1,width:30},{sourceLane:0,width:20}];
    const cut=WB.rowLayout({...row,output:{...row.output,segments}},source,2);
    assert.ok(cut.parts[1].separator);
    for(const [i,part] of cut.parts.entries()){
      assert.equal(cut.lanes[i].center,part.x+part.width/2);
      assert.equal(cut.lanes[i].width,part.width);
    }
  }
  const conflict=WB.snapshot(frozen);conflict.lanes=['a','c'];conflict.laneApproval=WB.laneReview(conflict).signature;
  assert.equal(WB.laneReview(conflict).blocked,true);assert.equal(WB.laneReview(conflict).pending,true);
  assert.equal(WB.laneReview(conflict).confirmed,false);
  console.log('PASS WB scaled whole-lane centres, reversed splices and non-overridable count conflicts');
}
