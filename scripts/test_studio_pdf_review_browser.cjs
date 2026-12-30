'use strict';
const {chromium}=require('playwright');
const H=require('./test_studio_carbon_helpers.cjs');
const {fs,path,assert}=H;

// One text object below the threshold, one crossing the edge of the page.
function fixture(wide=false,paint='',extraPage=false){
  const body='BT /F1 6 Tf 15 20 Td (PrivateSmall) Tj ET\nBT /F1 10 Tf 98 60 Td (Edge) Tj ET\n'+paint;
  const objects=[
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+(wide?'519 300':'100 100')+'] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Length '+body.length+' >>\nstream\n'+body+'endstream'
  ];
  if(extraPage){
    objects[1]='<< /Type /Pages /Count 2 /Kids [3 0 R 6 0 R] >>';
    objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 120 90] >>');
  }
  const size=objects.length+1;
  let data='%PDF-1.4\n',xref='xref\n0 '+size+'\n0000000000 65535 f \n';
  objects.forEach((obj,i)=>{
    xref+=String(data.length).padStart(10,'0')+' 00000 n \n';
    data+=(i+1)+' 0 obj\n'+obj+'\nendobj\n';
  });
  return Buffer.from(data+xref+'trailer\n<< /Size '+size+' /Root 1 0 R >>\nstartxref\n'+data.length+'\n%%EOF\n');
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
    // The same 6 pt title measures 2.92 pt when this PDF is placed at 89 mm.
    // Width estimates are local. They never relabel original PDF findings.
    const pdf=page.locator('#qualityPdfFile'),width=box.locator('#qualityPdfWidth');
    const sameName=buffer=>({name:'result.pdf',mimeType:'application/pdf',buffer});
    const saved=async()=>{
      const [dl]=await Promise.all([page.waitForEvent('download'),box.getByRole('button',{name:'Save PDF review'}).click()]);
      const content=fs.readFileSync(await dl.path(),'utf8'),data=JSON.parse(content);
      assert(!content.includes('PrivateSmall')&&!content.includes('result.pdf'));
      assert(dl.suggestedFilename().includes(data.source_sha256.slice(0,12)));
      return data;
    };
    await pdf.setInputFiles(sameName(fixture(true)));
    await pages.getByText('2.92 pt').waitFor();
    assert.equal(await width.inputValue(),'89');
    assert.match(await pages.innerText(),/183\.09 mm/);
    const single=await saved();
    assert.equal(single.source_sha256,H.sha(fixture(true)));
    assert.equal(single.pages[0].candidates.length,0);
    assert.equal(single.placement.profile_id,'nature-main-89-20261225');
    assert.equal(single.placement.pages[0].below_minimum,true);
    assert.equal(single.placement.pages[0].estimated_min_pt.toFixed(2),'2.92');
    await pages.getByRole('button',{name:'Locate smallest text'}).click();
    await viewer.locator('.pdf-review-rect').waitFor();
    await viewer.getByRole('button',{name:'Close'}).click();
    await box.getByRole('button',{name:'183 mm',exact:true}).click();
    const wide=await saved();
    assert.equal(wide.placement.pages[0].below_minimum,false);
    assert.equal(wide.placement.target_width_mm,183);
    assert.equal(wide.checkedAt,single.checkedAt);
    assert.deepEqual(wide.pages,single.pages);
    await pages.getByRole('button',{name:'Preview page'}).click();
    await viewer.locator('img').waitFor();
    assert(await viewer.locator('.pdf-review-rect').isHidden());
    await viewer.getByRole('button',{name:'Zoom in'}).click();
    await viewer.getByRole('button',{name:'Close'}).click();
    await width.fill('');
    assert.equal(await box.getByRole('button',{name:'Save PDF review'}).count(),0);
    await width.fill('80.5');
    assert.equal((await saved()).placement.target_width_mm,80.5);
    await box.getByRole('button',{name:'Original size'}).click();
    assert.equal((await saved()).placement.target_width_mm,null);
    await box.getByRole('button',{name:'Follow canvas'}).click();
    await pages.getByText('2.92 pt').waitFor();
    await box.evaluate(el=>el.scrollIntoView({block:'center'}));
    await page.screenshot({path:path.join(output,'publication-size.png')});
    const masked=fixture(true,'1 g 10 16 60 12 re f\n');
    await pdf.setInputFiles(sameName(masked));
    await pages.getByText(/Fill may obscure text/).waitFor();
    const revised=await saved();
    assert.equal(revised.source_sha256,H.sha(masked));
    assert.notEqual(revised.source_sha256,single.source_sha256);
    assert((await status.innerText()).includes(revised.source_sha256.slice(0,8)));
    await pages.getByRole('button',{name:/Show findings/}).click();
    await viewer.locator('.pdf-review-rect').waitFor();
    await viewer.getByRole('button',{name:'Close'}).click();
    // A page without measurable labels is still available for visual review.
    await pdf.setInputFiles(sameName(fixture(true,'',true)));
    await pages.getByText(/No measurable text/).waitFor();
    await pages.getByRole('button',{name:'Preview page'}).last().click();
    await viewer.locator('img').waitFor();
    assert.match(await viewer.innerText(),/Page 2/);
    assert(await viewer.getByRole('button',{name:'Next page'}).isDisabled());
    await viewer.getByRole('button',{name:'Previous page'}).click();
    await viewer.locator('img').waitFor();
    assert.match(await viewer.innerText(),/Page 1/);
    await viewer.getByRole('button',{name:'Close'}).click();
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
