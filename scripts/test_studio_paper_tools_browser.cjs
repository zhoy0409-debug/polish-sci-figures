'use strict';
const H=require('./test_studio_carbon_helpers.cjs'),{chromium}=require('playwright');
const {assert,path,fs}=H;
const input=process.argv[2],out=process.argv[3],copy=x=>JSON.parse(JSON.stringify(x));
function fixture(){
  const d=copy(require('../demo/first-figure/first-figure.json')),p=d.project.panels[0],s=d.state;
  d.project.id='0123456789abcdefaabc';s.columns=2;
  d.project.panels=['Control','Response','Follow-up','Untouched'].map((name,i)=>({...copy(p),id:'panel-'+i,name}));
  s.order=d.project.panels.map(p=>p.id);
  for(const [i,id]of s.order.entries())s.panels[id]={variant:0,edits:{},label:{text:'ABCD'[i],x:6,y:13,size:10,font:'Arial',color:'#000000',bold:true}};
  d.project.initialState=copy(s);return d;
}
(async()=>{
  const url=/^https?:|^file:/i.test(input)?input:require('node:url').pathToFileURL(path.resolve(input)).href;
  const browser=await chromium.launch({headless:true,channel:process.env.STUDIO_TIFF_BROWSER||'chrome'});
  const {page,context,errors,remote}=await H.browserPage(browser,{viewport:{width:1440,height:900}});
  const shot=async name=>{if(out){fs.mkdirSync(out,{recursive:true});await page.screenshot({path:path.join(out,name+'.png')});}};
  const click=id=>page.locator('#'+id).evaluate(n=>n.click());
  const dialog=page.locator('#paperDialog'),status=()=>page.locator('#paperStatus').innerText();
  const open=async id=>{await click(id);await dialog.waitFor({state:'visible'});};
  const close=async()=>{await page.locator('#paperCancel').click();await dialog.waitFor({state:'detached'});};
  const apply=async()=>{assert(await page.locator('#paperApply').isEnabled(),await status());await page.locator('#paperApply').click();await dialog.waitFor({state:'detached'});};
  const instructions=async command=>{await page.locator('#paperInstructions').fill(command);await page.locator('#paperPreview').click();};
  try{
    page.setDefaultTimeout(25000);await page.goto(url);await page.waitForFunction(()=>!document.body.inert);
    await page.locator('#language').selectOption('zh-CN');
    const d=fixture();d.state.exportSettings={widthMm:48,dpi:300};d.project.initialState=copy(d.state);await H.loadProject(page,d);
    const before=await H.save(page);
    await page.locator('#projectMenu > summary').click();
    await page.locator('#openPanelTemplates').click();await dialog.waitFor({state:'visible'});
    for(const key of ['wb','if','flow','tissue','survival','animal','seq']){
      await page.locator('#paperTemplate').selectOption(key);
      assert.equal(await dialog.locator('.paper-view > svg').count(),1,await status());
    }
    await dialog.locator('[data-slot="0"]').selectOption('panel-2');
    assert.equal(await dialog.locator('[data-slot="2"]').inputValue(),'panel-0');
    await page.locator('#paperBefore').click();assert(await page.locator('#paperApply').isDisabled());
    await page.locator('#paperBefore').click();await shot('template');await apply();
    const rearranged=await H.save(page);assert.equal(rearranged.state.columns,3);
    assert.deepEqual(rearranged.state.order,['panel-2','panel-1','panel-0','panel-3']);
    assert.deepEqual(rearranged.state.panels,before.state.panels);
    await page.locator('#undo').click();assert.deepEqual((await H.save(page)).state,before.state);
    await open('openLocalEdits');
    await instructions('删除结果，字号 9 pt');assert(await page.locator('#paperApply').isDisabled());
    await instructions('保护 B，排成 1 行 4 列');assert(await page.locator('#paperApply').isDisabled());
    await instructions('保护 B 和 D，统一字体 Arial，字号 8 pt，误差棒加粗，Control 蓝色，Treatment 红色');
    // Deliberately fitting four 8 pt charts into 48 mm should warn, never shrink the requested type.
    assert.match(await status(),/文字可能超出图宽/);
    await shot('edits');await apply();
    const edited=await H.save(page);
    for(const i of [1,3])assert.deepEqual(edited.state.panels['panel-'+i],before.state.panels['panel-'+i]);
    for(const i of [0,2]){
      const p=edited.state.panels['panel-'+i];
      assert(Object.keys(p.edits[0]).length>0);
      assert(Object.values(p.markPalette||{}).includes('#2563eb'),JSON.stringify(p.markPalette));
      assert(Object.values(p.markPalette||{}).includes('#dc2626'));
      assert(p.markStyle.errorWidth>1);
    }
    await open('openLocalEdits');
    await page.locator('#paperPaletteSource').selectOption('panel-0');
    await page.locator('#paperPalettePreview').click();await shot('palette');await apply();
    const synced=await H.save(page);
    for(const id of ['panel-1','panel-3']){
      assert.deepEqual(synced.state.panels[id].markPalette,edited.state.panels['panel-0'].markPalette);
      assert.deepEqual(synced.state.panels[id].markStyle,edited.state.panels[id].markStyle);
    }
    assert.deepEqual(synced.project,edited.project);
    await page.locator('#undo').click();assert.deepEqual((await H.save(page)).state,edited.state);
    await page.locator('#undo').click();assert.deepEqual((await H.save(page)).state,before.state);
    const locked=fixture();locked.state.panels['panel-1'].locked=true;locked.project.initialState=copy(locked.state);
    await H.loadProject(page,locked);
    await open('openPanelTemplates');assert(await page.locator('#paperApply').isDisabled());await close();
    await open('openLocalEdits');assert(await dialog.locator('input[data-panel="panel-1"]').isDisabled());await close();
    await page.locator('#language').selectOption('en');
    const reference=await H.save(page);
    await open('openPaperFigures');
    const files=page.locator('#paperFiles');await page.waitForFunction(()=>!document.getElementById('paperFiles').disabled);
    await files.setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('{}')});
    await page.locator('#paperRejected [role=alert]').waitFor();
    assert.match(await page.locator('#paperCount').innerText(),/1 \/ 1/);
    await page.locator('#paperRejected button').click();
    const other=copy(synced);other.project.id='abcd0123456789abcdef';
    await files.setInputFiles({name:'figure-two.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(other))});
    await page.waitForFunction(()=>document.querySelectorAll('.paper-row').length===2);
    await dialog.locator('.paper-row select').last().selectOption('supp');
    assert.match(await page.locator('#paperCount').innerText(),/2 \/ 2.*Main 1.*Supplementary 1/);
    await page.locator('#paperReview').click();
    await page.waitForFunction(()=>!document.getElementById('paperReport').disabled);
    await shot('collection');
    const pending=page.waitForEvent('download');await page.locator('#paperReport').click();
    const record=JSON.parse(fs.readFileSync(await(await pending).path(),'utf8'));
    assert(!record.figures.some(r=>r.error),record.figures.map(r=>r.error));
    assert(record.figures.every(r=>r.proof.ok),JSON.stringify(record.figures.map(r=>r.proof.issues)));
    assert(record.figures.some(r=>r.label==='Fig_S1'));assert(record.comparisons.some(r=>r.kind==='colour'));
    const groups=dialog.locator('.paper-finding-group');
    const findings=record.figures.flatMap(f=>f.issues);
    assert(await groups.count()>0 && await groups.count()<findings.length);
    const counts=await groups.locator('summary').allTextContents();
    assert.equal(counts.reduce((n,text)=>n+Number(text.split(' × ').at(-1)),0),findings.length);
    const group=groups.last();
    await group.locator('..').locator(':scope > summary').click();
    await group.locator('summary').click();await group.locator('li').first().waitFor();
    assert.equal(await group.locator('li').count(),Number(counts.at(-1).split(' × ').at(-1)));
    await group.locator('..').locator(':scope > summary').click();
    const save=dialog.getByRole('button',{name:'Save Fig_S1.svg'});assert(await save.isVisible());
    const pendingSvg=page.waitForEvent('download');await save.click();const file=await pendingSvg;
    assert(fs.readFileSync(await file.path(),'utf8').includes('<svg'));
    await dialog.locator('[data-palette-from="Fig_S1"]').click();
    assert(await dialog.locator('#paperPalettePreview').isVisible());
    await apply();
    const imported=await H.save(page);
    assert.deepEqual(imported.state.panels['panel-1'],reference.state.panels['panel-1']);
    assert.deepEqual(imported.state.panels['panel-2'].markPalette,edited.state.panels['panel-0'].markPalette);
    await page.locator('#undo').click();assert.deepEqual((await H.save(page)).state,reference.state);
    await page.locator('#paperReturn').click();await dialog.waitFor({state:'visible'});
    await page.waitForFunction(()=>!document.getElementById('paperReport').disabled);
    // Review one small secondary figure in both raster formats. The report
    // must be invalidated when changing formats or switching checked figures.
    await dialog.locator('.paper-row input[type=checkbox]').first().uncheck();
    for(const fmt of ['png','tif']){
      await page.locator('#paperFormat').selectOption(fmt);
      assert(await page.locator('#paperExport').isDisabled());assert(await page.locator('#paperReport').isDisabled());
      await page.locator('#paperReview').click();await page.waitForFunction(()=>!document.getElementById('paperReport').disabled);
      const download=page.waitForEvent('download');await page.locator('#paperReport').click();
      const audit=JSON.parse(fs.readFileSync(await(await download).path(),'utf8'));
      assert.equal(audit.format,fmt);assert.equal(audit.figures.length,1);
      const record=audit.figures[0];assert(record.proof?.ok,JSON.stringify(record).slice(0,240));
      assert.equal(record.proof.actual.widthPx,Math.round(48/25.4*300));
      assert(Math.abs(record.proof.actual.dpi-300)<.05);
      const exported=page.waitForEvent('download');await page.locator('#paperExport').click();
      const f=await exported;assert.equal(f.suggestedFilename(),'Fig_S1-300dpi.'+fmt);
      const bytes=fs.readFileSync(await f.path());assert.equal(bytes.length,record.proof.bytes);
      assert.equal(bytes[0],fmt==='png'?137:73);
    }
    await close();assert.deepEqual((await H.save(page)).state,reference.state);
    // A real stored preset must follow names even when the SVG order reverses.
    await H.loadProject(page,edited);
    await click('openLibrary');await page.locator('#libraryDialog').waitFor({state:'visible'});
    await page.locator('#presetName').fill('Reverse order');
    await click('capturePreset');await page.locator('#presetChoice option').filter({hasText:'Reverse order'}).waitFor({state:'attached'});
    await click('closeLibrary');
    const swapped=fixture();swapped.project.id='aaaaaaaaaaaaaa177777';
    const svg=swapped.project.panels[0].variants[0].svg;
    swapped.project.panels[0].variants[0].svg=svg.replace(/Control|Treatment/g,m=>m==='Control'?'Treatment':'Control');
    await H.loadProject(page,swapped);const saved=await H.save(page);
    await click('openLibrary');await page.locator('#libraryDialog').waitFor({state:'visible'});
    await page.locator('#presetChoice').selectOption({label:'Reverse order'});
    await click('pasteCurrent');await click('closeLibrary');
    const inverted=await H.save(page);
    const target=inverted.state.panels['panel-0'].markPalette;
    assert(target,JSON.stringify(inverted.state.panels['panel-0']).slice(0,350));
    for(const [ink,color]of Object.entries(edited.state.panels['panel-0'].markPalette)){
      assert.equal(target[ink],color==='#2563eb'?'#dc2626':'#2563eb');
    }
    assert.deepEqual(inverted.project.panels[0].table,saved.project.panels[0].table);
    await page.locator('#undo').click();assert.deepEqual((await H.save(page)).state,saved.state);
    await open('openPanelTemplates');
    await dialog.locator('#paperTemplateName').fill('My grid');await page.locator('#paperSaveTemplate').click();
    assert.equal(await page.locator('#paperTemplate option:checked').innerText(),'My grid');
    await close();
    await open('openPanelTemplates');await page.locator('#paperTemplate').selectOption({label:'My grid'});await close();
    assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);
    console.log('PASS paper templates, batch scope, locks, undo, local projects, decoded SVG and cross-figure checks');
  }catch(error){
    await shot('failure').catch(()=>{});
    console.error('Paper test failed',errors,await page.locator('#status,#paperStatus').allTextContents(),error);
    process.exitCode=1;
  }finally{await context.close();await browser.close();}
})();
