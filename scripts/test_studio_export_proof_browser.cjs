'use strict';
const {chromium}=require('playwright'),H=require('./test_studio_carbon_helpers.cjs');
const {fs,path,assert}=H,[,,url,dest]=process.argv;
assert(url&&dest);const out=path.resolve(dest);assert(!fs.existsSync(out));fs.mkdirSync(out,{recursive:true});
(async()=>{
  const browser=await chromium.launch({channel:process.env.STUDIO_TIFF_BROWSER||'chrome',headless:true});
  try{
    const {page,errors,remote}=await H.browserPage(browser,{viewport:{width:1280,height:720}});
    page.on('pageerror',error=>console.error(error.message));
    const $=selector=>page.locator(selector),save=async(click)=>{
      const wait=page.waitForEvent('download');await click();
      const d=await wait;return fs.readFileSync(await d.path());
    };
    page.setDefaultTimeout(26000);await page.goto(url);
    await page.waitForFunction(()=>!document.body.inert&&document.querySelector('#artboard svg'));
    await H.loadProject(page,JSON.parse(fs.readFileSync(path.join(H.ROOT,'demo/first-figure/first-figure.json'),'utf8')));
    await $('#language').selectOption('zh-CN');
    const before=await H.save(page);
    await $('#openQualityWorkspace').click();await $('#qualityVision').click();await $('#visionDialog').waitFor();
    const rgb=async()=>page.locator('#visionDialog img').evaluateAll(async images=>Promise.all(images.map(async img=>{
      await img.decode();const c=document.createElement('canvas');c.width=512;c.height=380;
      const ctx=c.getContext('2d');ctx.drawImage(img,0,0,c.width,c.height);
      const a=ctx.getImageData(0,0,c.width,c.height).data;let colored=0,ink=0,signature=0;
      for(let i=0;i<a.length;i+=4)if(a[i+3]>192){
        if(Math.max(a[i],a[i+1],a[i+2])-Math.min(a[i],a[i+1],a[i+2])>4)colored++;
        if(a[i]+a[i+1]+a[i+2]<660)ink++;
        signature+=a[i]*3+a[i+1]*7+a[i+2]*11;
      }
      return {colored,ink,signature};
    })));
    const [normal,gray]=await rgb();
    assert(normal.colored>10&&gray.ink>100);assert.equal(gray.colored,0);
    await page.screenshot({path:path.join(out,'vision.png')});
    const signatures=[normal.signature,gray.signature];
    for(const mode of ['protan','deutan','tritan']){
      await $('#visionMode').selectOption(mode);const [left,right]=await rgb();
      assert.deepEqual(normal,left);assert(right.ink>100);signatures.push(right.signature);
    }
    assert.equal(new Set(signatures).size,5);
    await $('#visionZoom').selectOption('4');
    await page.locator('#visionDialog section div').first().evaluate(n=>n.scrollTop=100);
    await page.waitForFunction(()=>document.querySelectorAll('#visionDialog section div')[1].scrollTop===100);
    await page.keyboard.press('Escape');await $('#visionDialog').waitFor({state:'detached'});
    console.log('PASS original, grayscale and three vision simulations, pixels, linked zoom and disposal');
    await $('#qualityAdvanced summary').click();
    const threshold=$('#qualityAdvanced input[type=number]').first(),initial=await threshold.inputValue();
    await threshold.fill('19');await $('#qualityScan').click();await $('#qualityMap').click();
    const geometry=$('#qualityGeometry');await geometry.waitFor();
    await geometry.locator('img').evaluate(img=>img.decode());
    const marker=geometry.locator('.quality-map-marker');
    const start=await marker.boundingBox();assert(start?.width>0);
    await geometry.getByRole('button',{name:'局部放大'}).click();
    assert((await marker.boundingBox()).width>start.width*2);
    await geometry.getByRole('button',{name:'下一处'}).click();
    assert.match(await geometry.locator('footer').innerText(),/2 \/ /);
    await geometry.getByRole('button',{name:'隐藏标框'}).click();assert(!await marker.isVisible());
    await geometry.getByRole('button',{name:'关闭',exact:true}).click();
    await geometry.waitFor({state:'detached'});await threshold.fill(initial);
    await $('#qualityScan').click();await $('#qualityOverview').waitFor();
    assert.deepEqual((await H.save(page)).state,before.state);
    console.log('PASS annotation-only review, zoom, navigation and preserved project state');
    await $('#figureCaption summary').click();
    console.log('Caption and revision controls visible');
    await $('#captionZh').click();await $('#captionDraft').waitFor();
    assert.match(await $('#captionDraft').inputValue(),/n = \d+/);
    await $('#captionInput').fill('Fig. 2Z 修订图注\nPanel X: review figure legend');
    await $('#captionNumber').fill('2');await $('#captionCheck').click();
    await $('#captionResults li').nth(1).waitFor();
    assert.match(await $('#captionResults').innerText(),/未找到面板 Z/);
    const check=$('#captionResults input[type=checkbox]').first();
    await check.click();await page.waitForFunction(()=>document.querySelector('#captionResults input').checked);
    const log=JSON.parse(await save(()=>$('#captionSave').click()));
    assert(log.entries[0].confirmedAt);assert(!log.entries[1].confirmedAt);
    await $('#qualityWorkspace').getByRole('button',{name:'关闭质检'}).click();
    assert.deepEqual((await H.save(page)).state,before.state);
    await $('#commandSearch').click();await $('#commandQuery').fill('投稿配置');
    await $(await $('.studio-drawers').count()?'#command-export':'#command-submission-profile').click();
    console.log('Journal settings opened');
    await $('#submissionGuide').selectOption('nature-main-89-20261225');
    assert.equal(await $('#submission-widthMm').inputValue(),'89');
    assert.equal(await $('#submission-maxTextPt').inputValue(),'7');
    await $('#submissionGuide').selectOption('frontiers-85-20261225');
    await page.screenshot({path:path.join(out,'guide.png')});
    const box=$('#submissionProfiles');
    await box.getByRole('button',{name:'预览此配置'}).click();
    await box.getByRole('button',{name:'保留配置'}).click();
    await box.getByRole('button',{name:'关闭投稿配置'}).click();
    assert.equal((await H.save(page)).state.exportSettings.dpi,300);
    await $('#language').selectOption('en');
    for(const [id,format]of [['export','svg'],['png','png'],['tiff','tif']]){
      console.log('Checking encoded '+format);
      if(!await $('#'+id).isVisible())await $('#exportMenu summary').click();
      let result;
      if(id==='tiff'){
        await $('#tiff').click();await $('#imageExportDpi').selectOption('300');
        result=await save(()=>$('#downloadImageExport').click());await $('#imageExportCheck').click();
      }else{
        result=await H.exportBytes(page,id);
        if(!await $('#lastExportCheck').isVisible())await $('#exportMenu summary').click();
        await $('#lastExportCheck').click();
      }
      const dlg=$('#exportProof');
      await dlg.waitFor();
      const read=async()=>JSON.parse(await save(()=>dlg.getByRole('button',{name:'Save check report'}).click()));
      let proof=await read();
      assert.equal(proof.ok,true,JSON.stringify(proof));assert.equal(proof.format,format);assert(!proof.diskVerified);
      assert.equal(proof.bytes,result.length);assert.equal(proof.actual.content,'varied');
      const {requested,difference,toleranceMm,withinTolerance}=proof.dimensions;
      assert(withinTolerance&&toleranceMm>0);
      for(const key of ['widthMm','heightMm']){
        assert.equal(difference[key],Math.round((proof.actual[key]-requested[key])*1000)/1000||0);
        assert(Math.abs(proof.actual[key]-requested[key])<=toleranceMm);
      }
      assert.match(await dlg.innerText(),/Target .*Measured/);
      assert.match(await dlg.innerText(),/Width difference .*Height difference .*Within tolerance/);
      if(format==='svg')assert(proof.actual.textCount>0);
      else assert(Math.abs(proof.actual.dpi-300)<.05);
      assert.equal(proof.guidance.some(x=>x.code==='journal-format'),format!=='tif');
      const selected=path.join(out,'check.'+format);fs.writeFileSync(selected,result);
      await dlg.locator('input[type=file]').setInputFiles(selected);
      await dlg.getByText(/matches the export by SHA-256/).waitFor();
      assert((await read()).diskVerified);
      await page.screenshot({path:path.join(out,format+'.png')});
      await dlg.getByRole('button',{name:'Close',exact:true}).click();
    }
    assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);
    console.log('PASS journal selection, bilingual legends and revision records, actual SVG/PNG/TIFF bytes and user-selected file comparison');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
