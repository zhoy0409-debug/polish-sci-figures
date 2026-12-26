'use strict';
const assert=require('node:assert/strict'),F=require('../skills/polish-sci-figures/assets/figure-studio/fluorescence.js');
assert.deepEqual(F.filename('WT_01_DAPI.tif'),{sample:'WT_01',channel:'DAPI'});
assert.equal(F.filename('WT-FITC-DAPI.tif').channel,'');
assert.equal(F.filename('A549FITC.tif').channel,'');
assert.equal(F.filename('Tumor-07-C2.ome.tiff').sample,'Tumor-07');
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
