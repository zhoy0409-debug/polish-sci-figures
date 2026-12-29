'use strict';
const assert=require('node:assert/strict'),F=require('../skills/polish-sci-figures/assets/figure-studio/fluorescence.js');
assert.deepEqual(F.filename('WT_01_DAPI.tif'),{sample:'WT_01',channel:'DAPI'});
assert.equal(F.filename('WT-FITC-DAPI.tif').channel,'');
assert.equal(F.filename('A549FITC.tif').channel,'');
assert.equal(F.filename('Tumor-07-C2.ome.tiff').sample,'Tumor-07');
assert.deepEqual(F.parseRule('Field_01_Custom.ome.tif','last_'),{sample:'Field_01',channel:'Custom'});
assert.deepEqual(F.parseRule('Custom-Field-01.png','first-'),{sample:'Field-01',channel:'Custom'});
assert.equal(F.parseRule('Unmatched.png','last_'),null);
assert.equal(F.parseRule('A_.png','last_'),null);
assert.equal(F.parseRule('C1_C2.tif','auto'),null);
const groups=Array.from({length:9},(_,i)=>({sample:'field'+i,crop:{w:10,h:10}}));
assert.deepEqual(F.splitFields(groups,3).map(v=>v.length),[8,1]);
assert.deepEqual(F.splitFields(groups,3,12,2).flat(),groups.map(v=>v.sample));
assert.deepEqual(F.splitFields(groups,3,12,2).map(v=>v.length),[2,2,2,2,1]);
assert.deepEqual(F.splitFields(groups,7),[]);
assert.deepEqual(F.splitFields(groups,3,2),[]);
assert.deepEqual(F.splitFields([{crop:{w:8000,h:5000}}],3),[]);
assert.deepEqual(F.splitFields(groups.slice(0,2).map(g=>({...g,crop:{w:4000,h:3000}})),3),[['field0'],['field1']]);
const a={name:'A_DAPI.tif',sample:'A',channel:'DAPI',page:0,component:0,samples:1,width:3,height:2,values:new Uint16Array([0,1,255,256,2048,4095]),bits:16,sha:'file1',pixelUm:.25,position:{C:0,Z:1,T:2},enabled:true};
const b={...a,name:'A_FITC.tif',channel:'FITC',sha:'file2',position:{C:1,Z:1,T:2}};
const roi={x:1,y:1,w:2,h:1},crops=new Map([['A',roi]]);
const ok=F.matrix([a,b],{crops,bar:.25});assert.deepEqual(ok.problems,[]);assert.equal(ok.groups[0].widthUm,.5);
for(const patch of [{position:{C:1,Z:0,T:2}},{position:{C:1,Z:1,T:1}},{pixelUm:.5},{width:4},{sample:'B'},{sha:a.sha},{channel:'DAPI'}])
 assert.ok(F.matrix([a,{...b,...patch}]).problems.length,JSON.stringify(patch));
