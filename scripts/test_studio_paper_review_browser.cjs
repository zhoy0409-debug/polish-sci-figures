'use strict';
const H=require('./test_studio_carbon_helpers.cjs'),{chromium}=require('playwright');
const {assert,fs,path}=H;
const [, ,input,out]=process.argv;
const clone=value=>JSON.parse(JSON.stringify(value));
function fixture(count=1){
  const data=clone(require('../demo/first-figure/first-figure.json'));
  if(count>1){
    const original=data.project.panels[0],s=data.state;
    data.project.id='ffabbcc9988776655aab';
    data.project.panels=Array.from({length:count},(_,i)=>({...clone(original),id:'panel-'+i,name:'Test '+i}));
    s.order=data.project.panels.map(p=>p.id);s.columns=2;s.exportSettings={widthMm:48,dpi:300};
    for(const id of s.order)s.panels[id]={variant:0,edits:{}};
    s.panels['panel-0'].markStyle={pointScale:1.4,errorWidth:2.5};
    data.project.initialState=clone(s);
  }
  return data;
}
(async()=>{
  const url=/^https?:|^file:/.test(input)?input:require('node:url').pathToFileURL(path.resolve(input)).href;
  const browser=await chromium.launch({headless:true,channel:process.env.STUDIO_TIFF_BROWSER||'chrome'});
  const {page,errors,remote}=await H.browserPage(browser,{viewport:{width:1280,height:720}});
  const $=s=>page.locator(s),open=async id=>{await $('#'+id).evaluate(n=>n.click());await $('#paperDialog').waitFor();};
  const done=async()=>{await page.waitForFunction(()=>!document.querySelector('#paperReport')?.disabled);};
  const close=async()=>{await $('#paperCancel').click();await $('#paperDialog').waitFor({state:'detached'});};
  const download=async button=>{const file=page.waitForEvent('download');await button.click();return JSON.parse(fs.readFileSync(await(await file).path(),'utf8'));};
  const shot=async name=>{if(out){fs.mkdirSync(out,{recursive:true});await page.screenshot({path:path.join(out,name+'.png')});}};
  async function review(){
    await open('openPaperFigures');await $('#paperReview').click();await done();
  }
  try{
    page.setDefaultTimeout(30000);await page.goto(url);await page.waitForFunction(()=>!document.body.inert&&document.querySelector('#artboard svg'));
    await $('#language').selectOption('zh-CN');await H.loadProject(page,fixture());const saved=await H.save(page);
    await $('#openQualityWorkspace').click();await $('#qualityScan').click();await $('#qualityOverview').waitFor();
    const solo=$('#qualityWorkspace .manual-checks');await solo.locator('summary').click();
    assert.equal(await solo.locator('[type=checkbox]').count(),3);
    await solo.locator('[type=text]').first().fill('Checked on canvas');
    await solo.locator('[type=checkbox]').first().check();await shot('manual');
    const single=await download($('#qualityWorkspace').getByRole('button',{name:'保存检查报告'}));
    assert.deepEqual(single.review.manual,{total:3,confirmed:1,pending:2});assert.equal(single.review.file,'unchecked');
    await $('#openQualityWorkspace').click();
    await review();
    const card=$('#paperDialog article[data-label]').first(),manual=card.locator('.manual-checks');
    await manual.locator('summary').click();
    assert(await manual.locator('[type=checkbox]').first().isChecked());
    assert.equal(await manual.locator('[type=text]').first().inputValue(),'Checked on canvas');
    await manual.locator('[type=checkbox]').nth(1).check();
    const group=(await download($('#paperReport'))).figures[0];
    assert.equal(group.review.file,'verified');assert.equal(group.review.manual.confirmed,2);
    assert.equal(group.review.automatic,single.review.automatic);assert(group.proof.ok);
    await shot('collection');await close();
    assert.deepEqual((await H.save(page)).state,saved.state);
    await H.loadProject(page,fixture(2));const before=await H.save(page);
    await open('openPaperFigures');const add=$('#paperFiles');
    await page.waitForFunction(()=>!document.querySelector('#paperFiles').disabled);
    await add.setInputFiles({name:'readonly.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture()))});
    await page.waitForFunction(()=>document.querySelectorAll('.paper-row').length>=2);
    await $('#paperReview').click();await done();
    const external=$('#paperDialog article[data-label]').last();
    await external.locator('.manual-checks summary').click();await external.locator('[type=checkbox]').first().check();
    assert.equal(await external.locator('[data-locate]').count(),0);
    const findings=card.locator('.paper-finding-group[data-issue-key*="small-text"]').first();
    await findings.locator('..').evaluate(n=>{n.open=true;});await findings.locator('summary').click();
    const jump=card.locator('[data-locate]').first();await jump.waitFor();await jump.click();
    await $('#paperReturn').waitFor();assert(await $('#paperDialog').isHidden());await shot('located');
    await $('#paperReturn').click();await done();
    const refreshed=await download($('#paperReport'));
    assert.equal(refreshed.figures.at(-1).review.manual.confirmed,1);
    assert(await card.locator('.paper-finding-group[open]').count()>0);
    assert.equal(refreshed.overview.manual.confirmed,1);
    const previewFix=card.locator('[data-fix="small-text"]').first();
    await previewFix.click();await $('#paperReturn').waitFor();
    const keep=$('#qualityWorkspace').getByRole('button',{name:'保留修改',exact:true});
    await keep.waitFor();await shot('fix');await keep.click();await keep.waitFor({state:'hidden'});
    await $('#paperReturn').click();await done();
    const fixed=await download($('#paperReport'));
    assert.equal(fixed.figures.at(-1).review.manual.confirmed,1);
    assert.notEqual(fixed.figures[0].proof.sha256,refreshed.figures[0].proof.sha256);
    await close();await $('#openQualityWorkspace').click();await $('#undo').click();
    assert.deepEqual((await H.save(page)).state,before.state);
    await open('openPanelTemplates');await $('#paperTemplate').selectOption('if');await $('#paperReserve').click();
    assert.equal(await $('.paper-mini [data-empty=true]').count(),3);await $('[data-slot="3"]').selectOption('panel-1');
    assert.equal(await $('[data-slot="1"]').inputValue(),'');await shot('reserved');await $('#paperApply').click();
    await $('#paperDialog').waitFor({state:'detached'});const layout=(await H.save(page)).state;
    assert.equal(layout.grid.places['panel-1'].col,3);await $('#undo').click();
    await $('#chartStylePainter').evaluate(n=>n.click());await $('#chartStyleSource').selectOption('panel-0');
    await $('.chart-brush-saved summary').click();await $('#chartBrushName').fill('Style A');
    await $('#chartBrushSave').click();await $('#chartStyleSource').selectOption('style#0');
    await $('#chartBrushThumbs').check();await $('[data-brush-target="panel-1"]').check();
    await page.waitForFunction(()=>[...document.querySelectorAll('.chart-brush-target img')].some(i=>i.naturalWidth>0));
    await shot('brush');await $('.chart-brush-apply').click();await $('#chartStyleDialog').waitFor({state:'detached'});
    assert.equal((await H.save(page)).state.panels['panel-1'].markStyle.pointScale,1.4);
    await $('#undo').click();assert.deepEqual((await H.save(page)).state,before.state);
    assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);
    console.log('PASS shared manual decisions, figure report, return and recheck, reserved slots and reusable chart styles');
  }catch(error){
    await shot('error').catch(()=>{});console.error(error,errors,await $('#paperStatus,#status,.chart-brush footer p').allTextContents());process.exitCode=1;
  }finally{await browser.close();}
})();
