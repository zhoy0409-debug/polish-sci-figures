/* Local table provenance. No file handles, paths or unselected sheets persist. */
'use strict';
const StudioDataSources=(()=>{
 const drafts=new WeakMap();
 const copy=value=>value==null?value:JSON.parse(JSON.stringify(value));
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const t=(zh,en)=>typeof StudioI18n!=='undefined'&&StudioI18n.language==='en'?en:zh;
 const text={
  refresh:()=>t('从文件刷新','Refresh from file'),
  review:()=>t('核对来源和重算范围','Review source and affected charts'),
  repeat:()=>t('重跑并比对','Rerun and compare'),
  draft:()=>t('请先应用或撤销待处理的数据草稿。','Apply or discard the pending data draft first.'),
  changed:()=>t('工程已更改，请重新选择文件。','The project changed. Reselect the file.'),
  headers:()=>t('源表列名或顺序已改变。请通过智能选图重新核对字段映射。','The source columns or order changed. Review the mapping in Figure Discovery.'),
  mapping:()=>t('新表不再满足已确认的作图条件，请重新核对设计与字段。','The new table no longer meets the confirmed chart conditions. Review the design and fields.'),
  limit:()=>t('请选择不超过 2 MB 的 XLSX、CSV 或 TSV。','Choose an XLSX, CSV or TSV file up to 2 MB.'),
  order:()=>t('记录顺序已改变。','Row order changed.'),
  unavailable:()=>t('请连接本机绘图服务。','Connect the local rendering engine.'),
  nochange:()=>t('数据内容一致，可重新核验分析。','The table is unchanged. You can rerun the analysis.'),
  fileChanged:()=>t('文件内容已改变。','File contents changed.'),
  sameFile:()=>t('文件指纹一致。','File fingerprint matches.'),
  edited:()=>t('包含手工修改','Contains manual edits'),
  rules:()=>t('读取设置已改变，请重新核对。','Import settings changed. Review them again.'),
  compare:()=>t('重算结果对比','Recalculation comparison'),
  confirm:()=>t('确认替换','Confirm replacement'),
 };
 async function digest(value){
  const bytes=typeof value==='string'?new TextEncoder().encode(value):value;
  const hash=await crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
 }
 // Use the file extension where available. For pasted data inspect the
 // header only, ignoring tabs within quoted fields and quoted newlines.
 function delimiter(value,filename=''){
  if(/\.tsv$/i.test(filename))return '\t';
  if(/\.csv$/i.test(filename))return ',';
  let quoted=false;
  for(const ch of value){
   if(ch==='"')quoted=!quoted;
   else if(!quoted&&ch==='\t')return '\t';
   else if(!quoted&&(ch==='\n'||ch==='\r'))break;
  }
  return ',';
 }
 const decode=async file=>new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
 async function snapshot(rows,file,book=null,pasted=''){
  const canonical=JSON.stringify(rows);
  const name=file?.name?.split(/[\\/]/).pop()||'';
  const kind=book?'xlsx':file?(/\.tsv$/i.test(name)?'tsv':'csv'):'paste';
  const rules=book?{sheet:book.selected,headerRow:Number(book.header),choices:copy(book.choices||{})}:{};
  const data=file?await file.arrayBuffer():pasted||canonical;
  return {kind,name,sha256:await digest(data),rowsSha256:await digest(canonical),...rules};
 }
 function describe(source){
  if(!source)return t('工程内表格','Embedded table');
  const labels=[source.name||t('粘贴数据','Pasted data')];
  if(source.sheet){
   labels.push(source.sheet,t('表头第 ','Header row ')+source.headerRow+t(' 行',''));
   const c=source.choices||{};
   if(c.hidden)labels.push(c.hidden==='exclude'?t('排除隐藏行','Hidden rows excluded'):t('包含隐藏行','Hidden rows included'));
   for(const [col,mode] of Object.entries(c.ids||{}))labels.push(t('第 ','Column ')+col+t(' 列','')+' '+(mode==='display'?t('显示值','displayed'):t('原值','stored')));
   if(c.formulas)labels.push(t('已核对公式缓存','Verified formula cache'));
  }
  if(source.edited)labels.push(text.edited());
  labels.push('SHA-256 '+String(source.sha256||'').slice(0,12));
  return labels.join(' · ');
 }
 function discovery(asset){
  return asset.discovery?.tableKey===asset.table?.sha256&&asset.discovery?.sourceRows?asset.discovery:null;
 }
 function originalRows(asset){return discovery(asset)?.sourceRows||asset.table.rows;}
 function reviewLines(asset,incoming,sourceRows){
  const old=asset.table.source;
  const result=[t('上次　','Before  ')+describe(old),t('本次　','Now  ')+describe(incoming)];
  if(old){
   result.push(old.sha256===incoming.sha256?text.sameFile():text.fileChanged());
   const rules=s=>[s.kind,s.sheet,s.headerRow,s.choices];
   if(!same(rules(old),rules(incoming)))result.push(text.rules());
  }
  if(same(originalRows(asset),sourceRows))result.push(text.nochange());
  return result;
 }
 function mapSource(asset,sourceRows,registry,engine=ResearchDiscovery){
  const previous=originalRows(asset),d=discovery(asset);
  if(!same(previous[0],sourceRows[0]))throw Error(text.headers());
  if(!d)return {rows:sourceRows};
  if(!d.chartId){
   if(!same(previous,asset.table.rows))throw Error(text.mapping());
   return {rows:sourceRows};
  }
  // Re-run the confirmed mapping, including long-to-paired pivots, before
  // passing the resulting rows to the original renderer and statistics.
  const result=engine.discover({rows:sourceRows,declarations:d.declarations,goal:d.goal||'auto',limit:registry.charts.length},registry);
  const found=[...result.candidates,...result.other_eligible].find(c=>c.chart_id===d.chartId);
  if(!found||!same(found.rendering.rows[0],asset.table.rows[0]))throw Error(text.mapping());
  return {rows:found.rendering.rows,discovery:{...d,sourceRows,trace:found.trace}};
 }
 async function read(file,asset,api){
  if(!file||file.size>2000000||!/\.(csv|tsv|xlsx)$/i.test(file.name))throw Error(text.limit());
  if(/\.xlsx$/i.test(file.name)){
   return new Promise(resolve=>{
    const box=document.createElement('dialog');box.id='sourceWorkbookDialog';
    const chooser={file,previous:asset.table.source,done:value=>{result=value;box.close();}};
    let result=null;
    const controller=FigureDiscoveryUI.mount(box,{...api,dockContainer:document.body,chooser});
    box.addEventListener('close',()=>{controller.destroy();box.remove();resolve(result);},{once:true});
    box.showModal();
   });
  }
  const rows=api.parse(await decode(file),file.name);
  return {rows,source:await snapshot(rows,file)};
 }
 function remember(rows,file,value){
  // Rejected invalid drafts stay editable. Never substitute an old filename
  // for a new table merely because the number of rows is the same.
  drafts.set(rows,snapshot(rows,file,null,value).catch(()=>null));
 }
 async function attach(fresh,asset,draft,external){
  const before=asset.table,table=fresh.table;
  if(external?.repeat){
   fresh.table={...table,...copy({source:before.source,original:before.original,previous:before.previous})};
   if(discovery(asset))fresh.discovery={...asset.discovery,tableKey:table.sha256};
   return;
  }
  const desc=external?.source||await drafts.get(draft);
  const current=desc||before.source;
  if(!current)return;
  const rows=external?.sourceRows||draft;
  const hash=await digest(JSON.stringify(rows));
  table.source={...current,rowsSha256:hash};
  if(!desc||current.rowsSha256!==hash)table.source.edited=true;
  const original=originalRows(asset);
  if(before.original)table.original=before.original;
  else if(!['synthetic-template','blank-canvas'].includes(asset.provenance))
   table.original={source:before.source,rows:original};
  else table.original={source:table.source,rows};
  table.previous={source:before.source,rowsSha256:await digest(JSON.stringify(original)),count:original.length-1};
  if(external?.discovery)fresh.discovery={...external.discovery,tableKey:table.sha256};
 }
 function inherit(fresh,previous){
  if(!fresh.table||fresh.table.source||!previous.table?.source||!same(fresh.table.rows,previous.table.rows))return;
  for(const key of ['source','original','previous'])if(previous.table[key])fresh.table[key]=previous.table[key];
  if(discovery(previous)&&!fresh.discovery)fresh.discovery={...previous.discovery,tableKey:fresh.table.sha256};
 }
 function controls(strip,asset,disabled,run){
  let row=document.getElementById('dataSourceActions');
  if(!row){
   row=document.createElement('div');row.id='dataSourceActions';
   const file=document.createElement('input');file.type='file';file.accept='.csv,.tsv,.xlsx';file.id='dataSourceFile';file.hidden=true;
   const refresh=document.createElement('button'),repeat=document.createElement('button'),summary=document.createElement('small');
   refresh.id='refreshDataSource';repeat.id='rerunAnalysis';summary.id='dataSourceSummary';
   refresh.type=repeat.type='button';refresh.onclick=()=>{file.value='';file.click();};
   file.onchange=()=>{const item=file.files[0];file.value='';if(item)run(item);};
   repeat.onclick=()=>run(null);
   row.append(refresh,repeat,file,summary);strip.append(row);
  }
  const [refresh,repeat,,summary]=row.children;
  refresh.textContent=text.refresh();repeat.textContent=text.repeat();
  refresh.disabled=repeat.disabled=!!disabled;
  const source=asset.table.source;
  summary.textContent=describe(source);
  summary.title=source?[summary.textContent,source.sha256,source.rowsSha256].join('\n'):'';
 }
 function compare(before,after){
  // Compare analysis values only. Rendering metadata and timestamps are
  // allowed to vary between a CLI bundle and a local recomputation.
  const skip=new Set(['data_revision','source_file','source_sha256','source_sheet','source_options','axis_controls','font','synthetic_example','input','data_sha256','updated_at','generated_at']);
  const changes=[],examples=[];
  function visit(a,b,path){
   if(a&&b&&typeof a==='object'&&typeof b==='object'){
    for(const key of new Set([...Object.keys(a),...Object.keys(b)])){
     if(!skip.has(key))visit(a[key],b[key],path?path+'.'+key:key);
    }
    return;
   }
   if(typeof b==='number'&&examples.length<3)examples.push(path+' = '+String(b));
   if(typeof a==='number'&&typeof b==='number'&&Math.abs(a-b)<=1e-10*Math.max(Math.abs(a),Math.abs(b)))return;
   if(a!==b){
    const short=v=>String(v??'∅').slice(0,55);
    changes.push(path+' · '+short(a)+' → '+short(b));
   }
  }
  visit(before||{},after||{},'');
  return changes.length?[t('变更项 ','Changes ')+changes.length,...changes.slice(0,6)]:
   [t('分析记录一致','Analysis records match'),...examples];
 }
 function carry(previous,rows){
  if(previous&&drafts.has(previous)&&!drafts.has(rows))drafts.set(rows,drafts.get(previous));
 }
 return {text,digest,delimiter,decode,snapshot,describe,reviewLines,originalRows,mapSource,read,remember,attach,inherit,controls,compare,carry};
})();
if(typeof module!=='undefined')module.exports=StudioDataSources;
