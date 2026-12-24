// Run with python scripts/test_studio_workbook.py --browser
'use strict';
const {chromium}=require('playwright'),H=require('./test_studio_carbon_helpers.cjs'),{assert,fs}=H;
const [multiple,single]=JSON.parse(fs.readFileSync(0,'utf8'));
const data=base64=>({name:'private.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:Buffer.from(base64,'base64')});
(async()=>{
 const browser=await chromium.launch({headless:true,channel:process.env.STUDIO_TIFF_BROWSER||'chrome'});
 try{
  const {page,errors,remote}=await H.browserPage(browser),requests=[];
  page.setDefaultTimeout(15000);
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
  const chosen=page.waitForEvent('filechooser');
  await page.locator('.discovery-source button').click();
  await (await chosen).setFiles(data(multiple));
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
  await page.locator('#discoveryData').fill('a,b');
  assert(!(await page.locator('#discoveryFilename').textContent()).includes('private.xlsx'));
  await open(process.argv[3],'en');await file.setInputFiles(data(multiple));
  await status.getByText(/desktop app/).waitFor();
  assert(await run.isDisabled());assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);
  console.log('PASS Chrome: picker before parsing, invalid cover, header change, exact IDs, stale state cleared, single sheet, offline guidance');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
