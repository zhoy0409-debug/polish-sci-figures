'use strict';
const H=require('./test_studio_carbon_helpers.cjs'),{chromium}=require('playwright');
const {assert,fs,path}=H,{pathToFileURL}=require('node:url');
const folder=path.resolve(process.argv[3]||'.cache/inspector-check');
fs.mkdirSync(folder,{recursive:true});
(async()=>{
 const browser=await chromium.launch(process.env.STUDIO_TIFF_BROWSER==='chromium'?{headless:true}:{channel:'chrome',headless:true});
 const {page:p,errors,remote}=await H.browserPage(browser,{viewport:{width:1280,height:720},locale:'zh-CN',colorScheme:'light'});
 const $=s=>p.locator(s).first(),click=async s=>$(s).click();
 const shot=async name=>{await p.waitForTimeout(200);await p.screenshot({path:path.join(folder,name+'.png')})};
 try{
 p.setDefaultTimeout(14000);
 await p.goto(process.argv[2].startsWith('http')?process.argv[2]:pathToFileURL(path.resolve(process.argv[2])).href,{timeout:60000});
 await p.waitForFunction(()=>!document.body.inert);await $('#language').selectOption('zh-CN');
 await click('#startExample');await $('#selectionActions').waitFor();await shot('editor');
 const dot='#artboard g[id$="-g0-points"] use:nth-of-type(5)';
 await $(dot).click();await shot('point');await $('#focusSource').waitFor();
 assert.match(await $('#focusInspector').innerText(),/C05/);
 assert.match(await $('#focusInspector').innerText(),/数据记录 5/);
 const search=async q=>{await click('#commandSearch');await $('#commandQuery').fill(q);await p.keyboard.press('Enter');};
 await search('显示样本量');
 await $('#focusInspector .focus-count-note').waitFor();
 assert.match(await $('.focus-count-note').innerText(),/24/);
 assert.equal(await p.locator('#focusInspector .focus-pair i').count(),2);
 await shot('counts');
 await search('改颜色');await p.waitForFunction(()=>document.activeElement?.id==='focus-hex');
 for(const [query,field] of [['改点颜色','focus-hex'],['调大散点','focus-value-pointScale']]){
   await click('#commandSearch');await $('#commandQuery').fill(query);await p.keyboard.press('Enter');
   await p.waitForFunction(id=>document.activeElement?.id===id,field);
 }
 await click('#focusInspector [data-view=data]');
 assert.match(await $('.focus-details').innerText(),/C05[\s\S]*11\.2/);
 await click('#focusInspector [data-view=result]');
 const result=await $('.focus-details').innerText();
 assert.match(result,/2\.475/);assert.match(result,/Welch-Satterthwaite/);
 assert.equal(result.match(/n = 12/g)?.length,2);await shot('estimate');
 await click('#focusInspector [data-view=style]');
 const initial=await H.save(p);await click('#focusInspector .focus-swatches button:nth-child(3)');
 await p.waitForFunction(()=>document.querySelector('#focusInspector .focus-swatches button')?.title.toLowerCase()==='#008974');
 const changed=await H.save(p);
 assert.deepEqual(changed.project.panels[0].analysis,initial.project.panels[0].analysis);
 assert.notDeepEqual(changed.state,initial.state);
 await click('#undo');
 assert.deepEqual((await H.save(p)).state,initial.state);
 await $(dot).click();
 await click('#focusInspector [data-scope=panel]');
 await p.waitForFunction(()=>document.querySelector('#focusInspector [data-scope=panel]')?.getAttribute('aria-pressed')==='true');
 await $('#focus-pointScale').press('ArrowRight');
 await p.waitForTimeout(200);const sized=await H.save(p);
 assert(sized.state.panels['panel-0'].markStyle.pointScale>1);
 await click('#focusSource');await $('#editableData input[data-row="5"]').waitFor();await shot('source');
 await click('#drawerBack');await click('#commandSearch');
 for(const [id,word] of [['marks','把点变大'],['axes','统一Y轴'],['chart-variants','散点'],['stat-annotation','统计星号'],['chart-variants','换图表类型'],['chart-variants','用同一份数据换图'],['stat-annotation','加显著性星号'],['stat-annotation','显著性横线'],['stat-annotation','P 值保留三位'],['layout','拼成两排'],['print-figure','把图存成PDF'],['data-table','原数据在哪'],['history-undo','恢复上一步'],['panel-label','加ABC'],['annotations','如何画虚线'],['focus-canvas','只看画布']]){
   await $('#commandQuery').fill(word);
   assert.equal(await $('#commandDialog button[id^=command-]').getAttribute('id'),'command-'+id,word);
 }
 await $('#commandQuery').fill('');await p.keyboard.press('Escape');
 const beforePreview=await H.save(p);
 await search('换图表类型');
 const tiles=p.locator('#candidates .view-tile');
 assert.equal(await tiles.count(),5);
 for(const tile of await tiles.all()){
   const box=await tile.boundingBox();assert(box.y>0&&box.y+box.height<=720);
   assert.equal(await tile.locator('svg').count(),1);
 }
 const originalChart=await $('#artboard').innerText();
 const boxPlot=$('#candidates [data-view="box_raw_points"]');
 await boxPlot.hover();await p.waitForTimeout(150);
 assert.equal(await $('#artboard').innerText(),originalChart);
 assert.equal(await $('#literaturePreviewDialog').isVisible(),false);
 await boxPlot.click();await $('#applyLiteraturePreview:enabled').waitFor();
 assert.match(await $('#literaturePreviewTitle').innerText(),/箱线图/);
 await click('#closeLiteraturePreview');
 assert.deepEqual((await H.save(p)).state,beforePreview.state);
 await click('#drawerBack');
 for(const term of ['换成箱型图','把散点改成箱线图']){
   await search(term);await $('#applyLiteraturePreview:enabled').waitFor();
   assert.match(await $('#literaturePreviewTitle').innerText(),/箱线图/);
   await click('#closeLiteraturePreview');
 }
 for(const q of ['改成 85 mm','width 8.5 cm','单栏85mm']){
   await search(q);await $('#imageExportDialog').waitFor();
   assert.equal(Number(await $('#imageExportWidth').inputValue()),85);
   await p.keyboard.press('Escape');
 }
 await search('双栏 183 mm');await $('#imageExportDialog').waitFor();
 assert.equal(Number(await $('#imageExportWidth').inputValue()),183);
 await p.keyboard.press('Escape');
 await click('#commandSearch');await $('#commandQuery').fill('比例尺 85 mm');
 assert.equal(await p.locator('#command-preview-width').count(),0);
 await $('#commandQuery').fill('宽度 3000 mm');
 assert.equal(await p.locator('#command-preview-width').count(),0);
 await $('#commandQuery').fill('');await p.keyboard.press('Escape');
 await search('改成箱线图');
 await $('#applyLiteraturePreview:enabled').waitFor();
 assert.match(await $('#literaturePreviewTitle').innerText(),/箱线图/);
 assert((await $('#literaturePreviewDialog').boundingBox()).width>200);
 assert(await p.evaluate(()=>document.body.classList.contains('chart-preview-open')));
 await shot('box');
 await click('.same-data-choices [data-view="raincloud"]');
 await $('#applyLiteraturePreview:enabled').waitFor();
 assert.match(await $('#literaturePreviewTitle').innerText(),/雨云图/);
 await click('#closeLiteraturePreview');
 await p.waitForFunction(()=>!document.body.classList.contains('chart-preview-open'));
 assert.deepEqual((await H.save(p)).state,beforePreview.state);
 await search('box plot');await click('#applyLiteraturePreview:enabled');
 await $('#literaturePreviewDialog').waitFor({state:'hidden'});
 await p.waitForFunction(()=>!document.body.classList.contains('chart-preview-open'));
 const applied=await H.save(p);
 assert.deepEqual(applied.project.panels[0].analysis,beforePreview.project.panels[0].analysis);
 assert.deepEqual(applied.project.panels[0].table,beforePreview.project.panels[0].table);
 assert.equal(applied.project.panels[0].variants[applied.state.panels['panel-0'].variant].name,'box_raw_points');
 await click('#undo');
 assert.deepEqual((await H.save(p)).state,beforePreview.state);
 await H.newProject(p,'Research');await click('#researchStart');
 await $('#researchNumber').fill('2');await $('#researchResults').fill('图2A 显示两组的原始读数。图2B 展示均值差及其 95% 置信区间。图3A 显示另一项指标。');
 await click('#researchSuggest');await shot('proposal');await click('#researchApply');await click('#researchClose');
 const plan=(await H.save(p)).state.researchPlan;
 assert.deepEqual(plan.rows.map(x=>x.reference),['A','B']);assert(plan.rows.every(r=>!r.revision));
 await H.newProject(p,'Table');await click('#startDiscovery');
 await $('#discoveryData').fill(fs.readFileSync(path.join(H.ROOT,'docs/media/demo-observations.csv'),'utf8').replaceAll('"','').replaceAll(',','\t'));
 await click('#discoveryRead');await shot('table');await $('#sheetPreview').waitFor();
 assert.match(await $('#sheetPreview').innerText(),/24/);
 await $('#discovery-data_level').selectOption('raw');
 for(const key of ['design','outcome_type','technical_replicates','nesting'])assert(await $('#discovery-'+key).isVisible());
 assert.equal(await p.locator('#sheetPreview .sheet-options').count(),0);
 assert.equal(await $('#discovery-data_level').inputValue(),'raw');
 await shot('design');await click('#sheetPreview .sheet-preview-header button');
 assert.equal(await p.locator('#sheetPreview').count(),0);
 assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);
 console.log('Chart selection, original rows, styling, undo, commands, panel planning and intake passed.');
 }catch(e){console.log(errors.slice(-3));await shot('failure');throw e}
 finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
