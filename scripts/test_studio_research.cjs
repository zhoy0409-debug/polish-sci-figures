'use strict';
const assert=require('node:assert/strict');
const R=require('../skills/polish-sci-figures/assets/figure-studio/research-workspace.js');
const C=require('../skills/polish-sci-figures/assets/figure-studio/figure-caption.js');
const demo=require('../demo/first-figure/first-figure.json');
const refs=[{id:'panel-1',label:'A'},{id:'panel-2',label:'B'}];
const M=require('../skills/polish-sci-figures/assets/figure-studio/manuscript-references.js');
const proof='图2A 显示原始分布。图2B 组间比较。图2A 展示误差线。图3B 保密内容。';
const scoped={schema:R.PLAN,number:'2',question:'',results:proof,rows:R.propose(proof,'2',refs,C.references)};
assert.equal(scoped.rows.length,2);
assert.deepEqual(R.anchors(scoped,scoped.rows[0]).map(a=>a.index),[0,proof.lastIndexOf('图2A')]);
assert.equal(R.updateImpact(scoped,['panel-3']),null);
assert.equal(R.updateImpact(scoped,[]),null);
assert.deepEqual(R.updateImpact(scoped,['panel-1']),{ids:['panel-1'],count:2});
const shared='图2A 和图2B 展示同一组测量。';
const paired={results:shared,rows:refs.map(({id})=>R.entry(id,shared))};
assert.deepEqual(R.updateImpact(paired,refs.map(r=>r.id)),{ids:['panel-1','panel-2'],count:1});
for(const results of ['',shared+shared,'其他句子。','前缀'+shared]){
  assert.equal(R.updateImpact({...paired,results},['panel-1']).count,null);
}
const revision='4'.repeat(64);
{
  const record={...refs[0],revision,groups:[{name:'Control',n:12},{name:'Treatment',n:12}],
    estimand:{name:'mean(Treatment) - mean(Control)',estimate:2.475,ci95:[1.948615,3.001385]}};
  const result='Fig. 2A: Control (n = 10). Fig. 2A: Treatment − Control = 2.48 (95% CI 1.95–3.00).';
  const inspect=(source,records=[record],results=source)=>R.excerptFindings({results,number:'2'},R.entry(record.id,source),records,(_,en)=>en);
  assert.deepEqual(inspect(result),[{excerpt:0,reason:'Control count differs. Text 10, record 12'}]);
  assert.deepEqual(inspect(result.replace('10','12')),[]);
  assert.match(inspect(result.replace('2.48','2.81'))[1].reason,/interval mismatch/);
  const mismatch=result.replace('2.48','2.81');
  const transfer=R.exportPlan({schema:R.PLAN,number:'2',results:mismatch,question:'',
    rows:R.propose(mismatch,'2',[record],C.references)},[record],'p');
  assert.match(transfer.review[1].reason,/interval mismatch/);
  assert(!transfer.review[1].reason.includes('95% CI'),'A warning should not disclose additional analysis values');
  assert.match(inspect('Fig. 2A: Control − Treatment = −2.48 (95% CI −3.00 to −1.95).')[0].reason,/Reversed/);
  assert.match(inspect('Control (n = 10) (Fig. 2A).')[0].reason,/precede/);
  assert.match(inspect('Fig. 2A: Control (n = 10), sensitivity analysis.')[0].reason,/analysis/);
  assert.match(inspect(result,[record,record])[0].reason,/analysis/);
  assert.deepEqual(inspect(result,[{...record,pending:true}]),[]);
  assert.deepEqual(inspect(result,[record],result.replace('10','12')),[]);
  assert.deepEqual(inspect(result.replaceAll('2A','S2A')),[]);
  assert.deepEqual(inspect('Fig. 2A: Control (n = 10)',[record],result),[]);
}
scoped.rows.forEach(row=>row.revision=revision);
const approved=()=>scoped.rows.map((r,i)=>R.bindingVerified(scoped,r,{...refs[i],revision}));
assert.deepEqual(approved(),[true,true]);
scoped.results=proof.replace('组间比较','新组间比较');
assert.deepEqual(approved(),[true,false]);
scoped.results=proof;
assert.deepEqual(approved(),[true,true]);
assert(!JSON.stringify(R.exportPlan(scoped,refs,'p')).includes('保密'));
assert(scoped.results.includes('保密'));
assert(!JSON.stringify(R.exportPlan({...scoped,results:proof+'仅限内部使用。'},refs,'p')).includes('内部使用'));
const mixed={...scoped,results:proof+'图2A 与图3B 共同展示。'};
assert(!R.exportPlan(mixed,refs,'p').plan.results.includes('共同'));
assert(R.exportPlan(mixed,refs,'p',true).plan.results.includes('共同'));
assert(!R.exportPlan(mixed,refs,'p',true).plan.results.includes('保密'));
for(const id of ['Supplementary Fig. S3B','Supplementary Figure S3B','Fig.\nS3B','补充图 S3B','Fig. S 3B','Supplementary Figure 2B','补图2B','附图2B','Supp. Fig. 2B']){
  const text='Fig. 2A shows one analysis. '+id+' INTERNAL-ONLY. Other private results.';
  const limited={...scoped,results:text,rows:R.propose(text,'2',refs,C.references)};
  const evidence=R.exportPlan(limited,refs,'p');
  assert.equal(evidence.plan.results,'Fig. 2A shows one analysis.');
  assert.equal(evidence.plan.rows.length,1);
  assert(!JSON.stringify(evidence).includes('INTERNAL-ONLY'));
  assert.equal(limited.results,text);
}
const oldSupplement={...scoped,results:'Fig. 2A here. Supplementary Fig. S3B private.',rows:[
  R.entry('panel-1','Fig. 2A here.'),R.entry('','Supplementary Fig.'),R.entry('','S3B private.')]};
