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
  await page.locator('#fluoPitch').fill('0.5');await page.locator('#fluoBar').fill('10');await page.locator('.fl-bar').first().waitFor();
  const pixels=()=>tiles.evaluateAll(ns=>ns.map(n=>n.toDataURL()));
  assert.equal(await page.locator('.fl-histogram').count(),4);
  const coloured=await pixels();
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
  await page.mouse.move(r.x+r.width*.15,r.y+r.height*.15);await page.mouse.down();await page.mouse.move(r.x+r.width*.85,r.y+r.height*.85,{steps:6});await page.mouse.up();
  await page.locator('.fl-group button').first().waitFor();
  const dims=await tiles.evaluateAll(ns=>ns.map(n=>n.width));assert.ok(dims[0]<128);assert.deepEqual(dims,[dims[0],dims[0],dims[0],128,128,128]);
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
  assert.ok(await page.locator('#fluoReplace').isChecked());
  assert.ok(await page.locator('#fluoMono').isChecked());assert.equal(await page.locator('#fluoClip').isChecked(),false);
  await page.locator('.fl-channel input[type=number]').nth(1).fill('32000');await page.waitForTimeout(240);await keep();
  const updated=await H.save(page);assert.equal(updated.state.order.length,6);
  assert.notEqual(updated.state.order[0],saved.state.order[0]);
  await page.locator('#undo').click();assert.deepEqual((await H.save(page)).state.order,saved.state.order);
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
  console.log('PASS offline 16-bit fluorescence, missing/duplicate files, synchronized crop, scale bars, OME Z/C mapping, RGB split and recolor, save/reopen, tamper detection, cancel, edit and undo');
 }catch(e){await shot('fluo-failure');console.error(errors,await dlg.count()?await dlg.innerText():await page.locator('#status').innerText());throw e;}
 finally{await context.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
