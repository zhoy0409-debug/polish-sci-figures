// Run with python scripts/test_studio_workbook.py --browser
'use strict';
const {chromium}=require('playwright'),H=require('./test_studio_carbon_helpers.cjs'),{assert,fs}=H;
const [multiple,single,missing,cached,followup]=JSON.parse(fs.readFileSync(0,'utf8'));
const data=base64=>({name:'private.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:Buffer.from(base64,'base64')});
(async()=>{
 const browser=await chromium.launch({headless:true,channel:process.env.STUDIO_TIFF_BROWSER||'chrome'});
 try{
  const {page,errors,remote}=await H.browserPage(browser),requests=[];
  page.setDefaultTimeout(30000);
  page.on('pageerror',err=>console.error('Studio page error',err.message));
  page.on('request',request=>{
   if(request.url().endsWith('/api/import-table')){
    const {data,...args}=request.postDataJSON();requests.push(args);
   }
  });
  async function open(url,language){
   await page.goto(url);
   await page.locator('#language').selectOption(language);
   if(await page.locator('#startDiscovery').isVisible())await page.locator('#startDiscovery').click();
   else{await page.locator('[data-tab="explore"]').click();await page.locator('#openDiscovery').click();}
  }
  const file=page.locator('#discoveryFile'),sheet=page.locator('#discoverySheet'),header=page.locator('#discoveryHeaderRow');
  const status=page.locator('#discoveryWorkbookStatus'),sample=page.locator('.discovery-sample'),run=page.locator('#discoveryRun');
  await open(process.argv[2],'zh-CN');
  const [chosen]=await Promise.all([page.waitForEvent('filechooser'),page.locator('.discovery-source button').click()]);
  await chosen.setFiles(data(multiple));
  assert.equal(await page.locator('#discoveryFilename').textContent(),'private.xlsx');
  await sheet.waitFor();assert.deepEqual(requests,[{action:'sheets'}]);assert.equal(await sheet.inputValue(),'');
  await sheet.selectOption('Instructions');await status.getByText(/没有数据/).waitFor();assert(await run.isDisabled());
  await sheet.selectOption('实验数据');await status.getByText(/列名/).waitFor();
  assert(await run.isDisabled());assert((await sample.textContent()).includes('group'));
  await header.fill('2');await header.press('Enter');await status.getByText(/已读取 6 行/).waitFor();
  assert.deepEqual(await sample.locator('tr td:first-of-type').allTextContents(),['001','1','NA','002']);
  assert.deepEqual(requests.at(-1),{action:'inspect',sheet:'实验数据',headerRow:2});
  assert(await run.isEnabled());assert(await sample.evaluate(n=>n.closest('.discovery-inputs').scrollWidth<=n.closest('.discovery-inputs').clientWidth+1));
  await sheet.selectOption('Instructions');await status.getByText(/没有数据/).waitFor();
  assert(await run.isDisabled());assert.equal(await header.inputValue(),'1');assert(!(await sample.textContent()).includes('001'));
  await file.setInputFiles(data(single));await status.getByText(/已读取 6 行/).waitFor();
  assert.equal(await sheet.inputValue(),'Sheet');assert(await run.isEnabled());
  const hidden=page.locator('#discoveryHiddenRows'),padding=page.locator('#discoveryPadding1');
  const formula=page.locator('#discoveryFormulaValues'),review=page.locator('#discoveryWorkbookReview');
  await file.setInputFiles(data(missing));await review.getByText(/没有可用的计算结果/).waitFor();
  assert(await run.isDisabled());assert((await review.innerText()).includes('C3'));
  assert((await review.innerText()).includes('C4'));assert(!(await review.innerText()).includes('2+3'));
  await hidden.selectOption('exclude');await formula.waitFor();
  assert(await run.isDisabled());assert((await review.innerText()).includes('原值 1 条、显示值 0 条'));
  await padding.selectOption('display');await formula.waitFor();
  assert(await run.isDisabled());
  await formula.selectOption('cached');await status.getByText(/已读取 3 行/).waitFor();
  assert(await run.isEnabled());
  assert.deepEqual(await sample.locator('tr td:first-of-type').allTextContents(),['001','1','NA']);
  assert.deepEqual(await sample.locator('tr td:last-of-type').allTextContents(),['1','77','4']);
  assert.deepEqual(await sample.locator('tr th:first-child').allTextContents(),['1','2','4','5']);
  assert(await review.evaluate(n=>n.scrollWidth<=n.clientWidth+1));
  await file.setInputFiles(data(cached));await hidden.waitFor();
  assert(await run.isDisabled());assert.equal(await hidden.inputValue(),'');assert.equal(await padding.inputValue(),'');
  await hidden.selectOption('include');await padding.selectOption('raw');
  await formula.selectOption('cached');await status.getByText(/已读取 4 行/).waitFor();
  assert.deepEqual(await sample.locator('tr td:first-of-type').allTextContents(),['1','001','1','NA']);
  assert((await sample.innerText()).includes('隐藏'));
  await header.fill('0');await header.press('Enter');await status.getByText(/请输入/).waitFor();
  assert(await run.isDisabled());assert.equal(await review.textContent(),'');
  await page.locator('#discoveryData').fill('a,b');
  assert(!(await page.locator('#discoveryFilename').textContent()).includes('private.xlsx'));
  await file.setInputFiles(data(followup));await sheet.selectOption('初诊');
  await page.locator('#sheetSuggestPaired').click();
  const design=page.locator('#discovery-design'),unit=page.locator('#discovery-measurement_unit');
  assert.equal(await design.inputValue(),'paired');
  await page.locator('#discoveryBackground summary').click();await unit.fill('g/L');
  await sheet.selectOption('随访');await header.fill('3');await header.press('Enter');
  await hidden.selectOption('exclude');await status.getByText(/已读取 8 行/).waitFor();
  assert.equal(await design.inputValue(),'');assert.equal(await unit.inputValue(),'');
  await page.locator('#discoveryReuseDesign').click();
  assert.equal(await design.inputValue(),'paired');assert.equal(await unit.inputValue(),'g/L');
  assert.equal(await page.locator('#discovery-unit_confirmed').isChecked(),false);
  const locate=page.locator('#sheetLocateRecord');
  assert.equal(await locate.innerText(),'定位到 随访!C11');
  await locate.click();
  const source=page.locator('#sheetSourceRecord');
  assert.match(await source.innerText(),/随访!C11/);
  assert.equal(await source.locator('td.pair-cell-target').innerText(),'空白');
  assert.equal(await source.locator('tr:last-child th').innerText(),'11');
  await page.locator('.pair-table [data-column="第8周"]').selectOption('before');
  assert.match(await page.locator('.pair-totals').innerText(),/基线 − 第8周/);
  assert.equal(await locate.innerText(),'定位到 随访!C11');
  await page.locator('#sheetToggleRaw').click();
  assert.equal(await page.locator('#sheetPreview [data-column="第8周"]').inputValue(),'before');
  await page.locator('#sheetToggleRaw').click();
  await open(process.argv[2],'en');await file.setInputFiles(data(missing));
  await review.getByText(/no cached result/).waitFor();assert((await review.innerText()).includes('hidden rows'));
  assert(await run.isDisabled());assert(await review.evaluate(n=>n.scrollWidth<=n.clientWidth+1));
  await open(process.argv[3],'en');await file.setInputFiles(data(multiple));
  await status.getByText(/desktop app/).waitFor();
  assert(await run.isDisabled());assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);
  console.log('PASS Chrome: picker before parsing, invalid cover, header change, exact IDs, hidden rows, cached and missing formulas, duplicates, stale state cleared, single sheet, bilingual and offline guidance');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
