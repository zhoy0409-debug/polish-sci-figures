/* Scale bars use the full displayed source width for calibration and only the
 * visible image region for placement. This module never changes source pixels,
 * calibration, requested length, model state or text. Coordinates share the
 * image's parent; the caller applies any common ancestor transform normally. */
'use strict';
const StudioScaleGeometry=(()=>{
  const IDENTITY={a:1,b:0,c:0,d:1,e:0,f:0},EPS=1e-8;
  function fail(reason,message){const error=new Error(message);error.code='scale-geometry';error.reason=reason;throw error;}
  function insetsAPI(explicit){
    if(explicit)return explicit;
    if(typeof StudioImageInsets!=='undefined')return StudioImageInsets;
    if(typeof module!=='undefined'&&module.exports)return require('./image-insets.js');
    fail('source','The embedded image geometry API is unavailable.');
  }
  function property(node,name){return node.style?.getPropertyValue?.(name)||node.getAttribute?.(name)||'';}
  function checkEffects(image){
    // Arbitrary masks/clips can remove the proposed bar or source pixels.
    // No guessed bounding box or reinterpretation of their calibration is used.
    for(let node=image;node?.getAttribute;node=node.parentElement){
      for(const name of ['clip-path','mask']){const value=property(node,name).trim();if(value&&value!=='none')fail('clip','Additional image clipping or masking has no verified scale-bar placement.');}
      if(node===image){
        for(const name of ['transform','transform-origin','x','y','width','height']){const value=node.style?.getPropertyValue?.(name)?.trim();if(value&&value!=='none')fail('transform','CSS image geometry cannot be verified for this scale bar.');}
      }
    }
  }
  function geometry(image,cfg,{unit=1,matrix,api}={}){
    if(image?.localName!=='image')fail('source','Select an embedded raster image.');
    if(!cfg||![unit,cfg.calibration,cfg.length,cfg.size,cfg.thickness].every(Number.isFinite)||unit<=0||cfg.calibration<=0||cfg.length<=0||cfg.length>cfg.calibration*.8||cfg.size<6||cfg.size>36||cfg.thickness<.5||cfg.thickness>12||!['bl','br','tl','tr'].includes(cfg.position))fail('parameters','Scale calibration, length, appearance or placement is invalid.');
    if(matrix==null&&image.getAttribute('transform')?.trim())fail('transform','An explicit image transform matrix is required.');
    const m=matrix||IDENTITY;
    if(!['a','b','c','d','e','f'].every(key=>Number.isFinite(m[key]))||Math.abs(m.b)>EPS||Math.abs(m.c)>EPS||Math.abs(m.a)<1e-12||Math.abs(m.d)<1e-12)fail('transform','The image must have a verified unrotated, nondegenerate transform.');
    checkEffects(image);
    let intrinsic,rect;
    try{
      const source=image.getAttribute('href')||image.getAttributeNS?.('http://www.w3.org/1999/xlink','href')||image.getAttribute('xlink:href')||'',core=insetsAPI(api);
      intrinsic=core.dimensionsFromHref(source);rect=core.imageRect(image,intrinsic.widthPx,intrinsic.heightPx);
    }catch(error){if(error.code==='scale-geometry')throw error;fail('source','Embedded source dimensions or image fitting cannot be verified.');}
    const visible=rect.visible,fullWidth=Math.abs(m.a)*rect.width,fullHeight=Math.abs(m.d)*rect.height;
    if(!visible||![rect.x,rect.y,rect.width,rect.height,visible.x,visible.y,visible.w,visible.h,fullWidth,fullHeight].every(Number.isFinite)||Math.min(rect.width,rect.height,visible.w,visible.h,fullWidth,fullHeight)<=0)fail('source','The visible source-image region is invalid.');
    const vx=rect.x+visible.x*rect.width,vy=rect.y+visible.y*rect.height,vw=visible.w*rect.width,vh=visible.h*rect.height;
    const x=Math.min(m.a*vx+m.e,m.a*(vx+vw)+m.e),y=Math.min(m.d*vy+m.f,m.d*(vy+vh)+m.f),w=Math.abs(m.a*vw),h=Math.abs(m.d*vh);
    const size=cfg.size*unit,thick=cfg.thickness*unit,len=fullWidth*cfg.length/cfg.calibration,pad=5*unit,textWidth=String(cfg.length).length*size*.65+size*2,boxW=Math.max(len,textWidth)+2*pad,boxH=size+thick+3*pad;
    // Preserve the requested physical length. An overlong bar must never be
    // shortened to fit while retaining the original micrometre label.
    if(![x,y,w,h,size,thick,len,pad,textWidth,boxW,boxH].every(Number.isFinite)||boxW+2*pad>w+EPS||boxH+2*pad>h+EPS)fail('overflow','The complete requested scale bar and label do not fit in the visible image region.');
    const left=cfg.position.endsWith('r')?x+w-boxW-pad:x+pad,top=cfg.position.startsWith('t')?y+pad:y+h-boxH-pad;
    return {x,y,w,h,len,unit,size,thick,pad,textWidth,boxW,boxH,left,top,fullWidth,fullHeight,sourceWidthPx:intrinsic.widthPx,sourceHeightPx:intrinsic.heightPx};
  }
  // Only the physical length is shared. Never copy another source's pitch,
  // visual width, calibration record, crop, or linked inset settings.
  function equalBar(base,ref,length,{valid,geometry},t){
    const {panelId:id,variant:vi,key}=ref,p=base.panels[id];
    if(!p||p.variant!==vi||ref.locked||p.locked||p.lockedElements?.[vi]?.includes(key))
      return {reason:t('已锁定或不可见','Locked or unavailable')};
    const prior=p.scales?.[vi]?.[key],width=p.imageCalibrations?.[vi]?.[key]??prior?.calibration;
    const record=p.calibrationRecords?.[vi]?.[key];
    if(!width||!record||!valid(record,width))return {reason:t('请先核对原图标定','Verify source calibration first')};
    const method={ome:'OME','two-point':t('两点标定','Two points'),width:t('原图全宽','Full width'),batch:t('批量标定','Batch calibration')}[record.method];
    const summary=method+' · '+Number(width.toPrecision(9))+' μm';
    if(!Number.isFinite(length)||length<=0)return {summary,reason:t('请输入尺长','Enter a length')};
    if(length>.8*width)return {summary,reason:t('尺长应在全宽的 80% 内','Length must fit within 80% of the width')};
    const cfg={position:'br',thickness:3,size:13,bold:true,background:true,alpha:.65,font:'Arial',color:'#ffffff',...prior,calibration:width,length};
    try{
      const bounds=geometry(id,vi,key,cfg);
      if(record.widthPx&&(record.widthPx!==bounds.sourceWidthPx||record.heightPx!==bounds.sourceHeightPx))
        return {summary,reason:t('原图尺寸有变化，请重新标定','Image size changed. Recalibrate first.')};
      return {summary,cfg,proportion:bounds.len/bounds.fullWidth,same:prior?.length===length&&prior.calibration===width};
    }catch(error){return {summary,reason:error.message};}
  }
  function batchDialog(host){
    const t=(zh,en)=>host.language==='en'?en:zh;
    host.cancelPreview();
    const owner=host.project(),base=host.state(),refs=host.sources();
    const create=(tag,parent,text,cls)=>{
      const el=document.createElement(tag);if(text)el.textContent=text;if(cls)el.className=cls;parent.append(el);return el;
    };
    const dialog=create('dialog',document.body,null,'inset-scale-review fs-equal-bars');
    dialog.id='scaleBatchDialog';dialog.setAttribute('aria-labelledby','scaleBatchHeading');
    const heading=create('h2',dialog,t('按各图标定添加等长比例尺','Same physical length across images'));heading.id='scaleBatchHeading';
    create('p',dialog,t('逐图使用已记录的标定。全宽不同，尺长占比也会不同。保留已有比例尺样式，不修改局部放大图。','Uses each recorded calibration. Bar proportions vary with image width. Existing styles and linked insets are preserved.'));
    const field=create('label',dialog,t('统一尺长（μm）','Length (μm)'));
    const length=create('input',field);length.type='number';length.min='0';length.step='any';length.id='scaleBatchLength';
    length.value=host.hint>0?host.hint:'';
    const tools=create('div',dialog,null,'eq-actions');
    const all=create('button',tools,t('选择可用图像','Select eligible')),none=create('button',tools,t('清空选择','Clear selection'));
    const list=create('div',dialog,null,'eq-items'),status=create('p',dialog);status.setAttribute('role','status');
    const actions=create('div',dialog,null,'eq-actions');
    const cancel=create('button',actions,t('取消','Cancel')),apply=create('button',actions,t('应用','Apply'),'primary');
    apply.id='scaleBatchApply';
    const selected=refs.filter(ref=>ref.selected||(host.selected.length>1&&host.selected.includes(ref.panelId)));
    const choices=new Set(selected.length>1?selected:refs);
    const check=ref=>equalBar(base,ref,length.valueAsNumber,host,t);
    let rows=[];
    const chosen=()=>rows.filter(({entry,ref})=>entry.cfg&&!entry.same&&choices.has(ref));
    function refresh(){
      const n=chosen().length;
      status.textContent=!(length.valueAsNumber>0)?t('请输入要使用的物理长度。','Enter the desired physical length.'):
        n+t(' 张将更新，',' to update, ')+(refs.length-n)+t(' 张保持原样',' unchanged')+(n?t(' · 可一次撤销',' · one undo'):'');
      apply.disabled=!n;all.disabled=!rows.some(row=>row.entry.cfg&&!row.entry.same);
    }
    function render(){
      list.replaceChildren();rows=refs.map(ref=>({ref,entry:check(ref)}));
      for(const {ref,entry} of rows){
        const label=create('label',list),box=create('input',label);
        box.type='checkbox';box.disabled=!entry.cfg||entry.same;box.checked=!box.disabled&&choices.has(ref);
        box.onchange=()=>{if(box.checked)choices.add(ref);else choices.delete(ref);refresh();};
        const detail=create('span',label);create('strong',detail,ref.label);
        const result=entry.reason||(entry.same?t('已是该长度','Already set'):t('占全宽 ','Width ')+Number((100*entry.proportion).toPrecision(4))+'%');
        create('small',detail,(entry.summary?entry.summary+' · ':'')+result);
      }
      if(!refs.length)create('p',list,t('画布上没有可用的原图。','No source images on this canvas.'));
      refresh();
    }
    length.oninput=render;
    all.onclick=()=>{for(const {ref,entry} of rows)if(entry.cfg&&!entry.same)choices.add(ref);render();};
    none.onclick=()=>{choices.clear();render();};
    cancel.onclick=()=>dialog.close();
    apply.onclick=()=>{
      try{
        if(host.state()!==base||owner!==host.project())throw Error(t('工程已变化，请重新打开。','The document changed. Reopen this panel.'));
        const changes=chosen();if(!changes.length)return;
        const next=host.copy(base);
        for(const {ref} of changes){
          const entry=check(ref);if(!entry.cfg)throw Error(entry.reason);
          const p=next.panels[ref.panelId],vi=ref.variant;
          p.scales||={};p.scales[vi]||={};p.scales[vi][ref.key]=entry.cfg;
          if(p.imageCalibrations?.[vi])delete p.imageCalibrations[vi][ref.key];
        }
        host.validate(next);
        if(host.commit(next,t('已按各图标定更新比例尺','Updated scale bars using individual calibrations')+' · '+changes.length))dialog.close();
        else status.textContent=t('比例尺未更新，请检查画布状态。','Bars not updated. Check the canvas.');
      }catch(error){status.textContent=error.message;}
    };
    dialog.onclose=()=>dialog.remove();render();dialog.showModal();length.focus();
  }
  return {geometry,equalBar,batchDialog};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=StudioScaleGeometry;
