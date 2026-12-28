'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const root='../skills/polish-sci-figures/assets/figure-studio/',{dataTableValidation:check,parseDelimited}=require(root+'studio.js'),contracts=require(root+'gallery-contracts.js'),starters=require(root+'template-starters.json'),source=fs.readFileSync(require.resolve(root+'studio.js'),'utf8'),copy=x=>JSON.parse(JSON.stringify(x));
let reviewed=0;for(const [name,starter]of Object.entries(starters)){assert.equal(check(starter.rows,starter.recipe,contracts).valid,true,name+' starter must pass');if(contracts[name]){assert.ok(contracts[name].required.length,name);reviewed++;}}
const recipe={family:'gallery',parameters:{view:'compare_bar_points'}},valid=[['group','unit','value'],['A','a1','-2.5'],['A','a2','1e-3'],['B','b1','999999.5']];
assert.equal(check(valid,recipe,contracts).valid,true,'negative and extreme observations are not errors');
const binaryRows=[valid[0],['A','001','0'],['B','002','1.0'],['A','003','1e0']];
for(const target of [{design:'independent',group:'group',value:'value',subject:'unit'},
                     {family:'gallery',parameters:{view:'compare_mean_ci'}},
                     {family:'gallery',group_order:['A','B'],parameters:{view:'compare_strip_median'}}]){
 assert.equal(check(binaryRows,target,contracts).errors[0].code,'binary-continuous');
}
assert.equal(check(binaryRows,{family:'roc',parameters:{outcome:'value',unit:'unit'}},contracts).valid,true);
for(const value of ['oops','NaN','Infinity','2 mg/L','0xff','1,23',' ']){const rows=copy(valid);rows[2][2]=value;const before=JSON.stringify(rows),result=check(rows,recipe,contracts);assert.equal(result.valid,false);assert.equal(result.errors[0].row,2);assert.equal(result.errors[0].column,2);assert.equal(JSON.stringify(rows),before,'validation never rewrites user data');rows[2][2]='-0.25';assert.equal(check(rows,recipe,contracts).valid,true,'fixing the cell clears its error');}
let rows=copy(valid);rows[1][0]='';assert.equal(check(rows,recipe,contracts).errors[0].code,'missing');
rows=copy(valid);rows[0][2]='response';assert.ok(check(rows,recipe,contracts).errors.some(e=>e.code==='column'&&e.name==='value'));
rows=copy(valid);rows[0][1]='group';assert.equal(check(rows,recipe,contracts).errors.filter(e=>e.code==='duplicate').length,2);
const ragged=parseDelimited('group,unit,value\nA,a1,1,extra\nB,b1',',',true);assert.equal(ragged[1][3],'extra');assert.ok(check(ragged,recipe,contracts).errors.some(e=>e.row===1&&e.column===3&&e.code==='extra'));assert.ok(check(ragged,recipe,contracts).errors.some(e=>e.row===2&&e.column===2&&e.code==='missing'));
assert.throws(()=>parseDelimited('a,b\n1'),/consistent columns/,'existing analysis parser remains strict');assert.deepEqual(parseDelimited('12\t13','\t',true,1),[['12','13']],'single spreadsheet row pastes without treating it as a header');
assert.equal(check([['treatment','id','response'],['A','x','5']],{group:'treatment',subject:'id',value:'response'},contracts).valid,true);
assert.equal(check([['outcome','prediction','patient'],['yes','not numeric','p1']],{family:'roc',parameters:{outcome:'outcome',score:'prediction',unit:'patient'}},contracts).errors[0].column,1);
// Grid paste is positional. Unlike whole-file parsing it must not collapse
// empty records, guess comma delimiters or mutate an existing table.
const {pasteCellBlock}=require(root+'studio.js');
const prior=copy(valid);
for(const end of ['\r\n','\n','\r']){
  const block=pasteCellBlock(valid,1,2,['10.1','','12.3',''].join(end));
  assert.deepEqual(block.rows.slice(1).map(row=>row.slice(1)),[['a1','10.1'],['a2',''],['b1','12.3']]);
  assert.equal(block.range.blank,1);assert.equal(block.range.replaced,3);
  assert.deepEqual(check(block.rows,recipe,contracts).errors.map(x=>[x.row,x.column,x.code]),[[2,2,'missing']]);
  assert.deepEqual(pasteCellBlock(valid,1,2,['','3.1','',''].join(end)).rows.slice(1).map(r=>r[2]),['','3.1','']);
}
assert.deepEqual(pasteCellBlock(valid,1,1,'001,1\n002,2\n').rows.slice(1,3).map(r=>r.slice(1)),[['001,1','-2.5'],['002,2','1e-3']]);
assert.equal(check(pasteCellBlock(valid,1,2,'1,2\n2,3\n').rows,recipe,contracts).valid,false);
assert.deepEqual(pasteCellBlock(valid,1,1,'001\t1.00\r\n\t\r\n003\t1000\r\n').rows.slice(1).map(r=>r.slice(1)),[['001','1.00'],['',''],['003','1000']]);
assert.throws(()=>pasteCellBlock(valid,1,2,'1\t2'),/columns/);
assert.throws(()=>pasteCellBlock(valid,1,1,'a\t1\nb\n'),/shape/);
assert.throws(()=>pasteCellBlock(valid,1,1,'"a\nb'),/format/);
assert.throws(()=>pasteCellBlock(valid,10000,1,'1\n2\n'),/size/);
assert.deepEqual(prior,valid);
// Execute the production recompute entry: invalid drafts never reach the engine;
// a backend-specific rule failure also keeps every raw input and the last chart.
const start=source.indexOf('  async function recomputeData('),end=source.indexOf("  $('addDataRow').onclick=",start);
function harness(data,backendError=false){
  let calls=0,installs=0,persists=0;const fields={dataEditStatus:{textContent:''},recomputeData:{disabled:false},dataAutoUpdate:{checked:true},editableData:{querySelector:()=>null}},asset={name:'Data',recipe,table:{rows:copy(valid)}},state={order:['p'],panels:{p:{variant:0}}};
  const context={copy,project:{id:'project'},selectedPanel:'p',dataSerial:1,dataBusy:false,dataTimer:null,dataDrafts:{p:copy(data)},localEngine:{endpoint:'/api/render',token:'token'},state:()=>state,panel:()=>asset,variant:()=>({name:'compare_bar_points'}),$:id=>fields[id],T:x=>x,say(){},document:{activeElement:null},refreshDataExport(){},persist(){persists++;},setTimeout(){throw Error('unexpected retry');},paintDataValidation:()=>check(context.dataDrafts.p||asset.table.rows,recipe,contracts),engineFetch:async(_url,options)=>{calls++;assert.deepEqual(JSON.parse(options.body).rows,data,'sends unchanged input');return {ok:!backendError,json:async()=>backendError?{error:'Template requires more independent observations'}:{panel:{variants:[{name:'compare_bar_points'}]},seconds:.1}};},installAsset(){installs++;}};
  // Exercise the same saved-recipe handoff and import-session check as Studio.
  context.StudioDataSources=require(root+'data-sources.js');
  context.fileImportSession=null;
  context.history={};vm.createContext(context);vm.runInContext(source.slice(start,end),context);return {context,fields,metrics:()=>({calls,installs,persists})};
}
(async()=>{const broken=copy(valid);broken[1][2]='oops';let h=harness(broken);await h.context.recomputeData();assert.deepEqual(h.metrics(),{calls:0,installs:0,persists:0});assert.deepEqual(h.context.dataDrafts.p,broken);h=harness(valid,true);await h.context.recomputeData();assert.equal(h.metrics().installs,0);assert.deepEqual(h.context.dataDrafts.p,valid);h=harness(valid);await h.context.recomputeData();assert.equal(h.metrics().installs,1);assert.equal(h.context.dataDrafts.p,undefined);console.log(`PASS data table: ${reviewed} declared template contracts and all starters, per-cell numeric/missing/header/shape errors, unchanged negative/outlier inputs, paste preservation, invalid-request blocking and atomic successful update.`);})().catch(error=>{console.error(error);process.exitCode=1;});
