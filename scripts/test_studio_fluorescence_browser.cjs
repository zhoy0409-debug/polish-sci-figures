'use strict';
const H=require('./test_studio_carbon_helpers.cjs'),{chromium}=require('playwright');
const {assert,path,fs}=H;
const input=process.argv[2],out=process.argv[3];
function tiff(name,seed=1,z=0){
 const w=128,h=96,n=z?2*z:1;
 const description=z?Buffer.from('<OME><Image ID="Image:0"><Pixels ID="Pixels:0" DimensionOrder="XYCZT" Type="uint16" SizeX="'+w+'" SizeY="'+h+'" SizeC="2" SizeZ="'+z+'" SizeT="1" PhysicalSizeX="0.25" PhysicalSizeY="0.25" PhysicalSizeXUnit="&#181;m" PhysicalSizeYUnit="&#181;m"><Channel Name="DAPI"/><Channel Name="FITC"/><TiffData/></Pixels></Image></OME>\x00') : null;
 const tags=10+Number(!!z),step=2+tags*12+4,xmlAt=8+step*n,pixels=xmlAt+(description?.length||0),size=w*h*2;
 const b=Buffer.alloc(pixels+n*size);b.write('II');b.writeUInt16LE(42,2);b.writeUInt32LE(8,4);description?.copy(b,xmlAt);
 for(let i=0;i<n;i++){
  let p=8+step*i;b.writeUInt16LE(tags,p);p+=2;
  for(const [tag,type,count,value] of [[256,4,1,w],[257,4,1,h],[258,3,1,16],[259,3,1,1],[262,3,1,1],...(z?[[270,2,description.length,xmlAt]]:[]),[273,4,1,pixels+i*size],[277,3,1,1],[278,4,1,h],[279,4,1,size],[284,3,1,1]]){
   b.writeUInt16LE(tag,p);b.writeUInt16LE(type,p+2);b.writeUInt32LE(count,p+4);b.writeUInt32LE(value,p+8);p+=12;
  }
  b.writeUInt32LE(i===n-1?0:p+4,p);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const v=Math.round(35000*(Math.cos((x+i*5)/10)**8*Math.sin((y+seed*7)/9)**6))+seed*200+i;
   b.writeUInt16LE(v,pixels+i*size+(y*w+x)*2);
  }
 }
 return {name,mimeType:'image/tiff',buffer:b};
}
(async()=>{
 const browser=await chromium.launch({headless:true,channel:process.env.STUDIO_TIFF_BROWSER||'chrome'});
 const {page,context,errors,remote}=await H.browserPage(browser,{viewport:{width:1280,height:740}});
 const shot=async name=>{if(out){fs.mkdirSync(out,{recursive:true});await page.screenshot({path:path.join(out,name+'.png')});}};
 const dlg=page.locator('#fluorescenceDialog'),apply=page.locator('#fluoApply'),tiles=page.locator('#fluoPreview canvas');
 async function open(){
  if(!await page.locator('#openFluorescence').isVisible())await page.locator('#projectMenu summary').click();
  await page.locator('#openFluorescence').click();await dlg.waitFor();
 }
 async function files(list,n){
  await page.locator('#fluoFiles').setInputFiles(list);
  await page.waitForFunction(count=>document.querySelectorAll('.fl-source').length===count,n);
 }
 async function keep(){
  await page.locator('#fluoConfirm').check();await apply.click();await dlg.waitFor({state:'hidden'});
 }
 try{
  page.setDefaultTimeout(18000);
  await page.goto(/^https?:|^file:/i.test(input)?input:require('node:url').pathToFileURL(path.resolve(input)).href);
  await page.waitForFunction(()=>!document.body.inert);await page.locator('#language').selectOption('zh-CN');await H.dismiss(page);
  await open();const f1=tiff('WT_DAPI.tif'),f2=tiff('WT_FITC.tif',2),f3=tiff('KO_DAPI.tif',3),f4=tiff('KO_FITC.tif',4);
  await files([f1,f2,f3],3);assert.match(await dlg.innerText(),/缺图/);assert.ok(await apply.isDisabled());
  const missing=page.locator('#fluoMatrix .fl-missing');
  assert.equal(await missing.count(),1);assert.equal(await missing.getAttribute('data-channel'),'FITC');await shot('missing');
  const picker=page.waitForEvent('filechooser');await missing.click();await (await picker).setFiles({...f4,name:'Untitled.tif'});
  await tiles.nth(5).waitFor();assert.equal(await page.locator('[data-fl-channel="3"]').inputValue(),'FITC');
  assert.equal(await page.locator('[data-fl-sample="3"]').inputValue(),'KO');
  await files([f4],5);assert.match(await dlg.innerText(),/重复/);assert.ok(await apply.isDisabled());
  await page.locator('#fluoMatrix .fl-duplicate').first().click();assert.equal(await page.locator('.fl-source.fl-focused').count(),2);
  await page.locator('.fl-source button').last().click();await tiles.nth(5).waitFor();
  const inView=async locator=>locator.evaluate(input=>{
   const b=input.getBoundingClientRect();return document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)===input;
  });
  await page.locator('#fluoJumpRanges').click();
  assert.ok(await inView(page.locator('.fl-channel input[type=number]').first()));
  await page.locator('#fluoJumpScale').click();
  await page.locator('#fluoPitch').fill('0.5');await page.locator('#fluoBar').fill('10');await page.locator('.fl-bar').first().waitFor();
  const pixels=()=>tiles.evaluateAll(ns=>ns.map(n=>n.toDataURL()));
  assert.equal(await page.locator('.fl-histogram').count(),4);
  const coloured=await pixels();
  const group=page.locator('.fl-group[data-sample="WT"]');
  const compactPreview=page.locator('#fluoColumnLabels');
  await compactPreview.check();
  await page.waitForFunction(()=>document.querySelectorAll('.fl-tile-label')[5]?.textContent==='');
  assert.deepEqual(await page.locator('.fl-tile-label').allTextContents(),['WT · DAPI','FITC','Merge','KO','','']);
  await compactPreview.uncheck();
  await page.waitForFunction(()=>document.querySelectorAll('.fl-tile-label')[5]?.textContent==='Merge');
  const loupe=group.locator('.fl-lens-toggle');
  await loupe.click();await loupe.press('ArrowRight');
  assert.equal(await group.locator('.fl-lens canvas').count(),2);
  assert.match(await group.locator('.fl-crop-scope').innerText(),/65, 48 px/);
  const centre=await group.locator('.fl-lens canvas').first().evaluate(n=>n.getContext('2d').getImageData(12,12,1,1).data[0]);
  const firstPixel=f1.buffer.readUInt32LE(10+5*12+8);
  assert.equal(centre,Math.round(f1.buffer.readUInt16LE(firstPixel+2*(48*128+65))*255/65535));
  await shot('native-loupe');await loupe.click();assert.deepEqual(await pixels(),coloured);
  const secondInk=page.locator('.fl-channel input[type=color]').nth(1),originalInk=await secondInk.inputValue();
  const setInk=value=>secondInk.evaluate((el,v)=>{el.value=v;el.dispatchEvent(new Event('input',{bubbles:true}));},value);
  await setInk('#447bff');
  const tryInk=page.locator('#fluoTryColours');
  await tryInk.waitFor();const sameInk=await pixels();await shot('merge-colours');
  await page.locator('#fluoMerged').uncheck();await tryInk.waitFor({state:'hidden'});
  await page.locator('#fluoMerged').check();await tryInk.waitFor();
  await tryInk.click();assert.ok(await page.locator('#fluoConfirm').isDisabled());
  assert.equal(await secondInk.inputValue(),'#447bff');
  const sampleInk=await pixels();assert.notEqual(sampleInk[2],sameInk[2]);
  await shot('preview-merge-colours');
  await page.locator('#fluoKeepColours').click();assert.deepEqual(await pixels(),sameInk);
  await tryInk.click();await page.locator('#fluoAcceptColours').click();
  assert.ok(await tryInk.isHidden());assert.notEqual(await secondInk.inputValue(),'#447bff');
  assert.deepEqual(await pixels(),sampleInk);
  await setInk(originalInk);
  await page.waitForFunction(uri=>document.querySelectorAll('.fl-tile canvas')[2]?.toDataURL()===uri,coloured[2]);
  assert.deepEqual(await pixels(),coloured);
  await group.locator('.fl-compare').click();
  const raw=await pixels();assert.notEqual(raw[0],coloured[0]);assert.notEqual(raw[1],coloured[1]);
  assert.deepEqual(raw.slice(2),coloured.slice(2));
  await group.locator('.fl-compare').click();assert.deepEqual(await pixels(),coloured);
  await tiles.first().hover();assert.equal(await group.locator('.fl-probe:visible').count(),3);
  assert.match(await group.locator('.fl-crop-scope').innerText(),/原始值.*DAPI.*FITC/);
  await page.locator('#fluoMono').check();
  await page.waitForFunction(uri=>document.querySelector('#fluoPreview canvas').toDataURL()!==uri,coloured[0]);
  const mono=await pixels();assert.notEqual(mono[0],coloured[0]);assert.equal(mono[2],coloured[2]);
  await page.locator('#fluoClip').check();
  await page.locator('.fl-channel input[type=number]').nth(1).fill('1000');
  await page.locator('.fl-clipped.fl-outside').first().waitFor();await shot('clipping');
  await page.locator('#fluoClip').uncheck();
  await page.locator('.fl-channel input[type=number]').nth(1).fill('65535');
  await page.waitForFunction(uri=>document.querySelector('#fluoPreview canvas').toDataURL()===uri,mono[0]);
  await shot('fluo-before');const r=await tiles.first().boundingBox();
  await page.mouse.move(r.x+r.width*.15,r.y+r.height*.15);await page.mouse.down();await page.mouse.move(r.x+r.width*.85,r.y+r.height*.85,{steps:6});
  assert.equal(await page.locator('.fl-group').first().locator('.fl-roi').count(),3);
  assert.equal(await page.locator('.fl-group').last().locator('.fl-roi').count(),0);
  assert.match(await page.locator('.fl-crop-scope').first().innerText(),/DAPI.*FITC.*Merge/);
  assert.match(await page.locator('.fl-range-scope').first().innerText(),/2 个视野/);
  await page.mouse.up();assert.equal(await page.locator('.fl-roi').count(),0);
  await page.locator('.fl-group button').first().waitFor();
  const dims=await tiles.evaluateAll(ns=>ns.map(n=>n.width));assert.ok(dims[0]<128);assert.deepEqual(dims,[dims[0],dims[0],dims[0],128,128,128]);
  // The common 50 μm bar fits the intact field but exceeds the cropped width.
  const wt=page.locator('.fl-group[data-sample="WT"]');
  const beforePan=await pixels();
  await wt.locator('.fl-pan-toggle').click();
  const cropBox=await tiles.first().boundingBox();
  await page.mouse.move(cropBox.x+cropBox.width*.30,cropBox.y+cropBox.height*.5);await page.mouse.down();
  await page.mouse.move(cropBox.x+cropBox.width*.45,cropBox.y+cropBox.height*.55,{steps:5});await page.mouse.up();
  const afterPan=await pixels();
  for(let i=0;i<3;i++)assert.notEqual(afterPan[i],beforePan[i]);
  assert.deepEqual(afterPan.slice(3),beforePan.slice(3));
  assert.deepEqual(await tiles.evaluateAll(ns=>ns.map(n=>n.width)),dims);
  await page.locator('#fluoBar').fill('50');await wt.locator('.fl-alert').waitFor();
  assert.equal(await tiles.count(),6);assert.equal(await wt.locator('.fl-bar').count(),0);assert.equal(await page.locator('.fl-bar').count(),3);
  assert.ok(await apply.isDisabled());assert.match(await wt.locator('.fl-alert').innerText(),/μm.*μm/);await shot('row-limit');
  await wt.locator('.fl-row-bar input').fill('10');await wt.locator('.fl-set-row-bar').click();
  assert.equal(await wt.locator('.fl-bar').first().textContent(),'10 μm');
  assert.equal(await page.locator('.fl-bar').last().textContent(),'50 μm');
  await page.keyboard.press('Escape');await dlg.waitFor({state:'hidden'});await open();await tiles.nth(5).waitFor();
  await page.locator('#fluoDraftNotice').waitFor();assert.equal(await page.locator('.fl-source').count(),4);
  assert.equal(await page.locator('#fluoPitch').inputValue(),'0.5');assert.equal(await page.locator('#fluoBar').inputValue(),'50');
  assert.deepEqual(await tiles.evaluateAll(ns=>ns.map(n=>n.width)),dims);assert.equal(await page.locator('.fl-bar').first().innerText(),'10 μm');
  assert.ok(!await page.locator('#fluoConfirm').isChecked());
  await page.locator('#fluoBar').fill('10');
  await page.waitForFunction(()=>document.querySelectorAll('.fl-bar')[5]?.textContent==='10 μm');
  await wt.locator('.fl-reset-row-bar').click();
  // Relabel one input at a time, including a temporary name while swapping
  // the two rows. Image coordinates must follow the files, not the names.
  const beforeSwap=await pixels();
  const relabel=async(i,value)=>{for(const j of [i,i+1])await page.locator('[data-fl-sample="'+j+'"]').fill(value);};
  await relabel(0,'Tmp');await relabel(2,'WT');await relabel(0,'KO');
  await page.locator('.fl-group[data-sample="KO"]').first().waitFor();
  await page.waitForFunction(()=>document.querySelector('.fl-group')?.dataset.sample==='KO');
  assert.deepEqual(await pixels(),beforeSwap);
  assert.equal(await page.locator('#fluoReviewChanges').count(),0);
  await page.locator('#fluoChanges summary').click();await page.locator('#fluoRestoreNames').click();
  await page.locator('.fl-rename-field').first().click();
  await page.locator('.fl-rename-form input').fill('Control');
  await page.locator('.fl-rename-apply').click();
  assert.equal(await page.locator('[data-fl-sample="1"]').inputValue(),'Control');
  assert.deepEqual(await pixels(),beforeSwap);
  await page.locator('#fluoChanges summary').click();await page.locator('#fluoRestoreNames').click();
  const gamma=page.locator('.fl-channel input[type=number]').nth(2);
  await gamma.fill('1.5');await page.waitForFunction(()=>!!document.querySelector('#fluoConfirm')&&!document.querySelector('#fluoApply').matches(':enabled'));
  await page.waitForFunction(uri=>document.querySelectorAll('.fl-tile canvas')[2].toDataURL()!==uri,beforeSwap[2]);
  const withGamma=await pixels();
  await page.locator('.fl-rename-channel').first().click();await page.locator('.fl-rename-form input').fill('Nuclei');
  await page.locator('.fl-rename-apply').click();
  assert.equal(await gamma.inputValue(),'1.5');
  assert.equal(await page.locator('[data-fl-channel="2"]').inputValue(),'Nuclei');
  assert.deepEqual(await pixels(),withGamma);
  await page.locator('#fluoChanges summary').click();await page.locator('#fluoRestoreNames').click();
  await gamma.fill('1');await page.waitForFunction(uri=>document.querySelectorAll('.fl-tile canvas')[2].toDataURL()===uri,beforeSwap[2]);
  // Genuine regrouping must be acknowledged separately from a rename.
  await page.locator('[data-fl-sample="0"]').fill('KO');await page.locator('[data-fl-sample="2"]').fill('WT');
  await page.locator('#fluoReviewChanges').waitFor();
  await page.locator('#fluoConfirm').check();assert.ok(await apply.isDisabled());
  await page.locator('#fluoRestoreNames').click();
  assert.deepEqual(await pixels(),beforeSwap);
  await shot('fluo-crop');await keep();await shot('fluo-placed');
  const saved=await H.save(page);assert.equal(saved.state.order.length,6);assert.equal(saved.state.columns,3);
  const initialBatch=Object.values(saved.project.fluorescence.batches)[0];
  assert.equal(new Set(initialBatch.inputs.map(r=>r.fieldId)).size,2);
  assert.equal(new Set(initialBatch.inputs.map(r=>r.channelId)).size,2);
  assert.equal(Object.keys(saved.project.scientificSources).length,4);
  assert.equal(saved.project.scientificSources[H.sha(f1.buffer)].data,f1.buffer.toString('base64'));
  for(const [i,id]of saved.state.order.entries())assert.equal(saved.state.panels[id].scales[0].e1.calibration,dims[i]*.5);
  const sourceImage=page.locator('#artboard svg[data-panel="'+saved.state.order[0]+'"] image[data-key="e1"]');
  await sourceImage.click();await page.locator('[data-selection-action="fluorescence-group"]').click();
  await tiles.nth(5).waitFor();
  assert.equal(await page.locator('.fl-channel.fl-focused').getAttribute('data-channel'),'DAPI');
  assert.equal(await page.locator('.fl-group.fl-focused').getAttribute('data-sample'),'WT');
  await page.locator('#fluoJumpRanges').click();assert.ok(await inView(page.locator('.fl-channel.fl-focused input[type=number]').first()));
  await page.locator('#fluoClose').click();await dlg.waitFor({state:'hidden'});
  const mergeImage=page.locator('#artboard svg[data-panel="'+saved.state.order[5]+'"] image[data-key="e1"]');
  await mergeImage.dblclick();await dlg.waitFor();await tiles.nth(5).waitFor();
  assert.equal(await page.locator('.fl-group.fl-focused').getAttribute('data-sample'),'KO');
  assert.equal(await page.locator('.fl-source.fl-focused').count(),2);
  await page.locator('.fl-source.fl-focused .fl-original summary').first().click();
  await page.locator('.fl-original canvas').waitFor();await shot('source-review');
  await page.locator('#fluoClose').click();await dlg.waitFor({state:'hidden'});
  await mergeImage.click();await H.revealTool(page,'scaleDock');await page.locator('#scaleEqualBars').click();
  await page.locator('#scaleBatchLength').fill('5');await shot('equal-bars');
  assert.equal(await page.locator('#scaleBatchDialog input[type=checkbox]:checked').count(),6);
  await page.locator('#scaleBatchApply').click();await page.locator('#scaleBatchDialog').waitFor({state:'hidden'});
  const changed=await H.save(page);
  for(const [i,id]of changed.state.order.entries()){
   assert.equal(changed.state.panels[id].scales[0].e1.length,5);
   assert.equal(changed.state.panels[id].scales[0].e1.calibration,dims[i]*.5);
   assert.deepEqual(changed.state.panels[id].calibrationRecords,saved.state.panels[id].calibrationRecords);
  }
  await mergeImage.dblclick();await tiles.nth(5).waitFor();
  assert.equal(await page.locator('#fluoBar').inputValue(),'5');assert.ok(await page.locator('#fluoReplace').isChecked());
  await page.locator('.fl-channel input[type=number]').nth(1).fill('33500');
  await page.waitForTimeout(300);await keep();
  const reedited=await H.save(page);assert.equal(reedited.state.order.length,6);
  for(const [i,id] of reedited.state.order.entries()){
    assert.deepEqual(reedited.state.panels[id].scales,changed.state.panels[changed.state.order[i]].scales);
    assert.deepEqual(reedited.state.panels[id].calibrationRecords,changed.state.panels[changed.state.order[i]].calibrationRecords);
  }
  const revised=reedited.project.panels.find(p=>p.id===reedited.state.order[0]).analysis.fluorescence;
  assert.ok(reedited.project.fluorescence.batches[revised.batch].revision.changes.every(c=>c.kind==='same-plane'));
  assert.deepEqual(reedited.project.fluorescence.batches[revised.batch].inputs.map(r=>[r.fieldId,r.channelId]),initialBatch.inputs.map(r=>[r.fieldId,r.channelId]));
  await page.locator('#undo').click();assert.deepEqual((await H.save(page)).state.panels,changed.state.panels);
  await page.locator('#undo').click();assert.deepEqual((await H.save(page)).state.panels,saved.state.panels);
  await page.locator('#undo').click();assert.equal((await H.save(page)).state.order.length,1);
  await page.locator('#redo').click();assert.equal((await H.save(page)).state.order.length,6);
  await H.loadProject(page,saved);await open();await tiles.nth(5).waitFor();
  await wt.locator('.fl-pitch-toggle').click();
  await wt.locator('.fl-pitch-edit input').fill('.6');await wt.locator('.fl-pitch-apply').click();
  await page.locator('#fluoColumnLabels').check();await page.waitForTimeout(300);await keep();
  const compact=await H.save(page);
  const labels=await page.locator('#artboard text[data-key="e2"]').allTextContents();
  assert.equal(labels.filter(v=>v.includes('FITC')).length,1);assert.ok(labels.includes('KO'));
  for(const [i,id] of compact.state.order.entries())assert.ok(Math.abs(compact.state.panels[id].scales[0].e1.calibration-dims[i]*(i<3?.6:.5))<1e-7);
  const visibleTitles=()=>page.locator('#artboard text[data-key="e2"]').allTextContents();
  const fullTitles=['WT','KO'].flatMap(name=>['DAPI','FITC','Merge'].map(channel=>name+' · '+channel));
  await page.locator('#artboard image[data-key="e1"]').nth(4).click();
  await page.keyboard.press('Control+k');await page.locator('#commandQuery').fill('只导出这张图');
  await page.locator('#command-panel-picture').click();await page.locator('#imageExportDialog[open]').waitFor();
  assert.ok((await page.locator('#imageExportPreview text').allTextContents()).includes('KO · FITC'));
  await page.locator('#closeImageExport').click();assert.deepEqual(await visibleTitles(),labels);
  await H.revealTool(page,'columns');
  await page.locator('#rows').fill('3');await page.locator('#rows').press('Enter');
  await page.locator('#columns').selectOption('2');
  await page.waitForFunction(()=>document.querySelectorAll('#artboard text[data-key="e2"]')[5]?.textContent==='KO · Merge');
  assert.deepEqual(await visibleTitles(),fullTitles);await shot('reflow-titles');
  const reflow=await H.save(page);assert.equal(reflow.state.columns,2);
  assert.deepEqual(reflow.project.fluorescence,compact.project.fluorescence);
  await page.locator('#undo').click();assert.deepEqual(await visibleTitles(),labels);
  await page.locator('#redo').click();assert.deepEqual(await visibleTitles(),fullTitles);
  await H.loadProject(page,reflow);assert.deepEqual(await visibleTitles(),fullTitles);
  const reflowSVG=(await H.exportBytes(page,'export')).toString('utf8');
  for(const full of fullTitles)assert.ok(reflowSVG.includes('>'+full+'<'),full);
  const custom=structuredClone(reflow);delete custom.history;
  const hand=custom.state.panels[custom.state.order[4]];
  hand.edits[0]={e2:{text:'Custom channel title'}};
  hand.imageAdjustments={0:{e1:{mode:'fluorescence',strength:1,exposureEv:.25,temperature:0,tint:0,contrast:1,whiteBalance:[1,1,1]}}};
  await H.loadProject(page,custom);assert.equal((await visibleTitles())[4],'Custom channel title');
  assert.ok((await H.exportBytes(page,'export')).toString('utf8').includes('>Custom channel title<'));
  await page.locator('#openQualityWorkspace').click();await page.locator('#qualityScan').click();
  await page.locator('[data-issue="field-title"]').first().waitFor();
  await page.locator('[data-issue="channel-display"]').first().waitFor();
  assert.match(await page.locator('[data-issue="field-title"]').first().innerText(),/KO · FITC/);
  await page.locator('#qualityWorkspace .quality-heading button').click();
  await page.locator('#qualityWorkspace').waitFor({state:'hidden'});
  await H.loadProject(page,compact);await open();await tiles.nth(5).waitFor();
  assert.ok(await page.locator('#fluoColumnLabels').isChecked());
  assert.equal(await page.locator('#fluoPitch').inputValue(),'0.5');
  await wt.locator('.fl-pitch-toggle').click();assert.equal(await wt.locator('.fl-pitch-edit input').inputValue(),'0.6');
  await wt.getByRole('button',{name:'使用统一标定'}).click();await keep();
  const restored=await H.save(page);
  for(const [i,id] of restored.state.order.entries())assert.equal(restored.state.panels[id].scales[0].e1.calibration,dims[i]*.5);
  await open();await tiles.nth(5).waitFor();
  await wt.getByRole('button',{name:'本行比例尺'}).click();
  await wt.locator('.fl-row-bar input').fill('5');await wt.locator('.fl-set-row-bar').click();
  await page.locator('#fluoBar').fill('20');await page.waitForFunction(()=>document.querySelectorAll('.fl-bar')[5]?.textContent==='20 μm');
  assert.match(await page.locator('#fluoBarExceptions').innerText(),/1 行单独设置 · WT/);
  await keep();const split=await H.save(page);await H.loadProject(page,split);await open();await tiles.nth(5).waitFor();
  assert.equal(await page.locator('#fluoBar').inputValue(),'20');
  await page.locator('#fluoJumpScale').click();await shot('row-overrides');
  assert.ok(await inView(page.locator('#fluoUnifyBars')));
  await page.locator('#fluoUnifyBars').click();
  assert.ok(await page.locator('#fluoBarScope').isHidden());
  assert.deepEqual(await page.locator('.fl-bar').allTextContents(),Array(6).fill('20 μm'));
  await keep();const unified=await H.save(page);
  for(const [i,id]of unified.state.order.entries()){
    assert.equal(unified.state.panels[id].scales[0].e1.length,20);
    assert.deepEqual(unified.state.panels[id].calibrationRecords,split.state.panels[split.state.order[i]].calibrationRecords);
  }
  await page.locator('#undo').click();assert.deepEqual((await H.save(page)).state.panels,split.state.panels);
  await H.loadProject(page,saved);await open();await tiles.nth(5).waitFor();
  assert.ok(await page.locator('#fluoReplace').isChecked());
  assert.ok(await page.locator('#fluoMono').isChecked());assert.equal(await page.locator('#fluoClip').isChecked(),false);
  await page.locator('.fl-channel input[type=number]').nth(1).fill('32000');await page.waitForTimeout(240);await keep();
  const updated=await H.save(page);assert.equal(updated.state.order.length,6);
  assert.notEqual(updated.state.order[0],saved.state.order[0]);
  await page.locator('#undo').click();assert.deepEqual((await H.save(page)).state.order,saved.state.order);
  // Keep a user-selected separator while rebinding both the row and the title.
  const changeText=async(existing,next)=>{
    await page.locator('#artboard text[data-key]').filter({hasText:existing}).first().dblclick();
    const edit=page.locator('textarea.canvas-text-editor');await edit.waitFor();await edit.fill(next);await edit.press('Tab');await edit.waitFor({state:'hidden'});
  };
  await changeText('WT · DAPI','WT / DAPI');
  await changeText('WT · FITC','WT tissue: FITC');
  await page.locator('#artboard image[data-key="e1"]').first().dblclick();await tiles.nth(5).waitFor();
  await page.locator('.fl-rename-field').first().click();await page.locator('.fl-rename-form input').fill('Control');await page.locator('.fl-rename-apply').click();
  await page.locator('#fluoTitles').waitFor();await page.locator('#fluoConfirm').check();assert.ok(await apply.isDisabled());
  await page.locator('#fluoPending').click();
  assert.ok(await page.locator('#fluoTitles select').evaluate(el=>el===document.activeElement));
  await page.locator('#fluoTitles select').selectOption('sync');await shot('title-review');await keep();
  const renamed=await H.save(page);await H.loadProject(page,renamed);
  const visible=await page.locator('#artboard text[data-key]').allTextContents();
  assert.ok(visible.includes('Control / DAPI'));assert.ok(visible.includes('Control · FITC'));assert.ok(!visible.includes('WT / DAPI'));
  const exported=(await H.exportBytes(page,'export')).toString('utf8');
  assert.ok(exported.includes('Control / DAPI')&&!exported.includes('>WT / DAPI<'));
  // A single bar's style belongs to that bar. Physical width applies to
  // the registered field, including the merge, never to unrelated rows.
  await H.loadProject(page,saved);
  const calibration=page.locator('#scaleCalibration'),review=page.locator('.inset-scale-review[open]');
  await page.locator('#artboard [data-scale-owner] text').first().click();
  assert.equal(await page.locator('#scaleColor').inputValue(),'#ffffff');
  await page.locator('#applyScale').click();
  assert.deepEqual((await H.save(page)).state.panels,saved.state.panels);
  await calibration.fill('128');await calibration.press('Enter');
  await review.waitFor();assert.match(await review.innerText(),/DAPI[\s\S]+FITC[\s\S]+Merge/);
  await review.locator('.inset-review-cancel').click();
  assert.deepEqual((await H.save(page)).state.panels,saved.state.panels);
  await calibration.fill('128');await page.locator('#applyScale').click();
  await review.waitFor();await shot('field-review');await review.locator('button.primary').click();
  const sync=await H.save(page);
  for(const [i,id]of sync.state.order.entries()){
   const p=sync.state.panels[id],prior=saved.state.panels[id],width=i<3?128:dims[i]*.5;
   assert.deepEqual(p.scales[0].e1,{...prior.scales[0].e1,calibration:width});
   assert.equal(p.calibrationRecords[0].e1.widthUm,width);
  }
  await page.locator('#undo').click();assert.deepEqual((await H.save(page)).state.panels,saved.state.panels);
  // Legacy files containing divergent channel widths must stay editable
  // while both preflight and the ordinary image export detect the issue.
  const bad=structuredClone(saved),first=bad.state.order[0];
  bad.state.panels[first]=sync.state.panels[first];
  bad.state.panels[first].scales[0].e1.color='#000000';
  delete bad.history;
  await H.loadProject(page,bad);await page.locator('#boundReview').waitFor();
  await page.locator('#openQualityWorkspace').click();await page.locator('#qualityScan').click();
  await page.locator('[data-issue="field-calibration"]').first().waitFor();
  await page.locator('[data-issue="field-calibration"] button').first().click();
  await page.locator('#checkFieldWidth').waitFor();await page.keyboard.press('Escape');
  await page.locator('#exportMenu summary').click();await page.locator('#deliverPicture').click();
  await page.locator('#checkFieldWidth').waitFor();await shot('conflict');
  await page.locator('#checkFieldWidth').click();await calibration.fill(String(dims[0]*.5));
  await page.locator('#applyScale').click();await review.locator('button.primary').click();
  await page.locator('#boundReview').waitFor({state:'hidden'});
  await page.locator('#scaleWhite').click();await page.locator('#scaleWhite').waitFor({state:'hidden'});
  assert.deepEqual((await H.save(page)).state.panels,saved.state.panels);
  assert.ok((await H.exportBytes(page,'export')).length>0);

  await H.newProject(page,'Identical pixels');await open();
  // Legitimate TIFF offset padding changes the file digest, not the pixels.
  const duplicate=tiff('KO_DAPI.tif'),offset=10+5*12+8,at=duplicate.buffer.readUInt32LE(offset);
  duplicate.buffer=Buffer.concat([duplicate.buffer.subarray(0,at),Buffer.alloc(8),duplicate.buffer.subarray(at)]);
  duplicate.buffer.writeUInt32LE(at+8,offset);
  await files([f1,f2,duplicate,f4],4);await page.locator('#fluoReuseConfirm').waitFor();
  assert.equal(await page.locator('.fl-reuse-list button').count(),2);
  await page.locator('#fluoConfirm').check();assert.ok(await apply.isDisabled());await shot('reused-pixels');
  await page.setViewportSize({width:390,height:844});await page.locator('#fluoPending').click();
  assert.ok(await dlg.evaluate(el=>el.clientWidth+1>=el.scrollWidth));await shot('review-narrow');
  await page.setViewportSize({width:1280,height:740});
  await page.locator('#fluoReuseConfirm').check();await keep();
  const checked=await H.save(page);assert.ok(Object.values(checked.project.fluorescence.batches)[0].reuseChecked);
  await H.newProject(page,'OME test');await open();
  await files([tiff('Purple_A.tif'),tiff('Orange_A.tif',2)],2);
  await page.locator('.fl-rules summary').click();await page.locator('#fluoRule').selectOption('first_');
  await page.locator('#fluoAssign').click();await tiles.nth(2).waitFor();
  assert.equal(await page.locator('[data-fl-channel="0"]').inputValue(),'Purple');
  assert.equal(await page.locator('[data-fl-sample="1"]').inputValue(),'A');
  await page.locator('#fluoReset').click();
  await files([tiff('Field.ome.tif',4,2)],2);assert.ok(await apply.isDisabled());
  await page.locator('.fl-source select').nth(0).selectOption('2');await page.locator('.fl-source select').nth(1).selectOption('1');
  await page.getByText(/Z\/T 不一致/).waitFor();assert.ok(await apply.isDisabled());
  await page.locator('.fl-source select').nth(1).selectOption('3');await tiles.nth(2).waitFor();
  await page.locator('#fluoBar').fill('5');await page.locator('.fl-bar').first().waitFor();await shot('fluo-ome');await keep();
  const ome=await H.save(page);assert.equal(ome.state.order.length,3);
  for(const id of ome.state.order)assert.equal(ome.state.panels[id].calibrationRecords[0].e1.pixelUm,.25);
  const info=Object.values(ome.project.fluorescence.batches)[0];assert.deepEqual(info.inputs.map(r=>r.page),[2,3]);
  assert.equal(info.channels[0].name,'DAPI');assert.equal(info.channels[1].name,'FITC');
  const original=await page.evaluate(async()=>{
   const c=document.createElement('canvas');c.width=c.height=48;
   const ctx=c.getContext('2d');ctx.fillStyle='#719237';ctx.fillRect(0,0,48,48);return c.toDataURL().split(',')[1];
  });
  await H.newProject(page,'RGB');await page.locator('#language').selectOption('en');await open();
  const png={name:'Field_Red.png',mimeType:'image/png',buffer:Buffer.from(original,'base64')};
  await files([png],1);await page.getByText(/Select an RGB component/).waitFor();
  await page.locator('.fl-source select').first().selectOption('0');
  await page.getByRole('button',{name:'Add component'}).click();
  await page.locator('.fl-source select').last().selectOption('1');
  await page.locator('[data-fl-channel="1"]').fill('Green');await tiles.nth(2).waitFor();
  const color=page.locator('.fl-channel input[type=color]').first();
  await color.evaluate(el=>{el.value='#ff0000';el.dispatchEvent(new Event('input'));});
  await page.waitForFunction(()=>document.querySelector('.fl-tile canvas').getContext('2d').getImageData(0,0,1,1).data[1]===0);
  await keep();const rgb=await H.save(page);
  assert.equal(rgb.project.fluorescence.sources[H.sha(png.buffer)].data,original);
  await H.loadProject(page,rgb);await open();await tiles.nth(2).waitFor();assert.equal(await color.inputValue(),'#ff0000');
  await page.locator('#fluoReset').click();await page.locator('#fluoClose').click();await dlg.waitFor({state:'hidden'});
  assert.deepEqual((await H.save(page)).state,rgb.state);
  const tampered=await page.evaluate(async owner=>{
   const src=Object.values(owner.fluorescence.sources)[0];src.data='AAAA'+src.data.slice(4);
   try{await StudioFluorescence.verify(owner);return false;}catch{return true;}
  },rgb.project);
  assert.ok(tampered);
  assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);
  console.log('PASS offline 16-bit fluorescence, missing/duplicate files, decoded reuse, compact titles, native pixel loupe, merge colour preview, title rebind and SVG, session drafts, synchronized crop, row bars, OME Z/C mapping, RGB split and recolor, save/reopen, tamper detection, cancel, edit and undo');
 }catch(e){await shot('fluo-failure');console.error(errors,await dlg.count()?await dlg.innerText():await page.locator('#status').innerText());throw e;}
 finally{await context.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
