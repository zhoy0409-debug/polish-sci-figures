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
  contrast:()=>t('组别或比较方向与原图不一致。请在智能选图中重新核对两组和差值方向。','The groups or comparison direction no longer match. Review the groups and difference in Figure Discovery.'),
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
  // Preserve physical rows for source lookup after reopen. A fresh import
  // supplies its own mapping, never the offsets of the previous file.
  if(rules.choices?.hidden==='exclude'&&Array.isArray(book.worksheetRows)&&book.worksheetRows.length===rows.length)
   rules.worksheetRows=book.worksheetRows.slice();
  if(book?.block)rules.block={label:book.block.label,range:book.block.range};
  const data=file?await file.arrayBuffer():pasted||canonical;
  return {kind,name,sha256:await digest(data),rowsSha256:await digest(canonical),...rules};
 }
 function describe(source){
  if(!source)return t('工程内表格','Embedded table');
  const labels=[source.name||t('粘贴数据','Pasted data')];
  if(source.sheet){
   labels.push(source.sheet,source.block?source.block.label+' · '+source.block.range:t('表头第 ','Header row ')+source.headerRow+t(' 行',''));
   const c=source.choices||{};
   if(c.hidden)labels.push(c.hidden==='exclude'?t('排除隐藏行','Hidden rows excluded'):t('包含隐藏行','Hidden rows included'));
   for(const [col,mode] of Object.entries(c.ids||{}))labels.push(t('第 ','Column ')+col+t(' 列','')+' '+(mode==='display'?t('显示值','displayed'):t('原值','stored')));
   if(c.formulas)labels.push(t('已核对公式缓存','Verified formula cache'));
   if(c.percent==='stored')labels.push(t('百分比使用存储值','Stored percentage values'));
  }
  if(source.edited)labels.push(text.edited());
  labels.push('SHA-256 '+String(source.sha256||'').slice(0,12));
  return labels.join(' · ');
 }
 function discovery(asset){
  return asset.discovery?.tableKey===asset.table?.sha256&&asset.discovery?.sourceRows?asset.discovery:null;
 }
 function originalRows(asset){return discovery(asset)?.sourceRows||asset.table.rows;}
 // Use the saved design, as in studio_replay.source_key. A repeated ID
 // alone cannot distinguish a pair of conditions or two study visits.
 function comparisonKey(asset,external){
  const recipe=asset.recipe||{},declared=external&&discovery(asset)?.declarations;
  if(declared){
   const {roles,unit_confirmed,design}=declared;
   if(unit_confirmed!==true||!roles)return [];
   if(design==='paired'&&!(roles.before&&roles.after))return [roles.unit,roles.group];
   if(design==='repeated')return [roles.unit,roles.time];
   return ['paired','independent'].includes(design)?[roles.unit]:[];
  }
  if(recipe.family==='timecourse')return [recipe.unit,recipe.time];
  if(recipe.design==='paired')return [recipe.subject,recipe.group];
  if(recipe.family==='gallery'&&['paired_dumbbell','compare_paired_lines','compare_paired_change'].includes(recipe.parameters?.view))return ['unit'];
  return [recipe.subject||recipe.unit||recipe.parameters?.unit].filter(Boolean);
 }
 function compareRows(before,after,asset,external){
  const names=comparisonKey(asset,external);
  const index=(rows,columns)=>{
   const out=new Map();
   for(let i=1;i<rows.length;i++){
    const row=rows[i],key=columns.map(col=>row[col]);
    if(columns.length&&(row.length!==rows[0].length||key.some(v=>typeof v!=='string'||!v||v.trim()!==v)))return;
    const id=key.length?JSON.stringify(key):i;
    if(out.has(id))return;
    out.set(id,row);
   }
   return out;
  };
  if(names.length&&new Set(names).size===names.length&&names.every(name=>typeof name==='string'&&name.trim()&&
      [before,after].every(rows=>rows[0].filter(c=>c===name).length===1))){
   const columns=names.map(name=>before[0].indexOf(name));
   const a=index(before,columns),b=index(after,names.map(name=>after[0].indexOf(name)));
   if(a&&b)return {a,b,columns,names};
  }
  return {a:index(before,[]),b:index(after,[]),columns:[],names:[],unmatched:!!names.length};
 }
 function reviewLines(asset,incoming,sourceRows){
  const old=asset.table.source;
  const result=[t('上次　','Before  ')+describe(old),t('本次　','Now  ')+describe(incoming)];
  if(old){
   result.push(old.sha256===incoming.sha256?text.sameFile():text.fileChanged());
   const rules=s=>[s.kind,s.sheet,s.headerRow,s.block,s.choices];
   if(!same(rules(old),rules(incoming)))result.push(text.rules());
  }
  if(incoming?.mapping){
   const {headers,targets,indices,ignored}=incoming.mapping;
   result.push(t('本次列对应 · ','Columns · ')+targets.map((name,i)=>headers[indices[i]]+' → '+name).join(' / '));
   if(ignored.length)result.push(t('未导入 · ','Excluded · ')+ignored.join(' / '));
  }
  if(same(originalRows(asset),sourceRows))result.push(text.nochange());
  return result;
 }
 // Project incoming cells into the exact order expected by the confirmed recipe.
 // No matching by fuzzy spelling, column position or inferred data type.
 function columnPlan(previous,rows,saved){
  const targets=previous[0],names=rows[0],valid=header=>Array.isArray(header)&&header.length&&header.every(v=>typeof v==='string'&&v.trim())&&new Set(header).size===header.length;
  if(!valid(targets)||!valid(names)||rows.some(r=>r.length!==names.length))
   throw Error(t('无法映射重复、空白或列数不一致的表头。','Mapping requires unique non-empty headers and consistent row widths.'));
  const prior=same(saved?.headers,names)&&same(saved?.targets,targets)&&Array.isArray(saved?.indices)?saved.indices:[];
  const indices=targets.map((name,i)=>names.includes(name)?names.indexOf(name):Number.isInteger(prior[i])&&names[prior[i]]!==undefined?prior[i]:-1);
  return {targets,names,indices};
 }
 function resolveColumns(previous,rows,indices){
  const {targets,names}=columnPlan(previous,rows);
  if(!Array.isArray(indices)||indices.length!==targets.length||indices.some(i=>!Number.isInteger(i)||i<0||i>=names.length)||new Set(indices).size!==targets.length)
   throw Error(t('每个原字段都需对应不同的新列，缺列或重复使用同一列时无法继续。','Each project field needs a different source column. Resolve missing or repeated assignments.'));
  return {rows:[targets.slice(),...rows.slice(1).map(row=>indices.map(i=>row[i]))],
   mapping:{headers:names.slice(),targets:targets.slice(),indices:indices.slice(),ignored:names.filter((_,i)=>!indices.includes(i))}};
 }
 async function reviewColumns(asset,input){
  const previous=originalRows(asset),rows=input.rows;
  const {targets,names,indices}=columnPlan(previous,rows,asset.table.source?.mapping);
  if(same(targets,names))return input;
  const doc=document,dialog=doc.createElement('dialog');dialog.id='sourceColumnDialog';dialog.className='column-review';
  dialog.setAttribute('aria-labelledby','sourceColumnTitle');
  function el(tag,parent,value,cls){
   const n=doc.createElement(tag);if(cls)n.className=cls;
   n.textContent=value||'';parent.append(n);return n;
  }
  const header=el('header',dialog);
  el('h2',header,t('刷新前核对列对应关系','Review column mapping')).id='sourceColumnTitle';
  el('p',header,t('按列名匹配。改名的列需逐一核对，样例取自前两行。确认后仍会预览数据与重算结果。','Matched by name. Review renamed columns and samples from the first two rows. Data and analysis changes are reviewed next.'));
  const body=el('div',dialog,null,'column-list'),fields=[];
  const sample=(source,i)=>source.slice(1,3).map(row=>String(row[i]??'').slice(0,65)||t('空','empty')).join(' · ');
  for(const [i,name]of targets.entries()){
   const row=el('div',body,null,'column-pair'),left=el('div',row),right=el('div',row);
   el('strong',left,name);el('small',left,sample(previous,i));
   const sel=el('select',right);sel.dataset.field=i;sel.setAttribute('aria-label',name);
   sel.add(new Option(t('请选择新表中的列','Select a source column'),'-1'));
   for(const [j,label]of names.entries())sel.add(new Option(label,String(j)));
   sel.value=String(indices[i]);const hint=el('small',right);
   sel.onchange=()=>{indices[i]=+sel.value;refresh();};fields.push({row,hint,sel});
  }
  const footer=el('footer',dialog),summary=el('p',footer);summary.setAttribute('role','status');
  const cancel=el('button',footer,t('取消','Cancel')),proceed=el('button',footer,t('确认对应关系','Confirm mapping'),'primary');
  proceed.id='sourceMapApply';cancel.onclick=()=>dialog.close();
  let resolved;
  function refresh(){
   for(const [i,{row,hint,sel}]of fields.entries()){
    const k=indices[i],bad=k<0||indices.indexOf(k)!==indices.lastIndexOf(k);
    row.classList.toggle('unmatched',bad);sel.setAttribute('aria-invalid',String(bad));
    hint.textContent=k<0?t('未匹配','Unmatched'):(names[k]!==targets[i]?t('改名 · ','Renamed · '):'')+sample(rows,k);
   }
   try{
    const {mapping}=resolveColumns(previous,[names],indices);
    summary.textContent=mapping.ignored.length?t('本次不导入 ','Excluded this time ')+mapping.ignored.join(' · '):t('全部字段已对应。','All columns assigned.');
    proceed.disabled=false;
   }catch(e){summary.textContent=e.message;proceed.disabled=true;}
  }
  proceed.onclick=()=>{resolved=resolveColumns(previous,rows,indices);dialog.close();};
  refresh();doc.body.append(dialog);
  try{
   const closed=new Promise(resolve=>dialog.addEventListener('close',resolve,{once:true}));
   dialog.showModal();await closed;
   if(!resolved)return null;
   const {mapping,rows:projected}=resolved;
   return {rows:projected,source:{...input.source,rawRowsSha256:input.source.rowsSha256,mapping,rowsSha256:await digest(JSON.stringify(projected))}};
  }finally{dialog.remove();}
 }
 // A saved recipe, even one predating the reference selector, outranks a new
 // alphabetical suggestion. A conflict is a user decision, never a relabel.
 function savedContrast(asset){
  const d=discovery(asset),decl=d?.declarations||{},recipe=asset.recipe||{},analysis=asset.analysis||{};
  const paired=decl.design==='paired'||recipe.pair_labels!=null;
  const independent=decl.design==='independent'||recipe.design==='independent'||recipe.group_order!=null;
  if(!paired&&!independent)return {};
  const wide=decl.roles?.before&&decl.roles?.after?[decl.roles.before,decl.roles.after]:null;
  const orders=(paired?[recipe.pair_labels,decl.pair_order,wide,d?.trace?.pair_order,analysis.pair_labels]:
   [recipe.order,recipe.group_order,analysis.group_order,d?.trace?.group_order]).filter(v=>v!=null);
  const order=orders[0],references=independent?[decl.reference_group,d?.trace?.reference_group?.source==='declared'?d.trace.reference_group.value:null,
   order?.length===2?order[0]:null].filter(v=>v!=null&&v!==''):[];
  if(orders.some(v=>!Array.isArray(v)||v.length<2||new Set(v).size!==v.length||!same(order,v))||
     new Set(references).size>1||paired&&independent)return {conflict:true};
  return {reference:references[0],order,paired,independent};
 }
 function refreshRecipe(asset,revision){
  const saved=savedContrast(asset);
  if(saved.conflict)throw Error(text.contrast());
  const recipe={...asset.recipe};
  if(saved.paired&&saved.order)recipe.pair_labels=saved.order;
  if(revision?.contrast)Object.assign(recipe,revision.contrast);
  return recipe;
 }
 function mapSource(asset,sourceRows,registry,engine=ResearchDiscovery){
  const previous=originalRows(asset),d=discovery(asset);
  if(!same(previous[0],sourceRows[0]))throw Error(text.headers());
  const saved=savedContrast(asset);
  if(saved.conflict)throw Error(text.contrast());
  const declarations={...d?.declarations};
  if(saved.reference!=null)declarations.reference_group=saved.reference;
  // Compare identities before calling discover. This also protects imported
  // workbench recipes without a Discovery descriptor.
  if(saved.independent&&saved.order){
   const column=sourceRows[0].indexOf(declarations.roles?.group||asset.recipe?.group||'group');
   if(column>=0){
    const seen=new Set(sourceRows.slice(1).map(row=>String(row[column])));
    if(seen.size!==saved.order.length||saved.order.some(v=>!seen.has(v)))throw Error(text.contrast());
   }
  }
  if(!d)return {rows:sourceRows};
  if(!d.chartId){
   if(!same(previous,asset.table.rows))throw Error(text.mapping());
   return {rows:sourceRows};
  }
  // Re-run the confirmed mapping, including long-to-paired pivots, before
  // passing the resulting rows to the original renderer and statistics.
  const result=engine.discover({rows:sourceRows,declarations,goal:d.goal||'auto',limit:registry.charts.length},registry);
  const found=[...result.candidates,...result.other_eligible].find(c=>c.chart_id===d.chartId);
  if(!found||!same(found.rendering.rows[0],asset.table.rows[0]))throw Error(text.mapping());
  const recipe=found.rendering.recipe,order=recipe.pair_labels||recipe.group_order||recipe.order;
  if(saved.order&&order&&!same(order,saved.order))throw Error(text.contrast());
  if(saved.reference!=null&&(!d.declarations?.reference_group||d.trace?.reference_group?.source==='saved_order')&&found.trace.reference_group)
   found.trace.reference_group.source='saved_order';
  const contrast=recipe.pair_labels?{pair_labels:recipe.pair_labels}:recipe.group_order?{group_order:recipe.group_order}:{};
  return {rows:found.rendering.rows,contrast,discovery:{...d,declarations,sourceRows,trace:found.trace}};
 }
 async function read(file,asset,api,options={}){
  if(!file||file.size>2000000||!/\.(csv|tsv|xlsx)$/i.test(file.name))throw Error(text.limit());
  if(/\.xlsx$/i.test(file.name)){
   return new Promise(resolve=>{
    const box=document.createElement('dialog');box.id='sourceWorkbookDialog';
    const previous=asset?.table.source;
    const chooser={file,previous,headers:previous?.mapping?.headers||(asset?originalRows(asset)[0]:null),...options,done:value=>{result=value;box.close();}};
    let result=null;
    const controller=FigureDiscoveryUI.mount(box,{...api,dockContainer:document.body,chooser});
    box.addEventListener('close',()=>{controller.destroy();box.remove();resolve(result);},{once:true});
    box.showModal();
   });
  }
  const rows=api.parse(await decode(file),file.name);
  return {rows,source:await snapshot(rows,file)};
 }
 function bind(rows,source){drafts.set(rows,Promise.resolve(source));}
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
  const priority=key=>{
   if(/(^|\.)(p_value|pvalue|p|p_adj|adjusted_p|p_adjusted|q_value|adjusted_p_value|padj|q|fdr)$/.test(key))return /sensitivity|pairwise|comparisons/.test(key)?3:0;
   if(/(^|\.)(primary_estimand|effect|effect_size|estimate|ci95|confidence_interval|group_n|sample_size|n_total|n|test_name|method)(\.|$)/.test(key)&&!/bootstrap|sensitivity/.test(key))return 1;
   if(/(^|\.)(primary_test|multiplicity|adjustment|group_order|rows_dropped_for_missing_group_or_outcome)(\.|$)/.test(key))return 2;
   return /statistics\./.test(key)?4:5;
  };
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
    changes.push({rank:priority(path),line:path+' · '+short(a)+' → '+short(b)});
   }
  }
  visit(before||{},after||{},'');
  return changes.length?[t('变更项 ','Changes ')+changes.length,...changes.sort((a,b)=>a.rank-b.rank).map(change=>change.line)]:
   [t('分析记录一致','Analysis records match'),...examples];
 }
 function summaryNumber(value){
  if(!/^-?\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(value))return value;
  const n=Number(value);
  if(!Number.isFinite(n)||Number.isInteger(n))return value;
  return String(Number(n.toPrecision(4)));
 }
 function summaryLabel(line){
  const friendly=line
   .replace(/^(analysis|statistics)\.group_n\.(.+?)(?= = | · )/,(_,key,name)=>name+t(' 样本量',' sample count'))
   .replace(/^(analysis|statistics)\.rows_dropped_for_missing_group_or_outcome(?= = | · )/,t('因组别或测量值缺失而排除的行数','Rows excluded for missing group or outcome'))
   .replace(/^(analysis|statistics)\.primary_test\.p_value(?= = | · )/,t('主检验 P 值','Primary test P value'))
   .replace(/^(analysis|statistics)\.primary_estimand\.estimate(?= = | · )/,t('主分析效应估计','Primary estimate'))
   .replace(/^(analysis|statistics)\.primary_estimand\.ci95\.0(?= = | · )/,t('95% CI 下限','95% CI lower bound'))
   .replace(/^(analysis|statistics)\.primary_estimand\.ci95\.1(?= = | · )/,t('95% CI 上限','95% CI upper bound'))
   .replace(/^annotation\.p_value(?= = | · )/,t('图上标注 P 值','Annotated P value'));
  const parts=friendly.match(/^(.+ · )([^ ]+) → ([^ ]+)$/);
  if(!parts||friendly===line)return friendly;
  const [,label,a,b]=parts,x=summaryNumber(a),y=summaryNumber(b);
  // Preserve distinctions even when two values round to the same display value.
  if(x===y||[a,b].some((v,i)=>Number(v)!==Number(i?y:x)&&/ P /.test(label)&&[.05,.01,.001].includes(Number(i?y:x))))return friendly;
  return label+x+' → '+y;
 }
 function showComparison(parent,lines){
  const count=lines.length-1;
  function display(box,line){
   const friendly=summaryLabel(line).replace(/( · | → )(-?\d+(?:\.\d+)?)e([+-]?\d+)(?= → |$)/gi,(_,start,n,e)=>
     start+n+' × 10'+[...e].map(c=>'⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻'['0123456789+-'.indexOf(c)]).join(''));
   const row=element(box,'div',friendly);
   if(friendly!==line)row.title=line;
   const p=friendly.match(/^(主检验|图上标注|Primary test|Annotated) P (值|value)(.*)$/);
   if(p){row.textContent=p[1]+' ';element(row,'i','P');row.append(' '+p[2]+p[3]);}
  }
  for(const line of lines.slice(0,7)){
   if(/^(analysis|statistics|annotation)\./.test(line)&&summaryLabel(line)===line)continue;
   display(parent,line);
  }
  if(count<1)return;
  const more=element(parent,'details',undefined,'analysis-delta');
  const unchanged=lines[0]===t('分析记录一致','Analysis records match');
  element(more,'summary',unchanged?t('查看原始数值','View original values'):t('查看全部 ','Review all ')+count+t(' 项变化',' changes'));
  // Lazily page long result series. Every item is reachable without creating
  // thousands of DOM nodes when recalculating a large or multi-panel figure.
  const list=element(more,'div'),pages=element(more,'footer');
  const prev=element(pages,'button',t('上一页','Previous')),label=element(pages,'span'),next=element(pages,'button',t('下一页','Next'));
  let first=0;
  function render(){
   list.replaceChildren();
   for(const line of lines.slice(first+1,first+51))element(list,'div',line);
   label.textContent=(first+1)+'–'+Math.min(first+50,count)+' / '+count;
   prev.disabled=first===0;next.disabled=first+50>=count;pages.hidden=count<=50;list.scrollTop=0;
  }
  prev.type=next.type='button';
  prev.onclick=()=>{first=Math.max(0,first-50);render();};
  next.onclick=()=>{first+=50;render();};
  more.ontoggle=()=>{if(more.open)render();};
 }
 function carry(previous,rows){
  if(previous&&drafts.has(previous)&&!drafts.has(rows))drafts.set(rows,drafts.get(previous));
 }
 // A single cell or a paragraph containing commas is usually a label. Only
 // intercept rectangular data and always give users the original text option.
 function clipboardTable(value,parse){
  if(typeof value!=='string'||value.length>2000000||!/\r|\n/.test(value))return null;
  const sep=delimiter(value);
  if(!value.includes(sep))return null;
  let rows;try{rows=parse(value);}catch{return null;}
  if(rows.length<2||rows[0].length<2||rows.some(row=>row.length!==rows[0].length))return null;
  if(sep===','&&!rows.slice(1).some(row=>row.some(cell=>cell.trim()&&Number.isFinite(Number(cell)))))return null;
  return rows;
 }
 function element(parent,tag,label,cls){
  const el=document.createElement(tag);
  if(cls)el.className=cls;
  if(label!==undefined)el.textContent=label;
  parent.append(el);return el;
 }
 function picker(id,title,build){
  const box=document.createElement('dialog');box.id=id;box.className='source-picker';
  const head=element(box,'header');element(head,'h2',title).id=id+'Title';box.setAttribute('aria-labelledby',id+'Title');
  const close=element(head,'button',t('取消','Cancel'));close.type='button';close.onclick=()=>box.close();
  let result=null;
  const accept=value=>{result=value;box.close();};
  build(box,accept);
  const closed=new Promise(resolve=>box.addEventListener('close',()=>{box.remove();resolve(result);},{once:true}));
  document.body.append(box);box.showModal();return closed;
 }
 // Legacy projects may contain independent drafts for one linked table.
 // A row's identity and order must agree before offering a cell-level merge.
 function draftPlan(rows,entries,keys=[]){
  const head=rows[0],columns=keys.filter(Boolean).map(k=>head.indexOf(k)).filter(i=>i>=0);
  const changes=[];
  if(entries.some(({rows:table})=>table.length!==rows.length||
    table.some((line,i)=>line.length!==head.length||line.length!==rows[i].length||
     (i===0?line.some((v,c)=>v!==head[c]):columns.some(c=>line[c]!==rows[i][c])))))return null;
  for(let r=1;r<rows.length;r++)for(let c=0;c<head.length;c++){
   const before=rows[r][c],choices=[];
   for(const entry of entries){
    const value=entry.rows[r][c];if(value===before)continue;
    const existing=choices.find(item=>item.value===value);
    if(existing)existing.names.push(entry.name);
    else choices.push({value,names:[entry.name]});
   }
   if(choices.length){
    // Very large rewrites require an explicit unlink, never an implicit merge.
    if(changes.length>=500)return null;
    changes.push({r,c,before,choices,choice:choices.length===1?0:null});
   }
  }
  return changes;
 }
 function reconcileDrafts(rows,entries,keys){
  const changes=draftPlan(rows,entries,keys);
  return picker('mergeLinkedDrafts',t('核对联动草稿','Review linked drafts'),(box,accept)=>{
   if(!changes){
    element(box,'p',t('表格结构、行标识或修改范围不适合逐格合并。请在多图数据联动中取消关联，分别核对。原有草稿保留。','Structure, row IDs or the change volume prevent a safe merge. Unlink the charts and review each draft independently. All drafts are kept.'));
    return;
   }
   element(box,'p',t('仅合并草稿，不更改原表和图。相同单元格有不同值时，请逐一选择。','Merge drafts only. Choose between conflicting cells. Charts and committed data remain unchanged.'));
   const body=element(box,'div',undefined,'draft-reconcile-list');
   for(const change of changes){
    const {r,c,before,choices}=change,field=element(body,'label');
    const title=t('第 ','Row ')+r+t(' 行 · ',' · ')+rows[0][c];
    element(field,'strong',title);element(field,'span',t('原值 ','Original ')+before);
    const select=element(field,'select');
    select.setAttribute('aria-label',title);
    const options=choices.map(({value,names})=>value+' · '+names.join(' / '));
    options.push(t('保留原值','Keep original'));
    if(change.choice===null)element(select,'option',t('请选择','Choose')).value='';
    options.forEach((value,i)=>{element(select,'option',value).value=String(i);});
    select.onchange=()=>{change.choice=select.value===''?null:Number(select.value);update();};
   }
   const footer=element(box,'footer'),merge=element(footer,'button',t('合并为共用草稿','Use merged draft'),'primary');
   const update=()=>{merge.disabled=changes.some(a=>a.choice===null);};
   update();
   merge.onclick=()=>{
    const merged=rows.map(row=>row.slice());
    for(const {r,c,choices,choice}of changes)if(choices[choice])merged[r][c]=choices[choice].value;
    accept(merged);
   };
  });
 }
 function groupPreview(before,after,column){
  const index=column?before[0].indexOf(column):-1;
  if(index<0||before[0].lastIndexOf(column)!==index)return '';
  const groups=new Map();
  for(const [i,rows]of [before,after].entries())for(let r=1;r<rows.length;r++){
   const key=String(rows[r][index]??'');
   if(!key.trim()||key.length>32)return '';
   if(!groups.has(key))groups.set(key,[0,0]);
   if(groups.size>6)return '';
   groups.get(key)[i]++;
  }
  return t('各组行数　','Rows by group  ')+[...groups].map(([name,n])=>name+' '+n[0]+' → '+n[1]).join(' · ');
 }
 function chooseShortPaste(rows,block,group){
  const total=rows.length-1,count=block.range.height;
  return picker('shortPasteDialog',t('如何使用这 ','How should we paste these ')+count+t(' 行？',' rows?'),(box,accept)=>{
   element(box,'p',t('当前表格有 ','The table contains ')+total+t(' 行，复制的数据覆盖全部列。',' rows. The pasted cells span all columns.'));
   const choice=(id,label,detail,replace)=>{
    const b=element(box,'button',undefined,'paste-scope-choice');b.id=id;
    element(b,'strong',label);element(b,'span',detail);
    const counts=groupPreview(rows,replace?block.rows.slice(0,count+1):block.rows,group);
    if(counts)element(b,'small',counts);
    b.onclick=()=>accept(replace);
   };
   choice('pasteReplaceTable',t('替换整表','Replace table'),t('保留表头，只用新的 ','Keep the header and use only ')+count+t(' 行',' new rows'),true);
   choice('pasteKeepTail',t('仅覆盖前 ','Overwrite the first ')+count+t(' 行',' rows'),t('保留后 ','Keep the remaining ')+(total-count)+t(' 行，合计 ',' rows, for a total of ')+total+t(' 行',' rows'),false);
  });
 }
 function chooseInput({rows,targets,selected,canPaste,source}){
  const title=source?.name||t('检测到表格','Table detected');
  return picker('tableIntentDialog',title,(box,accept)=>{
   element(box,'p',[source?.sheet,t('共 ','')+rows.length+t(' 行，含首行',' rows including first row'),rows[0].length+t(' 列',' columns')].filter(Boolean).join(' · '));
   const preview=element(box,'div',undefined,'table-intent-preview'),sample=element(preview,'table');
   for(const [i,r] of rows.slice(0,4).entries()){
    const line=element(sample,'tr');
    for(const cell of r.slice(0,6))element(line,i?'td':'th',String(cell).slice(0,64));
    if(r.length>6)element(line,'td','…');
   }
   element(box,'p',t('建图与刷新均使用第一行作为列名。确认前不会改动画布。','New charts and refreshes use the first row as headers. Nothing changes before confirmation.'),'muted');
   const create=element(box,'button',t('用数据建图','Create chart from data'),'primary');
   create.id='tableCreate';create.onclick=()=>accept({intent:'create'});
   if(targets.length){
    const area=element(box,'div',undefined,'table-targets');
    const label=element(area,'label',t('刷新目标','Refresh target')),select=element(label,'select');select.id='tableTarget';
    for(const entry of targets)select.add(new Option(entry.label,entry.id));
    if(targets.some(row=>row.id===selected))select.value=selected;
    const update=element(area,'button');update.id='tableRefresh';
    const note=element(area,'small');
    select.onchange=()=>{
     const entry=targets.find(x=>x.id===select.value);
     update.textContent=entry.count>1?t('更新关联图','Update linked charts')+' ('+entry.count+')':t('更新此图','Update chart');
     update.disabled=!!entry.reason;note.textContent=entry.reason||t('先核对字段和重算结果，再确认替换。','Review fields and recalculated results before replacing.');
    };
    select.onchange();update.onclick=()=>accept({intent:'refresh',id:select.value});
   }
   if(canPaste){
    const paste=element(box,'button',t('仅粘贴文字','Paste as text'));paste.id='tablePasteText';
    paste.onclick=()=>accept({intent:'text'});
   }
  });
 }
 // A workbook cohort can only originate from a shared file fingerprint.
 // Do not infer a relationship from the filename, worksheet name or row count.
 function workbookKey(source){
  if(source?.kind!=='xlsx'||!source.sheet||!/^[a-f0-9]{64}$/.test(source.sha256))return '';
  return /^[a-f0-9]{64}$/.test(source.workbookFamily)?source.workbookFamily:source.sha256;
 }
 // Previously confirmed versions allow detection of a chart newly imported
 // from a revised file. Detection alone is never consent to merge sources.
 function versionList(src){
  return [...new Set([src?.sha256,workbookKey(src),...(Array.isArray(src?.workbookVersions)?src.workbookVersions:[])].filter(v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v)))].slice(0,24);
 }
 function revision(source,book,items){
  const workbookVersions=[...new Set([source.sha256,book,...items.flatMap(item=>versionList(item.source))])].slice(0,24);
  return {...source,workbookFamily:book,workbookVersions};
 }
 function candidates(items,book){
  if(!book)return [];
  const known=new Set(items.filter(item=>workbookKey(item.source)===book).flatMap(item=>versionList(item.source)));
  return items.filter(({source:s})=>workbookKey(s)&&workbookKey(s)!==book&&!s.workbookFamily&&known.has(s.sha256));
 }
 function workbookSets(items){
  const groups=new Map();
  for(const item of items){
   const src=item.source,key=workbookKey(src);
   if(!key)continue;
   if(!groups.has(key))groups.set(key,new Map());
   const sheets=groups.get(key);
   const rule=JSON.stringify([src.sheet,src.headerRow,src.block,src.choices,src.mapping,item.columns]);
   if(!sheets.has(rule))sheets.set(rule,[]);
   sheets.get(rule).push(item.id);
  }
  return groups;
 }
 function relations(items,selected,enabled){
  const groups=new Map(),books=workbookSets(items);
  for(const item of items){
   const src=item.source,book=workbookKey(src);
   const key=book||(!src?.edited&&src?.sha256?src.kind+':'+src.sha256:'embedded:'+item.id);
   if(!groups.has(key))groups.set(key,{book,src,sheets:new Map()});
   const sheets=groups.get(key).sheets,sheet=src?.sheet||'';
   if(!sheets.has(sheet))sheets.set(sheet,[]);
   sheets.get(sheet).push(item);
  }
  return picker('dataRelationsDialog',t('数据关系','Data relationships'),(box,accept)=>{
   element(box,'p',items.length?t('选择小图可定位到数据工作台。同源分组仅用于导航，只有明确关联的小图会随单表刷新。','Select a chart to open its data table. Source groups are for navigation. Single-table refresh affects only explicitly linked charts.'):t('当前工程没有可重算的图表。可拖入 Excel、CSV 或 TSV 建图。','No charts with editable data in this project. Drop an Excel, CSV or TSV file to begin.'),'muted');
   for(const {book,src,sheets}of groups.values()){
    const group=element(box,'section',undefined,'source-branch');
    const heading=element(group,'div',undefined,'source-heading');
    const name=src?src.name||t('粘贴数据','Pasted data'):t('工程内表格','Embedded table');
    element(heading,'strong',name+(src?' · '+String(book||src.sha256||'').slice(0,10):''));
    const sets=book?[...books.get(book).values()]:[],ids=sets.flat();
    const pending=candidates(items,book),include=new Map();
    const canAdd=pending.length>0;
    if(ids.length>1||canAdd){
     const input=element(heading,'input');input.type='file';input.accept='.xlsx';input.hidden=true;
     const run=element(heading,'button',t('核对整本更新','Review workbook changes')+' ('+ids.length+')');
     run.dataset.workbookRefresh=book;run.disabled=!enabled;run.onclick=()=>input.click();
     const incoming=pending.filter(item=>!item.source.edited);
     if(canAdd){
      const prompt=element(group,'div',undefined,'source-candidates');
      element(prompt,'strong',t('发现同一工作簿版本的新图','New charts from a reviewed workbook version'));
      element(prompt,'small',t('默认不加入。请核对工作表和指纹，勾选后纳入本次更新。手改数据需单独核对。','Excluded by default. Verify the sheet and fingerprint, then select charts for this refresh. Review edited tables separately.'));
      for(const item of pending){
       const label=element(prompt,'label'),check=element(label,'input');check.type='checkbox';
       check.dataset.joinSource=item.id;check.disabled=!incoming.includes(item);include.set(item.id,check);
       element(label,'span',item.label+' · '+item.source.sheet+' · '+item.source.sha256.slice(0,10)+(check.disabled?' · '+text.edited():''));
       check.onchange=()=>{
        const n=ids.length+[...include.values()].filter(box=>box.checked).length;
        run.textContent=t('核对整本更新','Review workbook changes')+' ('+n+')';run.disabled=!enabled||n<2;
       };
      }
      run.disabled=!enabled||ids.length<2;
     }
     input.onchange=()=>{
      if(!input.files[0])return;
      const joined=pending.filter(item=>include.get(item.id)?.checked&&!item.source.edited);
      // Keep previously independent charts separate until their sheet choices
      // and the final recalculation have both been explicitly confirmed.
      const more=[...workbookSets(joined).values()].flatMap(groups=>[...groups.values()]);
      accept({file:input.files[0],sets:[...sets,...more],book,joined:joined.map(item=>item.id)});
     };
    }
    for(const [sheet,list] of sheets){
     if(sheet)element(group,'h3',sheet+' · '+list.length+t(' 张图',' charts'));
     for(const item of list){
      const button=element(group,'button',undefined,'source-chart');button.dataset.sourceChart=item.id;
      if(item.id===selected)button.setAttribute('aria-current','true');
      element(button,'strong',item.label);
      const info=[item.count>1?t('联动 ','Linked ')+item.count:'',item.status,item.source?.edited?text.edited():'',item.source?.sheet?t('表头行 ','Header row ')+item.source.headerRow:'',item.rows+t(' 行',' rows')];
      if(item.source?.block)info.push(item.source.block.label+' · '+item.source.block.range);
      element(button,'small',info.filter(Boolean).join(' · '));
      element(button,'small',item.columns.join(' / '));
      if(item.roles)element(button,'small',item.roles);
      button.title=describe(item.source);button.onclick=()=>accept({id:item.id});
     }
    }
   }
  });
 }
 return {text,t,digest,delimiter,decode,snapshot,describe,reviewLines,originalRows,compareRows,columnPlan,resolveColumns,reviewColumns,savedContrast,refreshRecipe,mapSource,read,remember,bind,attach,inherit,controls,compare,summaryLabel,showComparison,draftPlan,reconcileDrafts,chooseShortPaste,carry,clipboardTable,chooseInput,workbookKey,workbookSets,candidates,revision,relations};
})();
if(typeof module!=='undefined')module.exports=StudioDataSources;
