// node scripts/test_studio_selection_actions_browser.cjs <local starter HTML> [screenshots]
'use strict';
const {chromium}=require('playwright'),H=require('./test_studio_carbon_helpers.cjs');
const {fs,path,assert}=H;
const file=process.argv[2],out=process.argv[3];
const fixture=fs.readFileSync(path.join(__dirname,'fixtures/feedback-five-image.png')).toString('base64');
const svg='<svg xmlns="http://www.w3.org/2000/svg" width="500pt" height="300pt" viewBox="0 0 500 300">'+
  [0,165,330].map((x,i)=>'<image x="'+x+'" width="'+(160-i*20)+'" height="80" href="data:image/png;base64,'+fixture+'"/>').join('')+
  '<text x="30" y="180" font-family="Arial" font-size="20">Reference</text></svg>';
(async()=>{
  const browser=await chromium.launch({headless:true,channel:process.env.STUDIO_TIFF_BROWSER||'chrome'});
  const {context,page,errors,remote}=await H.browserPage(browser,{viewport:{width:1280,height:720}});
  const action=id=>page.locator('#selectionActions [data-selection-action="'+id+'"]');
  const shot=async name=>{if(out){fs.mkdirSync(out,{recursive:true});await page.screenshot({path:path.join(out,name+'.png')});}};
  const back=()=>page.locator('#drawerBack').click();
  const images=page.locator('#artboard image[data-key]');
  try{
    page.setDefaultTimeout(7000);
    await page.goto(require('url').pathToFileURL(path.resolve(file)).href,{timeout:60000});
    await page.waitForFunction(()=>!document.body.inert);
    await page.locator('#language').selectOption('zh-CN');
    await H.newProject(page,'Synthetic selection');
    await H.loadSvg(page,svg,'Three images.svg');
    await H.clickSvg(page,images.first());
    await action('scale-bar').waitFor();
    const initial=await H.save(page);
    await shot('image');
    await action('scale-bar').click();
    await page.locator('#scaleDock .inset-calibrate').waitFor();
    await back();
    await H.clickSvg(page,images.nth(1),{modifiers:['Shift']});
    await action('color').waitFor();
    const sizes=()=>images.evaluateAll(ns=>ns.map(n=>{const b=n.getBoundingClientRect();return [b.width,b.height,b.x];}));
    const originalSizes=await sizes();
    const assertMatched=async()=>{
      const after=await sizes();
      assert.ok(Math.abs(after[0][0]-after[1][0])<.05);
      assert.ok(Math.abs(after[0][1]/after[0][0]-originalSizes[0][1]/originalSizes[0][0])<.001);
      assert.deepEqual(after[2],originalSizes[2]);
      await page.locator('#undo').click();
      assert.deepEqual((await H.save(page)).state,initial.state);
      await H.clickSvg(page,images.first());await H.clickSvg(page,images.nth(1),{modifiers:['Shift']});
      await action('image-width').waitFor();
    };
    await action('image-width').click();await assertMatched();
    for(const q of ['同宽','等宽','两张图一样宽','match widths']){
      await page.keyboard.press('Control+k');await page.locator('#commandQuery').fill(q);
      const first=page.locator('.command-results button').first();
      assert.equal(await first.getAttribute('id'),'command-match-image-width');
      if(q==='两张图一样宽'){await first.click();await assertMatched();}else await page.locator('#commandDialog').getByRole('button',{name:'关闭',exact:true}).click();
    }
    assert.equal(await action('color').textContent(),'批量调色');
    await action('color').click();
    const targets=page.locator('#imageColorDialog [data-color=targets]');
    assert.equal(await targets.inputValue(),'selected');
    await page.locator('#imageColorDialog [data-color=mode]').selectOption('fluorescence');
    const exposure=page.locator('#imageColorDialog #imageColorManual input[type="range"]').first();
    await exposure.focus();await exposure.press('ArrowRight');
    await shot('batch');
    await page.locator('#imageColorDialog [data-color=apply]').click();
    await targets.waitFor({state:'hidden'});
    const saved=await H.save(page),p=saved.state.panels[saved.state.order[0]];
    assert.deepEqual(Object.keys(p.imageAdjustments[0]).sort(),await images.evaluateAll(ns=>ns.slice(0,2).map(n=>n.dataset.key).sort()));
    assert(Object.values(p.imageAdjustments[0]).every(a=>a.mode==='fluorescence'&&a.exposureEv>0));
    await page.locator('#undo').click();
    assert.deepEqual((await H.save(page)).state,initial.state);
    await back();
    await H.clickSvg(page,images.first());await H.clickSvg(page,images.nth(1),{modifiers:['Shift']});
    await H.clickSvg(page,images.nth(2),{modifiers:['Shift']});
    await action('image-space').click();
    const [a,b,c]=await sizes();
    assert.ok(Math.abs(b[2]-a[2]-a[0]-(c[2]-b[2]-b[0]))<.05);
    await page.locator('#undo').click();assert.deepEqual((await H.save(page)).state,initial.state);
    // Drag the last image near the same gap as the first pair. Guides are
    // transient and measured in physical output units, independent of zoom.
    const third=await images.nth(2).boundingBox(),dragX=third.x+third.width*.5,dragY=third.y+third.height*.5;
    const delta=originalSizes[1][2]+originalSizes[1][0]+originalSizes[1][2]-originalSizes[0][2]-originalSizes[0][0]-originalSizes[2][2];
    await page.mouse.move(dragX,dragY);await page.mouse.down();await page.mouse.move(dragX+delta+1,dragY,{steps:5});
    const guide=page.locator('#artboard [data-editor-snap] text');
    await guide.waitFor();assert.match(await guide.textContent(),/mm$/);await shot('equal-gap');
    await page.mouse.up();await guide.waitFor({state:'detached'});
    await page.locator('#undo').click();assert.deepEqual((await H.save(page)).state,initial.state);
    await H.clickSvg(page,page.locator('#artboard text[data-key]').filter({hasText:'Reference'}).first());
    await action('fonts').waitFor();
    await page.locator('#language').selectOption('en');
    assert.equal(await action('fonts').textContent(),'Type & size');
    await action('fonts').click();
    await page.locator('#font').waitFor();
    await back();
    await H.loadProject(page,saved);
    assert.deepEqual((await H.save(page)).state,saved.state);
    await H.clickSvg(page,images.first());
    await action('inset').click();
    await page.waitForFunction(()=>document.querySelector('#viewport').style.cursor==='crosshair');
    const box=await H.screenBox(images.first());
    await page.mouse.move(box.x+box.width*.12,box.y+box.height*.12);
    await page.mouse.down();
    await page.mouse.move(box.x+box.width*.55,box.y+box.height*.65,{steps:6});
    await page.mouse.up();
    await page.locator('[data-inset-window]').first().waitFor();
    await back();
    assert.equal(await action('inset').textContent(),'Inset settings');
    await action('scale-bar').click();
    await page.locator('#scaleDock .inset-calibrate').waitFor();
    await shot('inset');
    await back();
    await H.loadProject(page,JSON.parse(fs.readFileSync(path.join(__dirname,'../demo/first-figure/first-figure.json'),'utf8')));
    await action('data-table').waitFor();
    await action('data-table').click();
    await page.locator('#pasteData').waitFor();
    await back();
    await page.locator('#appearanceMenu summary').click();
    await page.locator('#studioTheme').selectOption('pearl');
    await page.locator('#appearanceMenu summary').click();
    await shot('chart');
    assert(await page.locator('#selectionActions').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
    assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);
    console.log('Selection actions passed: scale dock, selected-only batch, undo and reload, bilingual text, draw and calibrate inset.');
  }catch(err){
    await shot('failed');
    console.error(await page.locator('#drawerToolBody').innerText().then(t=>t.slice(0,430)),errors);
    throw err;
  }finally{await context.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
