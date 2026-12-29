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
    assert.deepEqual(first.entries[0].after[0].evidence.mean.ci95,demo.project.panels[0].analysis.primary_estimand.ci95);
    await $('#captionInput').fill('Fig. 2A: Review legend');await click('captionCheck');await note.waitFor();
    assert.equal(await note.inputValue(),'Local note');assert(!await item.locator('input').isChecked());
    await click('captionKeep');await p.waitForFunction(()=>!document.querySelector('#captionRestore').disabled);
    await shot(p,'revisions');
    const authorCopy=async()=>{
      await click('captionReplies');await $('#captionAudience').selectOption('author');
      const expected=await $('#captionResponsePreview').inputValue();
      const file=await download(()=>click('captionResponseDownload'));
      assert.equal(file,expected);return file;
    };
    const responses=await authorCopy();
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
    const earlier=clone(first),snapshot=earlier.entries[0].after[0];
    snapshot.groups[0].n=8;
    snapshot.evidence.mean.estimate=2.4;
    snapshot.evidence.mark={active:true,role:'sensitivity',method:'Rank test',p:0.012};
    await importLog(earlier);await $('#captionProposed button').first().click();await note.waitFor();
    assert.equal(await note.inputValue(),'Local note');assert(!await item.locator('input').isChecked());
    assert.match(await item.innerText(),/A → B/);
    const differences=item.locator('.rs-changes');
    assert.match(await differences.innerText(),/Control · n\s+8 → 12/);
    assert.match(await differences.innerText(),/主分析均值差.*2\.4 .*→ .*2\.475/);
    assert.match(await differences.innerText(),/敏感性分析.*Rank test.*0\.012/);
    await shot(p,'relinked');
    await item.getByText('按新图号更新引用').click();await $('#captionProposed button').first().click();
    assert.match(await $('#captionInput').inputValue(),/Fig\. 2B/);
    const edited=JSON.parse(await download(()=>click('captionSave')));
    assert.equal(edited.entries[0].bound[0].id,'panel-0');
    assert.equal(edited.entries[0].before[0].label,'A');assert.equal(edited.entries[0].original,'Fig. 2A: review legend');
    assert.equal(edited.entries[0].reply,'Addressed in the legend.');
    assert.equal(edited.entries[0].uid,first.entries[0].uid);
    const revisedReply=await authorCopy();
    assert(!revisedReply.includes('Rank test'));
    assert.match(revisedReply,/意见　Fig\. 2A: review legend/);
    assert.match(revisedReply,/Fig\. 2A → Fig\. 2B/);
    assert(!revisedReply.includes('Local note'));
    await $('#qualityAdvanced summary').click();
    await $('#figureCaption summary').first().click();await $('#qualityAdvanced input[type=number]').first().fill('36');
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
    // Start with a separate project. The preceding case intentionally retains
    // unsaved review notes and therefore prompts before an in-project replace.
    const annotated=project();annotated.project.id='6ac0cb793a9c14921dea';
    annotated.state.overlays=[{id:'annotation-1',type:'text',x:.22,y:.16,w:.36,h:.08,text:'Control (n = 12)',font:'Arial',size:13,color:'#c92b30',opacity:1,stroke:1,locked:false,fill:false}];
    annotated.project.initialState=clone(annotated.state);
    await H.loadProject(p,annotated);await review();await $('#captionNumber').fill('2');
    const original='Fig. 2A: Check the count.';
    const apply=async raw=>{await $('#captionInput').fill(raw);await click('captionCheck');await $('#captionResults li').first().waitFor();};
    await apply(original+'\nFig. 2A: Check the unit.');
    const combined=JSON.parse(await download(()=>click('captionSave')));
    await apply(original);
    const short=JSON.parse(await download(()=>click('captionSave')));
    assert.equal(short.sequence,combined.sequence);
    await p.reload();await p.waitForFunction(()=>!document.body.inert&&document.querySelector('#artboard svg'));
    await H.loadProject(p,annotated);await review();await importLog(short);await $('#captionProposed button').first().click();
    await apply(original+'\nFig. 2A: Verify scale.');
    const added=JSON.parse(await download(()=>click('captionSave')));
    assert.notEqual(combined.entries[1].id,added.entries[1].id);assert.equal(added.entries[0].uid,short.entries[0].uid);
    await $('#captionResults input').first().click();await p.waitForFunction(()=>document.querySelector('#captionResults input').checked);
    await click('openQualityWorkspace');
    await $('#artboard [data-annotation="annotation-1"] text').first().dblclick();
    await p.keyboard.press('Control+a');await p.keyboard.insertText('Control (n = 25)');await p.keyboard.press('Tab');
    await p.waitForFunction(()=>document.querySelector('#artboard [data-annotation="annotation-1"] text').textContent.includes('25'));
    await review();await click('captionCheck');await $('#captionResults input').first().waitFor();
    assert(!await $('#captionResults input').first().isChecked());
    const rechecked=JSON.parse(await download(()=>click('captionSave')));
    assert(rechecked.entries[0].lastConfirmed&&!rechecked.entries[0].after);
    await $('#captionInput').fill('Reviewer #1: Fig. 2A check scale.\n审稿人二：图2A 核对标注。\nReviewer 1: Fig. 2A pending.\nOther: Fig. 2A same counts.');
    await click('captionCheck');await $('#captionProposed button').first().click();
    const li=$('#captionResults li');
    for(const i of [0,1,2,3]){
      const row=li.nth(i);
      await row.getByText('给审稿人的回复').click();
      const a=row.locator('select');
      if(i===3)await a.selectOption('2');
      else assert.equal(await a.inputValue(),i===1?'2':'1');
      await row.locator('textarea').last().fill('answer-'+i);
      if(i!==2){
        await row.locator('input[type=checkbox]').click();
        await p.waitForFunction(i=>document.querySelectorAll('#captionResults li')[i].dataset.status==='done',i);
      }
    }
    await click('captionReplies');await $('#captionAudience').waitFor();
    assert(await $('#captionResponseDownload').isDisabled());
    await $('#captionAudience').selectOption('1');
    const expected=await $('#captionResponsePreview').inputValue();
    assert.match(expected,/answer-0/);assert(!/answer-[123]|pending/.test(expected));
    const individual=await download(()=>click('captionResponseDownload'));
    assert.equal(individual,expected);
    await $('#captionAudience').selectOption('2');
    const second=await $('#captionResponsePreview').inputValue();
    assert.match(second,/answer-1/);assert.match(second,/answer-3/);assert(!second.includes('answer-0'));
    await shot(p,'reviewer-preview');
    await li.nth(3).locator('textarea').last().fill('edited');
    assert.equal(await $('#captionResponseDownload').count(),0);
    await click('captionReplies');await $('#captionAudience').selectOption('2');
    assert(!/edited|answer-3/.test(await $('#captionResponsePreview').inputValue()));
    assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);
    console.log('PASS stable quotes, revision IDs, free annotations, JSON handoff, relabelling, identical preflight thresholds and line geometry');
  }catch(e){console.error(e,errors,await $('#status,#captionStatus,#qualityStatus').allTextContents());await shot(p,'failed').catch(()=>{});process.exitCode=1;}
  finally{await browser.close();}
})();
