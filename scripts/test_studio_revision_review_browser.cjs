'use strict';
const {chromium}=require('playwright'),H=require('./test_studio_carbon_helpers.cjs');
const {assert,fs,path}=H,[,,input,out]=process.argv;
const clone=v=>JSON.parse(JSON.stringify(v));
function project(){
  const data=clone(require('../demo/first-figure/first-figure.json'));
  data.state.panels['panel-0'].label={text:'A',x:5,y:12,size:10,font:'Arial',color:'#000000',bold:true,manual:true};
  data.project.initialState=clone(data.state);
  return data;
}
(async()=>{
  const url=/^https?:|^file:/.test(input)?input:require('node:url').pathToFileURL(path.resolve(input)).href;
  const browser=await chromium.launch({channel:process.env.STUDIO_TIFF_BROWSER||'chrome',headless:true});
  const shot=async(p,name)=>{if(out){fs.mkdirSync(out,{recursive:true});await p.screenshot({path:path.join(out,name+'.png')});}};
  const {page:p,errors,remote}=await H.browserPage(browser,{viewport:{width:1280,height:720}});
  const $=s=>p.locator(s),click=id=>$('#'+id).click();
  const download=async(fn)=>{const promise=p.waitForEvent('download');await fn();return fs.readFileSync(await(await promise).path(),'utf8');};
  async function review(){
    if(!await $('#qualityWorkspace').isVisible())await click('openQualityWorkspace');
    if(!await $('#captionInput').isVisible())await $('#figureCaption summary').first().click();
  }
  async function importLog(log){
    await $('#captionFile').setInputFiles({name:'figure-revisions.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(log))});
  }
  try{
    p.setDefaultTimeout(35000);
    await p.goto(url);await p.waitForFunction(()=>!document.body.inert&&document.querySelector('#artboard svg'));
    await $('#language').selectOption('zh-CN');
    const demo=project();await H.loadProject(p,demo);
    await review();await $('#captionNumber').fill('2');await $('#captionInput').fill('Fig. 2A: review legend');
    await click('captionCheck');
    const item=$('#captionResults [data-id="R1"]'),note=item.locator('textarea').first();
    await note.fill('Local note');await item.getByText('给审稿人的回复').click();
    await item.locator('textarea').last().fill('Addressed in the legend.');
    await item.locator('input').click();await p.waitForFunction(()=>document.querySelector('#captionResults input').checked);
    const first=JSON.parse(await download(()=>click('captionSave')));
    assert.equal(first.entries[0].after[0].id,'panel-0');assert(first.entries[0].confirmedAt);
    await $('#captionInput').fill('Fig. 2A: Review legend');await click('captionCheck');await note.waitFor();
    assert.equal(await note.inputValue(),'Local note');assert(!await item.locator('input').isChecked());
    await click('captionKeep');await p.waitForFunction(()=>!document.querySelector('#captionRestore').disabled);
    await shot(p,'revisions');
    const responses=await download(()=>click('captionReplies'));
    assert(responses.includes('Addressed in the legend.'));assert(!responses.includes('Local note'));
    await click('openQualityWorkspace');
    assert(!JSON.stringify(await H.save(p)).includes('Local note'));
    await p.reload();await p.waitForFunction(()=>!document.body.inert&&document.querySelector('#artboard svg'));
    await H.loadProject(p,demo);await review();await click('captionRestore');
    await $('#captionProposed button').first().click();await note.waitFor();assert.equal(await note.inputValue(),'Local note');
    await importLog({...first,projectId:'ffffffffffffffffffff'});
    await $('#captionStatus').getByText(/其他工程/).waitFor();assert.equal(await note.inputValue(),'Local note');
    await click('openQualityWorkspace');
    const changed=clone(demo);changed.state.panels['panel-0'].label.text='B';changed.project.initialState=clone(changed.state);
    await H.loadProject(p,changed);await review();
    await importLog(first);await $('#captionProposed button').first().click();await note.waitFor();
    assert.equal(await note.inputValue(),'Local note');assert(!await item.locator('input').isChecked());
    assert.match(await item.innerText(),/A → B/);
    await shot(p,'relinked');
    await item.getByText('按新图号更新引用').click();await $('#captionProposed button').first().click();
    assert.match(await $('#captionInput').inputValue(),/Fig\. 2B/);
    const edited=JSON.parse(await download(()=>click('captionSave')));
    assert.equal(edited.entries[0].bound[0].id,'panel-0');
    assert.equal(edited.entries[0].before[0].label,'A');assert.equal(edited.entries[0].original,'Fig. 2A: review legend');
    assert.equal(edited.entries[0].reply,'Addressed in the legend.');
    await $('#figureCaption summary').first().click();await $('.quality-thresholds input').first().fill('36');
    await click('qualityScan');await $('#qualityOverview').waitFor();
    const single=JSON.parse(await download(()=>$('#qualityWorkspace').getByRole('button',{name:'保存检查报告'}).click()));
    assert(single.review.automatic>0);assert.equal(single.reviewBasis.minTextPt,36);
    await click('openQualityWorkspace');
    await $('#openPaperFigures').evaluate(n=>n.click());await click('paperReview');await p.waitForFunction(()=>!document.querySelector('#paperReport').disabled);
    const collection=JSON.parse(await download(()=>click('paperReport'))).figures[0];
    assert.equal(collection.review.automatic,single.review.automatic);assert.deepEqual(collection.reviewBasis,single.reviewBasis);
    await click('paperCancel');await $('#exportMenu summary').click();
    const pre=await $('#optionsPreflight').isVisible()?'#optionsPreflight':'#exportPreflight';
    await p.waitForFunction(k=>document.querySelector(k)?.dataset.phase==='ready',pre);
    assert((await $(pre).innerText()).includes('自动 '+single.review.automatic+' '));
    await H.exportBytes(p,'export');
    if(!await $('#lastExportCheck').isVisible())await $('#exportMenu summary').click();
    await click('lastExportCheck');await $('#exportProof').waitFor();
    const proof=JSON.parse(await download(()=>$('#exportProof').getByRole('button',{name:'保存复检记录'}).click()));
    assert.deepEqual(proof.reviewBasis,single.reviewBasis);assert.equal(proof.review.automatic,single.review.automatic);
    await shot(p,'proof');await $('#exportProof').getByRole('button',{name:'关闭',exact:true}).click();
    assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);
    const overlay=await p.evaluate(async()=>{
      const wrap=document.createElement('div');wrap.style.cssText='position:fixed;left:-500px;top:0';
      wrap.innerHTML='<svg xmlns="http://www.w3.org/2000/svg" width="320pt" height="175pt" viewBox="0 0 320 175"><svg data-panel="panel-0" width="320" height="175"><text x="121" y="90" font-size="16" data-key="e1">Group A</text></svg><g data-annotation="annotation-1"><rect x="119" y="64" width="96" height="40" fill="red"/></g></svg>';
      document.body.append(wrap);
      try{
        const measured=await StudioFigureQuality.measure(wrap.firstElementChild);
        return StudioFigureQuality.inspect(measured).issues.find(i=>i.code==='annotation-overlap');
      }finally{wrap.remove();}
    });
    assert.equal(overlay?.related.annotation,'annotation-1');assert.equal(overlay.target.key,'e1');
    for(const [name,y,extra]of [['clear',56,''],['cross',84,''],['overlap',56,'<text x="144" y="90" font-size="16" fill="black">Group B</text>']]){
      const svg='<svg xmlns="http://www.w3.org/2000/svg" width="320pt" height="175pt" viewBox="0 0 320 175"><path d="M20 18 V154 H298" fill="none" stroke="#292f3e"/><text x="121" y="90" font-size="16" fill="black">Group A</text><path d="M40 '+y+' L276 '+y+'" stroke="#c32d47" stroke-width="2.5" fill="none"/>'+extra+'</svg>';
      const {page:q,context,errors:qErrors,remote:qRemote}=await H.browserPage(browser,{viewport:{width:1280,height:720}});q.setDefaultTimeout(35000);
      await q.goto(url);await q.waitForFunction(()=>!document.body.inert);await q.locator('#language').selectOption('en');
      await H.dismiss(q);await H.loadSvg(q,svg,'panel.svg');await H.dismiss(q);
      await q.locator('#openQualityWorkspace').click();await q.locator('#qualityScan').click();await q.locator('#qualityOverview').waitFor();
      assert.equal(await q.locator('[data-issue=text-line-crossing]').count(),Number(name==='cross'));
      assert.equal(await q.locator('[data-issue=text-overlap]').count(),Number(name==='overlap'));
      if(name==='cross'){
        await q.locator('[data-issue=text-line-crossing]').getByRole('button',{name:'Locate other'}).click();
        // A horizontal path has zero layout height even with a visible stroke.
        await q.locator('#artboard path.chosen[stroke="#c32d47"]').waitFor({state:'attached'});await shot(q,'cross');
      }
      assert.deepEqual(qErrors,[]);assert.deepEqual(qRemote,[]);await context.close();
    }
    console.log('PASS revision continuity and JSON handoff, relabelling, identical preflight thresholds and line geometry');
  }catch(e){console.error(e,errors,await $('#status,#captionStatus,#qualityStatus').allTextContents());await shot(p,'failed').catch(()=>{});process.exitCode=1;}
  finally{await browser.close();}
})();
