/* Contextual ROI controls. Source pixels and undo state remain owned by Studio. */
'use strict';
const StudioImageInsetsUI = (() => {
  const words={
    sourceTarget:['原图','Source image'],insetTarget:['局部放大图','Zoom inset'],
    choose:['请先选中一张原图或关联放大图。','Select a source image or a linked inset.'],
    unknown:['尚未标定','Not calibrated'],calibrated:['已标定','Calibrated'],known:['原图全宽 {0} μm','Full source width {0} μm'],
    region:['放大区域宽 {0} μm','Inset width {0} μm'],
    linkedTo:['关联原图 · {0}','Source · {0}'],
    omeMeasure:['OME-TIFF · {0} μm/像素 × {1} 像素','OME-TIFF · {0} μm/pixel × {1} pixels'],
    omeConfirm:['确认按原图全宽 {0} μm 标定','Confirm source width of {0} μm'],
    methodWidth:['按原图全宽标定','Full image width'],
    field:['同步标定 · {0}','Shared calibration · {0}'],
    conflict:['同一视野标定不一致，核对全宽后应用。','Conflicting field calibration. Verify and apply the full width.'],
    whiteBar:['黑底图可改用白色标尺','Use white on dark images'],
    reviewField:['仅同步此视野的实际宽度，保留各通道的样式。','Update this field’s physical width only. Channel styles are preserved.'],
    batch_field:['请选择该视野中的一张图统一标定','Calibrate from a panel in this field'],
    batchShort:['批量标定','Calibrate batch'],equalShort:['等长比例尺','Equal bars'],
    methodPoints:['两点标定 · {0} px 对应 {1} μm','Two-point calibration · {0} px = {1} μm'],
    methodBatch:['批量标定 · 来自 {0} · {1} × {2} px','Batch calibration · from {0} · {1} × {2} px'],
    methodUnknown:['旧工程未记录标定方式。','Earlier project without a recorded calibration method.'],
    batchTitle:['批量标定原图','Calibrate multiple images'],
    equalBars:['按各图标定添加等长比例尺…','Equal bars using each image’s scale…'],
    batchBase:['参照图 · {0} · {1} × {2} px · 全宽 {3} μm','Reference · {0} · {1} × {2} px · full width {3} μm'],
    batchHelp:['只复制原图全宽。关联放大图继承标定，原图标尺可另行添加。','Only the full width is copied. Linked insets inherit it. Source bars can be added separately.'],
    batchCheck:['我已核对所选图片与参照图的采集设置和实际视野宽度一致，且没有裁切或重采样。','I verified matching acquisition settings and field widths, with no cropping or resampling.'],
    batchApply:['标定所选图片（{0}）','Calibrate selected ({0})'],
    batchEmpty:['当前没有可用相同标定的其他原图。请为不同视野的图片单独标定。','No other image is eligible. Calibrate different fields individually.'],
    batchInsets:['{0} 张关联放大图','{0} linked insets'],
    batchSource:['请使用单张未变换、未重采样的原图作为参照图。','Use a single untransformed, non-resampled source image as the reference.'],
    batchStale:['图片或标定已变化，请重新选择。','Images or calibration changed. Select again.'],
    batch_existing:['已有标定，保留原值','Already calibrated, kept'],
    batch_conflict:['需单独核对 OME 元数据','Review OME metadata separately'],
    batch_dimensions:['像素尺寸不同','Different pixel dimensions'],
    batch_different:['来源类型不同','Different source type'],
    batch_unsupported:['需单独核对原图','Check the source separately'],
    batch_locked:['已锁定','Locked'],
    batch_inset:['请先核对放大图','Check the inset first'],
    tooLong:['比例尺长度不能超过原图实际宽度的 80%。','The bar cannot exceed 80% of the full source width.'],
    widthLabel:['已知原图全宽（μm）','Known full source width (μm)'],
    useWidth:['按原图全宽标定','Calibrate by source width'],
    widthHint:['也可输入原图完整视野的实际宽度，请勿填入放大区域宽度。','Alternatively, enter the full source width, not the width of the crop.'],
    sourceHintScale:['沿原图比例尺划线并输入其实际长度，或在下方填写图像实际宽度。','Trace the source scale bar and enter its physical length, or enter the full image width below.'],
    needsBar:['标定后，选择标尺长度并应用到原图。','After calibration, choose a bar length and apply it to the source.'],
    autoAfter:['标定后自动显示比例尺。','The scale bar appears automatically after calibration.'],
    autoHint:['自动长度 {0}','Automatic length {0}'],
    tooSmall:['当前放大窗口放不下标尺。请放大窗口或选择较短的标尺。','Enlarge the inset or choose a shorter scale bar.'],
    sourceLocked:['原图已锁定，无法更改标定。','Unlock the source to change calibration.'],
    reviewTitle:['确认比例尺调整','Review scale bar changes'],
    reviewHint:['原尺长超过新视野宽度的 80%。请确认建议或逐项调整。','These bars exceed 80% of the new field width. Use the suggestions below or select individual lengths.'],
    reviewAuto:['自动比例尺也会更新','Automatic bars will also change'],
    reviewApply:['应用全部调整','Apply all changes'],
    reviewWidth:['原图全宽 {0}','Source width {0}'],
    reviewExisting:['原尺长 {0}','Previous bar {0}'],
    reviewPending:['确认标定时可调整原有尺长。','Review the existing bar when confirming calibration.'],
    title:['局部放大','Image inset'],draw:['框选放大区域','Draw a magnified region'],redraw:['重新框选','Redraw region'],
    sourceHint:['在原图内拖出一个框，松手即可生成放大图。','Drag a box inside the source image to create an inset.'],
    insetHint:['拖动放大图调整位置；拖动边角调整大小。','Drag the inset to move it; drag its corner to resize.'],
    factor:['显示放大','Display magnification'],border:['边框','Border'],width:['线宽（pt）','Width (pt)'],
    connectors:['显示连接线','Show connectors'],scaleBar:['显示比例尺','Show scale bar'],
    calibrate:['沿原图比例尺标定','Calibrate from the source scale bar'],calibrationNeeded:['沿原图比例尺划线并输入其实际长度。','Trace the source scale bar and enter its physical length.'],scaleHint:['采用常用标尺数值，线长按实际标定自适应。','Uses common scale values; bar length adapts to the physical calibration.'],scaleLength:['比例尺数值','Scale value'],scaleAuto:['自动','Automatic'],scaleUnavailable:['当前数值超出可用范围','Current value is outside the available range'],
    calibrationTitle:['标定原图比例尺','Calibrate the source scale bar'],calibrationHint:['支持水平、垂直或倾斜划线。输入刚才所描线段代表的实际长度。','Trace horizontally, vertically or diagonally, then enter the physical length represented by the segment.'],
    realLength:['实际长度（μm）','Physical length (μm)'],calibrationPixels:['已描线长：{0} 像素','Traced length: {0} pixels'],
    validLength:['请输入大于 0 的实际长度。','Enter a physical length greater than zero.'],confirm:['确认标定','Confirm calibration'],cancel:['取消','Cancel'],
    remove:['删除放大图','Delete inset'],locked:['此对象已锁定。','This object is locked.'],
    resolution:['当前约 {0} dpi','Approximately {0} dpi at this size'],lowResolution:['低于 {0} dpi；放大不会增加原图细节。','Below {0} dpi; enlarging cannot add source detail.'],
    unavailable:['暂时无法核实原图清晰度。','Source resolution is not available.'],error:['操作未完成，请重试。','The action could not be completed. Please try again.'],invalidWidth:['线宽需为 0.25–6 pt；保留上一个有效预览。请修正数值，或按 Esc 取消。','Width must be 0.25–6 pt; the last valid preview remains. Correct it, or press Esc to cancel.'],previewing:['真实画布预览中 · 尚未应用 · Enter 保留，Esc 取消','Actual canvas preview · not applied · Enter keeps, Esc cancels']
  };
  const css=`.inset-scale-measures{display:flex;flex-wrap:wrap;column-gap:12px}.inset-linked-source{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.inset-scale-error{color:var(--fs-error);font-size:var(--fs-font-xs)}.inset-scale-group{display:grid;grid-template-columns:minmax(0,1fr);gap:8px;margin:8px 0 12px}.inset-scale-group strong{font-size:var(--fs-font-sm);line-height:1.5;color:var(--fs-text-primary)}.inset-scale-group [hidden],#sourceScaleFields[hidden]{display:none!important}.inset-scale-group p{margin:0;font-size:var(--fs-font-xs);line-height:1.55;color:var(--fs-text-secondary)}.inset-scale-group .is-warning{color:var(--fs-warning)}.inset-scale-group button,.inset-scale-group select{width:100%;white-space:normal}.inset-scale-group .inset-check{display:flex;align-items:center;gap:8px}.inset-scale-group input[type=checkbox]{width:auto}.inset-scale-group summary{cursor:pointer}.inset-scale-group p:empty{display:none}.image-insets-ui{padding:var(--fs-space-3) 0;border-top:1px solid var(--fs-stroke-subtle)}.image-insets-ui[hidden]{display:none!important}.image-insets-ui h2{margin:0 0 var(--fs-space-2);font-size:var(--fs-font-md)}.image-insets-ui p{font-size:var(--fs-font-xs);line-height:1.6;margin:var(--fs-space-2) 0;color:var(--fs-text-secondary)}.image-insets-ui .inset-factor{display:flex;gap:var(--fs-space-1);margin:var(--fs-space-2) 0 var(--fs-space-3)}.image-insets-ui .inset-factor button{flex:1;min-width:0}.image-insets-ui button[aria-pressed=true]{background:var(--fs-accent);color:var(--fs-on-accent);border-color:var(--fs-accent)}.image-insets-ui .inset-primary{width:100%;margin:2px 0 var(--fs-space-2)}.image-insets-ui .inset-border{display:grid;grid-template-columns:1fr 1fr;gap:var(--fs-space-3)}.image-insets-ui .inset-border label{margin:var(--fs-space-2) 0}.image-insets-ui select{width:100%;min-width:0}.image-insets-ui input[type=color]{width:100%;height:34px;padding:3px}.image-insets-ui .inset-check{display:flex;align-items:center;gap:var(--fs-space-2);margin:var(--fs-space-2) 0}.image-insets-ui .inset-check input{width:auto;margin:0}.image-insets-ui .inset-calibrate{width:100%;white-space:normal;font-size:var(--fs-font-xs);margin:var(--fs-space-1) 0}.image-insets-ui .inset-remove{color:var(--fs-text-primary);margin-top:var(--fs-space-2)}.image-insets-ui .inset-quality.is-warning{color:var(--fs-warning)}.image-insets-dialog{width:min(390px,calc(100vw - 32px));box-sizing:border-box;border:1px solid var(--fs-stroke-subtle);border-radius:var(--fs-radius-dialog);padding:var(--fs-space-6);color:var(--fs-text-primary);background:var(--fs-surface-raised)}.image-insets-dialog::backdrop{background:var(--fs-backdrop)}.image-insets-dialog h2{font-size:var(--fs-font-heading);margin:0 0 var(--fs-space-3)}.image-insets-dialog p{font-size:var(--fs-font-sm);line-height:1.6}.image-insets-dialog label{display:grid;gap:var(--fs-space-2);margin:var(--fs-space-4) 0}.image-insets-dialog input{box-sizing:border-box;width:100%;padding:var(--fs-space-3);font-size:var(--fs-font-lg);border:1px solid var(--fs-stroke-default);border-radius:var(--fs-radius-md)}.image-insets-dialog .inset-dialog-actions{display:flex;justify-content:flex-end;gap:var(--fs-space-2);margin-top:var(--fs-space-4)}.image-insets-dialog .inset-error{color:var(--fs-error);min-height:1.5em;margin:var(--fs-space-2) 0}.image-insets-dialog button{min-height:36px;padding:var(--fs-space-2) var(--fs-space-3)}.image-insets-dialog .primary{background:var(--fs-accent);color:var(--fs-on-accent);border:1px solid var(--fs-accent);border-radius:var(--fs-radius-md)}@media(pointer:coarse),(max-width:1024px){.image-insets-ui button,.image-insets-ui select,.image-insets-ui input:not([type=checkbox]),.image-insets-dialog button{min-height:44px}.image-insets-ui input:not([type=checkbox]),.image-insets-ui select{font-size:var(--fs-font-lg)}.image-insets-ui .inset-check{min-height:44px;margin:2px 0}}`;
  function create(host){
    const doc=host.document||globalThis.document;if(!doc||!host.detailContainer)throw Error('Image inset controls require a detail container');
    const t=(key,...args)=>(words[key]?.[String(host.language?.()||'zh').startsWith('en')?1:0]||key).replace(/\{(\d+)\}/g,(_,i)=>args[+i]??'');
    const el=(tag,className,text)=>{const node=doc.createElement(tag);if(className)node.className=className;if(text!==undefined)node.textContent=text;return node;};
    let style=doc.getElementById('studio-image-insets-style');if(!style){style=el('style');style.id='studio-image-insets-style';style.textContent=css+`
      .inset-scale-review{width:min(440px,calc(100vw - 28px));max-height:85vh;overflow:auto}
      .inset-scale-review label{padding:12px;background:var(--fs-surface-1);border:1px solid var(--fs-stroke-subtle);border-radius:var(--fs-radius-md)}
      .inset-scale-review select{min-width:0;width:100%;min-height:38px}
      .inset-scale-review .inset-dialog-actions{flex-wrap:wrap}
      .inset-scale-review .inset-review-width{font-weight:600}
      .inset-scale-review.inset-batch-dialog label{display:grid;grid-template-columns:20px 1fr;gap:10px;align-items:start;overflow-wrap:anywhere}
      .inset-batch-dialog input[type=checkbox]{width:18px;height:18px;min-height:0;margin:1px 0}
      .inset-batch-dialog .inset-batch-disabled{color:var(--fs-text-secondary)}
      .inset-batch-dialog .inset-dialog-actions{position:sticky;bottom:0;padding-block:8px;background:var(--fs-surface-raised)}
      .inset-method{overflow-wrap:anywhere}
      .inset-batch-actions{display:flex;gap:6px}
      .inset-batch-actions button{flex:1;min-width:0}
      .inset-batch-actions:not(:has(button:not([hidden]))){display:none}
      .inset-field-label{overflow-wrap:anywhere}
      #sourceScaleFields .scale-pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;align-items:end}
      #sourceScaleFields .scale-pair label{min-width:0;margin-block:4px}
      #sourceScaleFields .scale-pair input,#sourceScaleFields .scale-pair select{width:100%;min-width:0;box-sizing:border-box}
      #sourceScaleFields #scaleColor{height:36px;padding:3px;cursor:pointer}
      #scaleDock .inset-scale-group{gap:5px}
      #artboard [data-scale-owner],#artboard [data-inset-scale],#artboard [data-inset-scale-background],#artboard [data-inset-scale-label]{cursor:pointer;pointer-events:all}
    `;doc.head.append(style);}
    const section=el('section','image-insets-ui');section.id='imageInsetsControls';section.hidden=true;
    const title=el('h2'),hint=el('p'),factorLabel=el('span'),factorGroup=el('div','inset-factor');factorGroup.setAttribute('role','group');
    const action=el('button','inset-primary primary');action.type='button';
    const options=el('div','inset-options'),borderRow=el('div','inset-border');
    function field(labelText,input){const label=el('label'),caption=el('span');caption.textContent=labelText;label.append(caption,input);return {label,caption,input};}
    const color=el('input');color.type='color';color.value='#ffffff';color.setAttribute('data-inset-control','borderColor');
    const width=el('input');Object.assign(width,{type:'text',inputMode:'decimal',min:'.25',max:'6',step:'.25',value:'1'});width.setAttribute('data-inset-control','borderWidth');
    const border=field('',color),lineWidth=field('',width);borderRow.append(border.label,lineWidth.label);
    function check(key){const input=el('input');input.type='checkbox';input.setAttribute('data-inset-control',key);const label=el('label','inset-check'),caption=el('span');label.append(input,caption);return {input,label,caption};}
    const connectors=check('connectors'),scaleBar=check('scaleBar'),scaleLength=el('select'),scaleNote=el('p'),calibrate=el('button','inset-calibrate'),quality=el('p','inset-quality'),remove=el('button','inset-remove'),status=el('p');scaleLength.setAttribute('data-inset-control','scaleLengthUm');const scaleField=field('',scaleLength);
    for(const node of [calibrate,remove])node.type='button';status.setAttribute('role','status');quality.setAttribute('role','status');
    // Keep one set of controls and listeners for both drawer routes.
    const dock=doc.getElementById('scaleDock'),sourceFields=doc.getElementById('sourceScaleFields');
    const scaleGroup=el('div','inset-scale-group'),targetInfo=el('strong'),measurements=el('p','inset-scale-measures'),linkedTo=el('p','inset-linked-source'),help=el('p'),insetFields=el('div');
    const lengthError=el('p','inset-scale-error');
    lengthError.setAttribute('role','status');lengthError.hidden=true;
    sourceFields?.querySelector('#scaleLength')?.closest('.scale-pair')?.after(lengthError);
    function enableSourceActions(){
      if(!sourceFields)return;
      const width=doc.getElementById('scaleCalibration'),length=doc.getElementById('scaleLength');
      const tooLong=+width.value>0&&+length.value>+width.value*.8,prior=tooLong&&host.quality?.();
      const canReview=tooLong&&+width.value!==prior?.widthUm&&+length.value===prior?.sourceLength;
      lengthError.hidden=!tooLong;lengthError.textContent=tooLong?t(canReview?'reviewPending':'tooLong'):'';
      doc.getElementById('applyScale').disabled=width.disabled||tooLong&&!canReview||!(+width.value>0&&+length.value>0);
    }
    sourceFields?.addEventListener('input',enableSourceActions);
    const knownWidth=el('input'),applyWidth=el('button','inset-calibrate-width'),widthHint=el('p');
    knownWidth.type='number';knownWidth.min='0';knownWidth.step='any';knownWidth.max='1e12';
    knownWidth.dataset.insetControl='sourceWidth';applyWidth.type='button';
    const knownField=field('',knownWidth);
    const manual=el('details'),manualTitle=el('summary');
    manual.append(manualTitle,widthHint,knownField.label,applyWidth);
    targetInfo.setAttribute('role','status');
    insetFields.append(scaleBar.label,scaleField.label);
    const omeMeasure=el('p'),omeConfirm=el('button','inset-ome-confirm'),method=el('p','inset-method'),batch=el('button','inset-batch');
    batch.type='button';method.hidden=batch.hidden=true;
    omeConfirm.type='button';omeMeasure.hidden=omeConfirm.hidden=true;
    const equalBars=el('button','inset-equal-bars');
    equalBars.type='button';equalBars.id='scaleEqualBars';equalBars.onclick=()=>host.scaleBatch?.();
    const groupLabel=el('p','inset-field-label'),batchActions=el('div','inset-batch-actions');
    const white=el('button','inset-white-bar');white.id='scaleWhite';white.type='button';white.hidden=true;
    white.onclick=()=>{
      const color=doc.getElementById('scaleColor');
      if(!color||color.disabled)return;
      color.focus();color.value='#ffffff';
      for(const type of ['input','change'])color.dispatchEvent(new doc.defaultView.Event(type,{bubbles:true}));
    };
    sourceFields?.querySelector('#scaleColor')?.closest('.scale-pair')?.after(white);
    batchActions.append(batch,equalBars);
    scaleGroup.append(targetInfo,measurements,method,groupLabel,linkedTo,omeMeasure,omeConfirm,help,calibrate,manual,batchActions,insetFields,scaleNote);
    options.append(borderRow,connectors.label);
    section.append(title,hint,factorLabel,factorGroup,action,options,scaleGroup,quality,remove,status);
    let lastScaleTarget='',lastProject;
    omeConfirm.onclick=async()=>{
      const s=selected(),q=host.quality?.(),suggestion=q?.omeScale;
      if(!s.source||s.locked||q?.calibrated||q?.sourceLocked||!suggestion||
         omeConfirm.dataset.width!==String(suggestion.widthUm))return;
      cancelPreview();
      try{if(await host.setWidth(s.source,suggestion.widthUm,{method:'ome',pixelUm:suggestion.pixelUm,widthPx:suggestion.pixels,heightPx:suggestion.height}))refresh();}catch(err){showError(err);}
    };
    applyWidth.onclick=async()=>{
      const s=selected(),value=knownWidth.valueAsNumber;
      if(!s.inset||!s.source||s.locked||host.quality?.().sourceLocked)return;
      if(!Number.isFinite(value)||value<=0||value>1e12){knownWidth.setCustomValidity(t('validLength'));knownWidth.reportValidity();return;}
      cancelPreview();
      try{if(await host.setWidth(s.source,value)){manual.open=false;knownWidth.value=host.quality?.().widthUm??'';refresh();}}catch(err){showError(err);}
    };
    knownWidth.oninput=()=>knownWidth.setCustomValidity('');
    knownWidth.onkeydown=event=>{if(event.key==='Enter'&&!inComposition(event)){event.preventDefault();applyWidth.click();}};
    function placeScaleControls(s){
      const bank=dock?.closest('.studio-tool-bank');
      const inScale=dock&&(bank?bank.dataset.tool==='scale-bar':host.activePane?.()==='detail');
      const parent=inScale?dock:section;
      equalBars.textContent=t('equalShort');equalBars.title=t('equalBars');
      equalBars.hidden=!host.scaleBatch||!!s.inset||!(host.project?.()?.panels?.length>1);
      if(scaleGroup.parentElement!==parent)parent.insertBefore(scaleGroup,inScale?null:quality);
      if(sourceFields){
        const inInset=bank?.dataset.tool==='inset';
        const fieldsParent=inInset?section:dock.parentElement;
        if(sourceFields.parentElement!==fieldsParent)fieldsParent.insertBefore(sourceFields,inInset?quality:null);
        sourceFields.hidden=!!s.inset||!s.source;
        for(const input of sourceFields.querySelectorAll('input,select'))input.disabled=!!s.locked;
        enableSourceActions();
      }
      if(!s.source){
        targetInfo.textContent=t('choose');
        for(const item of [groupLabel,measurements,method,linkedTo,omeMeasure,omeConfirm,help,calibrate,manual,batch,insetFields,scaleNote])item.hidden=true;
        lastScaleTarget='';
      }
      if(inScale&&bank)doc.getElementById('physicalScale').hidden=false;
    }
    function refreshScale(s,q,calibrated){
      const um=value=>Number(value.toPrecision(6)).toString();
      targetInfo.textContent=t(s.inset?'insetTarget':'sourceTarget')+' · '+t(calibrated?'calibrated':'unknown');
      measurements.hidden=!calibrated||!(q.widthUm>0);
      measurements.replaceChildren();
      if(!measurements.hidden){
        measurements.append(el('span','',t('known',um(q.widthUm))));
        if(q.regionUm>0)measurements.append(el('span','',t('region',um(q.regionUm))));
      }
      const sourceName=s.inset&&host.project?.()?.panels?.find?.(p=>p.id===s.source?.panelId)?.name;
      const record=q.record;
      method.hidden=!calibrated;
      if(calibrated){
        const from=record?.fromPanel&&host.project?.()?.panels?.find?.(p=>p.id===record.fromPanel);
        method.textContent=record?.method==='two-point'?t('methodPoints',um(record.distancePx),um(record.lengthUm)):
          record?.method==='ome'?t('omeMeasure',um(record.pixelUm),record.widthPx):
          record?.method==='batch'?t('methodBatch',from?.name||record.fromPanel,record.widthPx,record.heightPx):
          t(record?.method==='width'?'methodWidth':'methodUnknown');
      }
      groupLabel.hidden=!(q.field?.entries.length>1||q.field?.conflict);
      groupLabel.textContent=q.field?.conflict?t('conflict'):q.field?t('field',q.field.label):'';
      groupLabel.classList.toggle('is-warning',!!q.field?.conflict);
      white.textContent=t('whiteBar');white.hidden=!q.offerWhite||!!s.inset||!!s.locked;
      batch.textContent=t('batchShort');batch.title=t('batchTitle');batch.hidden=!q.canBatch||!host.batchPlan||!!q.sourceLocked||!!s.locked;
      linkedTo.hidden=!sourceName;
      linkedTo.title=linkedTo.textContent=sourceName?t('linkedTo',sourceName):'';
      omeMeasure.hidden=omeConfirm.hidden=!q.omeScale||calibrated||!host.setWidth||!!s.locked||!!q.sourceLocked;
      if(!omeConfirm.hidden){
        omeMeasure.textContent=t('omeMeasure',Number(q.omeScale.pixelUm.toPrecision(15)),q.omeScale.pixels);
        omeConfirm.dataset.width=String(q.omeScale.widthUm);
        omeConfirm.textContent=t('omeConfirm',q.omeScale.widthUm);
      }
      const key=identity(s)+'/'+(q.widthUm??'');
      if(lastScaleTarget!==key||lastProject!==host.project?.()){
        lastProject=host.project?.();
        lastScaleTarget=key;manual.open=false;knownWidth.setCustomValidity('');
        knownWidth.value=q.widthUm>0?String(q.widthUm):'';
      }
      calibrate.hidden=false;
      help.hidden=calibrated&&!q.sourceLocked&&!s.locked;
      help.textContent=t(s.locked?'locked':q.sourceLocked?'sourceLocked':s.inset?'calibrationNeeded':'sourceHintScale');
      manual.hidden=!s.inset||!host.setWidth;
      manualTitle.textContent=t('useWidth');knownField.caption.textContent=t('widthLabel');
      applyWidth.textContent=t('confirm');widthHint.textContent=t('widthHint');
      applyWidth.disabled=knownWidth.disabled=!!s.locked||!!q.sourceLocked;
      insetFields.hidden=!s.inset;scaleNote.hidden=!s.inset;
      scaleNote.textContent=!s.inset?t('needsBar'):!calibrated?(s.inset.scaleBar?t('autoAfter'):''):q.scaleError?t('tooSmall'):t('scaleHint');
      scaleNote.classList.toggle('is-warning',!!q.scaleError);
      if(q.sourceLocked)calibrate.disabled=true;
      if(q.autoLabel&&scaleLength.options.length)scaleLength.options[0].textContent=t('autoHint',q.autoLabel);
    }
    const before=host.detailContainer.querySelector?.(':scope > [data-pane]')||host.detailContainer.querySelector?.('#typePanel');host.detailContainer.insertBefore(section,before?.parentElement===host.detailContainer?before:null);
    const dialog=el('dialog','image-insets-dialog');dialog.setAttribute('aria-labelledby','imageInsetCalibrationTitle');
    const dialogTitle=el('h2');dialogTitle.id='imageInsetCalibrationTitle';const dialogHint=el('p'),pixels=el('p'),real=el('input');Object.assign(real,{type:'number',min:'0.000001',step:'any',inputMode:'decimal'});
    const realField=field('',real),error=el('p','inset-error'),actions=el('div','inset-dialog-actions'),cancelButton=el('button'),confirm=el('button','primary');error.setAttribute('role','alert');cancelButton.type=confirm.type='button';actions.append(cancelButton,confirm);dialog.append(dialogTitle,dialogHint,pixels,realField.label,error,actions);doc.body.append(dialog);
    let destroyed=false,preferredFactor=2,gesture=null,calibration=null,calibrationSerial=0,lastFocus=null,localError='';
    const composing=new Map(),compositionEnded=new WeakSet();
    const inComposition=event=>!!event?.isComposing||event?.keyCode===229||composing.has(event?.target);
    const selected=()=>host.selection?.()||{};
    const identity=s=>s.inset?'inset:'+s.inset.id:s.source?'source:'+JSON.stringify([s.source.panelId,s.source.variant,s.source.key]):'';
    const errorText=err=>host.errorText?.(err)||err?.message||t('error');
    function showError(err){localError=errorText(err);status.textContent=localError;host.onError?.(err);}
    function invoke(fn,...args){try{const result=fn?.(...args);if(result?.catch)result.catch(showError);return result;}catch(err){showError(err);}}
    function cancelPreview(){localError='';composing.delete(width);composing.delete(color);compositionEnded.delete(width);compositionEnded.delete(color);if(!gesture)return;gesture.input.removeAttribute('aria-invalid');gesture=null;invoke(host.cancelPreview);}
    function begin(input,key,value){const s=selected();if(destroyed||!s.inset||s.locked)return false;const target=identity(s);if(gesture&&gesture.target!==target)cancelPreview();if(gesture?.invalid&&gesture.input!==input)return false;if(!gesture)gesture={target,input,key,value,dirty:false};gesture.value=value;gesture.dirty=true;gesture.invalid=false;localError='';input.removeAttribute('aria-invalid');invoke(host.update,{[key]:value},true);refresh();return true;}
    function reject(input,key){const s=selected();if(destroyed||!s.inset||s.locked)return;if(gesture&&gesture.target!==identity(s))cancelPreview();if(!gesture)gesture={target:identity(s),input,key,dirty:false};gesture.invalid=true;localError='';input.setAttribute('aria-invalid','true');refresh();}
    function finish(input,key,value){const s=selected();if(destroyed||!s.inset||s.locked||gesture&&gesture.target!==identity(s)){cancelPreview();return refresh();}if(gesture&&!gesture.dirty&&!gesture.invalid)return;const was=gesture;gesture=null;localError='';if(was?.dirty||s.inset[key]!==value)invoke(host.update,{[key]:value},false);refresh();}
    function bindPreview(input,key,read){
      input.oninput=event=>{if(inComposition(event))return;const value=read();if(value===null)reject(input,key);else begin(input,key,value);};
      input.onchange=event=>{if(inComposition(event)||compositionEnded.has(input)&&doc.activeElement===input)return;const value=read();if(value===null)reject(input,key);else{input.removeAttribute('aria-invalid');finish(input,key,value);}};
      input.onblur=()=>{const pending=composing.get(input);if(pending){pending.blurred=true;return;}compositionEnded.delete(input);if(gesture?.input===input)input.onchange();};
      input.addEventListener('compositionstart',()=>{const s=selected();if(!destroyed&&s.inset&&!s.locked)composing.set(input,{target:identity(s),blurred:false});});
      input.addEventListener('compositionend',event=>{const pending=composing.get(input);composing.delete(input);if(!pending||destroyed||pending.target!==identity(selected())||selected().locked)return;input.oninput(event);compositionEnded.add(input);if(pending.blurred){compositionEnded.delete(input);input.onchange();}});
      input.addEventListener('pointerdown',()=>compositionEnded.delete(input));input.addEventListener('pointercancel',()=>{cancelPreview();refresh();});
      input.onkeydown=event=>{if(inComposition(event))return;compositionEnded.delete(input);if(event.key==='Escape'){event.preventDefault();event.stopPropagation();cancelPreview();refresh();}else if(event.key==='Enter'){event.preventDefault();input.onchange();}};
    }
    bindPreview(color,'borderColor',()=>/^#[\da-f]{6}$/i.test(color.value)?color.value:null);
    bindPreview(width,'borderWidth',()=>width.value!==''&&Number.isFinite(+width.value)&&+width.value>=.25&&+width.value<=6?+width.value:null);
    for(const [key,control]of [['connectors',connectors],['scaleBar',scaleBar]])control.input.onchange=()=>{const s=selected();if(s.inset&&!s.locked){cancelPreview();invoke(host.update,{[key]:control.input.checked},false);refresh();}};
    scaleLength.onchange=()=>{const s=selected(),option=scaleLength.selectedOptions[0];if(!s.inset||s.locked||scaleLength.disabled||!option||option.disabled)return;const value=scaleLength.value==='auto'?null:Number(scaleLength.value);if(value!==null&&(!Number.isFinite(value)||value<=0))return;cancelPreview();invoke(host.update,{scaleLengthUm:value},false);refresh();};
    for(const value of [2,3,4]){const button=el('button','',value+'×');button.type='button';button.dataset.factor=value;button.onclick=()=>{if(selected().locked)return;cancelPreview();preferredFactor=value;invoke(host.setFactor,value);refresh();};factorGroup.append(button);}
    action.onclick=()=>{const s=selected();if(!s.source||s.locked)return;cancelPreview();invoke(host.startROI,s.source,s.inset?.id,s.inset?.factor||preferredFactor);};
    calibrate.onclick=()=>{const s=selected();if(s.source&&!s.locked){cancelPreview();invoke(host.startCalibration,s.source);}};
    remove.onclick=()=>{if(selected().inset&&!selected().locked){cancelPreview();invoke(host.remove);refresh();}};
    let dismissReview;
    batch.onclick=()=>{
      cancelPreview();dismissReview?.();
      const plan=host.batchPlan?.();
      if(!plan){showError(Error(t('batchSource')));return;}
      const modal=el('dialog','image-insets-dialog inset-scale-review inset-batch-dialog');
      const heading=el('h2','',t('batchTitle'));heading.id='batchScaleHeading';modal.setAttribute('aria-labelledby',heading.id);
      modal.append(heading,el('p','inset-review-width',t('batchBase',plan.origin,plan.widthPx,plan.heightPx,plan.widthUm)),el('p','',t('batchHelp')));
      function checkbox(text,disabled){
        const label=el('label',disabled?'inset-batch-disabled':''),input=el('input');
        input.type='checkbox';input.disabled=disabled;input.onchange=update;
        label.append(input,el('span','',text));modal.append(label);return input;
      }
      const boxes=plan.targets.map(target=>{
        const note=target.reason?t('batch_'+target.reason):target.insets?t('batchInsets',target.insets):'';
        const input=checkbox(target.label+(note?' · '+note:''),!!target.reason);
        input.className='inset-batch-target';return input;
      });
      const available=boxes.some(input=>!input.disabled);
      if(!available)modal.append(el('p','',t('batchEmpty')));
      const checked=checkbox(t('batchCheck'),!available);checked.className='inset-batch-confirm';
      const footer=el('div','inset-dialog-actions'),cancel=el('button','',t('cancel')),apply=el('button','primary');
      const indices=()=>boxes.flatMap((input,i)=>input.checked&&!input.disabled?[i]:[]);
      function update(){const n=indices().length;apply.textContent=t('batchApply',n);apply.disabled=!n||!checked.checked;}
      function close(){dismissReview=null;if(modal.open)modal.close();modal.remove();}
      dismissReview=cancel.onclick=close;
      modal.oncancel=event=>{event.preventDefault();close();};
      apply.onclick=()=>{
        if(apply.disabled)return;
        try{
          const selected=indices(),confirmed=checked.checked;close();
          if(plan.apply(selected,confirmed)===false)showError(Error(t('batchStale')));
        }catch(err){showError(err);}
      };
      apply.type=cancel.type='button';update();footer.append(cancel,apply);modal.append(footer);doc.body.append(modal);modal.showModal();
    };
    function reviewScale({items,changes,width,field}){
      dismissReview?.();
      const modal=el('dialog','image-insets-dialog inset-scale-review'),heading=el('h2','',t('reviewTitle'));
      heading.id='insetScaleReviewTitle';modal.setAttribute('aria-labelledby',heading.id);
      modal.append(heading,el('p','inset-review-width',t('reviewWidth',width)));
      if(field){
        modal.append(el('strong','inset-field-label',field.sample),el('p','',t('reviewField')));
        for(const entry of field.entries)modal.append(el('p','inset-field-label',entry.label+' · '+(entry.width?Number(entry.width.toPrecision(9))+' μm':t('unknown'))+' → '+width));
      }
      if(items.length)modal.append(el('p','',t('reviewHint')));
      const selectors=items.map(item=>{
        const select=el('select'),label=el('label');
        const suggested=el('option','',item.suggested);suggested.value='suggested';select.append(suggested);
        for(const option of item.options){const entry=el('option','',option.label);entry.value=String(option.valueUm);select.append(entry);}
        label.append(el('strong','',item.name),el('span','',t('reviewExisting',item.previous)),select);
        modal.append(label);return select;
      });
      if(changes.length){modal.append(el('strong','',t('reviewAuto')));for(const change of changes)modal.append(el('p','',change));}
      const footer=el('div','inset-dialog-actions'),back=el('button','inset-review-cancel',t('cancel')),apply=el('button','primary',t('reviewApply'));
      back.type=apply.type='button';footer.append(back,apply);modal.append(footer);doc.body.append(modal);
      return new Promise(resolve=>{
        // A source-field review runs inside a live preview. Let this modal
        // own Escape before the document's preview shortcuts can cancel it.
        function escape(event){if(event.key==='Escape'&&!event.isComposing){event.preventDefault();event.stopImmediatePropagation();finish(null);}}
        function finish(value){doc.defaultView.removeEventListener('keydown',escape,true);dismissReview=null;if(modal.open)modal.close();modal.remove();resolve(value);}
        dismissReview=()=>finish(null);
        modal.oncancel=event=>{event.preventDefault();finish(null);};
        back.onclick=dismissReview;
        apply.onclick=()=>finish(selectors.map((node,i)=>items[i].options[node.selectedIndex-1]?.valueUm));
        modal.showModal();
        doc.defaultView.addEventListener('keydown',escape,true);
      });
    }
    function closeCalibration(cancelled=true){const pending=calibration;composing.delete(real);calibration=null;calibrationSerial++;if(dialog.open)dialog.close();confirm.disabled=cancelButton.disabled=false;if(cancelled&&pending)invoke(host.cancelCalibration);if(lastFocus?.isConnected)lastFocus.focus({preventScroll:true});lastFocus=null;}
    function requestCalibration(detail={}){const s=selected();if(destroyed||s.locked||!s.source||!Number.isFinite(detail.pixelLength)||detail.pixelLength<=0)return false;cancelPreview();closeCalibration();calibration={...detail,target:identity(s)};lastFocus=doc.activeElement;real.value=Number.isFinite(detail.initialLengthUm)&&detail.initialLengthUm>0?String(detail.initialLengthUm):'';error.textContent='';translateDialog();dialog.showModal();real.focus();return true;}
    function translateDialog(){dialogTitle.textContent=t('calibrationTitle');dialogHint.textContent=t('calibrationHint');realField.caption.textContent=t('realLength');pixels.textContent=t('calibrationPixels',Number(calibration?.pixelLength||0).toFixed(1));confirm.textContent=t('confirm');cancelButton.textContent=t('cancel');}
    confirm.onclick=async()=>{if(!calibration||composing.has(real))return;const length=+real.value;if(real.value===''||!Number.isFinite(length)||length<=0){error.textContent=t('validLength');real.focus();return;}const pending=calibration,token=++calibrationSerial;if(selected().locked||identity(selected())!==pending.target){closeCalibration();return;}confirm.disabled=cancelButton.disabled=true;error.textContent='';try{const result=await host.calibrate(length);if(destroyed||token!==calibrationSerial)return;if(result===false)throw Error(t('error'));closeCalibration(false);refresh();}catch(err){if(token!==calibrationSerial)return;confirm.disabled=cancelButton.disabled=false;error.textContent=errorText(err);}};
    real.addEventListener('compositionstart',()=>{if(calibration)composing.set(real,{calibration});});real.addEventListener('compositionend',()=>composing.delete(real));
    cancelButton.onclick=()=>closeCalibration();dialog.addEventListener('cancel',event=>{event.preventDefault();if(!composing.has(real)&&!confirm.disabled)closeCalibration();});real.onkeydown=event=>{if(inComposition(event))return;if(event.key==='Enter'){event.preventDefault();if(!confirm.disabled)confirm.click();}};
    function refresh(){
      if(destroyed)return;const s=selected(),target=identity(s);if(gesture&&(gesture.target!==target||s.locked))cancelPreview();for(const [input,pending]of composing)if(input!==real&&(pending.target!==target||s.locked)){composing.delete(input);compositionEnded.delete(input);}if(calibration&&(calibration.target!==target||s.locked))closeCalibration();
      placeScaleControls(s);
      const pane=s.inset?'annotation':'detail';section.hidden=(!s.source&&!s.inset)||!!host.activePane&&host.activePane()!==pane;if(!s.source&&!s.inset)return;
      const container=s.inset?(host.annotationContainer||host.detailContainer):host.detailContainer;if(!section.dataset.drawerOwner&&section.parentElement!==container){const before=pane==='detail'?container.querySelector?.('#typePanel'):null;container.insertBefore(section,before?.parentElement===container?before:null);}section.dataset.pane=pane;
      title.textContent=t('title');hint.textContent=t(s.inset?'insetHint':'sourceHint');factorLabel.textContent=t('factor');factorGroup.setAttribute('aria-label',t('factor'));action.textContent=t(s.inset?'redraw':'draw');
      const blocked=!!gesture?.invalid,factor=s.inset?.factor||preferredFactor;for(const button of factorGroup.children){button.setAttribute('aria-pressed',String(+button.dataset.factor===factor));button.disabled=!!s.locked||blocked;}
      border.caption.textContent=t('border');lineWidth.caption.textContent=t('width');connectors.caption.textContent=t('connectors');scaleBar.caption.textContent=t('scaleBar');scaleField.caption.textContent=t('scaleLength');calibrate.textContent=t('calibrate');remove.textContent=t('remove');
      options.hidden=remove.hidden=!s.inset;const q=host.quality?.()||{},calibrated=q.calibrated===true;
      if(s.inset){if(gesture?.input!==color&&!composing.has(color))color.value=s.inset.borderColor||'#ffffff';if(gesture?.input!==width&&!composing.has(width))width.value=String(s.inset.borderWidth??1);connectors.input.checked=s.inset.connectors!==false;scaleBar.input.checked=calibrated&&!!s.inset.scaleBar;}
      scaleField.label.hidden=!s.inset?.scaleBar||!calibrated;scaleLength.disabled=!!s.locked;scaleLength.replaceChildren();const automatic=el('option','',t('scaleAuto'));automatic.value='auto';scaleLength.append(automatic);const available=new Set();for(const entry of q.scaleOptions||[]){const value=Number(entry?.valueUm);if(!Number.isFinite(value)||value<=0||available.has(value))continue;available.add(value);const option=el('option','',String(entry.label||value+' μm'));option.value=String(value);scaleLength.append(option);}const saved=s.inset?.scaleLengthUm;if(saved!==undefined&&saved!==null&&Number.isFinite(saved)&&saved>0){if(!available.has(saved)){const option=el('option','',saved+' μm · '+t('scaleUnavailable'));option.value=String(saved);option.disabled=true;scaleLength.append(option);}scaleLength.value=String(saved);}else scaleLength.value='auto';
      for(const input of [color,width,connectors.input])input.disabled=!!s.locked||(blocked&&input!==gesture.input);scaleLength.disabled=!!s.locked||blocked;scaleBar.input.disabled=!!s.locked||!calibrated||blocked;action.disabled=calibrate.disabled=!!s.locked||!s.source||blocked;remove.disabled=!!s.locked||blocked;
      refreshScale(s,q,calibrated);
      const dpi=Number(q.effectiveDpi),targetDpi=Number(q.targetDpi)||600,low=q.warning==='low-resolution'||dpi>0&&dpi<targetDpi;quality.textContent=dpi>0&&Number.isFinite(dpi)?t('resolution',Math.round(dpi))+(low?' · '+t('lowResolution',targetDpi):''):q.warning==='unavailable'?t('unavailable'):'';quality.hidden=!s.inset||!quality.textContent;quality.classList.toggle('is-warning',low);status.textContent=s.locked?t('locked'):localError|| (blocked?t('invalidWidth'):gesture?.dirty?t('previewing'):'');if(calibration)translateDialog();
    }
    function cancel(){dismissReview?.();cancelPreview();closeCalibration();refresh();}
    function destroy(){if(destroyed)return;dismissReview?.();cancelPreview();closeCalibration();destroyed=true;lengthError.remove();if(sourceFields&&dock)dock.after(sourceFields);sourceFields?.removeEventListener('input',enableSourceActions);scaleGroup.remove();section.remove();dialog.remove();}
    refresh();return {refresh,cancel,destroy,requestCalibration,reviewScale,element:section};
  }
  return {create};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=StudioImageInsetsUI;
