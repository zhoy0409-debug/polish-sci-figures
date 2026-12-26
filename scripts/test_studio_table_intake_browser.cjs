'use strict';
const {chromium}=require('playwright'),H=require('./test_studio_carbon_helpers.cjs');
const {assert,fs,path}=H,crypto=require('node:crypto');
const demo=JSON.parse(fs.readFileSync(path.join(__dirname,'../demo/first-figure/first-figure.json'),'utf8'));
const books=fs.readFileSync(0,'utf8').trim().split('\n').map(base64=>({
 name:'measurements.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:Buffer.from(base64,'base64')
}));
const hash=value=>crypto.createHash('sha256').update(value).digest('hex');
const panels=payload=>payload.state.order.map(id=>payload.project.panels.find(p=>p.id===id));
const values=payload=>panels(payload).map(p=>p.table.rows[1][2]);
function sourceFixture(){
 const p=structuredClone(demo),first=p.project.panels[0];
 p.state.columns=3;
 for(let i=0;i<3;i++){
  const id='panel-'+i,sheet=i===2?'Beta':'Alpha',asset=i?structuredClone(first):first;
  asset.id=id;asset.name=sheet+' '+i;
  asset.table.source={kind:'xlsx',name:books[0].name,sheet,headerRow:1,choices:{},sha256:hash(books[0].buffer),rowsSha256:hash(JSON.stringify(asset.table.rows))};
  if(i){p.project.panels.push(asset);p.state.order.push(id);}
  p.state.panels[id]={variant:0,edits:{},...(i===2?{}:{dataLink:'table-abc'})};
 }
 p.project.initialState=structuredClone(p.state);
 return p;
}
(async()=>{
 const browser=await chromium.launch({headless:true,channel:process.env.STUDIO_TIFF_BROWSER||'chrome'});
 const {page:p,errors,remote}=await H.browserPage(browser,{viewport:{width:1280,height:720}});
 const click=id=>p.click('#'+id),wait=id=>p.locator('#'+id).waitFor();
 const paste=async(text,selector='#viewport')=>p.locator(selector).evaluate((node,text)=>{
  document.activeElement.blur();const data=new DataTransfer();data.setData('text/plain',text);
  return node.dispatchEvent(new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData:data}));
 },text);
 const choose=async(button,file)=>{
  const [chooser]=await Promise.all([p.waitForEvent('filechooser'),button()]);
  await chooser.setFiles(file);
 };
 const openBook=async file=>{
  await click('dataRelations');await wait('dataRelationsDialog');
  assert.equal(await p.locator('[data-source-chart]').count(),3);
  await choose(()=>p.click('[data-workbook-refresh]'),file);
  for(const sheet of ['Alpha','Beta']){
   await p.waitForFunction(s=>document.querySelector('#sourceSheet')?.value===s&&!document.querySelector('#sourceApprove')?.disabled,sheet);
   await click('sourceApprove');
  }
  await wait('confirmLinkedUpdate');
 };
 const update=async()=>{
  await click('confirmLinkedUpdate');
  await p.getByText('确认替换',{exact:true}).waitFor({timeout:120000});
  await click('confirmLinkedUpdate');
  await p.locator('#dataLinkDialog').waitFor({state:'hidden'});
 };
 try{
  p.setDefaultTimeout(30000);
  await p.goto(H.localUrl(process.argv[2]));await p.waitForFunction(()=>!document.body.inert);
  await p.locator('#language').selectOption('zh-CN');await H.dismiss(p);
  await H.newProject(p,'Tables');
  assert.match(await p.getAttribute('#imageFile','accept'),/\.xlsx/);
  assert.match(await p.getAttribute('#dataFile','accept'),/\.xlsx/);
  assert(await paste('a\tb\n1\t2','#projectTitle')===false);
  await wait('tableIntentDialog');await p.keyboard.press('Escape');
  // Native dialog close events remove the old picker after the key event.
  await p.locator('#tableIntentDialog').waitFor({state:'detached'});
  assert(await paste('group\tunit\tvalue\nA\t1\t3','#dataPasteText'));
  assert.equal(await p.locator('#tableIntentDialog').count(),0);
  await p.locator('#viewport').evaluate((node,base64)=>{
   const transfer=new DataTransfer(),f=new File([Uint8Array.from(atob(base64),c=>c.charCodeAt(0))],'measurements.xlsx',{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
   transfer.items.add(f);
   const rect=node.getBoundingClientRect();
   for(const event of ['dragover','drop'])node.dispatchEvent(new DragEvent(event,{dataTransfer:transfer,bubbles:true,cancelable:true,clientX:rect.x+40,clientY:rect.y+40}));
  },books[0].buffer.toString('base64'));
  await wait('sourceSheet');await p.selectOption('#sourceSheet','Alpha');await click('sourceApprove');
  await wait('tableCreate');await click('tableCreate');await wait('discoveryRun');
  assert.match(await p.innerText('#discoveryFilename'),/measurements.xlsx/);
  console.log('PASS worksheet drop, worksheet selection, chart creation handoff, paste cancel and text field exclusion');
  await p.reload();await p.waitForFunction(()=>!document.body.inert);await H.dismiss(p);
  await paste('group\tvalue\nTreatment\t7');await click('tablePasteText');await p.locator('#artboard').getByText(/Treatment/).first().waitFor();
  await H.loadProject(p,sourceFixture());
  await p.click('#projectMenu summary');await click('openDataRelations');await wait('dataRelationsDialog');
  await p.click('[data-source-chart="panel-0"]');
  await p.locator('#dataRelationsDialog').waitFor({state:'detached'});
  await wait('dataTracePick');
  await p.click('[data-trace-index="4"]');
  assert.equal(await p.locator('#artboard [data-trace-active="current"]').count(),1);
  assert.equal(await p.locator('#artboard [data-trace-active="related"]').count(),1);
  assert.equal(await p.locator('svg[data-panel="panel-2"] [data-trace-active]').count(),0);
  await p.click('#traceResults summary');await p.locator('#traceResults td').first().waitFor();assert.match(await p.innerText('#traceResults'),/C04/);
  await click('dataTraceClear');
  await p.keyboard.press('Control+k');await p.fill('#commandQuery','图表与数据定位');await p.keyboard.press('Enter');
  await p.locator('#dataTracePick[aria-pressed="true"]').waitFor();
  const chart=p.locator('svg[data-panel="panel-0"]');
  await chart.locator('g[id$="g1-mean"] use').first().click({force:true});
  assert.match(await p.innerText('#traceStatus'),/12 行/);
  await p.click('#traceResults summary');
  await p.locator('#traceResults td').first().waitFor();assert.equal(await p.locator('#traceResults tr').count(),13);
  await click('dataTraceClear');
  await chart.locator('g[id$="g1-points"] use').nth(11).click({force:true,modifiers:['Alt']});
  assert.equal(await p.locator('tr[data-trace-row] [data-trace-index="24"]').count(),1);
  await click('dataTraceClear');await click('dataRelations');
  console.log('PASS row to chart, same-source highlighting, aggregate membership and Alt-click across pages');
  await p.click('[data-source-chart="panel-2"]');
  // The previous sheet's toolbar stays visible until the picker resolves.
  await p.locator('#dataRelationsDialog').waitFor({state:'detached'});
  await p.locator('#dataSourceSummary').filter({hasText:'Beta'}).waitFor({state:'attached'});
  assert.match(await p.innerText('#dataSourceSummary'),/Beta/);
  await choose(H.openImport.bind(null,p),books[0]);await wait('sourceSheet');await p.keyboard.press('Escape');
  await p.locator('#sourceWorkbookDialog').waitFor({state:'detached'});
  const source=panels(sourceFixture())[0].table.rows.map(row=>row.join('\t')).join('\r\n');
  const csv={name:'replacement.csv',mimeType:'text/csv',buffer:Buffer.from(source.replaceAll('\t',','))};
  await choose(H.openImport.bind(null,p),csv);await wait('fileDataDestination');
  await p.selectOption('#fileDataDestination','panel-0');await click('fileDataReview');
  await wait('confirmLinkedUpdate');
  assert.equal(await p.locator('#dataLinkDialog .linked-row').count(),2);
  await p.keyboard.press('Escape');await p.locator('#dataLinkDialog').waitFor({state:'detached'});
  await paste(source);await wait('tableIntentDialog');await p.selectOption('#tableTarget','panel-0');
  assert.match(await p.innerText('#tableRefresh'),/2/);await click('tableRefresh');await wait('confirmLinkedUpdate');
  assert.equal(await p.locator('#dataLinkDialog .linked-row').count(),2);
  await p.keyboard.press('Escape');
  await p.locator('#dataLinkDialog').waitFor({state:'detached'});
  console.log('PASS file picker, paste as text, source navigation and explicit link review');
  await click('dataRelations');await wait('dataRelationsDialog');
  await choose(()=>p.click('[data-workbook-refresh]'),books[1]);
  await click('sourceApprove');
  await p.waitForFunction(()=>document.querySelector('#sourceSheet')?.value==='Beta');
  await p.keyboard.press('Escape');await p.locator('#sourceWorkbookDialog').waitFor({state:'detached'});
  assert.deepEqual(values(await H.save(p)),['9.4','9.4','9.4']);
  await openBook(books[1]);
  assert.equal(await p.locator('#dataLinkDialog .linked-row').count(),2);
  assert.equal(await p.locator('#dataLinkDialog .source-unchanged').count(),1);
  await update();
  const saved=await H.save(p);
  assert.deepEqual(values(saved),['9.7','9.7','9.4']);
  assert.equal(panels(saved)[0].table.source.sha256,hash(books[1].buffer));
  assert.equal(panels(saved)[2].table.source.sha256,hash(books[0].buffer));
  await click('undo');assert.deepEqual(values(await H.save(p)),['9.4','9.4','9.4']);
  await click('redo');assert.deepEqual(values(await H.save(p)),values(saved));
  console.log('PASS per-sheet change detection, linked rerun, single undo and redo');
  await openBook(books[2]);assert.equal(await p.locator('#dataLinkDialog .linked-row').count(),3);
  await update();const result=await H.save(p);
  assert.deepEqual(values(result),['9.8','9.8','9.6']);
  assert.deepEqual(panels(result).map(a=>a.table.source.sheet),['Alpha','Alpha','Beta']);
  await click('undo');assert.deepEqual(values(await H.save(p)),values(saved));
  console.log('PASS atomic multi-sheet refresh and preservation of independent table rows');
  const expanded=sourceFixture();
  for(const i of [0,1]){
   expanded.project.panels[i]=structuredClone(panels(saved)[i]);expanded.project.panels[i].id='panel-'+i;
  }
  expanded.project.panels[2].table.source.sha256=hash(books[1].buffer);
  await H.loadProject(p,expanded);await p.click('#projectMenu summary');await click('openDataRelations');
  const include=p.locator('[data-join-source="panel-2"]'),run=p.locator('[data-workbook-refresh]').first();
  assert(!await include.isChecked());assert.match(await run.innerText(),/\(2\)/);
  await include.check();assert.match(await run.innerText(),/\(3\)/);
  await choose(()=>run.click(),books[2]);
  for(const sheet of ['Alpha','Beta']){
   await p.waitForFunction(s=>document.querySelector('#sourceSheet')?.value===s&&!document.querySelector('#sourceApprove')?.disabled,sheet);
   await click('sourceApprove');
  }
  await wait('confirmLinkedUpdate');assert.equal(await p.locator('#dataLinkDialog .linked-row').count(),3);
  await p.keyboard.press('Escape');await p.locator('#dataLinkDialog').waitFor({state:'detached'});
  assert.deepEqual(values(await H.save(p)),values(expanded));
  console.log('PASS new charts from a confirmed workbook revision require explicit inclusion and support cancellation');
  assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);
 }catch(e){
  console.error('Inspection',await p.evaluate(()=>[document.querySelector('#status')?.innerText,...[...document.querySelectorAll('dialog[open]')].map(d=>[d.id,d.innerText.slice(-280)])]),errors);
  throw e;
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
