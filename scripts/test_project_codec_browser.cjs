'use strict';
// Real local Blob Workers; no fake computational result or native UI claim.
const {chromium}=require('playwright'),H=require('./test_studio_carbon_helpers.cjs');
const {fs,path,assert}=H,source=process.argv[2]||'http://127.0.0.1:19529/';
const url=/^https?:/i.test(source)?H.localUrl(source):require('node:url').pathToFileURL(path.resolve(source)).href;
const out=path.resolve(process.argv[3]||'.cache/next-stable-windows-20261028/browser-project-codec-r1');fs.mkdirSync(out,{recursive:true});
(async()=>{
  const browser=await chromium.launch(process.env.STUDIO_TIFF_BROWSER==='chromium'?{headless:true}:{channel:process.env.STUDIO_TIFF_BROWSER||'chrome',headless:true}),{context,page,remote,errors}=await H.browserPage(browser);
  try{
    await page.goto(url);await H.dismiss(page);
    const result=await page.evaluate(async()=>{
      const original=window.Worker;let started=0,terminated=0;
      class ObservedWorker extends original{constructor(...args){super(...args);started++;}terminate(){terminated++;return super.terminate();}}
      const codec=StudioProjectCodec.create({Worker:ObservedWorker}),controller=new AbortController();
      const snapshot={project:{id:'中文µm',schemaVersion:1,native:'ABCD'.repeat(4000000)},state:{caption:'before'}},expected=JSON.stringify(snapshot);
      const pending=codec.serialize(snapshot);snapshot.state.caption='later';
      const blob=await pending,text=await blob.text(),parsed=await codec.parse(blob);
      const localFile=new File([blob],'local-project.json',{type:'application/json'});
      const reopened=await codec.parse(localFile);
      if(JSON.stringify(reopened)!==expected)throw Error('File contents changed');
      const cancelRead=new AbortController(),reading=codec.parse(localFile,{signal:cancelRead.signal});
      cancelRead.abort();
      let readAborted=false,readLimited=false;
      try{await reading;}catch(error){readAborted=error.name==='AbortError';}
      try{await codec.parse(localFile,{limit:10});}catch(error){readLimited=error.code==='project_size_limit';}
      let malformed=false,oversize=false,aborted=false;
      try{await codec.parse(new Blob(['{bad']));}catch(error){malformed=error instanceof Error;}
      try{await codec.serialize({s:'中文'.repeat(100)},{limit:10});}catch(error){oversize=error.code==='project_size_limit';}
      const stop=codec.serialize(snapshot,{signal:controller.signal});controller.abort();try{await stop;}catch(error){aborted=error.name==='AbortError';}
      return {readAborted,readLimited,same:text===expected,caption:parsed.state.caption,nativeBytes:parsed.project.native.length,mime:blob.type,malformed,oversize,aborted,active:codec.active(),started,terminated};
    });
    assert.equal(result.readAborted,true);assert.equal(result.readLimited,true);
    assert.equal(result.same,true);assert.equal(result.caption,'before');assert.equal(result.nativeBytes,16000000);assert.equal(result.mime,'application/json');
    assert.equal(result.malformed,true);assert.equal(result.oversize,true);assert.equal(result.aborted,true);assert.equal(result.active,0);assert.ok(result.started>=5);assert.equal(result.started,result.terminated);
    assert.deepEqual(remote,[]);assert.deepEqual(errors,[]);
    fs.writeFileSync(path.join(out,'result.json'),JSON.stringify({author:'a',engine:browser.browserType().name(),scope:'Real Blob Workers and production bundle; JSON fidelity/call-time snapshot; not native installation',browser:browser.version(),...result,remoteRequests:remote.length,pageErrors:errors,passed:true},null,2));
    console.log('PASS '+browser.browserType().name()+' local project codec: 16 MB snapshot, UTF-8 exact, worker parse, limits, malformed JSON, abort/cleanup; no remote requests');
  }finally{await context.close();await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
