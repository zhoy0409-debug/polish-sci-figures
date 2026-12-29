'use strict';
const {chromium}=require('playwright');
const H=require('./test_studio_carbon_helpers.cjs');
const {fs,path,assert}=H;

// One text object below the threshold, one crossing the edge of the page.
function fixture(){
  const body='BT /F1 3 Tf 15 20 Td (PrivateSmall) Tj ET\nBT /F1 10 Tf 98 60 Td (Edge) Tj ET\n';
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
    assert.match(await box.innerText(),/3 pt/);
    await box.getByRole('button',{name:/查看标记/}).click();
    const viewer=page.locator('#pdfFindingViewer');
    await viewer.locator('img').waitFor();
    await viewer.getByRole('button',{name:'放大查看'}).click();
    await viewer.getByRole('button',{name:'下一处'}).click();
    assert.match(await viewer.innerText(),/2 \/ 2/);
    await viewer.getByRole('button',{name:'关闭'}).click();
    await box.scrollIntoViewIfNeeded();
    await page.screenshot({path:path.join(output,'review.png')});
    await page.locator('#language').selectOption('en');
    await box.getByText(/Small text/).waitFor();
    const [file]=await Promise.all([page.waitForEvent('download'),box.getByRole('button',{name:'Save PDF review'}).click()]);
    const text=fs.readFileSync(await file.path(),'utf8');
    assert(!text.includes('PrivateSmall')&&!text.includes('result.pdf'));
    const report=JSON.parse(text);
    assert.equal(report.pages[0].smallest_pt,3);
    assert.equal(report.pages[0].candidates.length,2);
    await box.getByRole('button',{name:'Clear results'}).click();
    assert.equal(await page.locator('#qualityPdfPages').textContent(),'');
    await page.locator('#qualityPdfFile').setInputFiles({name:'bad.pdf',mimeType:'application/pdf',buffer:Buffer.from('invalid')});
    await box.getByText(/Review incomplete/).waitFor();
    assert.equal(await box.getByRole('button',{name:'Save PDF review'}).count(),0);
    assert.deepEqual((await H.save(page)).state,before.state);
    assert.deepEqual(remote,[]);assert.deepEqual(errors,[]);
    console.log('PASS local final PDF, page findings, private report, language, bad file and unchanged canvas');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
