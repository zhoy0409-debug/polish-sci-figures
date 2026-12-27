'use strict';
// Browser regression. Run against the locally assembled editor using
// node scripts/test_studio_bound_results_browser.cjs <loopback-or-file-url>
const {chromium}=require('playwright');
const H=require('./test_studio_carbon_helpers.cjs'),{fs,path,assert}=H;
const demo=require('../demo/first-figure/first-figure.json');
(async()=>{
 const browser=await chromium.launch({channel:process.env.STUDIO_TIFF_BROWSER||'chrome',headless:true});
 const {page:p,errors,remote}=await H.browserPage(browser,{viewport:{width:1280,height:720},locale:'zh-CN'});
 const $=s=>p.locator(s).first(), click=s=>$(s).click(), scale='#artboard [data-scale-owner] text',result='#artboard text[data-evidence-kind=effect]';
 p.setDefaultTimeout(9000);
 const shot=async name=>{if(process.argv[3])await p.screenshot({path:path.join(process.argv[3],name+'.png')});};
 const picture=async()=>{await click('#exportMenu summary');await click('#deliverPicture');};
 const exportSvg=async()=>{
   await picture();await $('#imageExportFormat').selectOption('svg');
   const [download]=await Promise.all([p.waitForEvent('download'),click('#downloadImageExport')]);
   const svg=fs.readFileSync(await download.path(),'utf8');await p.keyboard.press('Escape');return svg;
 };
 const oldCopy=(saved,key,value)=>{
   const payload=JSON.parse(JSON.stringify(saved));delete payload.history;
   const a=payload.state.panels[payload.state.order[0]];
   (a.edits[a.variant]||={})[key]={text:value,'rich-text':JSON.stringify({baseText:value,runs:[]})};
   return payload;
 };
 try{
   await p.goto(process.argv[2],{timeout:60000});await p.waitForFunction(()=>!document.body.inert&&document.querySelector('#projectMenu summary'));
   await $('#language').selectOption('zh-CN');
   await click('#startImportImage');await $('#imageFile').setInputFiles(path.join(H.ROOT,'scripts/fixtures/feedback-five-image.png'));
   await click('[data-selection-action=scale-bar]');await $('#scaleCalibration').fill('200');await $('#scaleLength').fill('25');await click('#applyScale');
   await $(scale).waitFor();assert.equal(await $(scale).textContent(),'25 μm');
   const length=()=>$(scale).evaluate(n=>+n.parentElement.querySelector('rect:last-of-type').getAttribute('width'));
   const initialLength=await length(),base=await H.save(p),key=await $(scale).getAttribute('data-key');
   await $(scale).dblclick();await shot('scale');assert.equal(await p.locator('.canvas-text-editor').count(),0);
   assert.equal(await p.evaluate(()=>document.activeElement.id),'scaleLength');
   await $('#scaleLength').fill('50');await click('#applyScale');
   assert.equal(await $(scale).textContent(),'50 μm');assert.equal(await length(),2*initialLength);
   assert.match(await exportSvg(),/50 μm/);
   console.log('PASS scale doubles with label');
   await H.loadProject(p,oldCopy(base,key,'50 μm'));await $('#boundReview').waitFor();await shot('oldscale');
   await picture();await $('#restoreBoundValues').waitFor();assert.equal(await $('#imageExportDialog').isVisible(),false);
   await click('#restoreBoundValues');assert.equal(await $(scale).textContent(),'25 μm');
   assert.equal(await length(),initialLength);assert.match(await exportSvg(),/25 μm/);
   console.log('PASS legacy scale blocked and restored');
   await H.loadProject(p,demo);await $(result).waitFor();await $(result).dblclick();
   await $('#boundResultDecimals').waitFor();await shot('source');
   assert.equal(await p.locator('.canvas-text-editor').count(),0);
   await $('#boundResultDecimals').selectOption('3');await click('#applyBoundDecimals');
   assert.match(await $(result).textContent(),/2\.475 \(95% CI 1\.949 to 3\.001\)/);
   const styled=await H.save(p);assert.deepEqual(styled.project.panels[0].analysis,demo.project.panels[0].analysis);
   await click('#undo');assert.match(await $(result).textContent(),/2\.48 /);
   await H.loadProject(p,styled);assert.match(await exportSvg(),/2\.475 \(95% CI 1\.949 to 3\.001\)/);
   console.log('PASS precision preserved on reopen, source unchanged and undo works');
   const sourceKey=await $(result).getAttribute('data-key');
   await H.loadProject(p,oldCopy(demo,sourceKey,'Mean difference = 2.84 (95% CI 1.95 to 3)'));
   await $('#boundReview').waitFor();await click('#boundReview');await shot('restore');await click('#restoreBoundValues');
   assert.match(await $(result).textContent(),/2\.48 /);await click('#undo');await $('#boundReview').waitFor();await picture();await click('#restoreBoundValues');
   assert.match(await exportSvg(),/2\.48 \(95% CI/);
   assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);
   console.log('PASS unsupported mean override blocked, reviewed and restored');
 }catch(e){await shot('failure');console.log(errors.slice(0,3));throw e;}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
