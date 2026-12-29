'use strict';
// Real Chrome, local loopback only. No application state mutation hooks.
const {chromium}=require('playwright'),H=require('./test_studio_carbon_helpers.cjs');
const {assert,path,fs}=H,crypto=require('node:crypto');
const original=JSON.parse(fs.readFileSync(path.join(__dirname,'../demo/first-figure/first-figure.json'),'utf8'));
const [initial,renamed]=fs.readFileSync(0,'utf8').split('\n');
const file={name:'observations.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:Buffer.from(initial,'base64')};
const sha=value=>crypto.createHash('sha256').update(value).digest('hex');
const tables=x=>x.state.order.map(k=>x.project.panels.find(p=>p.id===k).table);
(async()=>{
 const browser=await chromium.launch({headless:true,channel:process.env.STUDIO_TIFF_BROWSER||'chrome'});
 const {page,context,errors,remote}=await H.browserPage(browser,{viewport:{width:1280,height:720}});
 const links=page.locator('#dataLinks'),box=page.locator('#dataLinkDialog'),apply=page.locator('#confirmLinkedUpdate');
 const approve=page.locator('#sourceApprove'),sheet=page.locator('#sourceSheet'),header=page.locator('#sourceHeaderRow');
 const data=async()=>{
  if(!await links.isVisible())await page.locator('#selectionActions [data-selection-action="data-table"]').click();
  await page.locator('#refreshDataSource').waitFor();
 };
 const pick=async source=>{
  const [chooser]=await Promise.all([page.waitForEvent('filechooser'),page.click('#refreshDataSource')]);
  await chooser.setFiles(source);
 };
 try{
  page.setDefaultTimeout(30000);
  await page.goto(H.localUrl(process.argv[2]));await page.waitForFunction(()=>!document.body.inert);
  await page.locator('#language').selectOption('zh-CN');
  // Reusing a continuous declaration on event codes must not render a mean
  // comparison. Exercise the visible correction path without a test-only API.
  let renders=0;
  const countRender=r=>{if(new URL(r.url()).pathname==='/api/render')renders++;};
  page.on('request',countRender);
  await page.locator('#startDiscovery').click();
  const table=['group\tunit\tvalue',...['0','0.0','1','0','1.0','0','1e0','1'].map((x,i)=>
      [i<4?'Control':'Treatment','S'+i,x].join('\t'))].join('\n');
  await page.locator('#discoveryData').fill(table);
  await page.locator('#discoveryRead').click();
  for(const [key,value] of Object.entries({data_level:'raw',design:'independent',outcome_type:'continuous',technical_replicates:'no',nesting:'none'}))await page.locator('#discovery-'+key).selectOption(value);
  await page.locator('#sheetConfirmRoles').click();
  assert(await page.locator('#discovery-unit_confirmed').isChecked());
  await page.locator('#sheetReviewOutcome').waitFor();
  assert.match(await page.locator('#sheetPreview').innerText(),/0\/1/);
  assert.equal(await page.locator('.discovery-card,#sheetPreview .sheet-tiles button').count(),0);
  assert.equal(renders,0);
  await page.locator('#sheetReviewOutcome').click();
  await page.locator('.sheet-required #discovery-outcome_type').waitFor();
  assert.equal(await page.locator('#discovery-outcome_type').inputValue(),'');
  page.off('request',countRender);
  await page.reload();await page.waitForFunction(()=>!document.body.inert);
  console.log('PASS 0/1 events cannot use continuous discovery, no rendering, visible correction action');
  await H.loadProject(page,original);await data();
  await links.click();await page.selectOption('#linkedChartType','1');
  await page.click('#addLinkedChart');await box.waitFor({state:'hidden'});
  const linked=await H.save(page);
  assert.equal(tables(linked).length,2);
  await data();await pick(file);await sheet.waitFor();
  assert.equal(await sheet.inputValue(),'');assert(await approve.isDisabled());
  await sheet.selectOption('Reviewed');await header.fill('2');await header.press('Enter');
  await page.selectOption('#sourceHiddenRows','exclude');
  await page.selectOption('#sourcePadding2','display');
  await approve.click();await apply.waitFor();
  assert.match(await box.innerText(),/observations.xlsx/);assert.equal(await box.locator('.linked-row').count(),2);
  await page.keyboard.press('Escape');await box.waitFor({state:'hidden'});
  assert.deepEqual(tables(await H.save(page)),tables(linked));
  await pick(file);await sheet.selectOption('Reviewed');await header.fill('2');await header.press('Enter');
  await page.selectOption('#sourceHiddenRows','exclude');await page.selectOption('#sourcePadding2','display');
  await approve.click();await apply.click();
  await box.getByText('确认替换',{exact:true}).waitFor({timeout:125000});
  assert.match(await box.innerText(),/变更项/);
  await apply.click();await box.waitFor({state:'hidden'});
  const saved=await H.save(page);
  for(const table of tables(saved)){
   assert.equal(table.source.sha256,sha(file.buffer));
   assert.equal(table.source.rowsSha256,sha(JSON.stringify(table.rows)));
   assert.deepEqual(table.source.choices,{hidden:'exclude',ids:{'2':'display'}});
   assert.equal(table.source.sheet,'Reviewed');assert.equal(table.source.headerRow,2);
   assert.deepEqual(table.source.worksheetRows,Array.from({length:table.rows.length},(_,i)=>i+2));
   assert.deepEqual(table.rows.slice(1,4).map(r=>r[1]),['001','1','NA']);
   assert.equal(table.rows[1][2],'9.72');assert.equal(table.rows.length,25);
   assert.deepEqual(table.original.rows,tables(linked)[0].rows);
   assert.equal(table.previous.count,24);
  }
  await page.click('#undo');assert.deepEqual(tables(await H.save(page)),tables(linked));
  await page.click('#redo');assert.deepEqual(tables(await H.save(page)),tables(saved));
  await H.loadProject(page,saved);await data();await pick(file);
  await page.locator('#sourceWorkbookStatus').getByText(/已读取 24 行/).waitFor();
  assert.equal(await sheet.inputValue(),'Reviewed');assert.equal(await header.inputValue(),'2');
  assert.equal(await page.locator('#sourcePadding2').inputValue(),'display');
  assert.equal(await page.locator('#sourceHiddenRows').inputValue(),'exclude');
  await approve.click();await apply.waitFor();assert.match(await box.innerText(),/文件指纹一致/);
  await page.keyboard.press('Escape');await box.waitFor({state:'hidden'});
  await data();await pick({...file,buffer:Buffer.from(renamed,'base64')});
  await page.locator('#sourcePadding2').waitFor();
  assert.equal(await page.locator('#sourcePadding2').inputValue(),'');
  assert(await approve.isDisabled());
  await page.selectOption('#sourcePadding2','display');await approve.click();
  await page.locator('#sourceColumnDialog').waitFor();
  assert(await page.locator('#sourceMapApply').isDisabled());
  await page.keyboard.press('Escape');await page.locator('#sourceColumnDialog').waitFor({state:'hidden'});
  assert.deepEqual(tables(await H.save(page)),tables(saved));
  console.log('PASS Excel renamed ID needs a fresh padding choice and matching column');
  await page.locator('#language').selectOption('en');await data();
  await pick({name:'revised.tsv',mimeType:'text/tab-separated-values',buffer:Buffer.from(tables(saved)[0].rows.map(row=>row.join('\t')).join('\n').replace('9.72','9.73'))});
  await apply.waitFor();assert.match(await box.innerText(),/9\.72.*9\.73/);
  await page.keyboard.press('Escape');await box.waitFor({state:'hidden'});
  await page.click('#rerunAnalysis');await apply.click();
  await box.getByText('Confirm replacement',{exact:true}).waitFor({timeout:125000});
  assert.match(await box.innerText(),/Analysis records match/);
  await page.keyboard.press('Escape');await box.waitFor({state:'hidden'});
  assert.deepEqual(tables(await H.save(page)),tables(saved));
  await data();
  const originalRows=tables(saved)[0].rows;
  const ordered=originalRows.map((row,i)=>[i?row[2]:'new measurement',row[0],row[1],...row.slice(3),i?'not part of analysis':'Notes']);
  ordered[1][0]='9.74';
  const revised={name:'columns.tsv',mimeType:'text/tab-separated-values',buffer:Buffer.from(ordered.map(row=>row.join('\t')).join('\n'))};
  const mapping=page.locator('#sourceColumnDialog'),confirm=page.locator('#sourceMapApply');
  await pick(revised);await mapping.waitFor();
  assert(await confirm.isDisabled());
  const change=mapping.locator('select[data-field="2"]');
  await change.selectOption('1');assert(await confirm.isDisabled());
  await change.selectOption('0');assert(await confirm.isEnabled());
  await page.keyboard.press('Escape');await mapping.waitFor({state:'hidden'});
  assert.deepEqual(tables(await H.save(page)),tables(saved));
  await data();await pick(revised);await change.selectOption('0');await confirm.click();
  await apply.waitFor();assert.match(await box.innerText(),/Excluded.*Notes/);
  await apply.click();await box.getByText('Confirm replacement',{exact:true}).waitFor({timeout:125000});
  await apply.click();await box.waitFor({state:'hidden'});
  const remapped=await H.save(page);
  for(const tab of tables(remapped)){
   assert.deepEqual(tab.rows[0],originalRows[0]);assert.equal(tab.rows[1][2],'9.74');
   assert.deepEqual(tab.rows.slice(1,4).map(row=>row[1]),['001','1','NA']);
   assert.equal(tab.source.worksheetRows,undefined,'Refreshing from TSV cannot inherit worksheet offsets');
   assert.deepEqual(tab.source.mapping.ignored,['Notes']);assert.equal(tab.source.mapping.indices[2],0);
   assert.equal(tab.source.rowsSha256,sha(JSON.stringify(tab.rows)));
   assert.equal(tab.source.rawRowsSha256,sha(JSON.stringify(ordered)));
  }
  await page.locator('#undo').click();assert.deepEqual(tables(await H.save(page)),tables(saved));
  console.log('PASS reviewed remapping, cancellation, distinct columns, linked replacement, provenance and undo');
  assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);
  console.log('PASS Chrome: workbook review, exact IDs, linked refresh, analysis comparison, undo/redo, saved rule reuse, TSV preview, rerun and cancel.');
 }catch(e){
  console.error(errors,await box.innerText({timeout:500}).catch(()=>''),await page.locator('#status').textContent());
  throw e;
 }finally{await context.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