assert.equal(R.scopePlan(oldSupplement).rows.length,1);
for(const shared of ['Figs. 2 and 3','Figs. 2, 3 and 4','Figures 2–4','图2和3','Figs. 2A–C and 3B','图2与图3']){
  const results='Fig. 2A data. '+shared+' BOTH.';
  const p={...scoped,results,rows:R.propose(results,'2',refs,C.references)};
  assert(!JSON.stringify(R.scopePlan(p)).includes('BOTH'),shared);
  assert(R.scopePlan(p,true).results.includes('BOTH'),shared);
}
assert.equal(R.propose('Fig. 2A, 12 participants were assessed.','2',refs,C.references)[0].panel,'panel-1');
assert.equal(R.propose('Supplementary Fig. S3B shows the values.','S3',refs,C.references)[0].panel,'panel-2');
const alt='Supplementary Fig. 2B shows the values.';
const supplementary=R.propose(alt,'S2',refs,C.references)[0];
assert.equal(supplementary.panel,'panel-2');assert.equal(supplementary.source,alt);
{
  const record={...refs[0],revision,groups:[{name:'Control',n:10}]};
  for(const label of ['Supplementary Figure 2A','Supplemental Fig. 2A','Supp. Fig. 2A','附图2A','补充图2A','补图2A','图 S 2A','Fig. S2A']){
    const sentence=label+' Control (n = 4)';
    assert.equal(R.propose(sentence,'S2',[record],C.references)[0].panel,record.id);
    assert.equal(R.propose(sentence,'2',[record],C.references).length,0);
    assert.deepEqual(C.compare(sentence,[record],'2').counts,[]);
    assert.equal(C.compare(sentence,[record],'S2').counts.length,1);
    const [token]=C.spans(sentence,'s2');
    assert.equal(token.active,true);assert.equal(sentence[token.at],'A');
    assert.equal(sentence.slice(token.start,token.end),label);
    assert.deepEqual(M.inspect(M.quartoLines(sentence),[record],'2',C),[]);
    assert.deepEqual(M.inspect(M.quartoLines(sentence),[record],'S2',C).map(x=>x.kind),['count','panel']);
  }
  const mixed='Figure 2A Control (n = 10). Supplementary Figure 2A Control (n = 4).';
  assert.deepEqual(C.compare(mixed,[record],'2').counts,[]);
  assert(C.compare(mixed,[record],'').unassigned);
  assert.deepEqual(C.figureScopes('Supp. Figs. 2A and 3B'),['S2','S3']);
  assert.deepEqual(C.references('Supp. Figs. 2A and 3B','S3'),['B']);
  const results='Fig. 2A displays the values.';
  const row={...R.entry(record.id,results,'primary','A'),revision},p={...scoped,results,rows:[row]};
  for(const [label,expected] of [['A',true],['a',true],['',false],['B',false]]){
    const current={...record,label};
    assert.equal(R.bindingVerified(p,row,current),expected);
    assert.equal(R.bindingVerified(p,{...row,reference:''},current),expected);
    assert.equal(R.audit(p,[current],zh=>zh).some(r=>r.reason.includes('图号与当前面板')),!expected);
    assert.equal(!!R.exportPlan(p,[current],'test').plan.rows[0].revision,expected);
  }
  assert(R.bindingVerified({results:'No explicit reference.'},{...row,reference:'',source:'No explicit reference.'},{...record,label:''}));
  for(const quote of ['Supplementary Figure 2A shows the values.','Fig. 2B shows the values.']){
    assert(!R.bindingVerified({...p,results:quote},{...row,source:quote},record));
  }
}
const quarto=M.quartoLines('![a](a.png){#fig-mouse}\nSee @fig-mouse and @fig-missing.\n~~~{r}\n#| label: fig-score\n# @fig-skip\n~~~\nSee @fig-score.');
{
  const records=[{...refs[0],revision,groups:[{name:'Control',n:12}]}];
  const lines=['Figure 2A: Control (n = 12).','Extended Data Fig. 2a: Control (n = 42).','Supplementary Fig. 2a: Control (n = 8).'];
  const results=lines.join('\n');
  for(const [i,number] of ['2','ED2','S2'].entries()){
    const plan={schema:R.PLAN,number,question:'',results,rows:R.propose(results,number,records,C.references)};
    assert.deepEqual(R.freshExcerpts(plan,'A'),[lines[i]]);
    const handoff=R.exportPlan(plan,records,'p');
    assert.equal(handoff.plan.results,lines[i]);
    assert.deepEqual(handoff.plan.rows.map(r=>r.panel),['panel-1']);
    assert.equal(handoff.review?.length||0,i===0?0:1);
    if(i)assert.equal(handoff.review[0].excerpt,1);
  }
  for(const label of ['Extended Data Fig. 2a','Ext. Data Fig. 2a','ED Fig. 2a','扩展数据图2a','Fig. ED2a','Extended\nData Fig. 2a','ED\nFig. 2a','Extended Data\nFig. 2a']){
    const text=label+': Control (n = 42).';
    assert.deepEqual(C.figureScopes(text),['ED2']);
    assert.equal(R.propose(text,'2',records,C.references).length,0);
    const [proposal]=R.propose(text,'ED2',records,C.references);
    assert.equal(proposal.panel,records[0].id);
    assert.equal(proposal.source,text);
    assert.deepEqual(M.inspect(M.quartoLines(text),records,'2',C),[]);
    assert.deepEqual(M.inspect(M.quartoLines(text),records,'ED2',C).map(x=>x.kind),['count','panel']);
  }
  const legacy={...R.entry(records[0].id,'Fig. 2a: Control (n = 42).','primary','A'),revision};
  assert(!R.bindingVerified({number:'2',results},legacy,records[0]));
  assert.deepEqual(C.figureScopes('Extended Data Figs. 2a and 3b'),['ED2','ED3']);
  assert.deepEqual(C.references('Extended Data Figs. 2a and 3b','ED3'),['B']);
}
const checks=M.inspect(quarto,refs,'2',C);
assert.deepEqual(checks.map(r=>r.kind),['linked','unresolved','linked']);
assert.equal(checks[1].index,2);
assert.equal(checks[1].label,'fig-missing');
assert.equal(M.inspect(M.quartoLines('A {#fig-a}\nB {#fig-a}'),refs,'2',C)[0].kind,'duplicate');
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
  await $('#researchNumber').fill('2');await $('#researchResults').fill('Fig. 2A displays the values.');
  await click('researchSuggest');await click('researchUse');
  const missing=$('#researchDialog .rs-list article').first();
  await missing.locator('select').first().selectOption('panel-0');
  assert(await missing.locator('input[type=checkbox]').isDisabled());
  assert.match(await missing.innerText(),/画布未显示 A/);
  await click('researchClose');await click('researchDiscard');
  const labelled=structuredClone(demo);
  labelled.state.panels['panel-0'].label={text:'A',x:5,y:12,size:10,font:'Arial',color:'#000000',bold:true,manual:true};
  labelled.project.initialState=structuredClone(labelled.state);
  await H.loadProject(p,labelled);await open();
  const multi='Fig. 2A: Control (n = 12).\nExtended Data Fig. 2a: Control (n = 42).';
  await $('#researchResults').fill(multi);
  await $('#researchNumberChoices').selectOption('ED2');
  assert.equal(await $('#researchNumber').inputValue(),'ED2');
  await click('researchSuggest');await click('researchUse');
  await $('#researchResults').fill(multi.replace('42','43'));
  assert.deepEqual(await $('#researchDialog .rs-list mark').allTextContents(),['2','3']);
  const claim='Fig. 2A: Control (n = 10).';
  await $('#researchNumber').fill('2');await $('#researchResults').fill('Fig. 2A. '+claim);
  await click('researchSuggest');await click('researchUse');
  const warning=$('#researchDialog .rs-checks .rs-issue');
  await warning.waitFor();assert.match(await warning.innerText(),/文中 10，记录 12/);
  await $('#researchDialog .rs-list input[type=checkbox]').first().check();
  await shot('evidence');
  await click('researchTab2');
  assert.match(await $('#researchLegend').inputValue(),/待核对/,'a confirmed link does not override numeric findings');
  await click('researchCheckValues');
  assert.equal(await $('#researchResults').evaluate(el=>el.value.slice(el.selectionStart,el.selectionEnd)),claim);
  await click('researchTab1');
  await $('#researchDialog .rs-issue').filter({hasText:'文中 10'}).getByText('定位原句').click();
  assert.equal(await $('#researchResults').evaluate(el=>el.value.slice(el.selectionStart,el.selectionEnd)),claim);
  await click('researchClose');await click('researchDiscard');await open();
  await $('#researchNumber').fill('2');await $('#researchQuestion').fill('TRAINING-QUESTION-491');
  await $('#researchResults').fill('Fig. 2A 展示组间差异。另有未准备的显微照片。');await click('researchSuggest');
  assert.equal(await p.locator('#researchDialog .rs-order button').count(),2);
  await click('researchUse');
  await p.locator('#researchDialog .rs-order button').last().click();
  assert(await p.locator('#researchDialog .rs-list article').last().locator('select').first().evaluate(n=>document.activeElement===n));
  await click('researchSuggest');await $('#researchUse').waitFor();
  await $('#researchResults').press('End');await $('#researchResults').press('Space');
  assert.equal(await p.locator('#researchUse').count(),0,'edited excerpts must invalidate unused proposals');
  const card=$('#researchDialog .rs-list article').first();await card.locator('select').first().selectOption('panel-0');
  await card.locator('input:not([type=checkbox])').fill('subject');
  await card.locator('input[type=checkbox]').check();await shot('planning');await click('researchApply');await click('researchTab1');await shot('review');
  const word=await p.evaluate(()=>{
    const xml='<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:bookmarkStart w:name="_Ref42"/><w:r><w:t>Fig. 2A</w:t></w:r></w:p><w:p><w:r><w:instrText> REF _Ref42 </w:instrText></w:r><w:r><w:t>See 2A.</w:t></w:r></w:p></w:body></w:document>';
    return StudioManuscriptReferences.wordLines(xml);
  });
  assert.deepEqual(word.map(r=>r.text),['Fig. 2A','See 2A.']);assert.equal(word[0].defs[0],word[1].refs[0]);assert.equal(word[1].refs[0],'_Ref42');
  await $('#manuscriptCheck summary').click();
  await $('#manuscriptFile').setInputFiles({name:'draft.qmd',mimeType:'text/plain',buffer:Buffer.from('See @fig-missing.')});
  await $('#manuscriptCheck strong').first().waitFor();assert.match(await $('#manuscriptCheck').innerText(),/fig-missing/);
  await click('researchTab2');const evidence=JSON.parse(await dl('researchExport'));
  assert.equal(evidence.plan.rows.length,2);assert.equal(evidence.plan.rows[0].unit,'subject');assert.equal(evidence.plan.rows[0].revision.length,64);
  assert(!JSON.stringify(evidence).includes('C01'));await click('researchSources');assert.match(await $('#researchStatus').innerText(),/勾选|Select/);
  await $('input[data-source]').first().check();const src=JSON.parse(await dl('researchSources'));assert.deepEqual(src.panels[0].rows,demo.project.panels[0].table.rows);
  await click('researchClose');const saved=await H.save(p);assert.deepEqual(saved.state.researchPlan,evidence.plan);
  await open();await $('#researchResults').fill('Fig. 2A shows the measurements. Supplementary Fig. S3B contains INTERNAL-ONLY.');
  await click('researchSuggest');await click('researchUse');await click('researchTab2');
  const scopedFile=JSON.parse(await dl('researchExport'));assert.equal(scopedFile.plan.results,'Fig. 2A shows the measurements.');
  assert(!JSON.stringify(scopedFile).includes('INTERNAL-ONLY'));await click('researchClose');await click('researchDiscard');
  await H.loadProject(p,saved);await open();assert.equal(await $('#researchQuestion').inputValue(),'TRAINING-QUESTION-491');
  await click('researchTab2');await $('#researchInput').setInputFiles({name:'evidence.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(evidence))});
  await click('researchReplace');assert(!(await card.locator('input[type=checkbox]').isChecked()));await click('researchClose');await click('researchDiscard');
  await p.keyboard.press('Control+k');await $('#commandQuery').fill('科研规划');
  await $('#command-research').click();await $('#researchQuestion').waitFor();await click('researchClose');
  await open('shareOpen');await shot('sharing');await click('researchCopy');await $('#researchConsent').waitFor();assert(await $('#researchDownload').isDisabled());
  await $('#researchConsent').check();const blob=await dl('researchDownload');assert(!blob.includes('TRAINING-QUESTION-491')&&!blob.includes('C01'));
  const choose=$('#researchDialog details:has(#recheckShare)');await choose.locator('summary').click();await choose.locator('input').first().check();
  assert(!await $('#researchConsent').isChecked());assert(await $('#researchConsent').isDisabled());assert(await $('#researchDownload').isDisabled());
  await click('recheckShare');await $('#researchConsent').waitFor();assert(!await $('#researchConsent').isChecked());assert(await $('#researchDownload').isDisabled());
  await $('#researchConsent').check();const flattened=JSON.parse(await dl('researchDownload'));
  const labels=doc=>doc.project.panels[0].variants[0].svg.split('<text').length-1;
  assert.equal(labels(flattened),labels(JSON.parse(blob))-1);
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
