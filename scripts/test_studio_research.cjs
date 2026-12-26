'use strict';
const assert=require('node:assert/strict');
const R=require('../skills/polish-sci-figures/assets/figure-studio/research-workspace.js');
const C=require('../skills/polish-sci-figures/assets/figure-studio/figure-caption.js');
const demo=require('../demo/first-figure/first-figure.json');
const refs=[{id:'panel-1',label:'A'},{id:'panel-2',label:'B'}];
const rows=R.propose('Results in Fig. 2A.\nComparison (Fig. 2B).\nFig. 3C.','2',refs,C.references);
assert.deepEqual(rows.map(r=>r.panel),['panel-1','panel-2']);
assert.equal(R.propose('Fig. 2A and Fig. 3C','2',refs,C.references)[0].panel,'');
const plan={schema:R.PLAN,number:'2',question:'Which group?',results:'X',rows};
assert.throws(()=>R.validate({...plan,rows:[rows[0],rows[0]]}));
assert.throws(()=>R.validate({...plan,rows:[{...rows[0],command:'open'}]}));
rows[0].revision='a'.repeat(64);
const core=require('../skills/polish-sci-figures/assets/figure-studio/studio.js');
core.validateState({...demo.state,researchPlan:plan},demo.project);
assert.throws(()=>core.validateState({...demo.state,researchPlan:{...plan,results:7}},demo.project));
const log=R.exportPlan(plan,refs,'project');
assert.equal(R.importPlan(log,refs,'project').rows[0].revision,'');
assert.throws(()=>R.importPlan(log,refs,'foreign'));
assert.ok(!JSON.stringify(log).includes('original.tif'));
if(!process.argv[2]){console.log('Research contract OK');process.exit(0);}
(async()=>{
 const H=require('./test_studio_carbon_helpers.cjs'),{chromium}=require('playwright'),{path,fs}=H;
 const url=/^http:/.test(process.argv[2])?H.localUrl(process.argv[2]):require('node:url').pathToFileURL(path.resolve(process.argv[2])).href;
 const b=await chromium.launch({headless:true,...(process.env.STUDIO_TIFF_BROWSER==='chromium'?{}:{channel:'chrome'})});
 const {page:p,errors,remote}=await H.browserPage(b,{viewport:{width:1280,height:720}});
 p.setDefaultTimeout(13000);const $=s=>p.locator(s),click=id=>$('#'+id).click();
 const shot=async f=>{if(process.env.RESEARCH_SCREEN)await p.screenshot({path:path.join(process.env.RESEARCH_SCREEN,f+'.png')});};
 async function dl(id){const pending=p.waitForEvent('download');await click(id);const d=await pending;return fs.readFileSync(await d.path());}
 async function open(id='researchOpen'){await $('#projectMenu summary').click();await click(id);await $('#researchDialog nav button').first().waitFor();}
 try{
  await p.goto(url);await p.waitForFunction(()=>!document.body.inert&&!!document.querySelector('#projectMenu summary'));await $('#language').selectOption('zh-CN');await H.dismiss(p);
  await H.loadProject(p,demo);await open();
  await $('#researchNumber').fill('2');await $('#researchQuestion').fill('TRAINING-QUESTION-491');
  await $('#researchResults').fill('Fig. 2A 展示组间差异。另有未准备的显微照片。');await click('researchSuggest');await click('researchUse');
  const card=$('#researchDialog .rs-list article').first();await card.locator('select').first().selectOption('panel-0');
  await card.locator('input:not([type=checkbox])').fill('subject');
  await card.locator('input[type=checkbox]').check();await shot('planning');await click('researchApply');await click('researchTab1');await shot('review');
  await click('researchTab2');const evidence=JSON.parse(await dl('researchExport'));
  assert.equal(evidence.plan.rows.length,2);assert.equal(evidence.plan.rows[0].unit,'subject');assert.equal(evidence.plan.rows[0].revision.length,64);
  assert(!JSON.stringify(evidence).includes('C01'));await click('researchSources');assert.match(await $('#researchStatus').innerText(),/勾选|Select/);
  await $('input[data-source]').first().check();const src=JSON.parse(await dl('researchSources'));assert.deepEqual(src.panels[0].rows,demo.project.panels[0].table.rows);
  await click('researchClose');const saved=await H.save(p);assert.deepEqual(saved.state.researchPlan,evidence.plan);
  await H.loadProject(p,saved);await open();assert.equal(await $('#researchQuestion').inputValue(),'TRAINING-QUESTION-491');
  await click('researchTab2');await $('#researchInput').setInputFiles({name:'evidence.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(evidence))});
  await click('researchReplace');assert(!(await card.locator('input[type=checkbox]').isChecked()));await click('researchClose');await click('researchDiscard');
  await p.keyboard.press('Control+k');await $('#commandQuery').fill('科研规划');
  await $('#command-research').click();await $('#researchQuestion').waitFor();await click('researchClose');
  await open('shareOpen');await shot('sharing');await click('researchCopy');await $('#researchConsent').waitFor();assert(await $('#researchDownload').isDisabled());
  await $('#researchConsent').check();const blob=await dl('researchDownload');assert(!blob.includes('TRAINING-QUESTION-491')&&!blob.includes('C01'));
  const clean=JSON.parse(blob);assert(!clean.history&&!clean.project.panels[0].table&&clean.project.id!==demo.project.id);
  await shot('sharing-ready');await click('researchPng');await $('#researchConsent').waitFor();await $('#researchConsent').check();const image=await dl('researchDownload');assert.equal(image.readUInt32BE(0),0x89504e47);
  await click('researchClose');assert.deepEqual((await H.save(p)).state,saved.state);
  await H.loadProject(p,clean);assert(await $('#artboard text[data-key]').count()>0);await shot('copy');
  await $('#language').selectOption('en');await open();await p.setViewportSize({width:390,height:844});await shot('mobile');
  for(let n=0;n<4;n++){await click('researchTab'+n);assert(await $('#researchDialog').evaluate(x=>x.scrollWidth<=x.clientWidth+1));}
  assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);console.log('Research panel, sharing, re-open and transfer passed.');
 }catch(e){await shot('failure');console.error(errors,await $('#researchStatus').textContent({timeout:800}).catch(()=>''),(await $('body').innerText()).slice(0,155));throw e;}
 finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
