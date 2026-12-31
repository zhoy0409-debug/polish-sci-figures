/* Manuscript planning is local. A proposal never changes data, captions or artwork. */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.StudioResearch=api;
})(globalThis,function(){
'use strict';
const PLAN='figure-studio-research/1',EXCHANGE='figure-studio-evidence/1';
const {figureScopes,unfoldFigures,figurePicker,validFigure,references,spans,compare,effectMessage,estimateLine}=typeof module==='object'&&module.exports?require('./figure-caption.js'):globalThis.StudioFigureCaption;
const ROLES={
  unknown:['待定','Undecided'],primary:['主要结果','Main result'],context:['研究概况','Overview'],
  image:['代表性图像','Representative image'],quant:['定量比较','Quantification'],
  control:['对照','Control'],validation:['验证','Validation'],boundary:['适用范围','Scope']
};
const copy=x=>JSON.parse(JSON.stringify(x));
const clean=(s,max)=>typeof s==='string'&&s.length<=max&&!/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(s);
function fields(o,allowed){
  return o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).every(k=>allowed.includes(k));
}
function validate(p){
  if(!fields(p,['schema','number','question','results','rows'])||p.schema!==PLAN||!clean(p.question,500)||
    !clean(p.number,12)||!clean(p.results,18000)||!Array.isArray(p.rows)||p.rows.length>24||
    p.rows.some(r=>!fields(r,['panel','role','source','unit','revision','reference'])||
      !clean(r.panel,32)||r.panel&&!/^panel-\d+$/.test(r.panel)||typeof r.role!=='string'||!Object.hasOwn(ROLES,r.role)||
      !clean(r.unit,180)||!clean(r.source,900)||!clean(r.reference,12)||!clean(r.revision,64)||r.revision&&!/^[a-f0-9]{64}$/.test(r.revision)))
    throw Error('无效的科研规划 / Invalid figure plan');
  const bound=p.rows.filter(r=>r.panel).map(r=>r.panel);
  if(new Set(bound).size!==bound.length)throw Error('同一面板只能关联一次 / Duplicate panel binding');
  return p;
}
function entry(panel='',source='',role='unknown',reference=''){
  return {panel,source,role,reference,unit:'',revision:''};
}
function suggest(text){
  if(/显微|染色|免疫荧光|蛋白印迹|\b(?:WB|microscopy|immunofluorescence|western blot|staining)\b/i.test(text))return 'image';
  if(/定量|比较|差异|quantif|compar|difference/i.test(text))return 'quant';
  if(/概况|流程|overview|workflow/i.test(text))return 'context';
  return 'unknown';
}
// Explicit references may suggest a unique, displayed panel. Never infer a binding
// from its position, a file name, significance, or bare A/B in running prose.
function sentences(text){
  // Never turn "Supplementary Fig. S3" into two unrelated sentences.
  // Keep the original characters and offsets for excerpt navigation.
  const unfolded=unfoldFigures(text);
  const parts=unfolded.split(/(?<=[。！？!?])|(?<!\b(?:fig(?:ure)?s?|supp|ext)\.)(?:\r?\n|(?<=\.)\s+(?![\s\d]))/iu).map(s=>s.trim()).filter(Boolean);
  if(unfolded===text)return parts;
  let offset=0;
  return parts.map(part=>{
    const start=unfolded.indexOf(part,offset);
    offset=start+part.length;
    return text.slice(start,offset);
  });
}
// Store one excerpt per line, preserving the v1 plan schema. Rebuild offsets
// against the current document on every edit, including old joined excerpts.
function anchors(plan,row){
  if(!row?.source.trim())return [];
  const lines=sentences(row.source),seen=new Map(),hits=new Map();
  for(const line of new Set(lines)){
    const starts=[];
    for(let i=plan.results.indexOf(line);i>=0;i=plan.results.indexOf(line,i+line.length))starts.push(i);
    hits.set(line,starts);
  }
  return lines.map(line=>{
    const starts=hits.get(line),nth=seen.get(line)||0;seen.set(line,nth+1);
    const index=starts.length===lines.filter(s=>s===line).length?starts[nth]:-1;
    return {line,index,starts};
  });
}
function sourceMatches(plan,row){
  if(!row?.source.trim())return !row?.reference;
  // An exact quote from another figure still cannot verify this one. This
  // also covers plans created before supplemental prefixes were recognised.
  const number=(plan.number||'').trim().toUpperCase();
  const scopes=figureScopes(row.source);
  if(scopes.length>1||scopes.some(id=>!validFigure(id)))return false;
  if(number)for(const line of sentences(row.source)){
    const scope=figureScopes(line);
    if(scope.length&&!scope.includes(number))return false;
  }
  if(row.reference){
    const labels=references(row.source,number);
    if(labels.length&&!labels.includes(row.reference.trim().toUpperCase()))return false;
  }
  if(!plan.results.trim())return !row.reference;
  const parts=anchors(plan,row);
  if(parts.some(a=>a.index<0))return false;
  if(!number)return true;
  // A selected substring like "Fig. 2a" inside "Extended Data Fig. 2a"
  // must retain its original scope, even in previously saved projects.
  let offset=0;
  const ranges=scopedSentences(plan.results).map(({source,scope})=>{
    const start=plan.results.indexOf(source,offset);
    offset=start+source.length;
    return {start,end:offset,scope};
  });
  return parts.every(({line,index})=>{
    const range=ranges.find(({start,end})=>start<=index&&index+line.length<=end);
    return range&&(!range.scope.length||range.scope.length===1&&range.scope[0]===number);
  });
}
// Count manuscript locations, not panel bindings. One sentence may support
// multiple panels. A partial, missing or ambiguous quote has no reliable count.
function updateImpact(plan,changed){
  if(!plan||!changed.length)return null;
  const rows=plan.rows.filter(r=>r.panel&&changed.includes(r.panel)&&r.source.trim());
  if(!rows.length)return null;
  const full=new Set(sentences(plan.results)),positions=new Set();
  let complete=true;
  for(const row of rows)for(const {line,index} of anchors(plan,row)){
    if(index<0||!full.has(line))complete=false;
    else positions.add(index);
  }
  return {ids:rows.map(r=>r.panel),count:complete&&positions.size?positions.size:null};
}
// Manual entries can contain an explicit reference even without a proposal.
// Keep single figures with no explicit panel letter eligible for review.
function unmatchedReference(plan,row,panel){
  let ref=row.reference.trim().toUpperCase();
  if(!ref&&row.source){
    const named=references(row.source,plan.number);
    if(named.length===1)ref=named[0];
  }
  return ref&&(panel?.label||'').trim().toUpperCase()!==ref?ref:'';
}
function bindingVerified(plan,row,panel){
  return !!(panel&&!panel.blank&&row&&row.panel===panel.id&&row.revision&&row.revision===panel.revision&&!panel.pending&&
    !unmatchedReference(plan,row,panel)&&sourceMatches(plan,row));
}
// Confirming the panel link is separate from checking numbers. Only compare
// complete, traceable quotes, never a former excerpt or an inferred subgroup.
function excerptFindings(plan,row,records,t,showEstimate=true){
  const panel=row&&records.find(r=>r.id===row.panel);
  if(!panel||panel.blank||panel.pending||!row.source.trim()||!plan.results.trim()||
      unmatchedReference(plan,row,panel)||!sourceMatches(plan,row))return [];
  const number=plan.number.trim().toUpperCase(),out=[];
  const full=new Set(sentences(plan.results));
  const numeric=/(?:\bn\s*[=＝]\s*\d+|95\s*[%％]\s*(?:CI\b|confidence\s+interval\b|置信区间)|\bmean difference\b|均值差|均数差)/i;
  for(const [i,{line,index}] of anchors(plan,row).entries()){
    if(index<0||!full.has(line)||!numeric.test(line))continue;
    const hit=compare(line,records,number);
    const issues=[];
    const scope=figureScopes(line);
    if(scope.length>1||scope.length&&!number||hit.targets.length!==1||hit.targets[0].id!==panel.id||
        hit.missing.length||hit.ambiguous.length||/(?:sensitivity|敏感性|subgroup|亚组)/i.test(line)){
      issues.push(t('请核对数值所属的面板和分析范围。','Check which panel and analysis these values describe.'));
    }else{
      for(const n of hit.counts)issues.push(n.name+t(' 样本量不符，文中 '+n.text+'，记录 '+n.record,' count differs. Text '+n.text+', record '+n.record));
      if(hit.unassigned)issues.push(t('样本量无法唯一归组。','Group count could not be assigned.'));
      for(const e of hit.effects)if(e.status!=='consistent')issues.push(effectMessage(showEstimate?e:{...e,display:''},t));
      // Measurements preceding a trailing figure reference are deliberately
      // outside the caption parser's scope. Never report them as a match.
      if(!issues.length&&numeric.test(line.slice(0,spans(line,number)[0]?.start)))
        issues.push(t('数值在图号之前，请对照原句。','Values precede the panel reference. Check the excerpt.'));
    }
    if(issues.length)out.push({excerpt:i,reason:issues.join(' · ')});
  }
  return out;
}
function scopedSentences(text){
  // Conservatively carry the figure context over unnumbered trailing
  // sentences so a following private note cannot escape a figure filter.
  let context=[];
  return sentences(text).map(source=>{
    const direct=figureScopes(source);
    if(direct.length)context=direct;
    return {source,scope:context,explicit:direct.length>0};
  });
}
function propose(text,number,records,refs){
  const out=[],known=new Map();
  for(const {source,scope,explicit} of scopedSentences(text)){
    if(number&&scope.length&&!scope.includes(number.toUpperCase()))continue;
    const ambiguous=scope.length>1||scope.some(id=>!validFigure(id));
    const labels=ambiguous?[]:refs(source,number.toUpperCase());
    const add=(panel,ref)=>{if(out.length>=24||source.length>900)throw Error('请按图拆分长段落 / Split the results by figure or sentence');
      const row=entry(panel,source,suggest(source),ref);out.push(row);return row;};
    if(!labels.length){add('','');continue;}
    for(const ref of labels){
      const hits=records.filter(r=>r.label&&r.label.toUpperCase()===ref&&!r.blank);
      const key=(scope[0]||number)+'/'+ref;
      if(known.has(key)){
        const r=known.get(key);if((r.source+' '+source).length>900)throw Error('引用过长 / Reference too long');
        r.source+='\n'+source;continue;
      }
      const panel=hits.length===1&&(!scope.length||explicit&&number&&scope[0]===number.toUpperCase())?hits[0].id:'';
      known.set(key,add(out.some(r=>r.panel===panel)?'':panel,ref));
    }
  }
  return out;
}
function freshExcerpts(plan,ref){
  const number=plan.number.trim().toUpperCase();
  if(!ref)return [];
  return scopedSentences(plan.results).filter(({source,scope,explicit})=>
    (!scope.length||scope.length===1&&explicit&&scope[0]===number)&&
    references(source,number).includes(ref)).map(item=>item.source);
}
function audit(plan,records,t){
  const findings=[],used=new Set(),tables=new Map();
  const push=(group,id,reason)=>findings.push({group,id,reason});
  if(!plan.question.trim())push('science','',t('补充整图要回答的问题。','State the figure question.'));
  for(const [i,row] of plan.rows.entries()){
    const r=records.find(r=>r.id===row.panel);
    const prefix=t('第 ','Row ')+(i+1)+t(' 行 · ',' · ');
    if(!r||r.blank){push('science','',prefix+t('缺少对应面板，保留空位。','Panel missing. Keep the slot open.'));continue;}
    used.add(r.id);
    if(row.role==='unknown'||!row.source.trim())push('science',r.id,t('补充面板作用和结果依据。','Confirm the role and supporting result.'));
    if(!sourceMatches(plan,row))
      push('science',r.id,t('原句与当前结果段不完全相符，请对照。','Compare this excerpt with the updated Results.'));
    for(const issue of excerptFindings(plan,row,records,t))findings.push({group:'science',id:r.id,...issue});
    const wrong=unmatchedReference(plan,row,r);
    if(wrong)push('science',r.id,t('原文图号与当前面板不符，原为 ','Panel reference has changed from ')+wrong);
    if(r.table&&!row.unit.trim())push('science',r.id,t('区分独立单位和重复测量，不能直接按行计数。','Confirm independent units versus repeated measurements.'));
    if(row.revision!==r.revision)push('science',r.id,row.revision?t('来源、图形或排版已变化，重新核对。','Data, figure or layout changed. Review again.'):t('关联尚未由作者确认。','Binding awaits author confirmation.'));
  }
  for(const r of records){
    if(!r.blank&&!used.has(r.id))push('science',r.id,t('面板尚未关联结果。','Panel has no Results link.'));
    if(r.pending)push('science',r.id,t('尚有数据草稿或失效的统计记录。','Unapplied draft or stale statistics.'));
    if(r.table&&r.key){
      if(tables.has(r.key))push('science',r.id,t('与下列面板共用数据，请核对独立性和重复展示 · ','Shared records, check independence and repeated display · ')+tables.get(r.key));
      else tables.set(r.key,r.title);
    }
    if(r.table&&!r.groups.length)push('science',r.id,t('未能核实分组样本量，回到来源核对。','Group counts unavailable. Review the table.'));
    if(r.lanes?.pending)push('image',r.id,t('泳道与列标题需要逐列核对。','Review lane and heading order.'));
    if(r.wb)push('image',r.id,t('核对原膜、曝光与拼接边界。','Check original blot, exposure and splice boundaries.'));
    if(!r.wb&&(r.fluor||r.raster))push('image',r.id,(r.scale?t('已添加比例尺，核对标定来源。','Scale bar present. Verify calibration.'):t('判断是否需要标定和比例尺。','Check whether a scale bar is needed.'))+
      (r.fluor?t(' 核实同一视野、通道及显示范围。',' Verify field, channels and display ranges.'):''));
    if(r.cropped||r.processed)push('image',r.id,t('已有图像处理，请核对裁剪或显示调整并保留原图。','Compare image processing with the original.'));
    if(!r.label&&records.length>1)push('layout',r.id,t('多面板缺少图号，请与正文对应。','Missing panel label. Check manuscript references.'));
    if(r.label&&records.some(x=>x!==r&&x.label===r.label))push('layout',r.id,t('图号重复。','Duplicate panel label.'));
  }
  return findings;
}
// Share only the current figure. A mixed-figure sentence needs explicit
// opt-in, even when someone manually pasted it into an existing evidence row.
function scopePlan(plan,includeShared=false){
  const p=validate(copy(plan)),number=p.number.trim().toUpperCase();
  if(!number)return p;
  const keep=scopes=>!scopes.length||scopes.includes(number)&&(includeShared||scopes.length===1);
  const old=scopedSentences(p.results),selected=old.filter(item=>keep(item.scope));
  const excluded=new Set(old.filter(item=>!keep(item.scope)).map(item=>item.source));
  // Older plans may have split an abbreviated supplemental reference across
  // rows. Do not let a fragment re-enter the export through the row text.
  const allowed=source=>keep(figureScopes(source))&&!excluded.has(source)&&
    (!p.results.includes(source)||selected.some(item=>item.source.includes(source)));
  p.rows=p.rows.filter(row=>{
    const source=sentences(row.source);
    if(!source.length||source.every(allowed))return true;
    row.revision='';row.source=source.filter(allowed).join('\n');return !!row.source;
  });
  // Keep original separators in single-figure plans, including CLI round trips.
  if(selected.length!==old.length)p.results=selected.map(item=>item.source).join('\n');
  for(const row of p.rows)if(!sourceMatches(p,row))row.revision='';
  return p;
}
function exportPlan(plan,records,projectId,includeShared=false){
  const scoped=scopePlan(plan,includeShared);
  for(const row of scoped.rows)if(row.revision&&!bindingVerified(scoped,row,records.find(r=>r.id===row.panel)))row.revision='';
  const active=new Set(scoped.rows.map(r=>r.panel));
  // Only compare excerpts that actually survived the export filter. Carry
  // review flags, never a claim of statistical validation or hidden data.
  const review=scoped.rows.flatMap((row,i)=>excerptFindings(scoped,row,records,(_,en)=>en,false)
    .map(({excerpt,reason})=>({row:i+1,excerpt:excerpt+1,panel:row.panel,reason})));
  return {schema:EXCHANGE,projectId,plan:scoped,
    ...(review.length?{review}:{}),
    panels:records.filter(r=>!scoped.number||active.has(r.id)).map(({id,label,revision,groups,method,pending,annotation})=>
      ({id,label,revision,groups,method,pending,...(!pending&&annotation?{annotation}:{})}))};
}
function importPlan(x,records,projectId){
  if(x?.schema!==EXCHANGE||x.projectId!==projectId)throw Error('工程不匹配 / Different project');
  const plan=validate(copy(x.plan));
  // No external file can attest an author's confirmation.
  for(const row of plan.rows){row.revision='';if(!records.some(r=>r.id===row.panel))row.panel='';}
  return plan;
}
function inventory(payload){
  const {project,state,dataDrafts}=payload,active=new Set(state.order);
  return {active:active.size,hidden:project.panels.filter(p=>!active.has(p.id)).length,
    tables:project.panels.filter(p=>p.table?.rows).length,
    extraViews:project.panels.reduce((a,p)=>a+p.variants.length-1,0),
    native:Object.keys(project.scientificSources||{}).length,channels:Object.keys(project.fluorescence?.sources||{}).length,
    blots:project.panels.filter(p=>p.analysis?.westernBlot).length,drafts:Object.keys(dataDrafts||{}).length};
}

// A handoff is built from a fresh render, never by deleting selected fields
// from the project. Pixels outside crops and old image streams must stay local.
const ns='http://www.w3.org/2000/svg';
const xml=node=>new XMLSerializer().serializeToString(node);
async function paint(svg,width,height){
  // Rasterize on the actual pixel grid. Decoding at CSS point dimensions
  // first would resample the background twice and shift calibrated edges.
  svg=svg.cloneNode(true);svg.setAttribute('width',String(width));
  svg.setAttribute('height',String(height));svg.setAttribute('preserveAspectRatio','none');
  const url=URL.createObjectURL(new Blob([xml(svg)],{type:'image/svg+xml'}));
  try{
    const image=new Image();image.src=url;await image.decode();
    const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
    const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,width,height);
    ctx.drawImage(image,0,0,width,height);
    return canvas;
  }finally{URL.revokeObjectURL(url);}
}
async function sharingFile(host,editable,flatten=new Set()){
  const {svg,output}=await host.share(),{widthPx,heightPx,widthPt:width,heightPt:height}=output;
  // The copy is a review artifact. Keep export geometry in the source project untouched.
  const ratio=Math.min(1,Math.sqrt(16000000/(widthPx*heightPx)),12000/Math.max(widthPx,heightPx));
  const w=Math.max(1,Math.floor(widthPx*ratio)),h=Math.max(1,Math.floor(heightPx*ratio));
  const size={w,h,reduced:ratio<1};
  const canvases=[];
  const draw=async el=>{const canvas=await paint(el,w,h);canvases.push(canvas);return canvas;};
  try{
    const reference=await draw(svg);
    if(!editable){
      const blob=await new Promise(resolve=>reference.toBlob(resolve,'image/png'));
      if(!blob)throw Error('PNG 编码失败 / Cannot encode PNG');
      return {...size,blob,name:'figure-preview.png',preview:reference.toDataURL('image/png')};
    }
    const root=svg.cloneNode(false),back=svg.cloneNode(true);
    const labels=[];
    // Reconstruct only text and its geometry ancestors. No image hrefs, data
    // attributes, original IDs or descriptive metadata cross this boundary.
    const attrs=new Set(('x y dx dy width height viewBox preserveAspectRatio transform textLength lengthAdjust fill fill-opacity stroke stroke-opacity stroke-width opacity font-family font-size font-weight font-style font-variant letter-spacing word-spacing text-anchor dominant-baseline baseline-shift alignment-baseline space').split(' '));
    function shell(n){
      const e=document.createElementNS(ns,n.localName);
      for(const a of n.attributes)if(attrs.has(a.localName)&&!/(?:url\s*\(|data:)/i.test(a.value))e.setAttributeNS(a.namespaceURI,a.name,a.value);
      for(const k of n.style||[])if((attrs.has(k)||k==='white-space')&&!/url\s*\(/i.test(n.style.getPropertyValue(k)))e.style.setProperty(k,n.style.getPropertyValue(k));
      return e;
    }
    for(const a of [...root.attributes])if(!['viewBox','width','height','xmlns'].includes(a.name))root.removeAttributeNode(a);
    const surface=document.createElementNS(ns,'image'),[x,y,vw,vh]=root.getAttribute('viewBox').trim().split(/[\s,]+/).map(Number);
    for(const [key,val] of Object.entries({x,y,width:vw,height:vh,preserveAspectRatio:'none'}))surface.setAttribute(key,val);
    root.append(surface);
    const candidates=[],omitted=[],retained=[];
    function walk(n,parent,inside=false){
      if(n.nodeType===3&&inside){parent.append(document.createTextNode(n.nodeValue));return;}
      if(!['g','svg','text','tspan'].includes(n.localName)||n.getAttribute('display')==='none'||n.style.display==='none'||
        ['hidden','collapse'].includes(n.getAttribute('visibility')||n.style.visibility)||
        Number(n.getAttribute('opacity')||n.style.opacity||1)===0||n.hasAttribute('clip-path')||n.style.clipPath||
        n.hasAttribute('filter')||n.hasAttribute('mask'))return;
      const target=shell(n),isText=n.localName==='text';
      for(const c of [...n.childNodes])walk(c,target,inside||isText);
      if(!target.hasChildNodes())return;
      parent.append(target);
      if(isText)candidates.push({target,n});
    }
    for(const c of [...back.children])walk(c,root);
    // Prove a label contributes visible pixels by hiding just that label.
    // Any ambiguous or over-budget object stays on the flattened background.
    let pixels=0;const sampleRatio=Math.min(1,1050/Math.max(w,h));
    const sw=Math.max(1,Math.round(w*sampleRatio)),sh=Math.max(1,Math.round(h*sampleRatio));
    const before=await drawSample(back);
    async function drawSample(node){
      const c=await paint(node,sw,sh);
      try{return c.getContext('2d').getImageData(0,0,sw,sh).data;}finally{c.width=c.height=0;}
    }
    for(const [index,{target,n}] of candidates.entries()){
      let visible=false;
      if(index<180&&pixels<90000000&&!flatten.has(index)&&!n.querySelector('tspan[x],tspan[y],tspan[opacity="0"],tspan[fill="none"]')){
        const old=n.style.cssText;n.style.setProperty('display','none','important');
        let diff;
        try{diff=await drawSample(back);}finally{n.style.cssText=old;}
        pixels+=sw*sh;
        for(let i=0;i<diff.length;i++)if(Math.abs(diff[i]-before[i])>8){visible=true;break;}
      }
      if(visible){retained.push(index);labels.push(target.textContent);}
      else{omitted.push(target.textContent);target.remove();}
    }
    for(const i of retained)candidates[i].n.remove();
    for(const group of [...root.querySelectorAll('g,svg')].reverse())if(!group.children.length)group.remove();
    const background=labels.length?await draw(back):reference;
    const data=background.toDataURL('image/png');
    if(!data.startsWith('data:image/png;base64,'))throw Error('PNG 编码失败 / Cannot encode PNG');
    surface.setAttribute('href',data);
    const ready=host.sanitize(xml(root)),source=xml(ready);
    // A transformed, masked or behind-object label can change appearance on
    // recomposition. Reject the copy if rendering it would alter the figure.
    const proof=await draw(ready);
    for(let row=0;row<h;row+=128){
      const block=canvas=>canvas.getContext('2d').getImageData(0,row,w,Math.min(128,h-row)).data;
      const a=block(reference),b=block(proof);
      for(let i=0;i<a.length;i++)if(Math.abs(a[i]-b[i])>4)
        throw Error('可编辑副本与原图不一致，请改用只读 PNG / Rendering differs. Use PNG preview.');
    }
    const id=[...crypto.getRandomValues(new Uint8Array(10))].map(n=>n.toString(16).padStart(2,'0')).join('');
    const sha256=[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(source)))].map(n=>n.toString(16).padStart(2,'0')).join('');
    const state={order:['panel-0'],columns:1,gap:0,panels:{'panel-0':{variant:0,edits:{}}}};
    const variant={name:'Current',width,height,viewBox:[x,y,vw,vh],svg:source,sha256};
    const project={schema:'figure-studio/1',id,title:'Shared figure',initialState:copy(state),
      panels:[{id:'panel-0',name:'Figure',initialVariant:0,variants:[variant],provenance:'shared-render'}]};
    return {...size,blob:await host.serialize({project,state,checkpoints:[],dataDrafts:{}}),name:'figure-copy.json',labels,retained,omitted,preview:proof.toDataURL('image/png')};
  }finally{for(const canvas of canvases)canvas.width=canvas.height=0;}
}

