'use strict';
const {chromium}=require('playwright'),H=require('./test_studio_carbon_helpers.cjs');
const {assert,fs,path}=H,url=H.localUrl(process.argv[2]),out=process.argv[3];
const original=JSON.parse(fs.readFileSync(path.join(__dirname,'../demo/first-figure/first-figure.json'),'utf8'));
const linked=x=>x.state.order.map(k=>x.state.panels[k].dataLink);
const values=x=>x.state.order.map(k=>x.project.panels.find(p=>p.id===k).table.rows[1][2]);
(async()=>{
  const browser=await chromium.launch({headless:true,channel:process.env.STUDIO_TIFF_BROWSER||'chrome'});
  const {page,context,errors,remote}=await H.browserPage(browser,{viewport:{width:1280,height:720}});
  const link=page.locator('#dataLinks'),dialog=page.locator('#dataLinkDialog'),apply=page.locator('#confirmLinkedUpdate');
  const data=async()=>{
    if(!await link.isVisible())await page.locator('#selectionActions [data-selection-action="data-table"]').click();
    await link.waitFor();
  };
  const shot=async name=>{if(out){fs.mkdirSync(out,{recursive:true});await page.screenshot({path:path.join(out,name+'.png')});}};
  try{
    page.setDefaultTimeout(12000);
    await page.goto(url);await page.waitForFunction(()=>!document.body.inert);
    await page.locator('#language').selectOption('zh-CN');
    await H.loadProject(page,original);await data();
    await link.click();await page.selectOption('#linkedChartType','1');
    await page.click('#addLinkedChart');await dialog.waitFor({state:'hidden'});
    const copy=await H.save(page);
    assert.equal(copy.state.order.length,2);
    assert.ok(linked(copy)[0]);assert.equal(new Set(linked(copy)).size,1);
    assert.deepEqual(values(copy),['9.4','9.4']);
    await H.loadProject(page,copy);await data();
    assert(await page.locator('#dataAutoUpdate').isDisabled());
    await page.click('#recomputeData');assert.deepEqual((await H.save(page)).dataDrafts,{});
    const field=page.locator('#editableData input[data-row="1"][data-column="2"]');
    let calls=0;
    await page.route('**/api/render',route=>{
      if(++calls===2)return route.fulfill({status:400,json:{error:'synthetic failed render'}});
      return route.continue();
    });
    await field.fill('9.75');
    await page.waitForTimeout(800);assert.equal(calls,0);
    await page.click('#recomputeData');await apply.waitFor();
    assert.match(await dialog.innerText(),/C01.*9\.4.*9\.75/);
    await shot('linked-review');await apply.click();
    await dialog.getByText(/synthetic failed render/).waitFor({timeout:50000});
    await page.keyboard.press('Escape');
    const failed=await H.save(page);assert.deepEqual(values(failed),values(copy));
    assert.equal(failed.project.panels.length,copy.project.panels.length);
    assert.equal(Object.values(failed.dataDrafts)[0][1][2],'9.75');
    await page.click('#recomputeData');await apply.click();
    await dialog.waitFor({state:'hidden',timeout:65000});
    const good=await H.save(page);assert.deepEqual(values(good),['9.75','9.75']);
    assert.deepEqual(good.state.order.map(k=>good.project.panels.find(p=>p.id===k).variants[good.state.panels[k].variant].name),['estimation_graphic','raincloud']);
    assert.deepEqual(linked(good),linked(copy));assert.deepEqual(good.dataDrafts,{});
    await page.click('#undo');assert.deepEqual(values(await H.save(page)),values(copy));
    await page.click('#redo');assert.deepEqual(values(await H.save(page)),values(good));
    await H.loadProject(page,good);await data();await link.click();
    await dialog.locator('input:not(:disabled)').uncheck();await page.click('#saveDataLinks');
    assert.deepEqual(linked(await H.save(page)),[undefined,undefined]);
    await page.click('#undo');assert.deepEqual(linked(await H.save(page)),linked(copy));
    const locked=JSON.parse(JSON.stringify(good));
    delete locked.history;
    locked.state.panels[locked.state.order[1]].locked=true;
    await H.loadProject(page,locked);await data();
    await field.fill('9.8');await page.click('#recomputeData');
    assert(await apply.isDisabled());assert.match(await dialog.innerText(),/已锁定/);
    await page.keyboard.press('Escape');assert.deepEqual(values(await H.save(page)),values(good));
    assert.deepEqual(remote,[]);assert.deepEqual(errors,[]);
    console.log('Linked charts: create, save/reopen, diff, no automatic writes, failed second render, retry, undo/redo, unlink passed.');
  }catch(e){await shot('error');console.error(errors,await dialog.textContent({timeout:500}).catch(()=>''),await page.locator('#status').textContent());throw e;}
  finally{await context.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
