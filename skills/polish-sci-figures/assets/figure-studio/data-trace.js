/* Resolve observations using the renderer's declared rows or the native
 * workbench's documented, order-preserving category collections. No nearest
 * point search, arbitrary colour matching or patient identifiers in SVG. */
'use strict';
const StudioDataTrace=(()=>{
 const same=(a,b)=>a===b||JSON.stringify(a)===JSON.stringify(b);
 const validRow=(n,rows)=>Number.isInteger(n)&&n>0&&n<rows.length;
 function mapping(asset){
  const rows=asset?.table?.rows,d=asset?.discovery;
  if(!Array.isArray(rows)||!Array.isArray(rows[0])||rows.length<2||rows.length>10001)return null;
  if(d?.sourceRows&&d.tableKey!==asset.table.sha256)return null;
  const original=d?.sourceRows||rows;
  if(!Array.isArray(original)||!Array.isArray(original[0])||original.length>10001)return null;
  if(same(original,rows))return {original,links:rows.map((_,i)=>[i])};
  const current=rows[0],header=original[0],roles=d?.declarations?.roles||{};
  if(!current.length||new Set(current).size!==current.length||new Set(header).size!==header.length)return null;
  const column=k=>header.indexOf(roles[k]);
  const projection=current.map(column);
  if(rows.length===original.length&&projection.every(index=>index>=0)&&rows.slice(1).every((r,i)=>
    r.length===projection.length&&projection.every((index,j)=>r[j]===original[i+1]?.[index]))){
   return {original,links:rows.map((_,i)=>[i])};
  }
  // Long to wide pairing is permitted only for a complete, explicit pair.
  const order=d?.declarations?.pair_order,u=column('unit'),g=column('group'),v=column('value');
  if(!Array.isArray(order)||order.length!==2||order[0]===order[1]||Math.min(u,g,v)<0||
     original.length!==2*rows.length-1||current.length!==3||!['unit','before','after'].every(k=>current.includes(k)))return null;
  const pairs=new Map(),links=[[]],used=new Set();
  for(let i=1;i<original.length;i++){
   const r=original[i],id=r?.[u],side=order.indexOf(r?.[g]);
   if(!String(id??'').trim()||side<0)return null;
   if(!pairs.has(id))pairs.set(id,[]);
   const pair=pairs.get(id);if(pair[side])return null;pair[side]=i;
  }
  for(const r of rows.slice(1)){
   const id=r[current.indexOf('unit')],p=pairs.get(id);
   if(used.has(id)||!p?.[0]||!p[1]||r[current.indexOf('before')]!==original[p[0]][v]||r[current.indexOf('after')]!==original[p[1]][v])return null;
   used.add(id);links.push(p);
  }
  return {original,links};
 }
 function shared(a,b,linked,ma,mb){
  if(!ma||!mb)return false;
  if(linked&&same(a.table.rows,b.table.rows)&&same(ma.original,mb.original))return true;
  const sa=a.table.source,sb=b.table.source;
  if(!sa||!sb||sa.edited||sb.edited||!sa.sha256||sa.sha256!==sb.sha256||sa.kind!==sb.kind||sa.sheet!==sb.sheet||sa.headerRow!==sb.headerRow)return false;
  return same(sa.choices,sb.choices)&&same(sa.mapping,sb.mapping)&&same(ma.original,mb.original);
 }
 // Only the bundled paired renderers emit these endpoint collections. For
 // 0.14 dumbbells lacking row metadata, require exact unique tick labels,
 // the matching y coordinates and a common x projection for BOTH columns.
 function pairedMarks(svg,asset,variant,lookup,meta,valid){
  if(asset.recipe.family!=='gallery'||!['paired_dumbbell','compare_paired_change','compare_paired_lines'].includes(variant))return;
  const rows=asset.table.rows,n=rows.length-1,header=rows[0],fields=['before','after'];
  const unit=header.indexOf('unit'),cols=fields.map(f=>header.indexOf(f)),horizontal=variant==='paired_dumbbell';
  if(Math.min(unit,...cols)<0||!Array.isArray(meta?.pointColors))return;
  const endpoint=(axis,j)=>meta.pointColors.find(p=>p?.kind==='collection'&&p.id==='studio-mark-'+axis+'-points-'+j);
  const ends=[endpoint(0,horizontal?1:0),endpoint(0,horizontal?2:1)];
  const finite=c=>Array.isArray(c)&&c.length===2&&c.every(Number.isFinite);
  if(!ends.every(p=>p?.centers?.length===n&&Array.isArray(p.centers)&&p.centers.every(finite)))return;
  const close=(a,b)=>Math.abs(a-b)<1e-4;
  let order=ends[0].recordRows;
  if(horizontal&&ends.every(p=>!('recordRows' in p))){
   const ids=new Map(rows.slice(1).map((r,i)=>[String(r[unit]),i+1]));
   if(ids.size!==n||ids.has(''))return;
   const parser=svg.ownerDocument?.defaultView?.DOMParser||globalThis.DOMParser;
   const source=asset.variants?.find(v=>v.name===variant)?.svg;
   const original=parser&&source?new parser().parseFromString(source,'image/svg+xml'):null;
   order=[];
   const values=[];
   for(let j=0;j<n;j++){
    const tick=lookup.get('ytick_'+(j+1)),label=(original?.getElementById('ytick_'+(j+1))||tick)?.querySelector('text');
    const index=ids.get(label?.textContent);
    const y=tick?.querySelector('use')?.getAttribute('y');
    if(!index||y==null)return;
    for(let side=0;side<2;side++){
     const raw=rows[index][cols[side]],[x,py]=ends[side].centers[j];
     if(!String(raw??'').trim()||!Number.isFinite(+raw)||!close(py,+y))return;
     values.push([+raw,x]);
    }
    order.push(index);
   }
   const [a,x]=values[0],second=values.find(([b])=>b!==a);
   const scale=second?(second[1]-x)/(second[0]-a):1;
   if(!(scale>0&&Number.isFinite(scale))||values.some(([v,p])=>!close(x+(v-a)*scale,p)))return;
  }else if(!same(order,ends[1].recordRows))return;
  if(!valid(order)||order.length!==n)return;
  const labels=asset.recipe.pair_labels||asset.discovery?.declarations?.pair_order;
  const names=Array.isArray(labels)&&labels.length===2?labels:['Before','After'];
  const marks=new Map(ends.map((p,j)=>[p,{order,field:fields[j],label:names[j]}]));
  const change=variant==='compare_paired_change'&&endpoint(1,0);
  if(change&&same(change.recordRows,order))marks.set(change,{order,field:'delta',label:names[1]+' − '+names[0]});
  const paths=horizontal?(lookup.get('studio-pair-links')||lookup.get('LineCollection_1'))?.querySelectorAll('path'):null;
  const links=[];
  for(let j=0;j<n;j++){
   const path=horizontal?paths?.[j]:(lookup.get('studio-pair-link-'+(j+1))||lookup.get('line2d_'+(j+1)))?.querySelector('path');
   if(!path)continue;
   const xy=path.getAttribute('d')?.trim().match(/^M\s*([\d.e+\-]+)[\s,]+([\d.e+\-]+)\s*L\s*([\d.e+\-]+)[\s,]+([\d.e+\-]+)$/i);
   if(xy&&ends.every((p,k)=>p.centers[j].every((value,i)=>close(value,Number(xy[2*k+i+1])))))links.push({path,row:order[j]});
  }
  return {marks,links,order};
 }
 // Return worksheet addresses only for a validated, unedited projection.
 // For a paired long table, link endpoints in the declared contrast order.
 function sourceCells(asset,mark,map){
  const source=asset?.table?.source;
  if(source?.kind!=='xlsx'||source.edited||source.block||typeof source.sheet!=='string'||!source.sheet||
     !map||mark?.summary||mark?.indexes?.length!==1)return [];
  const row=mark.indexes[0],indices=map.links[row],rows=asset.table.rows;
  if(!indices?.length||!validRow(row,rows))return [];
  const tab=/[\s'!]/.test(source.sheet)?"'"+source.sheet.replaceAll("'","''")+"'":source.sheet;
  const field=mark.paired?.field,roles=asset.discovery?.declarations?.roles||{};
  const fields=field==='link'||field==='delta'?['before','after']:
   [field||asset.recipe?.value||asset.recipe?.y];
  const header=map.original[0];
  const addresses=[];
  for(const key of fields){
   const long=indices.length===2;
   if(!key||long&&!['before','after'].includes(key))return [];
   const index=indices[long&&key==='after'?1:0];
   if(!validRow(index,map.original))return [];
   const line=source.worksheetRows?.[index]??(source.choices?.hidden==='exclude'?null:source.headerRow+index);
   if(!Number.isInteger(line)||!Number.isInteger(source.headerRow)||source.headerRow<1||line<=source.headerRow||line>1048576)return [];
   const target=long?roles.value:map.original===rows?key:roles[key]||key;
   let col=header.indexOf(target);
   const plotted=rows[0].indexOf(key);
   if(col<0||header.lastIndexOf(target)!==col||plotted<0||rows[row][plotted]!==map.original[index][col])return [];
   if(source.mapping){
    if(source.mapping.targets?.[col]!==target)return [];
    col=source.mapping.indices?.[col];
   }
   if(!Number.isInteger(col)||col<0||col>=16384)return [];
   let letters='';
   for(let n=col+1;n>0;n=Math.floor((n-1)/26))letters=String.fromCharCode(65+(n-1)%26)+letters;
   addresses.push(tab+'!'+letters+line);
  }
  return addresses;
 }
 function identity(asset,mark){
  if(!mark?.paired||mark.indexes.length!==1)return;
  const rows=asset.table.rows,row=rows[mark.indexes[0]],field=mark.paired.field;
  const cell=k=>row[rows[0].indexOf(k)];
  // Show source cells for a change or connector, never an estimate inferred from geometry.
  return {sample:cell('unit'),group:mark.paired.label,value:field==='delta'||field==='link'?cell('before')+' → '+cell('after'):cell(field)};
 }
 function recordIndex(svg,asset,vi=Number(svg?.dataset?.variant)){
  const map=mapping(asset);
  if(!map||!svg||!asset.recipe)return null;
  const rows=asset.table.rows,lookup=new Map(),marks=[],byNode=new Map();
  for(const node of svg.querySelectorAll('[id]')){
   const id=node.id.replace(/^(?:f\d+-)+/,'');
   lookup.set(id,lookup.has(id)?null:node);
  }
  const read=name=>{
   try{return JSON.parse(lookup.get(name)?.textContent||'null');}catch{return null;}
  };
  const valid=indices=>Array.isArray(indices)&&indices.length&&indices.length<rows.length&&indices.every(index=>validRow(index,rows))&&new Set(indices).size===indices.length;
  function add(node,indexes,summary=false,paired){
   if(!node||!valid(indexes)||node.closest('defs,clipPath,metadata'))return;
   const mark={node,indexes,summary};
   if(paired)mark.paired={field:paired.field,label:paired.label};
   if(byNode.has(node)){byNode.set(node,null);return;}
   byNode.set(node,mark);marks.push(mark);
  }
  function points(group,indexes,nativeValues,paired){
   if(!group||!valid(indexes))return;
   let dots=[...group.querySelectorAll('use')].filter(node=>!node.closest('defs,clipPath'));
   if(!dots.length)dots=[...group.querySelectorAll('path')].filter(node=>!node.closest('defs,clipPath'));
   if(dots.length!==indexes.length)return;
   if(nativeValues){
    // Older workbench data are in input order within each declared group.
    // Independently verify the complete linear y projection before accepting
    // those indices. Ambiguous or re-ordered collections have no fallback.
    if(dots.some(n=>!n.hasAttribute('y')))return;
    const y=dots.map(n=>Number(n.getAttribute('y'))),x=nativeValues;
    const j=x.findIndex(v=>v!==x[0]);
    if(!y.every(Number.isFinite))return;
    if(j<0){if(y.some(v=>Math.abs(v-y[0])>1e-4))return;}
    else{
     const scale=(y[j]-y[0])/(x[j]-x[0]);
     if(!Number.isFinite(scale)||scale>=0||y.some((v,i)=>Math.abs((x[i]-x[0])*scale+y[0]-v)>1e-3))return;
    }
   }
   dots.forEach((node,i)=>add(node,[indexes[i]],false,paired));
  }
  const meta=read('studio-mark-styles'),variant=asset.variants?.[vi]?.name;
  const pairs=meta?.version===1&&pairedMarks(svg,asset,variant,lookup,meta,valid);
  if(meta?.version===1){
   for(const point of Array.isArray(meta.pointColors)?meta.pointColors:[]){
    const paired=pairs?.marks?.get(point),order=paired?.order||point?.recordRows;
    if(point?.kind==='collection'&&valid(order))points(lookup.get(point.id),order,null,paired);
   }
   for(const {path,row} of pairs?.links||[])add(path,[row],false,{field:'link',label:''});
   for(const record of Array.isArray(meta.recordSummaries)?meta.recordSummaries:[]){
    if(record&&valid(record.recordRows))add(lookup.get(record.id),record.recordRows,true);
   }
  }
  const native=read('studio-category-groups');
  const group=rows[0].indexOf(asset.recipe.group),value=rows[0].indexOf(asset.recipe.value);
  if(native?.version===1&&['estimation_graphic','raw_points_estimate_ci'].includes(variant)&&
     asset.recipe.design==='independent'&&group>=0&&value>=0&&Array.isArray(native.axes)){
   const groups=new Map();
   for(let i=1;i<rows.length;i++){
    const r=rows[i],name=r[group];
    if(!String(name??'').trim()||!String(r[value]??'').trim()||!Number.isFinite(Number(r[value])))continue;
    if(!groups.has(name))groups.set(name,[]);
    groups.get(name).push(i);
   }
   for(const axis of native.axes)for(const cell of axis.groups||[]){
    const indexes=groups.get(cell.label),members=cell.members||[];
    if(!valid(indexes)||indexes.length!==asset.analysis?.group_n?.[cell.label])continue;
    for(const name of members){
     const node=lookup.get(name.replace(/^(?:f\d+-)+/,''));
     if(/-points$/.test(name))points(node,indexes,indexes.map(i=>Number(rows[i][value])));
     if(/-(?:mean|ci\d*|cap\d+)$/.test(name))add(node,indexes,true);
    }
   }
  }
  return {map,pairOrder:pairs?.order,marks:marks.filter(mark=>byNode.get(mark.node)),find(node){
   for(let n=node;n&&n!==svg;n=n.parentElement)if(byNode.has(n))return byNode.get(n);
   return null;
  }};
 }
 function mount(api){
  const doc=api.doc,t=api.text,$=id=>doc.getElementById(id),art=$('artboard'),strip=$('dataLinkStrip');
  if(!art||!strip)return;
  const cache=new WeakMap();
  const el=(host,tag,text,id)=>{
   const node=doc.createElement(tag);if(id)node.id=id;
   if(text!==undefined)node.textContent=text;
   if(tag==='button')node.type='button';host.append(node);return node;
  };
  const area=el(strip,'div',undefined,'traceControls');
  const pick=el(area,'button',undefined,'dataTracePick'),clear=el(area,'button',undefined,'dataTraceClear');
  const status=el(area,'div',undefined,'traceStatus');status.setAttribute('role','status');
  const details=el(area,'div',undefined,'traceResults');
  let armed=false,active=null,owner=null,tap=null;
  const panels=()=>[...art.querySelectorAll('svg[data-panel]')];
  const frame=id=>panels().find(n=>n.dataset.panel===id);
  function lookup(node){
   const id=node?.dataset.panel;if(!id||!api.state().order.includes(id)||api.draft(id)||api.original())return null;
   if(!cache.has(node)){
    try{cache.set(node,recordIndex(node,api.asset(id)));}catch{cache.set(node,null);}
   }
   return cache.get(node);
  }
  function unpaint(){
   for(const n of art.querySelectorAll('[data-trace-active]'))n.removeAttribute('data-trace-active');
   for(const row of $('editableData').querySelectorAll('tr[data-trace-row]'))row.removeAttribute('data-trace-row');
  }
  const hint=()=>t('点行号定位图形。也可按 Alt 单击图中数据点或汇总标记。','Select a row number or Alt-click a point or an aggregate on the chart.');
  const unavailable=()=>t('没有可靠的记录对应关系，可在数据关系中核对来源。','No verified row mapping for this mark. Check Data relationships.');
  // These views live outside the SVG so that sample metadata never becomes
  // part of the exported artwork. Resolve only actual hit-tested glyphs.
  let tip,chooser,hoverTimer,press;
  const hideTip=()=>{clearTimeout(hoverTimer);if(tip)tip.hidden=true;};
  function clearPairPreview(){
   for(const n of art.querySelectorAll('[data-trace-active="preview"]'))n.removeAttribute('data-trace-active');
  }
  function closeChoices(){if(chooser){clearPairPreview();chooser.remove();chooser=null;}}
  function caption(asset,mark){
   const pair=identity(asset,mark);
   if(pair)return [pair.sample,pair.group,pair.value].filter(v=>v!==''&&v!=null).join('  ·  ');
   if(mark.summary)return t('汇总标记','Summary')+' · '+mark.indexes.length+' '+t('条记录','records');
   const i=mark.indexes[0],rows=asset.table.rows,r=asset.recipe;
   const cell=(...fields)=>{
    for(const key of fields){
     const j=rows[0].indexOf(r[key]);if(j>=0&&rows[i]?.[j]!=null&&String(rows[i][j]).trim()!=='')return String(rows[i][j]);
    }
    return '';
   };
   return [cell('group'),cell('subject','sample','unit')||t('记录 ','Record ')+i,cell('value','y')].filter(Boolean).join('  ·  ');
  }
  function place(item,x,y){
   item.hidden=false;
   const r=item.getBoundingClientRect(),win=doc.defaultView;
   item.style.left=Math.max(6,Math.min(win.innerWidth-r.width-8,x+12))+'px';
   item.style.top=Math.max(6,y+r.height+18>win.innerHeight?y-r.height-10:y+12)+'px';
  }
  const candidates=(svg,x,y)=>{
   const index=lookup(svg),hits=[],seen=new Set();
   if(!index)return hits;
   for(const node of doc.elementsFromPoint?.(x,y)||[]){
    if(!svg.contains(node))continue;
    const m=index.find(node);if(!m||seen.has(m))continue;
    seen.add(m);hits.push(m);
   }
   // Do not offer an endpoint twice because its own line ends underneath it.
   const endpoints=new Set(hits.filter(m=>m.paired&&m.paired.field!=='link').map(m=>m.indexes[0]));
   return hits.filter(m=>m.paired?.field!=='link'||!endpoints.has(m.indexes[0]));
  };
  const chartFor=n=>n?.closest?.('svg[data-panel]');
  art.addEventListener('pointerover',e=>{
   hideTip();
   if(e.buttons||e.pointerType==='touch'||armed||chooser||api.original()||!api.allowAltTrace())return;
   const svg=chartFor(e.target),id=svg?.dataset.panel;
   if(!id||!api.asset(id)?.table||!e.target.closest?.('use,path,circle'))return;
   const x=e.clientX,y=e.clientY,owner=api.state();
   hoverTimer=setTimeout(()=>{
    if(chooser||owner!==api.state()||!svg.isConnected||api.draft(id)||api.original())return;
    const hits=candidates(svg,x,y);if(!hits.length)return;
    const m=hits.find(h=>!h.summary)||hits[0];
    if(!tip){tip=el(doc.body,'div','','traceTooltip');tip.setAttribute('role','tooltip');}
    const second=hits.find(h=>h!==m);
    tip.textContent=caption(api.asset(id),m)+(second?'  /  '+caption(api.asset(id),second)+t('　·　点击选择',' · Click to choose'):'');
    place(tip,x,y);
   },150);
  });
  art.addEventListener('pointerout',hideTip);
  doc.addEventListener('pointerdown',e=>{
   hideTip();press=null;
   if(chooser?.contains(e.target))return;
   closeChoices();
   if(!art.contains(e.target)||armed||!api.pickMark||api.original()||!api.allowAltTrace()||e.button||e.shiftKey||e.altKey||e.ctrlKey||e.metaKey)return;
   const svg=chartFor(e.target),id=svg?.dataset.panel;
   if(!id||!api.asset(id)?.table||api.draft(id))return;
   press={id,x:e.clientX,y:e.clientY,pointer:e.pointerId,state:api.state(),asset:api.asset(id)};
  },true);
  doc.addEventListener('pointercancel',()=>{press=null;},true);
  doc.addEventListener('pointerup',e=>{
   const start=press;press=null;
   if(!start||start.pointer!==e.pointerId||Math.hypot(start.x-e.clientX,start.y-e.clientY)>3)return;
   const {id,x,y,asset}=start;
   const valid=()=>!api.original()&&start.state===api.state()&&id===api.selected()&&asset===api.asset(id)&&!api.draft(id);
   doc.defaultView.requestAnimationFrame(()=>{
    const svg=frame(id);if(!svg||!valid())return;
    const hits=candidates(svg,x,y);
    if(hits.length<2||!hits.some(m=>!m.summary))return;
    hideTip();closeChoices();chooser=el(doc.body,'div',undefined,'traceChoices');chooser.setAttribute('role','group');
    el(chooser,'strong',t('选择重叠对象','Choose object'));
    for(const m of hits.sort((a,b)=>Number(a.summary)-Number(b.summary))){
     const b=el(chooser,'button',caption(asset,m));
     if(m.paired){
      b.onmouseenter=b.onfocus=()=>{
       clearPairPreview();if(!valid())return;
       for(const related of lookup(svg)?.marks||[]){
        if(related.paired&&related.indexes[0]===m.indexes[0]&&!related.node.hasAttribute('data-trace-active'))
         related.node.setAttribute('data-trace-active','preview');
       }
      };
      b.onmouseleave=b.onblur=clearPairPreview;
     }
     b.onclick=()=>{
      closeChoices();if(!valid())return;
      const key=m.node.dataset.key||m.node.querySelector('[data-key]')?.dataset.key;
      if(key)api.pickMark(id,key);else select(id,m.indexes,m.summary,true);
     };
    }
    const cancel=el(chooser,'button',t('关闭','Close'));cancel.onclick=closeChoices;
    place(chooser,x,y);
    chooser.querySelector('button')?.focus({preventScroll:true});
   });
  },true);
  doc.addEventListener('keydown',e=>{
   hideTip();
   if(!chooser)return;
   if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();closeChoices();return;}
   if(!chooser.contains(e.target)||e.altKey||e.ctrlKey||e.metaKey)return;
   const delta=({ArrowDown:1,ArrowRight:1,ArrowUp:-1,ArrowLeft:-1})[e.key];
   if(!delta)return;
   e.preventDefault();e.stopImmediatePropagation();
   const list=Array.from(chooser.querySelectorAll('button')).slice(0,-1);
   const i=Math.max(0,list.indexOf(e.target));
   list[(i+delta+list.length)%list.length]?.focus();
  },true);
  doc.defaultView?.addEventListener('blur',()=>{hideTip();closeChoices();});
  doc.addEventListener('scroll',e=>{hideTip();if(!chooser?.contains(e.target))closeChoices();},true);
  function sync(){
   pick.textContent=armed?t('等待选点 · Esc 退出','Pick a mark · Esc to exit'):t('在图中选点','Pick on chart');
   pick.setAttribute('aria-pressed',String(armed));clear.textContent=t('清除定位','Clear highlight');
   clear.hidden=!active&&!armed;art.classList.toggle('trace-picking',armed);
   pick.disabled=!!api.draft(api.selected())||api.original();
   if(!active)status.textContent=armed?t('请点数据点、均值或误差线。','Select a point, mean or interval.'):pick.disabled?t('应用或撤销数据修改后可重新定位。','Apply or discard your edits before tracing.'):hint();
  }
  function reset(){
   unpaint();armed=false;active=null;owner=null;tap=null;details.replaceChildren();sync();
  }
  function listRecords(map,rows){
   const expand=el(details,'details'),records=[...rows];
   el(expand,'summary',t('查看来源记录','View source records')+' ('+records.length+')');
   const source=api.asset(active.id).table.source;
   el(expand,'small',[source?.name,source?.sheet,t('编号为已读入的数据行，不含表头。','Numbers refer to imported data rows, excluding headers.')].filter(Boolean).join(' · '));
   const tableHost=el(expand,'div');tableHost.className='trace-source';
   let offset=0;
   const footer=el(expand,'div'),prev=el(footer,'button',t('上一页','Previous')),label=el(footer,'small'),next=el(footer,'button',t('下一页','Next'));
   function draw(){
    tableHost.replaceChildren();const table=el(tableHost,'table');
    const header=el(table,'tr');el(header,'th','#');
    for(const cell of map.original[0])el(header,'th',cell);
    for(const i of records.slice(offset,offset+20)){
     const row=el(table,'tr');el(row,'th',String(i));for(const value of map.original[i])el(row,'td',String(value));
    }
    prev.disabled=offset===0;next.disabled=offset+20>=records.length;
    label.textContent=(offset+1)+'–'+Math.min(offset+20,records.length)+' / '+records.length;
    footer.hidden=records.length<=20;
   }
   prev.onclick=()=>{offset-=20;draw();};next.onclick=()=>{offset+=20;draw();};
   expand.ontoggle=()=>{if(expand.open&&!tableHost.children.length)draw();};
   if(records.length<=20&&map.original[0].length<=10)draw();
  }
  function draw(){
   if(!active)return;
   if(owner!==api.state()||active.id!==api.selected()||api.draft(active.id)||api.original()){reset();return;}
   const expanded=details.querySelector('details')?.open;
   unpaint();details.replaceChildren();
   const {id,indices,summary}=active,index=lookup(frame(id));
   if(!index||indices.some(i=>!index.map.links[i])){reset();status.textContent=unavailable();return;}
   const selected=new Set(indices),sourceRows=new Set(indices.flatMap(i=>index.map.links[i]));
   let highlights=0;
   for(const node of panels()){
    const other=node.dataset.panel,item=lookup(node);if(!item)continue;
    const link=owner.panels[id]?.dataLink;
    if(other!==id&&!shared(api.asset(id),api.asset(other),link&&link===owner.panels[other]?.dataLink,index.map,item.map))continue;
    const match=i=>item.map.links[i]?.every(r=>sourceRows.has(r));
    const exact=item.marks.filter(mark=>!mark.summary&&mark.indexes.every(match));
    const aggregates=item.marks.filter(mark=>mark.summary&&mark.indexes.every(match));
    const matches=[...exact,...aggregates];
    if(!matches.length)continue;
    for(const {node:n}of matches)n.setAttribute('data-trace-active',other===id?'current':'related');
    ++highlights;
   }
   for(const button of $('editableData').querySelectorAll('[data-trace-index]'))if(selected.has(+button.dataset.traceIndex)){
    button.closest('tr').setAttribute('data-trace-row','true');
   }
   const what=summary?t('汇总所含记录','Records in this summary'):t('所选记录','Selected record');
   status.textContent=what+' · '+sourceRows.size+t(' 行',' rows')+' · '+(highlights?t('已定位 ','Highlighted ')+highlights+t(' 张图',' charts'):unavailable());
   const pages=[...new Set(indices.map(i=>Math.floor((i-1)/20)))];
   if(pages.length>1){
    const nav=el(details,'select');nav.setAttribute('aria-label',t('包含记录的页','Pages with records'));
    for(const page of pages)nav.add(new Option(t('第 ','Page ')+(page+1)+t(' 页',''),String(page)));
    nav.value=String(api.page());nav.onchange=()=>api.page(Number(nav.value));
   }
   listRecords(index.map,sourceRows);
   if(expanded)details.querySelector('details').open=true;
   sync();
  }
  function select(id,indices,summary,openTable){
   const table=api.asset(id)?.table?.rows;if(!table||!indices.every(i=>validRow(i,table)))return;
   armed=false;owner=api.state();active={id,indices,summary};
   if(openTable){api.reveal(id,Math.floor((indices[0]-1)/20));}
   draw();
   if(openTable){
    const first=$('editableData').querySelector('[data-trace-index="'+indices[0]+'"]');
    first?.scrollIntoView?.({block:'center'});first?.focus({preventScroll:true});
    api.say(status.textContent);
   }
  }
  function bindTable(){
   const id=api.selected(),draft=api.draft(id)||api.original();
   if(active&&(active.id!==id||owner!==api.state()||draft))reset();
   sync();
   for(const tr of $('editableData').querySelectorAll('tr')){
    const input=tr.querySelector('td input[data-row]'),cell=tr.firstElementChild;if(!input||!cell)continue;
    const i=Number(input.dataset.row);if(!i||cell.querySelector('[data-trace-index]'))continue;
    const btn=el(cell,'button',String(i));btn.dataset.traceIndex=String(i);btn.disabled=!!draft;
    btn.title=t('在图中定位第 ','Trace row ')+i+t(' 行','');
    btn.setAttribute('aria-label',btn.title);
    if(cell.firstChild?.nodeType===3)cell.firstChild.remove();cell.prepend(btn);
    btn.onclick=()=>{
     if(id!==api.selected()||api.draft(id)||api.original())return;
     select(id,[i],false,false);api.say(status.textContent);
    };
   }
   if(active)draw();
  }
  pick.onclick=()=>{if(armed){reset();return;}reset();armed=true;sync();api.say(status.textContent);};
  clear.onclick=reset;
  art.addEventListener('pointerdown',event=>{
   tap=null;
   if(event.button!==0||api.original())return;
   if(!armed&&(!event.altKey||event.ctrlKey||event.metaKey||event.shiftKey||!api.allowAltTrace()))return;
   const node=event.target.closest?.('svg[data-panel]');if(!node)return;
   const target=lookup(node)?.find(event.target);
   // Alt also disables snapping. Let ordinary canvas gestures run first,
   // even if a drag happens to start on a traceable observation.
   if(!armed){
    if(target)tap={
     pointer:event.pointerId,x:event.clientX,y:event.clientY,id:node.dataset.panel,target,state:api.state()
    };
    return;
   }
   event.preventDefault();event.stopImmediatePropagation();
   if(!target){reset();armed=true;sync();status.textContent=unavailable();api.say(status.textContent);return;}
   select(node.dataset.panel,target.indexes,target.summary,true);
  },true);
  const moved=e=>Math.hypot(e.clientX-tap.x,e.clientY-tap.y)>3;
  art.addEventListener('pointermove',e=>{if(tap&&tap.pointer===e.pointerId&&moved(e))tap=null;},true);
  art.addEventListener('pointercancel',()=>{tap=null;},true);
  art.addEventListener('pointerup',e=>{
   if(!tap||tap.pointer!==e.pointerId)return;
   const pending=tap,click=!moved(e);tap=null;
   if(click&&pending.state===api.state()&&!api.draft(pending.id)&&!api.original()&&api.allowAltTrace())
    select(pending.id,pending.target.indexes,pending.target.summary,true);
  });
  doc.addEventListener('keydown',e=>{
   if(e.key==='Escape'&&(armed||active)&&!e.isComposing&&!doc.querySelector('dialog[open]:not(.discovery-docked)')){
    if(armed){e.preventDefault();e.stopPropagation();}reset();
   }
  },true);
  sync();
  return {bindTable,reset,lookup,select,canvas(){if(active)draw();if(armed&&area.closest('[hidden]'))reset();}};
 }
 return {mapping,shared,recordIndex,identity,sourceCells,mount};
})();
if(typeof module!=='undefined')module.exports=StudioDataTrace;
