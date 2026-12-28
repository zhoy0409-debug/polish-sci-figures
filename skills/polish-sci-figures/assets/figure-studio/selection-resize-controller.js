/* Canvas presentation resizing. One pointer gesture produces one history entry. */
'use strict';
const StudioSelectionResize=(()=>{
  const NS='http://www.w3.org/2000/svg',I=[1,0,0,1,0,0];
  const core=()=>typeof StudioSelectionTransform!=='undefined'?StudioSelectionTransform:require('./selection-transform.js');
  const array=m=>m?Array.isArray(m)?[...m]:[m.a,m.b,m.c,m.d,m.e,m.f]:[...I];
  const attr=m=>'matrix('+m.join(' ')+')';
  const handles=['nw','n','ne','e','se','s','sw','w'];
  function create(config){
    const {svg,geometry:l}=config,G=core(),doc=svg.ownerDocument,t=config.t||((s)=>s);
    const layer=doc.createElementNS(NS,'g');layer.dataset.editorSelectionResize='true';layer.style.pointerEvents='none';svg.append(layer);
    let gesture=null,frame=0,disposed=false,displayedSelection=[];
    const raf=fn=>(config.requestAnimationFrame||requestAnimationFrame)(fn),caf=id=>(config.cancelAnimationFrame||cancelAnimationFrame)(id);
    const matrix=node=>array(node?.getScreenCTM?.());
    const own=node=>array(node.transform?.baseVal?.consolidate()?.matrix);
    const rootMatrix=()=>matrix(svg);
    const point=e=>G.applyPoint(G.inverse(rootMatrix()),{x:e.clientX,y:e.clientY});
    const screenBox=node=>{
      const target=node.querySelector?.('[data-inset-frame]')||node,b=target.getBoundingClientRect(),m=G.inverse(rootMatrix());
      const a=G.applyPoint(m,{x:b.left,y:b.top}),z=G.applyPoint(m,{x:b.right,y:b.bottom});
      return {x:Math.min(a.x,z.x),y:Math.min(a.y,z.y),width:Math.abs(z.x-a.x),height:Math.abs(z.y-a.y)};
    };
    const union=boxes=>boxes.length?{x:Math.min(...boxes.map(b=>b.x)),y:Math.min(...boxes.map(b=>b.y)),width:Math.max(...boxes.map(b=>b.x+b.width))-Math.min(...boxes.map(b=>b.x)),height:Math.max(...boxes.map(b=>b.y+b.height))-Math.min(...boxes.map(b=>b.y))}:null;
    function contentBox(item){
      const panel=item.el.closest('[data-panel]'),page=screenBox(panel),backgrounds=[],boxes=[];
      for(const node of item.el.querySelectorAll('text,path,rect,circle,ellipse,line,polyline,polygon,use,image')){
        if(node.closest('defs,clipPath,mask,pattern,symbol')||node.closest('text')!==node&&node.localName==='tspan')continue;
        let hidden=false;for(let n=node;n&&n!==item.el;n=n.parentElement){const style=getComputedStyle(n);if(style.display==='none'||style.visibility==='hidden'||Number(style.opacity)===0){hidden=true;break;}}
        if(hidden)continue;
        const b=screenBox(node);if(!Object.values(b).every(Number.isFinite)||!b.width&&!b.height)continue;
        const style=getComputedStyle(node),white=/^(?:white|#fff(?:fff)?|rgb\(\s*255[, ]+255[, ]+255\s*\))$/i.test(style.fill),unpainted=style.fill==='none'&&style.stroke==='none';
        const knownPage=/(?:^|-)patch_1$/.test(node.parentElement?.id||'')&&/(?:^|-)figure_1$/.test(node.parentElement?.parentElement?.id||'');
        if(knownPage||white&&['none',''].includes(style.stroke)&&b.width>=page.width*.95&&b.height>=page.height*.95){if(node.dataset.key)backgrounds.push(node.dataset.key);continue;}
        if(!unpainted||node.localName==='text'||node.localName==='image')boxes.push(b);
      }
      item.backgroundKeys=backgrounds;return union(boxes)||screenBox(item.el);
    }
    function selected(){
      const s=config.state(),items=(config.selection()||[]).filter(item=>item.el?.isConnected!==false&&!item.locked&&!(item.kind==='overlay'?s.overlays?.find(a=>a.id===item.id)?.locked:s.panels[item.id]?.locked));
      const elements=new Set(items.map(item=>item.el)),seen=new Set(),movable=items.filter(item=>{
        if(item.el.localName==='tspan'||seen.has(item.el)||item.kind==='element'&&s.panels[item.id]?.lockedElements?.[item.vi]?.includes(item.key))return false;
        seen.add(item.el);for(let parent=item.el.parentElement;parent&&parent!==svg;parent=parent.parentElement)if(elements.has(parent))return false;return true;
      }),imageOwners=new Map();
      for(const item of movable)if(item.kind==='element'&&item.el.localName==='image'){const panel=item.el.closest('[data-panel]');if(!imageOwners.has(panel))imageOwners.set(panel,new Set());imageOwners.get(panel).add(item.key);}
      return movable.filter(item=>{
        const owner=item.el.closest('[data-scale-owner]');
        // The owned scale bar already follows its image. Selecting both the
        // image and a bar label must not apply the same gesture twice.
        return !owner||!imageOwners.get(owner.closest('[data-panel]'))?.has(owner.dataset.scaleOwner);
      });
    }
    const bounds=items=>union(items.map(item=>item.kind==='content'?contentBox(item):screenBox(item.kind==='overlay'?(item.el.firstElementChild||item.el):item.el)));
    const handlePoint=(b,handle)=>({x:handle.includes('w')?b.x:handle.includes('e')?b.x+b.width:b.x+b.width/2,y:handle.includes('n')?b.y:handle.includes('s')?b.y+b.height:b.y+b.height/2});
    function handlePadding(items,b,ux,uy){
      if(gesture)return gesture.handlePadding;
      const item=items.length===1&&items[0],text=item&&(item.el.localName==='text'||item.kind==='label'||item.kind==='overlay'&&config.state().overlays?.find(a=>a.id===item.id)?.type==='text');
      // The 18px hit areas otherwise cover a small text line completely. Keep
      // its actual glyph box available for selection, dragging and double-click
      // editing; handles stay easy to acquire immediately outside that box.
      return text&&(b.width/ux<24||b.height/uy<24)?{x:10*ux,y:10*uy}:{x:0,y:0};
    }
    function refresh(known=null){
      if(disposed||config.enabled?.()===false){layer.replaceChildren();displayedSelection=[];return;}
      // During a gesture the captured box and affine action are authoritative.
      // Remeasuring every selected SVG object here causes synchronous layout and
      // repeats parent/child filtering on every pointer frame.
      const captured=known?.state===config.state()?known:null,items=gesture?gesture.items:captured?.items||selected();displayedSelection=items;
      const action=gesture?.action,b=action?{x:gesture.bounds.x*action[0]+action[4],y:gesture.bounds.y*action[3]+action[5],width:gesture.bounds.width*action[0],height:gesture.bounds.height*action[3]}:gesture?gesture.bounds:captured?.bounds||bounds(items);
      if(!b||!Object.values(b).every(Number.isFinite)||!b.width&&!b.height){layer.replaceChildren();return;}
      const screen=svg.getBoundingClientRect(),ux=l.width/screen.width,uy=l.height/screen.height,padding=handlePadding(items,b,ux,uy);
      let rect=layer.firstElementChild;if(!rect){rect=doc.createElementNS(NS,'rect');rect.setAttribute('class','selection-transform-outline');layer.append(rect);}
      for(const [k,v]of Object.entries(b))rect.setAttribute(k,v);rect.setAttribute('vector-effect','non-scaling-stroke');layer.append(rect);
      const allowed=config.resizeHandles?.(items)||handles;
      for(const handle of handles){
        if(!allowed.includes(handle)||!b.width&&/[ew]/.test(handle)||!b.height&&/[ns]/.test(handle)){layer.querySelector(`[data-selection-resize="${handle}"]`)?.remove();continue;}
        const anchor=handlePoint(b,handle),x=anchor.x+(handle.includes('w')?-padding.x:handle.includes('e')?padding.x:0),y=anchor.y+(handle.includes('n')?-padding.y:handle.includes('s')?padding.y:0);
        let group=layer.querySelector(`[data-selection-resize="${handle}"]`);
        if(!group){group=doc.createElementNS(NS,'g');group.dataset.selectionResize=handle;group.style.pointerEvents='all';group.style.cursor=({n:'ns',s:'ns',e:'ew',w:'ew',nw:'nwse',se:'nwse',ne:'nesw',sw:'nesw'})[handle]+'-resize';group.append(doc.createElementNS(NS,'title'));for(const hit of [true,false]){const node=doc.createElementNS(NS,'rect');node.setAttribute('class',hit?'selection-resize-hit':'selection-resize-handle');node.setAttribute('vector-effect','non-scaling-stroke');group.append(node);}layer.append(group);}
        group.firstElementChild.textContent=t('拖动角点等比缩放；边点调整宽高；Shift 切换比例；Alt 围绕中心');
        [...group.querySelectorAll('rect')].forEach((node,index)=>{const size=index===0?18:8;for(const [k,v]of Object.entries({x:x-size*ux/2,y:y-size*uy/2,width:size*ux,height:size*uy,rx:2*ux}))node.setAttribute(k,v);});
      }
    }
    function capture(items){
      const inverse=G.inverse(rootMatrix()),s=config.state();
      const picked=new Set(items.map(item=>item.el)),caps=new Map(),parents=new Map(),spaces=new Map();
      for(const node of svg.querySelectorAll('[data-studio-error-owner]')){const owner=node.getAttribute('data-studio-error-owner');if(!caps.has(owner))caps.set(owner,[]);caps.get(owner).push(node);}
      const snapshot=el=>{const owner=el.parentElement;if(!parents.has(owner)){const parent=G.multiply(inverse,matrix(owner));parents.set(owner,{parent,parentInverse:G.inverse(parent)});}return {el,transform:el.getAttribute('transform'),own:own(el),...parents.get(owner)};};
      return items.map(item=>{
        const result={...item,...snapshot(item.el),attached:[]};
        if(item.kind==='element'||item.kind==='content'){
          const panel=item.el.closest('[data-panel]'),family=(item.kind==='content'?'content':'element')+(item.el.closest('[data-layout-lock-released]')?'-released':'');
          if(!spaces.has(panel))spaces.set(panel,new Map());const panelSpaces=spaces.get(panel);
          if(!panelSpaces.has(family)){
            const vb=panel.getAttribute('viewBox').trim().split(/[\s,]+/).map(Number),unit=config.presentationUnit?.(item,panel)??vb[2]/parseFloat(panel.getAttribute('width'));
            if(!Number.isFinite(unit)||unit<=0)throw Error('Object presentation units are invalid.');
            const space=item.kind==='content'?panel:(panel.querySelector('[data-panel-content]')||panel);
            // Saved actions use the source renderer's pt basis. A manually
            // fitted viewport can be larger/smaller than that source; deriving
            // units from its displayed width would make the next render jump.
            const value=G.multiply(G.multiply(inverse,matrix(space)),[unit,0,0,unit,0,0]);panelSpaces.set(family,{space:value,spaceInverse:G.inverse(value)});
          }
          Object.assign(result,panelSpaces.get(family));
          const props=s.panels[item.id].edits?.[item.vi]?.[item.key]||{};
          result.saved=item.kind==='content'?s.panels[item.id].contentTransforms?.[item.vi]||I:G.multiply([1,0,0,1,+(props['offset-x']||0),+(props['offset-y']||0)],props['object-transform']?JSON.parse(props['object-transform']):I);
          if(item.kind==='element'&&item.el.localName==='image')result.attached=[...panel.querySelectorAll('[data-scale-owner]')].filter(node=>node.dataset.scaleOwner===item.key&&node.closest('[data-panel]')===panel&&!node.closest('defs,clipPath,mask,pattern,symbol')&&!items.some(other=>other.el===node||other.el.contains(node))).map(snapshot);
          if(item.kind==='element')for(const node of caps.get(item.key)||[])if(node.closest('[data-panel]')===panel&&!picked.has(node)&&!items.some(other=>other.el.contains(node)))result.attached.push(snapshot(node));
        }
        result.semantic=config.captureResize?.(result);return result;
      });
    }
    const itemDelta=(item,action)=>core().multiply(core().multiply(item.spaceInverse||core().inverse(item.space),action),item.space);
    function persistAction(g,action){
      // Copy only the records changed by this gesture. Unrelated panels can
      // contain thousands of edits; they remain immutable and shared here.
      const next={...g.base,panels:{...g.base.panels}},sx=action[0],sy=action[3],panels=new Map(),overlays=new Map();
      const panelCopy=id=>{if(!panels.has(id)){const old=g.base.panels[id],p={...old,edits:{...old.edits},label:old.label?{...old.label}:old.label,contentTransforms:{...old.contentTransforms},contentBackgrounds:{...old.contentBackgrounds}};next.panels[id]=p;panels.set(id,p);}return panels.get(id);};
      const copiedVariants=new Map();
      for(const item of g.items){
        if(item.kind==='element'||item.kind==='content'){
          const delta=itemDelta(item,action),value=G.multiply(delta,item.saved),p=panelCopy(item.id);
          if(item.kind==='content'){p.contentTransforms||={};p.contentTransforms[item.vi]=value;p.contentBackgrounds||={};p.contentBackgrounds[item.vi]=[...new Set([...(p.contentBackgrounds[item.vi]||[]),...(item.backgroundKeys||[])])];}
          else{if(!copiedVariants.has(p))copiedVariants.set(p,new Set());if(!copiedVariants.get(p).has(item.vi)){p.edits[item.vi]={...p.edits[item.vi]};copiedVariants.get(p).add(item.vi);}const props=p.edits[item.vi][item.key]={...p.edits[item.vi][item.key]};if(config.persistResize?.(item,delta,next)!==true){props['object-transform']=JSON.stringify(value);delete props['offset-x'];delete props['offset-y'];}}
        }else if(item.kind==='overlay'){
          const a={...g.base.overlays.find(a=>a.id===item.id)};overlays.set(item.id,a);const space=config.overlayGeometry?.(a)||{width:l.width,height:l.height,dx:0,dy:0},start={x:a.x*space.width+(space.dx||0),y:a.y*space.height+(space.dy||0)},p=G.applyPoint(action,start);
          if(l.masterFrame)a.documentCoordinates=true;a.x=(p.x-(space.dx||0))/space.width;a.y=(p.y-(space.dy||0))/space.height;a.w*=sx;a.h*=sy;a.size*=sy;a.stroke*=Math.sqrt(sx*sy);if(a.type==='text')a.stretch=(a.stretch||1)*sx/sy;
        }else if(item.kind==='label'){
          const pos=l.positions.find(p=>p.id===item.id),box=pos.renderBox||pos,a=panelCopy(item.id).label,p=G.applyPoint(action,{x:box.x+box.width*a.x/100,y:box.y+box.height*a.y/100});
          a.x=(p.x-box.x)/box.width*100;a.y=(p.y-box.y)/box.height*100;a.size*=sy;a.stretch=(a.stretch||1)*sx/sy;
        }
      }
      if(overlays.size)next.overlays=g.base.overlays.map(a=>overlays.get(a.id)||a);return next;
    }
    function paint(){
      frame=0;const g=gesture;if(!g||!g.last||config.state()!==g.base)return;
      const e=g.last,mode=g.move?'move':config.aspect?.()||'auto',input=[e.clientX,e.clientY,!!e.shiftKey,!!e.altKey,mode];let action;
      // A release normally repeats the coordinates already painted by rAF.
      // Keep that exact validated snapshot instead of rebuilding every record,
      // touching every DOM node and running the preview hooks a second time.
      if(g.next&&g.paintedInput?.every((value,index)=>value===input[index]))return;
      if(g.move){const p=point(e),delta=config.snapMove?.(g.moveContext,p.x-g.origin.x,p.y-g.origin.y,e.altKey,e.shiftKey)||{dx:p.x-g.origin.x,dy:p.y-g.origin.y};action=[1,0,0,1,delta.dx,delta.dy];}
      else{const options={shiftKey:e.shiftKey,altKey:e.altKey,minSize:1,maxScale:100,guides:config.snapGuides?.()||{},snapThreshold:5*l.width/svg.getBoundingClientRect().width};if(mode!=='auto')options.lockAspect=mode==='locked';const p=point(e),resizePoint={x:p.x-g.resizeOffset.x,y:p.y-g.resizeOffset.y},resize=G.resizeBox(g.bounds,g.handle,resizePoint,options);action=resize.matrix;config.onSnap?.(resize.snapped);}
      if(g.next&&g.action?.every((value,index)=>value===action[index])){g.paintedInput=input;return;}
      try{const next=persistAction(g,action);config.validate?.(next);
        for(const item of g.items){if(item.kind==='element'&&config.previewResize?.(item,itemDelta(item,action),next)===true)continue;for(const node of [item,...item.attached]){const local=G.multiply(G.multiply(G.multiply(node.parentInverse,action),node.parent),node.own);node.el.setAttribute('transform',attr(local));}}
        g.next=next;g.action=action;config.onPreview?.(next,{action,items:g.items,bounds:g.bounds});refresh();g.paintedInput=input;
      }catch(error){g.next=null;g.action=null;g.paintedInput=null;config.onError?.(error);}
    }
    function start(e){
      if(e.button!==0||disposed||gesture||config.enabled?.()===false)return;
      const handle=e.target.closest?.('[data-selection-resize]')?.dataset.selectionResize;
      if(!handle&&(e.ctrlKey||e.metaKey))return;
      // Ordinary canvas clicks must not scan a large selection. Only a real
      // resize handle or the already-displayed whole-content target can start.
      if(!handle&&!(displayedSelection.length===1&&displayedSelection[0].kind==='content'&&displayedSelection[0].el.contains(e.target)))return;
      const items=selected(),move=!handle&&items.length===1&&items[0].kind==='content'&&items[0].el.contains(e.target);
      if(!handle&&!move)return;const b=bounds(items);if(!b)return;
      e.preventDefault();e.stopImmediatePropagation();const origin=point(e),anchor=handle?handlePoint(b,handle):origin,screen=svg.getBoundingClientRect(),padding=handlePadding(items,b,l.width/screen.width,l.height/screen.height);
      // Resize from pointer displacement, not the outside hit target's absolute
      // coordinates. This also prevents a jump when its edge is grabbed.
      try{gesture={items:capture(items),bounds:b,base:config.state(),origin,resizeOffset:{x:origin.x-anchor.x,y:origin.y-anchor.y},handlePadding:padding,screen:{x:e.clientX,y:e.clientY},pointerId:e.pointerId,handle,move,moveContext:move?config.captureMove?.(items):null,moved:false,next:null};svg.setPointerCapture(e.pointerId);svg.classList.add('is-resizing-selection');}catch(error){gesture=null;config.onError?.(error);}
    }
    function move(e){if(!gesture||e.pointerId!==gesture.pointerId)return;e.preventDefault();e.stopImmediatePropagation();if(e.buttons===0){cancel();return;}gesture.moved ||= Math.hypot(e.clientX-gesture.screen.x,e.clientY-gesture.screen.y)>2;if(!gesture.moved)return;gesture.last={clientX:e.clientX,clientY:e.clientY,shiftKey:e.shiftKey,altKey:e.altKey};if(!frame)frame=raf(paint);}
    function finish(e){
      if(!gesture||e.pointerId!==gesture.pointerId)return;e.preventDefault();e.stopImmediatePropagation();if(frame)caf(frame);frame=0;
      if(gesture.moved){gesture.last={clientX:e.clientX,clientY:e.clientY,shiftKey:e.shiftKey,altKey:e.altKey};paint();}
      const g=gesture;gesture=null;svg.classList.remove('is-resizing-selection');if(svg.hasPointerCapture?.(e.pointerId))svg.releasePointerCapture(e.pointerId);let committed=false;
      if(g.moved&&g.next&&config.state()===g.base){const label=g.move?'已移动图内内容':g.items[0].kind==='content'?'已缩放整张小图':'已缩放所选对象';try{committed=config.commit(g.next,t(label))===true;if(!committed)restore(g);}catch(error){restore(g);config.onError?.(error);}}else restore(g);
      const finalBounds=committed&&g.action?{x:g.bounds.x*g.action[0]+g.action[4],y:g.bounds.y*g.action[3]+g.action[5],width:g.bounds.width*g.action[0],height:g.bounds.height*g.action[3]}:g.bounds;
      if(committed)refresh({state:config.state(),items:g.items,bounds:finalBounds});
      config.onSnap?.({});config.onFinish?.({committed,items:g.items,action:g.action,bounds:finalBounds});
    }
    function restore(g){for(const item of g?.items||[]){config.restoreResize?.(item,g.base);for(const node of [item,...item.attached])if(node.transform===null)node.el.removeAttribute('transform');else node.el.setAttribute('transform',node.transform);}if(g)config.onPreview?.(g.base);refresh();}
    function cancel(){if(!gesture)return false;if(frame)caf(frame);frame=0;const g=gesture;gesture=null;svg.classList.remove('is-resizing-selection');restore(g);if(svg.hasPointerCapture?.(g.pointerId))svg.releasePointerCapture(g.pointerId);config.onSnap?.({});return true;}
    const cancelEvent=e=>{if(gesture&&e.pointerId===gesture.pointerId){e.stopImmediatePropagation();cancel();}};
    for(const [event,handler]of [['pointerdown',start],['pointermove',move],['pointerup',finish],['pointercancel',cancelEvent],['lostpointercapture',cancelEvent]])svg.addEventListener(event,handler,true);
    function fitContent(){const items=selected();if(items.length!==1||items[0].kind!=='content')return false;const b=bounds(items),pos=l.positions.find(p=>p.id===items[0].id),box=pos.renderBox||pos;if(!b||b.width<=0||b.height<=0)return false;const pad=Math.min(10,box.width*.04,box.height*.04),scale=Math.min((box.width-pad*2)/b.width,(box.height-pad*2)/b.height),action=[scale,0,0,scale,box.x+box.width/2-(b.x+b.width/2)*scale,box.y+box.height/2-(b.y+b.height/2)*scale],g={base:config.state(),items:capture(items)};try{const next=persistAction(g,action);config.validate?.(next);return config.commit(next,t('已缩放整张小图'));}catch(error){config.onError?.(error);return false;}}
    // Match the displayed bounds, never the decoded pixel dimensions. Shrink
    // around each top centre so all images stay inside their previous bounds.
    function matchImageWidths(items,label){
      if(gesture||disposed||!config.enabled()||items.length<2)return false;
      const boxes=items.map(item=>screenBox(item.el));
      if(boxes.some(b=>!Object.values(b).every(Number.isFinite)||b.width<=0||b.height<=0))return false;
      const target=Math.min(...boxes.map(b=>b.width));
      let next=config.state(),changed=false;
      for(const [i,item] of capture(items).entries()){
        const b=boxes[i],k=target/b.width;
        if(1-k<1e-8)continue;
        const action=[k,0,0,k,(b.x+b.width/2)*(1-k),b.y*(1-k)];
        next=persistAction({base:next,items:[item]},action);
        changed=true;
      }
      if(!changed)return null;
      config.validate?.(next);
      // A command has no painted drag preview. Recompose from the committed state.
      return config.commit(next,label,true);
    }
    return {refresh,cancel,fitContent,matchImageWidths,isActive:()=>!!gesture,dispose(){cancel();disposed=true;layer.remove();for(const [event,handler]of [['pointerdown',start],['pointermove',move],['pointerup',finish],['pointercancel',cancelEvent],['lostpointercapture',cancelEvent]])svg.removeEventListener(event,handler,true);}};
  }
  return {create};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=StudioSelectionResize;
