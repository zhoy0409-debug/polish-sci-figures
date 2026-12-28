'use strict';
// Drive the distributed editor entirely through public controls.
const {chromium}=require('playwright'),H=require('./test_studio_carbon_helpers.cjs');
const {assert,path,fs}=H,{pathToFileURL}=require('node:url');
const remoteEngine=/^http:/.test(process.argv[2]),root=path.resolve(process.argv[3]||'.cache/sample-workflow');
fs.mkdirSync(root,{recursive:true});
(async()=>{
 const b=await chromium.launch({channel:process.env.STUDIO_TIFF_BROWSER||'chrome',headless:true});
 const {page:p,errors,remote}=await H.browserPage(b,{locale:'zh-CN',viewport:{width:1280,height:720}});
 const $=s=>p.locator(s).first(),click=s=>$(s).click(),shot=async name=>{await p.waitForTimeout(220);await p.screenshot({path:path.join(root,name+'.png')})};
 const dot=(i,g=0)=>'#artboard g[id$="-g'+g+'-points"] use:nth-of-type('+i+')';
 const size=g=>$(dot(5,g)).evaluate(n=>n.getBoundingClientRect().width);
 p.setDefaultTimeout(20000);
 try{
  await p.goto(remoteEngine?H.localUrl(process.argv[2]):pathToFileURL(path.resolve(process.argv[2])).href,{timeout:60000});
  await p.waitForFunction(()=>!document.body.inert);await $('#language').selectOption('zh-CN');
  await click('#startExample');await $('#selectionActions').waitFor();await $(dot(5)).hover();await $('#traceTooltip').waitFor();
  assert.match(await $('#traceTooltip').innerText(),/C05.*11\.2/);await shot('hover');
  await click(dot(5));await click('#focusInspector [data-view=result]');await click(dot(1));
  await p.waitForFunction(()=>document.querySelector('#focusInspector')?.innerText.includes('C01'));
  assert.match(await $('#focusInspector').innerText(),/2\.475/);await shot('retained');
  await click('#focusInspector [data-view=style]');
  await click(dot(5));await click('#focusInspector [data-scope=group]');await shot('sample');
  const before=await H.save(p),sizes=await Promise.all([size(0),size(1)]);
  await $('#focus-pointScale').press('ArrowRight');await p.waitForTimeout(350);
  assert(await size(0)>sizes[0]);assert(Math.abs(await size(1)-sizes[1])<.01);
  const scoped=await H.save(p);assert.deepEqual(scoped.project,before.project);
  await click('#undo');assert.deepEqual((await H.save(p)).state,before.state);
  const rc=await $(dot(6)).boundingBox();await p.mouse.click(rc.x+rc.width/2,rc.y+rc.height/2);
  await $('#traceChoices button').waitFor();await shot('overlap');
   await p.keyboard.press('ArrowDown');assert.match(await p.locator('#traceChoices button:focus').innerText(),/汇总/);
   await p.keyboard.press('ArrowUp');assert.match(await p.locator('#traceChoices button:focus').innerText(),/C06/);
  await p.locator('#traceChoices button').filter({hasText:'C06'}).click();
  await p.waitForFunction(()=>document.querySelector('#focusInspector')?.innerText.includes('C06'));
  await p.setViewportSize({width:1024,height:640});await shot('compact');
  await $('#language').selectOption('en');await shot('english');
  await $('#language').selectOption('zh-CN');await p.setViewportSize({width:1280,height:720});
  if(remoteEngine){
   await click(dot(5));await click('#focusSource');
   const cell=p.locator('#editableData input[data-row="5"]').nth(2);
   assert.equal(await cell.inputValue(),'11.2');
   await cell.fill('12.2');await cell.press('Tab');await click('#openQualityWorkspace');
   await p.waitForFunction(()=>document.querySelector('#qualityExport')?.disabled);
   await shot('syncing');
   await p.waitForFunction(()=>document.getElementById('artboard').textContent.includes('2.39')&&!document.querySelector('#qualityExport')?.disabled,null,{timeout:105000});
   assert.doesNotMatch(await $('#qualityWorkspace').innerText(),/先完成或撤销数据修改/);
   await shot('synced');
   await click('#qualityWorkspace .quality-heading button');await $('#qualityWorkspace').waitFor({state:'hidden'});
  }
  await H.loadProject(p,scoped);
  await p.waitForFunction(()=>document.querySelector('#artboard g[id$="-g0-points"] use'));
  const reopened=await H.save(p);
  assert.deepEqual(reopened.state.panels['panel-0'].groupPointSizes,scoped.state.panels['panel-0'].groupPointSizes);
  assert(await size(0)>await size(1));
  await click(dot(5));await click('#selectionActions [data-selection-action=style-library]');
  await $('#libraryDialog[open]').waitFor();await p.keyboard.press('Escape');
  assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);console.log('Sample lookup, scope, selection, source and output verified',remoteEngine);
 }catch(e){await shot('failure');console.log(errors.slice(-2));throw e}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
