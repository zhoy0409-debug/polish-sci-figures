'use strict';
// Drive the distributed editor entirely through public controls.
const {chromium}=require('playwright'),H=require('./test_studio_carbon_helpers.cjs');
const {assert,path,fs}=H,{pathToFileURL}=require('node:url');
const remoteEngine=/^http:/.test(process.argv[2]),root=path.resolve(process.argv[3]||'.cache/sample-integrity');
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
  await click('#startExample');await click(dot(5));
  const centre=()=>$(dot(5)).evaluate(n=>{const r=n.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]});
  const key=await $(dot(5)).getAttribute('data-key'),origin=await centre();
  const fixed=async()=>assert((await centre()).every((v,i)=>Math.abs(v-origin[i])<.1),'Point centre moved');
  const field='#focus-value-pointScale';
  await $('#focus-pointScale').focus();
  for(let step=1;step<=4;step++){
    await p.keyboard.press('ArrowUp');
    await p.waitForFunction(size=>document.querySelector('#focus-value-pointScale')?.value===String(size)&&document.activeElement?.id==='focus-pointScale',100+step*5,{timeout:3500});
    await fixed();
  }
  const sized=await H.save(p),panel=sized.state.panels['panel-0'];
  assert.equal(panel.groupPointSizes[0].size,1.2);
  assert(!panel.edits?.[0]?.[key]?.['offset-y']);
  await click('#focus-reset-pointScale');await p.waitForFunction(()=>document.querySelector('#focus-value-pointScale')?.value==='100');
  await $(field).fill('135');await $(field).press('Enter');
  await p.waitForFunction(()=>document.querySelector('#focus-pointScale')?.value==='1.35');
  await fixed();
  await click('#focusInspector [data-scope=panel]');
  await p.waitForFunction(()=>document.querySelector('#focus-hex')?.placeholder==='多种颜色');
  assert.equal(await p.locator('.focus-swatches [aria-pressed=true]').count(),0);
  await shot('mixed');
  await click('#focusInspector [data-scope=group]');
  await p.waitForFunction(()=>document.querySelector('#focus-hex')?.value);
  await $('#focus-hex').fill('#217960');await $('#focus-hex').press('Enter');
  await p.waitForFunction(()=>document.querySelector('#focusInspector .focus-swatches button')?.title==='#217960');
  await shot('styled');
  const styled=await H.save(p);
  assert.deepEqual(styled.project,sized.project);
  await p.mouse.move(...origin);await p.mouse.down();await p.mouse.move(origin[0]+15,origin[1]-16,{steps:5});await p.mouse.up();
  await p.keyboard.press('ArrowUp');await fixed();
  assert.deepEqual((await H.save(p)).state,styled.state);
  const legacy=structuredClone(styled);delete legacy.history;
  legacy.state.panels['panel-0'].edits[0][key]['offset-y']='-3';
  await H.loadProject(p,legacy);
  await $('#boundReview').waitFor();await click('#openQualityWorkspace');await click('#qualityScan');
  const issue='[data-issue=displaced-points]';await $(issue).waitFor();
  await shot('flagged');await click(issue+' button');await click('#restoreBoundValues');
  assert.deepEqual((await H.save(p)).state,styled.state);
  await click('#undo');assert.deepEqual((await H.save(p)).state,legacy.state);
  await click('#redo');await H.loadProject(p,await H.save(p));
  await fixed();
  assert.equal(await $('#boundReview').isVisible(),false);
  await click('#openQualityWorkspace');await click('#qualityScan');await $('#qualityOverview').waitFor();
  assert.equal(await p.locator(issue).count(),0);
  await click('#qualityExport');await $('#imageExportFormat').waitFor();
  const [file]=await Promise.all([p.waitForEvent('download'),click('#downloadImageExport')]);
  const svg=fs.readFileSync(await file.path(),'utf8');
  const actual=await p.evaluate(({svg,selector})=>{
    const node=new DOMParser().parseFromString(svg,'image/svg+xml').querySelector(selector);
    return [node?.style.fill,node?.getAttribute('transform')];
  },{svg,selector:dot(5).slice('#artboard '.length)});
  assert.deepEqual(actual,await $(dot(5)).evaluate(n=>[n.style.fill,n.getAttribute('transform')]));
  assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);console.log('PASS repeated arrow keys, numeric input, mixed colours, position guards, legacy repair, undo and SVG');
 }catch(e){await shot('failure');console.log(errors.slice(-2));throw e}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
