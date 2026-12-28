'use strict';
const {chromium}=require('playwright'),H=require('./test_studio_carbon_helpers.cjs');
const {fs,path,assert}=H,[,,url,outArg,mode='candidate']=process.argv,out=path.resolve(outArg);assert(outArg);
fs.mkdirSync(out,{recursive:true});
const fixture={href:'data:image/png;base64,'+fs.readFileSync(path.join(__dirname,'fixtures/feedback-five-image.png')).toString('base64')};
const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="500pt" height="300pt" viewBox="0 0 500 300"><image width="320" height="160" href="${fixture.href}"/><text x="30" y="230" font-family="Arial" font-size="20">Reference</text></svg>`;
const report={author:'a',mode,url,synthetic:true,cases:[]};
(async()=>{
const browser=await chromium.launch({headless:true,...(process.env.STUDIO_TIFF_BROWSER==='chromium'?{}:{channel:process.env.STUDIO_TIFF_BROWSER||'chrome'})});
async function run(name,action){
 const {context,page,errors,remote}=await H.browserPage(browser,{viewport:{width:1600,height:1000}}),result={name};
 try{await page.goto(url);await page.waitForFunction(()=>!document.body.inert);await page.locator('#language').selectOption('zh-CN');await H.newProject(page,'SYNTHETIC feedback '+name);await H.loadSvg(page,svg,'SYNTHETIC-'+name+'.svg');await action(page,result);result.errors=errors;result.remote=remote;assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);result.completed=true;}
 catch(e){result.error=e.message;result.completed=false;console.log(JSON.stringify(result));}
 finally{await page.screenshot({path:path.join(out,name+'.png'),timeout:5000,animations:'disabled'}).catch(()=>{});report.cases.push(result);console.log(JSON.stringify(result));await context.close();}
}
async function annotations(page){await page.locator('#drawerTaskbar [data-drawer-category="annotation"]').click();await page.locator('[data-drawer-tool="annotations"]').click();}
async function addText(page,value){
 await annotations(page);await page.locator('#overlayType').selectOption('text');const board=await page.locator('#artboard>svg').boundingBox();
 await page.mouse.click(board.x+board.width*.4,board.y+board.height*.65);
 const input=page.locator('.canvas-text-editor');await input.waitFor();await input.fill(value);await input.press('Enter');
 await page.waitForFunction(text=>[...document.querySelectorAll('[data-annotation] text')].some(n=>n.textContent===text),value);
 return page.locator('[data-annotation] text').filter({hasText:value});
}
await run('linked-scale-bar',async(page,r)=>{
 const image=page.locator('#artboard image[data-key]').first();
 const scale=async()=>{await page.locator('[data-drawer-category="annotation"]').click();await page.locator('[data-drawer-tool="scale-bar"]').click();};
 async function trace(x1,y1,x2,y2){
  await page.waitForFunction(()=>document.querySelector('#viewport').style.cursor==='crosshair');
  const b=await H.screenBox(image);
  await page.mouse.move(b.x+x1*b.width,b.y+y1*b.height);
  await page.mouse.down();await page.mouse.move(b.x+x2*b.width,b.y+y2*b.height,{steps:6});await page.mouse.up();
 }
 await H.clickSvg(page,image);await scale();
 await page.locator('#scaleDock .inset-calibrate').waitFor();
 assert(await page.locator('#scaleCalibration').isVisible());
 assert.equal(await page.locator('#scaleLength').inputValue(),'');
 assert(await page.locator('#applyScale').isDisabled());
 await H.revealTool(page,'imageInsetsControls');
 if(await page.locator('#imageToolsDialog[open]').count())await page.locator('#imageTool-inset').click();
 assert.equal(await page.locator('#imageInsetsControls #scaleCalibration').count(),1);
 if(!await page.evaluate(()=>document.querySelector('#viewport').style.cursor==='crosshair'))await page.locator('#imageInsetsControls .inset-primary').click();
 await trace(.12,.12,.35,.42);
 const bar=page.locator('[data-inset-scale]'),toggle=page.locator('#scaleDock [data-inset-control="scaleBar"]');
 await page.locator('[data-inset-window]').first().waitFor();
 await scale();
 assert(!await page.locator('#scaleCalibration').isVisible());
 assert(await toggle.isDisabled());assert(!await toggle.isChecked());assert.equal(await bar.count(),0);
 await page.locator('#scaleDock .inset-calibrate').click();
 await trace(.55,.85,.8,.85);
 await page.locator('.image-insets-dialog input').fill('25');
 await page.locator('.image-insets-dialog button.primary').click();
 await bar.waitFor();assert(await toggle.isChecked());
 await toggle.uncheck();assert.equal(await bar.count(),0);
 await toggle.check();await bar.waitFor();
 const picker=page.locator('#scaleDock [data-inset-control="scaleLengthUm"]'),review=page.locator('.inset-scale-review[open]');
 await picker.selectOption('10');
 const manual=await H.save(page),label=page.locator('#artboard [data-inset-scale-label]').first();
 const record=data=>Object.values(data.state.panels[data.state.order[0]].calibrationRecords[0])[0];
 assert.equal(record(manual).method,'two-point');assert.equal(record(manual).lengthUm,25);
 assert(Math.abs(record(manual).widthUm-100)<1);
 assert.equal(await label.textContent(),'10 μm');
 await page.locator('#drawerBack').click();await H.clickSvg(page,label);
 await picker.waitFor();assert.equal(await picker.inputValue(),'10');assert(!await page.locator('#scaleCalibration').isVisible());
 await page.locator('#scaleDock summary').click();
 await page.locator('#scaleDock input[type=number]').fill('40');
 await page.locator('#scaleDock .inset-calibrate-width').click();
 await review.waitFor();assert((await review.innerText()).includes('10 μm'));
 await review.locator('.inset-review-cancel').click();
 assert.deepEqual((await H.save(page)).state,manual.state);
 await page.locator('#scaleDock summary').click();
 await page.locator('#scaleDock input[type=number]').fill('40');
 await page.locator('#scaleDock .inset-calibrate-width').click();
 await review.locator('.primary').click();await review.waitFor({state:'hidden'});
 assert.equal(await label.textContent(),'2 μm');assert.equal(await picker.inputValue(),'auto');
 assert.equal((await H.save(page)).history.index,manual.history.index+1);
 await page.locator('#undo').click();assert.deepEqual((await H.save(page)).state,manual.state);
 await picker.selectOption('auto');
 await page.locator('#scaleDock summary').click();
 await page.locator('#scaleDock input[type=number]').fill('200');
 await page.locator('#scaleDock .inset-calibrate-width').click();
 await page.locator('#undo').click();
 const old=await H.save(page),panel=old.state.panels[old.state.order[0]];
 assert(Math.abs(Object.values(panel.imageCalibrations[0])[0]-100)<1);
 await page.locator('#redo').click();
 const saved=await H.save(page),p=saved.state.panels[saved.state.order[0]];
 assert.deepEqual(record(saved),{method:'width',widthUm:200});
 assert.equal(Object.values(p.imageCalibrations[0])[0],200);
 assert.equal(await bar.count(),1);
 const origin=await H.screenBox(image);
 await page.mouse.click(origin.x+origin.width*.1,origin.y+origin.height*.8);
 assert(await page.locator('#scaleCalibration').isVisible());
 assert.equal(await page.locator('#scaleCalibration').inputValue(),'200');
 assert.equal(await page.locator('#scaleLength').inputValue(),'50');
 assert(await page.locator('#applyScale').isEnabled());
 await page.locator('#scaleLength').fill('180');
 assert(await page.locator('.inset-scale-error').isVisible());
 assert(await page.locator('#applyScale').isDisabled());
 await page.locator('#scaleLength').fill('50');
 await page.locator('#applyScale').click();
 const added=await H.save(page);
 assert.equal(Object.values(added.state.panels[added.state.order[0]].scales[0])[0].length,50);
 await page.locator('#removeScale').click();
 const removed=await H.save(page);
 assert.equal(Object.values(removed.state.panels[removed.state.order[0]].imageCalibrations[0])[0],200);
 assert.equal(await bar.count(),1);
 await H.loadProject(page,saved);await bar.waitFor();
 assert.deepEqual((await H.save(page)).state,saved.state);
 const value=await page.locator('#artboard [data-inset-scale-label]').first().textContent();
 assert(value.includes('μm'));
 const exported=(await H.exportBytes(page,'export')).toString();
 assert(exported.includes(value));
 r.calibrationUndoAndReopen=true;
 // The source fields use the separate live-preview transaction. They must
 // offer the same review, without committing on input, blur or cancellation.
 await H.loadProject(page,manual);await bar.waitFor();
 const box=await H.screenBox(image);
 await page.mouse.click(box.x+box.width*.1,box.y+box.height*.8);
 await scale();await page.locator('#scaleLength').fill('5');await page.locator('#applyScale').click();
 const sourceBar=await H.save(page),widthField=page.locator('#scaleCalibration');
 assert.deepEqual(record(sourceBar),record(manual),'Adding a source bar must preserve the measured calibration');
 await widthField.fill('40');await widthField.press('Tab');await review.waitFor();
 await page.keyboard.press('Escape');await review.waitFor({state:'hidden'});
 assert.deepEqual((await H.save(page)).state,sourceBar.state);
 assert.equal(await label.textContent(),'10 μm');assert(Math.abs(Number(await widthField.inputValue())-100)<1);
 await widthField.fill('40');await widthField.press('Enter');await review.waitFor();
 await review.locator('select').selectOption('5');await review.locator('.primary').click();
 const confirmed=await H.save(page);assert.equal(confirmed.history.index,sourceBar.history.index+1);
 assert.deepEqual(record(confirmed),{method:'width',widthUm:40});
 assert.equal(await label.textContent(),'5 μm');assert.equal(confirmed.state.overlays.find(a=>a.type==='inset').scaleLengthUm,5);
 await page.locator('#undo').click();assert.deepEqual((await H.save(page)).state,sourceBar.state);
 await H.loadProject(page,confirmed);assert.equal(await label.textContent(),'5 μm');
 assert((await H.exportBytes(page,'export')).toString().includes('5 μm'));
 r.sourceAndInsetConflictReview=true;
});
await run('batch-calibration',async(page,r)=>{
 await H.loadSvg(page,svg,'SYNTHETIC-second.svg');
 await H.loadSvg(page,svg,'SYNTHETIC-third.svg');
 const select=async index=>{
  await H.clickSvg(page,page.locator('#artboard image[data-key]').nth(index));
  await page.locator('[data-drawer-category="annotation"]').click();
  await page.locator('[data-drawer-tool="scale-bar"]').click();
 };
 await select(0);
 await page.locator('#scaleCalibration').fill('100');await page.locator('#scaleLength').fill('10');
 await page.locator('#applyScale').click();
 const before=await H.save(page),refs=before.state.order;assert.equal(refs.length,3);
 const button=page.locator('#scaleDock .inset-batch'),modal=page.locator('.inset-batch-dialog');
 const boxes=modal.locator('.inset-batch-target'),apply=modal.locator('button.primary');
 await button.click();await modal.waitFor();assert.equal(await boxes.count(),2);
 assert.equal(await boxes.evaluateAll(list=>list.filter(n=>n.checked).length),0);
 await boxes.first().check();assert(await apply.isDisabled());
 await page.keyboard.press('Escape');await modal.waitFor({state:'hidden'});
 assert.deepEqual((await H.save(page)).state,before.state);
 await button.click();await boxes.first().check();await modal.locator('.inset-batch-confirm').check();await apply.click();
 const after=await H.save(page);assert.equal(after.history.index,before.history.index+1);
 const targets=refs.filter(id=>after.state.panels[id].imageCalibrations);
 assert.equal(targets.length,1);
 const target=after.state.panels[targets[0]],record=Object.values(target.calibrationRecords[0])[0];
 assert.equal(record.method,'batch');assert.equal(record.widthUm,100);assert.equal(record.fromMethod,'width');
 assert.equal(Object.values(target.imageCalibrations[0])[0],100);assert(!target.scales);
 for(const id of refs.filter(id=>!targets.includes(id)))assert.deepEqual(after.state.panels[id],before.state.panels[id]);
 await button.click();assert.equal(await modal.locator('.inset-batch-target:disabled').count(),1);await page.keyboard.press('Escape');
 await page.locator('#undo').click();assert.deepEqual((await H.save(page)).state,before.state);
 await H.loadProject(page,after);assert.deepEqual((await H.save(page)).state,after.state);
 r.selectedOnlyUndoReload=true;
});
await run('calibration',async(page,r)=>{
 const image=page.locator('#artboard image[data-key]');await H.clickSvg(page,image);await H.revealTool(page,'imageInsetsControls');if(await page.locator('#imageToolsDialog[open]').count()){await page.locator('#imageTool-inset').click();await page.keyboard.press('Escape');}await page.locator('#imageInsetsControls .inset-calibrate').click();
 await page.waitForFunction(()=>document.querySelector('#viewport').style.cursor==='crosshair');const box=await H.screenBox(image);
 await page.mouse.move(box.x+box.width*.3,box.y+box.height*.2);await page.mouse.down();await page.mouse.move(box.x+box.width*.3,box.y+box.height*.8,{steps:5});
 r.guide=await page.locator('[data-inset-gesture] polyline').getAttribute('points');
 // Native mouse coordinates can be rounded to physical pixels. Derive the
 // expected calibration from the actual painted segment, not ideal fractions.
 r.expectedCalibration=await page.locator('[data-inset-gesture] polyline').evaluate(n=>{const image=document.querySelector('#artboard image[data-key]'),matrix=image.getScreenCTM().inverse().multiply(n.getScreenCTM()),points=[...n.points].map(p=>new DOMPoint(p.x,p.y).matrixTransform(matrix));return image.width.baseVal.value*24/Math.hypot(points[1].x-points[0].x,points[1].y-points[0].y);});await page.mouse.up();
 try{await page.locator('.image-insets-dialog[open]').waitFor({timeout:1500});r.verticalDialog=true;r.pixelText=await page.locator('.image-insets-dialog').innerText();await page.screenshot({path:path.join(out,'calibration-preview.png')});await page.locator('.image-insets-dialog input').fill('24');await page.locator('.image-insets-dialog button.primary').click();const saved=await H.save(page);r.calibrations=saved.state.panels[saved.state.order[0]].imageCalibrations;assert(Math.abs(Object.values(r.calibrations[0])[0]-r.expectedCalibration)<.001,'Calibration matches the actual drawn segment');await page.locator('#undo').click();assert(!(await H.save(page)).state.panels[saved.state.order[0]].imageCalibrations);await H.loadProject(page,saved);assert.deepEqual((await H.save(page)).state,saved.state);}
 catch(e){r.verticalDialog=false;if(mode!=='baseline')throw e;}
});
await run('spaces',async(page,r)=>{
 const text=page.locator('#artboard text[data-key]').filter({hasText:'Reference'});await H.clickSvg(page,text,{clickCount:2});const input=page.locator('.canvas-text-editor');await input.fill('A   B  C');await input.press('Enter');
 r.native=await page.locator('#artboard text[data-key]').filter({hasText:'A   B  C'}).evaluate(n=>({text:n.textContent,chars:n.getNumberOfChars(),space:n.getAttribute('xml:space'),style:n.style.whiteSpace}));
 const annotation=await addText(page,'A   B  C');r.annotation=await annotation.evaluate(n=>({text:n.textContent,chars:n.getNumberOfChars(),space:n.getAttribute('xml:space'),style:n.style.whiteSpace}));
 if(mode!=='baseline'){assert.equal(r.native.chars,8);assert.equal(r.annotation.chars,8);const saved=await H.save(page),svg=await H.exportBytes(page,'export');assert.match(svg.toString(),/xml:space="preserve"/);await H.loadProject(page,saved);assert.deepEqual((await H.save(page)).state,saved.state);assert.equal(await page.locator('#artboard [data-annotation] text').evaluate(n=>n.getNumberOfChars()),8);}
});
await run('arrows',async(page,r)=>{
 r.options=await page.locator('#overlayType option').evaluateAll(nodes=>nodes.map(n=>n.value));
 if(!r.options.includes('arrow')){assert.equal(mode,'baseline');return;}
 await annotations(page);await page.locator('#overlayType').selectOption('arrow');const board=await page.locator('#artboard>svg').boundingBox();
 await page.mouse.move(board.x+board.width*.35,board.y+board.height*.3);await page.mouse.down();await page.mouse.move(board.x+board.width*.6,board.y+board.height*.5,{steps:4});await page.mouse.up();
 r.heads=await page.locator('#artboard [data-arrowhead]').count();r.overlays=(await H.save(page)).state.overlays;assert.equal(r.heads,1);const saved=await H.save(page);await H.loadProject(page,saved);assert.equal(await page.locator('#artboard [data-arrowhead]').count(),1);await annotations(page);await page.locator('#overlayType').selectOption('arrowBoth');const b=await page.locator('#artboard>svg').boundingBox();await page.mouse.move(b.x+b.width*.7,b.y+b.height*.7);await page.mouse.down();await page.mouse.move(b.x+b.width*.5,b.y+b.height*.8,{steps:3});await page.mouse.up();assert.equal(await page.locator('#artboard [data-arrowhead]').count(),3);await page.locator('#undo').click();assert.deepEqual((await H.save(page)).state,saved.state);const exported=await H.exportBytes(page,'export');assert.match(exported.toString(),/<polygon/);
});
await run('groups',async(page,r)=>{
 const text=await addText(page,'Group label');await H.clickSvg(page,page.locator('#artboard image[data-key]'),{modifiers:['Shift']});
 r.canGroup=await page.locator('#groupSelection').isEnabled();if(!r.canGroup){assert.equal(mode,'baseline');return;}
 await page.keyboard.press('Control+g');const grouped=await H.save(page);r.groups=grouped.state.objectGroups;
 await page.locator('#viewport').click({position:{x:5,y:5}});const image=page.locator('#artboard image[data-key]'),beforeI=await H.screenBox(image),beforeT=await H.screenBox(text);
 await page.mouse.move(beforeI.x+beforeI.width*.6,beforeI.y+beforeI.height*.5);await page.mouse.down();await page.mouse.move(beforeI.x+beforeI.width*.6+25,beforeI.y+beforeI.height*.5+12,{steps:3});await page.mouse.up();
 const afterI=await H.screenBox(image),afterT=await H.screenBox(text);r.delta={image:[afterI.x-beforeI.x,afterI.y-beforeI.y],text:[afterT.x-beforeT.x,afterT.y-beforeT.y]};r.history=(await H.save(page)).history.index-grouped.history.index;await page.screenshot({path:path.join(out,'group-preview.png')});
 assert(Math.abs(r.delta.image[0])>5);assert(Math.abs(r.delta.image[0]-r.delta.text[0])<1);assert(Math.abs(r.delta.image[1]-r.delta.text[1])<1);assert.equal(r.history,1);
 r.stage='reopen';const moved=await H.save(page);await page.locator('#undo').click();assert.deepEqual((await H.save(page)).state,grouped.state);await H.loadProject(page,moved);assert.deepEqual((await H.save(page)).state,moved.state);
 await H.clickSvg(page,page.locator('#artboard image[data-key]'));const corner=page.locator('[data-selection-resize="se"]');const c=await H.screenBox(corner),bi=await H.screenBox(page.locator('#artboard image[data-key]'));assert(c);await page.mouse.move(c.x+c.width/2,c.y+c.height/2);await page.mouse.down();await page.mouse.move(c.x+c.width/2+25,c.y+c.height/2+15,{steps:3});await page.mouse.up();const resized=await H.save(page);assert.equal(resized.history.index,moved.history.index+1);assert((await H.screenBox(page.locator('#artboard image[data-key]'))).width>bi.width);await page.locator('#undo').click();assert.deepEqual((await H.save(page)).state,moved.state);await H.clickSvg(page,page.locator('#artboard image[data-key]'));r.resizeOneUndo=true;
 r.stage='lock';await H.clickQuick(page,'quickLock');const locked=await H.save(page);assert(locked.state.overlays[0].locked);const members=locked.state.objectGroups[0],native=members.find(r=>r.kind==='element');assert(locked.state.panels[native.id].lockedElements[native.vi].includes(native.key));await page.keyboard.press('ArrowRight');assert.deepEqual((await H.save(page)).state,locked.state);
 await H.clickSvg(page,page.locator('#artboard image[data-key]'));r.stage='unlock';await H.clickQuick(page,'quickLock');await H.clickSvg(page,page.locator('#artboard image[data-key]'));await page.keyboard.press('Control+Shift+g');assert(!(await H.save(page)).state.objectGroups);
 await H.loadProject(page,moved);const bad=JSON.parse(JSON.stringify(moved));bad.state.objectGroups[0].push({...bad.state.objectGroups[0][0]});await H.loadProject(page,bad,'INVALID-duplicate-group.json',{expectReplacement:false});assert.deepEqual((await H.save(page)).state,moved.state);r.undoReopenLockUngroupInvalid=true;

});
await browser.close();fs.writeFileSync(path.join(out,'result.json'),JSON.stringify(report,null,2));if(mode!=='baseline'&&report.cases.some(c=>!c.completed))process.exitCode=1;
})().catch(e=>{console.error(e);process.exitCode=1});
