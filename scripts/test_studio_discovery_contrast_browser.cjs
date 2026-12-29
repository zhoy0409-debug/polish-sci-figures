/* Pass the URL of a fresh local desktop starter. All inputs are synthetic. */
'use strict';
const H=require('./test_studio_carbon_helpers.cjs'),{chromium}=require('playwright');
const {fs,path,assert}=H;
const sample=fs.readFileSync(path.join(H.ROOT,'docs/media/demo-observations.csv'),'utf8').trim().replaceAll('"','').replaceAll(',','\t').split(/\r?\n/);
const source=[sample[0],...sample.slice(1).reverse()].join('\n');
const paired='group\tunit\tvalue\nBefore\tP01\t3\nBefore\tP02\t5\nBefore\tP03\t2\nBefore\tP04\t6\nBefore\tP05\t4\nAfter\tP01\t2\nAfter\tP02\t0\nAfter\tP03\t3\nAfter\tP04\t\nAfter\tP05\t2';
async function run(browser,mode){
 const {page,context,errors,remote}=await H.browserPage(browser,{viewport:{width:1280,height:720},locale:'zh-CN',colorScheme:'light'});
 const q=selector=>page.locator(selector).first(),click=selector=>q(selector).click();
 const read=async text=>{await q('#discoveryData').fill(text);await click('#discoveryRead');await q('#sheetPreview').waitFor();};
 const isPair=mode==='pair',swap=mode==='swapped';
 try{
  await page.goto(H.localUrl(process.argv[2]),{timeout:60000});
  await page.waitForFunction(()=>!document.body.inert);await q('#language').selectOption('zh-CN');
  await click('#startDiscovery');await read(isPair?paired:source);
  for(const [key,value] of Object.entries({data_level:'raw',design:isPair?'paired':'independent',outcome_type:'continuous',technical_replicates:'no',nesting:'none'}))await page.locator('#discovery-'+key).selectOption(value);
  if(isPair){
   assert.match(await q('.pair-totals').innerText(),/4 对完整.*1 对待核对/);
   assert.equal(await q('.pair-table tr:nth-child(3) td:nth-child(3)').innerText(),'0');
   assert.equal(await q('.pair-table tr:nth-child(3) td:nth-child(4)').innerText(),'-5');
   await click('.pair-warning button');assert.match(await q('#sheetSourceRecord').innerText(),/记录 9 .* 10 行/);
   assert.equal(await page.locator('#sheetRecommend').count(),0);
   await click('#sheetSourceRecord button');await read(paired.replace('P04\t\n','P04\t1\n').replaceAll('Before','Placebo').replaceAll('After','Drug'));
   assert.equal(await q('#discovery-design').inputValue(),'');
   await click('#discoveryReuseDesign');
   assert.equal(await q('#discovery-design').inputValue(),'paired');
   await q('#sheetPairBefore').selectOption('Placebo');
   assert.equal(await q('#sheetPairAfter').inputValue(),'Drug');
   assert.match(await q('.pair-totals').innerText(),/Drug − Placebo/);
   assert.match(await q('.pair-totals').innerText(),/5 对完整/);
  }else{
   await q('#discovery-goal').selectOption('effect');
   assert.equal(await q('#discovery-reference_group').inputValue(),'Control');
   if(swap)await click('#sheetPreview .pair-controls button');
  }
  await click('#sheetConfirmRoles');assert(await q('#discovery-unit_confirmed').isChecked());
  const tile='#sheetPreview .sheet-tiles button';
  await q(tile).waitFor({timeout:180000});
  if(isPair){
   await page.getByRole('button',{name:'并排比较',exact:true}).click({timeout:120000});
   assert.equal(await page.locator('.sheet-comparison article').count(),2);
   await click('.sheet-comparison button');
  }else{
   assert.equal(await q(tile).getAttribute('data-chart-id'),'estimation_graphic');
   await click(tile);
  }
  await q('#discoveryApplyPreview:enabled').waitFor({timeout:30000});
  if(!isPair)assert.match(await q('#artboard').textContent(),swap?/Mean difference = -2\.48/:/Mean difference = 2\.48/);
  await click('#discoveryApplyPreview');await q('#figureDiscoveryDialog').waitFor({state:'hidden'});
  const saved=await H.save(page);
  await H.loadProject(page,saved);const reopened=await H.save(page);
  for(const project of [saved,reopened]){
   const id=project.state.order[0],panel=project.project.panels.find(p=>p.id===id);
   const chart=isPair?'compare_paired_lines':'estimation_graphic';
   assert.equal(panel.variants[project.state.panels[id].variant].name,chart);
   assert.equal(panel.variants[panel.initialVariant].name,chart);assert.equal(panel.recipe.studio_view,chart);
   if(isPair){
    assert.deepEqual(panel.discovery.declarations.pair_order,['Placebo','Drug']);
    assert.deepEqual(panel.recipe.pair_labels,['Placebo','Drug']);
    assert.equal(panel.analysis.contrast,'Drug − Placebo');
    assert.match(panel.variants[panel.initialVariant].svg,/>Placebo</);
    assert.match(panel.variants[panel.initialVariant].svg,/>Drug</);
    assert.equal(panel.table.rows[2][2],'0');assert.equal(panel.discovery.sourceRows.length,11);
   }else{
    const order=swap?['Treatment','Control']:['Control','Treatment'];
    assert.deepEqual(panel.recipe.order,order);assert.equal(panel.discovery.declarations.reference_group,order[0]);
    assert.equal(panel.analysis.primary_estimand.ci_method,'Welch-Satterthwaite');
    assert.ok(Math.abs(panel.analysis.primary_estimand.estimate-(swap?-2.475:2.475))<1e-12);
   }
  }
  assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);console.log('PASS discovery preview, apply, save, reopen:',mode);
 }finally{await context.close();}
}
(async()=>{
 const browser=await chromium.launch({headless:true,channel:process.env.STUDIO_TIFF_BROWSER||'chrome'});
 try{for(const mode of ['pair','reversed','swapped'])await run(browser,mode);}
 finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
