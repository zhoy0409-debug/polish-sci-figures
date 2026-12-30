const assert=require('node:assert/strict'),{JSDOM}=require('jsdom');
const UI=require('../skills/polish-sci-figures/assets/figure-studio/discovery-ui.js');
const Core=require('../skills/polish-sci-figures/assets/figure-studio/research-discovery.js');
const Literature=require('../skills/polish-sci-figures/assets/figure-studio/literature.js');
const registry=require('../skills/polish-sci-figures/assets/figure-studio/chart-knowledge.json');
const rows=[['unit','group','value'],['a','Control','1.1'],['b','Control','1.4'],['c','Control','1.3'],['d','Treatment','1.8'],['e','Treatment','2.1'],['f','Treatment','2.2']];
const copy=x=>JSON.parse(JSON.stringify(x)),tick=()=>new Promise(r=>setImmediate(r));
function fixture(){
 const dom=new JSDOM('<!doctype html><html><head></head><body><button id="opener">Open</button><main id="canvas">COMMITTED</main><aside id="dock"></aside><dialog id="dialog"></dialog></body></html>',{pretendToBeVisual:true}),doc=dom.window.document,host=doc.querySelector('dialog'),calls={render:0,discover:0,profile:0,preview:[],commit:[],cancel:[],search:0,show:0,modal:0,reveal:0},context={key:'project/panel/table/1',title:'Private local project',rows:null,provenance:'blank-canvas'};
 let language='en',previewMode='success',commitMode='success',latestMeta=null,visual='COMMITTED';const pending=[];
 host.show=()=>{calls.show++;host.open=true;};host.showModal=()=>{calls.modal++;throw Error('Modal prohibited');};host.close=()=>{if(!host.open)return;host.open=false;host.dispatchEvent(new dom.window.Event('close'));};
 global.ResearchDiscovery={...Core,profile(...args){calls.profile++;return Core.profile(...args);},discover(...args){calls.discover++;return Core.discover(...args);}};
 global.StudioLiterature={mount(container,options){return Literature.mount(container,{...options,searchExamples:async()=>{calls.search++;return {papers:[],partial:false};}});}};
 const api={language:()=>language,registry,context:()=>context,dockContainer:doc.querySelector('#dock'),reveal:()=>calls.reveal++,parse:text=>text.trim().split(/\r?\n/).map(line=>line.split(',')),preview:svg=>{const node=doc.createElement('div');node.textContent=svg;return node;},render:async c=>{calls.render++;return {initialVariant:0,variants:[{name:c.chart_id,svg:'CONTROLLED UI FIXTURE '+c.chart_id}],table:{sha256:'controlled-table',rows:copy(c.rendering.rows)},analysis:{controlled:true}};},previewCandidate:async(asset,meta)=>{calls.preview.push({asset:copy(asset),input:asset,meta});latestMeta=meta;meta.onState?.({status:'pending-heavy'});if(previewMode==='defer')return new Promise((resolve,reject)=>pending.push({asset,meta,resolve:ok=>{if(ok&&meta.isCurrent())visual=asset.variants[0].name;resolve(ok);},reject}));if(previewMode==='fail'){meta.onState?.({status:'error'});throw Error('Controlled preview failure');}if(meta.isCurrent())visual=asset.variants[0].name;return true;},cancelPreview:reason=>{calls.cancel.push(reason);visual='COMMITTED';latestMeta?.onState?.({status:'cancelled'});},commitCandidate:async(asset,meta)=>{calls.commit.push({asset:copy(asset),input:asset,meta});if(commitMode==='defer')return new Promise(resolve=>pending.push({commit:true,resolve}));if(commitMode==='fail')return false;meta.onState?.({status:'committed'});meta.onState?.({status:'idle'});visual='COMMITTED '+asset.variants[0].name;return true;}};
 let ui=UI.mount(host,api);const field=id=>doc.getElementById('discovery-'+id),event=(node,type='input')=>node.dispatchEvent(new dom.window.Event(type,{bubbles:true,cancelable:true}));
 async function recommend(confirm=true){ui.open();doc.getElementById('discoveryData').value=rows.map(r=>r.join(',')).join('\n');doc.getElementById('discoveryRead').click();for(const [key,value]of Object.entries({data_level:'raw',design:'independent',outcome_type:'continuous',technical_replicates:'no',nesting:'none'})){field(key).value=value;event(field(key));}field('unit_confirmed').checked=confirm;event(field('unit_confirmed'));await doc.getElementById('discoveryRun').onclick();}
 const show=index=>[...doc.querySelectorAll('.discovery-preview')][index].onclick(),apply=index=>[...doc.querySelectorAll('.discovery-apply')][index].onclick();
 return {dom,doc,host,calls,context,api,field,event,recommend,show,apply,pending,get ui(){return ui;},get visual(){return visual;},set previewMode(v){previewMode=v;},set commitMode(v){commitMode=v;},set language(v){language=v;},remount(saved){ui.destroy();ui=UI.mount(host,api);assert.equal(ui.restore(saved),true);ui.open();},close(){ui.destroy();dom.window.close();}};
}
const filter=process.argv.find(value=>value.startsWith('--filter='))?.slice(9);let passed=0;async function test(name,work){if(filter&&!name.includes(filter))return;await work();passed++;console.log('PASS '+name);}
(async()=>{
 await test('reloading the workbench preserves an explicit reversed comparison without guessing a new reference',async()=>{
  const f=fixture();try{
   Object.assign(f.context,{rows,provenance:'user-data',declarations:{data_level:'raw',design:'independent',outcome_type:'continuous',technical_replicates:'no',nesting:'none',reference_group:'Treatment',unit_confirmed:true}});
   f.ui.open();
   assert.equal(f.field('reference_group').value,'Treatment');
   f.field('reference_group').value='Control';f.event(f.field('reference_group'));
   assert.equal(f.field('unit_confirmed').checked,false);
   [...f.doc.querySelectorAll('button')].find(b=>b.textContent==='Use current workbench').click();
   assert.equal(f.ui.snapshot().declarations.reference_group,'Treatment');
   f.remount(f.ui.snapshot());assert.equal(f.field('reference_group').value,'Treatment');
  }finally{f.close();}
 });
 await test('a conflicting saved reference requires an explicit new choice and survives a language switch',async()=>{
  const f=fixture();try{
   Object.assign(f.context,{rows,provenance:'user-data',contrastConflict:true,declarations:{data_level:'raw',design:'independent',outcome_type:'continuous',technical_replicates:'no',nesting:'none',reference_group:'Treatment',unit_confirmed:true}});
   f.ui.open();
   assert.equal(f.field('reference_group').value,'');
   assert.equal(f.ui.snapshot().declarations.unit_confirmed,false);
   f.remount(f.ui.snapshot());assert.equal(f.field('reference_group').value,'');
   f.field('reference_group').value='Treatment';f.event(f.field('reference_group'));
   assert.equal(f.ui.snapshot().declarations.reference_group,'Treatment');
   assert.equal(f.field('unit_confirmed').checked,false);
  }finally{f.close();}
 });
 await test('paired aliases are suggestions only and competing visits stay unassigned',async()=>{
  for(const header of [['样本编号','治疗前','治疗后'],['受试者','基线','第8周'],['ID','Baseline','Week 8']]){
   const input=[header,['A','1','3'],['B','4','2'],['C','5','1']];
   const p=Core.profile(input);
   assert.deepEqual([p.roles.unit,p.roles.before,p.roles.after],header);
   assert.equal(p.design.source,'unknown');
   for(const key of ['unit','before','after'])assert.equal(p.role_sources[key],'inferred_unverified');
   const d={data_level:'raw',design:'paired',outcome_type:'continuous',technical_replicates:'no',nesting:'none'};
   assert.equal(Core.discover({rows:input,declarations:d},registry).candidates.length,0);
   assert.equal(Core.discover({rows:input,declarations:{...d,unit_confirmed:true}},registry).candidates.length,2);
  }
  const p=Core.profile([['ID','Baseline','Week 4','Week 8'],['A','1','2','3']]);
  assert.equal(p.roles.after,null);
  assert.equal(Core.profile([['unit','ID','Before','After'],['A','B','2','4']]).roles.unit,null);
 });
 await test('new table clears declarations, preserves an opt-in draft, never recycles thresholds or confirmation',async()=>{
  const f=fixture();try{
   f.doc.body.classList.add('studio-drawers');f.doc.querySelector('main').innerHTML='<div id="viewport"></div>';
   await f.recommend();
   const previous={research_question:'First condition',assay:'assay',sample_type:'plasma',outcome_label:'Protein',measurement_unit:'g/L',goal:'effect',positive_class:'yes',effect_threshold:'1',p_threshold:'0.05'};
   for(const [key,val]of Object.entries(previous)){f.field(key).value=val;f.event(f.field(key));}
   f.ui.loadInput({text:'ID,Baseline,Week 8\nP1,3,4\nP2,2,3\nP3,5,7'});
   const q=selector=>f.doc.querySelector(selector);
   for(const key of [...Object.keys(previous),'design','data_level','outcome_type','technical_replicates','nesting'])
    assert.equal(f.field(key).value,key==='goal'?'auto':'',key);
   assert.equal(f.field('unit_confirmed').checked,false);
   assert.equal(q('#sheetConfirmRoles'),null);
   assert.equal(q('#discoveryReuseDesign').hidden,false);
   assert(!JSON.stringify(f.ui.snapshot()).includes('First condition'));
   f.language='zh-CN';f.remount(f.ui.snapshot());
   q('#discoveryReuseDesign').click();
   for(const [key,val]of Object.entries(previous))assert.equal(f.field(key).value,['effect_threshold','positive_class','p_threshold'].includes(key)?'':val);
   assert.equal(f.field('unit_confirmed').checked,false);
   assert.equal(f.ui.snapshot().declarations.roles.before,'Baseline');
   assert.equal(f.ui.snapshot().declarations.roles.group,undefined);
  }finally{f.close();}
 });
 await test('empty reads and failed switches preserve a reviewed workbook without applying stale rows',async()=>{
  const f=fixture();try{
   f.doc.body.classList.add('studio-drawers');f.doc.querySelector('main').innerHTML='<div id="viewport"></div>';
   f.ui.open();
   const q=selector=>f.doc.querySelector(selector),file=q('#discoveryFile'),paste=q('#discoveryData'),read=q('#discoveryRead');
   Object.defineProperty(file,'files',{configurable:true,value:[{name:'units.xlsx',size:200}]});
   const data=[['ID','Before','After'],['A','1','2'],['B','2','4'],['C','3','5']];
   f.api.readWorkbook=async(file,params)=>params.action==='sheets'?{sheets:['Trial']}:{rows:data,worksheetRows:[1,2,3,4]};
   await file.onchange();
   q('#sheetSuggestPaired').click();f.field('measurement_unit').value='ms';
   const check=()=>{
    assert.equal(f.field('design').value,'paired');assert.equal(f.field('measurement_unit').value,'ms');
    assert.equal(q('#discoverySheet').value,'Trial');assert(q('#sheetPreview'));
    assert.deepEqual(f.ui.snapshot().rows,data);
   };
   assert(read.hidden);read.click();check();
   paste.value='unfinished,';f.event(paste);assert(!read.hidden);read.click();check();
   assert(q('#discoveryRun').disabled);await q('#discoveryRun').onclick();assert.equal(f.calls.render,0);
   paste.value='';f.event(paste);check();assert(read.hidden);assert(!q('#discoveryRun').disabled);
   Object.defineProperty(file,'files',{value:[{name:'bad.csv',size:200,text:async()=>{throw Error('failed');}}]});
   await file.onchange();assert.equal(f.ui.snapshot().rows,null);assert(q('#discoveryRun').disabled);
   f.remount(f.ui.snapshot());assert(!q('#discoveryRestoreSource').hidden);q('#discoveryRestoreSource').click();
   check();assert(q('#discoveryRestoreSource').hidden);
  }finally{f.close();}
 });
 await test('unit spelling conflict names original worksheet cells and never creates a pair',async()=>{
  const f=fixture();try{
   f.doc.body.classList.add('studio-drawers');f.doc.querySelector('main').innerHTML='<div id="viewport"></div>';
   f.ui.open();
   const data=[['unit','before','after'],['A','1','2'],['A\u200b','2','4'],['C','3','5']];
   f.api.readWorkbook=async(file,params)=>params.action==='sheets'?{sheets:['Trial']}:{rows:data,worksheetRows:[1,2,5,6]};
   await f.ui.loadInput({file:{name:'trial.xlsx',size:500}});
   const design={data_level:'raw',design:'paired',unit_confirmed:true,outcome_type:'continuous',technical_replicates:'no',nesting:'none'};
   for(const key of ['data_level','design']){f.field(key).value=design[key];f.event(f.field(key));f.event(f.field(key),'change');}
   await tick();
   assert.match(f.doc.getElementById('sheetUnitIssue').textContent,/Trial!A2.*Trial!A5/);
   assert.equal(Core.discover({rows:data,declarations:design},registry).candidates.length,0);
   assert.equal(Core.unitIssue([['unit'],['\u200b']],0).first,1);
   assert.equal(Core.unitIssue([['unit'],['01'],['1'],['A 1'],['A1']],0),null);
  }finally{f.close();}
 });
 await test('sheet change resets old answers, header change preserves design, and a source issue opens the mapped cell',async()=>{
  const f=fixture();try{
   f.doc.body.classList.add('studio-drawers');f.doc.querySelector('main').innerHTML='<div id="viewport"></div>';
   f.ui.open();
   const q=selector=>f.doc.querySelector(selector),file=q('#discoveryFile'),sheet=q('#discoverySheet'),header=q('#discoveryHeaderRow');
   Object.defineProperty(file,'files',{value:[{name:'test.xlsx',size:200}]});
   const tables={A:[['ID','Before','After'],['01','80','71'],['02','72','67']],随访:[['样本编号','治疗前','治疗后'],['01','14','18'],['02','20',''],['03','32','40']]};
   f.api.readWorkbook=async(file,params)=>params.action==='sheets'?{sheets:Object.keys(tables)}:{rows:tables[params.sheet],worksheetRows:[5,6,7,8]};
   await file.onchange();sheet.value='A';await sheet.onchange();
   q('#sheetSuggestPaired').click();assert.equal(f.field('design').value,'paired');
   assert.equal(f.field('outcome_type').value,'');assert.equal(f.field('technical_replicates').value,'');
   f.field('measurement_unit').value='g/L';f.field('unit_confirmed').click();
   header.value='5';header.oninput();await header.onchange();
   assert.equal(f.field('design').value,'paired');assert.equal(f.field('measurement_unit').value,'g/L');
   assert.equal(f.field('unit_confirmed').checked,false);
   sheet.value='随访';await sheet.onchange();header.value='5';await header.onchange();
   assert.equal(f.field('design').value,'');assert.equal(f.field('measurement_unit').value,'');
   q('#sheetSuggestPaired').click();
   q('#sheetLocateRecord').click();
   assert.match(q('#sheetSourceRecord').textContent,/随访!C7/);
   assert.equal(q('#sheetSourceRecord td.pair-cell-target').textContent,'blank');
   assert.equal(q('#sheetConfirmRoles'),null);assert.equal(f.calls.render,0);
   const picker=q('.pair-table [data-column="治疗后"]');
   picker.value='before';f.event(picker,'change');
   assert.deepEqual([f.ui.snapshot().declarations.roles.before,f.ui.snapshot().declarations.roles.after],['治疗后','治疗前']);
   assert.match(q('#sheetLocateRecord').textContent,/随访!C7/);
   q('#sheetToggleRaw').click();
   const current=q('[data-column="治疗前"]');
   current.value='';f.event(current,'change');
   const declarations=f.ui.snapshot().declarations;
   assert.equal(Core.profile(tables.随访,declarations).roles.after,null);
  }finally{f.close();}
 });
 await test('saved XLSX mappings retain their physical row and column after refresh and never guess old hidden offsets',async()=>{
  const sourceAPI=require('../skills/polish-sci-figures/assets/figure-studio/data-sources.js');
  const table=[['ID','Baseline','Week 8'],['01','4','0'],['02','3',''],['03','5','7']];
  const input={name:'data.xlsx',arrayBuffer:async()=>new Uint8Array([1,2,3]).buffer};
  const book={selected:"Trial's data",header:5,choices:{hidden:'exclude'},worksheetRows:[5,6,10,11]};
  const first=await sourceAPI.snapshot(table,input,book);
  book.worksheetRows[2]=8;
  const second=await sourceAPI.snapshot(table,input,book);
  assert.deepEqual(first.worksheetRows,[5,6,10,11]);assert.deepEqual(second.worksheetRows,[5,6,8,11]);
  const mapping={targets:table[0],indices:[1,2,26]};
  for(const [source,label]of [
   [first,"'Trial''s data'!C10"],[{...second,mapping},"'Trial''s data'!AA8"],
   [{...second,worksheetRows:undefined},'imported row 3'],[{...first,edited:true},'imported row 3']
  ]){
   const f=fixture();try{
    f.doc.body.classList.add('studio-drawers');f.doc.querySelector('main').innerHTML='<div id="viewport"></div>';
    Object.assign(f.context,{rows:table,source,provenance:'user-data',declarations:{data_level:'raw',design:'paired'}});
    f.ui.open();f.doc.querySelector('#sheetLocateRecord').click();
    assert(f.doc.querySelector('#sheetSourceRecord').textContent.includes(label),label);
    assert.equal(f.doc.querySelector('#sheetSourceRecord tr:last-child td.pair-cell-target').textContent,'blank');
   }finally{f.close();}
  }
 });
 await test('paired shortcuts require explicit answers, then one confirmation starts a preview without applying',async()=>{
  const f=fixture();try{
   f.doc.body.classList.add('studio-drawers');f.doc.querySelector('main').innerHTML='<div id="viewport"></div>';
   f.ui.open();f.ui.loadInput({text:'ID,Baseline,Week 8\nP1,3,4\nP2,2,3\nP3,5,7'});
   const q=s=>f.doc.querySelector(s);
   q('#sheetSuggestPaired').click();
   assert.equal(f.field('outcome_type').value,'');
   q('#sheetOutcome-continuous').click();
   assert.equal(f.field('technical_replicates').value,'');assert.equal(f.field('nesting').value,'');
   assert.equal(q('#sheetConfirmRoles'),null);
   q('#sheetNoReplicatesOrNesting').click();
   assert.equal(f.field('technical_replicates').value,'no');assert.equal(f.field('nesting').value,'none');
   assert.equal(f.field('unit_confirmed').checked,false);
   assert.equal(f.calls.render,0);assert.equal(f.calls.discover,0);
   q('#sheetConfirmRoles').click();await tick();
   assert.equal(f.field('unit_confirmed').checked,true);assert.equal(f.calls.discover,1);
   assert.equal(f.calls.render,2);assert.equal(f.calls.commit.length,0);
  }finally{f.close();}
 });
 await test('wide paired tables swap the mapped columns and the displayed sign together',async()=>{
  const f=fixture();try{
   f.doc.body.classList.add('studio-drawers');f.doc.querySelector('main').innerHTML='<div id="viewport"></div>';
   f.ui.open();f.ui.loadInput({text:'unit,pre,post\nA,2,5\nB,0,7\nC,4,5'});
   for(const [field,value] of Object.entries({data_level:'raw',design:'paired',outcome_type:'continuous',technical_replicates:'no',nesting:'none'})){
     const control=f.field(field);control.value=value;f.event(control,'input');f.event(control,'change');
   }
   await tick();
   const delta=()=>f.doc.querySelector('.pair-table tr:nth-child(2) td:nth-child(4)').textContent;
   assert.equal(delta(),'+3');
   f.doc.querySelector('.pair-controls button').click();
   assert.equal(delta(),'-3');
   assert.deepEqual([f.ui.snapshot().declarations.roles.before,f.ui.snapshot().declarations.roles.after],['post','pre']);
  }finally{f.close();}
 });
 await test('offline paired previews keep the real condition names and reject stale chart labels',async()=>{
  const offline=require('../skills/polish-sci-figures/assets/figure-studio/discovery-offline.js');
  const paired={rows:[['unit','Placebo','Drug'],['A','3','0'],['B','4','1'],['C','2','5']],
   declarations:{data_level:'raw',design:'paired',outcome_type:'continuous',technical_replicates:'no',nesting:'none',unit_confirmed:true}};
  paired.declarations.roles={unit:'unit',before:'Placebo',after:'Drug'};
  const choices=Core.discover(paired,registry).candidates;
  const delta=choices.find(c=>c.chart_id==='compare_paired_change'),preview=await offline.render(delta);
  assert.match(preview.variants[0].svg,/Drug − Placebo/);
  assert.equal(offline.canReuse(preview,delta),true);
  const renamed=copy(delta);renamed.rendering.recipe.pair_labels=['T0','T4'];
  assert.equal(offline.canReuse(preview,renamed),false);
  assert.match((await offline.render(renamed)).variants[0].svg,/T4 − T0/);
 });
 await test('requested effect is identical in tile, preview and commit when a renderer defaults to raw points',async()=>{
  const f=fixture();try{
   const render=f.api.render;
   f.api.render=async c=>{
    const a=await render(c);
    if(c.chart_id==='estimation_graphic')a.variants.unshift({name:'raw_points_estimate_ci',svg:'WRONG DEFAULT'});
    return a;
   };
   f.field('goal').value='effect';await f.recommend();
   const id='estimation_graphic';
   assert.equal(f.ui.snapshot().result.candidates[0].chart_id,id);
   assert.doesNotMatch(f.doc.querySelector('.discovery-art').textContent,/WRONG DEFAULT/);
   assert.equal(await f.show(0),true);assert.equal(await f.apply(0),true);
   for(const {asset} of [...f.calls.preview,...f.calls.commit]){
    assert.equal(asset.initialVariant,1);assert.equal(asset.variants[asset.initialVariant].name,id);
    assert.equal(asset.recipe.studio_view,id);assert.equal(asset.discovery.declarations.reference_group,'Control');
   }
  }finally{f.close();}
 });
 await test('paired sheet locates blank values without losing zero, verifies contrast and switches side-by-side views',async()=>{
  const f=fixture();try{
   f.doc.body.classList.add('studio-drawers');f.doc.querySelector('main').innerHTML='<div id="viewport"></div>';
   f.ui.open();
   const source='group,unit,value\nBefore,P01,3\nBefore,P02,5\nBefore,P03,2\nBefore,P04,6\nBefore,P05,4\nAfter,P01,2\nAfter,P02,0\nAfter,P03,3\nAfter,P04,\nAfter,P05,2';
   const q=s=>f.doc.querySelector(s),select=(s,v)=>{q(s).value=v;f.event(q(s),'change');};
   f.ui.loadInput({text:source});
   for(const [field,value] of Object.entries({data_level:'raw',design:'paired',outcome_type:'continuous',technical_replicates:'no',nesting:'none'})){
     const control=f.field(field);control.value=value;f.event(control,'input');f.event(control,'change');
   }
   await tick();
   assert.match(q('#sheetPreview').textContent,/4 complete · 1 to review/);
   assert.match(q('.pair-table tr:nth-child(3)').textContent,/P0250-5/);
   q('.pair-warning button').click();assert.match(q('#sheetSourceRecord').textContent,/Record 9 · imported row 10/);
   assert.equal(f.ui.snapshot().rows.length,11);
   f.ui.loadInput({text:source.replace('P04,\n','P04,1\n')});
   assert.equal(f.field('design').value,'');
   q('#discoveryReuseDesign').click();
   select('#sheetPairBefore','After');
   assert.equal(q('#sheetPairAfter').value,'Before');assert.equal(f.field('unit_confirmed').checked,false);
   select('#sheetPairBefore','Before');assert.equal(q('#sheetPairAfter').value,'After');
   f.field('unit_confirmed').click();await q('#discoveryRun').onclick();
   assert.equal(f.ui.snapshot().result.candidates.length,2);
   [...q('#sheetPreview').querySelectorAll('button')].find(b=>b.textContent==='Compare side by side').click();
   assert.equal(f.doc.querySelectorAll('.sheet-comparison article').length,2);
   assert.equal(f.calls.commit.length,0);
  }finally{f.close();}
 });
 await test('nonmodal dock and scientific unit confirmation gates',async()=>{const f=fixture();try{await f.recommend(false);assert.equal(f.calls.modal,0);assert.equal(f.calls.show,1);assert.equal(f.host.parentElement.id,'dock');assert.equal(f.calls.render,0);assert.equal(f.doc.querySelectorAll('.discovery-card').length,0);assert.equal(f.field('measurement_unit').value,'');assert.equal(f.ui.snapshot().declarations.unit_confirmed,false);assert.match(f.doc.getElementById('discoveryStatus').textContent,/No eligible/);}finally{f.close();}});
 await test('explicit preview decorates a clone and never commits',async()=>{const f=fixture();try{await f.recommend();const before=f.ui.snapshot(),id=before.result.candidates[0].chart_id;assert.ok(before.assets.length>=3);assert.equal(f.calls.preview.length,0);assert.equal(await f.show(0),true);assert.equal(f.visual,id);assert.equal(f.calls.commit.length,0);assert.equal(f.doc.getElementById('discoveryApplyPreview').disabled,false);assert.deepEqual(f.calls.preview[0].asset.discovery.sourceRows,rows);assert.equal(f.calls.preview[0].asset.discovery.declarations.measurement_unit,'');assert.ok(before.assets.every(([,a])=>a.discovery===undefined));assert.ok(f.ui.snapshot().assets.every(([,a])=>a.discovery===undefined));}finally{f.close();}});
 await test('B failure retains A last-valid canvas and blocks accidental apply',async()=>{const f=fixture();try{await f.recommend();await f.show(0);const actual=f.visual;f.previewMode='fail';assert.equal(await f.show(1),false);assert.equal(f.visual,actual);assert.equal(f.doc.getElementById('discoveryApplyPreview').disabled,true);assert.equal(await f.apply(1),false);assert.equal(f.calls.commit.length,0);assert.match(f.doc.getElementById('discoveryPreviewStatus').textContent,/last valid/);f.doc.getElementById('discoveryCancelPreview').click();assert.equal(f.visual,'COMMITTED');assert.equal(f.ui.snapshot().activeChartId,null);}finally{f.close();}});
 await test('A/B async races and stale onState cannot repaint or unlock stale candidate',async()=>{const f=fixture();try{await f.recommend();f.previewMode='defer';const first=f.show(0),a=f.pending[0],second=f.show(1),b=f.pending[1];assert.equal(a.meta.signal.aborted,true);b.resolve(true);assert.equal(await second,true);const current=f.visual;a.meta.onState({status:'error'});a.resolve(true);assert.equal(await first,false);assert.equal(f.visual,current);assert.equal(f.doc.getElementById('discoveryApplyPreview').disabled,false);assert.equal(f.ui.snapshot().activeChartId,b.asset.variants[0].name);}finally{f.close();}});
 await test('host canvas cancellation ends pending request and keeps footer idle',async()=>{const f=fixture();try{await f.recommend();f.previewMode='defer';const promise=f.show(0),request=f.pending[0];request.meta.onState({status:'cancelled'});assert.equal(request.meta.signal.aborted,true);request.resolve(false);assert.equal(await promise,false);assert.equal(f.ui.snapshot().previewPhase,'idle');assert.doesNotMatch(f.doc.getElementById('discoveryPreviewStatus').textContent,/could not/);assert.equal(f.doc.getElementById('discoveryApplyPreview').disabled,true);}finally{f.close();}});
 await test('design edit and changed context invalidate pending preview and cached candidates',async()=>{const f=fixture();try{await f.recommend();f.previewMode='defer';const promise=f.show(0),request=f.pending[0];f.field('design').value='paired';f.event(f.field('design'));request.resolve(true);assert.equal(await promise,false);assert.equal(f.doc.querySelectorAll('.discovery-card').length,0);assert.equal(f.calls.commit.length,0);f.previewMode='success';await f.recommend();await f.show(0);f.context.key='new/project/context';f.ui.refresh();assert.equal(f.visual,'COMMITTED');assert.equal(f.doc.querySelectorAll('.discovery-card').length,0);assert.equal(f.ui.snapshot().rows,null);}finally{f.close();}});
 await test('language snapshot keeps exact local fields/cache without rerender or search',async()=>{const f=fixture();try{await f.recommend();f.field('research_question').value='Local exact question';f.field('measurement_unit').value='';f.doc.getElementById('discoveryFilter').value='independent';await f.show(0);const saved=f.ui.snapshot(),before={...f.calls};f.language='zh-CN';f.remount(saved);await tick();const after=f.ui.snapshot();assert.deepEqual(after.rows,saved.rows);assert.deepEqual(after.declarations,saved.declarations);assert.deepEqual(after.assets,saved.assets);assert.equal(after.goal,saved.goal);assert.equal(after.filter,saved.filter);assert.equal(f.calls.discover,before.discover);assert.equal(f.calls.profile,before.profile);assert.equal(f.calls.render,before.render);assert.equal(f.calls.search,0);assert.equal(after.activeChartId,saved.activeChartId);assert.match(f.doc.querySelector('h2').textContent,/智能选图/);const cancels=f.calls.cancel.length;f.host.dispatchEvent(new f.dom.window.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));assert.equal(f.calls.cancel.length,cancels+1,'Destroyed controller must not keep duplicate key handlers');}finally{f.close();}});
 await test('context-mismatched restore keeps inputs but cannot reuse old candidate assets',async()=>{const f=fixture();try{await f.recommend();const saved=f.ui.snapshot(),renders=f.calls.render;f.context.key='changed/destination';f.remount(saved);assert.deepEqual(f.ui.snapshot().rows,rows);assert.equal(f.ui.snapshot().assets.length,0);assert.equal(f.doc.querySelectorAll('.discovery-card').length,0);assert.equal(f.calls.render,renders);assert.equal(f.calls.preview.length,0);}finally{f.close();}});
 await test('exact failed commit stays open; pending double Apply invokes host once',async()=>{const f=fixture();try{await f.recommend();await f.show(0);f.commitMode='defer';const a=f.doc.getElementById('discoveryApplyPreview').onclick(),b=f.doc.getElementById('discoveryApplyPreview').onclick();assert.equal(await b,false);assert.equal(f.calls.commit.length,1);assert.equal(f.calls.preview.at(-1).input,f.calls.commit[0].input,'Commit reuses the same decorated preview asset identity');f.pending.find(p=>p.commit).resolve(false);assert.equal(await a,false);assert.equal(f.host.open,true);assert.equal(f.doc.getElementById('discoveryApplyPreview').disabled,true);f.previewMode='success';await f.show(0);f.commitMode='success';assert.equal(await f.doc.getElementById('discoveryApplyPreview').onclick(),true);assert.equal(f.host.open,false);assert.equal(f.calls.commit.length,2);}finally{f.close();}});
 await test('same-filename data read resets file input while retaining privacy filename guard',async()=>{const f=fixture();try{f.ui.open();const file={name:'private-study.csv',size:100,text:async()=>rows.map(r=>r.join(',')).join('\n')},input=f.doc.getElementById('discoveryFile');Object.defineProperty(input,'files',{configurable:true,value:[file]});await input.onchange();assert.equal(input.value,'');assert.equal(f.ui.snapshot().privateFilename,file.name);f.context.rows=[['unit','group','value'],['old','Old','99']];[...f.doc.querySelectorAll('button')].find(b=>b.textContent==='Use current workbench').click();assert.equal(f.ui.snapshot().rows.length,2);await input.onchange();assert.deepEqual(f.ui.snapshot().rows,rows);assert.equal(input.value,'');assert.equal(f.ui.snapshot().privateFilename,file.name);}finally{f.close();}});
 await test('literature stays opt-in; table values remain blocked after language restore',async()=>{const f=fixture();try{await f.recommend();const lit=f.doc.getElementById('discoveryEvidence'),topic=lit.querySelector('.literature-topic');topic.value='Control';[...lit.querySelectorAll('button')].find(b=>b.textContent==='Find examples').click();await tick();assert.equal(f.calls.search,0);assert.match(lit.querySelector('.literature-status').textContent,/short topic/);topic.value='cell viability';lit.querySelectorAll('.literature-semantics input')[0].value='public cells';const snapshot=f.ui.snapshot();f.language='zh-CN';f.remount(snapshot);await tick();assert.equal(f.calls.search,0);const restored=f.doc.getElementById('discoveryEvidence');assert.equal(restored.querySelector('.literature-topic').value,'cell viability');assert.equal(restored.querySelectorAll('.literature-semantics input')[0].value,'public cells');restored.querySelector('.literature-topic').value='Control';[...restored.querySelectorAll('button')].find(b=>b.textContent==='查找文献实例').click();await tick();assert.equal(f.calls.search,0);}finally{f.close();}});
 await test('late local renderer cannot restore invalidated candidates',async()=>{const f=fixture();try{let resolveRender,renderSignal;const render=f.api.render;f.api.render=(c,signal)=>{renderSignal=signal;return new Promise(resolve=>{resolveRender=()=>render(c,signal).then(resolve);});};const pending=f.recommend();await tick();assert.equal(typeof resolveRender,'function');f.field('research_question').value='changed locally';f.event(f.field('research_question'));assert.equal(renderSignal.aborted,true);await resolveRender();await pending;assert.equal(f.doc.querySelectorAll('.discovery-card').length,0);assert.equal(f.ui.snapshot().assets.length,0);assert.equal(f.calls.preview.length,0);assert.equal(f.calls.commit.length,0);}finally{f.close();}});
 await test('legacy apply callback remains compatible without inventing canvas preview',async()=>{const f=fixture();try{delete f.api.previewCandidate;delete f.api.commitCandidate;let applied=null;f.api.apply=asset=>{applied=asset;};await f.recommend();assert.equal(f.doc.querySelector('.discovery-preview').disabled,true);assert.equal(await f.apply(0),true);assert.equal(f.host.open,false);assert.deepEqual(applied.discovery.sourceRows,rows);assert.equal(f.calls.preview.length,0);}finally{f.close();}});
 await test('language restore preserves last-valid A while failed B stays selected and cannot apply',async()=>{const f=fixture();try{await f.recommend();await f.show(0);const a=f.ui.snapshot().activeChartId;f.previewMode='fail';await f.show(1);const saved=f.ui.snapshot(),b=saved.selectedChartId;assert.notEqual(a,b);assert.equal(saved.previewPhase,'error');assert.equal(saved.activeChartId,a);f.previewMode='success';f.language='zh-CN';f.remount(saved);await tick();const restored=f.ui.snapshot();assert.equal(f.visual,a,'Language rebuild must restore the real last-valid A shadow, not committed baseline');assert.equal(restored.activeChartId,a);assert.equal(restored.selectedChartId,b);assert.equal(restored.previewPhase,'error');assert.equal(restored.previewFailed,true);assert.equal(f.doc.getElementById('discoveryApplyPreview').disabled,true);assert.equal(await f.apply(1),false);assert.equal(f.calls.commit.length,0);f.calls.preview.at(-1).meta.onState({status:'cancelled'});assert.equal(f.ui.snapshot().activeChartId,null,'Canvas cancellation of restored A must synchronize the failed B footer');}finally{f.close();}});
 await test('non-text dock shortcuts bubble, text editing stays local and handled Escape is consumed',async()=>{const f=fixture();try{await f.recommend();await f.show(0);let undo=0,escapes=0;f.doc.addEventListener('keydown',event=>{if(event.key==='Escape')escapes++;if(event.ctrlKey&&event.key==='z')undo++;});const button=f.doc.querySelector('.discovery-preview');button.focus();button.dispatchEvent(new f.dom.window.KeyboardEvent('keydown',{key:'z',ctrlKey:true,bubbles:true,cancelable:true}));assert.equal(undo,1,'An eligible non-text button must not swallow editor Undo');f.field('research_question').focus();f.field('research_question').dispatchEvent(new f.dom.window.KeyboardEvent('keydown',{key:'z',ctrlKey:true,bubbles:true,cancelable:true}));assert.equal(undo,1,'Text editing shortcuts stay inside the local field');button.focus();const event=new f.dom.window.KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true});button.dispatchEvent(event);assert.equal(event.defaultPrevented,true);assert.equal(escapes,0);assert.equal(f.ui.snapshot().activeChartId,null);}finally{f.close();}});
 await test('failed new file clears source, overview, roles and exclusions without falling back to old rows',async()=>{for(const mode of ['too-large','read-error','invalid-columns']){const f=fixture();try{await f.recommend();const oldDesign=f.field('design').value,renders=f.calls.render;f.context.rows=copy(rows);f.context.provenance='user-data';const input=f.doc.getElementById('discoveryFile'),file={name:'NEW-'+mode+'.csv',size:mode==='too-large'?2000001:100,text:async()=>{if(mode==='read-error')throw Error('Controlled local read failure');return 'same,same\n1,2';}};Object.defineProperty(input,'files',{configurable:true,value:[file]});await input.onchange();const saved=f.ui.snapshot();assert.equal(saved.rows,null,'A rejected new file cannot leave old measurements available');assert.equal(saved.profile,null);assert.equal(saved.assets.length,0);assert.equal(f.doc.querySelectorAll('.discovery-card').length,0);assert.equal(f.doc.querySelectorAll('#discoverySummary p').length,1);assert.doesNotMatch(f.doc.getElementById('discoverySummary').textContent,/Control|Treatment|6 rows/);assert.equal(f.doc.querySelectorAll('details>label').length,0);assert.equal(f.field('unit_confirmed').checked,false);assert.equal(f.field('design').value,'','The previous design is not an answer for a rejected file');assert(f.doc.getElementById('discoveryReuseDesign').hidden);assert.equal(f.doc.getElementById('discoveryRun').disabled,true);await f.doc.getElementById('discoveryRun').onclick();assert.equal(f.calls.render,renders);assert.equal(f.ui.snapshot().result,null);assert.equal(f.ui.snapshot().privateFilename,file.name);f.host.close();f.ui.open();assert.equal(f.ui.snapshot().rows,null,'Reopen cannot auto-import old project rows after a failed user file');f.remount(f.ui.snapshot());assert.equal(f.ui.snapshot().rows,null,'Language snapshot cannot auto-import old rows either');
   f.ui.loadInput({text:rows.map(r=>r.join(',')).join('\n')});
   assert.equal(f.field('design').value,'');
   f.doc.getElementById('discoveryReuseDesign').click();
   assert.equal(f.field('design').value,oldDesign,'The human design draft can be recovered explicitly');
   assert.equal(f.field('unit_confirmed').checked,false);}finally{f.close();}}});
 await test('editing pasted source preserves the raw draft and requires explicit design reuse',async()=>{const f=fixture();try{await f.recommend();const design=f.field('design').value,paste=f.doc.getElementById('discoveryData');paste.value='unfinished header,';f.event(paste);assert.equal(f.ui.snapshot().rows,null);assert.equal(f.ui.snapshot().profile,null);assert.equal(f.ui.snapshot().paste,'unfinished header,');assert.equal(f.field('unit_confirmed').checked,false);assert.equal(f.field('design').value,'');assert.notEqual(f.field('design').value,design);assert.equal(f.doc.querySelectorAll('.discovery-card').length,0);assert.doesNotMatch(f.doc.getElementById('discoverySummary').textContent,/Control|Treatment|6 rows/);assert.equal(f.doc.getElementById('discoveryRun').disabled,true);}finally{f.close();}});
 await test('optional background stays collapsed and retains its draft across language restore',async()=>{
  const f=fixture();
  try{
   f.ui.open();
   const background=f.doc.getElementById('discoveryBackground');
   assert.equal(background.open,false);
   assert.equal(f.field('data_level').closest('details'),null);
   assert.equal(f.field('research_question').closest('details'),background);
   assert(f.doc.getElementById('discoveryData').getAttribute('aria-label'));
   assert(f.doc.getElementById('discoveryFile').getAttribute('aria-label'));
   assert.equal(f.doc.querySelector('.discovery-preview-actions').hidden,true);
   background.open=true;f.field('research_question').value='Retained local question';
   f.remount(f.ui.snapshot());
   assert.equal(f.doc.getElementById('discoveryBackground').open,true);
   assert.equal(f.field('research_question').value,'Retained local question');
  }finally{f.close();}
 });
 await test('pending recommendations disable duplicate clicks and become retryable after completion',async()=>{
  const f=fixture();
  try{
   const render=f.api.render;let first=true,release;
   f.api.render=async(...args)=>{if(first){first=false;await new Promise(resolve=>{release=resolve;});}return render(...args);};
   const pending=f.recommend();await tick();
   assert.equal(f.doc.getElementById('discoveryRun').disabled,true);
   release();await pending;
   assert.equal(f.doc.getElementById('discoveryRun').disabled,false);
   assert(f.ui.snapshot().assets.length>=3);
  }finally{f.close();}
 });
 console.log('PASS '+passed+' controlled discovery dock/session groups. These tests do not prove browser rendering, literature accuracy or image-detection accuracy.');
})().catch(error=>{console.error(error);process.exitCode=1;});
