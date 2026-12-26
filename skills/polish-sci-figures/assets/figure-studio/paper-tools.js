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
    if(new Set(order).size!==base.order.length||order.length!==base.order.length||base.order.some(id=>!order.includes(id)))throw Error('Panel mismatch');
    const {items,rows}=slots(spec,order.length),next=copy(base);
    next.order=[...order];next.columns=spec.cols;
    next.grid={rows,places:Object.fromEntries(order.map((id,i)=>[id,items[i].place]))};
    for(const id of order)delete next.panels[id].frameOffset;
    return next;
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
  function compare(records){
    const groups=new Map(),seen=new Map(),mismatches=[];
    for(const {label,colors,images}of records){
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
  function mount(doc,host){
    const t=(zh,en)=>host.en()?en:zh;
    const el=(tag,text='',cls='')=>{const node=doc.createElement(tag);if(cls)node.className=cls;node.textContent=text;return node;};
    // Keep the original findings in the report. Group only the on-screen list.
    function renderFindings(details,quality,labels){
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
        const heading=el('summary',(warning?t('警告 · ','Warning · '):'')+place+' · '+title+' × '+rows.length);
        group.append(heading);
        // Large figures can have thousands of findings. Defer the detail list until opened.
        group.ontoggle=()=>{
          if(!group.open||group.childElementCount>1)return;
          const list=el('ol');
          for(const issue of rows)list.append(el('li',host.issueMessage(issue,t)));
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
    function open(mode){
      const session=host.session();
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
      dialog.onclose=()=>{controller.abort();dialog.remove();};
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
        const specs=[...catalog,...(Array.isArray(custom)?custom.filter(s=>s&&typeof s.id==='string'&&Array.isArray(s.roles)&&s.roles.every(r=>typeof r==='string')).slice(0,24):[])];
        for(const spec of specs)opt(menu,spec.id,t(spec.zh,spec.en));
        const hint=el('p'),assign=el('div','','paper-assign'),grid=el('div','','paper-mini');
        side.append(field(t('组图类型','Layout'),menu),grid,hint,assign);
        let order=[...ids];
        const spec=()=>specs.find(s=>s.id===menu.value);
        function draw(){
          reset();grid.replaceChildren();assign.replaceChildren();
          try{
            const s=spec(),{items}=slots(s,ids.length);
            const title=role=>role.split('|')[host.en()?1:0]||role.split('|')[0];
            hint.textContent=t('每组 '+s.roles.length+' 张，按现有小图数重复或截短。更换位置会对调两张小图。角色仅作排版提示，不改数据或标题。','Groups of '+s.roles.length+' repeat or truncate to fit. Reassigning swaps panels. Roles are hints only. No data or titles change.');
            grid.style.gridTemplateColumns='repeat('+s.cols+',minmax(0,1fr))';
            items.forEach(({role,cycle,place},i)=>{
              const name=cycle+' · '+title(role),sel=el('select');sel.dataset.slot=i;
              const tile=el('span',label(order[i])+' '+title(role));tile.style.gridColumn='span '+place.cs;grid.append(tile);
              for(const id of ids)opt(sel,id,panelName(id));sel.value=order[i];
              sel.onchange=()=>{const j=order.indexOf(sel.value);[order[i],order[j]]=[order[j],order[i]];draw();};
              assign.append(field(name,sel));
            });
            protect();
            render(layout(base,s,order),order.map((id,i)=>panelName(id)+' → '+title(items[i].role)));
          }catch(e){showError(e);}
        }
        menu.onchange=()=>{order=[...ids];draw();};
        const saveName=el('input');saveName.maxLength=48;saveName.placeholder=t('模板名称','Template name');
        const keep=button(t('保存当前画布布局','Save canvas layout'),()=>{
          try{
            const places=base.grid?.places;
            const visual=ids.map((id,i)=>places?.[id]||{row:Math.floor(i/base.columns),col:i%base.columns,rs:1,cs:1}).sort((a,b)=>a.row-b.row||a.col-b.col);
            const title=saveName.value.trim(),entry={id:'custom-'+Date.now(),zh:title,en:title,cols:base.columns,roles:ids.map((id,i)=>'位置 '+(i+1)+'|Slot '+(i+1)),widths:visual.map(p=>p.cs)};
            if(!title||specs.some(s=>s.zh===title||s.en===title))throw Error(t('请填入新的模板名称。','Enter a new template name.'));
            if(slots(entry,ids.length).items.some(({place:p},i)=>['row','col','rs','cs'].some(k=>p[k]!==visual[i][k])))throw Error(t('仅保存连续排列、无跨行的网格。','Only contiguous grids without row spans can be saved.'));
            if(specs.length>=catalog.length+24||!save('templates',[...specs.slice(catalog.length),entry]))throw Error(t('本地模板存储不可用或已满。','Local template storage is unavailable or full.'));
            specs.push(entry);opt(menu,entry.id,title);menu.value=entry.id;saveName.value='';draw();
          }catch(e){showError(e);}
        },'paperSaveTemplate');
        const drop=button(t('删除选中的自定义模板','Remove chosen custom template'),()=>{
          const i=specs.indexOf(spec());if(i<catalog.length)return;
          const updated=specs.filter((_,k)=>k!==i);
          if(!save('templates',updated.slice(catalog.length)))return showError(t('删除失败。','Could not remove template.'));
          specs.splice(i,1);menu.options[i].remove();menu.selectedIndex=0;draw();
        });
        side.append(el('p',t('另存当前画布的列数与跨列结构，不保存图片和数据。','Reuse the canvas columns and spans without images or data.')),saveName,keep,drop);
        draw();
      }else if(mode==='batch'){
        foot.append(apply);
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
        side.append(el('p',t('选择当前画布和本机工程，可临时加入工程 JSON。仅记住本机工程的入选顺序和主图、补图分区。','Select this canvas or saved projects, or open project JSON files temporarily. Only local ordering and sections are remembered.')),field(t('加入本地工程','Add local projects'),input),list);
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
        async function inspect(){
          if(busy)return;
          redraw();setBusy(true);main.replaceChildren();
          try{
            const selected=rows.filter(r=>r.chosen),results=[];
            save('order',selected.filter(r=>r.local).map(r=>({id:r.id,supp:r.supp})));
            for(const [i,r]of selected.entries()){
              if(!dialog.open)return;
              say(t('检查中 ','Reviewing ')+(i+1)+' / '+selected.length);
              const card=el('article');card.append(el('h3',r.label+' · '+r.title));main.append(card);
              try{
                const result=await session.inspect(r.payload,controller.signal,format.value);
                if(!dialog.open)return;
                const {quality,proof,blob,colors,images,output,blocked}=result;
                r.filename=r.label+(format.value==='svg'?'':'-'+output.dpi+'dpi')+'.'+format.value;
                const entry={label:r.label,filename:r.filename,title:r.title,output,colors,images,proof,issues:quality.issues,summary:quality.summary,coverage:quality.coverage,submission:quality.submission,blocked};
                results.push(entry);
                const details=el('details');
                details.append(el('summary',output.widthMm.toFixed(1)+' × '+output.heightMm.toFixed(1)+' mm · '+quality.summary.issues+t(' 项待复核',' to review')+' · '+(format.value==='svg'?'':output.widthPx+' × '+output.heightPx+' px · '+output.dpi+' dpi · ')+fmt()+(proof.ok?t(' 已解析',' decoded'):t(' 文件复核失败',' file check failed'))));
                if(quality.submission){
                  const {profile,guidance,checks}=quality.submission;
                  const mismatched=checks.filter(c=>!c.ok);
                  if(guidance.length||mismatched.length)details.open=true;
                  details.append(el('p',t('投稿配置 · ','Submission profile · ')+profile.name));
                  for(const c of mismatched)details.append(el('p',c.id+' · '+c.actual+' / '+(c.required??c.maximum)+' '+c.unit));
                  for(const issue of guidance)details.append(el('p',t(issue.zh,issue.en)));
                }
                renderFindings(details,quality,result.panelLabels);
                for(const issue of [...proof.issues,...proof.limits])details.append(el('p',t(issue.zh,issue.en)));
                card.append(details);
                if(blocked)card.append(el('p',t('数据草稿、过期统计或联动差异需先在原工程处理。','Resolve pending data, stale statistics or inconsistent links in the original project first.')));
                if(proof.ok&&!blocked){
                  r.blob=blob;
                  card.append(button(t('保存 ','Save ')+r.filename,()=>host.download(blob,r.filename).catch(showError)));
                }
              }catch(e){
                results.push({label:r.label,error:e.message,colors:[],images:[]});card.append(el('p',e.message));
              }
            }
            const differences=compare(results);
            report={schema:'studio.paper.v1',format:format.value,figures:results,comparisons:differences};
            const audit=el('article');audit.id='paperComparison';
            audit.append(el('h3',t('跨图复核 ','Cross-figure checks ')+differences.length));
            for(const item of differences)audit.append(el('p',item.a+' ↔ '+item.b+' · '+(item.kind==='colour'?item.name+' '+item.from+' / '+item.to:t('内嵌源图相同，核对是否有意复用。','Identical source image. Check intended reuse.'))));
            audit.append(el('p',t('仅比对可识别组名与相同的图片文件。未筛查旋转、裁剪、调色后的近似图片。','Only named groups and identical embedded images. Rotated, cropped or recoloured copies are outside this check.')));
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
  return {catalog,slots,layout,parse,compare,mount};
})();
if(typeof module!=='undefined')module.exports=StudioPaperTools;
