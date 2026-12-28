/* ROI gestures and contextual controls. History stores geometry, never image bytes. */
'use strict';
const StudioImageInsetsController = (() => {
  const NS='http://www.w3.org/2000/svg';
  const copy=value=>JSON.parse(JSON.stringify(value));
  const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
  function create(host){
    const core=host.core||(typeof StudioImageInsets!=='undefined'?StudioImageInsets:null),UI=host.ui||(typeof StudioImageInsetsUI!=='undefined'?StudioImageInsetsUI:null);
    if(!core||!UI||!host.viewport)throw Error('Image inset controller dependencies are unavailable');
    const doc=host.viewport.ownerDocument,win=doc.defaultView;
    const t=(zh,en)=>String(host.language?.()||'zh').startsWith('en')?en:zh;
    const identity=s=>s?.inset?'inset:'+s.inset.id:s?.source?'source:'+JSON.stringify([s.source.panelId,s.source.variant,s.source.key]):'';
    const current=()=>host.selection?.()||{};
    const selectedSource=()=>current().source||current().inset?.source;
    let ui,armed=null,drag=null,calibrationPending=null,preview=null,serial=0,raf=0,overlay=null,destroyed=false,cancelling=false,previousCursor=null,previousTouchAction=null,fitNotice='';
    const listeners=[];
    function listen(target,type,handler,options){target.addEventListener(type,handler,options);listeners.push(()=>target.removeEventListener(type,handler,options));}
    function textError(error){
      const errors={source:'The linked source image is unavailable or unsupported.',pixels:'The original image dimensions changed or cannot be verified.',transform:'This image transform cannot be mapped reliably to original pixels.',geometry:'The image or inset dimensions are invalid.',clip:'The region is outside the visible source or uses unsupported clipping.',hidden:'The source image is hidden.',record:'The inset settings are invalid.',scale:'The scale bar exceeds the calibrated region.',aspect:'The image aspect ratio cannot be mapped reliably.',orientation:'Insets support quarter-turn rotations and flips. Restore other rotations or skew, or redraw the region if the source orientation changed.',animation:'Animated images are not supported. Choose a static source image.','scale-display':'The inset is too small to show the complete scale bar. Enlarge the inset before exporting.'};
      const decodeErrors={'正在读取其他原图，请稍后再试。':'Other source images are being read. Please try again shortly.','原图像素无法读取。':'The source image pixels could not be read.','原图读取超时，请重新选择图片。':'Reading the source image timed out. Select it again.','原图方向或像素尺寸无法可靠确认。':'The source image orientation or pixel dimensions could not be verified.'};
      return String(host.language?.()||'zh').startsWith('en')?(errors[error?.code]||decodeErrors[error?.message]||error?.message||'The image inset operation could not be completed.'):(error?.message||'局部放大操作未完成。');
    }
    function report(error){host.say?.(textError(error));}
    function sourceDOM(source){
      const root=host.root(),p=host.state()?.panels?.[source?.panelId];
      if(!source||!root||!p||p.variant!==source.variant)throw Object.assign(Error(t('未找到局部放大的原图。','The linked source image is unavailable.')),{code:'source'});
      const panels=[...root.querySelectorAll('[data-panel]')].filter(n=>n.getAttribute('data-panel')===source.panelId);
      const images=panels.length===1?[...panels[0].querySelectorAll('image[data-key]')].filter(n=>n.getAttribute('data-key')===source.key&&!n.closest('[data-inset-content]')):[];
      if(images.length!==1)throw Object.assign(Error('Source image is unavailable'),{code:'source'});return images[0];
    }
    function context(){return {state:host.state(),project:host.project(),selection:identity(current())};}
    function unchanged(value){return !destroyed&&value?.state===host.state()&&value.project===host.project()&&value.selection===identity(current())&&!current().locked;}
    function prototype(source,dimensions,roi){return {id:'annotation-0',type:'inset',x:0,y:0,w:.1,h:.1,source:{panelId:source.panelId,variant:source.variant,key:source.key,widthPx:dimensions.widthPx,heightPx:dimensions.heightPx,...(source.orientation?{orientation:source.orientation}:{})},roi,connector:true,showScale:true};}
    function sourceProbe(source,image,dimensions){
      const rect=core.imageRect(image,dimensions.widthPx,dimensions.heightPx),a=prototype({...source,orientation:core.sourceOrientation(image,host.root())},dimensions,{...rect.visible});
      core.sourceInfo(a,host.root(),{checkVisibility:false});return {a,rect};
    }
    function clearPaint(){if(raf){win.cancelAnimationFrame(raf);raf=0;}overlay?.remove();overlay=null;}
    function clearGesture(){const old=drag;drag=null;armed=null;clearPaint();if(previousCursor!==null){host.viewport.style.cursor=previousCursor;host.viewport.style.touchAction=previousTouchAction;previousCursor=previousTouchAction=null;}if(old)try{host.viewport.releasePointerCapture(old.pointerId);}catch{}}
    function cancelPreview(){if(!preview)return;preview=null;host.repaint();}
    function cancelCalibration(){calibrationPending=null;clearPaint();}
    function cancel(){if(cancelling)return;cancelling=true;serial++;clearGesture();calibrationPending=null;cancelPreview();ui?.cancel();cancelling=false;}
    async function begin(mode,source,insetId,factor=2){
      cancel();host.beforePreview?.();host.cancelOtherGestures?.();if(destroyed||current().locked)return false;
      const token=++serial,owner=context();
      try{
        const image=sourceDOM(source),dimensions=await core.decodeSource(image);
        if(token!==serial||!unchanged(owner))return false;
        const currentImage=sourceDOM(source);if(currentImage!==image)return false;
        const {a,rect}=sourceProbe(source,image,dimensions);
        armed={...owner,mode,source:a.source,rect,image,insetId,factor:[2,3,4].includes(+factor)?+factor:2};
        previousCursor=host.viewport.style.cursor;previousTouchAction=host.viewport.style.touchAction;host.viewport.style.cursor='crosshair';host.viewport.style.touchAction='none';host.say?.(mode==='roi'?t('在原图内拖动框选放大区域；按 Esc 取消。','Drag a region inside the source image; press Esc to cancel.'):t('沿原图比例尺划线；按 Esc 取消。','Trace along the source scale bar; press Esc to cancel.'));return true;
      }catch(error){if(token===serial&&unchanged(owner))report(error);return false;}
    }
    function pixelPoint(event,value){
      const image=sourceDOM(value.source),m=image.getScreenCTM?.();if(!m)throw Object.assign(Error('Source transform is unavailable'),{code:'transform'});
      const p=core.point(core.inverse(m),{x:event.clientX,y:event.clientY}),r=value.rect;
      return {x:(p.x-r.x)/r.width,y:(p.y-r.y)/r.height};
    }
    function inBounds(p,b){return p.x>=b.x&&p.y>=b.y&&p.x<=b.x+b.w&&p.y<=b.y+b.h;}
    function bounded(p,b){return {x:clamp(p.x,b.x,b.x+b.w),y:clamp(p.y,b.y,b.y+b.h)};}
    function suppress(event){event.preventDefault();event.stopImmediatePropagation();}
    function paint(){
      raf=0;if(!drag||!unchanged(drag))return;
      try{
        const root=host.root(),r=drag.rect,m=core.relativeMatrix(sourceDOM(drag.source),root),a=drag.start,b=drag.end;
        const points=drag.mode==='roi'?[a,{x:b.x,y:a.y},b,{x:a.x,y:b.y}]:[a,b];
        if(!overlay||overlay.parentNode!==root){overlay?.remove();overlay=doc.createElementNS(NS,'g');overlay.setAttribute('data-inset-gesture','true');overlay.setAttribute('pointer-events','none');root.append(overlay);}
        const shape=doc.createElementNS(NS,drag.mode==='roi'?'polygon':'polyline');shape.setAttribute('points',points.map(p=>core.point(m,{x:r.x+p.x*r.width,y:r.y+p.y*r.height})).map(p=>`${p.x},${p.y}`).join(' '));shape.setAttribute('fill',drag.mode==='roi'?'#8dbaff22':'none');shape.setAttribute('stroke','#2d7ed6');shape.setAttribute('stroke-width','1.5');shape.setAttribute('vector-effect','non-scaling-stroke');overlay.replaceChildren(shape);
      }catch(error){cancel();report(error);}
    }
    function schedulePaint(){if(!raf)raf=win.requestAnimationFrame(paint);}
    function down(event){
      if(!armed&&!drag)return;
      if(drag&&event.pointerId!==drag.pointerId||event.isPrimary===false){suppress(event);cancel();return;}
      if(!armed||event.button!==0)return;suppress(event);
      if(!unchanged(armed)){cancel();return;}
      try{const p=pixelPoint(event,armed);if(!inBounds(p,armed.rect.visible))return;drag={...armed,pointerId:event.pointerId,start:p,end:p};try{host.viewport.setPointerCapture(event.pointerId);}catch{}schedulePaint();}catch(error){cancel();report(error);}
    }
    function move(event){
      if(!drag||event.pointerId!==drag.pointerId)return;suppress(event);if(!unchanged(drag)){cancel();return;}
      try{drag.end=bounded(pixelPoint(event,drag),drag.rect.visible);schedulePaint();}catch(error){cancel();report(error);}
    }
    function fitted(a,factor,keepPosition=false){
      fitNotice='';
      const info=core.sourceInfo(a,host.root()),g=host.geometry(a),p=info.polygon,size=core.displayPixels(a),edge=p[size.swapped?3:1],sourceWidth=Math.hypot(edge.x-p[0].x,edge.y-p[0].y);
      let width=sourceWidth*factor,height=width*size.height/size.width;
      if(!(width>0&&height>0&&g.width>0&&g.height>0))throw Object.assign(Error('Invalid inset size'),{code:'geometry'});
      const frame=g.frame||{x:0,y:0,width:g.width,height:g.height},minX=frame.x-(g.dx||0),minY=frame.y-(g.dy||0),fit=Math.min(1,frame.width/width,frame.height/height);width*=fit;height*=fit;
      let x=keepPosition?a.x*g.width:Math.max(...p.map(v=>v.x))-(g.dx||0)+10,y=keepPosition?a.y*g.height:Math.min(...p.map(v=>v.y))-(g.dy||0);
      if(!keepPosition&&x+width>minX+frame.width)x=Math.min(...p.map(v=>v.x))-(g.dx||0)-width-10;
      Object.assign(a,{x:clamp(x,minX,minX+frame.width-width)/g.width,y:clamp(y,minY,minY+frame.height-height)/g.height,w:width/g.width,h:height/g.height,...(g.frame?{documentCoordinates:true}:{})});
      if(fit<1-1e-8)fitNotice=t('放大图已适配画布，实际显示倍率为 ','Inset fitted to the canvas; actual magnification is ')+Number((factor*fit).toFixed(2))+'×';return a;
    }
    function makeInset(value){
      const a=value.start,b=value.end,roi={x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),w:Math.abs(b.x-a.x),h:Math.abs(b.y-a.y)};
      if(roi.w*value.source.widthPx<1||roi.h*value.source.heightPx<1)return false;
      const next=copy(host.state()),previous=value.insetId?next.overlays?.find(a=>a.id===value.insetId&&a.type==='inset'):null;
      if(value.insetId&&(!previous||previous.locked))return false;
      let number=Date.now();while(next.overlays?.some(a=>a.id==='annotation-'+number))number++;
      const result=previous||{x:0,y:0,w:.1,h:.1,id:'annotation-'+number,type:'inset',text:'',font:'Arial',size:9,stroke:1,color:'#ffffff',opacity:1,fill:false,bold:false,locked:false,connector:true,showScale:true};
      result.source={...value.source};result.roi=roi;fitted(result,value.factor,!!previous);const notice=fitNotice;
      if(previous&&result.scaleLengthUm!==undefined)planScale(next,result.source,host.calibration(result.source),result.id);
      core.validate(result,host.project(),next);if(!previous)next.overlays=[...(next.overlays||[]),result];
      const saved=reviewScale(next,(draft,label)=>{
        if(host.commit(draft,label)===false)return false;
        host.selectInset(result.id);if(notice)host.say?.(notice);return true;
      },t('已更新局部放大','Image inset updated'));
      saved?.catch?.(report);return saved;
    }
    function up(event){
      if(!drag||event.pointerId!==drag.pointerId)return;suppress(event);const value=drag;
      try{
        if(!unchanged(value)){cancel();return;}value.end=bounded(pixelPoint(event,value),value.rect.visible);clearGesture();
        if(value.mode==='roi'){makeInset(value);return;}
        const dx=value.end.x-value.start.x,dy=value.end.y-value.start.y;
        const pixelLength=Math.hypot(dx*value.source.widthPx,dy*value.source.heightPx);if(pixelLength<1)return;
        const minW=1/value.source.widthPx,minH=1/value.source.heightPx,visible=value.rect.visible;
        const lineRoi={x:clamp(Math.min(value.start.x,value.end.x),visible.x,visible.x+visible.w-minW),y:clamp(Math.min(value.start.y,value.end.y),visible.y,visible.y+visible.h-minH),w:Math.max(Math.abs(dx),minW),h:Math.max(Math.abs(dy),minH)};
        core.sourceInfo(prototype(value.source,value.source,lineRoi),host.root());
        calibrationPending={...value,pixelLength};const full=host.calibration(value.source),initialLengthUm=full>0?pixelLength/value.source.widthPx*full:undefined;
        if(!ui.requestCalibration({pixelLength,initialLengthUm}))calibrationPending=null;
      }catch(error){cancel();report(error);}
    }
    function factorOf(a){try{const p=core.sourceInfo(a,host.root()).polygon,g=host.geometry(a),edge=p[core.displayPixels(a).swapped?3:1];return Number((a.w*g.width/Math.hypot(edge.x-p[0].x,edge.y-p[0].y)).toFixed(4));}catch{return 2;}}
    function uiSelection(){const s=current(),a=preview&&unchanged(preview)?preview.next.overlays.find(a=>a.id===s.inset?.id):s.inset;return {...s,source:s.source||a?.source,inset:a?{...a,factor:factorOf(a),borderColor:a.color,borderWidth:a.stroke,connectors:a.connector,scaleBar:a.showScale}:undefined};}
    function update(patch,onlyPreview=false){
      if(onlyPreview&&!preview)host.beforePreview?.();
      const s=current();if(!s.inset||s.locked)return false;const next=copy(host.state()),a=next.overlays.find(a=>a.id===s.inset.id);if(!a||a.locked)return false;
      for(const [key,value]of Object.entries(patch)){const mapped={borderColor:'color',borderWidth:'stroke',connectors:'connector',scaleBar:'showScale',scaleLengthUm:'scaleLengthUm'}[key];if(!mapped)continue;if(key==='scaleLengthUm'&&value===null)delete a.scaleLengthUm;else a[mapped]=value;}
      core.validate(a,host.project(),next);core.scaleInfo(a,{geometry:host.geometry(a),calibration:host.calibration(a.source)});
      if(onlyPreview){preview={...context(),next};host.repaint(next);return true;}preview=null;return host.commit(next,t('已更新局部放大','Image inset updated'));
    }
    function setFactor(factor){const s=current();if(!s.inset||s.locked||![2,3,4].includes(+factor))return false;cancelPreview();const next=copy(host.state()),a=next.overlays.find(a=>a.id===s.inset.id);if(!a||a.locked)return false;fitted(a,+factor,true);const notice=fitNotice,result=host.commit(next,t('已调整放大倍率','Inset magnification updated'));if(result!==false&&notice)host.say?.(notice);return result;}
    function calibrate(lengthUm){
      const value=calibrationPending;if(!value||!unchanged(value)||!Number.isFinite(lengthUm)||lengthUm<=0)return false;
      const {widthPx,heightPx}=value.source;
      const pixelPoint=pt=>[clamp(pt.x,0,1)*widthPx,clamp(pt.y,0,1)*heightPx];
      return setWidth(value.source,lengthUm*widthPx/value.pixelLength,{
        method:'two-point',lengthUm,distancePx:value.pixelLength,widthPx,heightPx,
        start:pixelPoint(value.start),end:pixelPoint(value.end)
      });
    }
    function recordCalibration(panel,source,record){
      panel.calibrationRecords||={};panel.calibrationRecords[source.variant]||={};
      panel.calibrationRecords[source.variant][source.key]=record;
    }
    // Both source-field previews and inset calibration use the same draft.
    // Review metadata never enters the project or the undo history.
    const reviews=new WeakMap();
    const um=n=>Number(n.toPrecision(6))+' μm';
    function planScale(next,source,full,redrawnId=null,measurement=null){
      if(!Number.isFinite(full)||full<=0)return;
      const field=redrawnId?null:host.physicalField?.(source);
      const old=host.calibration(source)??host.state().panels[source.panelId].scales?.[source.variant]?.[source.key]?.calibration;
      const sync=field&&(field.conflict||old!==full||measurement);
      if(sync&&field.ome&&Math.abs(field.ome.widthUm-full)>full*1e-8)
        throw Error(t('该视野的 OME 标定为 ','Verified OME width for this field is ')+um(field.ome.widthUm)+t('。请核对原始图像。','. Check the original images.'));
      const items=[],changes=[];
      const shared=sync&&field.entries.length>1&&(old!==full||field.conflict);
      const targets=shared?field.entries:[source];
      for(const ref of targets){
        const main=source.panelId===ref.panelId,p=next.panels[ref.panelId],cfg=p.scales?.[ref.variant]?.[ref.key];
        const previous=host.calibration(ref);
        if(!main&&previous===full&&(!cfg||cfg.calibration===full))continue;
        if(shared){
          if(p.locked||p.lockedElements?.[ref.variant]?.includes(ref.key)||(previous!==full&&next.overlays?.some(a=>a.locked&&a.source?.panelId===ref.panelId)))
            throw Error(ref.label+t(' 已锁定，请解锁后再同步标定。',' is locked. Unlock it before recalibrating this field.'));
          if(cfg){if(p.imageCalibrations?.[ref.variant])delete p.imageCalibrations[ref.variant][ref.key];}
          else{p.imageCalibrations||={};p.imageCalibrations[ref.variant]||={};p.imageCalibrations[ref.variant][ref.key]=full;}
        }
        const proof=sync&&field.ome?field.ome:main?measurement:null;
        const detail=planOneScale(next,ref,full,redrawnId,proof,shared?ref.label+' · ':'');
        if(shared&&cfg)host.scaleGeometry?.(ref.panelId,ref.variant,ref.key,cfg);
        items.push(...detail.items);changes.push(...detail.changes);
      }
      if(items.length||changes.length||shared)reviews.set(next,{items,changes,old,full,owner:context(),field:shared?field:null});
    }
    function planOneScale(next,source,full,redrawnId,measurement,prefix){
      const {panelId,variant,key}=source,p=next.panels[panelId],cfg=p.scales?.[variant]?.[key];
      const original=host.state().panels[panelId].scales?.[variant]?.[key],old=host.calibration(source)??original?.calibration;
      // A style-only edit must not relabel a traced or metadata-derived width.
      if(!redrawnId&&(measurement||full!==old))recordCalibration(p,source,{...(measurement||{method:'width'}),widthUm:full});
      const items=[],changes=[];
      if(cfg&&!redrawnId){
        cfg.calibration=full;
        // Only offer a replacement for an existing bar. A newly typed invalid
        // length still belongs to the normal inline validation path.
        if(cfg.length===original?.length&&cfg.length>full*.8&&full!==old){
          const unit=10**Math.floor(Math.log10(full/4)),options=[1,2,5,10,20].map(f=>Number((unit*f).toPrecision(12))).filter(v=>v>0&&v<=full*.8);
          const suggested=options.filter(v=>v<=full/4).pop()||options[0];
          if(!suggested)throw Error(t('请检查原图实际宽度。','Check the source width.'));
          items.push({name:prefix+t('原图','Source'),previous:um(cfg.length),suggested:um(suggested),options:options.filter(v=>v!==suggested).map(v=>({valueUm:v,label:um(v)})),set:v=>{cfg.length=v??suggested;}});
          cfg.length=suggested;
        }
      }
      let index=0;
      for(const a of next.overlays||[]){
        if(a.type!=='inset'||a.source.panelId!==panelId||a.source.variant!==variant||a.source.key!==key)continue;
        ++index;
        if(redrawnId&&a.id!==redrawnId)continue;
        const width=full*core.displayPixels(a).width/a.source.widthPx;
        const name=prefix+t('放大图 ','Inset ')+index+(current().inset?.id===a.id?t('（选中）',' (selected)'):'');
        if(a.scaleLengthUm===undefined){
          if(a.showScale&&old>0&&old!==full){
            const geometry=host.geometry(a),before=core.scaleInfo(a,{geometry,calibration:old}),after=core.scaleInfo(a,{geometry,calibration:full});
            if(before.label!==after.label)changes.push(name+'  '+before.label+' → '+after.label);
          }
          continue;
        }
        if(a.scaleLengthUm<=width*.8*(1+1e-8))continue;
        if(a.locked)throw Error(name+t('已锁定，请先解锁后再调整比例尺。',' is locked. Unlock it before changing calibration.'));
        const {automatic,options}=scaleChoices(a,full);
        items.push({name:name+' · '+t('区域宽 ','width ')+um(width)+(a.showScale?'':t('（隐藏）',' (hidden)')),previous:um(a.scaleLengthUm),suggested:t('自动 ','Auto ')+automatic.label,options,set:v=>{if(v==null)delete a.scaleLengthUm;else a.scaleLengthUm=v;}});
        delete a.scaleLengthUm;
      }
      return {items,changes};
    }
    function reviewScale(next,keep,label,onCancel){
      const review=reviews.get(next);
      if(!review)return keep(next,label);
      const {items,changes,old,full,owner,field}=review;
      if(!items.length&&!field)return keep(next,label+' · '+t('自动尺长已更新 ','Automatic bars updated ')+changes.slice(0,2).join(' / ')+(changes.length>2?' …':''));
      if(!ui.reviewScale)throw Error(t('请检查关联比例尺。','Review the linked bars.'));
      return ui.reviewScale({items,changes,field,width:(!field&&old>0&&old!==full?um(old)+' → ':'')+um(full)}).then(choices=>{
        if(!unchanged(owner))return false;
        if(!choices){onCancel?.();host.say?.(t('已取消调整，原比例尺保持不变。','Change cancelled. Existing bars were kept.'));return true;}
        items.forEach((item,i)=>item.set(choices[i]));
        if(field)for(const ref of field.entries){
          const cfg=next.panels[ref.panelId].scales?.[ref.variant]?.[ref.key];
          if(cfg)host.scaleGeometry?.(ref.panelId,ref.variant,ref.key,cfg);
        }
        return keep(next,t('已更新标定与比例尺','Calibration and bars updated'));
      });
    }
    function setWidth(source,full,measurement={method:'width'}){
      const s=current();
      if(!source||s.locked||!Number.isFinite(full)||full<=0||full>1e12)return false;
      const selected=selectedSource();
      if(!selected||source.panelId!==selected.panelId||source.variant!==selected.variant||source.key!==selected.key)return false;
      const panel=host.state().panels[source.panelId];
      if(!panel||panel.variant!==source.variant||panel.locked||panel.lockedElements?.[source.variant]?.includes(source.key))return false;
      sourceDOM(source);
      const next=copy(host.state()),p=next.panels[source.panelId],vi=source.variant,key=source.key;
      p.imageCalibrations||={};p.imageCalibrations[vi]||={};p.imageCalibrations[vi][key]=full;
      planScale(next,source,full,null,measurement);
      calibrationPending=null;return reviewScale(next,host.commit,t('已标定原图比例尺','Source scale calibrated'));
    }
    // Batch calibration copies a verified full-field width, never a rendered
    // line or an inferred magnification. Matching pixels alone are insufficient.
    function batchPlan(){
      const source=selectedSource(),owner=context(),full=source&&host.calibration(source);
      const reference=source&&owner.state.panels[source.panelId]?.calibrationRecords?.[source.variant]?.[source.key];
      if(!reference||!['width','two-point','ome'].includes(reference.method)||reference.widthUm!==full||current().locked)return null;
      const refs=host.sources(),same=(a,b)=>a.panelId===b.panelId&&a.variant===b.variant&&a.key===b.key;
      function inspect(ref){
        const p=owner.state.panels[ref.panelId],asset=owner.project.panels.find(a=>a.id===ref.panelId);
        if(ref.locked||p.locked||p.lockedElements?.[ref.variant]?.includes(ref.key))return {reason:'locked'};
        if(!same(ref,source)&&host.calibration(ref)!=null)return {reason:'existing'};
        if(!same(ref,source)&&host.physicalField?.(ref)?.entries.length>1)return {reason:'field'};
        const native=asset?.analysis?.scientificImage;
        if(asset?.table||asset?.analysis?.westernBlot||asset?.analysis?.imageRectification||native?.display?.resampled||
           refs.filter(r=>r.panelId===ref.panelId).length!==1)return {reason:'unsupported'};
        try{
          const image=sourceDOM(ref),href=image.getAttribute('href')||image.getAttributeNS('http://www.w3.org/1999/xlink','href');
          const dimensions=core.dimensionsFromHref(href),{a,rect}=sourceProbe(ref,image,dimensions);
          if(a.source.orientation!=='normal'||image.hasAttribute('clip-path')||image.hasAttribute('transform')||
             Math.abs(rect.visible.w-1)>1e-7||Math.abs(rect.visible.h-1)>1e-7)return {reason:'unsupported'};
          // A TIFF with its own declared pitch must be independently verified.
          const physical=native&&owner.project.scientificSources?.[native.sourceSha256]?.metadata?.ome?.physicalSize;
          if(!same(ref,source)&&(physical?.PhysicalSizeX||physical?.PhysicalSizeY)){
            const verified=typeof StudioScientificTiff!=='undefined'&&StudioScientificTiff.scaleSuggestion?.(owner.project,ref,p);
            if(!verified||Math.abs(verified.widthUm-full)>full*1e-8)return {reason:'conflict'};
          }
          const linked=(owner.state.overlays||[]).filter(item=>item.type==='inset'&&same(item.source,ref));
          if(!same(ref,source)){
            if(linked.some(item=>item.locked))return {reason:'locked'};
            for(const item of linked.filter(item=>item.showScale)){
              const rendered=core.renderContent(item,{root:host.root(),geometry:host.geometry(item),calibration:full});
              if(rendered.hasAttribute('data-inset-unavailable')||rendered.hasAttribute('data-inset-scale-unavailable'))return {reason:'inset'};
            }
          }
          return {...dimensions,native:!!native,insets:linked.filter(item=>item.showScale).length};
        }catch{return {reason:'unsupported'};}
      }
      const origin=refs.find(ref=>same(ref,source)),base=origin&&inspect(origin);
      if(!base||base.reason)return null;
      function check(ref){
        const target=inspect(ref);
        if(target.reason)return target;
        if(target.native!==base.native)return {reason:'different'};
        if(base.widthPx!==target.widthPx||base.heightPx!==target.heightPx)return {reason:'dimensions'};
        return target;
      }
      const others=refs.filter(ref=>!same(ref,source));
      const targets=others.map(ref=>({label:ref.label,...check(ref)}));
      return {origin:origin.label,widthUm:full,widthPx:base.widthPx,heightPx:base.heightPx,targets,
        apply(indices,confirmed){
          if(confirmed!==true||!unchanged(owner)||!indices.length||new Set(indices).size!==indices.length)return false;
          const next=copy(owner.state);
          for(const i of indices){
            if(!Number.isInteger(i)||!others[i]||targets[i].reason||check(others[i]).reason)return false;
            const ref=others[i],p=next.panels[ref.panelId];
            p.imageCalibrations||={};p.imageCalibrations[ref.variant]||={};p.imageCalibrations[ref.variant][ref.key]=full;
            recordCalibration(p,ref,{method:'batch',widthUm:full,widthPx:base.widthPx,heightPx:base.heightPx,
              fromPanel:source.panelId,fromVariant:source.variant,fromKey:source.key,fromMethod:reference.method});
          }
          return host.commit(next,t('已批量标定原图 · ','Calibrated source images · ')+indices.length);
        }};
    }
    function scaleChoices(inset,calibration){
      const geometry=host.geometry(inset),width=calibration*core.displayPixels(inset).width/inset.source.widthPx,max=width*.8;
      if(!(max>0&&Number.isFinite(max)))throw Error(t('请检查原图实际宽度。','Check the source width.'));
      const start=Math.floor(Math.log10(max))-4,display=core.windowRect(inset,geometry).content.width,minLength=Math.min(6,display*.1);
      const automatic=core.scaleInfo({...inset,scaleLengthUm:undefined},{geometry,calibration}),options=[];
      for(let exponent=start;exponent<=start+4;exponent++)for(const factor of [1,2,5]){
        const valueUm=factor*10**exponent;
        if(valueUm>0&&valueUm<=max){
          const scale=core.scaleInfo({...inset,scaleLengthUm:valueUm},{geometry,calibration});
          if(scale.length>=minLength&&scale.length<=display*.8)options.push({valueUm,label:scale.label});
        }
      }
      if(automatic&&!options.some(item=>Math.abs(item.valueUm-automatic.lengthUm)<=automatic.lengthUm*1e-8))options.push({valueUm:automatic.lengthUm,label:automatic.label});
      return {width,automatic,options:options.sort((a,b)=>a.valueUm-b.valueUm)};
    }
    function quality(){
      const s=uiSelection(),calibration=s.source?host.calibration(s.source):undefined,result={widthUm:calibration,calibrated:Number.isFinite(calibration)&&calibration>0,targetDpi:host.output()?.dpi||600,scaleOptions:[]};
      if(s.source)result.field=host.physicalField?.(s.source);
      if(s.source&&result.calibrated){
        result.record=host.state().panels[s.source.panelId]?.calibrationRecords?.[s.source.variant]?.[s.source.key];
        result.canBatch=!!(host.sources&&result.record&&result.record.method!=='batch'&&host.state().order.length>1);
      }
      if(s.source&&!s.locked&&!result.calibrated&&typeof StudioScientificTiff!=='undefined'){
        const suggestion=StudioScientificTiff.scaleSuggestion?.(host.project(),s.source,host.state().panels[s.source.panelId]);
        if(suggestion)try{
          const image=sourceDOM(s.source);
          if(core.sourceOrientation(image,host.root())==='normal'&&!image.hasAttribute('clip-path')&&!image.hasAttribute('transform'))result.omeScale=suggestion;
        }catch{/* Do not suggest a calibration if the display transform is ambiguous. */}
      }
      if(!s.inset){
        if(s.source){
          const bar=host.state().panels[s.source.panelId]?.scales?.[s.source.variant]?.[s.source.key];
          result.sourceLength=bar?.length;
          result.offerWhite=result.field&&!bar?.background&&bar?.color==='#000000';
        }
        return result;
      }
      const panel=host.state().panels[s.source.panelId];
      result.sourceLocked=!!(panel?.locked||panel?.lockedElements?.[s.source.variant]?.includes(s.source.key));
      const displayed=host.root()?.querySelector?.('[data-annotation="'+s.inset.id+'"] [data-inset-scale-unavailable]');
      if(displayed)result.scaleError=displayed.getAttribute('data-inset-scale-unavailable');
      try{Object.assign(result,core.quality(s.inset,{geometry:host.geometry(s.inset),outputScale:host.output()?.scale||1}));if(result.calibrated){const {width,automatic,options}=scaleChoices(s.inset,calibration);
        result.regionUm=width;
        result.autoLabel=automatic?.label;
        result.scaleOptions=options;}}catch{result.warning='unavailable';}return result;
    }
    function remove(){const s=current();if(!s.inset||s.locked)return false;cancelPreview();const next=copy(host.state());next.overlays=next.overlays.filter(a=>a.id!==s.inset.id||a.locked);return host.commit(next,t('已删除局部放大','Image inset deleted'));}
    function refresh(){
      if(destroyed)return;if(armed&&!unchanged(armed)||drag&&!unchanged(drag)||calibrationPending&&!unchanged(calibrationPending)){cancel();return;}
      // Discard the matching input gesture too: a same-ID inset can belong to
      // another history state or project, so leaving raw text would reapply it.
      if(preview&&!unchanged(preview)){cancel();return;}ui?.refresh();
    }
    function exportReady(panelId){try{for(const a of host.state().overlays||[])if(a.type==='inset'&&(!panelId||a.source.panelId===panelId)){core.validate(a,host.project(),host.state());core.sourceInfo(a,host.root());core.quality(a,{geometry:host.geometry(a),outputScale:host.output()?.scale||1});if(a.showScale)core.scaleInfo(a,{geometry:host.geometry(a),calibration:host.calibration(a.source)});const rendered=core.renderContent(a,{root:host.root(),geometry:host.geometry(a),calibration:host.calibration(a.source)});if(rendered.hasAttribute('data-inset-unavailable')||rendered.hasAttribute('data-inset-scale-unavailable'))throw Object.assign(Error(rendered.getAttribute('data-inset-error')||'Image inset is unavailable'),{code:rendered.getAttribute('data-inset-unavailable')||'scale-display'});}return true;}catch(error){report(error);return false;}}
    ui=UI.create({document:doc,detailContainer:host.detailContainer,annotationContainer:host.annotationContainer,project:host.project,language:host.language,activePane:host.activePane,selection:uiSelection,quality,update,setFactor,remove,cancelPreview,calibrate,setWidth,batchPlan,scaleBatch:host.scaleBatch,cancelCalibration,startROI:(...args)=>begin('roi',...args),startCalibration:source=>begin('calibration',source),errorText:textError,onError:report});
    listen(host.viewport,'pointerdown',down,true);listen(host.viewport,'pointermove',move,true);listen(host.viewport,'pointerup',up,true);
    listen(host.viewport,'pointercancel',event=>{if(armed||drag){suppress(event);cancel();}},true);
    listen(host.viewport,'lostpointercapture',event=>{if(drag?.pointerId===event.pointerId)cancel();},true);
    listen(doc,'keydown',event=>{if(event.key==='Escape'&&(armed||drag||calibrationPending||preview)){suppress(event);cancel();}},true);
    listen(win,'blur',()=>{if(armed||drag||calibrationPending||preview)cancel();});
    return {refresh,cancel,planScale,reviewScale,startROI:(...args)=>begin('roi',...args),startCalibration:source=>begin('calibration',source),hasSource(){try{return !!sourceDOM(selectedSource());}catch{return false;}},exportReady,destroy(){if(destroyed)return;cancel();destroyed=true;for(const off of listeners)off();ui.destroy();}};
  }
  return {create};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=StudioImageInsetsController;