function mount(host){
  const doc=host.document,by=id=>doc.getElementById(id);
  const en=()=>host.language()==='en',t=(zh,english)=>en()?english:zh;
  function el(tag,txt='',cl=''){
    const e=doc.createElement(tag);if(txt)e.textContent=txt;if(cl)e.className=cl;return e;
  }
  function button(txt,fn,id='',cl=''){
    const e=el('button',txt,cl);e.type='button';if(id)e.id=id;
    e.onclick=async()=>{if(busy||!dialog.open)return;
      try{busy=true;e.disabled=true;status.textContent='';await fn();}
      catch(err){status.textContent=err.message;}
      finally{busy=false;e.disabled=false;}
    };return e;
  }
  function field(label,control){const box=el('label');box.append(el('span',label),control);return box;}
  function input(name,value,max,set,area=false){
    const e=el(area?'textarea':'input');if(name)e.id=name;e.maxLength=max;e.value=value;
    e.oninput=()=>{set(e.value);touch();};return e;
  }
  function select(options,value,set){
    const e=el('select');for(const [v,label] of options)e.add(new Option(label,v));e.value=value;
    e.onchange=()=>{set(e.value);touch();};return e;
  }
  const dialog=el('dialog','','research-ui');dialog.id='researchDialog';doc.body.append(dialog);
  const head=el('header'),nav=el('nav'),body=el('div','','rs-body'),foot=el('footer'),status=el('div');
  status.id='researchStatus';status.setAttribute('role','status');dialog.setAttribute('aria-labelledby','researchTitle');
  dialog.append(head,nav,body,foot);
  let plan,base,identity,records,tab,dirty=false,busy=false,epoch=0,projectId,sourceDraft;
  function touch(){dirty=true;status.textContent=t('规划尚未保存','Unsaved plan');}
  function current(){if(!dialog.open||identity!==host.snapshot()||!host.ready())throw Error(t('工程已变化，请关闭后重新打开。','The project changed. Close and reopen.'));}
  function save(){
    current();validate(plan);
    if(dirty&&!host.save(copy(plan)))throw Error(t('未能保存规划。','Could not save plan.'));
    identity=host.snapshot();dirty=false;status.textContent=t('规划已应用，下载完整工程可保留原句。','Plan applied. Save the full project to keep the excerpts.');
  }
  function leave(action){
    if(dirty)save();dialog.close();action?.();
  }
  function dismiss(){
    if(busy)return;
    if(!dirty){dialog.close();return;}
    status.replaceChildren(el('span',t('规划尚未保存。','Plan not saved.')),
      button(t('放弃修改并关闭','Discard and close'),()=>dialog.close(),'researchDiscard'));
  }
  dialog.oncancel=e=>{e.preventDefault();dismiss();};
  dialog.onclose=()=>{epoch++;body.replaceChildren();records=base=identity=plan=sourceDraft=null;};
  const headings=()=>[t('结果与面板','Results & panels'),t('三项复核','Review'),t('投稿材料','Materials'),t('分享副本','Share')];
  async function open(start,resume=null){
    if(dialog.open)return;
    by('projectMenu').open=false;
    const session=++epoch;dirty=false;busy=true;tab=start;
    // Drafts survive switching tabs, but never silently select tables or
    // carry over original blot references into another editing session.
    sourceDraft={picked:new Set(),notes:new Map(),blots:new Set(),blotRefs:new Map()};
    head.replaceChildren();const title=el('h2',t('科研规划与复核','Plan & review figures'));title.id='researchTitle';
    const close=el('button',t('关闭','Close'));close.id='researchClose';close.onclick=dismiss;
    head.append(title,close);nav.replaceChildren();body.replaceChildren();foot.replaceChildren(status);
    status.textContent=t('正在读取当前面板…','Reading current panels…');dialog.showModal();
    try{
      if(!host.ready())throw Error(t('请先结束预览、计算或原图对照。','Finish previews, calculations or original view first.'));
      identity=host.snapshot();base=host.payload();projectId=base.project.id;
      const rows=await host.captionPanels();if(session!==epoch)return;current();
      records=rows.map((r,i)=>{
        const p=base.project.panels.find(p=>p.id===r.id),s=base.state.panels[r.id],v=host.variant(r.id),a=p.analysis||{};
        const blank=p.provenance==='blank-canvas'&&!Object.values(s.insertedElements||{}).some(x=>x.length);
        const table=p.table?.rows;
        return {...r,title:(r.label||'#'+(i+1))+' · '+p.name,table,key:p.table?.sha256||'',blank,
          origin:p.table?.source?.name||'',sheet:p.table?.source?.sheet||'',
          raster:/<image\b/.test(v.svg),wb:!!a.westernBlot,fluor:!!a.fluorescence,
          lanes:a.westernBlot?StudioWesternBlot.laneReview?.(host.wb(r.id)):null,
          scale:Object.keys(s.scales?.[s.variant]||{}).length>0,cropped:!!s.crops,processed:!!a.imageRectification||!!s.imageAdjustments};
      });
      plan=copy(base.state.researchPlan||{schema:PLAN,question:'',number:'',results:'',rows:records.filter(r=>!r.blank).map(r=>entry(r.id))});
      validate(plan);status.textContent='';
      if(resume&&resume.projectId===projectId){
        // Only restore explicit choices on unchanged, still-eligible panels.
        // A newly recalculated panel must be opted into sharing by the user.
        for(const r of records){
          if(r.pending||resume.revisions.get(r.id)!==r.revision)continue;
          if(r.table&&resume.draft.picked.has(r.id))sourceDraft.picked.add(r.id);
          if(r.table&&resume.draft.notes.has(r.id))sourceDraft.notes.set(r.id,resume.draft.notes.get(r.id));
          if(r.wb&&resume.draft.blots.has(r.id))sourceDraft.blots.add(r.id);
          if(r.wb&&resume.draft.blotRefs.has(r.id))sourceDraft.blotRefs.set(r.id,resume.draft.blotRefs.get(r.id));
        }
        status.textContent=t('图表已更新。请勾选允许导出的表。','Charts updated. Select tables approved for export.');
      }
      render();
    }catch(e){status.textContent=e.message;}finally{busy=false;}
  }
  function render(){
    nav.replaceChildren(...headings().map((name,i)=>{
      const b=button(name,()=>{tab=i;render();},'researchTab'+i);b.setAttribute('aria-pressed',String(i===tab));return b;}));
    const apply=button(t('保存规划','Apply plan'),save,'researchApply','primary');
    foot.replaceChildren(status,apply);apply.hidden=tab===3&&!dirty;body.replaceChildren();body.scrollTop=0;
    [planning,review,materials,share][tab]();
  }
  function jump(r){
    const box=el('div','','rs-actions');if(!r)return box;
    box.append(button(t('定位面板','Show panel'),()=>leave(()=>host.focus(r.id))));
    if(r.table)box.append(button(t('查看数据','Open table'),()=>leave(()=>host.data(r.id))));
    return box;
  }

  function selectExcerpt(start,line){
    const results=by('researchResults');
    results.focus();results.setSelectionRange(start,start+line.length);
    const mirror=results.cloneNode(false);mirror.removeAttribute('id');
    mirror.style.cssText='position:absolute;opacity:0;pointer-events:none;width:'+results.offsetWidth+'px;height:0;min-height:0';
    mirror.value=results.value.slice(0,start);results.after(mirror);
    results.scrollTop=Math.max(0,mirror.scrollHeight-results.clientHeight/2);mirror.remove();
  }
  function planning(){
    const intro=el('div','','rs-grid');
    const no=input('researchNumber',plan.number,12,v=>{plan.number=v;suggestion.replaceChildren();});no.autocomplete="off";no.placeholder='2 / ED2 / S2';
    const question=input('researchQuestion',plan.question,500,v=>{plan.question=v;for(const row of plan.rows)row.revision='';redraw();});question.placeholder=t('这张图要回答哪个问题？','Which question does this figure address?');
    const numberBox=el('div');numberBox.append(field(t('图号','Figure'),no));
    intro.append(numberBox,field(t('科学问题','Question'),question));
    const results=input('researchResults',plan.results,18000,v=>{plan.results=v;suggestion.replaceChildren();},true);results.rows=4;
    const picker=figurePicker(no,results,t);
    numberBox.append(picker.menu);
    results.placeholder=t('粘贴结果段。建议每行一个结果，可带图号，如 Fig. 2A。','Paste Results, one finding per line if possible. Include references such as Fig. 2A.');
    const bar=el('div','','rs-actions'),suggestion=el('div'),list=el('div','','rs-list');
    const order=el('div');
    body.append(intro,field(t('结果原文 · 随完整工程保存','Results text · stored in the full project'),results),bar,suggestion,order,list);
    const apply=by('researchApply'),saveTitle=apply.textContent;
    function clearProposal(){
      suggestion.replaceChildren();by('researchKeepText')?.remove();
      apply.textContent=saveTitle;apply.disabled=false;
    }
    function stageProposal(proposed){
      const replacing=plan.rows.length>0;
      const count=proposed.length;
      const adopt=()=>{plan.rows=copy(proposed);clearProposal();touch();redraw();};
      const retain=button(replacing?t('保留原面板并保存','Keep current & save'):t('只保存原文','Save text only'),()=>{
        save();resetPreview();
        status.textContent=replacing?t('原面板已保留。','Existing panels kept.'):t('已保存原文，未添加面板。','Text saved without adding panels.');
      },'researchKeepText');
      apply.before(retain);
      apply.textContent=replacing?t('替换并保存 '+count+' 个面板','Replace & save '+count+' panels'):t('采用并保存 '+count+' 个面板','Use & save '+count+' panels');
      status.textContent=replacing?t('将替换现有 '+plan.rows.length+' 个规划位置，请核对下方内容。','Review the '+plan.rows.length+' existing slots before replacement.'):t('建议尚未保存','Suggestions not yet saved');
      apply.onclick=async()=>{
        if(busy||!dialog.open)return;
        busy=true;
        try{
          current();
          const before=plan.rows;plan.rows=copy(proposed);touch();
          try{save();}catch(error){plan.rows=before;throw error;}
          clearProposal();redraw();
          status.textContent=t('已保存 '+count+' 个面板，证据仍需核对。',count+' panels saved. Verify their evidence.');
        }catch(error){status.textContent=error.message;}finally{busy=false;}
      };
      return adopt;
    }
    const regularSave=apply.onclick;
    function resetPreview(){
      clearProposal();apply.onclick=regularSave;
    }
    list.addEventListener('input',resetPreview);list.addEventListener('change',resetPreview);
    function readingOrder(target,rows,cards){
      target.replaceChildren();
      if(rows.length<2)return;
      const title=t('阅读顺序','Reading order'),map=el('div','','rs-order');
      map.setAttribute('role','group');map.setAttribute('aria-label',title);
      for(const [i,row] of rows.entries()){
        const panel=records.find(r=>r.id===row.panel&&!r.blank);
        const tile=button('',()=>{
          const card=cards.children[i],control=card.querySelector('select')||card;
          control.focus({preventScroll:true});control.scrollIntoView({block:'center'});
        });
        tile.append(el('strong',[(i+1)+'.',row.reference||panel?.label,ROLES[row.role][+en()]].filter(Boolean).join(' ')),
          el('span',panel?.title||t('待补材料','Unassigned')));
        if(!panel)tile.className='rs-unassigned';
        map.append(tile);
      }
      target.append(el('h3',title),map);
    }
    function redraw(scroll=false){
      resetPreview();list.replaceChildren();
      readingOrder(order,plan.rows,list);
      if(!plan.rows.length)list.append(el('p',t('可先写规划，再导入材料。缺少的数据会保留为空位。','Plan first or import material. Missing evidence stays unassigned.')));
      const labels=records.filter(r=>!r.blank);
      for(const [i,row] of plan.rows.entries()){
        const panel=records.find(r=>r.id===row.panel&&!r.blank),card=el('article','','rs-card');
        const line=el('div','','rs-flex'),tools=el('div','','rs-actions');
        line.append(el('strong',t('面板 ','Panel ')+(i+1)+(row.reference?' · '+row.reference:'')),tools);
        for(const [icon,j,tip] of [['↑',i-1,t('上移','Move up')],['↓',i+1,t('下移','Move down')]]){
          const b=button(icon,()=>{[plan.rows[i],plan.rows[j]]=[plan.rows[j],row];touch();redraw();list.children[j].scrollIntoView({block:'nearest'});});
          b.title=tip;b.setAttribute('aria-label',tip);b.disabled=!plan.rows[j];tools.append(b);
        }
        tools.append(button(t('移出规划','Unlink'),()=>{plan.rows.splice(i,1);touch();redraw();}));
        const grid=el('div','','rs-pair');
        const choices=[['',t('尚无材料','Unassigned')],...labels.filter(x=>x.id===row.panel||!plan.rows.some(y=>y.panel===x.id)).map(x=>[x.id,x.title])];
        if(row.panel&&!panel)choices.push([row.panel,t('来源已移除，请重选','Source removed, reassign')]);
        const bind=select(choices,row.panel,id=>{row.panel=id;row.revision='';redraw();});
        const check=el('input');check.type='checkbox';check.checked=bindingVerified(plan,row,panel);
        const change=()=>{row.revision='';check.checked=false;};
        const role=select(Object.keys(ROLES).map(k=>[k,ROLES[k][+en()]]),row.role,v=>{row.role=v;change();readingOrder(order,plan.rows,list);});
        grid.append(field(t('对应小图','Source panel'),bind),field(t('证据作用','Evidence role'),role));
        const area=input('',row.source,900,v=>{row.source=v;change();if(panel)refreshSource();},true);area.rows=2;
        const unit=input('',row.unit,180,v=>{row.unit=v;change();});unit.placeholder=t('如 动物，每只 5 个视野。未知时留空。','e.g. animal, 5 fields each. Leave unknowns blank.');
        card.append(line,grid,field(t('结果原句或所需材料','Result excerpt or material needed'),area),field(t('独立单位与重复结构','Independent unit & replication'),unit));
        let refreshSource;
        if(panel){
          const details=el('div','','rs-flex');
          const msg=el('label','','rs-confirm');
          const message=el('span');
          check.onchange=()=>{row.revision=check.checked&&!check.disabled?panel.revision:'';touch();};
          msg.append(check,message);
          const links=jump(panel);
          const locate=el('div','','rs-actions'),conflict=el('div','','rs-warn');
          const checks=el('div','','rs-checks');checks.setAttribute('aria-live','polite');
          refreshSource=()=>{
            const matches=sourceMatches(plan,row),wrong=unmatchedReference(plan,row,panel);
            check.disabled=panel.pending||!matches||!!wrong;
            if(check.disabled)check.checked=false;
            message.textContent=panel.pending?t('先完成数据与统计更新','Resolve pending changes'):
              wrong&&!panel.label?t('画布未显示 '+wrong+'，请补上标号或核对原句','Panel '+wrong+' has no visible label. Add it or check the excerpt.'):
              wrong?t('原文与面板编号不符，请重新关联','Panel label changed. Reassign this excerpt.'):
              !matches?t('请先解决原句差异','Resolve excerpt changes first'):t('已核对当前关联','Binding reviewed');
            locate.replaceChildren();conflict.replaceChildren();checks.replaceChildren();
            const parts=anchors(plan,row);
            const findings=excerptFindings(plan,row,records,t);
            for(const [j,a] of parts.entries()){
              const starts=a.index>=0?[a.index]:a.starts;
              for(const [k,start] of starts.slice(0,12).entries()){
                const label=t('定位原句','Find excerpt')+(parts.length>1?' '+(j+1):'')+(starts.length>1?t(' · 候选 ',' · candidate ')+(k+1):'');
                const b=button(label,()=>selectExcerpt(start,a.line));
                b.title=a.line;
                const issue=findings.find(x=>x.excerpt===j);
                if(issue){
                  const line=el('div','','rs-issue');
                  line.append(el('span',issue.reason),b);checks.append(line);
                }else locate.append(b);
              }
            }
            if(!matches){
              const ref=(row.reference||panel.label||'').toUpperCase();
              const fresh=freshExcerpts(plan,ref);
              const updated=fresh.join('\n');
              const previous=el('p',t('原记录 · ','Previous · '));
              conflict.append(previous);
              if(fresh.length){
                const current=el('p',t('当前原文 · ','Current · '));
                const old=Array.from(row.source),next=Array.from(updated);
                let left=0,right=0;
                while(left<Math.min(old.length,next.length)&&old[left]===next[left])left++;
                while(right<Math.min(old.length,next.length)-left&&old.at(-1-right)===next.at(-1-right))right++;
                for(const [node,text] of [[previous,old],[current,next]]){
                  node.append(text.slice(0,left).join(''));
                  if(left+right<text.length)node.append(el('mark',text.slice(left,text.length-right).join('')));
                  node.append(text.slice(text.length-right).join(''));
                }
                conflict.append(current);
                if(updated.length<=900&&updated!==row.source)conflict.append(button(t('采用当前原句并重新核对','Use current excerpt and recheck'),()=>{
                  row.source=updated;change();touch();redraw();list.children[i].scrollIntoView({block:'nearest'});
                }));
              }else{
                previous.append(row.source);
                conflict.append(el('p',t('未找到唯一原句，请核对图号或重新选择。','No unique match. Check the figure number or reassign the excerpt.')));
              }
            }
          };
          refreshSource();links.append(locate);
          details.append(msg,links);
          const summary=[panel.origin,panel.sheet,...panel.groups.map(g=>g.name+' × '+g.n)].filter(Boolean).join(' · ');
          const primary=[panel.method,estimateLine(panel,en())].filter(Boolean).join(' · ');
          const facts=[summary,!panel.pending&&primary&&t('主分析 · ','Primary analysis · ')+primary,!panel.pending&&panel.annotationText].filter(Boolean);
          if(facts.length)card.append(el('p',facts.join('\n')));
          if(row.revision&&!check.checked)card.append(el('p',t('面板或数据有变化，请重新核对。','Panel or data changed. Review again.'),'rs-warn'));
          card.append(conflict,checks,details);
        }
        list.append(card);
      }
      if(scroll)list.lastElementChild?.scrollIntoView({block:'nearest'});
    }
    bar.append(button(t('预览面板建议','Suggest panels'),()=>{
      resetPreview();
      if(plan.number.trim()&&!validFigure(plan.number.trim()))throw Error(t('请填写图号，如 2、ED2 或 S2。','Enter a figure number such as 2, ED2 or S2.'));
      const proposed=propose(plan.results,plan.number.trim(),records,StudioFigureCaption.references);
      if(!proposed.length)throw Error(t('没有可用的结果句，请检查图号。','No matching sentences. Check figure number.'));
      const preview=el('article','','rs-card');
      preview.append(el('strong',t('建议仅用于规划，不会创建数据或改动画布。','Proposals do not create data or change the canvas.')));
      const outline=el('div'),sources=el('div');
      for(const [i,row] of proposed.entries()){
        const excerpt=el('p',[(i+1)+'.',row.reference,proposed.length===1?ROLES[row.role][+en()]:'',row.source].filter(Boolean).join(' '));
        excerpt.tabIndex=-1;sources.append(excerpt);
        for(const issue of excerptFindings(plan,row,records,t))excerpt.append(el('span',' · '+issue.reason,'rs-warn'));
      }
      readingOrder(outline,proposed,sources);preview.append(outline,sources);
      const adopt=stageProposal(proposed);
      preview.append(button(t('先编辑建议','Edit suggestions first'),adopt,'researchUse'),
        button(t('取消','Cancel'),()=>{resetPreview();status.textContent=t('未采用建议','Suggestions dismissed');}));
      suggestion.replaceChildren(preview);
    },'researchSuggest','primary'),button(t('加入未关联小图','Add unassigned panels'),()=>{
      const left=records.filter(r=>!r.blank&&!plan.rows.some(row=>row.panel===r.id));
      if(!left.length)throw Error(t('没有待关联的小图。','No remaining panels.'));
      if(plan.rows.length+left.length>24)throw Error(t('请先关联空位，最多 24 项。','Fill empty slots first. Limit of 24.'));
      plan.rows.push(...left.map(r=>entry(r.id)));touch();redraw(true);
    },'researchBind'),button(t('增加空位','Add slot'),()=>{
      if(plan.rows.length>=24)throw Error(t('最多 24 项。','Limit of 24.'));
      plan.rows.push(entry());touch();redraw(true);
    },'researchAdd'));
    for(const e of [results,no])e.addEventListener('input',()=>{
      suggestion.replaceChildren();
      for(const r of plan.rows)if(e===no||!sourceMatches(plan,r))r.revision='';
      redraw();
    });
    redraw();
  }
  function review(){
    const items=audit(plan,records,t);
    body.append(el('p',t('以下是本地核对提示。确认科学主张、原始图像和期刊要求仍需作者判断。','Local review prompts. Verify claims, original images and journal guidance.')));
    if(typeof StudioManuscriptReferences!=='undefined')StudioManuscriptReferences.mount(body,{
      t,el,button,records,number:plan.number.trim().toUpperCase(),focus:id=>leave(()=>host.focus(id))
    });
    for(const [group,title,note] of [
      ['science',t('科学与统计','Science & statistics'),t('核实独立单位、排除规则、比较组、误差线与多重检验。','Verify independent units, exclusions, contrasts, error bars and multiplicity.')],
      ['image',t('图像与数据完整性','Image & data integrity'),t('核对原图、裁剪范围、通道处理、标定和来源授权。','Compare source images, crops, channels, calibration and permissions.')],
      ['layout',t('期刊与视觉表达','Journal & appearance'),t('运行图形质检，实测最终尺寸、字号和遮挡。','Run the figure checks for dimensions, type size and overlaps.')]]){
      const card=el('article','','rs-card'),hits=items.filter(x=>x.group===group);
      card.append(el('h3',title+' · '+hits.length),el('p',note));
      for(const finding of hits){
        const r=records.find(rec=>rec.id===finding.id);
        const line=el('div','','rs-issue'),links=jump(r);
        if(finding.excerpt!=null)links.prepend(button(t('定位原句','Find excerpt'),()=>focusExcerpt(r.id,finding.excerpt)));
        line.append(el('span',(r?r.title+' · ':'')+finding.reason),links);card.append(line);
      }
      body.append(card);
    }
    const tools=el('div','','rs-actions');
    tools.append(button(t('运行图形质检','Run figure checks'),()=>leave(host.quality),'researchQuality','primary'),
      button(t('进入返修记录','Reviewer comments'),()=>leave(()=>{if(by('qualityWorkspace').hidden)by('openQualityWorkspace').click();const box=by('figureCaption');
        if(box){box.open=true;box.scrollIntoView({block:'nearest'});}}),'researchReply'),
      button(t('下载复核提示','Save review prompts'),()=>json({schema:'figure-studio-review/1',projectId,items,panels:records.map(r=>({id:r.id,label:r.label,revision:r.revision}))},'figure-review-prompts.json')));
    body.append(tools);
  }
  const json=(x,name)=>{current();return host.download(new Blob([JSON.stringify(x,null,2)],{type:'application/json'}),name);};
  function materials(){
    const transfer=el('article','','rs-card');
    transfer.append(el('h3',t('与 Skill 交换规划','Exchange with a Skill')),
      el('p',t('含原句、分组、方法、样本量和版本标识，不含原图和原始表。导入同工程的规划后请重新核对。','Includes excerpts, group names, methods, counts and revisions. Excludes raw tables and images. Recheck imported bindings.')));
    const pick=el('input');pick.type='file';pick.accept='.json';pick.hidden=true;pick.id='researchInput';
    const options=el('div','','rs-actions');
    const planScope=el('details'),planPreview=el('p'),mixed=el('input'),notice=el('summary');mixed.type='checkbox';mixed.id='researchSharedSentences';
    const hasShared=!!plan.number.trim()&&[plan.results,...plan.rows.map(r=>r.source)].some(x=>sentences(x).some(s=>{
      const ids=figureScopes(s);return ids.length>1&&ids.includes(plan.number.trim().toUpperCase());
    }));
    const excluded=el('p','','rs-warn');
    const refresh=()=>{
      const selected=scopePlan(plan,mixed.checked);
      notice.textContent=(selected.number?t('图 ','Fig. ')+selected.number:t('未限定图号','All figures'))+' · '+selected.rows.length+t(' 项，预览将导出的原句',' entries · preview exported text');
      planPreview.textContent=selected.results;planPreview.style.whiteSpace='pre-wrap';
      const count=sentences(plan.results).length-sentences(selected.results).length;
      excluded.textContent=count>0?t('已排除其他图或跨图原句 ','Other or mixed-figure excerpts excluded · ')+count:'';
      excluded.hidden=count===0;
    };
    mixed.onchange=refresh;planScope.append(notice);
    if(hasShared){
      const label=el('label','','rs-confirm');label.append(mixed,el('span',t('同时导出与其他图共用的原句（请先核对）','Include mixed-figure excerpts after checking them')));
      planScope.append(label);planScope.open=true;
    }
    planScope.append(planPreview);transfer.append(excluded,planScope);refresh();
    options.append(button(t('导出规划','Export plan'),()=>json(exportPlan(plan,records,projectId,mixed.checked),'figure-evidence.json'),'researchExport'),
      button(t('导入规划','Import plan'),()=>{pick.value='';pick.click();},'researchImport'),pick);
    const proposed=el('div');
    pick.onchange=async()=>{
      const file=pick.files?.[0],session=epoch;if(!file)return;
      try{
        if(file.size>1000000)throw Error(t('规划文件超过 1 MB。','Plan exceeds 1 MB.'));
        const x=JSON.parse(await file.text());if(epoch!==session)return;current();
        const next=importPlan(x,records,projectId);
        proposed.replaceChildren(el('strong',next.question||t('未指定问题','Question not set')),el('p',next.results));
        for(const row of next.rows)proposed.append(el('p',[row.panel||'—',row.source,row.unit].join(' · ')));
        proposed.append(button(t('替换当前规划草稿','Replace draft'),()=>{plan=next;touch();tab=0;render();},'researchReplace'));
      }catch(e){if(epoch===session)status.textContent=e.message;}
    };
    transfer.append(options,proposed);body.append(transfer);
    const draft=el('article','','rs-card'),text=el('textarea'),flagged=[];
    text.readOnly=true;text.rows=6;text.id='researchLegend';
    text.value=records.map(r=>{
      const row=plan.rows.find(y=>y.panel===r.id);
      const desc=row?.source||t('[补充结果与来源]','[Describe result and source]');
      const method=r.pending?t('[统计待更新]','[Pending statistics]'):StudioFigureCaption.draft([{...r,label:''}],en());
      const issues=excerptFindings(plan,row,records,t);
      if(issues.length)flagged.push({panel:r.id,excerpt:issues[0].excerpt});
      const verified=bindingVerified(plan,row,r)&&!issues.length;
      return [(r.label?'('+r.label+') ':'')+desc,row?.unit,r.groups.length||r.pending?method:r.method,verified?'':t('[待核对]','[Check]')].filter(Boolean).join(' ');
    }).join('\n');
    draft.append(el('h3',t('图注草稿','Legend draft')),el('p',t('包含结果原句。请核对单位、误差线、图号和表述，避免把草稿直接作为定稿。','Check units, error bars, references and wording before reuse.')),text,
      button(t('保存图注草稿','Save legend draft'),()=>host.download(new Blob([text.value],{type:'text/plain;charset=utf-8'}),'figure-legend-draft.txt'),'researchSaveLegend'));
    if(flagged.length)text.before(button(t('核对正文数值 · '+flagged.length+' 个面板','Check Results values · '+flagged.length+' panels'),
      ()=>focusExcerpt(flagged[0].panel,flagged[0].excerpt),'researchCheckValues'));
    body.append(draft);
    const source=el('article','','rs-card');
    source.id='researchDataSection';source.tabIndex=-1;
    source.append(el('h3',t('导出源数据 · Source Data','Export source data')),
      el('p',t('仅勾选允许共享的表。包含绘图表所有单元格、标识符、组名与统计结果。Excel 还含独立单位、重复结构和所填说明。','Select only tables approved for sharing. Includes all plotted cells, identifiers, groups and statistics. Excel also includes the unit, replication and your notes.')));
    const {picked,notes,blots,blotRefs}=sourceDraft;
    const profile=base.state.submissionProfile;
    if(profile)source.append(el('p',[profile.name,profile.source,profile.checkedOn,profile.notes].filter(Boolean).join(' · ')));
    const scope=el('p');scope.id='researchScope';source.append(scope);
    function previewScope(){
      const selected=records.filter(r=>picked.has(r.id));
      scope.textContent=t('工作表预览','Worksheet preview')+' · Fig '+(plan.number||'1')+' · '+(selected.length?selected.map(r=>(r.label||r.id)+' ('+(r.table.length-1)+' × '+r.table[0].length+')').join(' / '):t('未勾选表','No tables selected'))+
        (blots.size?' · Blots ('+blots.size+')':'');
    }
    function replication(r){
      const row=plan.rows.find(y=>y.panel===r.id);
      return {text:row?.unit||'',verified:!!row?.unit&&bindingVerified(plan,row,r)};
    }
    for(const r of records.filter(x=>x.table)){
      const line=el('label','','rs-confirm'),ck=el('input');ck.type='checkbox';ck.disabled=r.pending;ck.dataset.source=r.id;
      ck.checked=picked.has(r.id);
      const note=el('input');note.maxLength=160;note.placeholder=t('测量单位或数据说明（选填，写入 Excel）','Measurement units / notes for Excel (optional)');note.hidden=!ck.checked;note.value=notes.get(r.id)||'';
      note.setAttribute('aria-label',note.placeholder);note.oninput=()=>notes.set(r.id,note.value);
      const unit=replication(r),description=el('p',t('独立单位与重复结构 · ','Independent unit and replication · ')+
        (unit.text?(unit.text+(unit.verified?'':t('（待核对）',' (review needed)'))):t('未填写，可在“结果与面板”补充','Not specified. Add in Results & panels.')));
      description.hidden=!ck.checked;
      ck.onchange=()=>{if(ck.checked)picked.add(r.id);else picked.delete(r.id);description.hidden=note.hidden=!ck.checked;previewScope();};
      line.append(ck,el('span',r.title+' · '+(r.table.length-1)+t(' 行',' rows')+' · '+r.table[0].join(' / ')+(r.pending?t(' · 待更新',' · Pending'):'')));source.append(line,description,note);
    }
    for(const r of records.filter(x=>x.wb)){
      const line=el('label','','rs-confirm'),ck=el('input'),ref=el('input');
      ck.type='checkbox';ck.disabled=r.pending;ck.dataset.blot=r.id;ck.checked=blots.has(r.id);ref.hidden=!ck.checked;ref.maxLength=200;
      ref.value=blotRefs.get(r.id)||'';ref.oninput=()=>blotRefs.set(r.id,ref.value);
      ref.placeholder=t('填写未裁剪原膜的交付编号，不写本机路径','Uncropped blot reference, not a local path');ref.setAttribute('aria-label',ref.placeholder);
      ck.onchange=()=>{ref.hidden=!ck.checked;if(ck.checked)blots.add(r.id);else blots.delete(r.id);previewScope();};
      line.append(ck,el('span',r.title+t(' · 原膜索引（不含图片）',' · blot reference only')));source.append(line,ref);
    }
    function selectedPanels(excel=false){
      current();const ids=[...picked,...(excel?blots.keys():[])];
      if(!ids.length)throw Error(t('请先勾选数据表。','Select at least one table.'));
      host.assertReady(ids);
      return records.filter(r=>picked.has(r.id)).map(r=>{
        const a=host.report(r.id)||{};
        const analysis={};for(const key of ['design','primary_test','primary_estimand','multiplicity','experimental_unit_column','group_n','group_order','pair_labels','contrast','bootstrap_order','scope'])if(a[key]!=null)analysis[key]=a[key];
        if(r.annotation)analysis.annotation=r.annotation;
        const p=base.project.panels.find(p=>p.id===r.id);
        const extra=excel?{notes:notes.get(r.id)||'',unit:p.recipe?.subject||'',replication:replication(r),measures:host.measures(p)}:{};
        return {id:r.id,label:r.label,revision:r.revision,tableKey:r.key,rows:r.table,analysis,...extra};
      });
    }
    previewScope();
    const controls=el('div','','rs-actions');
    if(records.some(x=>x.table))controls.append(button(t('下载已选数据与分析 JSON','Save selected data & analyses'),()=>json({schema:'figure-studio-source-data/1',panels:selectedPanels()},'figure-source-data.json'),'researchSources'));
    if(records.some(x=>x.table||x.wb))controls.append(button(t('导出本图 Excel 与索引','Export figure workbook'),()=>{
      const panels=selectedPanels(true),refs=records.filter(r=>blots.has(r.id)).map(r=>{
        const ref=(blotRefs.get(r.id)||'').trim();
        if(!ref||/[\\/]/.test(ref))throw Error(t('请填写原膜编号，不含路径。','Enter the blot reference without a path.'));
        return {label:r.label||r.id,ref,revision:r.revision};
      });
      return host.download(StudioDelivery.workbook(panels,plan.number,refs),'figure-source-data.xlsx');
    },'researchWorkbook','primary'));else source.append(el('p',t('当前图中没有绑定数据表。','No bound tables.')));
    const pending=records.filter(r=>r.table&&r.pending),groups=new Set();
    const canExport=records.some(r=>(r.table||r.wb)&&!r.pending);
    if(pending.length){
      const steps=el('div','','rs-actions');
      for(const r of pending){
        const draft=!!base.dataDrafts[r.id],link=draft&&base.state.panels[r.id].dataLink;
        if(link&&groups.has(link))continue;
        if(link)groups.add(link);
        const count=link?records.filter(x=>base.state.panels[x.id].dataLink===link).length:1;
        const label=draft?(count>1?t('预览并更新 '+count+' 张图','Preview and update '+count+' charts'):t('预览并更新','Preview and update')):
          t('核对统计','Review statistics');
        const step=button(label+(count===pending.length?'':' · '+r.title),()=>{
          current();
          const resume={projectId,draft:sourceDraft,revisions:new Map(records.map(x=>[x.id,x.revision]))};
          leave(()=>host.reviewData(r.id,(panel,impact)=>openSources({detail:{panel}},{...resume,impact})));
        },'',canExport?'':'primary');
        step.dataset.reviewSource=r.id;steps.append(step);
      }
      const hasDraft=pending.some(r=>base.dataDrafts[r.id]);
      source.append(el('p',hasDraft?t('确认更新后会返回这里，再勾选要导出的表。','Confirm the update to return here and select tables to export.'):
        t('请先核对过期的统计记录。','Review stale statistics before exporting.')),steps);
      controls.hidden=!canExport;
      scope.hidden=!canExport;
      if(!canExport)for(const control of controls.children)control.disabled=true;
      if(!records.some(r=>r.table&&!r.pending))controls.querySelector('#researchSources')?.setAttribute('disabled','');
    }
    source.append(controls);
    if(records.some(x=>x.table||x.wb)){
      if(canExport)source.append(el('p',t('切换上方标签会保留勾选与说明。关闭前请导出，保存规划不含本次勾选和备注。','Selections and notes persist across tabs. Export before closing. Saving the plan does not save these selections or notes.')));
      body.prepend(source);
    }else body.append(source);
  }
  const memory={};
  function share(){
    if(memory.owner!==projectId){memory.owner=projectId;memory.packet=memory.merge=null;}
    const inv={...inventory(base),...host.inventory()},card=el('article','','rs-card');
    const counters=el('div','','rs-stats');
    card.append(el('h3',t('完整工程包含的内容','Inside the full project')));
    for(const [label,n] of [
      [t('当前面板','Active panels'),inv.active],[t('非活动面板','Inactive panels'),inv.hidden],
      [t('其他视图','Other views'),inv.extraViews],[t('表格','Tables'),inv.tables],
      [t('原生图像来源','Native image sources'),inv.native],[t('其他通道图像','Other channel images'),inv.channels],
      [t('WB 记录','Blot records'),inv.blots],[t('草稿','Drafts'),inv.drafts+Number(inv.wb)],
      [t('撤销及重做记录','Undo & redo'),inv.undo+inv.redo],[t('版本','Checkpoints'),inv.checkpoints]
    ]){const chip=el('span',label,'rs-chip');chip.append(el('b',String(n)));counters.append(chip);}
    card.append(counters);
    const names=el('details');names.append(el('summary',t('查看面板名称与数据来源','Panel names and data references')));
    for(const p of base.project.panels)names.append(el('p',[base.state.order.includes(p.id)?t('当前','Active'):t('非活动','Inactive'),p.name,p.table?.source?.name,p.table?.source?.sheet].filter(Boolean).join(' · ')));
    card.append(names,el('p',t('工具栏“保存”用于完整留档，可含历史材料和规划原文。以下两种分享文件都从当前成图重新生成。','Toolbar Save retains history and may contain Results text. Both options below rebuild a fresh file from the current rendering.')));
    const out=el('div');
    async function prepare(editable,flatten=new Set()){
      current();out.replaceChildren();status.textContent=t('正在核对当前成图…','Checking current rendering…');
      const result=await sharingFile(host,editable,flatten);current();host.assertReady();
      const info=el('article','','rs-card');info.append(el('strong',result.name+' · '+Math.ceil(result.blob.size/1024)+' KB'));
      info.append(el('p',result.w+' × '+result.h+' px'+(result.reduced?t(' · 已按分享上限等比缩小，原工程和投稿导出尺寸不变。',' · Reduced for sharing. Project and submission export sizes are unchanged.') : '')));
      const preview=el('img','','rs-proof');preview.alt=t('当前成图预览','Current figure preview');preview.width=result.w;preview.height=result.h;preview.src=result.preview;info.append(preview);
      if(result.labels){
        info.append(el('p',t('可编辑文字对象 ','Editable text objects ')+result.labels.length+t(' · 未保留为文字 ',' · flattened or omitted ')+result.omitted.length));
        if(result.omitted.length){
          const list=el('details');list.id='omittedText';list.append(el('summary',t('查看已排除的文字（仅本机）','Show excluded text locally')),el('p',result.omitted.join(' · ')));info.append(list);
        }
        const choose=el('details');choose.append(el('summary',t('选择需要固定到背景的文字','Choose labels to flatten')));
        const next=new Set(flatten);
        result.labels.forEach((label,i)=>{
          const line=el('label','','rs-confirm'),ck=el('input');ck.type='checkbox';
          ck.onchange=()=>{
            if(ck.checked)next.add(result.retained[i]);else next.delete(result.retained[i]);
            ok.checked=false;ok.disabled=download.disabled=true;
            status.textContent=t('固定文字已调整。请重新生成并比对画面后再确认。','Text selection changed. Rebuild and compare before confirming.');
          };
          line.append(ck,el('span',label));choose.append(line);
        });
        choose.append(el('p',t('固定后仍能看见这些字。敏感内容请先回原图删除。','Flattened labels remain visible. Remove sensitive material at source.')),
          button(t('重新生成并比对画面','Rebuild and compare pixels'),()=>prepare(true,next),'recheckShare'));
        info.append(choose);
        const area=el('textarea');area.setAttribute('aria-label',t('副本中的文字','Text in the copy'));area.readOnly=true;area.rows=4;area.value=result.labels.join('\n');info.append(area);
      }
      const consent=el('label','','rs-confirm'),ok=el('input');ok.type='checkbox';ok.id='researchConsent';
      consent.append(ok,el('span',t('已核对画面及文字，允许交付','I checked the figure and text for sharing')));
      const download=button(t('保存分享文件','Save sharing file'),async()=>{
        current();host.assertReady();if(ok.checked&&!ok.disabled)await host.download(result.blob,result.name);
      },'researchDownload','primary');download.disabled=true;ok.onchange=()=>download.disabled=ok.disabled||!ok.checked;
      info.append(consent,download);out.append(info);status.textContent='';body.scrollTop=body.scrollHeight;
    }
    const controls=el('div','','rs-actions');
    controls.append(button(t('只读 PNG','View-only PNG'),()=>prepare(false),'researchPng'),
      button(t('文字可编辑副本','Editable text copy'),()=>prepare(true),'researchCopy'));
    body.append(card,el('p',t('不附源表、图像原文件、原工程历史和规划。副本仅有一个面板，保留可提取的文字，其他内容合为背景，不能回编原通道或重算。请核对可见姓名及编号。','No raw source files, tables, history or plan. The copy preserves supported text on a single rendered background. No recalculation or channel editing. Check visible names and IDs.')),controls,out);
    StudioDelivery.comments({box:body,records,projectId,t,el,button,save:json,locate:id=>leave(()=>host.focus(id)),current,readPreview:()=>sharingFile(host,false),status,memory});
  }
  for(const [id,index] of [['researchOpen',0],['researchStart',0],['shareOpen',3]])if(by(id))by(id).onclick=()=>open(index);
  function focusExcerpt(panel,excerpt){
    const index=plan?.rows.findIndex(row=>row.panel===panel);
    if(!(index>=0))return;
    if(tab!==0){tab=0;render();}
    const card=body.querySelectorAll('.rs-list article')[index];
    const target=excerpt!=null&&anchors(plan,plan.rows[index])[excerpt];
    if(target&&target.index>=0){selectExcerpt(target.index,target.line);return;}
    const field=card?.querySelector('textarea');
    field?.focus({preventScroll:true});field?.scrollIntoView({block:'center'});
  }
  by('researchOpen')?.addEventListener('studio-review-excerpt',async event=>{
    if(dialog.open)return;
    await open(0);if(dialog.open)focusExcerpt(event.detail.panel);
  });
  const openSources=async (event,resume=null)=>{
    if(dialog.open)return;
    await open(2,resume);
    const section=by('researchDataSection');if(!section)return;
    if(resume?.impact&&resume.projectId===projectId){
      const impact=resume.impact,notice=el('div','','rs-actions');
      notice.append(el('span',impact.text),button(t('核对正文','Review Results'),()=>focusExcerpt(impact.ids[0])),
        button(t('查看图注','Review legend'),()=>{by('researchLegend')?.focus();}));
      section.querySelector('h3').after(notice);
    }
    const boxes=[...section.querySelectorAll('input[data-source],input[data-blot]')];
    const selected=boxes.find(x=>!x.disabled&&event.detail?.panel===(x.dataset.source||x.dataset.blot))||boxes.find(x=>!x.disabled);
    const target=selected||section.querySelector('[data-review-source]')||section;
    target.focus({preventScroll:true});
    target.scrollIntoView({block:'nearest'});
  };
  by('researchOpen')?.addEventListener('studio-materials',openSources);
  doc.addEventListener('studio:open-source-data',openSources);
  by('shareOpen')?.addEventListener('studio-comments',async()=>{await open(3);const box=by('researchNewNotes')?.closest('details');if(box){box.open=true;box.scrollIntoView({block:'nearest'});}});
}
return {PLAN,EXCHANGE,validate,propose,entry,anchors,updateImpact,bindingVerified,excerptFindings,freshExcerpts,scopePlan,audit,inventory,importPlan,exportPlan,sharingFile,mount};
});
