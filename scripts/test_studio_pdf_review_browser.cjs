'use strict';
const {chromium}=require('playwright');
const H=require('./test_studio_carbon_helpers.cjs');
const {fs,path,assert}=H;

// One text object below the threshold, one crossing the edge of the page.
function fixture(){
  const body='BT /F1 6 Tf 15 20 Td (PrivateSmall) Tj ET\nBT /F1 10 Tf 98 60 Td (Edge) Tj ET\n';
  const objects=[
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 100 100] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Length '+body.length+' >>\nstream\n'+body+'endstream'
  ];
  let data='%PDF-1.4\n',xref='xref\n0 6\n0000000000 65535 f \n';
  objects.forEach((obj,i)=>{
    xref+=String(data.length).padStart(10,'0')+' 00000 n \n';
    data+=(i+1)+' 0 obj\n'+obj+'\nendobj\n';
  });
  return Buffer.from(data+xref+'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+data.length+'\n%%EOF\n');
}

(async()=>{
  const [,,url,output]=process.argv;
  assert(url&&output);fs.mkdirSync(output,{recursive:true});
  const browser=await chromium.launch({channel:process.env.STUDIO_TIFF_BROWSER||'chrome',headless:true});
  try{
    const {page,errors,remote}=await H.browserPage(browser,{viewport:{width:1280,height:800}});
    page.setDefaultTimeout(30000);
    await page.goto(H.localUrl(url));
    await page.waitForFunction(()=>!document.body.inert&&document.querySelector('#artboard svg'));
    await H.loadProject(page,JSON.parse(fs.readFileSync(path.join(H.ROOT,'demo/first-figure/first-figure.json'),'utf8')));
    const before=await H.save(page);
    await page.locator('#language').selectOption('zh-CN');
    await page.locator('#openQualityWorkspace').click();
    const box=page.locator('#qualityPdf');
    await box.locator('summary').click();
    const [picker]=await Promise.all([page.waitForEvent('filechooser'),box.getByRole('button',{name:'选择 PDF 检查'}).click()]);
    await picker.setFiles({name:'result.pdf',mimeType:'application/pdf',buffer:fixture()});
    await box.getByText(/字号偏小/).waitFor();
    assert.match(await box.innerText(),/超出页面/);
    assert.match(await box.innerText(),/6 pt/);
    await box.getByRole('button',{name:/查看标记/}).click();
    const viewer=page.locator('#pdfFindingViewer');
    await viewer.locator('img').waitFor();
    await viewer.getByRole('button',{name:'放大查看'}).click();
    await viewer.getByRole('button',{name:'下一处'}).click();
    assert.match(await viewer.innerText(),/2 \/ 2/);
    await viewer.getByRole('button',{name:'关闭'}).click();
    await box.scrollIntoViewIfNeeded();
    await page.screenshot({path:path.join(output,'review.png')});
    await page.locator('#qualityAdvanced summary').click();
    const threshold=page.locator('#qualityAdvanced input').first(),again=box.locator('#qualityPdfRecheck');
    const status=box.locator('#qualityPdfStatus'),pages=box.locator('#qualityPdfPages');
    await threshold.fill('');
    assert(await again.isDisabled());
    await threshold.fill('5');
    assert(await again.isVisible());
    assert.equal(await pages.innerText(),'');
    assert.equal(await box.getByRole('button',{name:'保存 PDF 检查报告'}).count(),0);
    await again.click();
    await status.getByText(/5 pt · 1 处待复核/).waitFor();
    assert(!/字号偏小/.test(await pages.innerText()));
    await threshold.fill('8');
    assert.match(await status.innerText(),/5 → 8 pt/);
    await box.evaluate(el=>el.scrollIntoView({block:'center'}));
    await page.screenshot({path:path.join(output,'threshold-change.png')});
    // Change the criterion before the real on-device response comes back.
    // A late success must not unlock a report based on an obsolete threshold.
    await page.route('**/api/import-pdf',async route=>{
      await threshold.fill('7');
      await route.continue();
    },{times:1});
    await again.click();
    await status.getByText(/8 → 7 pt/).waitFor();
    assert.equal(await pages.innerText(),'');
    assert.equal(await box.getByRole('button',{name:'保存 PDF 检查报告'}).count(),0);
    await threshold.fill('5');
    await again.click();
    await status.getByText(/5 pt · 1 处待复核/).waitFor();
    await threshold.fill('8');
    await again.click();
    await status.getByText(/8 pt · 2 处待复核/).waitFor();
    assert.match(await pages.innerText(),/字号偏小/);
    await page.screenshot({path:path.join(output,'threshold-rechecked.png')});
    await page.locator('#language').selectOption('en');
    await box.getByText(/Small text/).waitFor();
    const [file]=await Promise.all([page.waitForEvent('download'),box.getByRole('button',{name:'Save PDF review'}).click()]);
    const text=fs.readFileSync(await file.path(),'utf8');
    assert(!text.includes('PrivateSmall')&&!text.includes('result.pdf'));
    const report=JSON.parse(text);
    assert.equal(report.pages[0].smallest_pt,6);
    assert.equal(report.min_pt,8);
    assert.equal(report.pages[0].candidates.length,2);
    await page.locator('#qualityJournal').selectOption('nature-main-89-20261225');
    await page.locator('#qualityWorkspace .quality-preview-bar button.primary').click();
    await page.locator('#qualityOverview').waitFor();
    await again.waitFor();
    assert.equal(await box.getByRole('button',{name:'Save PDF review'}).count(),0);
    assert.equal(await pages.innerText(),'');
    await again.click();
    await box.getByRole('button',{name:'Save PDF review'}).waitFor();
    assert((await status.innerText()).includes((await threshold.inputValue())+' pt'));
    await page.locator('#undo').click();
    await again.waitFor();
    await box.getByRole('button',{name:'Clear results'}).click();
    assert.equal(await page.locator('#qualityPdfPages').textContent(),'');
    await page.locator('#qualityPdfFile').setInputFiles({name:'bad.pdf',mimeType:'application/pdf',buffer:Buffer.from('invalid')});
    await box.getByText(/Review incomplete/).waitFor();
    assert.equal(await box.getByRole('button',{name:'Save PDF review'}).count(),0);
    assert.deepEqual((await H.save(page)).state,before.state);
    assert.deepEqual(remote,[]);assert.deepEqual(errors,[]);
    console.log('PASS local final PDF, stale criteria, one-click recheck, journal & undo, page findings, privacy and bad file');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
