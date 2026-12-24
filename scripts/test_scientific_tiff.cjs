'use strict';
const assert=require('node:assert/strict'),{JSDOM}=require('jsdom');
const api=require('../skills/polish-sci-figures/assets/figure-studio/scientific-tiff.js');
const fixture=require('./fixtures/scientific-tiff-uint16.json');
const core=require('../skills/polish-sci-figures/assets/figure-studio/studio.js');
const operations=require('../skills/polish-sci-figures/assets/figure-studio/project-operations.js');
const clone=value=>JSON.parse(JSON.stringify(value));
const dom=new JSDOM();global.DOMParser=dom.window.DOMParser;

(async()=>{
  assert.equal(api.localEndpoint('/api/import-tiff','http://127.0.0.1:19529/'),'/api/import-tiff');
  assert.equal(api.localEndpoint('http://localhost:19529/api/import-tiff','http://localhost:19529/'),'/api/import-tiff');
  for(const [endpoint,href]of [['https://www.ebi.ac.uk/api/import-tiff','http://127.0.0.1:19529/'],['http://127.0.0.1:19530/api/import-tiff','http://127.0.0.1:19529/'],['/api/import-tiff','https://untrusted.invalid/'],['/api/import-tiff','file:///public.html'],['/api/import-tiff?source=private','http://127.0.0.1:19529/'],['//untrusted.invalid/api/import-tiff','http://127.0.0.1:19529/']])assert.equal(api.localEndpoint(endpoint,href),null,'raw TIFF must never be posted to another origin or a hosted page');
  const before=JSON.stringify(fixture),metadata=clone(fixture.metadata);
  const source=api.sourceRecord({name:fixture.name,data:fixture.data,bytes:fixture.bytes,sha256:metadata.fileSha256,metadata});
  const asset=api.asset({name:fixture.name,source,result:clone(fixture.result)});
  asset.id='panel-0';const owner=core.createBlankProject('a'.repeat(20),'PUBLIC native-source regression');
  owner.panels=[asset];owner.scientificSources={[source.sha256]:source};
  assert.equal(api.validateSources(owner),true);assert.equal(await api.verifySources(owner),true);
  assert.equal(api.original(owner,asset),source);
  // Controlled metadata overlays exercise opt-in eligibility only. The base
  // fixture is a non-OME image and must never suggest a scale based on DPI.
  const ref={panelId:'panel-0',variant:0,key:'e1'},unchanged={variant:0,edits:{}};
  assert.equal(api.scaleSuggestion(owner,ref,unchanged),null);
  {
    const testSource=clone(source),decoded=clone(fixture.result),page=testSource.metadata.pages[0];
    page.omePosition={Z:0,C:0,T:0};
    const physicalSize={PhysicalSizeX:'250',PhysicalSizeXUnit:'nm',PhysicalSizeY:'0.25',PhysicalSizeYUnit:'µm'};
    const ome=testSource.metadata.ome={sizes:{X:3,Y:2},complete:true,planePositions:{0:page.omePosition},physicalSize};
    const record={panels:[clone(asset)],scientificSources:{[testSource.sha256]:testSource}};
    const suggestion=(state=unchanged,target=ref)=>api.scaleSuggestion(record,target,state);
    assert.equal(suggestion(),null,'A saved declaration without a decoder result is insufficient');
    decoded.metadata.ome=clone(ome);decoded.metadata.pages[0].omePosition=clone(page.omePosition);
    record.panels[0]={...api.asset({name:fixture.name,source:testSource,result:decoded}),id:ref.panelId};
    assert.deepEqual(suggestion(),{widthUm:.75,pixelUm:.25,pixels:3,height:2});
    for(const change of [{PhysicalSizeY:'0.3'},{PhysicalSizeX:'0'},{PhysicalSizeX:'NaN'},{PhysicalSizeXUnit:undefined},{PhysicalSizeYUnit:'dpi'}]){
      ome.physicalSize={...physicalSize,...change};assert.equal(suggestion(),null);
    }
    ome.physicalSize=physicalSize;
    for(const change of [{locked:true},{imageCalibrations:{0:{e1:7}}},{scales:{0:{e1:{length:2}}}},{edits:{0:{e1:{transform:'rotate(90)'}}}}]){
      assert.equal(suggestion({...unchanged,...change}),null);
    }
    assert.equal(suggestion(unchanged,{...ref,orientation:'rotate90'}),null);
    ome.complete=false;assert.equal(suggestion(),null);ome.complete=true;
    record.panels[0].analysis.scientificImage.display.resampled=true;assert.equal(suggestion(),null);
  }
  const origin=api.originFor(owner,asset),derived={id:'panel-1',variants:[],analysis:{scientificOrigin:origin,imageRectification:{sourceSha256:origin.displaySha256}}};
  const lineage={...owner,panels:[asset,derived]};
  assert.equal(api.validateSources(lineage),true);assert.equal(api.nativeRecord(lineage,derived),asset.analysis.scientificImage);assert.equal(api.original(lineage,derived),source);
  assert.deepEqual(api.originFor(lineage,derived),origin);assert.notEqual(api.originFor(lineage,derived),origin,'repeated correction copies only the bounded reference');
  assert.equal(api.original(lineage,{id:'ordinary',analysis:{}}),null,'ordinary images never acquire another panel\'s native source');
  for(const change of [value=>value.panels[1].analysis.scientificOrigin.sourcePanelId='missing',value=>value.panels[1].analysis.scientificOrigin.sourceSha256='0'.repeat(64),value=>value.panels[1].analysis.scientificOrigin.displaySha256='0'.repeat(64),value=>value.panels[1].analysis.imageRectification.sourceSha256='0'.repeat(64),value=>value.panels[1].analysis.scientificImage=clone(asset.analysis.scientificImage)]){
    const bad=clone(lineage);change(bad);assert.throws(()=>api.validateSources(bad),/derivative/);
  }
  assert.equal(JSON.stringify(fixture),before,'constructors do not alter actual native/PNG fixtures');

  const originalData=source.data;source.data=(source.data[0]==='A'?'B':'A')+source.data.slice(1);
  await assert.rejects(api.verifySources(owner),/SHA-256/);
  source.data=originalData;assert.equal(await api.verifySources(owner),true,'mutated/corrected record cannot reuse a stale verification promise');

  const tampered=clone(owner),svg=tampered.panels[0].variants[0].svg,png=fixture.result.display.data;
  const changed=png.slice(0,40)+(png[40]==='A'?'B':'A')+png.slice(41);
  tampered.panels[0].variants[0].svg=svg.replace(png,changed);
  await assert.rejects(api.verifySources(tampered),/display failed SHA-256/);
  tampered.panels[0].variants[0].svg=svg.replace('data:image/png;base64,'+png,'https://untrusted.invalid/pixels.png');
  await assert.rejects(api.verifySources(tampered),/Invalid scientific TIFF display PNG/);

  const resizedCount=clone(owner),stored=resizedCount.scientificSources[source.sha256];
  await api.verifySources(resizedCount);stored.bytes--;stored.metadata.fileBytes--;
  if(stored.data.length===Math.ceil(stored.bytes/3)*4)await assert.rejects(api.verifySources(resizedCount),/byte count/);
  else assert.throws(()=>api.validateSources(resizedCount),/source record/);

  const two=clone(owner);two.panels.push({...clone(asset),id:'panel-1'});
  assert.equal(Object.keys(two.scientificSources).length,1);
  assert.equal(JSON.stringify(two).split(source.data).length-1,1,'two views share one original byte record');
  const report=await operations.inspect({project:owner,state:owner.initialState});
  assert.ok(!JSON.stringify(report).includes(source.data),'local operation inspection omits original TIFF bytes');
  assert.ok(!JSON.stringify(report).includes(png),'local operation inspection omits display PNG bytes');

  const invalid=clone(owner);invalid.panels[0].analysis.scientificImage.display.window=[0,Infinity];
  assert.throws(()=>api.validateSources(invalid),/display record/);
  const injection=clone(fixture.result);injection.display.data='"/><script>unsafe</script>';
  assert.throws(()=>api.asset({name:fixture.name,source,result:injection}),/incomplete/);
  const stale=clone(fixture.result);stale.metadata.fileSha256='0'.repeat(64);
  assert.throws(()=>api.asset({name:fixture.name,source,result:stale}),/does not match/);
  assert.equal(await api.verifySources(owner),true);
  assert.equal(source.data,fixture.data);
  dom.window.close();console.log('PASS native TIFF source/display integrity, async verification, tamper rejection, shared-original storage and scoped-operation privacy');
})().catch(error=>{console.error(error);process.exitCode=1;});
