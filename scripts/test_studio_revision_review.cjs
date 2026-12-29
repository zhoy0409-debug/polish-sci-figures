'use strict';
const assert=require('node:assert/strict');
const from=name=>require('../skills/polish-sci-figures/assets/figure-studio/'+name+'.js');
const C=from('figure-caption'),Q=from('figure-quality'),W=from('quality-workspace');
{
  const M=from('manuscript-references');
  const record={id:'panel-1',label:'A',groups:[{name:'Control',n:12},{name:'Treatment',n:12}],
    estimand:{name:'mean(Treatment) - mean(Control)',estimate:2.475,ci95:[1.948615,3.001385]}};
  const signed='Fig. 2A · Treatment − Control = 2.48 (95% CI 1.95–3.00)';
  const opposite='图 2A · Treatment − Control = −2.48（95% 置信区间 −3.00 至 −1.95）';
  const status=(text,change={})=>C.compare(text,[{...record,...change}],'2').effects[0]?.status;
  assert.equal(status(signed),'consistent');
  assert.equal(status('Fig. 2A Treatment − Control = 2.48, 95% confidence interval 1.95 to 3.00.'),'consistent');
  assert.equal(status(opposite),'mismatch');
  assert.equal(status(opposite.replace('Treatment − Control','Control − Treatment')),'reversed');
  assert.equal(status(signed.replace('1.95','1.50')),'mismatch');
  assert.equal(status(signed.replace('2.48','2.84')),'mismatch');
  assert.equal(status(signed,{pending:true}),'unverified');
  assert.equal(status(signed.replace('Treatment − Control','Mean difference')),'unverified');
  assert.equal(status(signed.replace('Fig. 2A','Fig. 2A–C')),'unverified');
  assert.equal(status(signed.replace('Fig. 2A','Fig. 3A')),undefined);
  assert.equal(status(signed.replace('2.48','2.48 mg')),'unverified');
  assert.equal(status(signed.replace('2.48','2.48e-5')),'unverified');
  assert.equal(status(signed.replace('·','· Sensitivity analysis.')),'unverified');
  assert.equal(status(signed.replace('95%','bootstrap 95%')),'unverified');
  const observed=M.inspect(M.quartoLines(opposite),[record],'2',C);
  assert.deepEqual(observed.find(x=>x.kind==='mismatch').targets,['panel-1']);
  console.log('PASS signed two-group mean differences and interval endpoints respect direction, precision and scope');
}
const records=['A','B','C','D','E','F'].map((label,i)=>({id:'panel-'+i,label,method:'',pending:false,revision:String(i).repeat(64),groups:[{name:'Control',n:i?8:12}]}));
assert.deepEqual(C.references('Fig. 2A, B and C','2'),['A','B','C']);
assert.deepEqual(C.references('图2A、B和C','2'),['A','B','C']);
assert.deepEqual(C.references('图2A，n = 12，P = 0.032。','2'),['A']);
assert.deepEqual(C.references('Fig. 2A–C, P = 0.032.','2'),['A','B','C']);
assert.deepEqual(C.references('Fig. 2N, P and R','2'),['N','P','R']);
assert.deepEqual(C.references('Fig. 2P, n = 12','2'),['P']);
const shorthand='图2A：Control（n = 12）；3B：Control（n = 8）。';
assert.deepEqual(C.compare(shorthand,records,'2').counts,[]);
assert.deepEqual(C.compare(shorthand,records,'3').labels,['B']);
assert(C.compare(shorthand,records,'').unassigned);
assert.equal(C.compare('图2A：Control（N＝8）',records,'2').counts.length,1);
assert.equal(C.compare('图2A：Control（N＝8）',records,'2').counts[0].text,8);
assert.match(C.draft([{...records[0],method:'Welch',annotationText:'Mann–Whitney U'}],true),/Welch.*Mann–Whitney/);
assert(!C.draft([{...records[0],pending:true,annotationText:'STALE'}],true).includes('STALE'));
assert.deepEqual(C.references('Fig. S2A–C, E and F','S2'),['A','B','C','E','F']);
assert.deepEqual(C.references('Fig. 2A to D','2'),['A','B','C','D']);
assert.deepEqual(C.references('图 2D，图3E（A）','2'),['D']);
const line='Fig. 2A: Control (n = 12). Fig. 3B: Control (n = 8).';
assert.deepEqual(C.compare(line,records,'2').counts,[]);
assert.deepEqual(C.compare(line,records,'3').counts,[]);
assert.equal(C.compare(line,records,'').unassigned,true);
assert.deepEqual(C.compare(line,records,'').targets,[]);
assert.equal(C.compare('Fig. 2A: Healthy Control (n = 6)',records,'2').counts.length,0);
assert.equal(C.compare('Fig. 2A · Control (n = 6)',records,'2').counts.length,1);
assert.equal(C.compare('Fig. 2A and B: Control (n = 7)',records,'2').unassigned,true);
const two=C.compare('Fig. 2A: Control (n = 10). Fig. 2B: Control (n = 6)',records,'2');
assert.deepEqual(two.counts.map(r=>[r.label,r.record,r.text]),[['A',12,10],['B',8,6]]);
assert(!two.unassigned);
assert.equal(C.compare('Fig. 2A: Control (n = 8)',records.concat(records),'2').counts.length,0);
let key=0;
const nextId=()=>'R'+(++key);
const start=C.reconcile([],['Fig. 2A: title','Fig. 2B: text'],'2',records,nextId).rows;
assert(start[0].uid&&start[1].uid&&start[0].uid!==start[1].uid);
start[0].note='Review again';start[0].reply='Response';start[0].after=start[0].before;start[0].confirmedAt=new Date().toISOString();
const next=C.reconcile(start,['Fig. 2B: text','Fig. 2A: Title'],'2',records,nextId).rows;
assert.deepEqual(next.map(r=>r.id),['R2','R1']);
assert.equal(next[1].note,'Review again');assert.equal(next[1].reply,'Response');
assert.equal(next[1].after,undefined);assert(next[1].lastConfirmed);
assert.deepEqual(C.reconcile(structuredClone(next),['Fig. 2B: text','Fig. 2A: new topic'],'2',records,nextId).inferred,['R1']);
const flipped=records.map(r=>({...r,label:r.label==='A'?'B':r.label==='B'?'A':r.label}));
const relabel=C.resolve(next[1],flipped);assert(relabel.redirected);assert.equal(relabel.now[0].id,'panel-0');assert.equal(relabel.now[0].label,'B');
assert.equal(C.resolve(next[1],records.slice(1)).missing[0],'panel-0');
const log={projectId:'0123456789abcdef1234',schema:'figure-studio-revisions/1',entries:next};
const read=data=>C.parseLog(JSON.stringify(data),log.projectId);
{
  const t=(_,english)=>english;
  const panel={...records[0],method:'Welch',groups:[{name:'Control',n:12},{name:'Treatment',n:12}],
    estimand:{name:'mean(Treatment) - mean(Control)',estimate:2.475,ci95:[1.948615,3.001385],ciMethod:'Welch-Satterthwaite'},
    annotation:{role:'primary',method:'Welch',active:true,p_value:0.0000123,sets:[{private:'not part of a snapshot'}]}};
  const row=C.reconcile([],['Reviewer 1: Fig. 2A'],'2',[panel],nextId).rows[0];
  row.after=structuredClone(row.before);row.reply='Checked.';
  const load=r=>read({...log,entries:[r]})[0];
  const recovered=load(row);
  assert.equal(recovered.after,undefined);
  assert.deepEqual(recovered.lastConfirmed,row.before);
  assert(!JSON.stringify(recovered).includes('private'));
  assert(!C.resolve(recovered,[panel]).changed);
  const data={...panel,method:'Paired',groups:[{name:'Treatment',n:10},{name:'Control',n:10}],
    estimand:{name:'paired mean(Control - Treatment)',estimate:-3,ci95:[-4,-2],ciMethod:'paired'},
    annotation:{role:'sensitivity',method:'Rank test',active:false,p_value:0.000015}};
  const result=C.resolve(row,[data]);
  assert(result.changed);assert(!row.after);
  const delta=C.differences(row.lastConfirmed,result.now,t).join('\n');
  assert.match(delta,/Control · n  12 → 10/);
  assert.match(delta,/Welch → Paired/);
  assert.match(delta,/mean\(Treatment\) - mean\(Control\).*→ paired mean\(Control - Treatment\)/);
  assert.match(delta,/Figure annotation.*Primary analysis.*→ Not annotated.*Sensitivity analysis.*P = 0.000015/);
  const tiny={...panel,estimand:{...panel.estimand,estimate:2.4750007}};
  const numerical=C.differences(recovered.before,C.resolve(recovered,[tiny]).now,t);
  assert.equal(numerical.length,1);assert.match(numerical[0],/2\.475 → 2\.4750007/);
  const style=C.resolve(recovered,[{...panel,revision:'d'.repeat(64)}]);
  assert(style.changed);assert.deepEqual(C.differences(recovered.before,style.now,t),[]);
  assert.deepEqual(C.differences(recovered.before,C.resolve(recovered,[{...panel,pending:true}]).now,t),[]);
  const legacy=structuredClone(row);delete legacy.lastConfirmed[0].evidence;delete legacy.before[0].evidence;
  assert(!C.resolve(load(legacy),[panel]).changed,'old logs do not invent numerical changes');
  for(const mutate of [e=>e.mean.ci95=[1,0],e=>e.mark.p=-1,e=>e.mark.role='unknown',e=>e.mean.estimate='3']){
    const bad=structuredClone(row);mutate(bad.before[0].evidence);assert.throws(()=>load(bad),/invalid-log/);
  }
  console.log('PASS compact revision comparisons respect analysis roles, old logs and pending panels');
}
assert.equal(read(log)[1].reply,'Response');
assert.throws(()=>read({...log,projectId:'other'}),/other-project/);
for(const entries of [[next[0],next[0]],[{...next[0],id:'!!'}],[{...next[0],before:[{id:'invalid'}]}],[{...next[0],reply:'x'.repeat(4001)}]]){
  assert.throws(()=>read({...log,entries}),/invalid-log/);
}
assert.equal(read({...log,entries:[{...next[0],id:undefined,unknown:'ignore',after:next[0].before}]})[0].after,undefined);
{
  const comments=['Reviewer #1: Fig. 2A','审稿人二：图2B','Reviewer 1: Fig. 2C','R1: Fig. 2D','Reviewer 1: Fig. 2E','Reviewer 2: Fig. 2F'];
  const rows=C.reconcile([],comments,'2',records,nextId).rows;
  assert.deepEqual(rows.map(r=>r.reviewer),['1','2','1','','1','2']);
  const unresolved=C.reconcile([],['Reviewer 1 and 2: Fig. 2A','审稿人一和二：图2B','审稿人 1 及审稿人 2：图 2C'],'2',records,nextId);
  assert(unresolved.rows.every(row=>!row.reviewer));
  rows.forEach((r,i)=>{r.reply='answer-'+i;r.note='internal-only';r.after=r.before;});
  delete rows[2].after;rows[4].reply='  ';
  const draft=scope=>C.responseDraft(C.responseRows(rows,records),scope,(zh,en)=>en);
  assert.equal(draft(''),'');
  assert.equal(draft('3'),'');
  assert.match(draft('1'),/answer-0/);assert(!/answer-[1235]|图2B|Fig\. 2[CE]|internal-only|To complete/.test(draft('1')));
  assert.match(draft('2'),/answer-1/);assert.match(draft('2'),/answer-5/);assert(!draft('2').includes('answer-0'));
  assert.match(draft('author'),/To complete/);assert(!draft('author').includes('internal-only'));
  assert.equal(C.responseDraft(C.responseRows(rows,flipped),'1',zh=>zh),'');
  const prior=read({...log,entries:rows});
  assert(prior.every(r=>!r.after));assert.equal(prior[1].reviewer,'2');
  assert.throws(()=>read({...log,entries:[{...rows[0],reviewer:'x'}]}),/invalid-log/);
  const revised=comments.slice();revised[0]='Reviewer #2: Fig. 2A';
  assert.equal(C.reconcile(rows,revised,'2',records,nextId).rows[0].reply,'');
}
const out={widthMm:88,heightMm:40,dpi:600,panel:null},basis=W.reviewBasis({minTextPt:8,minLinePt:.25},{name:'Journal',ruleId:'rule-one'});
const review={output:out,reviewBasis:basis};
assert(W.matchesOutput(review,out,null,'svg',basis));
for(const change of [{minTextPt:36},{minLinePt:.4},{ruleId:'other'}])assert(!W.matchesOutput(review,out,null,'svg',{...basis,...change}));
assert(!W.matchesOutput(review,out,'panel-0','svg',basis));
assert(!W.matchesOutput({...review,output:{...out,format:'tif'}},out,null,'svg',basis));
const text={kind:'text',id:'t',target:{panel:'panel-0',key:'e1'},text:'Title',box:{x:10,y:10,width:30,height:12},sizePt:10};
const path={kind:'line',id:'path',strokePt:1,target:{panel:'panel-0',key:'e2'},box:{x:0,y:16,width:90,height:0},segments:[[0,16,90,16]]};
const findings=(items)=>Q.inspect({paper:{x:0,y:0,width:100,height:50},items}).issues;
assert.equal(findings([text,path]).find(i=>i.code==='text-line-crossing').related.key,'e2');
assert(!findings([text,{...path,segments:[[0,22,90,22]]}]).some(i=>i.code==='text-line-crossing'));
assert(!findings([path,{...text,background:'#ffffff'}]).some(i=>i.code==='text-line-crossing'));
assert.deepEqual(Q.pathSegments('M0 16 h16 l12 4'),[[0,16,16,16],[16,16,28,20]]);
assert.deepEqual(Q.pathSegments('M0 16 C1 1 32 1 90 16'),[]);
assert.equal(findings([text,{kind:'graphic',id:'rect',target:{annotation:'a1'},coveringAnnotation:true,box:text.box}])[0].code,'annotation-overlap');
console.log('PASS scoped panel counts, stable revision records, safe log parsing, preflight policy and geometry');
