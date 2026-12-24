'use strict';
const H=require('./test_studio_carbon_helpers.cjs'),{chromium}=require('playwright');
const {assert,path,fs}=H;
const input=process.argv[2],out=process.argv[3],copy=x=>JSON.parse(JSON.stringify(x));
function fixture(){
  const d=copy(require('../demo/first-figure/first-figure.json')),p=d.project.panels[0],s=d.state;
  s.columns=2;d.project.id='0123456789abcdefabcd';
  d.project.panels=['Reference','Target A','Target B','Locked'].map((name,i)=>({...copy(p),id:'panel-'+i,name}));
  s.order=d.project.panels.map(p=>p.id);
  for(const id of s.order)s.panels[id]={variant:id==='panel-2'?2:0,edits:{}};
  s.panels['panel-0'].markStyle={pointScale:1.5,pointStrokeWidth:1.3,errorWidth:2.5,capWidth:8};
  s.panels['panel-1'].markStyle={errorsVisible:true};s.panels['panel-1'].errorDirection='positive';
  s.panels['panel-3'].locked=true;
  d.project.initialState=copy(s);return d;
}
(async()=>{
  const url=/^https?:|^file:/i.test(input)?input:require('node:url').pathToFileURL(path.resolve(input)).href;
  const browser=await chromium.launch({headless:true,channel:process.env.STUDIO_TIFF_BROWSER||'chrome'});
  const {page,context,errors,remote}=await H.browserPage(browser,{viewport:{width:1440,height:900}});
  const shot=async name=>{if(out){fs.mkdirSync(out,{recursive:true});await page.screenshot({path:path.join(out,name+'.png')});}};
  const dlg=page.locator('#chartStyleDialog'),apply=dlg.locator('.chart-brush-apply'),pick=i=>dlg.locator('[data-brush-target="panel-'+i+'"]');
  try{
    page.setDefaultTimeout(8500);await page.goto(url);
    await page.waitForFunction(()=>!document.body.inert);await page.locator('#language').selectOption('zh-CN');
    const d=fixture();await H.loadProject(page,d);
    const keys=await page.locator('#artboard svg[data-panel="panel-0"]').evaluate(svg=>{
      const nodes=[...svg.querySelectorAll('[data-key]')].filter(n=>!n.closest('defs'));
      return {
        text:nodes.filter(n=>n.localName==='text').map(n=>n.dataset.key),
        axes:nodes.filter(n=>n.localName==='use'&&n.closest('[id*="tick_"]')).map(n=>n.dataset.key),
        points:nodes.filter(n=>n.localName==='use'&&n.closest('[id$="studio-category-a0-g0-points"]')).map(n=>n.dataset.key)
      };
    });
    assert(keys.text.length&&keys.axes.length&&keys.points.length);
    const edits=d.state.panels['panel-0'].edits[0]={};
    for(const k of keys.text)edits[k]={'font-size':'11','font-family':'Arial'};
    for(const k of keys.axes)edits[k]={'stroke-width':'2'};
    for(const k of keys.points)edits[k]={fill:'#733599'};
    d.state.panels['panel-0'].markPalette={'#295783':'#733599'};
    await H.loadProject(page,d);
    const before=await H.save(page);
    await page.locator('#selectionActions [data-selection-action="chart-painter"]').click();
    await dlg.waitFor();assert.equal(await dlg.locator('h2').innerText(),'整图格式刷');
    await page.keyboard.press('Escape');await dlg.waitFor({state:'hidden'});
    const open=async id=>{await H.revealTool(page,id);await page.locator('#'+id).click();await dlg.waitFor();};
    await open('chartStylePainter');
    assert(await pick(3).isDisabled());await pick(1).check();await pick(2).check();
    assert(await apply.isEnabled(),await dlg.innerText());
    assert.equal(await dlg.locator('.chart-brush-views figure > svg').count(),2);
    await shot('chart-style-before-after');
    await page.keyboard.press('Escape');await dlg.waitFor({state:'hidden'});
    assert.deepEqual((await H.save(page)).state,before.state);
    await page.locator('#language').selectOption('en');
    await open('chartStylePalette');
    assert.equal(await dlg.locator('h2').innerText(),'Chart format painter');
    await pick(1).check();await pick(2).check();
    const groups=dlg.locator('[data-brush=groups]');await groups.uncheck();assert.equal(await dlg.locator('.chart-brush-colours span').count(),0);
    await groups.check();await shot('chart-style-groups');
    assert(await apply.isEnabled(),await dlg.innerText());
    await apply.click();await dlg.waitFor({state:'hidden'});
    const after=await H.save(page);
    assert.deepEqual(after.project.panels,before.project.panels);
    assert.deepEqual(after.state.panels['panel-0'],before.state.panels['panel-0']);
    assert.deepEqual(after.state.panels['panel-3'],before.state.panels['panel-3']);
    assert.equal(after.history.index,before.history.index+1);
    for(const id of ['panel-1','panel-2']){
      const p=after.state.panels[id],props=Object.values(p.edits[p.variant]);
      assert(props.some(e=>e['font-family']==='Arial'));
      assert(props.some(e=>e['stroke-width']==='2'));
      assert(props.some(e=>e.fill==='#733599'));
      assert.equal(p.markStyle.pointScale,1.5);assert.equal(p.markStyle.errorWidth,2.5);
      assert.equal(p.errorDirection,before.state.panels[id].errorDirection);
      for(const e of props)assert(Object.keys(e).every(k=>['font-family','font-size','stroke-width','fill','stroke'].includes(k)));
    }
    await page.locator('#undo').click();assert.deepEqual((await H.save(page)).state,before.state);
    await H.loadProject(page,after);assert.deepEqual((await H.save(page)).state,after.state);
    const shifted=fixture();shifted.state.panels['panel-1'].frameOffset={x:-10,y:5};
    await H.loadProject(page,shifted);const pinned=await H.save(page);
    await page.locator('#openQualityWorkspace').click();
    const review=page.locator('#qualityWorkspace');
    await review.locator('summary').filter({hasText:'Layout suggestions'}).click();
    const gap=review.locator('#qualityGridGap'),tidy=review.locator('#qualityTidyGrid');
    const preview=review.locator('.quality-preview-bar');
    await gap.fill('8');await tidy.click();await preview.waitFor();
    assert((await preview.innerText()).includes('Protected 1'));
    assert.deepEqual((await H.save(page)).state,pinned.state);
    await preview.getByRole('button',{name:'Compare before edits'}).click();
    await preview.getByRole('button',{name:'Cancel preview'}).click();
    assert.deepEqual((await H.save(page)).state,pinned.state);
    await tidy.click();await preview.getByRole('button',{name:'Keep edits'}).click();await preview.waitFor({state:'hidden'});
    const tidySaved=await H.save(page);
    assert.equal(tidySaved.history.index,pinned.history.index+1);
    assert.deepEqual(tidySaved.state.panels['panel-3'],pinned.state.panels['panel-3']);
    assert(!tidySaved.state.panels['panel-1'].frameOffset);
    assert.equal(tidySaved.state.gapX,pinned.state.gapX);
    await page.locator('#undo').click();assert.deepEqual((await H.save(page)).state,pinned.state);
    console.log('PASS current grid review, locked position, cancellation, confirmed alignment and undo');
    assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);
    console.log('PASS chart painter: both entries, multi-target previews, locks, exact groups, axes, fonts, points, intervals, cancel, one undo and reopen');
  }catch(e){await shot('chart-style-failure');console.error(errors,await dlg.innerText({timeout:120}).catch(()=>''));throw e;}
  finally{await context.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