assert.ok(F.matrix([a,b],{manual:.5}).problems.length);
assert.ok(F.matrix([a,b],{crops,bar:.45}).problems.length);
assert.equal(F.matrix([a,{...b,pixelUm:null}]).groups[0].widthUm,null);
assert.equal(F.matrix([a,{...b,pixelUm:null}],{manual:.25}).groups[0].widthUm,.75);
assert.ok(F.matrix([a,b],{rowPitch:new Map([['A',.5]])}).problems.length);
assert.ok(F.matrix([a,b],{rowPitch:new Map([['A',NaN]])}).problems.length);
const fields=[a,b,{...a,sample:'B',pixelUm:null,sha:'c'},{...b,sample:'B',pixelUm:null,sha:'d'}];
const rowsCal=F.matrix(fields,{rowPitch:new Map([['B',.5]])});
assert.deepEqual(rowsCal.problems,[]);
assert.deepEqual(rowsCal.groups.map(g=>g.widthUm),[.75,1.5]);
assert.deepEqual(['A','B'].flatMap((s,i)=>['DAPI','FITC',null].map((ch,j)=>F.panelTitle(s,ch,3*i+j,3,true))),['A · DAPI','FITC','Merge','B','','']);
{
 const refs=['A','B'].flatMap((sample,i)=>['DAPI','FITC',null].map((channel,j)=>({sample,channel,batch:'b',slot:3*i+j})));
 const owner={panels:refs.map((ref,i)=>({id:'p'+i,analysis:{fluorescence:ref}})),
   fluorescence:{batches:{b:{columnLabels:true,merged:true,channels:[{},{}],crops:[['A',{}],['B',{}]]}}}};
 const order=owner.panels.map(p=>p.id),s={columns:3,order,panels:Object.fromEntries(order.map(id=>[id,{}]))};
 const compact=F.titleLayout(owner,s);
 assert.ok([...compact.values()].every(plan=>!plan.replace&&!plan.review));
 assert.ok(F.titleLayout(owner,s,'p4').get('p4').replace);
 assert.ok(F.titleLayout(owner,{...s,order:order.slice(0,-1)}).get('p4').replace);
 assert.ok(F.titleLayout(owner,{...s,order:[...order.slice(0,4),'p5','p4']}).get('p4').replace);
 s.panels.p1.edits={0:{e2:{text:'DAPI'}}};
 const renamed=F.titleLayout(owner,s);
 assert.equal(renamed.get('p1').review,true);assert.equal(renamed.get('p1').replace,false);
 assert.equal(renamed.get('p4').replace,true);
 s.panels.p1.edits[0].e2.text='A / FITC';
 assert.ok(!F.titleLayout(owner,s).get('p1').review);
 s.panels.p3.frameOffset={x:18,y:0};
 assert.ok(F.titleLayout(owner,s).get('p4').replace);
 const Q=require('../skills/polish-sci-figures/assets/figure-studio/figure-quality.js');
 const panels=[...renamed].map(([id,item])=>({id,fluorescence:{...item,filter:{slopes:[1,1,1],intercept:0}}}));
 const scan=()=>Q.inspect({paper:{x:0,y:0,width:360,height:300},panels,items:[]}).issues;
 assert.equal(scan().filter(i=>i.code==='field-title').length,1);
 assert.ok(!scan().some(i=>i.code==='channel-display'));
 panels[4].fluorescence.filter.slopes[1]=1.15;
 const issue=scan().find(i=>i.code==='channel-display');
 assert.equal(issue.target.panel,'p4');assert.equal(issue.related.panel,'p1');
 panels[4].fluorescence.batch='other';assert.ok(!scan().some(i=>i.code==='channel-display'));
}
const initial=a.values.slice(),config={low:0,high:4095,gamma:1,color:'#00ff00'};
const green=F.displayPlane(a,0,roi,config),red=F.displayPlane(b,0,roi,{...config,color:'#ff0000'});
assert.deepEqual([...green.rgba],[0,128,0,255,0,255,0,255]);
const merged=F.merge(F.merge(null,green),red);assert.deepEqual([...merged.rgba],[128,128,0,255,255,255,0,255]);
assert.equal(F.merge(merged,red).rgba[0],255);assert.equal(red.rgba[0],128);
assert.equal(F.displayPlane(a,0,roi,{...config,gamma:2}).rgba[1],180);
assert.deepEqual(F.extent(a,0),[0,4095]);assert.deepEqual(a.values,initial);
assert.deepEqual(F.panelState(.5,'ome',.25,roi,.25).calibrationRecords[0].e1,{method:'ome',widthUm:.5,widthPx:2,heightPx:1,pixelUm:.25});
assert.throws(()=>F.validate({panels:[{analysis:{fluorescence:{}}}]}));
console.log('PASS fluorescence mapping, native 16-bit window, crop, gamma, merge, source immutability and calibration guards');
{
 const crop={x:0,y:0,w:128,h:96},after={x:16,y:12,w:96,h:72};
 const a={sha:'data1',page:0,sample:'S1',channel:'A',component:0};
 const b={...a,sha:'data2',channel:'B'},inputs=[a,b],m={channels:[{name:'A'},{name:'B'}],inputs,crops:[['S1',crop]]};
 const state=F.panelState(32,'width',.25,crop,4);
 const overlay={type:'inset',id:'annotation-1',source:{panelId:'p0',key:'e1',variant:0,widthPx:128,heightPx:96},roi:{x:.375,y:.375,w:.25,h:.25}};
 const ids=['p0','p1','p2'],contexts={owner:{fluorescence:{batches:{old:m}}},base:{panels:{p0:state,p1:state,p2:state},overlays:[overlay]},info(id){return {sample:'S1',channel:['A','B',null][ids.indexOf(id)],batch:'old'};}};
 const check=(c=after,selected=inputs,options={})=>F.reeditPlan(contexts,ids,[{sample:'S1',crop:c,widthUm:c.w*.25,pitch:.25,method:'width'}],['A','B'],{merged:true,selected,bar:4,...options});
 const next=check();assert.equal(next.insetCount,1);assert.deepEqual(next.issues,[]);
 assert.deepEqual(next.cells[0].insets[0].roi,{x:1/3,y:1/3,w:1/3,h:1/3});
 assert.equal(next.cells[0].annotation.scales[0].e1.calibration,24);
 assert.equal(next.cells[0].annotation.scales[0].e1.length,4);
 assert.equal(check(crop,inputs,{bar:3,changeBar:true}).cells[0].annotation.scales[0].e1.length,3);
 assert.ok(check({...after,x:56}).issues.length);assert.equal(state.scales[0].e1.calibration,32);
 assert.ok(check(crop,[{...a,sha:'different'},b],{confirmSource:true}).issues.length);
 const swapped=check(crop,[a,{...b,sha:'other'}]);
 assert.equal(swapped.sourceCount,2);assert.ok(swapped.issues.length);
 assert.equal(swapped.cells[1].annotation.scales,undefined);
 assert.equal(check(crop,[a,{...b,sha:'other'}],{confirmSource:true}).issues.length,0);
 assert.equal(F.remapInset({...overlay,locked:true},crop,after),null);
 console.log('PASS current bars, revised calibration, ROI pixel retention, source swaps, locks and explicit re-confirmation');
}

