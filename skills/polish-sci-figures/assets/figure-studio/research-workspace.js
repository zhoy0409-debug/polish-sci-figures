/* Manuscript planning is local. A proposal never changes data, captions or artwork. */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.StudioResearch=api;
})(globalThis,function(){
'use strict';
const PLAN='figure-studio-research/1',EXCHANGE='figure-studio-evidence/1';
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
function propose(text,number,records,refs){
  const out=[],known=new Map();
  for(const s of text.split(/\r?\n|(?<=[。！？!?])|(?<=\.)\s+(?!\d)/u)){
    const source=s.trim();if(!source)continue;
    const scope=[...source.matchAll(/(?:\bfig(?:ure)?s?\.?|图)\s*([sS]?\d+)/gi)].map(m=>m[1].toUpperCase());
    if(number&&scope.length&&!scope.includes(number.toUpperCase()))continue;
    const ambiguous=new Set(scope).size>1;
    const labels=ambiguous?[]:refs(source,number.toUpperCase());
    const add=(panel,ref)=>{if(out.length>=24||source.length>900)throw Error('请按图拆分长段落 / Split the results by figure or sentence');
      const row=entry(panel,source,suggest(source),ref);out.push(row);return row;};
    if(!labels.length){add('','');continue;}
    for(const ref of labels){
      const hits=records.filter(r=>r.label&&r.label.toUpperCase()===ref&&!r.blank);
      const key=(scope[0]||number)+'/'+ref;
      if(known.has(key)){
        const r=known.get(key);if((r.source+' '+source).length>900)throw Error('引用过长 / Reference too long');
        r.source+=' '+source;continue;
      }
      const panel=hits.length===1&&(!scope.length||number&&scope[0]===number.toUpperCase())?hits[0].id:'';
      known.set(key,add(out.some(r=>r.panel===panel)?'':panel,ref));
    }
  }
  return out;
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
    if(row.source&&plan.results&&!plan.results.includes(row.source))
      push('science',r.id,t('原句与当前结果段不完全相符，请对照。','Compare this excerpt with the updated Results.'));
    if(row.reference&&row.reference!==r.label.toUpperCase())push('science',r.id,t('原文图号与当前面板不符，原为 ','Panel reference has changed from ')+row.reference);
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
function exportPlan(plan,records,projectId){
  return {schema:EXCHANGE,projectId,plan:validate(copy(plan)),
    panels:records.map(({id,label,revision,groups,method,pending})=>({id,label,revision,groups,method,pending}))};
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
async function sharingFile(host,editable){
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
      if(isText){labels.push(target.textContent);n.remove();}
    }
    for(const c of [...back.children])walk(c,root);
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
    return {...size,blob:await host.serialize({project,state,checkpoints:[],dataDrafts:{}}),name:'figure-copy.json',labels,preview:proof.toDataURL('image/png')};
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
  let plan,base,identity,records,tab,dirty=false,busy=false,epoch=0,projectId;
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
  dialog.onclose=()=>{epoch++;body.replaceChildren();records=base=identity=plan=null;};
  const headings=()=>[t('结果与面板','Results & panels'),t('三项复核','Review'),t('投稿材料','Materials'),t('分享副本','Share')];
  async function open(start){
    if(dialog.open)return;
    by('projectMenu').open=false;
    const session=++epoch;dirty=false;busy=true;tab=start;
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
      validate(plan);status.textContent='';render();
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

  function planning(){
    const intro=el('div','','rs-grid');
    const no=input('researchNumber',plan.number,12,v=>plan.number=v);no.autocomplete="off";no.placeholder='2 / S1';
    const question=input('researchQuestion',plan.question,500,v=>{plan.question=v;for(const row of plan.rows)row.revision='';redraw();});question.placeholder=t('这张图要回答哪个问题？','Which question does this figure address?');
    intro.append(field(t('图号','Figure'),no),field(t('科学问题','Question'),question));
    const results=input('researchResults',plan.results,18000,v=>plan.results=v,true);results.rows=4;
    results.placeholder=t('粘贴结果段。建议每行一个结果，可带图号，如 Fig. 2A。','Paste Results, one finding per line if possible. Include references such as Fig. 2A.');
    const bar=el('div','','rs-actions'),suggestion=el('div'),list=el('div','','rs-list');
    body.append(intro,field(t('结果原文 · 随完整工程保存','Results text · stored in the full project'),results),bar,suggestion,list);
    function redraw(scroll=false){
      list.replaceChildren();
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
        const check=el('input');check.type='checkbox';check.checked=!!panel&&panel.revision===row.revision;
        const change=()=>{row.revision='';check.checked=false;};
        const role=select(Object.keys(ROLES).map(k=>[k,ROLES[k][+en()]]),row.role,v=>{row.role=v;change();});
        grid.append(field(t('对应小图','Source panel'),bind),field(t('证据作用','Evidence role'),role));
        const area=input('',row.source,900,v=>{row.source=v;change();},true);area.rows=2;
        const unit=input('',row.unit,180,v=>{row.unit=v;change();});unit.placeholder=t('如 动物，每只 5 个视野。未知时留空。','e.g. animal, 5 fields each. Leave unknowns blank.');
        card.append(line,grid,field(t('结果原句或所需材料','Result excerpt or material needed'),area),field(t('独立单位与重复结构','Independent unit & replication'),unit));
        if(panel){
          const details=el('div','','rs-flex');
          const msg=el('label','','rs-confirm');
          check.disabled=panel.pending;
          check.onchange=()=>{row.revision=check.checked?panel.revision:'';touch();};
          msg.append(check,el('span',panel.pending?t('先完成数据与统计更新','Resolve pending changes'):t('已核对当前关联','Binding reviewed')));
          const links=jump(panel);
          if(row.source)links.append(button(t('定位原句','Find excerpt'),()=>{
            const start=results.value.indexOf(row.source);
            if(start<0||!row.source)throw Error(t('找不到完整原句，请核对修改。','Excerpt changed. Check the source.'));
            results.focus();results.setSelectionRange(start,start+row.source.length);
          }));
          details.append(msg,links);
          const summary=[panel.origin,panel.sheet,panel.method,...panel.groups.map(g=>g.name+' × '+g.n)].filter(Boolean).join(' · ');
          if(summary)card.append(el('p',summary));
          if(row.revision&&!check.checked)card.append(el('p',t('面板或数据有变化，请重新核对。','Panel or data changed. Review again.'),'rs-warn'));
          card.append(details);
        }
        list.append(card);
      }
      if(scroll)list.lastElementChild?.scrollIntoView({block:'nearest'});
    }
    bar.append(button(t('预览面板建议','Suggest panels'),()=>{
      const proposed=propose(plan.results,plan.number.trim(),records,StudioFigureCaption.references);
      if(!proposed.length)throw Error(t('没有可用的结果句，请检查图号。','No matching sentences. Check figure number.'));
      const preview=el('article','','rs-card');
      preview.append(el('strong',t('建议仅用于规划，不会创建数据或改动画布。','Proposals do not create data or change the canvas.')));
      for(const row of proposed)preview.append(el('p',[(row.reference||'—'),ROLES[row.role][+en()],records.find(r=>r.id===row.panel)?.title||t('待补','Unassigned'),row.source].join(' · ')));
      preview.append(button(t('用建议替换下方规划','Replace plan below'),()=>{plan.rows=proposed;touch();redraw();suggestion.replaceChildren();},'researchUse'),
        button(t('取消','Cancel'),()=>suggestion.replaceChildren()));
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
    for(const e of [results,no])e.addEventListener('input',()=>{suggestion.replaceChildren();for(const r of plan.rows)r.revision='';redraw();});
    redraw();
  }
  function review(){
    const items=audit(plan,records,t);
    body.append(el('p',t('以下是本地核对提示。确认科学主张、原始图像和期刊要求仍需作者判断。','Local review prompts. Verify claims, original images and journal guidance.')));
    for(const [group,title,note] of [
      ['science',t('科学与统计','Science & statistics'),t('核实独立单位、排除规则、比较组、误差线与多重检验。','Verify independent units, exclusions, contrasts, error bars and multiplicity.')],
      ['image',t('图像与数据完整性','Image & data integrity'),t('核对原图、裁剪范围、通道处理、标定和来源授权。','Compare source images, crops, channels, calibration and permissions.')],
      ['layout',t('期刊与视觉表达','Journal & appearance'),t('运行图形质检，实测最终尺寸、字号和遮挡。','Run the figure checks for dimensions, type size and overlaps.')]]){
      const card=el('article','','rs-card'),hits=items.filter(x=>x.group===group);
      card.append(el('h3',title+' · '+hits.length),el('p',note));
      for(const finding of hits){
        const r=records.find(rec=>rec.id===finding.id);
        const line=el('div','','rs-issue');line.append(el('span',(r?r.title+' · ':'')+finding.reason),jump(r));card.append(line);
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
    options.append(button(t('导出规划','Export plan'),()=>json(exportPlan(plan,records,projectId),'figure-evidence.json'),'researchExport'),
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
    const draft=el('article','','rs-card'),text=el('textarea');
    text.readOnly=true;text.rows=6;text.id='researchLegend';
    text.value=records.map(r=>{
      const row=plan.rows.find(y=>y.panel===r.id);
      const desc=row?.source||t('[补充结果与来源]','[Describe result and source]');
      const method=r.pending?t('[统计待更新]','[Pending statistics]'):StudioFigureCaption.draft([{...r,label:''}],en());
      const verified=row&&row.revision===r.revision&&!r.pending;
      return [(r.label?'('+r.label+') ':'')+desc,row?.unit,r.groups.length||r.pending?method:r.method,verified?'':t('[待核对]','[Check]')].filter(Boolean).join(' ');
    }).join('\n');
    draft.append(el('h3',t('图注草稿','Legend draft')),el('p',t('包含结果原句。请核对单位、误差线、图号和表述，避免把草稿直接作为定稿。','Check units, error bars, references and wording before reuse.')),text,
      button(t('保存图注草稿','Save legend draft'),()=>host.download(new Blob([text.value],{type:'text/plain;charset=utf-8'}),'figure-legend-draft.txt'),'researchSaveLegend'));
    body.append(draft);
    const source=el('article','','rs-card');
    source.append(el('h3','Source Data'),el('p',t('仅选择要交付的表。文件包含所选面板当前绘图表的全部单元格、组名与统计结果，可能含标识符。请先核对共享授权。','Select tables explicitly. All plotted table cells, including identifiers, groups and results for the chosen panels are included. Check permission first.')));
    const picked=new Set();
    for(const r of records.filter(x=>x.table)){
      const line=el('label','','rs-confirm'),ck=el('input');ck.type='checkbox';ck.disabled=r.pending;ck.dataset.source=r.id;
      ck.onchange=()=>ck.checked?picked.add(r.id):picked.delete(r.id);
      line.append(ck,el('span',r.title+' · '+(r.table.length-1)+t(' 行',' rows')+' · '+r.table[0].join(' / ')+(r.pending?t(' · 待更新',' · Pending'):'')));source.append(line);
    }
    if(records.some(x=>x.table))source.append(button(t('下载已选数据与分析 JSON','Save selected data & analyses'),()=>{
      current();host.assertReady();if(!picked.size)throw Error(t('请先勾选数据表。','Select at least one table.'));
      const panels=records.filter(r=>picked.has(r.id)).map(r=>{
        const a=host.report(r.id)||{};
        const analysis={};for(const key of ['design','primary_test','primary_estimand','multiplicity','experimental_unit_column','group_n','group_order','scope'])if(a[key]!=null)analysis[key]=a[key];
        return {id:r.id,label:r.label,revision:r.revision,tableKey:r.key,rows:r.table,analysis};
      });
      return json({schema:'figure-studio-source-data/1',panels},'figure-source-data.json');
    },'researchSources'));else source.append(el('p',t('当前图中没有绑定数据表。','No bound tables.')));
    body.append(source);
  }
  function share(){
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
    async function prepare(editable){
      current();out.replaceChildren();status.textContent=t('正在核对当前成图…','Checking current rendering…');
      const result=await sharingFile(host,editable);current();host.assertReady();
      const info=el('article','','rs-card');info.append(el('strong',result.name+' · '+Math.ceil(result.blob.size/1024)+' KB'));
      info.append(el('p',result.w+' × '+result.h+' px'+(result.reduced?t(' · 已按分享上限等比缩小，原工程和投稿导出尺寸不变。',' · Reduced for sharing. Project and submission export sizes are unchanged.') : '')));
      const preview=el('img','','rs-proof');preview.alt=t('当前成图预览','Current figure preview');preview.width=result.w;preview.height=result.h;preview.src=result.preview;info.append(preview);
      if(result.labels){
        info.append(el('p',t('可编辑文字对象 ','Editable text objects ')+result.labels.length+t('。请核对以下所有文字，移出画面的文字也可能保留。',' . Check the full list, including any off-canvas text.')));
        const area=el('textarea');area.setAttribute('aria-label',t('副本中的文字','Text in the copy'));area.readOnly=true;area.rows=4;area.value=result.labels.join('\n');info.append(area);
      }
      const consent=el('label','','rs-confirm'),ok=el('input');ok.type='checkbox';ok.id='researchConsent';
      consent.append(ok,el('span',t('已核对画面及文字，允许交付','I checked the figure and text for sharing')));
      const download=button(t('保存分享文件','Save sharing file'),async()=>{
        current();host.assertReady();if(ok.checked)await host.download(result.blob,result.name);
      },'researchDownload','primary');download.disabled=true;ok.onchange=()=>download.disabled=!ok.checked;
      info.append(consent,download);out.append(info);status.textContent='';body.scrollTop=body.scrollHeight;
    }
    const controls=el('div','','rs-actions');
    controls.append(button(t('只读 PNG','View-only PNG'),()=>prepare(false),'researchPng'),
      button(t('文字可编辑副本','Editable text copy'),()=>prepare(true),'researchCopy'));
    body.append(card,el('p',t('不附源表、图像原文件、原工程历史和规划。副本仅有一个面板，保留可提取的文字，其他内容合为背景，不能回编原通道或重算。请核对可见姓名及编号。','No raw source files, tables, history or plan. The copy preserves supported text on a single rendered background. No recalculation or channel editing. Check visible names and IDs.')),controls,out);
  }
  for(const [id,index] of [['researchOpen',0],['researchStart',0],['shareOpen',3]])if(by(id))by(id).onclick=()=>open(index);
}
return {PLAN,EXCHANGE,validate,propose,entry,audit,inventory,importPlan,exportPlan,sharingFile,mount};
});
