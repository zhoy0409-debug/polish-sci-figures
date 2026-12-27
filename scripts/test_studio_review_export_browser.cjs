'use strict';
// Uses a packaged starter and the public synthetic example. No application
// hooks are called: select a guide, inspect the real SVG and save both files.
const {chromium}=require('playwright'),{pathToFileURL}=require('node:url');
const H=require('./test_studio_carbon_helpers.cjs'),{fs,path,assert}=H;
const input=process.argv[2],out=path.resolve(process.argv[3]||'.cache/review-export');
const url=/^https?:/.test(input)?H.localUrl(input):pathToFileURL(path.resolve(input)).href;
fs.mkdirSync(out,{recursive:true});
(async()=>{
  const browser=await chromium.launch({channel:process.env.STUDIO_TIFF_BROWSER||'chrome',headless:true});
  const {page:p,errors,remote}=await H.browserPage(browser,{viewport:{width:1280,height:720},locale:'zh-CN'});
  p.setDefaultTimeout(16000);
  const $=s=>p.locator(s),click=s=>$(s).click(),snap=name=>p.screenshot({path:path.join(out,name+'.png')});
  const keep=()=>click('#qualityWorkspace .quality-preview-bar button.primary');
  const cancel=()=>$('#qualityWorkspace').getByRole('button',{name:'取消预览',exact:true}).click();
  const ready=()=>$('#qualityOverview').waitFor();
  const download=async ext=>{
    const [file]=await Promise.all([p.waitForEvent('download'),click('#downloadImageExport')]);
    const dest=path.join(out,'example.'+ext);await file.saveAs(dest);return fs.readFileSync(dest);
  };
  try{
    await p.goto(url,{timeout:60000});await p.waitForFunction(()=>!document.body.inert);
    await $('#language').selectOption('zh-CN');await click('#startExample');
    await $('[data-selection-action="data-table"]').first().waitFor();
    const before=await H.save(p),guide='nature-main-89-20261225';
    await click('#openQualityWorkspace');await snap('01-entry');
    await $('#qualityJournal').selectOption(guide);await cancel();
    const cancelled=await H.save(p);assert.deepEqual(cancelled.history,before.history);
    assert.deepEqual(cancelled.state,before.state);
    await $('#qualityJournal').selectOption(guide);await keep();await ready();
    const profile=await H.save(p);assert.equal(profile.state.exportSettings.widthMm,89);
    assert.equal(profile.history.index,before.history.index+1);
    assert.equal(await $('#qualityFormat').inputValue(),'svg');
    const items=$('[data-group=large-text] [data-issue=large-text]'),count=await items.count();
    assert(count>=10,'The example should have a single group of large labels');await snap('02-report');
    await click('[data-group=large-text] summary');
    await items.first().getByRole('button',{name:'定位',exact:true}).click();
    await $('#artboard text.chosen').first().waitFor();
    await click('#qualityFixSizes');await snap('03-preview');await cancel();
    assert.deepEqual((await H.save(p)).history,profile.history);
    await click('#qualityFixSizes');await keep();await ready();
    const changed=await H.save(p);
    assert.equal(changed.history.index,profile.history.index+1);
    assert.deepEqual(changed.project,profile.project);
    assert((await $('[data-issue=large-text]').count())<count);
    const edits=changed.state.panels['panel-0'].edits[0];
    assert(Object.values(edits).some(e=>e['font-size']));
    for(const e of Object.values(edits))assert(!Object.hasOwn(e,'text'));
    await snap('04-rechecked');await click('#undo');
    assert.deepEqual((await H.save(p)).state,profile.state);
    await $('#qualityStage').selectOption('draft');assert.equal(await $('#qualityFormat').inputValue(),'png');
    assert((await $('#qualityAdvice').innerText()).includes('文件格式'));
    await click('#qualityExport');await $('#imageExportAdvice').waitFor();
    const png=await download('png');assert.equal(png.readUInt32BE(16),2102);
    await click('#closeImageExport');await $('#qualityStage').selectOption('final');
    await click('#qualityExport');assert.equal(await $('#imageExportFormat').inputValue(),'svg');
    assert(!await $('#imageExportAdvice').isVisible());
    const svg=(await download('svg')).toString('utf8');
    assert(svg.includes('Mean difference')&&svg.includes('2.48'));
    assert(Math.abs(+svg.match(/\bwidth="([.\d]+)pt"/)[1]*25.4/72-89)<.001);
    await click('#closeImageExport');await click('#openQualityWorkspace');
    await p.setViewportSize({width:910,height:512});await click('#exportMenu summary');await click('#deliverPicture');
    assert.equal(await $('#imageExportFormat').inputValue(),'svg');
    await $('#imageExportFormat').selectOption('png');await $('#imageExportAdvice').waitFor();
    await snap('05-narrow');
    const box=await $('#downloadImageExport').boundingBox();assert(box&&box.y+box.height<=512);
    assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);
    console.log('PASS journal preview, grouped findings, editable size preview, one-step undo, early format advice and real SVG/PNG downloads',count);
  }catch(error){await snap('failure').catch(()=>{});console.error(errors);throw error;}
  finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