{
 const crop={x:1,y:0,w:2,h:2},before=a.values.slice(),stats=F.distribution(a,0,crop,255,2048);
 assert.equal(stats.total,4);assert.equal(stats.under,1);assert.equal(stats.over,1);
 assert.equal(stats.bins.reduce((a,b)=>a+b,0),4);
 assert.equal(F.distribution(a,0,crop,1,4095).over,0);
 const cfg={color:'#ffffff',low:255,high:2048,gamma:1},shown=F.displayPlane(a,0,crop,cfg),orig=shown.rgba.slice();
 const preview=F.markClipped(shown,a,0,crop,cfg);
 assert.deepEqual(Array.from(preview.rgba.slice(0,3)),[0,185,255]);
 assert.deepEqual(Array.from(preview.rgba.slice(-4,-1)),[255,58,0]);
 assert.deepEqual(shown.rgba,orig);assert.deepEqual(a.values,before);
 assert.equal(F.distribution(a,0,{x:0,y:0,w:3,h:2},255,2048).under,2);
 console.log('PASS exact native crop histogram, strict thresholds, preview-only clipping overlay');
}
{
  const rows=['F0','F0','F1','F1'].map((sample,i)=>({sample,inputId:i,fieldId:'stable-'+sample}));
  const draft=new Map(),resolve=()=>F.projectAxis(rows,'sample','fieldId',draft);
  rows[0].sample='F1';
  assert.notEqual(resolve().get('F1'),'stable-F1','mixed sources cannot inherit a recycled label’s crop');
  rows[1].sample='F1';rows[2].sample=rows[3].sample='F0';
  assert.equal(resolve().get('F1'),'stable-F0');assert.equal(resolve().get('F0'),'stable-F1');
  rows[0].sample=rows[1].sample='Other';
  assert.equal(resolve().get('Other'),'stable-F0');
  assert.equal(resolve().get('F0'),'stable-F1');
  console.log('PASS stable fluorescence assignments across swaps, temporary duplicate names and regrouping');
}
{
  const plane={...a,nativeHash:'a'.repeat(64)},other={...plane,sha:'other',sample:'B'};
  assert.equal(F.reusedPlanes([plane,other]).length,1);
  for(const patch of [{bits:8},{width:4},{samples:3},{component:1},{nativeHash:'e'.repeat(64)},{unconfirmed:true}]){
    assert.equal(F.reusedPlanes([plane,{...other,...patch}]).length,0);
  }
  const title=(text,sample='Control',channel='DAPI')=>F.titlePlan({sample:'WT',channel:'DAPI'},sample,channel,{edits:{0:{e2:{text}}}});
  assert.deepEqual(title('WT / DAPI'),{text:'WT / DAPI',suggestion:'Control / DAPI',linked:true});
  assert.equal(title('WT_DAPI','KO','Nuclei').suggestion,'KO_Nuclei');
  assert.equal(title('WT DAPI','WT','DAPI'),null);
  assert.equal(title('WT tissue / DAPI').linked,false);
  assert.equal(title('Control · DAPI'),null);
  assert.equal(F.barError(45,36,{w:90,h:64}),'');
  assert.match(F.barError(45,50,{w:90,h:64}),/45 μm.*36 μm/);
  assert.equal(F.barError(null,null,{w:90,h:64}),'');
  console.log('PASS title binding, literal custom titles, duplicate native data and row bar limits');
}
{
  const cfg={low:0,high:65535,gamma:1,color:'#ffffff'};
  const crop={x:0,y:0,w:960,h:720};
  const plane={bits:16,samples:1,width:960,height:720,values:new Uint16Array(960*720)};
  for(const horizontal of [true,false]){
    for(let i=0;i<plane.values.length;i++)plane.values[i]=((horizontal?Math.floor(i/960):i)%2)*65535;
    const thumb=F.displayPlane(plane,0,crop,cfg,480);
    assert.deepEqual([thumb.w,thumb.h],[480,360]);
    assert.ok(thumb.rgba.every((v,i)=>v===(i%4===3?255:128)),'one-pixel lines must not disappear');
    assert.equal(F.distribution(plane,0,crop,0,60000).over,345600);
  }
  // Addition must saturate at each native pixel before averaging the display.
  const source={plane,component:0,cfg};
  assert.deepEqual([...F.renderDisplay([source,source],crop,1).rgba],[128,128,128,255]);
  const native=F.displayPlane(plane,0,crop,cfg);
  assert.equal(native.rgba[0],0);assert.equal(native.rgba[4],255);
  const lens=F.nativeWindow(plane,0,{x:1,y:2,w:3,h:2},0,0,3);
  assert.equal(lens.rgba[0],0);assert.equal(lens.rgba[3],0);
  assert.deepEqual([...lens.rgba.slice(16,24)],[255,255,255,255,0,0,0,255]);
  const rgb={bits:8,samples:3,width:5,height:1,values:Uint8Array.from([0,90,0,0,0,0,0,255,0,0,0,0,0,120,0])};
  const fractional=F.displayPlane(rgb,1,{x:1,y:0,w:3,h:1},{...cfg,high:255},2);
  assert.deepEqual([...fractional.rgba],[85,85,85,255,85,85,85,255]);
  const gamma=F.displayPlane(rgb,1,{x:1,y:0,w:3,h:1},{...cfg,high:255,gamma:2},1);
  assert.equal(gamma.rgba[0],85,'gamma acts on native samples before filtering');
  const clipped=F.markClipped(fractional,rgb,1,{x:1,y:0,w:3,h:1},{...cfg,low:5,high:245});
  assert.deepEqual([...clipped.rgba],[85,143,170,255,85,143,170,255]);
  console.log('PASS anti-aliased fluorescence thumbnails, clipped overlay, additive saturation and crop-local native lens');
}
{
  const channels=['AF488','FITC','DAPI','Green'].map((name,i)=>({name,include:i<3,color:['#00FF50','#00ff50','#447bff','#00ff50'][i]}));
  const original=JSON.stringify(channels),{conflicts,changes}=F.mergeColours(channels);
  assert.deepEqual(conflicts,[['AF488','FITC']]);assert.deepEqual([...changes.keys()],['FITC']);
  assert.equal(JSON.stringify(channels),original);
  const adjusted=channels.map(c=>({...c,color:changes.get(c.name)||c.color}));
  assert.deepEqual(F.mergeColours(adjusted).conflicts,[]);
  const quality=require('../skills/polish-sci-figures/assets/figure-studio/figure-quality.js');
  assert.deepEqual(quality.colorConflicts(adjusted.filter(c=>c.include).map(c=>c.color)).conflicts,[]);
  assert.deepEqual(F.mergeColours(channels.slice(1)).conflicts,[]);
  console.log('PASS collision suggestions leave unique and excluded channels unchanged');
}
