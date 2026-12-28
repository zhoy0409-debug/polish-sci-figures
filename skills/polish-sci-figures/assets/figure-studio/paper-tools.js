/* Local-only manuscript tools. No project bytes are kept in layout presets. */
const StudioPaperTools=(()=>{
  'use strict';
  const catalog=[
    ['wb','Western blot 与定量','Western blot + quantification',3,['条带|Blot','定量|Quantification'],[2,1]],
    ['if','多通道免疫荧光与定量','Immunofluorescence + quantification',5,['核染|Nuclei','通道 1|Channel 1','通道 2|Channel 2','合并|Merge','定量|Quantification']],
    ['tissue','HE、IHC 与定量','H&E, IHC + quantification',4,['HE 全景|H&E overview','局部|Detail','IHC','阳性面积|Positive area']],
    ['flow','流式门控与统计','Flow cytometry',4,['门控|Gating','对照|Control','处理|Treatment','统计|Statistics']],
    ['seq','测序与差异分析','Sequencing',3,['样本质控|Sample QC','PCA','火山图|Volcano','热图|Heat map','富集分析|Enrichment'],[1,1,1,1,2]],
    ['survival','生存曲线与森林图','Survival + forest plot',3,['生存曲线|Survival','森林图|Forest plot'],[1,2]],
    ['animal','动物实验与终点','Animal study',3,['实验时间线|Timeline','表型|Phenotype','时间曲线|Time course','终点|Endpoint'],[3,1,1,1]],
    ['path','配对病理图','Paired pathology',2,['全景|Overview','高倍视野|Detail']]
  ].map(([id,zh,en,cols,roles,widths])=>({id,zh,en,cols,roles,widths}));
  const copy=value=>JSON.parse(JSON.stringify(value));
  function slots(spec,count){
    if(!Number.isInteger(count)||count<1||count>24||!Number.isInteger(spec.cols)||spec.cols<1||spec.cols>6||!Array.isArray(spec.roles)||!spec.roles.length)throw Error('Invalid layout');
    if(spec.cells){
      const used=new Set();
      if(!Number.isInteger(spec.rows)||spec.rows<1||spec.rows>24||!Array.isArray(spec.cells)||count!==spec.cells.length||spec.roles.length!==count)throw Error('Invalid saved grid');
      const items=spec.cells.map(({row,col,rs,cs},i)=>{
        if(![row,col,rs,cs].every(Number.isInteger)||row<0||col<0||rs<1||cs<1||row+rs>spec.rows||col+cs>spec.cols)throw Error('Invalid saved position');
        for(let y=row;y<row+rs;y++)for(let x=col;x<col+cs;x++){
          const key=y*spec.cols+x;
          if(used.has(key))throw Error('Overlapping saved positions');
          used.add(key);
        }
        return {role:spec.roles[i],cycle:1,place:{row,col,rs,cs}};
      });
      return {items,rows:spec.rows};
    }
    let col=0,row=0;
    const items=Array.from({length:count},(_,i)=>{
      const k=i%spec.roles.length,cs=spec.widths?.[k]??1;
      if(!Number.isInteger(cs)||cs<1||cs>spec.cols)throw Error('Invalid span');
      if(col+cs>spec.cols){col=0;row++;}
      const item={role:spec.roles[k],cycle:Math.floor(i/spec.roles.length)+1,place:{row,col,cs,rs:1}};
      col+=cs;
      return item;
    });
    return {items,rows:row+1};
  }
  function layout(base,spec,order){
    const filled=order.filter(id=>id!==null);
    if(new Set(filled).size!==base.order.length||filled.length!==base.order.length||base.order.some(id=>!filled.includes(id)))throw Error('Panel mismatch');
    const {items,rows}=slots(spec,order.length),next=copy(base);
    next.order=filled;next.columns=spec.cols;
    next.grid={rows,places:Object.fromEntries(order.map((id,i)=>[id,items[i].place]).filter(([id])=>id!==null))};
    if(spec.cells){
      if(Number.isFinite(spec.gap)){
        next.gap=spec.gap;
        for(const k of ['gapX','gapY'])if(Number.isFinite(spec[k]))next[k]=spec[k];else delete next[k];
      }
      if(spec.tracks){
        for(const [key,n]of [['widths',spec.cols],['heights',rows]]){
          const values=spec.tracks[key];
          if(!Array.isArray(values)||values.length!==n||!values.every(v=>Number.isFinite(v)&&v>=72&&v<=14400))throw Error('Invalid grid dimensions');
          next.grid[key]=values.slice();
        }
        next.grid.manualTracks=true;
      }
      order.forEach((id,i)=>{
        if(id===null)return;
        const anchor=spec.anchors?.[i],label=next.panels[id].label;
        if(label&&!label.locked&&anchor&&[anchor.x,anchor.y].every(Number.isFinite)){
          label.x=anchor.x;label.y=anchor.y;
        }
      });
    }
    if(spec.typeStyle)next.typography=labLayout(spec).typeStyle;
    for(const id of filled)delete next.panels[id].frameOffset;
    return next;
  }
  // Save only whitelisted layout values. Panel IDs, images, statistics,
  // annotations, data and calibration never enter a reusable layout.
  // Only portable layout metadata crosses the lab-template boundary.
  function labLayout(input){
    const fail=()=>{throw Error('实验室模板无效 / Invalid lab template');};
    if(!input||typeof input.zh!=='string'||!input.zh.trim()||input.zh.length>48||
      !Array.isArray(input.roles)||input.roles.length>24||!input.roles.every(s=>typeof s==='string'&&s.length<=90)||!Array.isArray(input.cells))fail();
    const {items}=slots(input,input.roles.length);
    const spec={id:'custom-'+Date.now(),zh:input.zh,en:input.zh,roles:input.roles.slice(),rows:input.rows,cols:input.cols,cells:items.map(m=>m.place)};
    for(const k of ['gap','gapX','gapY'])if(input[k]!=null){
      if(!Number.isFinite(input[k])||input[k]<0||input[k]>100)fail();
      spec[k]=input[k];
    }
    if(input.tracks){
      spec.tracks={};
      for(const [key,n] of [['widths',spec.cols],['heights',spec.rows]]){
        const v=input.tracks[key];
        if(!Array.isArray(v)||v.length!==n||!v.every(x=>Number.isFinite(x)&&x>=72&&x<=14400))fail();
        spec.tracks[key]=v.slice();
      }
    }
    if(input.typeStyle){
      const {font,size}=input.typeStyle;
      if(typeof font!=='string'||!/^[\w\u3400-\u9fff ,.'"-]{1,100}$/.test(font)||!Number.isFinite(size)||size<2||size>96)fail();
      spec.typeStyle={font,size};
    }
    if(input.labNote){
      if(typeof input.labNote!=='string'||input.labNote.length>300)fail();
      spec.labNote=input.labNote;
    }
    return spec;
  }
  function template(base,title,names=[],anchors=false){
    const cols=base.columns;
    const visual=base.order.map((id,i)=>({id,p:base.grid?.places?.[id]||{row:Math.floor(i/cols),col:i%cols,rs:1,cs:1}}))
      .sort((a,b)=>a.p.row-b.p.row||a.p.col-b.p.col);
    const entry={id:'custom-'+Date.now(),zh:title,en:title,cols,
      rows:base.grid?.rows||Math.ceil(visual.length/cols),gap:base.gap,gapX:base.gapX,gapY:base.gapY,
      roles:visual.map((_,i)=>names[i]?.replaceAll('|',' ').trim().slice(0,40)||'位置 '+(i+1)+'|Slot '+(i+1)),
      cells:visual.map(({p:{row,col,rs,cs}})=>({row,col,rs,cs}))};
    if(base.grid?.manualTracks)entry.tracks={widths:base.grid.widths.slice(),heights:base.grid.heights.slice()};
    if(anchors)entry.anchors=visual.map(({id})=>{
      const label=base.panels[id]?.label;return label?{x:label.x,y:label.y}:null;
    });
    slots(entry,visual.length);
    return entry;
  }
  const colours={'蓝':'#2563eb','红':'#dc2626','绿':'#15803d','紫':'#7e22ce','橙':'#ea580c','黑':'#000000',blue:'#2563eb',red:'#dc2626',green:'#15803d',purple:'#7e22ce',orange:'#ea580c',black:'#000000'};
  const corners={'左上':'tl','右上':'tr','左下':'bl','右下':'br','top left':'tl','top right':'tr','bottom left':'bl','bottom right':'br'};
  function parse(input){
    const result={colors:[],unknown:[],exclude:[],tokens:[]};
    function add(k,v,piece){if(k in result)result.unknown.push(piece);else result[k]=v;}
    for(const piece of input.split(/[，,。；;\n]+/).map(s=>s.trim()).filter(Boolean)){
      const raw=piece.replace(/^(?:全图|统一|全部|请|把|将|所有小图|整图|全部小图|\s)+/,'').trim();
      let m;
      if((m=raw.match(/^(?:(?:字体|font)\s*(?:改成|设为|改为|用|为|=)?\s*)?(Arial|Helvetica|Times New Roman|Verdana|Calibri|宋体|微软雅黑)$/i)))add('font',m[1],piece);
      else if((m=raw.match(/^(?:字号|font size|size)\s*(?:改成|设为|改为|为|=)?\s*(\d{1,2}(?:\.\d+)?)\s*(?:pt|磅)?$/i))&&+m[1]>=3&&+m[1]<=72)add('size',+m[1],piece);
      else if((m=raw.match(/^(?:排成|排为|布局|grid)?\s*(\d{1,2})\s*(?:行|x|×)\s*(\d)\s*列?$/i))&&+m[1]>=1&&+m[1]<=24&&+m[2]>=1&&+m[2]<=6)add('grid',[+m[1],+m[2]],piece);
      else if((m=raw.match(/^(?:间距|图间距|gap)\s*(?:设为|改为|=)?\s*(\d{1,3}(?:\.\d+)?)\s*(?:pt|磅)?$/i))&&+m[1]<=100)add('gap',+m[1],piece);
      else if((m=raw.match(/^(?:比例尺|scale bar)\s*(?:移到|放在|放到|到|=)?\s*(左上|右上|左下|右下|top left|top right|bottom left|bottom right)角?$/i)))add('corner',corners[m[1].toLowerCase()],piece);
      else if(/^(?:误差棒加粗|加粗误差棒|thicker error bars)$/i.test(raw))add('thick',true,piece);
      else if((m=raw.match(/^(?:保护|跳过|排除|exclude|protect)\s*(?:面板|小图)?\s*([a-z](?:(?:\s*(?:和|、|与|&|and)\s*|\s+)[a-z])*)\s*(?:面板|小图)?$/i))||
              (m=raw.match(/^([a-z](?:\s*(?:和|、|与|&|and)\s*[a-z])*)\s*(?:面板|小图)?(?:不要改动?|不要改变|不变|不改)$/i))){
        result.exclude.push(...m[1].toUpperCase().split(/(?:和|、|与|&|AND|\s)+/).filter(Boolean));
      }else if((m=raw.match(/^(.{1,80}?)\s*(?:设为|改成|改为|用|=|:|：|\s)\s*(#[0-9a-f]{6}|[蓝红绿紫橙黑]色?|red|blue|green|purple|orange|black)$/i))){
        const name=m[1].trim(),token=m[2].toLowerCase().replace(/色$/,'');
        if(!name||result.colors.some(([g])=>g===name))result.unknown.push(piece);
        else result.colors.push([name,colours[token]||token]);
      }else{result.unknown.push(piece);continue;}
      result.tokens.push(piece);
    }
    return result;
  }
  // Compare only unambiguous modes at final physical size. No document text,
  // sample identifiers or drawing content is needed in this fingerprint.
  function typography(items){
    const mode=(list,digits)=>{
      const counts=new Map();
      for(let v of list){
        if(digits!==undefined){
          if(!Number.isFinite(v)||v<=0)continue;
          v=Number(v.toFixed(digits));
        }else if(!v)continue;
        counts.set(v,(counts.get(v)||0)+1);
      }
      const sorted=[...counts].sort((a,b)=>b[1]-a[1]);
      return sorted[0]?.[1]>=2&&sorted[0][1]>(sorted[1]?.[1]||0)?sorted[0][0]:null;
    };
    const text=items.filter(i=>i.kind==='text'&&!i.clipped);
    return {family:mode(text.map(i=>i.family)),sizePt:mode(text.map(i=>i.sizePt),1),strokePt:mode(items.filter(i=>i.kind==='line').map(i=>i.strokePt),2)};
  }
  function compare(records){
    const groups=new Map(),seen=new Map(),mismatches=[],styles=new Map();
    for(const {label,colors,images,typography:style}of records){
      if(style)for(const [key,limit] of [['family',0],['sizePt',.25],['strokePt',.05]]){
        const value=style[key];if(value==null)continue;
        const first=styles.get(key);
        if(!first)styles.set(key,{label,value});
        else if(first.label!==label&&(key==='family'?String(first.value).toLowerCase()!==String(value).toLowerCase():Math.abs(first.value-value)>limit+1e-6))
          mismatches.push({kind:'style',name:key,a:first.label,b:label,from:first.value,to:value});
      }
      for(const [name,colour,panel]of colors){
        const prev=groups.get(name),here=label+' '+panel;
        if(prev&&prev.label!==label&&prev.colour!==colour)mismatches.push({kind:'colour',name,a:prev.here,b:here,from:prev.colour,to:colour});
        if(!prev)groups.set(name,{label,here,colour});
      }
      for(const [key,panel]of images){
        const prior=seen.get(key);
        if(prior&&prior.label!==label)mismatches.push({kind:'image',a:prior.here,b:label+' '+panel});
        if(!prior)seen.set(key,{label,here:label+' '+panel});
      }
    }
    return mismatches;
  }
  function collectionSummary(rows){
    const totals={checked:0,notChecked:0,automatic:0,blocking:0,profile:0,
      manual:{total:0,pending:0,confirmed:0},files:{verified:0,failed:0,unchecked:0}};
    for(const row of rows){
      const r=row.review;
      if(!r){totals.notChecked++;totals.files.unchecked++;continue;}
      totals.checked++;totals.files[r.file]++;
      for(const k of ['automatic','blocking','profile'])totals[k]+=r[k];
      for(const k of ['total','pending','confirmed'])totals.manual[k]+=r.manual[k];
    }
    return totals;
  }
  function mount(doc,host){
    const t=(zh,en)=>host.en()?en:zh;
    const el=(tag,text='',cls='')=>{const node=doc.createElement(tag);if(cls)node.className=cls;node.textContent=text;return node;};
    // Keep the original findings in the report. Group only the on-screen list.
    function renderFindings(details,quality,labels,locate){
      const groups=new Map();
      for(const issue of quality.issues){
        const panel=issue.target?.panel||'',key=JSON.stringify([panel,issue.code,issue.severity]);
        if(!groups.has(key))groups.set(key,{panel,code:issue.code,warning:issue.severity==='warning',rows:[]});
        groups.get(key).rows.push(issue);
      }
      if(quality.summary.issues>quality.issues.length){
        details.append(el('p',t('仅列出前 ','Showing the first ')+quality.issues.length+t(' 项，请修正后复查。',' findings. Correct and review again.')));
      }
      const ordered=[...groups.values()].sort((a,b)=>Number(b.warning)-Number(a.warning));
      for(const {panel,code,warning,rows} of ordered){
        const place=panel?(labels.get(panel)||panel):t('整图','Figure');
        const title=t(...(host.issueLabels[code]||[code,code]));
        const group=el('details','','paper-finding-group');
        group.dataset.issueKey=JSON.stringify([panel,code,warning]);
        const heading=el('summary',(warning?t('警告 · ','Warning · '):'')+place+' · '+title+' × '+rows.length);
        group.append(heading);
        // Large figures can have thousands of findings. Defer the detail list until opened.
        group.ontoggle=()=>{
          if(!group.open||group.childElementCount>1)return;
          const list=el('ol');
          for(const issue of rows){
            const row=el('li',host.issueMessage(issue,t));
            if(locate&&issue.target){
              const jump=button(t('定位编辑','Locate & edit'),()=>locate(issue.target));
              jump.dataset.locate=issue.code;row.append(jump);
              if((issue.code==='small-text'&&issue.target.key||
                  issue.code==='notation'&&issue.plain&&(issue.target.key||issue.target.annotation))&&
                  !quality.issues.some(i=>['data-draft','pending-layout'].includes(i.code))){
                const fix=button(t('预览修复','Preview fix'),()=>locate(issue.target,issue,quality.profile));
                fix.dataset.fix=issue.code;row.append(fix);
              }
              if(issue.related)row.append(button(t('定位另一处','Locate other'),()=>locate(issue.related)));
            }
            list.append(row);
          }
          group.append(list);
        };
        details.append(group);
      }
    }
    function button(text,action,id=''){
      const node=el('button',text);node.type='button';node.onclick=action;if(id)node.id=id;return node;
    }
    function opt(sel,value,text){const n=el('option',text);n.value=value;sel.append(n);}
    function field(label,control){const node=el('label',label);node.append(control);return node;}
    function check(label,on,action){
      const input=el('input');input.type='checkbox';input.checked=on;input.onchange=action;
      const item=el('label','','paper-check');item.append(input,doc.createTextNode(label));return {input,item};
    }
    const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem('studio-paper-'+key))??fallback;}catch{return fallback;}};
    const save=(key,v)=>{try{localStorage.setItem('studio-paper-'+key,JSON.stringify(v));return true;}catch{return false;}};
    let returnToReview=null;
    function open(mode,reference=null){
      if(mode==='paper'&&returnToReview)return returnToReview();
      let session=host.session();
      if(!session)return host.say(t('请先结束原图对照、编辑或计算。','Finish comparing, editing or computing first.'));
      const {base}=session,ids=base.order,dialog=el('dialog','','studio-paper');
      dialog.id='paperDialog';dialog.setAttribute('aria-labelledby','paperHeading');
      const head=el('header'),side=el('section'),main=el('section','','paper-main'),body=el('div','','paper-body'),foot=el('footer');
      const name=mode==='template'?t('科研组图模板','Figure templates'):mode==='batch'?t('批量修改指令','Batch commands'):t('论文图集','Paper figures');
      const title=el('h2',name);title.id='paperHeading';
      const status=el('div','','paper-note');status.id='paperStatus';status.setAttribute('role','status');
      const cancel=button(t('关闭','Close'),()=>dialog.close(),'paperCancel');
      head.append(title,cancel);body.append(side,main);foot.append(status);dialog.append(head,body,foot);
      doc.body.append(dialog);const controller=new AbortController();
      let suspended=false;
      dialog.onclose=()=>{
        if(suspended||dialog.open)return;
        controller.abort();dialog.remove();
        if(mode==='paper')host.refresh();
      };
      dialog.showModal();
      let pending=null;
      const preview=el('div','','paper-view'),summary=el('div','','paper-summary');
      main.append(preview,summary);
      const showError=err=>{status.textContent=err.message||String(err);status.dataset.error='true';};
      const say=msg=>{status.textContent=msg;delete status.dataset.error;};
      const label=id=>session.label(id)||String(ids.indexOf(id)+1);
      const panelName=id=>label(id)+' · '+session.name(id);
      const apply=button(t('确认应用','Apply'),()=>{
        try{if(pending&&session.commit(pending,name))dialog.close();else throw Error(t('没有更改或工程已变化，请重新预览。','No changes or the project changed. Preview again.'));}catch(e){showError(e);}
      },'paperApply');
      apply.className='primary';apply.disabled=true;
      function reset(){
        pending=null;apply.disabled=true;preview.replaceChildren();summary.replaceChildren();say('');
      }
      function render(next,notes){
        const svg=session.preview(next);
        svg.removeAttribute('width');svg.removeAttribute('height');svg.setAttribute('preserveAspectRatio','xMidYMid meet');
        let comparing=false;
        const toggle=button(t('查看修改前','Show original'),()=>{
          comparing=!comparing;
          const view=comparing?session.preview(base):svg;
          view.removeAttribute('width');view.removeAttribute('height');view.setAttribute('preserveAspectRatio','xMidYMid meet');
          preview.replaceChildren(toggle,view);toggle.textContent=comparing?t('返回预览','Back to preview'):t('查看修改前','Show original');
          apply.disabled=comparing||JSON.stringify(next)===JSON.stringify(base);
        },'paperBefore');
        preview.replaceChildren(toggle,svg);summary.replaceChildren(...notes.map(n=>el('div',n)));
        pending=next;apply.disabled=JSON.stringify(next)===JSON.stringify(base);
        say(apply.disabled?t('当前设置相同，无需应用。','Already matches.'):t('请核对预览。确认后可一次撤销。','Review the preview. Undo in one step.'));
        if(mode==='batch'&&!apply.disabled){
          const boundary=svg.getBoundingClientRect();
          const wide=new Set();
          for(const frame of svg.querySelectorAll('svg[data-panel]')){
            const limit=frame.viewBox.baseVal.width;
            if(!(limit>0))continue;
            const scale=frame.getScreenCTM();
            if(!scale)continue;
            const width=limit*Math.hypot(scale.a,scale.b);
            for(const n of frame.querySelectorAll('text')){
              if(n.closest('defs,clipPath,mask')||!n.getClientRects().length)continue;
              const r=n.getBoundingClientRect();
              if(!r.width||!r.height)continue;
              if(r.width>width+2||r.left<boundary.left-2||r.right>boundary.right+2){
                wide.add(label(frame.dataset.panel));break;
              }
            }
          }
          if(wide.size){
            status.dataset.error='true';
            status.textContent=[...wide].join(', ')+' · '+t('文字可能超出图宽。请核对字号或增大输出宽度。','Text may overflow. Review the font size or increase output width.');
          }
        }
      }
      function protect(){
        const locked=ids.filter(session.locked);
        if(locked.length)throw Error(t('以下面板已锁定或有数据草稿，不能重排 ','Cannot rearrange locked panels or pending data edits ')+locked.map(label).join(', '));
        if(base.overlays?.some(o=>!o.source||o.locked)||base.objectGroups?.length)throw Error(t('请先核对独立标注、锁定放大图或跨图组合，再重排。','Resolve free annotations, locked insets or groups before rearranging.'));
      }
      if(mode==='template'){
        foot.append(apply);
        const menu=el('select');menu.id='paperTemplate';
        const custom=read('templates',[]);
        const specs=[...catalog,...(Array.isArray(custom)?custom.filter(s=>s&&typeof s.id==='string'&&s.id.startsWith('custom-')&&Array.isArray(s.roles)&&s.roles.length>0&&s.roles.length<=24&&s.roles.every(r=>typeof r==='string')).slice(0,24):[])];
        for(const spec of specs)opt(menu,spec.id,t(spec.zh,spec.en));
        const hint=el('p'),assign=el('div','','paper-assign'),grid=el('div','','paper-mini');
        const reserve=button('',()=>{retain=!retain;resetOrder();},'paperReserve');
        side.append(field(t('组图类型','Layout'),menu),grid,reserve,hint,assign);
        let order=[...ids],retain=false,dragFrom=null;
        const spec=()=>specs.find(s=>s.id===menu.value);
        function resetOrder(){
          const s=spec(),count=s.cells?s.roles.length:retain?Math.ceil(ids.length/s.roles.length)*s.roles.length:ids.length;
          order=[...ids,...Array(Math.max(0,count-ids.length)).fill(null)];draw();
        }
        function exchange(i,j){
          if(i===j||j<0||j>=order.length)return;
          [order[i],order[j]]=[order[j],order[i]];
          draw();assign.querySelector('[data-slot="'+i+'"]')?.focus({preventScroll:true});
        }
        function draw(){
          reset();grid.replaceChildren();assign.replaceChildren();
          try{
            const s=spec();
            reserve.hidden=!!s.cells||!(ids.length%s.roles.length)||Math.ceil(ids.length/s.roles.length)*s.roles.length>24;
            reserve.setAttribute('aria-pressed',String(retain));
            reserve.textContent=retain?t('收起空位','Remove empty slots'):t('保留最后一组的空位','Keep empty slots in last group');
            if(s.cells&&ids.length>s.roles.length){
              hint.textContent='';
              throw Error(t('此自定义模板仅有 '+s.roles.length+' 个位置。请改选更大的模板。','This template has '+s.roles.length+' slots. Choose a larger template.'));
            }
            const {items}=slots(s,order.length);
            const title=role=>role.split('|')[host.en()?1:0]||role.split('|')[0];
            hint.textContent=t('拖动上方格子或在下方更换位置。空位保留空间，自动图号只统计已填小图。','Drag slots above or swap via the selectors below. Empty slots reserve space. Only filled slots count for automatic numbering.');
            grid.style.gridTemplateColumns='repeat('+s.cols+',minmax(0,1fr))';
            items.forEach(({role,cycle,place},i)=>{
              const name=cycle+' · '+title(role),sel=el('select');sel.dataset.slot=i;
              const id=order[i],empty=t('空位','Empty'),tile=el('span',(id===null?empty:label(id))+' '+title(role));
              tile.style.gridColumn=(place.col+1)+' / span '+place.cs;tile.style.gridRow=(place.row+1)+' / span '+place.rs;
              tile.draggable=true;tile.dataset.empty=String(id===null);
              tile.ondragstart=event=>{dragFrom=i;event.dataTransfer.setData('text/plain',String(i));};
              tile.ondragend=()=>{dragFrom=null;};
              tile.ondragover=event=>{if(dragFrom!==null)event.preventDefault();};
              tile.ondrop=event=>{event.preventDefault();if(dragFrom!==null)exchange(i,dragFrom);dragFrom=null;};
              grid.append(tile);
              if(order.includes(null))opt(sel,'',empty);
              for(const id of ids)opt(sel,id,panelName(id));sel.value=order[i]??'';
              sel.onchange=()=>exchange(i,order.indexOf(sel.value||null));
              assign.append(field(name,sel));
            });
            protect();
            labInfo.textContent=[s.typeStyle?s.typeStyle.font+' · '+s.typeStyle.size+' pt':'',s.labNote].filter(Boolean).join(' · ');
            render(layout(base,s,order),order.map((id,i)=>(id===null?t('保留空位','Reserved'):panelName(id))+' → '+title(items[i].role)));
          }catch(e){showError(e);}
        }
        menu.onchange=()=>{retain=false;resetOrder();};
        const saveName=el('input');saveName.id='paperTemplateName';saveName.maxLength=48;saveName.placeholder=t('模板名称','Template name');
        const roleList=el('textarea'),style=el('select');
        roleList.id='paperRoleNames';roleList.maxLength=1000;roleList.rows=2;
        roleList.placeholder=t('如 全景，局部，定量','e.g. Overview, Detail, Quantification');
        opt(style,'layout',t('网格、间距与手动行列尺寸','Grid, spacing and manual track sizes'));
        opt(style,'anchors',t('同时保存图号位置','Also include label positions'));
        const keep=button(t('保存当前画布布局','Save canvas layout'),()=>{
          try{
            const title=saveName.value.trim(),names=roleList.value.trim().split(/[，,\n]/);
            if(names.length>ids.length||names.some(n=>n.trim().length>40))throw Error(t('每个位置限 40 个字符，位置数不能超过当前小图数。','Use one role per panel, up to 40 characters each.'));
            const entry=template(base,title,names,style.value==='anchors');
            if(!title||specs.some(s=>s.zh===title||s.en===title))throw Error(t('请填入新的模板名称。','Enter a new template name.'));
            if(specs.length>=catalog.length+24||!save('templates',[...specs.slice(catalog.length),entry]))throw Error(t('本地模板存储不可用或已满。','Local template storage is unavailable or full.'));
            specs.push(entry);opt(menu,entry.id,title);menu.value=entry.id;saveName.value='';roleList.value='';
            retain=false;order=[...ids].sort((a,b)=>{
              const x=base.grid?.places[a],y=base.grid?.places[b];return x&&y?x.row-y.row||x.col-y.col:0;
            });
            draw();say(t('模板已保存到本机。','Template saved locally.'));
          }catch(e){showError(e);}
        },'paperSaveTemplate');
        const drop=button(t('删除选中的自定义模板','Remove chosen custom template'),()=>{
          const i=specs.indexOf(spec());if(i<catalog.length)return;
          const updated=specs.filter((_,k)=>k!==i);
          if(!save('templates',updated.slice(catalog.length)))return showError(t('删除失败。','Could not remove template.'));
          specs.splice(i,1);menu.options[i].remove();menu.selectedIndex=0;menu.onchange();
        });
        side.append(el('p',t('保存打开窗口之前的画布。不会保存图片、数据和标定。','Save the canvas as it was before opening this dialog. Images, data and calibration are excluded.')),saveName,
          field(t('位置用途（左至右，逗号分隔，可选）','Slot roles (left to right, comma separated, optional)'),roleList),
          field(t('保存范围','Include'),style),keep,drop);
        const labNote=el('textarea');labNote.rows=2;labNote.maxLength=300;labNote.placeholder=t('通道顺序、配色与复核要点。请勿填写样本信息。','Channel order, palette and checks. Omit sample information.');
        const lab=el('details'),loadLab=el('input');loadLab.type='file';loadLab.accept='.json';loadLab.hidden=true;loadLab.id='paperLabFile';
        lab.append(el('summary',t('实验室模板交换','Exchange lab layouts')),
          el('p',t('填写模板名与位置用途。仅导出网格、间距、位置用途、全图字体（如有）及下方说明。请复核文字。','Enter a template name and roles. Exports only grid, spacing, roles, figure typography if set, and notes below. Review all text.')),labNote,
          button(t('导出当前布局','Export canvas layout'),async()=>{
            try{
              const names=roleList.value.trim().split(/[，,\n]/);
              if(names.length>ids.length||names.some(n=>n.trim().length>40))throw Error(t('请核对位置用途','Check the slot roles'));
              const out=labLayout({...template(base,saveName.value.trim(),names),typeStyle:base.typography,labNote:labNote.value.trim()});
              delete out.id;await host.download(new Blob([JSON.stringify({schema:'figure-studio-lab-layout/1',layout:out},null,2)],{type:'application/json'}),'lab-layout.json');
            }catch(e){showError(e);}
          },'paperLabExport'),
          button(t('导入布局并预览','Import and preview'),()=>{loadLab.value='';loadLab.click();},'paperLabImport'),loadLab);
        const labInfo=el('p');labInfo.id='labSummary';side.insertBefore(labInfo,grid);side.append(lab);
        loadLab.onchange=async()=>{
          const file=loadLab.files[0];if(!file)return;
          try{
            if(file.size>32000)throw Error('File > 32 KB');
            const payload=JSON.parse(await file.text());if(!dialog.open)return;
            if(payload.schema!=='figure-studio-lab-layout/1')throw Error(t('文件不是实验室模板。','Expected a lab layout.'));
            const entry=labLayout(payload.layout);
            if(entry.roles.length<ids.length)throw Error(t('模板位置不足。','Not enough slots.'));
            specs.push(entry);opt(menu,entry.id,entry.zh);menu.value=entry.id;retain=false;resetOrder();
            say(t('预览导入的布局，应用前核对新项目的分组、标定及单位。','Preview only. Verify groups, calibration and units before applying.'));
          }catch(e){showError(e);}
        };
        draw();
      }else if(mode==='batch'){
        foot.append(apply);
        // The palette is a name-to-colour map only. External projects stay read-only.
        const source=el('select');source.id='paperPaletteSource';
        const sync=button(t('预览同名组配色','Preview matching colours'),previewPalette,'paperPalettePreview');
        if(reference)opt(source,'',reference.label);
        for(const id of ids)if(!session.locked(id))opt(source,id,panelName(id));
        if(!reference&&ids.includes(session.selected[0])&&!session.locked(session.selected[0]))source.value=session.selected[0];
        source.onchange=reset;
        if(reference||ids.length>1){
          side.append(field(t('配色来源','Colour source'),source),sync);
          sync.disabled=!source.options.length;
        }
        const text=el('textarea');text.id='paperInstructions';text.rows=4;text.maxLength=1000;
        const examples=t(['统一字体 Arial，字号 8 pt','排成 2 行 3 列，间距 8 pt','Control 蓝色，Treatment 红色','误差棒加粗','比例尺右下角'],['Font Arial, size 8 pt','Grid 2x3, gap 8 pt','Control blue, Treatment red','Thicker error bars','Scale bar bottom right']);
        text.placeholder=examples[0];text.oninput=reset;
        side.append(field(t('输入指令，逗号分隔','Commands separated by commas'),text),el('p',t('仅本地识别下列句式。组名需完全一致，支持十六进制色值。可加“保护 B 和 E”。','Local rules only. Use exact group names and hex colours. Try “protect B and E”.')));
        const presets=el('div','','paper-examples');
        for(const ex of examples)presets.append(button(ex,()=>{text.value+=(text.value.trim()?', ':'')+ex;reset();}));
        side.append(presets);
        const targets=new Set(ids.filter(id=>!session.locked(id))),choices=el('div','','paper-assign');
        function redraw(){
          choices.replaceChildren();reset();
          for(const id of ids){
            const locked=session.locked(id),{input,item}=check(panelName(id)+(locked?t('（锁定或有草稿）',' (locked or pending)'):''),targets.has(id),()=>{
              if(input.checked)targets.add(id);else targets.delete(id);reset();
            });
            input.disabled=locked;input.dataset.panel=id;choices.append(item);
          }
        }
        for(const [name,selection]of [[t('整图','All'),ids],[t('选中的小图','Selected'),session.selected]])side.append(button(name,()=>{
          targets.clear();for(const id of selection)if(ids.includes(id)&&!session.locked(id))targets.add(id);redraw();
        }));
        side.append(choices);redraw();
        function previewPalette(){
          reset();
          try{
            const external=reference&&source.value==='';
            const colors=external?reference.colors:session.palette(source.value);
            if(!colors.length)throw Error(t('无法确认组名或组内颜色，请换一张来源图。','Choose a source with unambiguous group names and colours.'));
            const chosen=ids.filter(id=>targets.has(id)&&id!==source.value);
            if(!chosen.length)throw Error(t('请勾选要配色的其他小图。','Select another target panel.'));
            const {next,stats}=session.batch({colors},chosen);
            const notes=[t('仅同步同名组配色 · ','Matching group colours only · ')+source.selectedOptions[0].textContent];
            for(const id of chosen){
              const changed=stats.get(id)?.colors||[];
              notes.push(panelName(id)+' · '+(changed.length?changed.map(([g,c])=>g+' '+c).join(' / '):t('相同或未匹配，保留原色','Same or unmatched, unchanged')));
            }
            render(next,notes);
          }catch(e){showError(e);}
        }
        const run=button(t('解析并预览','Preview changes'),()=>{
          reset();
          try{
            const plan=parse(text.value);
            if(plan.unknown.length||!plan.tokens.length)throw Error(t('无法识别或指令重复，请检查 ','Unknown or repeated instruction ')+plan.unknown.join(' / '));
            const skip=new Set();
            for(const letter of plan.exclude){
              const group=ids.filter(id=>label(id).toUpperCase()===letter);
              if(group.length!==1)throw Error(t('找不到唯一面板 ','Missing or ambiguous panel ')+letter);
              skip.add(group[0]);
            }
            const chosen=ids.filter(id=>targets.has(id)&&!skip.has(id));
            if(!chosen.length)throw Error(t('请至少选择一张可编辑小图。','Select at least one editable panel.'));
            if(plan.grid||plan.gap!=null){
              protect();
              if(chosen.length!==ids.length)throw Error(t('调整布局和间距需要全选小图。','Layout and spacing require all panels.'));
            }
            const {next,stats}=session.batch(plan,chosen);
            const notes=[plan.tokens.join(' · ')];
            for(const id of ids){
              const result=stats.get(id);
              notes.push(label(id)+' · '+(!result?t('保持不变','Protected'):[
                t('文字 ','Text ')+result.text,t('误差棒 ','Error bars ')+result.errors,t('比例尺 ','Scale bars ')+result.scales,
                ...result.colors.map(([g,c])=>g+' '+c),
                ...plan.colors.filter(([g])=>!result.colors.some(([name])=>name===g)).map(([g])=>t('未更改 ','Unchanged ')+g)
              ].join(' · ')));
            }
            render(next,notes);
          }catch(e){showError(e);}
        },'paperPreview');
        foot.insertBefore(run,apply);
        preview.append(el('p',t('预览只使用当前图表样式，未识别的指令会停止整次操作。','Preview affects the active variants only. Unrecognised input stops the entire operation.')));
        if(reference)previewPalette();
      }else{
        body.classList.add('paper-list');
        const rows=[],list=el('div','','paper-assign'),data=read('order',[]);
        let busy=false,report=null;
        const input=el('input');input.type='file';input.multiple=true;input.accept='.json';input.id='paperFiles';
        const format=el('select');format.id='paperFormat';
        for(const [key,title]of [['svg','SVG'],['png','PNG'],['tif','TIFF']])opt(format,key,title);
        const fmt=()=>format.selectedOptions[0].textContent;
        const run=button(t('检查所选图','Review selected'),inspect,'paperReview');
        const reportButton=button(t('下载检查记录','Save report'),()=>host.download(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}),'paper-review.json'),'paperReport');
        const exportAll=button(t('分别导出 SVG','Save each SVG'),async()=>{
          setBusy(true);
          try{for(const r of rows.filter(r=>r.chosen)){
            if(!r.blob||!dialog.open)break;
            const ok=await host.download(r.blob,r.filename);
            if(!ok)return say(t('已取消后续导出。','Remaining exports cancelled.'));
          }say(t('已发起逐个保存。若浏览器限制多次下载，可在各图下单独保存。','Individual downloads requested. If blocked, use each figure’s Save button.'));}
          catch(e){showError(e);}finally{setBusy(false);}
        },'paperExport');
        side.append(el('p',t('当前画布可定位修改。其他工程按打开时的快照只读检查。临时加入的文件不写入本机工程库。','Edit the current canvas. Other projects are read-only snapshots. Temporary files are not added to the library.')),field(t('加入本地工程','Add local projects'),input),list);
        side.insertBefore(field(t('输出格式 · 各图保留自己的尺寸和分辨率','Format · each figure retains its own size and DPI'),format),list);
        format.onchange=()=>{redraw();say(t('输出格式已更改，请重新检查。','Format changed. Review again.'));};
        const count=el('p');count.id='paperCount';count.setAttribute('role','status');side.insertBefore(count,list);
        const rejected=el('div');rejected.id='paperRejected';side.insertBefore(rejected,list);
        foot.append(run,reportButton,exportAll);
        function setBusy(on){
          format.disabled=on;busy=on;run.disabled=on||!rows.some(r=>r.chosen);input.disabled=on;
          for(const n of list.querySelectorAll('input,button,select'))n.disabled=on;
          reportButton.disabled=on||!report;exportAll.disabled=on||!report||rows.some(r=>r.chosen&&!r.blob);
        }
        function redraw(){
          const chosen=rows.filter(r=>r.chosen);
          count.textContent=t('已选 ','Selected ')+chosen.length+' / '+rows.length+' · '+t('主图 ','Main ')+chosen.filter(r=>!r.supp).length+' · '+t('补图 ','Supplementary ')+chosen.filter(r=>r.supp).length;
          exportAll.textContent=t('分别导出 ','Save each ')+fmt();
          report=null;list.replaceChildren();main.replaceChildren(el('p',t('逐图按各自的输出尺寸检查。跨图比对有明确组名的配色和内嵌图片的相同源文件，重复使用需人工判断。','Review each figure at its own output size. Compare named group colours and identical embedded image files. Review possible reuse manually.')));
          let a=0,b=0;
          rows.forEach((r,i)=>{
            r.blob=null;r.label=r.chosen?(r.supp?'Fig_S'+(++b):'Fig_'+(++a)):'—';
            const row=el('div','','paper-row');
            const {input,item}=check(r.label+' · '+r.title,r.chosen,()=>{r.chosen=input.checked;redraw();});
            const section=el('select');opt(section,'main',t('主图','Main'));opt(section,'supp',t('补图','Supplement'));
            section.value=r.supp?'supp':'main';section.onchange=()=>{r.supp=section.value==='supp';redraw();};
            const move=step=>{const j=i+step;if(j<0||j>=rows.length)return;[rows[i],rows[j]]=[rows[j],rows[i]];redraw();};
            row.append(item,section,button('↑',()=>move(-1)),button('↓',()=>move(1)));list.append(row);
          });
          setBusy(false);
        }
        // Keep external snapshots and their proof bytes in this dialog only.
        // The active canvas must always be captured again after editing.
        function locate(target,issue,profile){
          if(busy)return say(t('请等待本次检查完成。','Wait for this review to finish.'));
          const mainTop=main.scrollTop,sideTop=side.scrollTop;
          const expanded=new Set([...main.querySelectorAll('details[open]')].map(n=>JSON.stringify([n.closest('article').dataset.label,n.dataset.issueKey||n.className])));
          try{
            if(target&&!session.locate(target,issue,profile))return showError(Error(t('无法定位，请重新检查。','Could not locate the item. Review again.')));
          }catch(e){return showError(e);}
          const bar=el('div','','paper-return'),id=session.id;
          const closeBar=()=>{bar.remove();returnToReview=null;};
          const back=button(t('返回图集并复查','Return & recheck'),async()=>{
            const fresh=host.session();
            if(!fresh)return host.say(t('请先确认或取消正在进行的编辑。','Finish or cancel the active edit first.'));
            if(fresh.id!==id)return host.say(t('已切换工程。请回到原工程或关闭复查。','Return to the original project or dismiss this review.'));
            closeBar();session=fresh;suspended=false;
            const canvas=rows.find(r=>!r.payload);canvas.title=t('当前画布 · ','Canvas · ')+session.title;
            doc.body.append(dialog);dialog.showModal();
            await inspect(true);
            if(!dialog.open)return;
            for(const item of main.querySelectorAll('details')){
              const key=JSON.stringify([item.closest('article').dataset.label,item.dataset.issueKey||item.className]);
              if(expanded.has(key))item.open=true;
            }
            // Group details populate lazily on toggle.
            const restore=()=>{main.scrollTop=mainTop;side.scrollTop=sideTop;};
            restore();requestAnimationFrame(restore);
          },'paperReturn');
          returnToReview=()=>back.click();
          const dismiss=button('×',()=>{closeBar();controller.abort();dialog.remove();});
          dismiss.setAttribute('aria-label',t('关闭本次图集复查','Dismiss this collection review'));
          bar.append(back,dismiss);doc.body.append(bar);
          for(const r of rows)if(!r.payload)r.blob=null;
          // Detach IDs while the editor is active. Batch editing and
          // templates also use the paper dialog shell.
          suspended=true;dialog.close();dialog.remove();host.refresh();
        }
        async function inspect(resuming=false){
          if(busy)return;
          redraw();setBusy(true);main.replaceChildren();
          try{
            const selected=rows.filter(r=>r.chosen),results=[],overview=el('p','','paper-counts');
            overview.id='paperOverview';overview.setAttribute('aria-live','polite');
            const updateTotals=()=>{
              const {automatic,blocking,manual,files,notChecked}=collectionSummary(results);
              overview.textContent=t('自动发现 '+automatic+' 项 · 阻断 '+blocking+' 项 · 人工待核 '+manual.pending+' 项 · 文件复检通过 '+files.verified+' / '+results.length,
                'Findings '+automatic+' · Blocking '+blocking+' · Manual pending '+manual.pending+' · Files checked '+files.verified+' / '+results.length)
                +(notChecked?t(' · '+notChecked+' 张未完成检查',' · Incomplete '+notChecked):'');
            };
            save('order',selected.filter(r=>r.local).map(r=>({id:r.id,supp:r.supp})));
            for(const [i,r]of selected.entries()){
              if(!dialog.open)return;
              say(t('检查中 ','Reviewing ')+(i+1)+' / '+selected.length);
              const card=el('article');card.dataset.label=r.label;card.append(el('h3',r.label+' · '+r.title));main.append(card);
              try{
                if(resuming!==true||!r.payload)r.cached=null;
                const result=r.cached||await session.inspect(r.payload,controller.signal,format.value);
                if(!dialog.open)return;
                if(r.payload)r.cached=result;
                const {quality,proof,blob,colors,images,output,blocked}=result;
                r.filename=r.label+(format.value==='svg'?'':'-'+output.dpi+'dpi')+'.'+format.value;
                const entry={label:r.label,filename:r.filename,title:r.title,output,colors,images,proof,issues:quality.issues,summary:quality.summary,coverage:quality.coverage,submission:quality.submission,blocked};
                entry.typography=result.typography;
                entry.manualReview=quality.manualReview;
                entry.reviewBasis=quality.reviewBasis;
                Object.defineProperty(entry,'review',{enumerable:true,get:()=>quality.review});
                const details=el('details');
                const heading=el('summary',output.widthMm.toFixed(1)+' × '+output.heightMm.toFixed(1)+' mm · '+(format.value==='svg'?'':output.widthPx+' × '+output.heightPx+' px · '+output.dpi+' dpi · ')+fmt()+' · '+t('展开检查详情','Review details'));
                details.append(heading);
                details.append(el('p',host.review.basisText(quality.reviewBasis,t)));
                if(quality.submission){
                  const {profile,guidance,checks}=quality.submission;
                  const mismatched=checks.filter(c=>!c.ok);
                  if(guidance.length||mismatched.length)details.open=true;
                  details.append(el('p',t('投稿配置 · ','Submission profile · ')+profile.name));
                  for(const c of mismatched)details.append(el('p',c.id+' · '+c.actual+' / '+(c.required??c.maximum)+' '+c.unit));
                  for(const issue of guidance)details.append(el('p',t(issue.zh,issue.en)));
                }
                renderFindings(details,quality,result.panelLabels,r.payload?null:locate);
                for(const issue of [...proof.issues,...proof.limits])details.append(el('p',t(issue.zh,issue.en)));
                const counts=el('p','','paper-counts');
                const refresh=()=>{counts.textContent=host.review.reviewText(quality.review,t);if(report)updateTotals();};
                refresh();card.append(counts);
                if(quality.manualReview.length)card.append(host.review.manualChecks(doc,quality,t,refresh,id=>result.panelLabels.get(id)));
                card.append(details);
                if(!r.payload)card.append(button(t('回画布修改','Edit canvas'),()=>locate(null),'paperEditCanvas'));
                else card.append(el('p',t('只读快照 · 请在原工程中修改后重新加入。','Read-only snapshot. Make changes in the source project, then add it again.')));
                if(blocked)card.append(el('p',result.blockReason||t('数据草稿、过期统计或联动差异需先在原工程处理。','Resolve pending data, stale statistics or inconsistent links in the original project first.')));
                if(proof.ok&&!blocked){
                  r.blob=blob;
                  card.append(button(t('保存 ','Save ')+r.filename,()=>host.download(blob,r.filename).catch(showError)));
                }
                results.push(entry);
              }catch(e){
                results.push({label:r.label,error:e.message,colors:[],images:[]});card.append(el('p',e.message));
              }
            }
            const differences=compare(results);
            report={schema:'studio.paper.v1',author:'a',format:format.value,figures:results,comparisons:differences,get overview(){return collectionSummary(results);}};
            const audit=el('article');audit.id='paperComparison';
            updateTotals();
            audit.append(overview,el('h3',report.overview.checked<2?
              t('跨图比对至少需要两张可检查的图。','Cross-figure checks require two reviewed figures.'):
              t('跨图待核 ','Cross-figure findings ')+differences.length));
            const styleNames={family:t('常用字体','Typical font'),sizePt:t('常用字号 (pt)','Typical text size (pt)'),strokePt:t('常用线宽 (pt)','Typical line width (pt)')};
            for(const item of differences){
              const message=item.kind==='image'?t('内嵌源图相同，核对是否有意复用。','Identical source image. Check intended reuse.'):
                (item.kind==='style'?styleNames[item.name]:item.name)+' · '+item.from+' / '+item.to;
              audit.append(el('p',item.a+' ↔ '+item.b+' · '+message));
            }
            const canvas=results.find(x=>x.label===rows.find(r=>!r.payload)?.label);
            if(canvas?.colors?.length)for(const other of results){
              if(other===canvas||other.error||other.blocked)continue;
              const palette=new Map(),ambiguous=new Set();
              for(const [name,colour] of other.colors){
                if(palette.has(name)&&palette.get(name)!==colour)ambiguous.add(name);
                palette.set(name,colour);
              }
              const colors=[...palette].filter(([name])=>!ambiguous.has(name));
              if(!colors.some(([name,c])=>canvas.colors.some(([g,ink])=>name===g&&c!==ink)))continue;
              const b=button(t('预览将 '+other.label+' 的配色应用到当前画布','Preview '+other.label+' colours on this canvas'),()=>{
                if(busy)return;
                locate(null);if(suspended)open('batch',{label:other.label,colors});
              });
              b.dataset.paletteFrom=other.label;audit.append(b);
            }
            audit.append(el('p',t('按最终尺寸比较最常用的字体、字号和线宽。并列或只有一次时跳过。差异供核对，保留有意设计。另比对同名组颜色与相同源图，不识别变形后的近似图。','Compares modal font, size and stroke at final size. Ties and singletons are skipped. Review differences, including intended ones. Group colours and identical images are checked, not transformed near-duplicates.')));
            main.prepend(audit);
            const failed=results.filter(x=>x.error).length;
            if(failed)showError(t('未完成检查 ','Could not review ')+failed+' / '+selected.length+t(' 张。请查看各图提示。',' figures. See the individual messages.'));
            else say(t('已检查 ','Reviewed ')+selected.length+t(' 张，导出前请展开复核。',' figures. Expand each review before saving.'));
          }catch(e){showError(e);}finally{setBusy(false);}
        }
        input.onchange=async()=>{
          const files=Array.from(input.files);input.value='';setBusy(true);
          const failed=[];
          for(const file of files){
            try{const payload=await host.load(file);rows.push({title:file.name,chosen:true,payload});}
            catch(e){failed.push(file.name+' · '+e.message);}
          }
          redraw();
          if(failed.length){
            const notice=el('p',t('未载入 · ','Not loaded · ')+failed.join(' / '));notice.setAttribute('role','alert');
            notice.append(button(t('知道了','Dismiss'),()=>notice.remove()));rejected.append(notice);
            showError(t('有工程未载入，请核对入选数量。','Some projects were not loaded. Check the selected count.'));
          }
        };
        rows.push({local:true,id:session.id,title:t('当前画布 · ','Canvas · ')+session.title,chosen:true,payload:null});
        setBusy(true);
        host.library().then(records=>{
          for(const rec of records)if(rec.id!==session.id&&rec.payload)rows.push({local:true,id:rec.id,title:rec.name||rec.id,payload:rec.payload});
          if(Array.isArray(data)){
            const order=new Map(data.filter(r=>r?.id).map((r,i)=>[r.id,{...r,i}]));
            for(const r of rows)if(order.has(r.id)){r.chosen=true;r.supp=!!order.get(r.id).supp;}
            rows.sort((a,b)=>(order.get(a.id)?.i??Infinity)-(order.get(b.id)?.i??Infinity));
          }
          redraw();
        }).catch(e=>{redraw();showError(e);});
      }
    }
    for(const [id,mode]of [['openPanelTemplates','template'],['openLocalEdits','batch'],['openPaperFigures','paper']]){
      const button=doc.getElementById(id);
      if(button)button.onclick=()=>open(mode);
    }
  }
  return {catalog,slots,layout,template,parse,typography,compare,collectionSummary,mount};
})();
if(typeof module!=='undefined')module.exports=StudioPaperTools;
