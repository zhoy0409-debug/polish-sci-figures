'use strict';
const assert=require('node:assert/strict'),load=name=>require('../skills/polish-sci-figures/assets/figure-studio/'+name+'.js');
const rules=load('submission-profiles'),quality=load('figure-quality'),proof=load('export-proof'),tiff=load('tiff-export'),caption=load('figure-caption');
(async()=>{
  for(const r of rules.catalog){
    const p=rules.preset(r.id,82);
    assert.deepEqual(rules.parse(JSON.stringify(p)).profiles,[p]);
    assert.match(r.source,/^https:\/\//);
    assert.equal(rules.assess(p,{...p,heightMm:80}).certified,false);
    assert.deepEqual(rules.checkRule(p,{...p,heightMm:80,format:r.formats[0]}),[]);
  }
  const p=rules.preset('plosone-20261225',100);
  assert.throws(()=>rules.validate({...p,ruleId:'user-supplied'}));assert.throws(()=>rules.validate({...p,maxTextPt:1}));
  const found=rules.checkRule(p,{heightMm:230,widthMm:210,dpi:1200,colour:'CMYK',bytes:13e6,format:'png'});
  assert.equal(found.length,6);
  const measured={paper:{x:0,y:0,width:100,height:100},items:[{kind:'text',id:'name',box:{x:2,y:8,width:40,height:10},sizePt:14,family:'Example'}]};
  const checks=quality.inspect(measured,{...p,guide:rules.ruleFor(p.ruleId)});
  for(const key of ['journal-font','large-text'])assert(checks.issues.some(i=>i.code===key));
  const r=[{id:'p',label:'A',groups:[{name:'Control (*)',n:12}]}];
  assert.deepEqual(caption.references('Figure 2A–C and Fig. 3D','2'),['A','B','C']);
  assert.deepEqual(caption.references('图 2D，图3E（A）','2'),['D']);
  const c=caption.compare('Panel A: Control (*) (n = 10)',r,'2');
  assert.equal(c.counts[0].record,12);
  assert.equal(caption.compare('Fig. 2A–C, n = 10',r,'2').counts.length,0);
  assert.match(caption.draft(r,false),/Control \(\*\) \(n = 12\)/);
  assert.equal(caption.compare('Fig. 2A',r.concat(r),'2').ambiguous[0],'A');
  const width=61,height=97,dpi=300,data=new Uint8Array(4*width*height).fill(255);
  const encode=()=>new Blob([tiff.encode({data,width,height,dpi})]),expected={format:'tif',widthPx:width,heightPx:height,dpi};
  assert.equal((await proof.check(encode(),expected)).issues[0].code,'blank');
  data[data.length-4]=20;
  const blob=encode(),pass=await proof.check(blob,expected);
  assert.equal(pass.ok,true);assert.equal(pass.actual.strips,2);assert.equal(pass.diskVerified,false);
  assert.equal(pass.dimensions,undefined,'Missing target size must not be reported as an exact match');
  const wrong=await proof.check(blob,{...expected,widthMm:pass.actual.widthMm+1,heightMm:pass.actual.heightMm});
  assert.equal(wrong.dimensions.withinTolerance,false);
  assert.equal(wrong.dimensions.difference.widthMm,-1);
  assert.equal(wrong.dimensions.difference.heightMm,0);
  assert(wrong.issues.some(issue=>issue.code==='size'));
  if(pass.sha256){assert(await proof.matchFile(blob,pass));assert(!await proof.matchFile(blob.slice(1),pass));}
  for(const alter of [{dpi:600},{widthPx:1},{widthMm:100},{format:'png'}])assert.equal((await proof.check(blob,{...expected,...alter})).ok,false);
  assert.equal((await proof.check(blob.slice(0,-1),expected)).issues[0].code,'decode');
  console.log('PASS versioned artwork snapshots, measured text, conservative cross-references and actual TIFF strip checks');
})().catch(e=>{console.error(e);process.exitCode=1;});
