/* Reversible paint-only patches. Geometry and semantic chart operations keep
 * their canonical renderer; this helper never receives project or history. */
'use strict';
const StudioStylePreview=(()=>{
  const allowed=new Set(['fill','stroke','opacity']);
  function create(){
    const saved=new Map();
    const restore=()=>{for(const [node,style]of saved){
      // Flush Chrome's lazy CSSOM attribute before removing it. Otherwise a
      // previously absent SVG style may materialize as style="" afterwards.
      if(style===null){node.getAttribute('style');node.removeAttribute('style');}else node.setAttribute('style',style);
    }saved.clear();};
    function paint(changes){
      // Validate the complete patch before touching any visible node. An image,
      // gradient, geometry edit or unsupported value must use another renderer.
      for(const {node,props}of changes){
        if(!node?.style||node.localName==='image'||!props||typeof props!=='object')throw Error('Unsupported paint preview');
        for(const [property,value]of Object.entries(props)){
          if(!allowed.has(property)||typeof value!=='string')throw Error('Unsupported paint property');
          if(property==='opacity'?!/^(?:0(?:\.\d+)?|1(?:\.0+)?)$/.test(value):!/^#[0-9a-f]{6}$/i.test(value))throw Error('Invalid paint value');
        }
      }
      restore();
      try{for(const {node,props}of changes){if(!saved.has(node))saved.set(node,node.getAttribute('style'));for(const [property,value]of Object.entries(props))node.style.setProperty(property,value);}}catch(error){restore();throw error;}
    }
    return {paint,restore,keep(){saved.clear();},get size(){return saved.size;}};
  }
  return {create};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=StudioStylePreview;

/* Panel style painter. A plan is detached from both project assets and history.
 * Read properties by role and explicit category identity, never by node order. */
const StudioChartPainter=(()=>{
  const roles=['typography','axes','marks','groups'];
  const key=node=>node.getAttribute('data-key');
  const clone=value=>JSON.parse(JSON.stringify(value));
  const round=value=>Number(value.toPrecision(11));
  const protectedContent='[data-stat-result],[data-stat-band],[data-stat-top],[data-stat-bracket],[data-condition-matrix],[data-studio-inserted],defs,clipPath';
  function common(values){
    // Keep distinct role-specific designs when a reference has no majority.
    const counts=new Map();
    for(const v of values)if(v!=null)counts.set(v,(counts.get(v)||0)+1);
    for(const [v,n]of counts)if(n>values.length/2)return v;
    return null;
  }
  function groupChannels(host,info){
    const {base,svg,panel}=info,found=new Map();
    if(base.querySelector('[id*="studio-heat-"]'))return found;
    const declarations=[...base.querySelectorAll('metadata')].filter(n=>/(?:^|-)studio-category-groups$/.test(n.id));
    if(declarations.length!==1||!host.categories(declarations[0].textContent))return found;
    const axes=JSON.parse(declarations[0].textContent).axes;
    const refs=new Map([...base.querySelectorAll('[id]')].map(n=>[n.id,n]));
    const byKey=new Map([...svg.querySelectorAll('[data-key]')].map(n=>[key(n),n]));
    const labels=new Set(),inks=new Set();
    for(const axis of axes)for(const group of axis.groups){
      const label=group.label;
      if(typeof label!=='string'||!label.trim()||labels.has(label))return new Map();
      labels.add(label);
      const values=new Map();
      for(const name of group.members){
        const member=refs.get(name);
        if(!member||member.closest('[id*="matplotlib.axis_"]'))continue;
        const members=[member,...member.querySelectorAll('[data-key]')];
        for(const n of members){
          if(!n.matches('path,rect,circle,ellipse,polygon,polyline,line,use')||n.closest(protectedContent))continue;
          const k=key(n),live=byKey.get(k);
          if(!live||!host.visible(live)||live.localName!==n.localName)continue;
          for(const prop of ['fill','stroke']){
            const ink=host.hex(host.paint(n,prop));
            if(!ink||!host.chromatic(ink))continue;
            const actual=host.hex(host.paint(live,prop));
            if(!actual)continue;
            if(!values.has(ink))values.set(ink,new Map());
            values.get(ink).set(k+'/'+prop,{key:k,prop,actual});
          }
        }
      }
      if(values.size!==1)continue;
      const [ink,objects]=values.entries().next().value;
      if(inks.has(ink))return new Map();
      inks.add(ink);
      const channels=[...objects.values()],colours=new Set(channels.map(c=>c.actual));
      if(colours.size!==1)continue;
      // A manually painted point colour is not the series colour.
      const current=channels[0].actual;
      if(panel.markPalette?.[ink]&&panel.markPalette[ink].toLowerCase()!==current)continue;
      if(!panel.markPalette?.[ink]&&panel.markStyle?.pointMode==='custom'&&panel.markStyle.pointFill?.toLowerCase()===current)continue;
      found.set(label,{ink,current,channels});
    }
    return found;
  }
  function read(host,id){
    const info=host.chart(id),{panel,svg}=info;
    const locked=new Set(panel.lockedElements?.[panel.variant]||[]);
    const blocked=n=>n.closest(protectedContent)||locked.has(key(n))||[...n.querySelectorAll('[data-key]')].some(run=>locked.has(key(run)));
    const texts=new Map(),lines=new Map();
    for(const el of host.objects(svg)){
      if(el.localName!=='text'||!el.textContent.trim()||blocked(el)||panel.edits[panel.variant]?.[key(el)]?.['rich-text'])continue;
      const role=el.getAttribute('data-role')||'other';
      const size=host.size(el),factor=host.factor(el,id,panel.variant);
      if(!(size>0&&factor>0&&Number.isFinite(factor*size)))continue;
      const family=host.paint(el,'font-family').replace(/^(["'])([^"']+)\1$/,'$2');
      const explicit=[el,...el.querySelectorAll('tspan')].some(n=>n.style.fontSize||n.hasAttribute('font-size'));
      if(!texts.has(role))texts.set(role,[]);
      texts.get(role).push({el,factor,size,pt:explicit?round(size*factor):null,family:family!=='none'&&host.valid('font-family',family)?family:null});
    }
    for(const el of host.axes(svg,locked)){
      if(blocked(el))continue;
      const kind=el.localName==='use'?'tick':'spine';
      const number=host.paint(el,'stroke-width'),ink=host.hex(host.paint(el,'stroke'));
      const width=/^(?:\d+\.?\d*|\.\d+)(?:px)?$/i.test(number)?parseFloat(number):null;
      if(!lines.has(kind))lines.set(kind,[]);
      lines.get(kind).push({el,ink,pt:width>0?round(width/info.unit):null});
    }
    return {...info,id,texts,lines,groups:groupChannels(host,info)};
  }
  function matchGroups(source,target){
    const changes=[],end=new Set();
    for(const [name,group]of target){
      const desired=source.get(name)?.current??group.current;
      if(end.has(desired))return [];
      end.add(desired);
      if(desired!==group.current)changes.push({...group,name,desired});
    }
    return changes;
  }
  function marks(source,target){
    const old=target.panel.markStyle||{},from=source.panel.markStyle||{},patch={};
    const connect=(k,v)=>{if(v!==undefined&&old[k]!==v)patch[k]=v;};
    if(source.marks.points.length&&target.marks.points.length&&old.pointsVisible!==false){
      if(from.pointScale!=null||old.pointScale!=null)connect('pointScale',from.pointScale??1);
      if(from.pointStrokeWidth>0)connect('pointStrokeWidth',from.pointStrokeWidth);
      if(['solid','hollow'].includes(from.pointMode)&&!(from.pointMode==='hollow'&&(patch.pointStrokeWidth??old.pointStrokeWidth)===0))connect('pointMode',from.pointMode);
    }
    const errors=source.marks.errors;
    if(errors.length&&target.marks.errors.length&&old.errorsVisible!==false){
      for(const [prop,name]of [['errorWidth','lineWidth'],['capWidth','capWidth']]){
        const v=from[prop]??common(errors.map(e=>e[name]));
        if(v>0&&v<=16&&!(old[prop]===undefined&&target.marks.errors.every(e=>e[name]===v)))connect(prop,v);
      }
    }
    return patch;
  }
  // Portable between projects on this device. Never save source SVGs, text
  // contents, sample values, statistical markings, axis ranges or calibration.
  function styleRecipe(info,features){
    const recipe={};
    const summarize=(groups,names)=>[...groups].map(([role,nodes])=>[role,...names.map(k=>common(nodes.map(n=>n[k])))]);
    if(features.includes('typography'))recipe.type=summarize(info.texts,['family','pt']);
    if(features.includes('axes'))recipe.axes=summarize(info.lines,['ink','pt']);
    if(features.includes('groups'))recipe.groups=[...info.groups].map(([name,value])=>[name,value.current]);
    if(features.includes('marks')){
      const style=info.panel.markStyle||{};
      if(info.marks.points.length)recipe.points={scale:style.pointScale??1,width:style.pointStrokeWidth,mode:['solid','hollow'].includes(style.pointMode)?style.pointMode:undefined};
      if(info.marks.errors.length)recipe.errors={width:style.errorWidth??common(info.marks.errors.map(e=>e.lineWidth)),cap:style.capWidth??common(info.marks.errors.map(e=>e.capWidth))};
    }
    return recipe;
  }
  function recipeInfo(recipe,valid){
    const texts=new Map(),lines=new Map(),groups=new Map(),markStyle={},marks={points:[],errors:[]};
    const colour=c=>typeof c==='string'&&/^#[0-9a-f]{6}$/i.test(c);
    const safe=(v,min=0,max=1000)=>Number.isFinite(v)&&v>=min&&v<=max;
    for(const [role,family,pt]of recipe.type||[]){
      if(typeof role==='string')texts.set(role,[{family:typeof family==='string'&&valid('font-family',family)?family:null,pt:safe(pt)?pt:null}]);
    }
    for(const [role,ink,pt]of recipe.axes||[]){
      if(['tick','spine'].includes(role))lines.set(role,[{ink:colour(ink)?ink:null,pt:safe(pt)?pt:null}]);
    }
    for(const [name,current]of recipe.groups||[]){
      if(typeof name==='string'&&name.trim()&&colour(current))groups.set(name,{current});
    }
    const p=recipe.points,e=recipe.errors;
    if(p&&safe(p.scale,.25,3)){
      marks.points.push({});markStyle.pointScale=p.scale;
      if(safe(p.width,0,4))markStyle.pointStrokeWidth=p.width;
      if(['solid','hollow'].includes(p.mode))markStyle.pointMode=p.mode;
    }
    if(e){
      marks.errors.push({});
      if(safe(e.width,.25,4))markStyle.errorWidth=e.width;
      if(safe(e.cap,0,16))markStyle.capWidth=e.cap;
    }
    return {texts,lines,groups,marks,panel:{markStyle}};
  }
  function paintOne(host,next,from,to,features){
    const {id}=to,panel=next.panels[id],vi=panel.variant,result={id,changed:[],skipped:[],details:[]};
    const put=(el,prop,value)=>{
      if(value==null)return false;
      const k=key(el),stored=String(value);
      if(!k||!host.valid(prop,stored)||panel.edits[vi]?.[k]?.[prop]===stored)return false;
      host.edit(next,id,vi,k,prop,stored);return true;
    };
    function run(feature,work){
      if(!features.includes(feature))return;
      (work()?result.changed:result.skipped).push(feature);
    }
    run('typography',()=>{
      let total=0;
      for(const [role,nodes]of to.texts){
        const matching=from.texts.get(role);if(!matching)continue;
        const family=common(matching.map(n=>n.family)),pt=common(matching.map(n=>n.pt));
        for(const target of nodes){
          const {el,factor,size}=target,newSize=pt?round(pt/factor):null;
          const resize=newSize&&Math.abs(newSize/size-1)>1e-7&&host.valid('font-size',String(newSize));
          const replace=family&&family!==target.family;
          if(!resize&&!replace)continue;
          const runs=[...el.querySelectorAll('tspan[data-key]')];
          if(resize){
            put(el,'font-size',newSize);
            for(const child of runs){
              const raw=child.style.fontSize||child.getAttribute('font-size')||'';
              if(raw&&!/%|em/i.test(raw))put(child,'font-size',round(host.size(child)*newSize/size));
            }
          }
          if(replace)for(const part of [el,...runs])put(part,'font-family',family);
          total++;
        }
      }
      return total;
    });
    run('axes',()=>{
      let total=0;
      for(const [kind,nodes]of to.lines){
        const ref=from.lines.get(kind);if(!ref)continue;
        const width=common(ref.map(n=>n.pt)),ink=common(ref.map(n=>n.ink));
        for(const node of nodes){
          if(ink&&node.ink&&ink!==node.ink&&put(node.el,'stroke',ink))total++;
          if(width&&width!==node.pt&&put(node.el,'stroke-width',round(width*to.unit)))total++;
        }
      }
      return total;
    });
    // The editor stores mark settings across variants. Do not bypass a lock
    // on a hidden variant or change data visibility, CI direction or colours.
    const anyLocks=Object.values(panel.lockedElements||{}).some(keys=>keys.length);
    run('groups',()=>{
      if(anyLocks)return false;
      const changes=matchGroups(from.groups,to.groups);
      if(!changes.length)return false;
      const palette={...panel.markPalette};
      for(const row of changes)palette[row.ink]=row.desired;
      if(Object.keys(palette).length>256)return false;
      for(const row of changes){
        for(const c of row.channels)host.edit(next,id,vi,c.key,c.prop,row.desired);
        result.details.push({name:row.name,before:row.current,after:row.desired});
      }
      panel.markPalette=palette;
      return true;
    });
    run('marks',()=>{
      if(anyLocks)return false;
      const patch=marks(from,to);
      if(!Object.keys(patch).length)return false;
      panel.markStyle={...panel.markStyle,...patch};return true;
    });
    if(panel.markStyle&&(result.changed.includes('marks')||result.changed.includes('groups')))host.sync(next,id,vi);
    return result;
  }
  function plan(host,base,source,ids,features){
    const next=clone(base),results=[];
    for(const id of new Set(ids)){
      if(!source||id===source.id||!base.order.includes(id))continue;
      const skip=host.blocked(id);
      if(skip){results.push({id,reason:skip,changed:[]});continue;}
      try{
        const target=host.read(id);
        const row=paintOne(host,next,source,target,features);
        if(!row.changed.length)row.reason='same';
        results.push(row);
      }catch{
        next.panels[id]=clone(base.panels[id]);results.push({id,reason:'unsupported',changed:[]});
      }
    }
    return {next,results,count:results.filter(row=>row.changed.length).length};
  }
  function mount(document,host){
    const el=(name,cls,text)=>{
      const node=document.createElement(name);if(cls)node.className=cls;
      if(text!==undefined)node.textContent=text;
      if(name==='button')node.type='button';
      return node;
    };
    const style=el('style');
    style.textContent=`
      button.chart-brush-open{width:100%;margin:4px 0 10px;font-weight:600;white-space:normal;min-height:34px}
      dialog.chart-brush{width:min(980px,94vw);max-width:94vw;max-height:92vh;box-sizing:border-box;padding:0;border:1px solid var(--fs-stroke-default);border-radius:var(--fs-radius-dialog,14px);color:var(--fs-text-primary);background:var(--fs-surface-raised);overflow:auto}
      dialog.chart-brush::backdrop{background:var(--fs-backdrop,rgba(0,0,0,.4))}
      .chart-brush *{box-sizing:border-box}
      dialog.chart-brush[open]{display:grid;grid-template-rows:auto minmax(0,1fr) auto;overflow:hidden}
      .chart-brush h2{font-size:18px;margin:0 0 6px}
      .chart-brush h3{font-size:14px;margin:0;font-weight:600;overflow-wrap:anywhere}
      .chart-brush p{margin:0;color:var(--fs-text-secondary);font-size:13px;line-height:1.55;overflow-wrap:anywhere}
      .chart-brush header,.chart-brush footer{display:flex;position:static;gap:12px;justify-content:space-between;align-items:center;background:none;padding:18px 22px;height:auto;flex-wrap:wrap}
      .chart-brush header{border-bottom:1px solid var(--fs-stroke-subtle)}
      .chart-brush footer{border-top:1px solid var(--fs-stroke-subtle)}
      .chart-brush footer p{flex:1;min-width:150px}
      .chart-brush-main{display:grid;grid-template-columns:minmax(235px,29%) minmax(0,1fr);gap:20px;padding:16px 22px;overflow:auto;min-height:0}
      @media(max-height:740px){.chart-brush header,.chart-brush footer{padding-block:10px}.chart-brush-main{padding-block:12px}}
      .chart-brush-left,.chart-brush-right{display:flex;flex-direction:column;gap:12px;min-width:0}
      .chart-brush-left{border-right:1px solid var(--fs-stroke-subtle);padding-right:18px}
      .chart-brush label{display:flex;align-items:center;gap:7px;margin:0;min-width:0;font-size:13px;line-height:1.4;cursor:pointer}
      .chart-brush button,.chart-brush select{min-height:32px;max-width:100%;font-size:13px}
      .chart-brush .chart-brush-left>select{width:100%;text-overflow:ellipsis}
      .chart-brush input[type=checkbox]{width:16px;height:16px;flex:0 0 16px;margin:0;accent-color:var(--fs-accent)}
      .chart-brush-target-heading,.chart-brush-options,.chart-brush-target{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
      .chart-brush-options{gap:10px 20px;padding:6px 0}
      .chart-brush-target-heading{justify-content:space-between}
      .chart-brush-targets{max-height:min(330px,42vh);overflow:auto;display:grid;align-content:start;gap:6px}
      .chart-brush-target{padding:8px;border:1px solid var(--fs-stroke-subtle);border-radius:7px;flex-wrap:nowrap}
      .chart-brush-target.is-active{border-color:var(--fs-accent)}
      .chart-brush-target label{flex:1}
      .chart-brush-target span{display:block;overflow-wrap:anywhere}
      .chart-brush-target small{display:block;color:var(--fs-text-secondary);font-size:12px;margin-top:3px}
      .chart-brush-target img{width:58px;height:46px;background:white;object-fit:contain;border-radius:4px;pointer-events:none}
      .chart-brush-saved{font-size:13px;line-height:1.6}
      .chart-brush-saved summary{cursor:pointer;color:var(--fs-accent-text)}
      .chart-brush-saved input{max-width:100%;margin-block:5px}
      .chart-brush-saved p[role=status]{font-weight:600}
      .chart-brush-target button{padding:2px 6px;font-size:12px}
      .chart-brush-views{display:grid;gap:10px;grid-template-columns:1fr 1fr}
      .chart-brush-views figure{margin:0;min-width:0}
      .chart-brush-views figcaption{font-size:13px;font-weight:600;margin-bottom:7px}
      .chart-brush-views figure>svg{display:block;width:100%;height:clamp(145px,26vh,285px);padding:8px;background:white;border-radius:6px;pointer-events:none}
      .chart-brush-colours{display:flex;flex-wrap:wrap;gap:12px;overflow-wrap:anywhere}
      .chart-brush-colours span{display:flex;align-items:center;gap:5px;font-size:13px;max-width:100%}
      .chart-brush-colours i{width:15px;height:15px;border-radius:4px;flex:none;border:1px solid var(--fs-stroke-default)}
      .chart-brush [hidden]{display:none!important}
      .chart-brush .chart-brush-apply{background:var(--fs-accent);color:var(--fs-on-accent);font-weight:600}
      @media(max-width:720px){
        .chart-brush-main{grid-template-columns:1fr;padding:16px;gap:14px}
        .chart-brush-left{border:0;padding:0}
        .chart-brush-targets{max-height:155px}
        .chart-brush header,.chart-brush footer{padding:14px}
        .chart-brush button,.chart-brush select{min-height:40px}
        .chart-brush-views figure>svg{height:165px}
      }`;
    document.head.append(style);
    const name=()=>host.en()?'Chart format painter':'整图格式刷';
    for(const [id,anchor]of [['chartStylePainter','fontTargetInfo'],['chartStylePalette','palettes']]){
      const before=document.getElementById(anchor);if(!before)continue;
      const open=el('button','chart-brush-open',name());open.id=id;open.setAttribute('aria-haspopup','dialog');
      open.onclick=()=>show();before.before(open);
      document.getElementById('language')?.addEventListener('change',()=>{open.textContent=name();});
    }
    function show(){
      if(document.getElementById('chartStyleDialog'))return;
      const t=(zh,en)=>host.en()?en:zh;
      const session=host.session();
      if(!session)return host.say(t('请先结束预览或退出原图对照。','Finish the current preview or leave comparison mode first.'));
      const {base,selected,selection,blocked,panelName}=session;
      const labels={
        typography:t('字体与字号','Type & size'),axes:t('轴线与刻度线','Axes & ticks'),
        marks:t('样本点与误差棒','Points & error bars'),groups:t('同名分组配色','Matching group colours'),
        locked:t('已锁定','Locked'),draft:t('数据尚未确认','Pending data changes'),
        unsupported:t('无可匹配样式','Unsupported'),same:t('已一致或不适用','Same or not applicable')
      };
      const title=id=>(base.order.indexOf(id)+1)+' · '+panelName(id);
      const dlg=el('dialog','chart-brush'),header=el('header'),head=el('div'),heading=el('h2','',name());
      dlg.id='chartStyleDialog';heading.id='chartStyleHeading';dlg.setAttribute('aria-labelledby',heading.id);
      head.append(heading,el('p','',t('选一张参考图，再勾选目标小图。只应用样式，保留数据、图中文字和统计结果。','Choose a reference and target panels. Data, labels and statistics stay unchanged.')));
      header.append(head);
      const main=el('div','chart-brush-main'),left=el('div','chart-brush-left'),right=el('div','chart-brush-right');
      const source=el('select'),sourceTitle=el('label','',t('参考小图','Reference panel'));
      source.id='chartStyleSource';sourceTitle.htmlFor=source.id;
      for(const id of base.order){
        const opt=el('option','',title(id));opt.value=id;opt.disabled=!!blocked(id,true);source.append(opt);
      }
      const available=base.order.filter(id=>!blocked(id,true));
      source.value=available.includes(selected)?selected:(available[0]||'');
      const targetHeading=el('div','chart-brush-target-heading'),all=el('button','',t('全选','Select all')),targets=el('div','chart-brush-targets');
      targetHeading.append(el('h3','',t('目标小图','Target panels')),all);
      const presets=el('details','chart-brush-saved'),presetName=el('input'),keep=el('button','',t('保存样式','Save style')),remove=el('button','',t('删除选中样式','Remove chosen style')),message=el('p');
      message.setAttribute('role','status');
      presetName.maxLength=40;presetName.placeholder=t('样式名称','Style name');presetName.id='chartBrushName';keep.id='chartBrushSave';
      presetName.setAttribute('aria-label',presetName.placeholder);
      presets.append(el('summary','',t('跨工程复用样式','Reuse across projects')),
        el('p','',t('仅保存勾选的样式。勾选配色时会保存组名。可在参考小图列表选用。','Store checked settings locally. Colour settings include group names. Choose a saved reference above.')),presetName,keep,remove,message);
      const storage='studio-chart-brush-recipes',saved=el('optgroup');saved.label=t('本机样式','Local styles');
      let recipes=[];
      try{
        const entries=JSON.parse(localStorage.getItem(storage));
        if(Array.isArray(entries))recipes=entries.filter(e=>typeof e?.name==='string'&&e?.settings).slice(0,20);
      }catch{/* The regular painter does not need local storage. */}
      const presetIndex=()=>/^style#\d+$/.test(source.value)?Number(source.value.slice(6)):-1;
      const syncOptions=()=>{
        saved.replaceChildren();
        recipes.forEach(({name},i)=>{const opt=el('option','',name);opt.value='style#'+i;saved.append(opt);});
        if(recipes.length)source.append(saved);else saved.remove();
      };
      syncOptions();
      function persist(entries){
        try{localStorage.setItem(storage,JSON.stringify(entries));}
        catch{message.textContent=t('本机样式存储不可用或已满。','Local storage is full or unavailable.');return false;}
        recipes=entries;syncOptions();return true;
      }
      const thumbLabel=el('label'),thumb=el('input');thumb.type='checkbox';thumb.id='chartBrushThumbs';
      thumbLabel.append(thumb,el('span','',t('显示目标缩略图','Target thumbnails')));
      left.append(sourceTitle,source,presets,targetHeading,thumbLabel,targets);
      const options=el('div','chart-brush-options'),choices=new Map();
      for(const role of roles){
        const label=el('label'),box=el('input');box.type='checkbox';box.checked=true;box.dataset.brush=role;
        label.append(box,el('span','',labels[role]));options.append(label);choices.set(role,box);
      }
      const titleRow=el('h3'),views=el('div','chart-brush-views'),report=el('p'),colours=el('div','chart-brush-colours');
      right.append(el('h3','',t('复制内容','Copy settings')),options,titleRow,views,report,colours,
        el('p','',t('按文字类别匹配主要字体与字号。分组色只按明确的分组名称匹配。点和误差棒沿用小图的样式设置。','Matches type by text role and colours by explicit group name. Mark settings apply at panel level.')));
      main.append(left,right);
      const footer=el('footer'),status=el('p'),cancel=el('button','',t('取消','Cancel')),apply=el('button','chart-brush-apply',t('应用样式','Apply style'));
      status.setAttribute('role','status');footer.append(status,cancel,apply);dlg.append(header,main,footer);
      const rows=new Map(),chosen=new Set(selection.filter(id=>id!==source.value&&!blocked(id)));
      let active,prepared;
      function preview(){
        views.replaceChildren();colours.replaceChildren();titleRow.textContent='';report.textContent='';
        const row=prepared.results.find(n=>n.id===active);
        for(const [id,r]of rows)r.tile.classList.toggle('is-active',id===active);
        if(!row){
          report.textContent=!source.value?t('没有可用的参考图。','No reference panel is available.'):
            base.order.length<2&&presetIndex()<0?t('请先在组图中加入第二张小图或选择本机样式。','Add a second panel or select a local style.'):
            t('勾选目标小图后，在这里比较应用前后的效果。','Select a target panel to compare its appearance here.');
          return;
        }
        titleRow.textContent=title(active);
        const parts=[row.changed.map(k=>labels[k]).join(' · ')];
        if(row.skipped?.length)parts.push(t('已一致或不适用','Same or not applicable')+' · '+row.skipped.map(k=>labels[k]).join(' · '));
        report.textContent=parts.filter(Boolean).join(' / ')||labels[row.reason];
        try{
          for(const [state,caption]of [[base,t('当前','Before')],[prepared.next,t('应用后','After')]]){
            const fig=el('figure'),svg=session.preview(active,state);
            fig.append(el('figcaption','',caption),svg);views.append(fig);
          }
        }catch{views.replaceChildren();report.textContent=t('无法预览，请取消选择此图。','Preview unavailable. Deselect this panel.');apply.disabled=true;}
        for(const change of row.details||[]){
          const label=el('span'),a=el('i'),b=el('i');a.style.backgroundColor=change.before;b.style.backgroundColor=change.after;
          label.append(change.name,a,'→',b);label.title=change.before+' → '+change.after;colours.append(label);
        }
      }
      function update(){
        apply.disabled=true;
        const features=[...choices].filter(([,box])=>box.checked).map(([k])=>k);
        const ids=[...rows].filter(([,v])=>v.box.checked).map(([k])=>k);
        try{
          const i=presetIndex(),sourceInfo=i>=0?recipeInfo(recipes[i].settings,session.valid):source.value&&session.read(source.value);
          prepared=plan(session,base,sourceInfo,ids,features);
          session.validate(prepared.next);
        }catch{prepared=null;status.textContent=t('无法核实这些样式，请更换参考图或缩小选择范围。','Cannot verify these settings. Try a different reference or fewer targets.');views.replaceChildren();return;}
        for(const [id,r]of rows){
          const result=prepared.results.find(n=>n.id===id),reason=blocked(id)||result?.reason;
          r.note.textContent=labels[reason]||(result?t('将应用 ','Will apply ')+result.changed.length+t(' 项',' settings'):'');
          r.inspect.hidden=!r.box.checked;
        }
        all.disabled=![...rows.values()].some(v=>!v.box.disabled);
        all.textContent=[...rows.values()].every(v=>v.box.disabled||v.box.checked)?t('清空','Clear'):t('全选','Select all');
        const n=prepared.count;
        status.textContent=t('将更新 '+n+' 张小图，可一次撤销。','Panels to update · '+n+'. Undo in one step.');
        if(!features.length)status.textContent=t('请至少选择一项样式。','Choose at least one setting.');
        apply.disabled=!n;
        if(!ids.includes(active))active=ids[0];
        preview();
      }
      const thumbnails=new Set();
      function clearThumbnails(){
        for(const url of thumbnails)URL.revokeObjectURL(url);
        thumbnails.clear();
      }
      function rebuild(){
        clearThumbnails();
        remove.disabled=presetIndex()<0;keep.disabled=!source.value||presetIndex()>=0;
        targets.replaceChildren();rows.clear();chosen.delete(source.value);
        for(const id of base.order){
          if(id===source.value)continue;
          const tile=el('div','chart-brush-target'),line=el('label'),box=el('input'),caption=el('span','',title(id)),note=el('small'),inspect=el('button','',t('查看','View'));
          box.type='checkbox';box.dataset.brushTarget=id;box.disabled=!!blocked(id);box.checked=!box.disabled&&chosen.has(id);
          caption.append(note);line.append(box);
          if(thumb.checked&&!box.disabled){
            try{
              const svg=session.preview(id,base),url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml'}));
              thumbnails.add(url);
              const img=el('img');img.alt='';img.loading='lazy';img.src=url;line.append(img);
            }catch{/* The plain labelled selector remains available. */}
          }
          line.append(caption);tile.append(line,inspect);targets.append(tile);rows.set(id,{tile,box,note,inspect});
          box.onchange=()=>{if(box.checked){chosen.add(id);active=id;}else chosen.delete(id);update();};
          inspect.onclick=()=>{active=id;preview();};
        }
        update();
      }
      cancel.onclick=()=>dlg.close();
      dlg.addEventListener('close',()=>{clearThumbnails();dlg.remove();},{once:true});
      source.onchange=()=>{message.textContent='';rebuild();};options.onchange=update;thumb.onchange=rebuild;
      keep.onclick=()=>{
        const title=presetName.value.trim(),features=[...choices].filter(([,b])=>b.checked).map(([k])=>k);
        if(!title||recipes.some(r=>r.name===title)||recipes.length>=20)return void(message.textContent=t('请输入新名称，最多存 20 个样式。','Use a new name. Up to 20 styles can be saved.'));
        if(!features.length)return void(message.textContent=t('请勾选要保存的样式。','Select settings to save.'));
        try{
          const settings=styleRecipe(session.read(source.value),features);
          if(persist([...recipes,{name:title,settings}])){
            presetName.value='';message.textContent=t('已保存到本机。','Saved locally.');
          }
        }catch{message.textContent=t('无法读取参考图样式。','Cannot read reference style.');}
      };
      remove.onclick=()=>{
        const i=presetIndex();if(i<0)return;
        if(persist(recipes.filter((_,j)=>j!==i))){
          source.value=available[0]||'';rebuild();message.textContent=t('已删除本机样式。','Local style removed.');
        }
      };
      all.onclick=()=>{
        const check=[...rows.values()].some(r=>!r.box.disabled&&!r.box.checked);
        for(const [id,r]of rows)if(!r.box.disabled){r.box.checked=check;if(check)chosen.add(id);else chosen.delete(id);}
        update();
      };
      apply.onclick=()=>{
        if(!prepared?.count||apply.disabled)return;
        if(!session.commit(prepared.next,t('已应用整图样式','Chart styles applied'))){
          status.textContent=t('工程已变化或无法应用，请关闭后重新选择。','The project changed or cannot be updated. Close and select again.');apply.disabled=true;return;
        }
        dlg.close();
      };
      document.body.append(dlg);rebuild();dlg.showModal();
    }
  }
  return {groupChannels,read,matchGroups,marks,plan,mount,styleRecipe,recipeInfo};
})();
if(typeof module!=='undefined'&&module.exports)module.exports.chartPainter=StudioChartPainter;
