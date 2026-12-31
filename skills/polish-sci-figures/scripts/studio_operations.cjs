#!/usr/bin/env node
'use strict';
// This CLI deliberately cannot invent DOM identities. Element operations are
// preflighted in Studio using the editor's actual sanitizer and source snapshot.
const fs=require('node:fs'),path=require('node:path'),ops=require('../assets/figure-studio/project-operations.js'),planning=require('../assets/figure-studio/figure-planning.js'),core=require('../assets/figure-studio/studio.js');
function read(file){if(fs.statSync(file).size>200000000)throw Error('Input exceeds 200 MB');return JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''));}
async function main(){const [command,input,patchFile,output,confirmation]=process.argv.slice(2);if(!['inspect','apply','plan','evidence'].includes(command)||!input||command==='apply'&&(!patchFile||!output)||command==='plan'&&!patchFile)throw Error('Usage: node studio_operations.cjs inspect PROJECT | plan PROJECT ASSIGNMENTS | apply PROJECT PATCH NEW_OUTPUT [--confirm-scientific-change]');const payload=read(input);
 if(Array.isArray(payload?.candidates)&&payload.profile)
   throw Error(payload.project?.file||payload.candidates.some(c=>c?.renderer_status==='rendered')?
     '这是选图报告，请打开 figure-discovery.project.json 或从网页预览保存工程 / Open figure-discovery.project.json or save a project from the HTML preview.':
     '这是选图报告，请先确认研究条件并用 discover --out 生成工程 / Resolve the inputs and use discover --out to create a project.');
 core.validateState(payload.state,payload.project);
 if(command==='evidence'){
   const R=require('../assets/figure-studio/research-workspace.js'),C=require('../assets/figure-studio/figure-caption.js');
   const quality=require('../assets/figure-studio/figure-quality.js');
   const {state,project}=payload,inspected=await ops.inspect(payload);
   const panels=inspected.panels.map(p=>{
     const asset=project.panels.find(x=>x.id===p.id),s=state.panels[p.id],stats=s.statistics;
     const pending=!!payload.dataDrafts?.[p.id]||!!stats&&(!!stats.stale||stats.tableKey!==(asset.table?.sha256||''));
     const analysis=stats?stats.analysis:asset.analysis,table=asset.table?.rows;
     const summary=!pending&&analysis&&table?quality.bindingSummary(analysis,asset.recipe,table):null;
     const groups=(summary?.groups||[]).filter(g=>g.n>0&&(g.observed==null||g.observed===g.n)).map(({name,n})=>({name,n}));
     const estimand=!pending&&groups.length===2?analysis?.primary_estimand:null;
     return {id:p.id,label:core.displayedPanelLabel(state,p.id)?.text||'',revision:p.revision,groups,pending,estimand,
       annotation:pending?null:core.annotationRecord(p.id,s,analysis),
       blank:asset.provenance==='blank-canvas'&&!Object.values(s.insertedElements||{}).some(v=>v.length),
       method:groups.length&&typeof analysis.primary_test?.name==='string'?analysis.primary_test.name.slice(0,120):''};
   });
   let plan=state.researchPlan||{schema:R.PLAN,number:'',question:'',results:'',rows:panels.filter(r=>!r.blank).map(r=>R.entry(r.id))};
   if(patchFile){
     if(fs.statSync(patchFile).size>72000)throw Error('Results too long, select one figure.');
     const results=fs.readFileSync(patchFile,'utf8').replace(/^\uFEFF/,'').replace(/\r\n/g,'\n');
     if(!results.trim()||results.length>18000)throw Error('Provide 1–18000 characters of Results.');
     const number=(confirmation||'').trim().toUpperCase();
     if(number&&!C.validFigure(number))throw Error('图号示例 / Use 2 (main), ED2 (Extended Data) or S2 (supplementary).');
     const rows=R.propose(results,number,panels,C.references);
     if(!rows.length)throw Error('No matching Results. Check the figure number.');
     plan={schema:R.PLAN,number,results,question:'',rows};
   }
   const text=JSON.stringify(R.exportPlan(plan,panels,project.id),null,2)+'\n';
   if(output)fs.writeFileSync(output,text,{flag:'wx'});else process.stdout.write(text);
   return;
 }
 if(command==='plan'){process.stdout.write(JSON.stringify(planning.plan(await ops.inspect(payload),read(patchFile)),null,2)+'\n');return;}
 if(command==='inspect'){const result=await ops.inspect(payload);result.capabilities.operations=['panel.label.style','panel.candidate'];result.capabilities.elementStyles='Export element references and preflight in the editor';process.stdout.write(JSON.stringify(result,null,2)+'\n');return;}
 if(path.resolve(input)===path.resolve(output)||path.resolve(patchFile)===path.resolve(output))throw Error('Output must be a new file');
 const planned=await ops.preflight(payload,read(patchFile),{validValue:core.validValue,validateState:core.validateState});if(planned.requiresScientificReview&&confirmation!=='--confirm-scientific-change')throw Error('Candidate change requires explicit scientific review. Prefer editor preview or pass --confirm-scientific-change after review.');const history=payload.history?core.History.restore(payload.history,payload.project,payload.state):new core.History(payload.state);history.commit(planned.next);
 fs.writeFileSync(output,JSON.stringify({...payload,state:planned.next,history:history.toJSON()},null,2),{flag:'wx'});process.stdout.write(JSON.stringify({status:'applied',output,changes:planned.changes,originalUnchanged:true})+'\n');
}
main().catch(error=>{process.stderr.write(error.message+'\n');process.exitCode=2;});
