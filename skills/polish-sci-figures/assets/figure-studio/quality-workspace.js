/* Nonmodal local review. All edits use the editor's existing preview transaction. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.StudioQualityWorkspace=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const labelsByCode={
    'journal-panel-label':['面板号格式','Panel label format'],
    'text-line-crossing':['文字可能被线条穿过','Line across text'],'annotation-overlap':['标注可能遮挡文字','Annotation over text'],
    'large-text':['字号偏大','Large text'],'journal-font':['指南字体','Font guidance'],
    'journal-text':['指南字号','Text guidance'],'journal-line':['指南线宽','Line guidance'],
    'small-text':['字号偏小','Small text'],'outside-canvas':['超出画布','Outside canvas'],'text-overlap':['文字可能重叠','Possible text overlap'],
    'text-contrast':['文字对比度偏低','Low contrast'],'thin-line':['线条偏细','Thin line'],'notation':['科学记号','Scientific notation'],
    'mixed-fonts':['字体不统一','Mixed fonts'],'color-merge':['颜色难以区分','Colour separation'],'text-clipped':['文字被裁切','Clipped text'],
    'stale-statistics':['统计记录已过期','Stale statistics'],'invalid-interval':['置信区间无效','Invalid interval'],'invalid-p':['P 值无效','Invalid P value'],
    'contrast-conflict':['比较方向冲突','Conflicting contrast'],'pair-direction':['配对条件与横轴不符','Paired axis mismatch'],
    'group-label':['分组名称','Group label'],'group-colour':['分组颜色','Group colours'],'sample-size':['样本量','Sample size'],
    'unit-review':['核对实验单位','Check experimental units'],
    'sample-label':['图中样本量','Displayed sample size'],'missing-annotation':['统计标注','Statistical annotation'],
    'data-draft':['数据草稿','Data draft'],'linked-data':['关联数据','Linked data'],'image-dpi':['图像分辨率','Image resolution'],
    'displaced-points':['样本点位置偏移','Displaced sample points'],
    'field-calibration':['同视野标定冲突','Conflicting field calibration'],
    'field-title':['核对视野与通道标题','Check field and channel title'],
    'merge-colour':['合并通道同色','Identical merge colours'],
    'channel-display':['同通道调色差异','Channel display mismatch'],
    'scale-unavailable':['比例尺或放大图','Scale bar or inset'],'pending-layout':['排版待更新','Layout pending']
  };
  function issueMessage(issue,t){const english={
    'small-text':`Final text size ${Number(issue.sizePt).toFixed(1)} pt is below the current ${issue.thresholdPt} pt threshold.`,
    'thin-line':`Final line width ${Number(issue.strokePt).toFixed(2)} pt is below the current ${issue.thresholdPt} pt threshold.`,
    'text-clipped':'Text is truncated by an internal clipping boundary. Locate and inspect.',
    'outside-canvas':'Content extends beyond the final canvas; check whether it will be clipped.',
    'text-overlap':'Text bounding boxes intersect. Locate and inspect; rotated text may be a bounding-box false positive.',
    'text-contrast':`Text contrast against an established background is ${Number(issue.contrast).toFixed(2)}, below ${issue.threshold}.`,
    'notation':`“${String(issue.text||'').slice(0,60)}” is better set as “${String(issue.suggestion||'').slice(0,60)}”.`,
    'mixed-fonts':'Visible text uses several font families: '+(issue.families||[]).join(', ')+'.',
    'color-merge':`${issue.count} colour pair(s) merge in ${({protan:'red-blind',deutan:'green-blind',tritan:'blue-blind',grayscale:'grayscale'})[issue.vision]} viewing: ${(issue.conflicts||[]).slice(0,4).map(c=>c.first+' / '+c.second).join(', ')}. Add shape, line style or direct labels where colour carries meaning.`,
    'stale-statistics':'The statistical record is stale. Check or recompute using the current data.',
    'invalid-interval':'The bound confidence interval is invalid. Check the source analysis.'
  };return t(issue.message,english[issue.code]||issue.english||issue.message);}
  const needsReview=entry=>entry.status==='partial'||entry.status==='unverifiable';
  // A canvas review, an encoded file check and an explicit human decision
  // have different evidence. Never infer one from the absence of another.
  function reviewBasis(profile,submission){
    return {minTextPt:profile.minTextPt,minLinePt:profile.minLinePt,maxTextPt:profile.maxTextPt??null,
      ruleId:submission?.ruleId||null,name:submission?.name||null};
  }
  function basisText(value,t){
    const name=value.name||t('本次阈值','Review thresholds');
    return name+' · '+t('最小字号 ','Min. text ')+value.minTextPt+' pt · '+t('最小线宽 ','Min. line ')+value.minLinePt+' pt';
  }
  function matchesOutput(report,out,panel,format,basis){
    const tested=report?.output;
    return !!tested&&(tested.panel||null)===(panel||null)&&tested.dpi===out.dpi&&
      (!tested.format||tested.format===format)&&['widthMm','heightMm'].every(k=>Math.abs(tested[k]-out[k])<.00001)&&
      JSON.stringify(report.reviewBasis)===JSON.stringify(basis);
  }
  function reviewSummary(report,proof=null,blocked=false){
    const manual=report?.manualReview||[],limits=report?.coverage?.filter(needsReview)||[];
    const confirmed=limits.reduce((n,item,index)=>n+Number(!!manual[index]?.confirmed),0);
    const blocking=report?.issues?.filter(i=>['displaced-points','data-draft','stale-statistics','linked-data','field-calibration'].includes(i.code)).length||0;
    return {
      automatic:report?report.summary.issues:null,
      blocking:report?Math.max(Number(!!blocked),blocking):null,
      profile:report?(report.submission?.checks?.filter(c=>!c.ok).length||0)+(report.submission?.guidance?.length||0):null,
      manual:report?{total:limits.length,confirmed,pending:limits.length-confirmed}:null,
      file:!proof||proof.skipped?'unchecked':proof.ok?'verified':'failed'
    };
  }
  function reviewText(review,t){
    const m=review.manual;
    const segments=m?[
      t('自动发现 '+review.automatic+' 项','Findings '+review.automatic),
      t('阻断 '+review.blocking+' 项','Blocking '+review.blocking),
      t(m.pending+' 项需人工核实',m.pending+' manual checks pending'),
      ...(m.confirmed?[t('已核实 '+m.confirmed+' 项',m.confirmed+' confirmed')]:[]),
      ...(review.profile?[t(review.profile+' 项配置提示',review.profile+' profile notices')]:[])
    ]:[t('图形预检未执行或与本次输出不匹配','No matching figure preflight')];
    segments.push(review.file==='verified'?t('文件已复检','File checked'):review.file==='failed'?t('文件复检失败','File check failed'):t('文件未检查','File not checked'));
    return segments.join(' · ');
  }
  // Decisions belong to one immutable snapshot. Weak keys avoid retaining
  // discarded projects, image bytes or undo history after a project switch.
  const decisions=new WeakMap();
  function attachReview(report,snapshot,proof=null,blocked=false){
    const out=report.output||{},items=report.coverage.filter(needsReview);
    report.reviewBasis=reviewBasis(report.profile||{},report.submission?.profile);
    let records=decisions.get(snapshot);
    if(!records){records=new Map();decisions.set(snapshot,records);}
    const key=JSON.stringify([out.panel||'',out.widthMm,out.heightMm,out.dpi,report.reviewBasis,items.map(c=>[c.panel,c.check,c.status,c.detail])]);
    if(!records.has(key)){
      if(records.size>=16)records.delete(records.keys().next().value);
      records.set(key,items.map(item=>({check:item.check,panel:item.panel||null,confirmed:false,note:''})));
    }
    report.manualReview=records.get(key);
    // Refresh counts on serialization as well as on screen, even when a
    // second view of this same review confirmed one of the checks.
    Object.defineProperty(report,'review',{enumerable:true,configurable:true,get:()=>reviewSummary(report,proof,blocked)});
    return report;
  }
  function manualChecks(doc,report,t,changed,label){
    const box=doc.createElement('details');box.className='manual-checks';
    const title=doc.createElement('summary');box.append(title);
    const refresh=()=>{
      const m=report.review.manual;
      title.textContent=t('人工核实记录','Manual review')+' · '+m.confirmed+' / '+m.total;
    };
    refresh();
    const hint=doc.createElement('p');
    hint.textContent=t('仅在本次会话保留，随报告导出。核实后仍会列出检查范围。请勿记录身份信息。','Session only. Notes are included in reports. Coverage stays visible. Omit identifying details.');
    box.append(hint);
    report.coverage.filter(needsReview).forEach((entry,index)=>{
      const record=report.manualReview[index],row=doc.createElement('div'),name=doc.createElement('label');
      const input=doc.createElement('input'),memo=doc.createElement('input');
      input.type='checkbox';input.checked=record.confirmed;
      const caption=coverageMessage(entry,report,t,label);
      name.append(input,doc.createTextNode(caption));row.append(name,memo);
      memo.type='text';memo.maxLength=240;memo.value=record.note;memo.placeholder=t('备注（选填）','Note (optional)');
      memo.setAttribute('aria-label',memo.placeholder+' · '+caption);
      memo.oninput=()=>{record.note=memo.value.slice(0,240);};
      input.onchange=()=>{record.confirmed=input.checked;refresh();changed();};
      box.append(row);
    });
    return box;
  }
  function coverageMessage(entry,report,t,label){
    const place=entry.panel?(label?.(entry.panel)||entry.panel):'';
    const check={
    '复杂裁切':['Complex clipping','Check the final crop manually. Bounding boxes alone cannot confirm complex clipping.'],
    '最终尺寸、可测文字和线条':['Final size, measurable text and lines',`${report.summary.objects} measured objects, including ${report.summary.texts} text objects.`],
    '文字相交':['Text intersections','Bounding-box screening requires human review; a partial result is not exhaustive.'],
    '文字与背景对比':['Text/background contrast','Only established opaque uniform backgrounds are checked. Images, gradients and complex occlusion are not inferred.'],
    '色觉与灰度区分':['Colour-vision and grayscale separation',entry.status==='partial'?'Many colours; treated as a continuous scale and not compared pairwise.':'Simulated from declared colours. Whether colour carries group meaning is not inferred; images and gradients are excluded.'],
    '统计与数据设计':['Statistics and data design',entry.status==='recorded'?'Structured data and analysis records exist; this does not revalidate model assumptions.':'Structured data binding is unavailable. Independence, pairing, replication and uncertainty definitions cannot be established from the image.'],
    '报告容量':['Report capacity',`${report.summary.issues} findings detected; only the first 2000 retained. Correct in batches and review again.`],
    '无法测量的对象':['Unmeasurable objects','Some geometry could not be measured reliably and is not counted as passing.']
  }[entry.check]||[entry.title||entry.check,entry.english||entry.detail],status={measured:['已测量','Measured'],recorded:['有分析记录','Recorded'],partial:['部分可核查','Partial'],unverifiable:['无法核实','Unverifiable']}[entry.status]||[entry.status,entry.status];return t(`${place} ${entry.check} · ${status[0]} — ${entry.detail}`,`${place} ${check[0]} · ${status[1]} — ${check[1]}`);}
  function mount(host){
    const doc=host.document||document,en=()=>host.language?.()==='en',translations=new Map(),labels=new Set(),t=(zh,english)=>{const pair=[zh,english];translations.set(zh,pair);translations.set(english,pair);return en()?english:zh;};
    const localText=text=>{const value=doc.createTextNode(text),pair=translations.get(text);if(pair)labels.add({value,pair});return value;};
    const node=(tag,text,cls)=>{const el=doc.createElement(tag);if(text)el.append(localText(text));if(cls)el.className=cls;return el;};
    const workspaceName=()=>t('检查与导出','Review & export');
    const section=node('aside',null,'quality-workspace');section.id='qualityWorkspace';section.hidden=true;section.setAttribute('aria-label',workspaceName());
    const heading=node('div',null,'quality-heading'),title=node('h2',workspaceName()),close=node('button','×');close.type='button';close.setAttribute('aria-label',t('关闭质检','Close review'));heading.append(title,close);
    const note=node('p',t('本地运行 · 按最终导出尺寸检查 · 每项修改可预览、取消和撤销','Local review at final export size. Preview, cancel and undo edits.'),'quality-note');
    const form=node('div',null,'quality-thresholds');
    function field(label,value,min,max,step){const wrap=node('label',label),input=node('input');input.type='number';input.min=min;input.max=max;input.step=step;input.value=value;wrap.append(input);form.append(wrap);return input;}
    const font=field(t('最小字号（pt）','Minimum text (pt)'),8,4,36,.5),line=field(t('最小线宽（pt）','Minimum line (pt)'),.25,.1,3,.05);
    const scan=node('button',t('检查当前图形','Review current figure')),exportReport=node('button',t('保存检查报告','Save report')),status=node('p','','quality-status');status.setAttribute('role','status');
    scan.id='qualityScan';status.id='qualityStatus';
    const firstFigureActions=node('div',null,'quality-first-figure-actions');firstFigureActions.id='qualityFirstFigureActions';firstFigureActions.hidden=true;
    const actions=node('div',null,'quality-actions');actions.append(scan,exportReport);exportReport.disabled=true;
    const results=node('div',null,'quality-results'),previewBar=node('div',null,'quality-preview-bar'),previewNote=node('span'),keep=node('button',t('保留修改','Keep edits'),'primary'),cancel=node('button',t('取消预览','Cancel preview'));
    const compare=node('button',t('对照修改前','Compare before edits')),collapsePreview=node('button',t('收起侧栏','Hide sidebar')),changes=node('details',null,'quality-preview-changes'),changeTitle=node('summary',t('具体改动','Changes')),changeList=node('ul');
    compare.setAttribute('aria-pressed','false');changes.append(changeTitle,changeList);
    previewBar.hidden=true;previewBar.append(previewNote,changes,keep,cancel,compare,collapsePreview);
    const layouts=node('details'),layoutTitle=node('summary',t('排版建议','Layout suggestions')),layoutNote=node('p',t('复用现有母版与原生横竖版；预览不会写入工程。锁定位置或内容不被强行移动。','Reuses existing masters and native variants. Preview does not save edits. Locked content is protected.'));
    const layoutActions=node('div',null,'quality-actions');layouts.append(layoutTitle,layoutNote,layoutActions);
    if(host.tidyLayout){
      const row=node('div',null,'quality-actions'),label=node('label',t('统一间距（pt）','Equal gap (pt)'));
      const gap=node('input'),tidy=node('button',t('对齐当前网格','Align current grid'));
      gap.id='qualityGridGap';gap.type='number';gap.min='0';gap.max='100';gap.step='any';gap.style.width='76px';
      tidy.id='qualityTidyGrid';tidy.type='button';label.append(gap);row.append(label,tidy);
      layouts.append(node('p',t('保留顺序和跨格，按行列对齐。留空取横纵间距的平均值。有锁定、组合、标注或自定义裁切时保留原间距。','Keep panel order and spans. Leave blank to average both gaps. Locks, groups, annotations or cropping preserve the current gaps.')),row);
      let draft;
      gap.oninput=()=>{if(draft&&draft===previewSession)cancelPreview();};
      tidy.onclick=()=>attempt(()=>{
        cancelPreview();
        if(!gap.validity.valid)throw Error(t('间距应为 0–100 pt。','Enter a gap between 0 and 100 pt.'));
        const result=host.tidyLayout(gap.value===''?null:gap.valueAsNumber);
        const {changed,fixed,conflicts,protectedSpacing,gaps}=result;
        const message=[
          t('对齐 '+changed.length+' 张','Aligned '+changed.length),
          t('间距 ','Gaps ')+gaps.x+' × '+gaps.y+' pt',
          protectedSpacing?t('保留原间距','Original gaps kept'):'',
          fixed.length?t('保护 '+fixed.length+' 张','Protected '+fixed.length):'',
          conflicts.length?t('为避免重叠或越界跳过 '+conflicts.length+' 张','Skipped '+conflicts.length+' to avoid overlap or clipping'):''
        ].filter(Boolean).join(' · ');
        if(!changed.length&&!result.gapChanged){say(t('无需调整。','No changes. ')+message);return;}
        preview(result.state,message);draft=previewSession;
      });
    }
    for(const [id,zh,english]of [['balanced','均衡','Balanced'],['portrait','纵向','Portrait'],['focus','重点大图','Focus']]){const b=node('button',t(zh,english));b.type='button';b.onclick=()=>attempt(()=>preview(host.layoutPlan(id),t('排版预览','Layout preview')));layoutActions.append(b);}
    const collaboration=node('details'),collabTitle=node('summary',t('与 Skill 协作','Skill collaboration')),collabNote=node('p',t('复制任务后，粘贴到你的 AI 对话；将返回的 JSON 粘回这里预览。','Copy the task into your AI chat, then paste its JSON reply here to preview.'));
    collaboration.id='qualityCollaboration';
    const collabActions=node('div',null,'quality-actions'),inspect=node('button',t('导出检查清单','Export inspection')),importPatch=node('button',t('预览 AI 修改','Preview AI edits')),patchFile=node('input');patchFile.id='qualityPatchFile';patchFile.type='file';patchFile.accept='.json,application/json';patchFile.hidden=true;collabActions.append(inspect);actions.append(importPatch,patchFile);collaboration.append(collabTitle,collabNote);
    const askAI=node('button',t('请 AI 检查当前图','Ask AI to review this figure'));
    const previewClipboard=node('button',t('从剪贴板预览','Preview from clipboard'));
    previewClipboard.id='qualityPreviewClipboard';
    const copyTask=node('button',t('复制局部 Skill 任务（含图中文字）','Copy scoped Skill task with figure text'));
    const editRequest=node('textarea',null,'quality-request'),requestLabel=node('label',t('这次想改什么？','What should change?'));
    editRequest.id='qualityEditRequest';editRequest.rows=2;editRequest.maxLength=1000;requestLabel.append(editRequest);
    const pasteEdits=node('details',null,'quality-paste'),pasteTitle=node('summary',t('粘贴 Skill 修改','Paste Skill edits')),pasted=node('textarea'),previewPasted=node('button',t('预览粘贴的修改','Preview pasted edits')),recopy=node('button');
    pasted.rows=4;pasteTitle.id='pasteSkillEdits';pasted.setAttribute('aria-labelledby',pasteTitle.id);
    recopy.hidden=true;pasteEdits.append(pasteTitle,pasted,previewPasted,recopy);
    pasted.oninput=()=>{recopy.hidden=true;};
    const handoff=node('div',null,'quality-handoff'),prompt=node('textarea'),copyPrompt=node('button',t('复制指令','Copy instructions'));
    handoff.hidden=true;prompt.readOnly=true;prompt.rows=4;
    prompt.setAttribute('aria-label',t('给 Skill 的指令','Instructions for the Skill'));
    handoff.append(prompt,copyPrompt);
    actions.insertBefore(askAI,importPatch);
    actions.insertBefore(previewClipboard,importPatch);
    collaboration.append(requestLabel,copyTask,pasteEdits,collabActions);
    const scientificReview=node('label'),scientificConfirmed=node('input');scientificReview.className='quality-scientific-review';scientificReview.hidden=true;scientificConfirmed.type='checkbox';scientificReview.append(scientificConfirmed,localText(t('已核对研究设计、图例、数据绑定和展示重点；同意本次修改。','I verified the design, legend, data binding and display purpose and agree to these edits.')));previewBar.prepend(scientificReview);scientificConfirmed.onchange=()=>keep.disabled=!scientificConfirmed.checked;
    const workflow=node('div',null,'quality-delivery'),primary=node('div',null,'quality-delivery-actions');
    primary.append(scan);
    const advanced=node('details'),advancedTitle=node('summary',t('字号与线宽阈值','Text & stroke thresholds'));
    advanced.id='qualityAdvanced';advanced.append(advancedTitle,form,note);
    section.append(heading,previewBar,workflow,primary,status,firstFigureActions,results,advanced,actions,handoff,layouts,collaboration);doc.body.append(section);
    const refreshPdf=mountPdfReview({host,node,t,advanced,activeSettings,
      currentWidth:()=>selectedOutput()?.widthMm??host.currentOutput?.()?.widthMm??host.keptProfile?.()?.widthMm});
    const captions=host.captionPanels&&typeof StudioFigureCaption!=='undefined'?StudioFigureCaption.mount(host):null;
    if(captions)layouts.before(captions.element);
    if(host.planning){
      const planner=node('details'),summary=node('summary',t('把已有结果组织成组图','Plan a figure from existing results')),description=node('p',t('逐项说明已有小图要回答的问题。系统只安排已确认的结果，不补造实验或推断因果链。','Declare each existing panel’s question. Only confirmed results are arranged; no experiments or causal chain are invented.')),fields=node('div'),prepare=node('button',t('读取当前小图','Read current panels')),build=node('button',t('生成组图建议','Plan figure')),downloadPlan=node('button',t('保存结果规划','Save figure plan')),plans=node('div');build.disabled=true;downloadPlan.disabled=true;
      planner.append(summary,description,prepare,fields,build,downloadPlan,plans);section.append(planner);let inspection=null,bindings=null,inputs=[],planned=null;
      prepare.onclick=()=>attempt(async()=>{const before=identity(),value=await host.inspection();if(!current(before))throw Error(t('工程已变化，请重新读取','Project changed; read panels again'));inspection=value;bindings=before;fields.replaceChildren();inputs=[];plans.replaceChildren();planned=null;downloadPlan.disabled=true;
        const labels={overview:['研究概况','Overview'],comparison:['组间比较','Comparison'],relationship:['关系与关联','Relationship'],morphology:['形态图像','Morphology'],validation:['验证结果','Validation'],other:['其他已确认结果','Other confirmed result']};for(const p of inspection.panels){const group=node('fieldset'),legend=node('legend',p.id+' · '+p.name),role=node('select'),question=node('input'),confirmed=node('input'),confirmLabel=node('label');for(const id of host.planning.ROLES){const option=node('option',t(...labels[id]));option.value=id;role.append(option);}role.value='other';question.type='text';question.maxLength=500;question.placeholder=t('此图回答什么研究问题？','Which research question does this panel answer?');question.setAttribute('aria-label',p.id+' '+t('研究问题','Research question'));confirmed.type='checkbox';confirmLabel.className='quality-result-confirm';confirmLabel.append(confirmed,localText(t('结果与用途已由研究者确认','Result and purpose confirmed by researcher')));group.append(legend,role,question,confirmLabel);fields.append(group);inputs.push({panel:p.id,role,question,confirmed});}build.disabled=false;
      });
      function invalidatePlan(){if(planned){cancelPreview();planned=null;plans.replaceChildren();downloadPlan.disabled=true;}}
      fields.addEventListener('input',invalidatePlan);fields.addEventListener('change',invalidatePlan);
      build.onclick=()=>attempt(()=>{if(!inspection||!current(bindings))throw Error(t('工程已变化，请重新读取当前小图','Project changed; read panels again'));planned=host.planning.plan(inspection,inputs.map(r=>({panel:r.panel,role:r.role.value,question:r.question.value,confirmed:r.confirmed.checked})));plans.replaceChildren();downloadPlan.disabled=!planned.ready;if(!planned.ready)throw Error(t('请补充所有研究问题并确认已有结果；不会自动填充缺失内容。','Provide every research question and confirm results. Missing content is not filled automatically.'));plans.append(node('p',planned.order.join(' → ')));for(const [index,note]of planned.notes.entries())plans.append(node('p',t(note,['Order follows researcher-declared display roles, not a causal evidence hierarchy.','Only existing panels are used; no missing experiments or A–H results are fabricated.','Researchers must verify images and external analyses; absent data binding does not invalidate a result.','Applying changes only the arrangement; existing labels, legends, statistics and data mappings are retained.'][index]||note)));for(const option of planned.suggestions){const b=node('button',t(option.name,{balanced:'Balanced',portrait:'Portrait',focus:'Focus'}[option.id]));b.onclick=()=>attempt(()=>{if(!current(bindings))throw Error(t('工程已变化，请重新读取当前小图','Project changed; read panels again'));preview(host.layoutPlan(option.id,planned.order),t('基于已确认结果的组图预览','Preview confirmed-result figure plan'));});plans.append(b);}});
      downloadPlan.onclick=()=>attempt(async()=>{if(!planned?.ready||!current(bindings))throw Error(t('请重新生成当前工程规划','Regenerate a plan for the current project'));await host.download({...planned,author:'a',createdAt:new Date().toISOString()},'figure-studio-result-plan.json');});
    }
    let controller=null,ticket=0,report=null,reportIdentity=null,previewSession=null,lastPreflight=null;
    let policyKey=null;
    function syncSettings(){
      const profile=host.keptProfile?.(),key=JSON.stringify([host.captionProject?.(),profile||null]);
      if(policyKey!==key){
        policyKey=key;
        font.value=profile?.minTextPt??8;line.value=profile?.minLinePt??.25;
        queueMicrotask(refreshPdf);
      }
    }
    function activeSettings(){
      syncSettings();
      const maximum=host.keptProfile?.()?.maxTextPt;
      if(maximum&&font.valueAsNumber>maximum)throw Error(t('最小字号不能大于期刊配置上限 '+maximum+' pt。','Minimum text exceeds the profile maximum of '+maximum+' pt.'));
      return host.quality.profile({minTextPt:font.valueAsNumber,minLinePt:line.valueAsNumber,maxTextPt:host.keptProfile?.()?.maxTextPt});
    }
    const identity=()=>host.identity(),current=before=>{const now=identity();return before.length===now.length&&before.every((v,i)=>v===now[i]);};
    const coverageLabel=entry=>coverageMessage(entry,report,t,host.displayLabel);
    const say=text=>status.textContent=text;
    async function attempt(work){try{return await work();}catch(e){if(e.name!=='AbortError')say(host.t?.(e.message)||e.message);return false;}}
    const triggerText=()=>{if(host.trigger){
      host.trigger.textContent=section.hidden&&previewSession?t('继续质检预览','Resume review preview'):workspaceName();
      host.trigger.title=t('期刊尺寸、投稿检查与保存图片','Journal sizing, preflight and image export');
      host.trigger.setAttribute('aria-expanded',String(!section.hidden));
    }};
    let syncDelivery=()=>{},recheck=false,returnScope=null;
    // An export check is a transient output choice, never a project resize.
    function exportScope(scope) {
      returnScope=scope?{...scope,project:host.captionProject?.(),snapshot:host.snapshot?.()}:null;
      syncDelivery(true);
    }
    function selectedOutput(){
      if(returnScope&&(returnScope.project!==host.captionProject?.()||returnScope.snapshot!==host.snapshot?.()))returnScope=null;
      return returnScope;
    }
    function clearPreview(){previewSession=null;previewBar.hidden=true;recheck=false;scan.disabled=false;triggerText();syncDelivery(true);}
    function cancelPreview(){previewSession?.cancel('review-cancel');clearPreview();}
    function preview(next,label,requiresScientificReview=false){
      cancelPreview();if(!next)return;
      previewSession=host.preview(next,clearPreview);
      if(!previewSession)throw Error(t('预览未能建立','Could not start preview'));
      scientificReview.hidden=!requiresScientificReview;scientificConfirmed.checked=false;keep.disabled=requiresScientificReview;
      changes.hidden=true;changeList.replaceChildren();compare.setAttribute('aria-pressed','false');
      previewNote.textContent=label;previewBar.hidden=false;say(t('在真实画布查看效果；保留后只记录一次撤销。','Review on the actual canvas. Keeping edits creates one undo step.'));
      syncDelivery();
    }
    compare.onclick=()=>attempt(()=>{
      const original=compare.getAttribute('aria-pressed')!=='true';
      if(previewSession?.showOriginal(original))compare.setAttribute('aria-pressed',String(original));
    });
    collapsePreview.onclick=()=>{section.hidden=true;triggerText();host.trigger?.focus();};
    function previewText(planned){
      if(!planned.changed.length)throw Error(t('没有可安全修改的文字；锁定、统计结果及富文本保持原样。','No text can be changed safely. Locked, statistical and rich text stay as they are.'));
      preview(planned.next,t(`文字修改 ${planned.changed.length} 处（跳过 ${planned.skipped} 处锁定、统计结果或富文本）`,`${planned.changed.length} text edits (${planned.skipped} locked, statistical or rich text skipped)`));
      changes.hidden=false;changes.open=planned.changed.length<=8;
      for(const item of planned.changed.slice(0,60))changeList.append(node('li',item.from+' → '+item.to));
    }
    // Draw outside an isolated snapshot so no review frames enter the project.
    async function annotatedReview(match,before,fromExport=false){
      const valid=()=>current(before)&&!previewSession;
      const stale=t('图形已变化，请重新检查','Figure changed. Run review again.');
      if(!valid())throw Error(stale);
      const out=match.output,scope=out?.custom?{panel:out.panel,widthMm:out.widthMm,dpi:out.dpi,format:out.format}:null;
      const issues=match.issues.filter(i=>i.bounds),paper=match.paper;
      if(!issues.length)return;
      const capture=await host.capture(scope);
      let url,resize;
      try{
        if(!valid())throw Error(stale);
        url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(capture.svg)],{type:'image/svg+xml'}));
      }finally{capture.cleanup();}
      const dialog=doc.createElement('dialog');dialog.id='qualityGeometry';
      const release=()=>{resize?.disconnect();URL.revokeObjectURL(url);dialog.remove();};
      dialog.onclose=release;
      try{
        const button=(title,fn)=>{const b=node('button');b.type='button';b.textContent=title;b.onclick=fn;return b;};
        const head=node('header'),title=node('strong'),note=node('p'),viewport=node('div',null,'quality-map-view');
        const sheet=node('div',null,'quality-map-sheet'),image=node('img'),marker=node('span',null,'quality-map-marker');
        const foot=node('footer'),number=node('span'),message=node('p');
        title.id='qualityGeometryTitle';dialog.setAttribute('aria-labelledby',title.id);
        title.textContent=t('在成图上查看','Review on figure')+' · '+Number(out.widthMm.toFixed(2))+' × '+Number(out.heightMm.toFixed(2))+' mm';
        note.textContent=t('仅显示能定位的几何问题。标框不会导出。','Only findings with measured bounds are shown. Frames are excluded from export.');
        const closeView=button(t('关闭','Close'),()=>dialog.close());
        const toggle=button('',()=>{marker.hidden=!marker.hidden;draw();});
        let index=0,zoomed=false;
        const zoom=button('',()=>{zoomed=!zoomed;draw();});
        const previous=button(t('上一处','Previous'),()=>{index=(index+issues.length-1)%issues.length;draw();});
        const next=button(t('下一处','Next'),()=>{index=(index+1)%issues.length;draw();});
        const locate=button(t('回画布定位','Locate on canvas'),()=>{
          const target=issues[index].target;
          dialog.close();
          if(fromExport)doc.getElementById('closeImageExport')?.click();
          if(!valid()||!target||!host.locate(target)){
            section.hidden=false;triggerText();say(t('无法定位对象，请重新检查。','Could not locate the object. Review again.'));
          }
        });
        locate.className='primary';
        function draw(){
          const item=issues[index],b=item.bounds;
          const limit=v=>Math.max(0,Math.min(1,v));
          const x=limit((b.x-paper.x)/paper.width),y=limit((b.y-paper.y)/paper.height);
          const r=limit((b.x+b.width-paper.x)/paper.width),bottom=limit((b.y+b.height-paper.y)/paper.height);
          const fit=Math.max(1,Math.min(viewport.clientWidth-32,(viewport.clientHeight-32)*paper.width/paper.height));
          const factor=zoomed?Math.min(4,8000/Math.max(fit,fit*paper.height/paper.width)):1;
          sheet.style.width=fit*factor+'px';
          sheet.style.height=fit*factor*paper.height/paper.width+'px';
          Object.assign(marker.style,{left:x*100+'%',top:y*100+'%',width:(r-x)*100+'%',height:(bottom-y)*100+'%'});
          number.textContent=(index+1)+' / '+issues.length;
          message.textContent=issueMessage(item,t);locate.disabled=!item.target;
          next.disabled=previous.disabled=issues.length<2;
          toggle.textContent=marker.hidden?t('显示标框','Show frame'):t('隐藏标框','Hide frame');
          zoom.textContent=zoomed?t('查看全图','Fit figure'):t('局部放大','Zoom in');
          viewport.scrollLeft=sheet.clientWidth*(x+r)/2-viewport.clientWidth/2+16;
          viewport.scrollTop=sheet.clientHeight*(y+bottom)/2-viewport.clientHeight/2+16;
        }
        head.append(title,toggle,zoom,closeView);
        image.alt=t('本次成图尺寸预览','Preview at the selected output size');
        image.onerror=()=>{note.textContent=t('预览无法载入，请关闭后重试。','Preview unavailable. Close and retry.');marker.hidden=true;};
        image.src=url;sheet.append(image,marker);viewport.append(sheet);
        message.setAttribute('aria-live','polite');
        foot.append(previous,number,next,locate);
        dialog.append(head,note,viewport,message,foot);doc.body.append(dialog);dialog.showModal();draw();
        resize=new ResizeObserver(draw);resize.observe(viewport);
      }catch(e){release();throw e;}
    }
    function paint(){
      results.replaceChildren();if(!report)return;
      const output=report.output;
      const intro=node('div',null,'quality-overview');intro.id='qualityOverview';
      if(output){
        const dim=n=>Number(n.toFixed(3));
        const scope=output.panel?(host.displayLabel?.(output.panel)||output.panel):t('整张组图','Whole figure');
        intro.append(node('strong',scope+' · '+dim(output.widthMm)+' × '+dim(output.heightMm)+' mm · '+output.dpi+' dpi'));
      }
      const totals=node('p'),refresh=()=>{totals.textContent=reviewText(report.review,t);};
      refresh();intro.append(totals,node('p',basisText(report.reviewBasis,t)));
      const framed=report.issues.filter(i=>i.bounds);
      if(framed.length){
        const map=node('button',t('在图上查看','Review on figure')+' · '+framed.length,'primary');
        map.id='qualityMap';map.onclick=()=>attempt(()=>annotatedReview(report,reportIdentity));
        intro.prepend(map);
      }
      if(output?.custom)intro.append(node('p',t('本次导出沿用预检尺寸。恢复工程尺寸后可检查整图并预览修改。','This export retains the reviewed size. Use project size to review the whole figure and preview edits.')));
      results.append(intro);
      if(report.manualReview.length)results.append(manualChecks(doc,report,t,refresh,host.displayLabel));
      const canFix=!output?.custom&&!report.issues.some(i=>['data-draft','pending-layout'].includes(i.code));
      if(report.submission){const summary=node('details',null,'submission-assessment'),p=report.submission.profile;summary.append(node('summary',t('检查依据 · ','Guidance · ')+p.name));summary.open=!!report.review.profile;if(report.submission.rule){
        const rule=report.submission.rule;
        summary.append(node('p',rule.title+' · '+host.describeRule(rule,en())));
        for(const issue of report.submission.guidance)summary.append(node('p','! '+t(issue.zh,issue.en)));
      }
      if(p.source)summary.append(node('p',t('来源 · ','Source · ')+p.source));if(p.checkedOn)summary.append(node('p',t('核对日期 · ','Checked · ')+p.checkedOn));for(const check of report.submission.checks){const names={width:t('成图宽度','Final width'),dpi:t('栅格分辨率','Raster resolution'),height:t('最大高度','Maximum height'),'review-thresholds':t('本次预检阈值','Review thresholds')};const display=value=>check.id==='review-thresholds'?t('字号 '+value.minTextPt+' pt、线宽 '+value.minLinePt+' pt','Text '+value.minTextPt+' pt, line '+value.minLinePt+' pt'):Number(value).toLocaleString(en()?'en':'zh-CN',{maximumFractionDigits:2})+(check.unit?' '+check.unit:'');summary.append(node('p',(check.ok?'✓ ':'! ')+names[check.id]+': '+display(check.actual)+' / '+t('要求 ','required ')+display(check.required??check.maximum)));}summary.append(node('p',t('以上为配置匹配检查；实际内容问题见下方。没有核实外部期刊要求，也不构成投稿认证。','These checks compare settings. See content findings below. External journal requirements are not verified; this is not submission certification.')));results.append(summary);}
      const resizeable=i=>['small-text','large-text'].includes(i.code)&&i.target?.key;
      const sizes=report.issues.filter(resizeable);
      if(canFix&&sizes.length){
        const fix=node('button',t('批量预览字号调整','Preview text size adjustments'));
        fix.id='qualityFixSizes';
        fix.onclick=()=>attempt(()=>{
          if(!current(reportIdentity))throw Error(t('图形已变化，请重新检查','Figure changed. Run review again.'));
          const planned=host.fixPlan(sizes,report.profile);
          if(planned.skipped>=sizes.length)throw Error(t('没有可安全调整的字号。','No text sizes can be adjusted safely.'));
          const count=planned.changed??sizes.length-planned.skipped;
          const skipped=planned.skipped?t(' · 跳过 '+planned.skipped+' 处锁定或不支持的文字',' · '+planned.skipped+' locked or unsupported items skipped'):'';
          preview(planned.next,t('预览调整 '+count+' 处字号','Preview '+count+' text sizes')+skipped);
          recheck=true;section.scrollTop=0;keep.focus({preventScroll:true});
        });
        intro.append(fix);
      }
      const notation=report.issues.filter(i=>i.code==='notation'&&i.plain&&(i.target?.key||i.target?.annotation));if(canFix&&host.textPlan&&notation.length){const fix=node('button',t('批量预览记号修正','Preview notation fixes'));fix.id='qualityFixNotation';fix.onclick=()=>attempt(()=>{if(!current(reportIdentity))throw Error(t('图形已变化，请重新检查','Figure changed. Run review again.'));previewText(host.textPlan(notation.map(i=>({target:i.target,from:i.text,to:i.suggestion})),{scripts:true}));});results.append(fix);}
      const controls=node('div',null,'quality-filter'),filter=node('select'),list=node('ol');
      filter.setAttribute('aria-label',t('筛选检查项目','Filter findings'));filter.id='qualityIssueFilter';
      const option=(value,text)=>{const o=node('option',text);o.value=value;filter.append(o);};
      option('',t('全部待检查项','All findings')+' · '+report.issues.length);
      const counts=new Map();
      for(const i of report.issues)counts.set(i.code,(counts.get(i.code)||0)+1);
      for(const [code,count] of counts)option(code,t(...(labelsByCode[code]||[code,code]))+' · '+count);
      const more=node('button',t('显示更多','Show more'));
      function jump(item,target,caption){
        const button=node('button',caption);button.type='button';
        button.onclick=()=>{
          if(!current(reportIdentity))return say(t('图形已变化，请重新检查','Figure changed. Run review again.'));
          if(previewSession)return say(t('请先保留或取消预览。','Keep or cancel the preview first.'));
          if(item.dataset.issue==='displaced-points'&&host.reviewEvidence){
            closePanel();host.reviewEvidence(target.panel);return;
          }
          if(item.dataset.issue==='field-calibration'){
            closePanel();target={...target,fieldCalibration:true};
          }
          if(!host.locate(target))say(t('未能定位该对象，请重新检查。','Cannot locate the object. Run review again.'));
        };
        item.append(button);
      }
      function paintList(limit=50){
        list.replaceChildren();
        const matches=filter.value?report.issues.filter(i=>i.code===filter.value):report.issues;
        const groups=new Map();
        for(const issue of matches.slice(0,limit)){
          const item=node('li'),target=issue.target,title=t(...(labelsByCode[issue.code]||[issue.code,issue.code]));
          const id=target?.panel,place=id?(host.displayLabel?.(id)||host.panelName?.(id)||id):target?.annotation;
          let owner=list;
          if(!filter.value&&counts.get(issue.code)>=4&&['small-text','large-text','journal-font','thin-line','journal-line'].includes(issue.code)){
            if(!groups.has(issue.code)){
              const row=node('li',null,'quality-group'),group=node('details'),nested=node('ol');
              group.dataset.group=issue.code;
              group.append(node('summary',title+' · '+counts.get(issue.code)+t(' 处',' items')),nested);
              row.append(group);list.append(row);groups.set(issue.code,nested);
            }
            owner=groups.get(issue.code);
          }
          item.dataset.issue=issue.code;
          item.append(node('strong',place?place+' · '+title:title),node('p',issueMessage(issue,t)));
          if(target)jump(item,target,issue.code==='displaced-points'?t('核对位置','Check positions'):issue.code==='field-calibration'?t('核对标定','Check calibration'):t('定位','Locate'));
          if(issue.cell&&target?.panel&&host.locateCell){
            const jumpCell=node('button',t('查看冲突单元格','Show affected cells'));
            jumpCell.onclick=()=>attempt(()=>{
              if(!current(reportIdentity))throw Error(t('图形已变化，请重新检查','Figure changed. Run review again.'));
              closePanel();host.locateCell(target.panel,issue.cell);
            });item.append(jumpCell);
          }
          if(issue.related)jump(item,issue.related,t('定位另一处','Locate other'));
          if(canFix&&resizeable(issue)){
            const fix=node('button',t('预览调整','Preview adjustment'));
            fix.onclick=()=>attempt(()=>{
              if(!current(reportIdentity))throw Error(t('图形已变化，请重新检查','Figure changed. Run review again.'));
              const planned=host.fixPlan([issue],report.profile);
              if(planned.skipped)throw Error(t('该对象已锁定或不支持安全字号调整','Object is locked or does not support safe text sizing'));
              preview(planned.next,t('字号预览','Text preview'));
            });
            item.append(fix);
          }
          owner.append(item);
        }
        more.hidden=matches.length<=limit;more.onclick=()=>paintList(limit+50);
      }
      if(counts.size){controls.append(filter);results.append(controls,list,more);filter.onchange=()=>paintList();paintList();}
      if(report.images?.length){
        const imageList=node('details');imageList.id='qualityImages';
        imageList.append(node('summary',t('图像像素与标定记录','Image resolution and calibration')+' · '+report.images.length));
        for(const image of report.images){
          const group=node('div',null,'quality-image'),id=image.source?.panel;
          const caption=(id?host.displayLabel?.(id)||id:'')+(image.target?.annotation?t(' · 放大图',' · Inset'):'');
          const resolution=image.dpi?Math.round(image.dpi)+' dpi':t('像素未知','Pixel size unavailable');
          const width=image.widthUm?t('原图标定宽度 ','Source calibration ')+Number(image.widthUm.toPrecision(6))+' μm':t('无可核实的工程标定','No project calibration on record');
          group.append(node('strong',[caption,resolution].filter(Boolean).join(' · ')),node('p',width));
          if(image.target)jump(group,image.target,t('定位','Locate'));
          if(image.source&&image.target?.annotation)jump(group,image.source,t('定位原图','Locate source'));
          imageList.append(group);
        }
        results.append(imageList);
      }
      const coverage=node('details'),summary=node('summary',t('已检查范围与无法核实项','Coverage and unverifiable checks'));coverage.open=report.coverage.some(c=>c.check==='统计与数据设计'&&c.status==='unverifiable');coverage.append(summary);for(const entry of report.coverage)coverage.append(node('p',coverageLabel(entry)));for(const [index,limit]of report.limitations.entries())coverage.append(node('p',t(limit,['Bounding-box screening does not certify pixel-level occlusion.','No specimen units, uncertainty definition, calibration or statistical model is inferred from an image.','This report is a snapshot. Review again after changing the figure or export size.'][index]||limit)));results.append(coverage);
    }
    async function inspectOutput(scope,settings,signal,progress){
      let capture;
      try{
        capture=await host.capture(scope);
        const {svg,panels,output,readImage,validateGroups}=capture;
        const measured=await host.quality.measure(svg,{signal,panels,output,readImage,validateGroups});
        capture.cleanup();capture=null;
        if(signal.aborted)return null;
        progress?.();
        const kept=host.keptProfile?.();
        const result=await host.quality.inspectAsync(measured,{...settings,maxTextPt:kept?.maxTextPt,guide:host.guideFor?.(kept?.ruleId)},{signal});
        if(host.submissionAssessment)result.submission=host.submissionAssessment(settings,output);
        return attachReview(result,host.snapshot?.()||result);
      }finally{capture?.cleanup();}
    }
    function accept(result,before){
      report=result;reportIdentity=before;paint();exportReport.disabled=false;
      say(t('检查完成；定位与修改前请核对研究含义。','Review complete. Check scientific meaning before making edits.'));
      host.onReviewComplete?.();
    }
    function scanFigure(scope=null){
      return attempt(async()=>{
        cancelPreview();controller?.abort();controller=new AbortController();
        const signal=controller.signal,own=++ticket,before=identity();
        report=null;exportReport.disabled=true;results.replaceChildren();
        say(t('正在测量最终尺寸；仍可编辑画布…','Measuring final size; the canvas remains editable…'));
        const settings=activeSettings();
        const result=await inspectOutput(scope,settings,signal,()=>say(t('正在本地后台检查结构与文字…','Checking geometry and text in a local background worker…')));
        if(signal.aborted||own!==ticket||!result)return;
        if(!current(before))return say(t('检查期间图形已变化，请重新检查。','Figure changed during review. Run it again.'));
        accept(result,before);
      });
    }
    // Render a detached SVG in an image document. Filter IDs cannot collide
    // with the live artboard. No style or DOM node is written into the project.
    if(host.quality?.VISION){
      const vision=node('button',t('灰度与色觉预览','Colour vision preview'));
      vision.type='button';vision.id='qualityVision';actions.append(vision);
      vision.onclick=()=>attempt(async()=>{
        const before=identity();vision.disabled=true;
        let capture,dialog;
        const urls=new Set(),ns='http://www.w3.org/2000/svg';
        const release=url=>{if(urls.delete(url))URL.revokeObjectURL(url);};
        const dispose=()=>{for(const url of urls)release(url);dialog?.remove();};
        try{
          capture=await host.capture();
          if(!current(before))throw Error(t('图形已变化，请重新打开预览。','Figure changed. Reopen the preview.'));
          const original=capture.svg.cloneNode(true),out=capture.output;
          capture.cleanup();capture=null;
          const urlFor=svg=>{
            const url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml'}));
            urls.add(url);return url;
          };
          const make=(parent,tag,text='')=>{const el=doc.createElement(tag);el.textContent=text;parent.append(el);return el;};
          dialog=doc.createElement('dialog');dialog.id='visionDialog';dialog.setAttribute('aria-labelledby','visionTitle');
          const head=make(dialog,'header');
          make(head,'h2',t('成图对照','Compare figure')).id='visionTitle';
          const mode=make(head,'select');mode.id='visionMode';mode.setAttribute('aria-label',t('模拟方式','Simulation'));
          for(const [key,zh,english]of [['grayscale','灰度','Grayscale'],['protan','红色盲模拟','Protanopia'],['deutan','绿色盲模拟','Deuteranopia'],['tritan','蓝色盲模拟','Tritanopia']]){
            make(mode,'option',t(zh,english)).value=key;
          }
          const zoom=make(head,'select');zoom.id='visionZoom';zoom.setAttribute('aria-label',t('显示比例','Zoom'));
          for(const [key,label]of [['fit',t('适合窗口','Fit')],['1','100%'],['2','200%'],['4','400%']])make(zoom,'option',label).value=key;
          make(head,'button',t('关闭','Close')).onclick=()=>dialog.close();
          const views=make(dialog,'div');views.className='vision-pair';
          const panels=[0,1].map(()=>{
            const panel=make(views,'section'),title=make(panel,'strong'),port=make(panel,'div'),img=make(port,'img');
            img.draggable=false;img.onerror=()=>{title.textContent=t('无法加载成图，请关闭后重新检查。','Image unavailable. Close and review again.');};
            return {title,port,img};
          });
          panels.forEach(({port},index)=>{
            port.onscroll=()=>{
              const other=panels[1-index].port;
              if(other.scrollTop!==port.scrollTop)other.scrollTop=port.scrollTop;
              if(other.scrollLeft!==port.scrollLeft)other.scrollLeft=port.scrollLeft;
            };
          });
          const left=panels[0],right=panels[1];
          left.img.alt=left.title.textContent=t('原始配色','Original colours');
          left.img.src=urlFor(original);
          const update=()=>{
            const svg=original.cloneNode(true),id='vision-'+crypto.randomUUID();
            const defs=doc.createElementNS(ns,'defs'),filter=doc.createElementNS(ns,'filter'),matrix=doc.createElementNS(ns,'feColorMatrix');
            filter.id=id;filter.setAttribute('color-interpolation-filters','linearRGB');
            matrix.setAttribute('type','matrix');matrix.setAttribute('values',host.quality.VISION[mode.value].flatMap(row=>[...row,0,0]).concat([0,0,0,1,0]).join(' '));
            filter.append(matrix);defs.append(filter);
            const wrapper=doc.createElementNS(ns,'g');wrapper.setAttribute('filter','url(#'+id+')');
            for(const child of [...svg.children])if(!['defs','metadata','title','desc','style'].includes(child.localName))wrapper.append(child);
            svg.append(defs,wrapper);
            release(right.img.src);right.img.alt=right.title.textContent=mode.selectedOptions[0].textContent;
            right.img.src=urlFor(svg);
          };
          const size=()=>{
            for(const {img}of panels){
              img.style.width=zoom.value==='fit'?'100%':(out.widthMm*96/25.4*Number(zoom.value))+'px';
              img.style.height=zoom.value==='fit'?'100%':'auto';
            }
          };
          mode.onchange=update;zoom.onchange=size;dialog.onclose=dispose;
          make(dialog,'footer',out.widthMm.toFixed(1)+' × '+out.heightMm.toFixed(1)+' mm · '+t('只读模拟，左右同步滚动。100% 按 96 CSS 像素/英寸显示，实际大小取决于屏幕。请配合图形、线型或文字区分组别。','Read-only simulation with linked scrolling. 100% uses 96 CSS pixels/inch. Physical size varies by display. Use shapes, line styles or labels to distinguish groups.'));
          doc.body.append(dialog);size();update();dialog.showModal();
        }catch(e){dispose();throw e;}
        finally{capture?.cleanup();vision.disabled=false;}
      });
    }
    scan.onclick=()=>scanFigure(selectedOutput());
    if(host.journal&&host.currentOutput&&host.openImage){
      const core=host.journal;
      function input(id,label,type='select'){
        const wrap=node('label',label),value=node(type);value.id=id;
        wrap.append(value);workflow.append(wrap);return value;
      }
      const choice=(select,value,label)=>{const option=node('option',label);option.value=value;select.append(option);};
      const journal=input('qualityJournal',t('期刊与图种','Journal and figure')),
        stage=input('qualityStage',t('使用阶段','Stage')),
        width=input('qualityWidth',t('成图宽度（mm）','Width (mm)'),'input'),
        format=input('qualityFormat',t('文件格式','File format'));
      Object.assign(width,{type:'number',min:'20',max:'2000',step:'any'});
      choice(journal,'',t('通用检查','General review'));
      for(const guide of core.catalog)choice(journal,guide.id,guide.title);
      choice(stage,'submission',t('投稿与返修','Submission'));
      choice(stage,'draft',t('讨论草稿','Draft'));
      choice(stage,'final',t('终稿交付','Final artwork'));
      choice(format,'svg',t('SVG · 可编辑','SVG · editable'));
      choice(format,'tif',t('TIF · 无损','TIF · lossless'));
      choice(format,'png',t('PNG · 预览','PNG · preview'));
      const specs=node('div',null,'quality-delivery-specs'),dimensions=node('span'),custom=node('button',t('自定义配置','Custom profile')),
        advice=node('p',null,'quality-delivery-advice'),save=node('button',t('预览并导出','Preview & export'),'primary');
      custom.id='qualityCustom';save.id='qualityExport';advice.id='qualityAdvice';advice.setAttribute('aria-live','polite');
      const resetSize=node('button',t('恢复工程尺寸','Use project size'));
      resetSize.type='button';resetSize.id='qualityUseProject';resetSize.hidden=true;
      resetSize.onclick=()=>{exportScope(null);scanFigure();};
      specs.append(dimensions,resetSize,custom);workflow.append(specs,advice);primary.append(save);
      let lastProject,lastKey='',draft=null,wasPending=false,opening=false,widthError='';
      function syncOutputState(){
        const pending=!!host.pendingData?.();
        save.disabled=pending||opening||!!previewSession||!!widthError;
        scan.disabled=!!previewSession||!!widthError;
        save.textContent=pending?t('数据待同步','Pending data'):t('预览并导出','Preview & export');
        if(pending&&!previewSession){
          status.dataset.sync='pending';
          say(t('数据尚未同步。完成更新或撤销后即可预览。','Data pending. Finish or undo your edits to preview.'));
        }else if(wasPending&&!pending&&status.dataset.sync){
          delete status.dataset.sync;
          say(t('数据与画布已同步，可预览当前版本。','Data and figure in sync. Ready to preview.'));
        }
        wasPending=pending;
      }
      section.addEventListener('studio-data-status',()=>{if(!section.hidden)syncOutputState();});
      function describe(){
        if(widthError){
          dimensions.textContent='—';advice.textContent=widthError;
          advice.classList.add('quality-warning');
          return;
        }
        const current=host.currentOutput(),saved=draft?null:selectedOutput(),profile=draft?draft.profile:host.keptProfile(),w=draft?.widthMm??saved?.widthMm??current.widthMm,
          dpi=draft?.dpi??saved?.dpi??current.dpi,h=w/(saved?.ratio||current.widthMm/current.heightMm);
        const suggested=core.recommendFormat(profile,stage.value),recommended=suggested.toUpperCase();
        dimensions.textContent=(saved?.panel?t('单图 · ','Panel · '):'')+ +w.toFixed(3)+' × '+ +h.toFixed(3)+' mm'+(format.value==='svg'?'':' · '+dpi+' dpi');
        const flags=core.checkRule(profile,{widthMm:w,heightMm:h,dpi,format:format.value});
        const message=stage.value==='draft'?t('分享草稿建议 PNG','Share drafts as PNG'):
          stage.value==='final'?t('终稿建议 '+recommended+'，请核对字体与图像','Final artwork · '+recommended+' · verify fonts and images'):
          t('建议 '+recommended+' · 以期刊最新指南为准',recommended+' suggested · verify current guidance');
        advice.textContent=flags.length?flags.map(issue=>en()?issue.en:issue.zh).join(' · '):message;
        advice.classList.toggle('quality-warning',!!flags.length);
      }
      syncDelivery=(force=false)=>{
        const disabled=!!previewSession;
        if(force){widthError='';width.removeAttribute('aria-invalid');}
        for(const field of [journal,width,format,stage,custom])field.disabled=disabled;
        syncOutputState();
        if(!disabled)draft=null;
        if(section.hidden||disabled)return;
        const profile=host.keptProfile(),out=host.currentOutput(),project=host.captionProject?.(),key=JSON.stringify([project,profile||null]);
        if(key!==lastKey||force){
          journal.querySelector('[value="custom"]')?.remove();
          if(profile&&!profile.ruleId)choice(journal,'custom',profile.name);
          journal.value=profile?(profile.ruleId||'custom'):'';
          if(project!==lastProject){stage.value='submission';lastProject=project;}
          if(key!==lastKey)format.value=core.recommendFormat(profile,stage.value);
          lastKey=key;
        }
        const saved=selectedOutput();
        resetSize.hidden=!saved;
        width.min=saved?'1':'20';
        if(saved)format.value=saved.format;
        if((doc.activeElement!==width&&!widthError)||force)width.value=String(+(saved?.widthMm??out.widthMm).toFixed(3));
        refreshPdf.syncWidth?.();
        describe();
      };
      function plan(profile,widthMm,dpi){
        const next=host.submissionPlan(profile,widthMm);
        preview(next,(profile?.name||t('通用检查','General review'))+' · '+ +widthMm.toFixed(2)+' mm · '+dpi+' dpi');
        draft={profile,widthMm,dpi};recheck=true;scan.disabled=true;
        journal.value=profile?(profile.ruleId||'custom'):'';
        width.value=String(+widthMm.toFixed(3));format.value=core.recommendFormat(profile,stage.value);
        describe();section.scrollTop=0;keep.focus({preventScroll:true});
      }
      journal.onchange=()=>attempt(()=>{
        const out=host.currentOutput(),profile=journal.value?core.preset(journal.value,out.widthMm):null;
        try{plan(profile,profile?.widthMm??out.widthMm,profile?.dpi??out.dpi);}
        catch(error){syncDelivery(true);throw error;}
      });
      function validateWidth(){
        const out=host.currentOutput(),w=width.valueAsNumber,h=w/(selectedOutput()?.ratio||out.widthMm/out.heightMm);
        widthError=!Number.isFinite(w)||!width.checkValidity()?
          t('请输入 '+width.min+'–2000 mm 的宽度。','Enter a width from '+width.min+' to 2000 mm.'):
          h<1||h>2000?t('等比例高度须在 1–2000 mm 之间。','The linked height must be between 1 and 2000 mm.'):'';
        width.setAttribute('aria-invalid',String(!!widthError));
        syncOutputState();describe();
        return !widthError;
      }
      width.oninput=validateWidth;
      width.onchange=()=>attempt(()=>{
        if(!validateWidth())return;
        const out=host.currentOutput(),w=width.valueAsNumber;
        if(selectedOutput()){
          if(w!==returnScope.widthMm){
            returnScope.widthMm=w;
            delete returnScope.heightMm;
            refreshPdf.syncWidth?.();
            describe();scanFigure(returnScope);
          }
          return;
        }
        if(Math.abs(w-out.widthMm)<.0005)return;
        try{plan(host.keptProfile(),w,out.dpi);}catch(error){syncDelivery(true);throw error;}
      });
      width.onkeydown=event=>{if(event.key==='Enter'){event.preventDefault();width.blur();}};
      stage.onchange=()=>{format.value=core.recommendFormat(host.keptProfile(),stage.value);format.onchange();};
      format.onchange=()=>{if(selectedOutput()){returnScope.format=format.value;scanFigure(returnScope);}describe();};
      custom.onclick=()=>doc.getElementById('openSubmissionProfiles')?.click();
      save.onclick=()=>attempt(async()=>{
        if(widthError||previewSession||opening||host.pendingData?.()){syncOutputState();return;}
        opening=true;syncOutputState();
        try{
          const saved=selectedOutput();
          await host.openImage(format.value,saved&&{panel:saved.panel,widthMm:saved.widthMm,dpi:saved.dpi,heightMm:saved.heightMm});
        }finally{opening=false;syncOutputState();}
      });
    }
    const resetReport=()=>{
      controller?.abort();ticket++;report=null;exportReport.disabled=true;results.replaceChildren();
      say(t('请按当前阈值重新检查。','Run the review with the new thresholds.'));
    };
    for(const field of [font,line])field.addEventListener('input',()=>{resetReport();refreshPdf();});

    // Opening export starts an advisory review. It has its own cancellation
    // token and never applies changes, dismisses previews or delays a download.
    function installPreflight(){
      const menu=doc.getElementById('exportMenu'),options=doc.getElementById('exportOptions'),dialog=doc.getElementById('imageExportDialog');
      if(!menu||!options||!dialog||!host.dialogScope)return ()=>{};
      const controls=[],listeners=new AbortController(),signal=listeners.signal;
      let timer,running,cache=null;
      const enabled=entry=>entry.owner.open&&entry.button.getClientRects().length;
      const currentScope=entry=>entry.owner===dialog?host.dialogScope():null;
      const valid=(entry,scope)=>entry.owner!==dialog||!!scope&&scope.widthMm>=1&&scope.widthMm<=2000&&[300,600,900,1200].includes(scope.dpi);
      const settings=activeSettings;
      const show=(entry,phase,zh,en)=>{
        if(entry.map)entry.map.hidden=true;
        entry.button.dataset.phase=phase;
        entry.name.textContent=t('投稿预检','Preflight');
        entry.label.textContent=t(zh,en);
      };
      function display(entry,result){
        const {automatic:n,manual:m,profile:p}=result.review;
        show(entry,'ready','自动 '+n+' · 人工待核 '+m.pending+(p?' · 配置 '+p:'')+' ›',
          'Findings '+n+' · Manual '+m.pending+(p?' · Profile '+p:'')+' ›');
        entry.button.title=reviewText(result.review,t)+' · '+basisText(result.reviewBasis,t);
        if(entry.map){
          const marked=result.issues.filter(i=>i.bounds);
          if(marked.length){
            entry.map.textContent=t('在图上查看','Review on figure')+' · '+t(...(labelsByCode[marked[0].code]||[marked[0].code,marked[0].code]))+(marked.length>1?t(' 等 '+marked.length+' 处',' · '+marked.length):'');
            entry.map.hidden=false;
          }
        }
      }
      const cacheKey=scope=>JSON.stringify([scope,font.value,line.value,policyKey]);
      const cached=scope=>cache&&cache.key===cacheKey(scope)&&current(cache.before);
      function schedule(){
        clearTimeout(timer);running?.abort();syncSettings();
        const active=controls.filter(enabled);
        if(!active.length)return;
        const entries=dialog.open?active.filter(e=>e.owner===dialog):active;
        if(!entries.length)return;
        const entry=entries[0],scope=currentScope(entry);
        if(!valid(entry,scope))return show(entry,'pending','请核对尺寸或重新打开','Check size or reopen');
        if(cached(scope))return entries.forEach(e=>display(e,cache.result));
        entries.forEach(e=>show(e,'busy','检查中 · 仍可导出','Checking · Export available'));
        timer=setTimeout(async()=>{
          running=new AbortController();
          const signal=running.signal;
          try{
            const before=identity(),result=await inspectOutput(scope,settings(),signal);
            if(signal.aborted||!result)return;
            if(!current(before))return schedule();
            cache=lastPreflight={before,key:cacheKey(scope),result};
            entries.forEach(e=>display(e,result));
          }catch{
            if(!signal.aborted)entries.forEach(e=>show(e,'limited','未完成 · 查看原因','Incomplete · Details'));
          }
        },160);
      }
      function add(owner,id,parent){
        const button=node('button',null,'quality-preflight'),name=node('b'),label=node('span');
        button.id=id;button.type='button';button.append(name,label);label.setAttribute('aria-live','polite');
        const entry={button,name,label,owner};controls.push(entry);
        show(entry,'idle','查看详情 ›','Review ›');
        button.onclick=()=>{
          const scope=currentScope(entry);if(!valid(entry,scope))return schedule();
          if(owner===menu)menu.open=false;
          if(owner===dialog)doc.getElementById('closeImageExport').click();
          if(dialog.open)return;
          if(section.hidden)host.trigger.click();
          if(previewSession)return say(t('请先保留或取消当前预览。','Keep or cancel the existing preview first.'));
          try{settings();}catch{return say(t('请检查最小字号和线宽。','Check minimum text and line sizes.'));}
          exportScope(scope);
          if(cached(scope)){
            controller?.abort();ticket++;
            accept(cache.result,cache.before);
          }else scanFigure(scope);
          section.scrollTop=0;scan.focus({preventScroll:true});
        };
        if(owner===menu)parent.append(button);else parent.after(button);
        if(owner===dialog){
          const map=node('button',t('在图上查看','Review on figure'));
          map.type='button';map.id='dialogIssueMap';map.hidden=true;button.after(map);entry.map=map;
          map.onclick=async()=>{
            if(!cached(currentScope(entry)))return schedule();
            try{await annotatedReview(cache.result,cache.before,true);}
            catch{map.hidden=true;show(entry,'limited','请重新检查','Review again');}
          };
        }
      }
      add(menu,'exportPreflight',menu.querySelector('.header-menu-content'));
      add(options,'optionsPreflight',options.querySelector('p'));
      add(dialog,'dialogPreflight',doc.getElementById('imageExportDetail'));
      for(const entry of controls)entry.owner.addEventListener('toggle',schedule,{signal});
      for(const field of [font,line])field.addEventListener('input',schedule,{signal});
      dialog.addEventListener('input',schedule,{signal});
      const observed=new MutationObserver(()=>{
        captions?.refresh();
        if(!section.hidden&&!previewSession)syncDelivery();
        if(report&&!current(reportIdentity)&&!previewSession){
          report=null;exportReport.disabled=true;results.replaceChildren();
          if(!section.hidden)say(t('图形已变化，请重新检查。','Figure changed. Run review again.'));
        }
        schedule();
      });
      observed.observe(doc.getElementById('artboard'),{childList:true});
      observed.observe(dialog,{attributes:true,attributeFilter:['open']});
      doc.getElementById('language')?.addEventListener('change',()=>queueMicrotask(()=>{
        if(signal.aborted)return;
        for(const entry of controls)show(entry,'idle','查看详情 ›','Review ›');
        schedule();
      }),{signal});
      return ()=>{listeners.abort();observed.disconnect();clearTimeout(timer);running?.abort();controls.forEach(e=>{e.map?.remove();e.button.remove();});};
    }
    const disposePreflight=installPreflight();
    inspect.onclick=()=>attempt(async()=>{const value=await host.inspection();await host.download(value,'figure-studio-inspection.json');say(t('已导出本地清单，不含原图或测量数据表。','Local inspection exported without source images or measurement tables.'));});
    async function prepareTask(inline=false){
      const target=host.targetPanel(),before=identity(),scope=inline?host.taskScope():null;
      const inspection=await host.inspection(target,scope);
      if(!current(before)||host.targetPanel()!==target||(inline&&host.taskScope()!==scope))throw Error(t('所选小图已变化，请重试。','Selected panel changed. Try again.'));
      const label=inspection.selection?.label;
      const panelName=label?label+' ('+target+')':target;
      const task=t('检查字号、颜色对比度和样式一致性。','Review type size, colour contrast and style consistency.');
      const request=editRequest.value.trim();
      if(inline){
        const [panel]=inspection.panels;
        const labelOnly=scope==='label';
        const description=request||(labelOnly
          ?t('检查所选图号的字号与颜色。','Review the selected panel label’s size and colour.')
          :task);
        const selectedKeys=new Set(inspection.selection.keys);
        const elements=labelOnly?[]:panel.elements.filter(e=>e.tag==='text'||selectedKeys.has(e.key));
        const includedKeys=new Set(elements.map(e=>e.key));
        const findings=!labelOnly&&!request&&report&&current(reportIdentity)?report.issues
          .filter(issue=>issue.target?.panel===target&&includedKeys.has(issue.target.key))
          .map(({code,message,target})=>({code,message,key:target.key})):[];
        const labelStyles=t('图号用 panel.label.style，只填 type、panel、style；颜色字段为 fill。','Use panel.label.style with type, panel and style only; use fill for colour.');
        const elementStyles=labelOnly?'':t(' 图内元素用 element.style，另填 variant 和清单中的 key。字号用 SVG 本地单位，最终 pt 除以 pointFactor。',' For plot elements use element.style with the listed variant and key. For font size, divide final pt by pointFactor to get SVG units.');
        const instructions=t(
          '按清单中的 task 修改 Figure Studio 小图。只返回一个可粘贴的 JSON 代码块，字段为 schema（固定为 figure-studio-operations/1）、projectId、base（以小图 id 为键、revision 为值）和 operations（数组）。使用清单的原值。保留其他小图、数据和分析。无法确定目标时，请先询问。 ',
          'Apply the task in this Figure Studio inspection. Return one pasteable JSON code block with schema (figure-studio-operations/1), projectId, base (panel id mapped to its revision), and operations (an array). Use the exact values below. Preserve other panels, data and analysis. Ask if the target is unclear. '
        )+labelStyles+elementStyles;
        const {id,revision,variant,locked,displayLabel}=panel;
        return {instructions,schema:inspection.schema,projectId:inspection.projectId,
          task:{panel:target,scope,description,...(findings.length?{findings}:{})},
          selection:{panel:target,label,keys:labelOnly?[]:[...selectedKeys]},
          panels:[{id,revision,variant,locked,displayLabel,label:panel.label,elements}]};
      }
      const instructions=t(
        '请使用 polish-sci-figures，读取附件 figure-studio-ai-review.json。只检查小图 '+panelName+'。'+(request||task)+' 如需修改，请用清单中的工程 ID、版本和元素标识生成 figure-studio-operations/1 JSON，只针对该小图。保留其他小图、数据和分析。',
        'Use polish-sci-figures with the attached figure-studio-ai-review.json. Review panel '+panelName+' only. '+(request||task)+' If edits are needed, return a figure-studio-operations/1 JSON using the recorded project ID, revision and element keys. Preserve the other panels, data and analyses.'
      );
      const issues=report&&current(reportIdentity)?report.issues.filter(issue=>issue.target?.panel===target).map(({code,message,target})=>({code,message,target})):[];
      return {...inspection,author:'a',task:{panel:target,description:request||task,issues},instructions};
    }
    askAI.onclick=()=>attempt(async()=>{
      const task=await prepareTask();
      await host.download(task,'figure-studio-ai-review.json');
      prompt.value=task.instructions;handoff.hidden=false;
      say(t('交接文件已保存到本机。复制指令并在需要时附上文件。','Handoff saved locally. Copy the instructions and attach the file when ready.'));
    });
    async function copyScopedTask(){
      const {instructions,...inspection}=await prepareTask(true);
      const content=instructions+'\n\n'+JSON.stringify(inspection);
      if(new Blob([content]).size>65536)throw Error(t('当前清单较大，请用「请 AI 检查当前图」导出文件。','This inspection is large. Use “Ask AI to review this figure” to export a file.'));
      prompt.value=content;handoff.hidden=false;
      await copyInstructions(t('已复制任务和清单。可直接粘贴到 Skill。','Task and inspection copied. Paste them into the Skill.'));
    }
    copyTask.onclick=()=>attempt(copyScopedTask);
    async function copyInstructions(message){
      prompt.focus();prompt.select();
      try{
        await doc.defaultView.navigator.clipboard.writeText(prompt.value);
        say(message);
      }catch{
        say(t('指令已选中，可按 Ctrl/Cmd+C 复制。','Instructions selected. Press Ctrl/Cmd+C to copy.'));
      }
    }
    copyPrompt.onclick=()=>attempt(()=>copyInstructions(t('已复制 Skill 指令','Skill instructions copied')));
    async function previewOperations(value,allowProse=false){
      recopy.hidden=true;
      if(new Blob([value]).size>2000000)throw Error(t('操作内容超过 2 MB','Operation JSON exceeds 2 MB'));
      const source=value.trim();
      let patch;
      try{patch=JSON.parse(source);}catch{
        const fences=[...source.matchAll(/^[ \t]{0,3}(`{3,}|~{3,})([^\r\n]*)/gm)];
        const [start,end]=fences;
        if(fences.length!==2||start[1]!==end[1]||!/^(?:json)?$/i.test(start[2].trim())||end[2].trim()
          ||!allowProse&&(start.index!==0||end.index+end[0].length!==source.length)){
          throw Error(t('操作内容不是有效的 JSON。请粘贴纯 JSON 或只含一个 JSON 代码块的回复。','The operation content is not valid JSON. Paste plain JSON or a reply with exactly one JSON code block.'));
        }
        try{patch=JSON.parse(source.slice(start.index+start[0].length,end.index));}catch{
          throw Error(t('代码块里的 JSON 无法读取，请重新复制。','Could not read the JSON in the code block. Copy it again.'));
        }
      }
      let plan;
      try{plan=await host.preflight(patch);}catch(error){
        if(allowProse&&error.code==='stale-target'){
          const [first]=patch.operations;
          if(first&&patch.operations.every(op=>op?.panel===first.panel&&['panel.label.style','element.style'].includes(op.type))){
            const label=host.displayLabel(first.panel)||first.panel;
            const owner=identity()[0];
            recopy.textContent=t('按当前状态重新复制小图 '+label+' 的任务','Copy a fresh task for panel '+label);
            recopy.onclick=()=>attempt(async()=>{
              if(identity()[0]!==owner||!host.locate({panel:first.panel,label:first.type==='panel.label.style'}))throw Error(t('目标小图不在当前工程。','The target panel is no longer in this project.'));
              await copyScopedTask();
              recopy.hidden=true;
            });
            recopy.hidden=false;
            recopy.focus();
          }
        }
        throw error;
      }
      return previewOperationPlan(plan,patch.reason);
    }
    function previewOperationPlan(plan,reason){
      const targets=plan.affected.map(id=>host.displayLabel(id)||id);
      const panels=targets.length<=3?t('小图 '+targets.join('、'),(targets.length===1?'Panel ':'Panels ')+targets.join(', '))
        :t(targets.length+' 个小图',targets.length+' panels');
      const count=t(plan.changes.length+' 项修改',plan.changes.length+(plan.changes.length===1?' edit':' edits'));
      const explanation=plan.requiresScientificReview&&reason?' · '+reason:'';
      const items=host.operationDetails(plan);
      preview(plan.next,panels+' · '+count+explanation,plan.requiresScientificReview);
      changes.hidden=!items.length;changes.open=items.length<=4;
      for(const item of items.slice(0,24))changeList.append(node('li',item));
      if(items.length>24)changeList.append(node('li',t('其余 '+(items.length-24)+' 项可在画布对照。', 'Compare the remaining '+(items.length-24)+' changes on the canvas.')));
    }
    importPatch.onclick=()=>patchFile.click();
    patchFile.onchange=()=>attempt(async()=>{
      const file=patchFile.files?.[0];patchFile.value='';if(!file)return;
      if(file.size>2000000)throw Error(t('操作文件超过 2 MB','Operation file exceeds 2 MB'));
      await previewOperations(await file.text());
    });
    async function startPastedPreview(){
      await previewOperations(pasted.value,true);
      handoff.hidden=true;
      pasted.value='';pasteEdits.open=false;
      (keep.disabled?scientificConfirmed:keep).focus();
    }
    previewPasted.onclick=()=>attempt(startPastedPreview);
    previewClipboard.onclick=()=>attempt(async()=>{
      let value='';
      try{value=await doc.defaultView.navigator.clipboard.readText();}catch{}
      collaboration.open=pasteEdits.open=true;
      if(!value.trim()){
        pasted.focus();
        return say(t('请在输入框粘贴回复，再点预览。','Paste the reply in the field, then preview it.'));
      }
      pasted.value=value;
      await startPastedPreview();
    });
    exportReport.onclick=()=>attempt(async()=>{if(!report||!current(reportIdentity))throw Error(t('图形已变化，请重新检查','Figure changed. Run review again.'));await host.download({...report,author:'a',createdAt:new Date().toISOString()},'figure-quality-report.json');});
    keep.onclick=()=>attempt(async()=>{
      const check=recheck;
      if(await previewSession?.commit()){
        if(check){returnScope=null;syncSettings();syncDelivery(true);return scanFigure();}
        say(t('已保留修改；可撤销。请重新检查最终图形。','Edits kept; undo is available. Review the final figure again.'));
      }
    });cancel.onclick=cancelPreview;
    function leaveExport(){
      if(!returnScope)return;
      returnScope=null;resetReport();
    }
    function closePanel(){controller?.abort();ticket++;section.hidden=true;leaveExport();cancelPreview();host.trigger?.focus();}
    close.onclick=closePanel; // Draft Escape handling stays with the editor's IME-aware transaction manager.
    host.trigger.onclick=()=>{
      if(!section.hidden)return closePanel();
      captions?.refresh();syncSettings();
      section.hidden=false;triggerText();syncDelivery(true);section.scrollTop=0;
      (previewSession?(keep.disabled?scientificConfirmed:keep):scan).focus();
    };
    const refreshLanguage=()=>{for(const item of labels){if(!item.value.isConnected){labels.delete(item);continue;}item.value.nodeValue=en()?item.pair[1]:item.pair[0];}triggerText();syncDelivery(true);section.setAttribute('aria-label',workspaceName());close.setAttribute('aria-label',t('关闭质检','Close review'));};
    const languageField=doc.getElementById('language'),languageChange=()=>queueMicrotask(()=>{refreshLanguage();refreshPdf();});languageField?.addEventListener('change',languageChange);
    // Attaching a preflight must never delay or trigger an export. A different
    // panel, geometry or revision is explicitly recorded as unchecked.
    function exportReview(out,panel,format,proof){
      let basis;
      try{basis=reviewBasis(activeSettings(),host.keptProfile?.());}catch{/* Invalid inputs never reuse a previous review. */}
      const match=[lastPreflight,{before:reportIdentity,result:report}].find(entry=>
        entry&&matchesOutput(entry.result,out,panel,format,basis)&&current(entry.before))?.result;
      return {review:reviewSummary(match,proof),reviewBasis:match?.reviewBasis||null,manualReview:match?.manualReview.map(item=>({...item}))||[]};
    }
    function refreshReview(){
      if(report&&current(reportIdentity)&&!previewSession){
        const scroll=section.scrollTop,open=results.querySelector('.manual-checks')?.open;
        paint();
        if(open&&results.querySelector('.manual-checks'))results.querySelector('.manual-checks').open=true;
        section.scrollTop=scroll;
      }
    }
    function previewIssue(issue,profile){
      if(['small-text','large-text'].includes(issue.code)){
        const planned=host.fixPlan([issue],profile);
        if(planned.skipped)throw Error(t('该对象已锁定或不支持安全字号调整。','The object is locked or cannot safely be resized.'));
        preview(planned.next,t('字号预览','Text preview'));
      }else if(issue.code==='notation'&&issue.plain){
        previewText(host.textPlan([{target:issue.target,from:issue.text,to:issue.suggestion}],{scripts:true}));
      }else throw Error(t('请手动检查此项。','Review the item manually.'));
      section.hidden=false;triggerText();section.scrollTop=0;
    }
    triggerText();
    return {element:section,close:closePanel,activeSettings,exportReview,refreshReview,previewIssue,open(){leaveExport();section.hidden=false;triggerText();syncDelivery(true);},showTextPlan(plan){section.hidden=false;triggerText();return attempt(()=>previewText(plan()));},showOperationPlan(plan){section.hidden=false;triggerText();previewOperationPlan(plan);keep.focus();},reviewProfile(profile){leaveExport();syncSettings();font.value=profile.minTextPt;line.value=profile.minLinePt;section.hidden=false;refreshLanguage();refreshPdf();return scan.onclick();},dispose(){disposePreflight();closePanel();languageField?.removeEventListener('change',languageChange);labels.clear();section.remove();},refresh(){if(previewSession&&!previewSession.isCurrent())cancelPreview();}};
  }
  // A file review is independent of the open canvas. Never mark a project or
  // export as checked on the basis of a separately chosen document.
  function pdfPlacement(page,targetMm,minPt){
    const sourceMm=Number.isFinite(page.width_pt)&&page.width_pt>0?page.width_pt*25.4/72:null;
    const ratio=sourceMm===null?null:targetMm===null?1:targetMm/sourceMm;
    const size=page.smallest_pt==null||ratio===null?null:page.smallest_pt*ratio;
    return {page:page.page,source_width_mm:sourceMm,placed_width_mm:targetMm??sourceMm,
      ratio,original_min_pt:page.smallest_pt,estimated_min_pt:size,
      below_minimum:size===null?null:size<minPt-.005};
  }
  function mountPdfReview({host,node,t,advanced,activeSettings,currentWidth}){
    const box=node('details');box.id='qualityPdf';
    box.append(node('summary',t('复检成品 PDF','Review a final PDF')));
    advanced.before(box);
    if(!host.reviewPdf){
      box.append(node('p',t('请用桌面版或本机服务打开，PDF 只在本机检查。','Open the desktop app or local server for on-device PDF review.'),'quality-note'));
      return ()=>{};
    }
    const input=node('input'),choose=node('button',t('选择 PDF 检查','Choose PDF to review'));
    input.type='file';input.accept='application/pdf,.pdf';input.hidden=true;input.id='qualityPdfFile';
    const save=node('button',t('保存 PDF 检查报告','Save PDF review')),clear=node('button',t('清除结果','Clear results'));
    const recheck=node('button',t('按当前设置复检','Recheck with current settings'),'primary');
    recheck.id='qualityPdfRecheck';
    const line=node('p',null,'quality-note'),result=node('div'),controls=node('div',null,'quality-actions');
    line.setAttribute('role','status');line.id='qualityPdfStatus';result.id='qualityPdfPages';
    for(const button of [choose,recheck,save,clear])button.type='button';
    controls.append(recheck,choose,save,clear);save.hidden=clear.hidden=recheck.hidden=true;
    box.append(node('p',t('仅在本机读取 · 最多 20 MB、60 页 · 不更改工程','On-device only · Up to 20 MB and 60 pages · Project unchanged'),'quality-note'),input,controls,line,result);
    let report=null,name='',sourceFile=null,checkedProfile=null,checkedAt=null;
    // Width only changes a projection of the measured PDF. It never resizes
    // the figure or invalidates the original file's geometry.
    const sizing=node('div',null,'pdf-placement'),caption=node('label',t('刊登宽度（mm）','Placed width (mm)'));
    const width=node('input'),options=node('div',null,'pdf-sizes'),hint=node('p',null,'quality-note');
    Object.assign(width,{id:'qualityPdfWidth',type:'number',min:'1',max:'2000',step:'any'});
    caption.htmlFor=width.id;caption.append(width);
    const follow=node('button',t('跟随画布','Follow canvas')),original=node('button',t('原页尺寸','Original size'));
    const presetWidths=[89,183];
    const presets=presetWidths.map(value=>{
      const b=node('button',value+' mm');
      b.onclick=()=>setWidth('custom',value);
      return b;
    });
    options.append(follow,...presets,original);
    for(const b of options.children)b.type='button';
    sizing.append(caption,options,hint);sizing.hidden=true;line.before(sizing);
    let widthMode='canvas';
    const activeWidth=()=>widthMode==='original'?null:width.valueAsNumber;
    const validWidth=()=>widthMode==='original'||(Number.isFinite(activeWidth())&&activeWidth()>=1&&activeWidth()<=2000);
    const autoWidth=()=>{const n=currentWidth();return Number.isFinite(n)&&n>=1&&n<=2000?+n.toFixed(3):null;};
    function setWidth(mode,mm){
      const selected=mode==='canvas'?autoWidth():mm;
      widthMode=mode==='canvas'&&!selected?'original':mode;
      width.value=widthMode==='original'?'':String(selected);
      paint();
    }
    width.oninput=()=>{widthMode='custom';paint();};
    follow.onclick=()=>setWidth('canvas');
    original.onclick=()=>setWidth('original');
    // The PDF is local and independent of canvas edits. Only its review
    // criteria can invalidate the findings, including while a scan is in flight.
    const profileKey=()=>JSON.stringify(host.keptProfile?.()||null);
    function currentThreshold(){
      try{return activeSettings().minTextPt;}catch{return null;}
    }
    function currentReport(minPt){
      return report&&minPt!==null&&minPt===report.min_pt&&checkedProfile===profileKey();
    }
    // Preview data lives only in this dialog, never in the project or the JSON report.
    async function locate(start,labels,mode='findings'){
      const owner=report,file=sourceFile;
      if(!owner||!file||!host.previewReviewedPage)return;
      const findings=mode==='findings',minimum=mode==='minimum';
      const all=findings?owner.pages.flatMap(page=>page.candidates.map((issue,index)=>({page,issue,index}))):
        owner.pages.map(page=>({page}));
      const viewer=node('dialog'),header=node('div'),notice=node('p'),bar=node('div'),viewport=node('div'),paper=node('div'),frame=node('div');
      const close=node('button',t('关闭','Close')),zoom=node('button');
      const prev=node('button',findings?t('上一处','Previous'):t('上一页','Previous page'));
      const next=node('button',findings?t('下一处','Next'):t('下一页','Next page'));
      for(const b of [close,prev,next,zoom])b.type='button';
      viewer.id='pdfFindingViewer';viewer.setAttribute('aria-label',findings?t('PDF 问题定位','PDF findings'):t('成品 PDF 预览','Final PDF preview'));
      notice.setAttribute('role','status');viewport.className='pdf-review-viewport';paper.className='pdf-review-paper';
      frame.className='pdf-review-rect';frame.hidden=true;header.append(notice,close);bar.append(prev,zoom,next);
      viewport.append(paper);viewer.append(header,viewport,bar);box.ownerDocument.body.append(viewer);
      let at=start,shown=null,detail=false,serial=0;
      function center(){
        if(!shown)return;
        const rect=findings?shown.boxes[all[at].index]:minimum?shown.smallest:null,img=paper.firstChild;
        paper.style.width=detail?'220%':'100%';
        frame.hidden=!rect;
        frame.classList.toggle('pdf-small',minimum||all[at].issue?.code==='small-text');
        zoom.textContent=detail?t('整页','Fit width'):t('放大查看','Zoom in');
        zoom.disabled=false;
        if(!rect){
          viewport.scrollTop=viewport.scrollLeft=0;return;
        }
        const [x,y,r,b]=rect,W=img.naturalWidth,H=img.naturalHeight;
        Object.assign(frame.style,{left:100*x/W+'%',top:100*y/H+'%',width:100*(r-x)/W+'%',height:100*(b-y)/H+'%'});
        viewport.scrollLeft=(x+r)/2/W*img.clientWidth-viewport.clientWidth/2;
        viewport.scrollTop=(y+b)/2/H*img.clientHeight-viewport.clientHeight/2;
      }
      async function show(index){
        const token=++serial;at=index;
        prev.disabled=next.disabled=zoom.disabled=true;
        const {page,issue}=all[at];
        const subject=findings?labels[issue.code]:minimum&&page.smallest_pt!=null?
          t('最小字号 ','Smallest text ')+page.smallest_pt+' pt':t('成品预览','Final page');
        const title=t('第 '+page.page+' 页','Page '+page.page)+' · '+subject+' · '+(at+1)+' / '+all.length;
        notice.textContent=title;frame.hidden=true;
        let valid=()=>viewer.open&&report===owner&&token===serial;
        try{
          if(shown?.page!==page.page){
            shown=null;paper.replaceChildren();notice.textContent=title+' · '+t('载入中…','Loading…');
            const pageData=await host.previewReviewedPage(file,owner.min_pt,page.page-1);
            if(!valid())return;
            if(pageData.page!==page.page||pageData.boxes.length!==page.candidates.length||
               (owner.source_sha256&&owner.source_sha256!==pageData.source_sha256))throw Error();
            const img=node('img');img.alt=t('成品页预览','Final page preview');img.src='data:image/png;base64,'+pageData.png;
            await img.decode();if(!valid())return;
            shown={page:pageData.page,boxes:pageData.boxes,smallest:pageData.smallest_box};paper.replaceChildren(img,frame);
          }
          const offPage=findings?!shown.boxes[all[at].index]:minimum&&page.smallest_pt!=null&&!shown.smallest;
          notice.textContent=title+(offPage?' · '+t('标记在页外，请查看原件','Off page. Check the original.'):'');center();
        }catch{if(valid())notice.textContent=title+' · '+t('预览不可用，请对照原件','Preview unavailable. Check the original.');}
        finally{if(valid()){prev.disabled=!at;next.disabled=at===all.length-1;}}
      }
      viewer.onclose=()=>{serial++;viewer.remove();};
      close.onclick=()=>viewer.close();prev.onclick=()=>show(at-1);next.onclick=()=>show(at+1);
      zoom.onclick=()=>{detail=!detail;center();};
      viewer.addEventListener('keydown',e=>{
        if(e.isComposing)return;
        if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();e.stopPropagation();(e.key==='ArrowLeft'?prev:next).click();}
      });
      viewer.showModal();show(start);
    }
    // Rebuild only presentation rows. The width input retains focus and its
    // in-progress decimal value while the user compares placement sizes.
    const number=x=>String(+x.toFixed(2));
    const cardText=(tag,text,cls)=>{const el=node(tag,null,cls);el.textContent=text;return el;};
    function paint(){
      if(!report)return;
      result.replaceChildren();
      const minPt=currentThreshold(),stale=!currentReport(minPt),invalid=!validWidth();
      const source=report.source_sha256?name+t(' · 文件版本 ',' · Revision ')+report.source_sha256.slice(0,8):name;
      line.title=report.source_sha256?'SHA-256 · '+report.source_sha256:'';
      save.hidden=save.disabled=stale||invalid;recheck.hidden=!stale;recheck.disabled=minPt===null;
      line.classList.toggle('quality-warning',stale||invalid);
      sizing.hidden=stale;
      if(stale){
        line.textContent=source+' · '+(minPt===null?
          t('报告已过期。请先检查字号与线宽阈值。','Report out of date. Check the text and stroke thresholds.'):
          minPt===report.min_pt?
          t('期刊配置已更改，请重新检查。','Journal profile changed. Recheck the PDF.'):
          t('报告已过期，字号阈值 ','Report out of date. Text threshold ')+report.min_pt+' → '+minPt+' pt');
        return;
      }
      const target=activeWidth(),projected=widthMode!=='original';
      follow.setAttribute('aria-pressed',String(widthMode==='canvas'));
      original.setAttribute('aria-pressed',String(!projected));
      width.placeholder=t('原页','Original');
      width.setAttribute('aria-invalid',String(invalid));
      for(const [i,b] of presets.entries())b.setAttribute('aria-pressed',String(widthMode==='custom'&&presetWidths[i]===target));
      hint.textContent=projected?
        t('按整页等比缩放估算。裁切或局部放置请另核对。','Assumes proportional scaling of the full page. Check cropped placements separately.'):
        t('只看 PDF 原页。输入宽度可预估缩放后的字号。','Original PDF only. Enter a width to estimate text after scaling.');
      if(invalid){
        line.textContent=t('请输入 1–2000 mm，或选择原页尺寸。','Enter 1–2000 mm or select Original size.');
        return;
      }
      const pages=report.pages,total=pages.reduce((n,p)=>n+p.candidates.length,0);
      const estimates=pages.map(page=>pdfPlacement(page,target,minPt));
      const small=projected?estimates.filter(v=>v.below_minimum).length:0;
      const measured=!total&&pages.some(p=>p.coverage!=='native')?
        t('部分内容需目视复核','Visual review needed'):
        total+(total===1?t(' 处待复核',' finding'):t(' 处待复核',' findings'));
      const scaleWarning=small+(small===1?t(' 页预计偏小',' page below threshold after scaling'):t(' 页预计偏小',' pages below threshold after scaling'));
      line.textContent=source+' · '+pages.length+(pages.length===1?t(' 页',' page'):t(' 页',' pages'))+
        t(' · 字号阈值 ',' · Text threshold ')+report.min_pt+' pt · '+
        (small?(total?measured+' · ':'')+scaleWarning:measured);
      const labels={'small-text':t('字号偏小','Small text'),'page-clipping':t('超出页面','Outside page'),'text-overlap':t('文字可能重叠','Text overlap'),'text-stroke':t('线条可能穿字','Line across text'),'text-overpaint':t('填充可能遮字','Fill may obscure text')};
      let offset=0;
      for(const [i,page] of pages.entries()){
        const v=estimates[i],counts={},parts=[],card=node('div',null,'pdf-page-card');
        const title=t('第 ','Page ')+page.page+t(' 页','');
        card.append(cardText('strong',title+' · '+(v.source_width_mm===null?
          t('无法核实原页尺寸','Page scale unavailable'):t('原页宽 ','Original width ')+number(v.source_width_mm)+' mm')));
        if(page.smallest_pt!=null){
          const sizes=node('div',null,'pdf-type-sizes');
          function measure(label,pt,low){
            const col=node('span');col.append(cardText('small',label),cardText('b',number(pt)+' pt'));
            col.classList.toggle('pdf-type-low',low);
            sizes.append(col);
          }
          measure(t('最小可测字号','Smallest measured text'),page.smallest_pt,page.smallest_pt<minPt-.005);
          if(projected&&v.estimated_min_pt!==null){
            sizes.append(cardText('span','→','pdf-arrow'));
            measure(number(target)+t(' mm 时预计',' mm estimate'),v.estimated_min_pt,v.below_minimum);
          }
          card.append(sizes);
          if(projected&&v.below_minimum){
            card.append(cardText('p',t('预计低于 ','Estimated below ')+minPt+
              t(' pt。可增大原稿字号或刊登宽度。',' pt. Increase source type size or placed width.'),'pdf-size-warning'));
          }
        }
        for(const item of page.candidates)counts[item.code]=(counts[item.code]||0)+1;
        for(const [code,count] of Object.entries(counts))parts.push((labels[code]||code)+' × '+count);
        if(page.coverage==='unavailable')parts.push(t('无可测文字，请目视复核','No measurable text. Check visually.'));
        else if(page.coverage==='partial')parts.push(t('仅部分可测','Partial coverage'));
        else if(!page.candidates.length&&!(projected&&v.below_minimum))parts.push(t('原页可测范围内未发现问题','No findings in measured content on the original page'));
        if(parts.length)card.append(cardText('p',parts.join(' · '),'quality-note'));
        if(host.previewReviewedPage){
          const start=offset,actions=node('div',null,'pdf-page-actions');
          function action(label,index,mode){
            const b=cardText('button',label);b.type='button';b.onclick=()=>locate(index,labels,mode);actions.append(b);
          }
          if(page.candidates.length)action(t('查看标记 · ','Show findings · ')+title,start,'findings');
          if(projected&&v.below_minimum&&page.smallest_bounds_pt)action(t('定位最小字号','Locate smallest text'),i,'minimum');
          action(t('查看成品','Preview page'),i,'pages');
          card.append(actions);
        }
        offset+=page.candidates.length;result.append(card);
      }
      result.append(cardText('p',t('检查原页的字号、页边、文字重叠、描边和不透明填充。图片、转曲、旋转、嵌套、裁切、透明效果和自定义缩放请目视核对。每页最多 500 处。','Original-page checks cover type size, edges, overlaps, strokes and opaque fills. Inspect images, outlines, rotation, nesting, clipping, transparency and custom scaling visually. Up to 500 findings per page.'),'quality-note'));
    }
    function reset(){
      report=null;name='';sourceFile=null;checkedProfile=null;checkedAt=null;input.value='';line.textContent='';line.title='';result.replaceChildren();
      line.classList.remove('quality-warning');save.hidden=clear.hidden=recheck.hidden=sizing.hidden=true;
    }
    choose.onclick=()=>input.click();
    clear.onclick=()=>{reset();choose.focus();};
    save.onclick=()=>{
      if(!currentReport(currentThreshold())||!validWidth())return paint();
      const profile=host.keptProfile?.(),target=activeWidth();
      const placement={mode:widthMode,full_page:target!==null,target_width_mm:target,
        profile_id:profile?.ruleId||null,profile_width_mm:profile?.widthMm??null,
        pages:report.pages.map(page=>pdfPlacement(page,target,report.min_pt))};
      const key=report.source_sha256?.slice(0,12)||'local';
      const filename='figure-pdf-review-'+key+'-'+(target===null?'original':target+'mm')+'-'+report.min_pt+'pt.json';
      host.download({...report,placement,checkedAt,source_bytes:sourceFile.size,author:'a',createdAt:new Date().toISOString()},filename);
    };
    async function check(file){
      if(!file||choose.disabled)return;
      const followCanvas=file!==sourceFile||checkedProfile!==profileKey()||widthMode==='canvas';
      reset();
      if(!file.size||file.size>20000000){line.textContent=t('请选择不超过 20 MB 的非空 PDF。','Choose a nonempty PDF up to 20 MB.');return;}
      choose.disabled=true;
      try{
        const minPt=activeSettings().minTextPt;
        checkedProfile=profileKey();
        line.textContent=t('正在本机检查 PDF…','Reviewing PDF locally…');
        report=await host.reviewPdf(file,minPt);
        checkedAt=new Date().toISOString();name=file.name;sourceFile=file;clear.hidden=false;
        if(followCanvas)setWidth('canvas');else paint();
      }catch(error){
        reset();line.textContent=t('检查未完成。','Review incomplete. ')+error.message;
      }finally{choose.disabled=false;}
    }
    input.onchange=()=>check(input.files[0]);
    recheck.onclick=()=>check(sourceFile);
    paint.syncWidth=()=>{
      if(report&&widthMode==='canvas'&&autoWidth()!==activeWidth())setWidth('canvas');
    };
    return paint;
  }
  return {mount,issueMessage,labelsByCode,basisText,reviewBasis,matchesOutput,reviewSummary,reviewText,attachReview,manualChecks};
});
