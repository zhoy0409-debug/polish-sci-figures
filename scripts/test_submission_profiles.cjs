'use strict';
const assert=require('node:assert/strict'),core=require('../skills/polish-sci-figures/assets/figure-studio/submission-profiles.js'),quality=require('../skills/polish-sci-figures/assets/figure-studio/figure-quality.js');
const p={schema:core.SCHEMA,name:'本地要求示例',source:'人工记录，非期刊认证',checkedOn:'2026-10-28',notes:'独立输入的尺寸与阈值',widthMm:90,dpi:600,maxHeightMm:80,minTextPt:9,minLinePt:.3};
assert.deepEqual(core.parse(JSON.stringify(p)).profiles,[p]);assert.deepEqual(core.parse(JSON.stringify(core.library([p]))).profiles,[p]);
for(const delta of [{schema:'future/2'},{widthMm:'90'},{widthMm:NaN},{widthMm:0},{widthMm:2001},{dpi:300},{maxHeightMm:0},{maxHeightMm:Infinity},{minTextPt:0},{minLinePt:0},{checkedOn:'2026-02-30'},{checkedOn:'tomorrow'},{name:''},{name:' trailing '},{notes:'private\nvalue'},{source:1},{table:{rows:[[1,2]]}},{svg:'<svg/>'}])assert.throws(()=>core.validate({...p,...delta}),JSON.stringify(delta));
assert.throws(()=>core.parse(' '.repeat(core.MAX_BYTES+1)));assert.throws(()=>core.parse(JSON.stringify({schema:core.LIBRARY,profiles:[p],original:'secret'})));assert.throws(()=>core.library([p,p]));assert.throws(()=>core.library(Array.from({length:25},(_,i)=>({...p,name:String(i)}))));
const output={widthMm:90,heightMm:70,dpi:600};assert(core.assess(p,output,{minTextPt:9,minLinePt:.3}).settingsMatch);assert.equal(core.assess(p,output).certified,false);assert.equal(core.assess(p,{...output,heightMm:81}).checks.find(c=>c.id==='height').ok,false);assert.equal(core.assess(p,{...output,widthMm:100}).settingsMatch,false);assert.equal(core.assess(p,output,{minTextPt:8,minLinePt:.25}).settingsMatch,false);assert.throws(()=>core.assess(p,{widthMm:90,dpi:600}));assert.equal(core.assess({...p,maxHeightMm:null},output).checks.length,2);
const measured={paper:{x:0,y:0,width:255,height:200},items:[{id:'label',kind:'text',sizePt:8.5,box:{x:10,y:10,width:30,height:10}},{id:'axis',kind:'line',strokePt:.28,box:{x:10,y:40,width:150,height:1}}]};assert.equal(quality.inspect(measured,p).issues.length,2);assert.equal(quality.inspect(measured).issues.length,0,'Custom thresholds must drive the shared actual-size rules, not a fabricated pass');
const {History,validateState}=require('../skills/polish-sci-figures/assets/figure-studio/studio.js'),project={panels:[{id:'panel-0',variants:[{}]}]},state={order:['panel-0'],columns:1,gap:12,panels:{'panel-0':{variant:0,edits:{}}},submissionProfile:p,exportSettings:{widthMm:90,dpi:600}};
validateState(state,project);const history=new History(state);history.commit({...state,submissionProfile:{...p,name:'Second profile'}});assert.deepEqual(History.restore(history.toJSON(),project,history.current).current,history.current);assert.throws(()=>validateState({...state,submissionProfile:{...p,analysis:{}}},project));const corrupt=history.toJSON();corrupt.states[0].submissionProfile.dpi=300;assert.throws(()=>History.restore(corrupt,project,history.current));
console.log('PASS versioned profiles, bounded allowlist, journal/source non-certification, actual dimensions and shared measured-content thresholds');
for(const width of [89,183]){
  const guide=core.ruleFor('nature-main-'+width+'-20261225');
  const config={...core.preset(guide.id,width),guide};
  const check=overrides=>quality.inspect({paper:measured.paper,items:[{
    ...measured.items[0],target:{panel:'panel-0',label:true},fontWeight:700,fontStyle:'normal',sizePt:8,text:'a',...overrides
  }]},config).issues;
  assert.deepEqual(check({}),[]);
  for(const bad of [{text:'A'},{sizePt:6},{fontWeight:400},{fontStyle:'italic'}]){
    const issues=check(bad);
    assert.deepEqual(issues.map(i=>i.code),['journal-panel-label']);
    assert.deepEqual(issues[0].bounds,measured.items[0].box);
  }
  assert.deepEqual(check({target:{panel:'panel-0',key:'e1'}}).map(i=>i.code),['large-text']);
}
console.log('PASS Nature main-figure panel letters are checked independently of ordinary labels');
for(const rule of core.catalog){
  const selected=core.preset(rule.id,90);
  for(const stage of ['submission','final']){
    const format=core.recommendFormat(selected,stage);
    assert(rule.formats.includes(format)&&['svg','png','tif'].includes(format));
    assert(!core.checkRule(selected,{...selected,format}).some(i=>i.code==='journal-format'));
  }
  assert.equal(core.recommendFormat(selected,'draft'),'png');
  assert(core.checkRule(selected,{...selected,format:'png'}).some(i=>i.code==='journal-format'));
}
console.log('PASS stage-aware export formats and explicit draft mismatch advice');
