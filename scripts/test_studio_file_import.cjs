'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const {JSDOM}=require('jsdom');
const base=path.resolve(__dirname,'../skills/polish-sci-figures/assets/figure-studio'),source=fs.readFileSync(path.join(base,'studio.js'),'utf8'),helpers=require(path.join(base,'studio.js'));
const copy=value=>JSON.parse(JSON.stringify(value)),svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 80"><text x="4" y="18">Editable</text></svg>';
const file=(name,body=svg)=>({name,type:name.endsWith('.svg')?'image/svg+xml':'text/csv',size:body.length,text:async()=>body});
const tick=()=>new Promise(resolve=>setImmediate(resolve));
async function until(test){for(let i=0;i<80;i++){if(test())return;await tick();}throw Error('Expected import checkpoint did not arrive');}
function fixture(){
  const dom=new JSDOM(fs.readFileSync(path.join(base,'studio.html'),'utf8'),{url:'http://localhost/'}),w=dom.window,d=w.document;
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
  w.HTMLDialogElement.prototype.close=function(){if(!this.open)return;this.open=false;queueMicrotask(()=>this.dispatchEvent(new w.Event('close')));};
  const project=helpers.createBlankProject('1'.repeat(20),'Import test'),history=new helpers.History(project.initialState),messages=[],panes=[],staged=[],requests=[],timers=new Map();let timerSerial=0;
  const ctx={...helpers,copy,project,history,experienceTools:null,wbWorkspace:null,restoredWBDraft:null,wbDraftVersion:0,wbDraftKey:'',checkpoints:[],selectedPanel:'panel-0',selected:[],elementSelections:[],selectedAnnotations:[],selectedPanelLabel:null,selectedAlignmentGuide:null,panelSelection:[],layoutMode:true,boxSelect:true,contentSelection:'panel-0',original:true,dragging:null,
    PROJECT_FILE_LIMIT:200000000,confirm:()=>true,cancelPanelGesture:null,cancelSelectionGesture:null,cancelObjectGesture:null,setLabelSelection(ids){ctx.selectedPanelLabel=ids[0]||null;},migrateLabelHistory(){},saveSignature:()=>JSON.stringify(ctx.state()),render(){},
    document:d,window:w,FileReader:w.FileReader,Image:w.Image,XMLSerializer:w.XMLSerializer,NS:'http://www.w3.org/2000/svg',dataSerial:0,dataBusy:false,dataTimer:null,setTimeout:fn=>{timers.set(++timerSerial,fn);return timerSerial;},clearTimeout:id=>timers.delete(id),refreshDataExport(){},persist(){},paintDataValidation:()=>({valid:true}),
    $:id=>d.getElementById(id),T:(text,...args)=>text.replace(/\{(\d+)\}/g,(_,i)=>args[+i]),say:text=>messages.push(text),guard:fn=>(...args)=>Promise.resolve().then(()=>fn(...args)).catch(error=>messages.push(error.message)),
    localEngine:{endpoint:'/api/reflow',pdfEndpoint:'/api/import-pdf',token:'synthetic'},dataDrafts:{},StudioI18n:{language:'zh-CN',preserveDisplayNames(){}},captureProfile:()=>ctx.state().order.map(()=>null),StudioGalleryContracts:{compare:{required:['group','value'],'zh-CN':['Compare','Independent groups']}},templateCache:new Map(),templateStarters:{compare:{recipe:{family:'gallery',parameters:{view:'compare'}},rows:[['group','value'],['A','1']]}},chartName:name=>name,
    state:()=>ctx.history.current,panel:id=>ctx.project.panels.find(p=>p.id===id),variant:id=>ctx.panel(id).variants[ctx.state().panels[id].variant],validateProject(){},matchSizes:s=>s,commit:next=>ctx.history.commit(next),prepareTouchEditing(){},showPane:name=>panes.push(name),renderCanvas(){},
    sanitize:text=>new w.DOMParser().parseFromString(text,'image/svg+xml').documentElement,validateSvgImportFeatures:async()=>{},classifySvgContent:()=>({kind:'text-vector'}),showImportedContentNotice(){},svgContentSummary:()=>'',
    button(text,handler){const b=d.createElement('button');b.textContent=text;b.onclick=handler;return b;},
    stageDataText(text,delimiter){assert.equal(ctx.layoutMode,false);assert.equal(ctx.boxSelect,false);assert.equal(ctx.selected.length,0);assert.equal(ctx.elementSelections.length,0);const rows=helpers.parseDelimited(text,delimiter,true);staged.push({id:ctx.selectedPanel,rows});ctx.dataDrafts[ctx.selectedPanel]=rows;},
    engineFetch:async(url,options)=>{const body=JSON.parse(options.body);requests.push(body);if(body.action==='inspect')return {ok:true,json:async()=>({pdf:{pageCount:1}})};if(body.action==='page')return {ok:true,json:async()=>({pdf:{svg,widthPt:100,heightPt:80,pageCount:1,pageIndex:0,editable:{texts:1,paths:0,images:0},warnings:[]}})};return {ok:true,json:async()=>({panel:{name:'Data',recipe:body.recipe,table:{rows:body.rows},analysis:{},variants:[{name:'compare',svg,width:100,height:80,viewBox:[0,0,100,80]}]}})};}
  };
  ctx.StudioI18n.panelName=p=>p.name;
  Object.assign(ctx,{StudioPanelCommands:require(path.join(base,'panel-commands.js')),selectedEmptyCell:null,selectedLabelIds:()=>[]});
  // A background render now snapshots the same caches as the other asset transactions.
  Object.assign(ctx,{baseSvg:{},editableSourceCache:null,compactLayoutCache:new WeakMap(),compactMetricCache:null});
  vm.createContext(ctx);
  vm.runInContext(source.slice(source.indexOf('  function wbDraftFingerprint('),source.indexOf('  function wbExportPreview(')),ctx);
  vm.runInContext(source.slice(source.indexOf('  function serializeProjectFile('),source.indexOf('  function validatePayload(')),ctx);
  vm.runInContext(source.slice(source.indexOf('  function imageRectificationHrefs('),source.indexOf('  function baseSvg(')),ctx);
  vm.runInContext(source.slice(source.indexOf('  let imageDestination=null;'),source.indexOf('  let facetSplitRequest=')),ctx);
  vm.runInContext(source.slice(source.indexOf('  function installAsset('),source.indexOf('  let insertionCell=')),ctx);
  vm.runInContext(source.slice(source.indexOf('  async function openProjectFile('),source.indexOf("  $('dimensions').onclick=")),ctx);
  vm.runInContext(source.slice(source.indexOf('  async function recomputeData('),source.indexOf("  $('addDataRow').onclick=")),ctx);
  return {ctx,w,d,messages,panes,staged,requests,timers,close:()=>w.close()};
}
let count=0;
async function test(name,fn){
  // An unresolved import dialog alone cannot keep the Node event loop alive.
  const pending=()=>{console.error('Incomplete import scenario: '+name);process.exitCode=1;};
  process.once('beforeExit',pending);
  try{await fn();count++;console.log('PASS '+name);}finally{process.off('beforeExit',pending);}
}
(async()=>{
await test('batch SVG replaces only blank placeholder, appends rows in one undo per file, and exits arrange mode',async()=>{
 const f=fixture(),c=f.ctx;await c.importFiles([file('one.svg'),file('two.svg'),file('three.svg')]);
 assert.equal(c.state().order.length,3);assert.equal(c.state().grid.rows,3);assert.equal(c.history.states.length,4);assert.equal(c.layoutMode,false);assert.equal(c.boxSelect,false);assert.equal(c.contentSelection,null);assert.equal(f.d.getElementById('scope').value,'panel');
 assert.deepEqual(c.state().order.map(id=>c.panel(id).name),['one.svg','two.svg','three.svg']);
 c.history.undo();assert.equal(c.state().order.length,2);assert.equal(c.state().grid.rows,2);c.history.redo();assert.equal(c.state().order.length,3);f.close();
});
await test('drop on an occupied cell adds a new panel while an explicit replace affects only the first file',async()=>{
 const f=fixture(),c=f.ctx;await c.importFiles([file('original.svg')]);const original=c.selectedPanel;
 const event=new f.w.Event('drop',{bubbles:true,cancelable:true});Object.defineProperty(event,'dataTransfer',{value:{types:['Files'],files:[file('dropped.svg')]}});
 c.droppedFiles(event,{row:0,col:0},original);event.dataTransfer.files=[];await until(()=>c.state().order.length===2);await tick();assert.equal(c.panel(original).name,'original.svg');assert.ok(c.state().order.includes(original));
 await c.importFiles([file('replace.svg'),file('append.svg')],{oldId:original,projectId:c.project.id,history:c.history});assert.equal(c.state().order.length,3);assert.ok(!c.state().order.includes(original));assert.ok(event.defaultPrevented);f.close();
});
for(const skip of ['unreadable SVG','cancelled PDF'])await test('keep the original panel after a skipped first file ('+skip+') and append the next image',async()=>{
 const f=fixture(),c=f.ctx;
 try{
  await c.importFiles([file('A.svg'),file('B.svg')]);
  const before=copy(c.state()),index=c.history.index,oldId=before.order[1];
  const first=skip==='unreadable SVG'?file('broken.svg','<svg/>'):new f.w.File(['%PDF-synthetic'],'first.pdf',{type:'application/pdf'});
  const pending=c.importFiles([first,file('append.svg')],{oldId,projectId:c.project.id,history:c.history});
  if(skip==='cancelled PDF'){
   const dialog=c.$('pdfImportDialog');await until(()=>dialog.open);dialog.close();
  }
  await pending;
  assert.deepEqual(c.state().order.map(id=>c.panel(id).name),['A.svg','B.svg','append.svg']);
  assert.deepEqual(c.state().order.slice(0,2),before.order);
  assert.deepEqual(c.state().grid.places[oldId],before.grid.places[oldId]);
  assert.equal(c.history.index,index+1);c.history.undo();assert.deepEqual(c.state(),before);
 }finally{f.close();}
});
await test('a rejected replacement commit restores the project, active selection and original asset',async()=>{
 const f=fixture(),c=f.ctx;
 try{
  await c.importFiles([file('A.svg'),file('B.svg')]);
  const project=c.project,oldId=c.selectedPanel,history=copy(c.history.toJSON());
  c.commit=()=>false;
  await c.importFiles([file('reject.svg')],{oldId,projectId:project.id,history:c.history});
  assert.equal(c.project,project);assert.equal(c.selectedPanel,oldId);
  assert.deepEqual(copy(c.history.toJSON()),history);
  assert.match(f.messages.at(-1),/已保留原图/);
 }finally{f.close();}
});
for(const timing of ['before choosing','while decoding'])await test('explicit replacement respects content locked '+timing,async()=>{
 const f=fixture(),c=f.ctx;
 try{
  await c.importFiles([file('A.svg'),file('B.svg')]);
  const id=c.selectedPanel,picker=c.$('imageFile'),owner=c.project;
  let opened=0,release,pending;picker.click=()=>{opened++;};
  if(timing==='while decoding'){
   c.$('importImage').click();assert.equal(opened,1);
   const late={...file('late.svg'),text:()=>new Promise(resolve=>{release=resolve;})};
   Object.defineProperty(picker,'files',{value:[late]});pending=picker.onchange();await until(()=>release);
  }
  const next=copy(c.state());next.panels[id].lockedElements={0:['e1']};c.history.commit(next);
  assert.equal(c.StudioPanelCommands.lockedReason(c.state(),id),'content-locked');
  const history=copy(c.history.toJSON()),messages=f.messages.length;
  if(pending){release(svg);await pending;}
  else{c.$('importImage').click();assert.equal(opened,0);}
  assert.ok(f.messages.length>messages,'the lock must be reported to the user');assert.equal(c.project,owner);
  assert.equal(c.selectedPanel,id);assert.deepEqual(copy(c.history.toJSON()),history);
 }finally{f.close();}
});
await test('swap requires a single selected panel and cancelling restores the normal batch and table picker',async()=>{
 const f=fixture(),c=f.ctx,picker=c.$('imageFile'),quick=c.$('quickSwapImage'),opened=[];
 try{
  const normal=picker.accept;picker.click=()=>opened.push({multiple:picker.multiple,accept:picker.accept});
  await c.importFiles([file('A.svg'),file('B.svg')]);
  const state=copy(c.state());state.grid.rows++;c.history.commit(state);
  const history=copy(c.history.toJSON()),id=c.selectedPanel;
  c.panelSelection=[...state.order];c.syncSwapButton();assert.equal(quick.disabled,true);c.$('importImage').click();
  c.panelSelection=[];c.selectedEmptyCell={row:2,col:0};c.syncSwapButton();assert.ok(quick.hidden||quick.disabled);c.$('importImage').click();
  assert.equal(opened.length,0);
  c.selectedEmptyCell=null;c.panelSelection=[id];c.syncSwapButton();
  assert.ok(!quick.hidden&&!quick.disabled);quick.click();assert.equal(opened.length,1);
  assert.equal(opened[0].multiple,false);assert.match(opened[0].accept,/image\/png/);assert.match(opened[0].accept,/\.pdf/);
  assert.doesNotMatch(opened[0].accept,/json|csv|tsv|xlsx|spreadsheet|tab-separated/i);
  picker.dispatchEvent(new f.w.Event('cancel'));
  assert.equal(picker.multiple,true);assert.equal(picker.accept,normal);
  assert.deepEqual(copy(c.history.toJSON()),history);
  c.$('importFiles').click();assert.deepEqual(opened[1],{multiple:true,accept:normal});
  for(const ext of ['.xlsx','.csv','.tsv','.json'])assert.ok(opened[1].accept.includes(ext));
  Object.defineProperty(picker,'files',{value:[file('C.svg'),file('D.svg')]});await picker.onchange();
  assert.deepEqual(c.state().order.map(k=>c.panel(k).name),['A.svg','B.svg','C.svg','D.svg']);
 }finally{f.close();}
});
await test('a swap picker cannot submit multiple files or discard unapplied data',async()=>{
 const f=fixture(),c=f.ctx,picker=c.$('imageFile');let opened=0;
 try{
  await c.importFiles([file('original.svg')]);
  const id=c.selectedPanel,owner=c.project,history=copy(c.history.toJSON());
  picker.click=()=>{opened++;};c.$('importImage').click();assert.equal(opened,1);
  Object.defineProperty(picker,'files',{value:[file('wrong.svg'),file('extra.svg')]});
  const messages=f.messages.length;await picker.onchange();assert.ok(f.messages.length>messages);
  const draft=[['group','value'],['A','4']];c.dataDrafts[id]=copy(draft);
  c.$('importImage').click();assert.equal(opened,1);assert.deepEqual(c.dataDrafts[id],draft);
  assert.equal(c.project,owner);assert.deepEqual(copy(c.history.toJSON()),history);
 }finally{f.close();}
});
await test('explicit image replacement rejects projects and tables before dispatch, including mixed batches',async()=>{
 const f=fixture(),c=f.ctx;
 try{
  await c.importFiles([file('original.svg')]);
  const project=c.project,history=c.history,oldId=c.selectedPanel,before=copy(history.toJSON());
  let reads=0,dispatches=0;
  c.routeTableInput=c.openQueuedDataImport=c.openProjectFile=async()=>{dispatches++;return false;};
  for(const name of ['other.json','data.XLSX','data.csv','data.tsv']){
   const bad={...file(name),text:async()=>{reads++;return '';}};
   for(const files of [[bad],[file('unexpected.svg'),bad]]){
    await assert.rejects(c.importFiles(files,{oldId,projectId:project.id,history}),e=>e.name==='Error'&&Boolean(e.message));
    assert.equal(c.project,project);assert.equal(c.history,history);assert.equal(c.selectedPanel,oldId);
    assert.deepEqual(copy(history.toJSON()),before);assert.equal(dispatches,0);assert.equal(reads,0);
   }
  }
  assert.equal(f.staged.length,0);assert.equal(f.requests.length,0);
 }finally{f.close();}
});
await test('protected OS transfer detection does not inspect inaccessible file contents during dragover',async()=>{
 const f=fixture(),c=f.ctx;let reads=0;const transfer={types:[],files:[],items:[{kind:'file',type:'application/pdf',getAsFile(){reads++;return file('study.pdf');}}]};
 assert.equal(c.importHasFiles({dataTransfer:transfer}),true);assert.equal(c.fileDropKind(transfer),'figure');assert.equal(reads,0);for(const type of ['application/octet-stream','text/plain',''])assert.equal(c.fileDropKind({items:[{kind:'file',type}]}),'unknown','generic protected MIME must remain droppable');assert.equal(c.importHasFiles({dataTransfer:{types:[],files:[file('image.svg')]}}),true);assert.equal(c.importHasFiles({dataTransfer:{types:['text/plain'],items:[{kind:'string'}]}}),false);assert.equal(c.importHasFiles({}),false);f.close();
});
await test('OS items fallback is snapshotted synchronously before the browser clears its protected transfer',async()=>{
 const f=fixture(),c=f.ctx,event=new f.w.Event('drop',{bubbles:true,cancelable:true}),transfer={types:[],files:[],items:[{kind:'file',type:'image/svg+xml',getAsFile:()=>file('from-folder.svg')}]};Object.defineProperty(event,'dataTransfer',{value:transfer});
 f.d.querySelector('header').dispatchEvent(event);transfer.items=[];await until(()=>c.panel(c.selectedPanel)?.name==='from-folder.svg');assert.equal(event.defaultPrevented,true);assert.equal(c.state().order.length,1);f.close();
});
await test('files dropped onto header or sidebar import instead of being silently swallowed',async()=>{
 const f=fixture(),c=f.ctx;await c.importFiles([file('kept.svg')]);const old=c.selectedPanel;const event=new f.w.Event('drop',{bubbles:true,cancelable:true});Object.defineProperty(event,'dataTransfer',{value:{types:['Files'],files:[file('sidebar.svg')]}});
 f.d.querySelector('aside').dispatchEvent(event);await until(()=>c.state().order.length===2);assert.equal(c.panel(old).name,'kept.svg');assert.equal(c.panel(c.selectedPanel).name,'sidebar.svg');assert.equal(event.defaultPrevented,true);f.close();
});
await test('a dropped editable PDF uses the existing local page preview and applies without a native picker',async()=>{
 const f=fixture(),c=f.ctx,pdf=new f.w.File(['%PDF-synthetic'],'dragged.pdf',{type:'application/pdf'}),event=new f.w.Event('drop',{bubbles:true,cancelable:true});Object.defineProperty(event,'dataTransfer',{value:{types:[],items:[{kind:'file',type:'application/pdf',getAsFile:()=>pdf}],files:[]}});
 f.d.getElementById('viewport').dispatchEvent(event);await until(()=>!f.d.getElementById('applyPdfImport').disabled);assert.equal(f.requests[0].action,'inspect');assert.equal(f.d.getElementById('pdfImportDialog').open,true);await f.d.getElementById('applyPdfImport').onclick();await until(()=>c.panel(c.selectedPanel).name==='dragged.pdf');assert.equal(event.defaultPrevented,true);f.close();
});
await test('project JSON drag restores the entire saved workspace after confirmation and clears old selection targets',async()=>{
 const f=fixture(),c=f.ctx,restored=helpers.createBlankProject('2'.repeat(20),'Folder project'),payload={project:restored,state:restored.initialState,history:new helpers.History(restored.initialState).toJSON(),checkpoints:[],dataDrafts:{}};let confirmed=0;c.confirm=()=>{confirmed++;return true;};c.selected=['e1'];c.elementSelections=[{id:'panel-0',vi:0,keys:['e1']}];c.selectedAnnotations=['old-overlay'];c.selectedPanelLabel='panel-0';
 const event=new f.w.Event('drop',{bubbles:true,cancelable:true});Object.defineProperty(event,'dataTransfer',{value:{types:['Files'],files:[file('saved-project.json',JSON.stringify(payload))]}});f.d.querySelector('header').dispatchEvent(event);await until(()=>c.project.id===restored.id);assert.equal(confirmed,1);assert.equal(c.project.title,'Folder project');assert.equal(c.history.states.length,1);assert.equal(c.elementSelections.length,0);assert.equal(c.selectedAnnotations.length,0);assert.equal(c.selectedPanelLabel,null);assert.equal(c.layoutMode,false);assert.equal(c.boxSelect,false);assert.match(f.messages.at(-1),/工程已恢复/);f.close();
});
await test('project replacement cancellation preserves workspace and does not append accompanying images',async()=>{
 const f=fixture(),c=f.ctx,original=c.project,history=c.history,restored=helpers.createBlankProject('2'.repeat(20),'Cancelled'),payload={project:restored,state:restored.initialState,checkpoints:[]};c.confirm=()=>false;await c.importFiles([file('cancel.json',JSON.stringify(payload)),file('not-imported.svg')]);assert.equal(c.project,original);assert.equal(c.history,history);assert.equal(c.state().order.length,1);assert.equal(c.project.panels.length,1);f.close();
});
await test('one project plus figures opens the project once and appends figures to its new history',async()=>{
 const f=fixture(),c=f.ctx,restored=helpers.createBlankProject('2'.repeat(20),'Mixed import'),payload={project:restored,state:restored.initialState,checkpoints:[]};let confirmed=0;c.confirm=()=>{confirmed++;return true;};await c.importFiles([file('figure.svg'),file('one.json',JSON.stringify(payload)),file('other.svg')]);assert.equal(confirmed,1);assert.equal(c.project.id,restored.id);assert.deepEqual(c.state().order.map(id=>c.panel(id).name),['figure.svg','other.svg']);assert.equal(c.history.states.length,3);f.close();
});
await test('multiple projects, malformed history and oversize JSON never partially replace an existing project',async()=>{
 const f=fixture(),c=f.ctx,original=c.project,restored=helpers.createBlankProject('2'.repeat(20),'Bad import'),payload={project:restored,state:restored.initialState,checkpoints:[]};let confirmed=0;c.confirm=()=>{confirmed++;return true;};
 await assert.rejects(c.importFiles([file('one.json','{}'),file('two.json','{}')]),/每次只能打开一个工程/);await assert.rejects(c.importFiles([{...file('large.json','{}'),size:200000001}]),/200 MB/);await assert.rejects(c.importFiles([file('broken.json','{')]),/JSON/);await assert.rejects(c.importFiles([file('history.json',JSON.stringify({...payload,history:{states:[],index:0}}))]),/撤销记录无效/);assert.equal(c.project,original);assert.equal(confirmed,0);f.close();
});
await test('an asynchronously read project cannot replace a workspace opened in the meantime',async()=>{
 const f=fixture(),c=f.ctx,restored=helpers.createBlankProject('2'.repeat(20),'Old destination'),payload={project:restored,state:restored.initialState,checkpoints:[]};let release;const pending=c.importFiles([{...file('late.json'),text:()=>new Promise(resolve=>release=resolve)}]);await until(()=>release);c.history=new helpers.History(c.state());release(JSON.stringify(payload));await assert.rejects(pending,/目标已变化/);assert.notEqual(c.project.id,restored.id);f.close();
});
await test('a slow project read cannot replace an active PDF chooser started after the read began',async()=>{
 const f=fixture(),c=f.ctx,restored=helpers.createBlankProject('2'.repeat(20),'Late project'),payload={project:restored,state:restored.initialState,checkpoints:[]};let release;const opening=c.importFiles([{...file('late.json'),text:()=>new Promise(resolve=>release=resolve)}]);await until(()=>release);
 const importing=c.importFiles([new f.w.File(['%PDF-synthetic'],'current.pdf',{type:'application/pdf'})]);await until(()=>f.d.getElementById('pdfImportDialog').open);release(JSON.stringify(payload));await assert.rejects(opening,/请先完成或取消当前导入/);assert.equal(f.d.getElementById('pdfImportDialog').open,true);assert.notEqual(c.project.id,restored.id);c.cancelFileImport();await importing;f.close();
});
await test('dropping onto a locked panel appends a figure and preserves its original content and lock',async()=>{
 const f=fixture(),c=f.ctx;await c.importFiles([file('locked.svg')]);const id=c.selectedPanel,next=copy(c.state());next.panels[id].locked=true;c.history.commit(next);const old=JSON.stringify(c.panel(id));const event=new f.w.Event('drop',{bubbles:true,cancelable:true});Object.defineProperty(event,'dataTransfer',{value:{types:['Files'],files:[file('added.svg')]}});c.droppedFiles(event,{row:0,col:0},id);await until(()=>c.state().order.length===2);assert.equal(c.state().panels[id].locked,true);assert.equal(JSON.stringify(c.panel(id)),old);f.close();
});
await test('file hover highlights the actual vacant cell, preserves occupied cells and distinguishes project/capacity errors',async()=>{
 const f=fixture(),c=f.ctx;await c.importFiles([file('kept.svg')]);const first=c.selectedPanel,next=copy(c.state());next.columns=2;next.grid.rows=1;c.history.commit(next);let layouts=0;
 c.layout=()=>{layouts++;return {width:200,height:80,cells:[{row:0,col:0,x:0,y:0,width:100,height:80},{row:0,col:1,x:100,y:0,width:100,height:80}],positions:[{id:first,x:0,y:0,width:100,height:80}]};};
 const svg=f.d.createElementNS(c.NS,'svg');svg.getBoundingClientRect=()=>({left:0,top:0,width:200,height:80});f.d.getElementById('artboard').append(svg);
 const hover=(x,transfer)=>{const event=new f.w.Event('dragover',{bubbles:true,cancelable:true});Object.assign(event,{clientX:x,clientY:40});Object.defineProperty(event,'dataTransfer',{value:transfer});f.d.getElementById('viewport').dispatchEvent(event);return event;};
 const transfer={types:['Files'],files:[],items:[{kind:'file',type:'application/pdf'}]};hover(30,transfer);let marks=svg.querySelectorAll('[data-file-drop-target] rect');assert.equal(marks.length,2);assert.equal(marks[0].getAttribute('stroke'),'#b7862d');assert.equal(marks[1].getAttribute('x'),'100');assert.match(f.d.getElementById('viewport').dataset.fileDropLabel,/保留现有小图.*第 2 列/);const layer=marks[0].parentElement;hover(35,transfer);assert.equal(svg.querySelector('[data-file-drop-target]'),layer);assert.equal(layouts,1,'hover reuses current layout rather than rebuilding the scene');
 hover(150,transfer);marks=svg.querySelectorAll('[data-file-drop-target] rect');assert.equal(marks.length,1);assert.equal(marks[0].getAttribute('x'),'100');assert.equal(transfer.dropEffect,'copy');
 hover(30,{types:['Files'],files:[],items:[{kind:'file',type:'application/json'}]});marks=svg.querySelectorAll('[data-file-drop-target] rect');assert.equal(marks.length,1);assert.equal(marks[0].getAttribute('width'),'200');assert.match(f.d.getElementById('viewport').dataset.fileDropLabel,/整个工作区/);
 const unsupported={types:['Files'],files:[file('unsafe.exe')]};hover(30,unsupported);assert.equal(unsupported.dropEffect,'none');assert.equal(f.d.getElementById('viewport').classList.contains('is-file-drop-invalid'),true);assert.equal(svg.querySelector('[data-file-drop-target] rect').getAttribute('stroke'),'#c84e5e');
 c.availableFigureImportTarget=()=>{throw Error('最多同时放置 24 张小图');};hover(150,transfer);assert.equal(transfer.dropEffect,'none');assert.match(f.d.getElementById('viewport').dataset.fileDropLabel,/24 张小图/);c.clearFileDrop();assert.equal(svg.querySelector('[data-file-drop-target]'),null);assert.equal(f.d.getElementById('viewport').classList.contains('is-file-drop'),false);f.close();
});
await test('an empty-cell drop fills forward and preserves existing panel positions',async()=>{
 const f=fixture(),c=f.ctx;await c.importFiles([file('existing.svg')]);const first=c.selectedPanel,next=copy(c.state());next.columns=3;next.grid.rows=2;c.history.commit(next);
 await c.importFiles([file('a.svg'),file('b.svg')],{cell:{row:0,col:1}});
 const ids=c.state().order;assert.deepEqual(copy(c.state().grid.places[first]),{row:0,col:0,rs:1,cs:1});assert.equal(c.state().grid.places[ids[1]].col,1);assert.equal(c.state().grid.places[ids[2]].col,2);f.close();
});
await test('unsupported/oversized files report failures and do not stop later valid files',async()=>{
 const f=fixture(),c=f.ctx;await c.importFiles([file('bad.exe'),{...file('large.svg'),size:20000001},file('ok.svg')]);assert.deepEqual(c.state().order.map(id=>c.panel(id).name),['ok.svg']);assert.match(f.messages.at(-1),/bad.exe/);assert.match(f.messages.at(-1),/large.svg/);f.close();
});
await test('reopening the same project ID during asynchronous decode cannot mutate the new history',async()=>{
 const f=fixture(),c=f.ctx;let release;const pending=c.importFiles([{...file('late.svg'),text:()=>new Promise(resolve=>release=resolve)}]);await until(()=>release);
 c.history=new helpers.History(c.project.initialState);release(svg);await pending;assert.equal(c.state().order[0],'panel-0');assert.equal(c.history.states.length,1);f.close();
});
await test('PDF queue waits for Apply/Close; cancel remaining files does not install stale pages',async()=>{
 const f=fixture(),c=f.ctx,pdf=new f.w.File(['%PDF-synthetic'],'one.pdf',{type:'application/pdf'}),pending=c.importFiles([pdf,file('next.svg')]);
 await until(()=>!f.d.getElementById('applyPdfImport').disabled);assert.equal(c.state().order[0],'panel-0');await f.d.getElementById('applyPdfImport').onclick();await pending;assert.equal(c.state().order.length,2);assert.equal(c.panel(c.state().order[0]).name,'one.pdf');
 const pending2=c.importFiles([pdf,file('never.svg')]);await until(()=>f.d.getElementById('pdfImportDialog').open);c.cancelFileImport();await pending2;assert.equal(c.state().order.length,2);assert.ok(!c.project.panels.some(p=>p.name==='never.svg'));f.close();
});
await test('CSV without a template opens an explicit chooser and generates from user rows without installing sample data',async()=>{
 const f=fixture(),c=f.ctx,pending=c.importFiles([file('study.csv','group,value\nA,12\nB,18')]);await until(()=>f.d.getElementById('fileDataImportDialog')?.open);
 assert.equal(c.history.states.length,1);assert.match(f.d.getElementById('fileDataTemplateHint').textContent,/group, value/);assert.equal(f.d.querySelector('#fileDataTemplate optgroup').label,'列名匹配的模板');await f.d.getElementById('applyFileDataImport').onclick();await pending;
 assert.equal(c.state().order.length,1);assert.deepEqual(copy(c.panel(c.selectedPanel).table.rows),[['group','value'],['A','12'],['B','18']]);assert.equal(c.history.states.length,2);assert.equal(f.requests[0].rows[1][1],'12');f.close();
});
await test('CSV targeting existing data waits for Apply and routes through production data-editor staging',async()=>{
 const f=fixture(),c=f.ctx;await c.importFiles([file('chart.svg')]);c.panel(c.selectedPanel).table={rows:[['group','value'],['A','1']]};c.panel(c.selectedPanel).recipe={family:'gallery'};
 c.layoutMode=true;c.boxSelect=true;c.selected=['stale-text'];c.elementSelections=[{panelId:'other',key:'e1'}];
 const pending=c.importFiles([file('replacement.csv','group,value\nA,22')]);await until(()=>f.d.getElementById('fileDataImportDialog')?.open);assert.equal(f.staged.length,0);await f.d.getElementById('applyFileDataImport').onclick();await pending;assert.equal(f.staged.length,1);assert.equal(f.staged[0].rows[1][1],'22');assert.equal(c.state().order.length,1);assert.equal(f.panes.at(-1),'data');f.close();
});
await test('consecutive CSV files cannot silently overwrite an unapplied draft',async()=>{
 const f=fixture(),c=f.ctx;await c.importFiles([file('chart.svg')]);c.panel(c.selectedPanel).table={rows:[['group','value'],['A','1']]};c.panel(c.selectedPanel).recipe={family:'gallery'};
 const pending=c.importFiles([file('first.csv','group,value\nA,22'),file('second.csv','group,value\nA,33')]);await until(()=>f.d.getElementById('fileDataImportDialog')?.open);await f.d.getElementById('applyFileDataImport').onclick();await until(()=>f.d.querySelector('#fileDataImportDialog h2')?.textContent.includes('second.csv'));
 assert.equal(f.d.getElementById('fileDataDraftNotice').hidden,false);await f.d.getElementById('applyFileDataImport').onclick();assert.equal(f.staged.length,1);assert.match(f.d.querySelector('#fileDataImportDialog [role=status]').textContent,/请先确认/);f.d.getElementById('replaceFileDataDraft').checked=true;await f.d.getElementById('applyFileDataImport').onclick();await pending;assert.equal(f.staged.length,2);assert.equal(c.dataDrafts[c.selectedPanel][1][1],'33');f.close();
});
await test('unmatched templates stay available with their own required columns and study description',async()=>{
 const f=fixture(),c=f.ctx;c.templateStarters.paired={recipe:{family:'gallery',parameters:{view:'paired'}},rows:[['unit','before','after'],['A','1','2']]};c.StudioGalleryContracts.paired={required:['unit','before','after'],'zh-CN':['Paired','Same subjects before and after']};const pending=c.importFiles([file('study.csv','group,value\nA,12')]);await until(()=>f.d.getElementById('fileDataImportDialog')?.open);
 const picker=f.d.getElementById('fileDataTemplate');assert.equal(picker.value,'compare');assert.equal(picker.querySelectorAll('optgroup').length,2);picker.value='paired';picker.onchange();assert.match(f.d.getElementById('fileDataTemplateHint').textContent,/unit, before, after.*Same subjects/);c.cancelFileImport();await pending;f.close();
});
await test('no matching headers require an explicit template choice; editing headers refreshes groups without switching the choice',async()=>{
 const f=fixture(),c=f.ctx;c.StudioGalleryContracts.compare.required=['unit','group','value'];c.templateStarters.above={recipe:{family:'gallery',parameters:{view:'above'}},rows:[['group','value','p','method'],['A','1','.05','supplied']]};c.StudioGalleryContracts.above={required:['group','value','p','method']};const pending=c.importFiles([file('study.csv','group,value\nA,12')]);await until(()=>f.d.getElementById('fileDataImportDialog')?.open);
 const picker=f.d.getElementById('fileDataTemplate'),apply=f.d.getElementById('applyFileDataImport'),input=f.d.getElementById('fileDataText');assert.equal(picker.value,'');assert.equal(picker.selectedOptions[0].disabled,true);assert.equal(apply.disabled,true);assert.match(f.d.getElementById('fileDataTemplateMatch').textContent,/未找到列名完全匹配/);await apply.onclick();assert.equal(f.requests.length,0,'no alphabetical statistical template is sent automatically');
 picker.value='compare';picker.onchange();assert.equal(apply.disabled,false);assert.match(f.d.getElementById('fileDataTemplateHint').textContent,/unit, group, value/);
 input.value='group,value,p,method\nA,12,.05,supplied';input.oninput();for(const [id,fn]of [...f.timers]){f.timers.delete(id);await fn();}assert.equal(picker.value,'compare','typing never switches the chosen study design');assert.equal(picker.querySelector('optgroup').label,'列名匹配的模板');assert.equal(picker.querySelector('optgroup option').value,'above');assert.equal(picker.selectedOptions[0].parentElement.label,'其他模板');c.cancelFileImport();await pending;f.close();
});
await test('cancelling CSV while local generation runs discards the late result',async()=>{
 const f=fixture(),c=f.ctx;let release;c.engineFetch=()=>new Promise(resolve=>release=resolve);const pending=c.importFiles([file('cancel.csv','group,value\nA,12')]);await until(()=>f.d.getElementById('fileDataImportDialog')?.open);const applying=f.d.getElementById('applyFileDataImport').onclick();await until(()=>release);c.cancelFileImport();await pending;
 release({ok:true,json:async()=>({panel:{}})});await applying;assert.equal(c.history.states.length,1);f.close();
});
await test('the import queue invalidates an already-running data response and resumes Auto only after closing',async()=>{
 const f=fixture(),c=f.ctx;await c.importFiles([file('chart.svg')]);const id=c.selectedPanel;c.panel(id).table={rows:[['group','value'],['A','1']]};c.panel(id).recipe={family:'gallery'};c.dataDrafts[id]=[['group','value'],['A','2']];f.d.getElementById('dataAutoUpdate').checked=true;
 let release,requests=0;c.engineFetch=()=>{requests++;return new Promise(resolve=>release=resolve);};const before=c.history.states.length,oldSerial=c.dataSerial,inflight=c.recomputeData();await until(()=>release);
 const pending=c.importFiles([file('new.csv','group,value\nA,12')]);await until(()=>f.d.getElementById('fileDataImportDialog')?.open);assert.equal(c.dataSerial,oldSerial+1);await c.recomputeData();assert.equal(requests,1,'queue does not start another recompute');release({ok:true,json:async()=>({panel:{variants:[]},seconds:1})});await inflight;assert.equal(c.history.states.length,before,'old response cannot replace the destination panel');
 for(const fn of [...f.timers.values()])await fn();assert.equal(requests,1,'retry during chooser is held');c.cancelFileImport();await pending;assert.equal(f.d.getElementById('dataAutoUpdate').checked,true);assert.equal(c.dataDrafts[id][1][1],'2');assert.equal(f.timers.size,1,'one recompute is resumed after closing');f.close();
});
await test('mixed CSV and SVG imports recompute every pending Auto target without changing the final canvas selection',async()=>{
 const f=fixture(),c=f.ctx;await c.importFiles([file('first.svg'),file('second.svg')]);const [first,second]=c.state().order;
 for(const id of [first,second]){c.panel(id).table={rows:[['group','value'],['A','1']]};c.panel(id).recipe={family:'gallery',parameters:{view:'compare'}};}
 c.dataDrafts[second]=[['group','value'],['A','8']];c.dataValidationTimer=null;c.dataPage=0;c.renderDataEditor=()=>{};
 vm.runInContext(source.slice(source.indexOf('  function linkedIds('),source.indexOf('  function resumeLinkedDraft(')),c);
 vm.runInContext(source.slice(source.indexOf('  const draftTrails='),source.indexOf('  async function recomputeData('))+'\n'+source.split('\n').find(line=>line.startsWith('  function stageDataText(')),c);
 const pending=c.importFiles([file('replacement.csv','group,value\nA,22'),file('next.svg')],{dataPanelId:first});await until(()=>f.d.getElementById('fileDataImportDialog')?.open);await f.d.getElementById('applyFileDataImport').onclick();
 assert.ok(!f.d.getElementById('fileDataImportDialog')?.open,f.d.getElementById('fileDataImportDialog')?.textContent);
 await pending;
 const final=c.selectedPanel;c.selected=['e1'];c.elementSelections=[{id:final,vi:0,keys:['e1']}];c.panelSelection=[final];assert.equal(c.panel(final).name,'next.svg');
 for(let step=0;f.timers.size&&step<20;step++){const [id,fn]=f.timers.entries().next().value;f.timers.delete(id);await fn();}
 assert.equal(f.requests.length,2);assert.deepEqual(f.requests.map(r=>r.rows[1][1]),['22','8']);assert.equal(c.selectedPanel,final);assert.deepEqual(c.selected,['e1']);assert.deepEqual(copy(c.elementSelections),[{id:final,vi:0,keys:['e1']}]);assert.deepEqual(c.panelSelection,[final]);
 assert.equal(c.dataDrafts[first],undefined);assert.equal(c.dataDrafts[second],undefined);assert.equal(c.panel(c.state().order[0]).table.rows[1][1],'22');assert.equal(c.panel(c.state().order[1]).table.rows[1][1],'8');assert.equal(f.timers.size,0);helpers.validateState(c.state(),c.project);f.close();
});
await test('Auto off retains the exact imported draft and explicitly reports that the chart still needs updating',async()=>{
 const f=fixture(),c=f.ctx;await c.importFiles([file('chart.svg')]);const id=c.selectedPanel;c.panel(id).table={rows:[['group','value'],['A','1']]};c.panel(id).recipe={family:'gallery',parameters:{view:'compare'}};f.d.getElementById('dataAutoUpdate').checked=false;
 const pending=c.importFiles([file('replacement.csv','group,value\nA,22'),file('next.svg')]);await until(()=>f.d.getElementById('fileDataImportDialog')?.open);await f.d.getElementById('applyFileDataImport').onclick();await pending;
 for(const [timer,fn]of [...f.timers]){f.timers.delete(timer);await fn();}assert.equal(f.requests.length,0);assert.equal(c.dataDrafts[id][1][1],'22');assert.equal(c.panel(id).table.rows[1][1],'1');assert.match(f.messages.at(-1),/1 张小图的数据尚未更新/);assert.match(f.d.getElementById('importQueueStatus').textContent,/更新图形/);f.close();
});
await test('background data responses cannot consume a newer draft or mutate a reopened history',async()=>{
 for(const change of ['draft','history']){
  const f=fixture(),c=f.ctx;await c.importFiles([file('chart.svg')]);const id=c.selectedPanel;c.panel(id).table={rows:[['group','value'],['A','1']]};c.panel(id).recipe={family:'gallery',parameters:{view:'compare'}};c.dataDrafts[id]=[['group','value'],['A','22']];
  let release;c.engineFetch=()=>new Promise(resolve=>release=resolve);const pending=c.recomputeData({id,background:true});await until(()=>release);const before=c.history.index;
  if(change==='draft')c.dataDrafts[id]=[['group','value'],['A','33']];else c.history=new helpers.History(copy(c.state()));
  release({ok:true,json:async()=>({panel:{variants:[{name:'compare',svg,width:100,height:80,viewBox:[0,0,100,80]}]},seconds:1})});await pending;assert.equal(c.panel(id).table.rows[1][1],'1');assert.equal(c.dataDrafts[id][1][1],change==='draft'?'33':'22');assert.equal(c.history.index,change==='history'?0:before);f.close();
 }
});
console.log(`PASS ${count} file import DOM integrations; no native file picker or real PDF engine is simulated as tested.`);
})().catch(error=>{console.error(error);process.exitCode=1;});
