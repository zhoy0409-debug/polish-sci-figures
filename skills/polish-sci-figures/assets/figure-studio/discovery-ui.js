/* Figure Discovery controller. Existing renderer, sanitizer and install/undo are injected. */
'use strict';
const FigureDiscoveryUI=(()=>{
 // Language changes remount the inspector. Keep the File only in memory and
 // never include the workbook or unused sheet names in serialized snapshots.
 const workbookDrafts=new WeakMap(),designDrafts=new WeakMap(),sourceDrafts=new WeakMap();
 const messages={reference_group:['请重新确认参照组','Review the reference group'],design:['实验设计','Study design'],data_level:['数据层级','Data level'],unit_confirmed:['确认实验单位和字段','Confirm experimental unit and fields'],outcome_type:['结局类型','Outcome type'],technical_replicates:['是否有技术重复','Technical replicates'],nesting:['嵌套关系','Nesting'],columns:['缺少字段','Missing fields'],numeric:['数值字段须为有限数值','Numeric fields must be finite'],missing_values:['必需字段有缺失值；请先处理','Required values are missing; resolve first'],duplicate_cells:['同一对象有重复记录','Duplicate observation keys'],repeated_units:['对象 ID 重复，不能当独立样本','Repeated IDs cannot be treated as independent'],sample_size:['观测数或变化不足','Insufficient observations or variation'],constant_values:['组内数值变化不足','Insufficient within-group variation'],group_count:['组数超出图型范围','Group count outside supported range'],pair_order:['确认前后对比顺序','Confirm before/after contrast order'],pair_cells:['配对字段或组别不完整','Incomplete pairing fields'],incomplete_pairs:['存在不完整配对；请处理后重试','Incomplete pairs; resolve before plotting'],time_points:['每个对象至少两个时间点','At least two time points per unit'],unit_changes_group:['同一对象不能跨组','A unit cannot change groups'],common_baseline:['需要共同基线时间','Common baseline required'],summary_values:['SD ≥ 0，n 为至少 2 的整数','SD ≥ 0; integer n ≥ 2'],adjusted_p:['校正 P 值须在 (0, 1]','Adjusted P values must be in (0, 1]'],positive_class:['确认阳性类别','Confirm positive class'],binary_labels:['需两类真实标签','Two observed classes required'],constant_scores:['预测分数没有变化','Prediction scores are constant'],thresholds:['确认效应量和校正 P 值阈值','Confirm effect and adjusted-P thresholds']};
 messages.binary_continuous_conflict=['结局只有 0/1，请核对测量列或选择二分类结局','Only 0/1 values. Check the measurement column or choose a binary outcome.'];
 messages.ambiguous_id=['编号含不可见字符或首尾空格，请核对原表','Check unit IDs for invisible characters or surrounding spaces'];
 function mount(host,api){
  const doc=host.ownerDocument,lang=()=>api.language()==='en'?'en':'zh-CN',t=(zh,en)=>lang()==='en'?en:zh;
  const copy=value=>value==null?value:JSON.parse(JSON.stringify(value));
  const el=(tag,text,cls)=>{const node=doc.createElement(tag);if(text!==undefined)node.textContent=text;if(cls)node.className=cls;return node;};
  const btn=(zh,en,fn)=>{const b=el('button',t(zh,en));b.type='button';b.onclick=fn;return b;};
  let rows=null,result=null,profile=null,serial=0,assets=new Map(),literature=null,origin=null,controller=null,privateFilename='',runContext='',sourceKind=null,destroyed=false,opened=false,restored=false,resumePreview=null;
  let decoratedCache=null;
  let previewRevision=0,previewAbort=null,selectedChartId=null,activeChartId=null,previewPhase='idle',previewFailed=false,committing=false,lastFocus=null;
  const entries=new Map();
  const title=el('h2',t('智能选图','Figure Discovery')),intro=el('p',t('从研究问题和数据出发，比较真正适用的呈现方式。原始数据留在本机。','Start with your question and data. Compare scientifically suitable views. Raw data stay on this device.'));
  const close=btn('关闭并取消对照','Close & cancel preview',()=>{if(!committing)host.close();});const head=el('div',undefined,'dialog-head');head.append(title,close);host.append(head,intro);
  host.classList.add('discovery-docked');host.setAttribute('aria-modal','false');(api.dockContainer||host.parentElement).prepend(host);
  const upload=el('input');upload.type='file';upload.accept='.csv,.tsv,.xlsx';upload.id='discoveryFile';upload.setAttribute('aria-label',t('导入 CSV、TSV 或 Excel 数据表','Import a CSV, TSV or Excel table'));
  // The native picker resets after reading so that choosing the same file
  // again fires change. Keep the chosen file visible beside its preview.
  upload.hidden=true;
  const fileBox=el('div',undefined,'discovery-source'),fileName=el('span');
  const pick=btn('选择数据文件','Choose data file',()=>upload.click());
  fileName.id='discoveryFilename';fileName.setAttribute('dir','auto');
  pick.setAttribute('aria-describedby',fileName.id);
  fileBox.append(pick,upload,fileName);
  function showFile(){
   const name=sourceKind==='file'?privateFilename:'';
   pick.textContent=name?t('换文件','Change file'):t('选择数据文件','Choose data file');
   fileName.textContent=name||'XLSX · CSV · TSV';
   fileName.title=name;
  }
  showFile();
  const paste=el('textarea');paste.rows=4;paste.id='discoveryData';paste.setAttribute('aria-label',t('粘贴带列名的数据表','Paste a table with column headers'));paste.placeholder=t('拖入数据，或在这里粘贴带列名的 CSV / TSV','Drop data or paste CSV / TSV with headers');
  const use=btn('读取数据','Read data',()=>readText());use.id='discoveryRead';
  let landing=null,previousSource=null,acceptedPaste='';
  const recover=btn('恢复上一份数据和设置','Restore previous data and settings',()=>{
   if(previousSource&&!committing&&previousSource.contextKey===api.context().key){
    const saved=previousSource;previousSource=null;restore(saved);
   }
  });
  recover.hidden=true;recover.id='discoveryRestoreSource';
  function pendingPaste(){return !!rows&&!!paste.value.trim()&&paste.value!==acceptedPaste;}
  function syncRead(){
   use.hidden=!paste.value.trim()&&!!(workbook||rows||landing);
   recover.hidden=!previousSource||previousSource.contextKey!==api.context().key;
  }
  // Never fall back to old measurements after a failed replacement. Keep a
  // single local recovery point the researcher can explicitly restore.
  function saveSource(){
   if(!rows||api.chooser)return;
   previousSource=null;
   previousSource=snapshot();
   previousSource.paste=acceptedPaste;
   syncRead();
  }
  const current=btn('使用当前数据工作台','Use current workbench',()=>{
   const c=api.context();
   if(!c.rows){status.textContent=t('当前没有数据表','No current data table');return;}
   clearSource('workbench');privateFilename='';upload.value='';paste.value='';loadWorkbench(c);
  });
  function loadWorkbench(c){
   sourceKind='workbench';rows=copy(c.rows);origin=c.key;descriptor=c.source||null;updateFields();
   const d=c.declarations||{};
   for(const [k,v] of Object.entries(d)){
    if(!Object.hasOwn(fields,k))continue;
    if(fields[k].type==='checkbox')fields[k].checked=v===true;else fields[k].value=v;
   }
   for(const [key,column] of Object.entries(d.roles||{}))if(Object.hasOwn(roles,key)&&rows[0].includes(column))roles[key].value=column;
   syncContrast();
   const saved=d.reference_group??c.reference;
   if(groupNames.includes(saved))reference.value=saved;
   if(c.contrastConflict||saved&&groupNames.length===2&&!groupNames.includes(saved)){
    confirmed.checked=false;
    if(d.design==='paired'){before.value='';after.value='';}
    else requireReference();
   }
   if(!c.contrastConflict&&d.design==='paired'&&Array.isArray(d.pair_order)&&d.pair_order.length===2)[before.value,after.value]=d.pair_order;
   syncVisibility();profile=ResearchDiscovery.profile(rows,declarations());updateSummary(profile);
  }
  let workbook=null,sourceRevision=0,descriptor=null,approve=null;
  const controlId=id=>api.chooser?id.replace(/^discovery/,'source'):id;
  const workbookPanel=el('div',undefined,'discovery-workbook'),sheet=el('select'),headerRow=el('input');
  const sheetLabel=el('label',t('工作表','Worksheet')),headerLabel=el('label',t('表头行号','Header row'));
  const blockLabel=el('label',t('面板数据','Panel data')),blockSelect=el('select');
  blockSelect.id=controlId('discoveryBlock');blockLabel.hidden=true;blockLabel.append(blockSelect);
  const workbookStatus=el('div'),sample=el('div',undefined,'discovery-sample'),reviewBox=el('div',undefined,'discovery-review');
  reviewBox.id='discoveryWorkbookReview';
  workbookPanel.hidden=true;workbookStatus.id='discoveryWorkbookStatus';workbookStatus.setAttribute('role','status');
  sheet.id='discoverySheet';headerRow.id='discoveryHeaderRow';headerRow.type='number';
  headerRow.min='1';headerRow.max='10001';headerRow.step='1';headerRow.value='1';
  sheetLabel.append(sheet);headerLabel.append(headerRow);
  workbookPanel.append(sheetLabel,blockLabel,headerLabel,workbookStatus,sample,reviewBox);
  const inputs=el('div',undefined,'discovery-inputs');
  inputs.dataset.editPaste=t('编辑已粘贴的数据','Edit pasted data');inputs.append(fileBox,workbookPanel,paste,use,current);host.append(inputs);
  inputs.insertBefore(recover,current);
  const changeInput=btn('更换数据','Change data',()=>{
   inputs.classList.toggle('source-collapsed');
   changeInput.textContent=inputs.classList.contains('source-collapsed')?t('更换数据','Change data'):t('收起导入','Hide import');
  });
  changeInput.id='discoveryChangeSource';changeInput.hidden=true;host.insertBefore(changeInput,inputs);
  const form=el('div',undefined,'discovery-form'),fields={},roles={},roleSection=el('details'),roleHeading=el('summary',t('核对字段映射（自动识别仅为推断）','Review column roles (automatic matches are unverified)'));roleSection.append(roleHeading);
  function input(key,zh,en,choices){const label=el('label',t(zh,en)),node=el(choices?'select':'input');node.id='discovery-'+key;if(choices)for(const [value,zhText,enText]of choices){const option=el('option',t(zhText,enText));option.value=value;node.append(option);}else node.maxLength=120;label.append(node);form.append(label);fields[key]=node;node.oninput=invalidate;return node;}
  input('research_question','研究目的（留在本机）','Research question (local only)');input('sample_type','样本类型','Sample type');input('assay','实验方法','Assay');
  input('outcome_label','结局名称（可选）','Outcome name (optional)');input('measurement_unit','测量单位（可选）','Measurement unit (optional)');
  input('data_level','这张表包含什么？','What does the table contain?',[['','待确认','Unknown'],['raw','逐个对象的测量','Individual measurements'],['summary','均值 / SD / n 汇总','Mean / SD / n summaries'],['results','已完成的分析结果','Supplied analysis results']]);
  input('design','这些观察之间是什么关系？','How are observations related?',[['','待确认','Unknown'],['independent','不同独立对象','Independent units'],['paired','同一对象的两次配对测量','Two paired measurements per unit'],['repeated','同一对象多个时间点','Repeated over time'],['technical','独立实验内的技术重复','Technical replicates within experiments']]);
  input('outcome_type','测量或结局类型','Outcome type',[['','待确认','Unknown'],['continuous','连续数值','Continuous'],['binary','真实二分类标签','Binary observed labels'],['count','计数（不自动套用连续模型）','Counts (no automatic continuous model)']]);
  input('technical_replicates','有技术重复吗？','Are there technical replicates?',[['','待确认','Unknown'],['no','没有','No'],['yes','有，同一实验内重复测量','Yes, repeated within experiments']]);
  input('nesting','其他嵌套或批次关系','Other nesting or batch structure',[['','待确认','Unknown'],['none','无','None'],['experiment','按独立实验分层','Within independent experiments'],['other','其他层级（需专门模型）','Other hierarchy (specialist model)']]);
  const before=input('pair_before','条件 1','Condition 1'),after=input('pair_after','条件 2','Condition 2');
  const pairList=el('datalist');pairList.id='discoveryPairNames';form.append(pairList);
  for(const field of [before,after]){field.maxLength=1000;field.setAttribute('list',pairList.id);}
  const reference=input('reference_group','参照组','Reference group',[]);
  const direction=el('strong',undefined,'discovery-direction');direction.id='discoveryDirection';form.append(direction);
  let pairFilter=false,pairPage=0,pairSource=null,groupNames=[],review=null,comparison=null;
  function requireReference(){
   if(groupNames.length!==2)return;
   const blank=el('option',t('请重新选择参照组','Choose a reference again'));
   blank.value='';reference.prepend(blank);reference.value='';confirmed.checked=false;
  }
  function syncContrast(){
   const assigned=Object.fromEntries(Object.entries(roles).map(([k,n])=>[k,n.value]));
   const raw=fields.data_level.value==='raw',paired=raw&&fields.design.value==='paired';
   const wide=!!(assigned.before&&assigned.after);
   const index=rows?.[0].indexOf(assigned.group)??-1;
   const names=index<0?[]:[...new Set(rows.slice(1).map(r=>String(r[index]??'')).filter(v=>v.trim()))].sort();
   if(names.length!==groupNames.length||names.some((v,i)=>v!==groupNames[i])){
    const old=reference.value;groupNames=names;
    const option=value=>{const o=el('option',value);o.value=value;return o;};
    pairList.replaceChildren(...(names.length===2?names.map(option):[]));
    reference.replaceChildren(...(names.length===2?names.map(option):[]));
    reference.value=names.includes(old)?old:ResearchDiscovery.comparisonOrder(names)[0]||'';
    if(old&&!names.includes(old)&&fields.design.value==='independent')requireReference();
    if(names.length===2){
     const start=names.find(v=>/^(before|pre|baseline|前测|术前|治疗前|干预前|基线)$/i.test(v.trim()));
     const end=names.find(v=>/^(after|post|后测|术后|治疗后|干预后)$/i.test(v.trim()));
     if(start&&end&&!before.value&&!after.value){before.value=start;after.value=end;}
    }
   }
   review=paired&&rows?ResearchDiscovery.pairedReview(rows,assigned,[before.value,after.value]):null;
   const independent=raw&&fields.design.value==='independent'&&names.length===2&&!!assigned.value&&fields.outcome_type.value!=='binary';
   const order=independent?(reference.value?ResearchDiscovery.comparisonOrder(names,reference.value):[]):review?.order;
   direction.textContent=order?.length===2?t('差值 = ','Difference = ')+order[1]+' − '+order[0]:'';
   direction.hidden=!direction.textContent;
   reference.parentElement.hidden=!independent;
   for(const field of [before,after])field.parentElement.hidden=!paired||wide||!!sheetPreview;
   return {independent,paired,wide,order};
  }
  input('positive_class','ROC 阳性类别','ROC positive class');input('effect_threshold','火山图 |log₂FC| 阈值','Volcano |log₂FC| threshold');input('p_threshold','火山图校正 P 值阈值','Volcano adjusted P threshold');
  const confirmed=input('unit_confirmed','已核对：实验单位与字段映射正确','Reviewed: experimental unit and column roles are correct');confirmed.type='checkbox';
  const goal=input('goal','重点呈现什么？','What should the figure emphasize?',[['auto','依据研究目的（可修改）','From my question (editable)'],['overview','主要结果','Main finding'],['distribution','完整分布','Distribution'],['effect','效应量','Effect'],['uncertainty','不确定性','Uncertainty']]);
  const background=el('details',undefined,'discovery-background'),backgroundTitle=el('summary',t('研究背景与图注信息（选填）','Study background and figure labels (optional)')),backgroundFields=el('div',undefined,'discovery-form');
  background.id='discoveryBackground';background.append(backgroundTitle,backgroundFields);
  for(const key of ['research_question','sample_type','assay','outcome_label','measurement_unit'])backgroundFields.append(fields[key].parentElement);
  const reusable=['data_level','design','outcome_type','technical_replicates','nesting','research_question','sample_type','assay','outcome_label','measurement_unit','goal'];
  let previousDesign=null;
  const reuse=btn('沿用上张表的设计和背景','Reuse previous design and labels',()=>{
   if(!previousDesign||!rows)return;
   for(const [key,value]of Object.entries(previousDesign))fields[key].value=value;
   previousDesign=null;reuse.hidden=true;confirmed.checked=false;
   invalidate();profile=ResearchDiscovery.profile(rows,declarations());updateSummary(profile);
   status.textContent=t('已沿用设计和背景。请核对新表的列、单位和比较方向。','Design and labels reused. Check columns, units and direction for this table.');
  });
  reuse.hidden=true;reuse.id='discoveryReuseDesign';
  function offerReuse(){
   reuse.hidden=!rows||!previousDesign||!!api.chooser||sourceKind==='workbench';
   reuse.title=previousDesign?reusable.map(key=>{const value=previousDesign[key];if(!value||key==='goal'&&value==='auto')return '';
    const options=fields[key].options;return options?[...options].find(o=>o.value===value)?.textContent:value;
   }).filter(Boolean).join(' · '):'';
  }
  function resetDesign(){
   // Keep the previous context only for an explicit, local reuse action.
   // Never carry confirmation, reference group, cutoffs or column mappings.
   if((rows||workbook?.selected)&&!api.chooser){
    const last=Object.fromEntries(reusable.map(key=>[key,fields[key].value]));
    if(reusable.some(k=>k==='goal'?last[k]!=='auto':last[k]))previousDesign=last;
    else if(rows)previousDesign=null;
   }
   for(const field of Object.values(fields)){
    if(field.type==='checkbox')field.checked=false;
    else if(field.options)field.selectedIndex=0;
    else field.value='';
   }
   reuse.hidden=true;reuse.title='';filter.value='';background.open=false;roleSection.open=false;
  }
  host.append(reuse,form,roleSection,background);
  const overview=el('details',undefined,'discovery-overview'),overviewHeading=el('summary',t('数据概况与确认信息','Data overview and confirmations')),summary=el('div',undefined,'discovery-summary');summary.id='discoverySummary';overview.open=true;overview.append(overviewHeading,summary);
  const status=el('p');status.id='discoveryStatus';status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  const recommend=btn('寻找适合我的数据的方案','Find suitable views',run);recommend.className='primary';recommend.id='discoveryRun';
  const filter=el('select');filter.id='discoveryFilter';filter.setAttribute('aria-label',t('按科学家族筛选方案','Filter views by scientific family'));for(const [v,zh,en]of [['','全部科学家族','All scientific families'],['independent','独立组','Independent groups'],['paired','配对','Paired'],['technical','技术重复','Technical replicates'],['longitudinal','纵向','Longitudinal'],['relationship','关联','Association'],['omics','组学','Omics'],['roc','分类评估','Classification'],['summary','汇总','Summary']]){const o=el('option',t(zh,en));o.value=v;filter.append(o);}filter.onchange=()=>{for(const card of cards.children)card.hidden=!!filter.value&&card.dataset.kind!==filter.value;};
  const cards=el('div',undefined,'discovery-cards');cards.id='discoveryCards';const rejected=el('details'),rejectedTitle=el('summary',t('暂不适合的图型：查看原因','Unavailable views: see why'));rejected.append(rejectedTitle);
  const evidence=el('div');evidence.id='discoveryEvidence';
  const footer=el('div',undefined,'discovery-preview-actions'),previewStatus=el('p',undefined,'discovery-preview-status'),cancel=btn('取消画布对照','Cancel canvas preview',()=>{cancelPreview('user-cancelled');if(profile&&result)showOverview(profile);}),keep=btn('应用当前方案','Apply current view',()=>applyCandidate(selectedChartId));
  previewStatus.id='discoveryPreviewStatus';previewStatus.setAttribute('role','status');previewStatus.setAttribute('aria-live','polite');cancel.id='discoveryCancelPreview';keep.id='discoveryApplyPreview';keep.className='primary';footer.append(previewStatus,cancel,keep);host.append(overview,status,recommend,filter,cards,rejected,evidence);intro.after(footer);
  function syncVisibility(){const raw=fields.data_level.value==='raw';for(const key of ['design','outcome_type','technical_replicates','nesting','unit_confirmed'])fields[key].parentElement.hidden=!raw;fields.positive_class.parentElement.hidden=!raw||fields.outcome_type.value!=='binary';for(const key of ['effect_threshold','p_threshold'])fields[key].parentElement.hidden=fields.data_level.value!=='results';syncContrast();}
  function paintPreviewState(){
   footer.hidden=previewPhase==='idle'&&!committing;
   if(previewPhase!=='idle'||committing)hideSheet();
   recommend.disabled=committing||!rows||!!controller||pendingPaste();keep.disabled=committing||pendingPaste()||previewFailed||previewPhase!=='previewing'||!selectedChartId||activeChartId!==selectedChartId;
   cancel.disabled=committing||(!previewAbort&&!activeChartId&&previewPhase==='idle');close.disabled=committing;
   for(const [id,entry]of entries){entry.card.classList.toggle('discovery-card-selected',id===selectedChartId);entry.card.dataset.previewState=id===selectedChartId?previewPhase:'idle';entry.show.disabled=committing||!assets.has(id)||!api.previewCandidate;entry.apply.disabled=committing||!assets.has(id)||previewFailed&&id===selectedChartId;}
   if(committing)previewStatus.textContent=t('正在应用已核对的方案…','Applying the checked view…');
   else if(previewFailed)previewStatus.textContent=t('该方案暂时无法对照；保留上一个有效画面。请重试或取消，当前不可应用。','This view could not be previewed. The last valid canvas remains. Retry or cancel; applying is disabled.')+(activeChartId?t(' 当前画面：',' Showing: ')+name(activeChartId):'');
   else if(previewPhase==='pending-heavy'||previewPhase==='pending')previewStatus.textContent=t('正在准备主画布对照，尚未应用…','Preparing the canvas comparison; not applied…');
   else if(previewPhase==='previewing'&&activeChartId)previewStatus.textContent=t('主画布对照 · 尚未应用：','Canvas comparison · not applied: ')+name(activeChartId);
   else previewStatus.textContent=t('点击方案的“在画布对照”，再决定是否应用。','Choose “Compare on canvas” on a view before deciding to apply.');
  }
  function cancelPreview(reason='cancelled'){
   previewRevision++;previewAbort?.abort();previewAbort=null;resumePreview=null;activeChartId=null;previewPhase='idle';previewFailed=false;api.cancelPreview?.(reason);paintPreviewState();
  }
  function invalidate(){
   cancelPreview('data-or-design-changed');serial++;controller?.abort();controller=null;result=null;decoratedCache=null;comparison=null;assets.clear();entries.clear();cards.replaceChildren();literature?.destroy();literature=null;
   if(fields.p_threshold)syncVisibility();
   status.textContent=t('数据或设计已更改，请重新推荐。','Data or design changed. Recompute recommendations.');
   if(sheetPreview)queueMicrotask(()=>sheetPreview?.refresh?.());
  }
  function clearSource(kind,keepBook=false,keepDesign=false){
   if(!keepDesign&&(rows||workbook?.selected))resetDesign();
   descriptor=null;if(approve)approve.disabled=true;
   sourceRevision++;runContext='';rows=null;origin=null;profile=null;sourceKind=kind;confirmed.checked=false;
   inputs.classList.remove('source-collapsed');changeInput.hidden=true;
   hideSheet();before.value='';after.value='';groupNames=[];reference.replaceChildren();pairFilter=false;pairPage=0;pairSource=null;
   showFile();sample.replaceChildren();reviewBox.replaceChildren();workbookStatus.textContent='';
   if(!keepBook){workbook=null;workbookPanel.hidden=true;sheet.replaceChildren();headerRow.value='1';blockLabel.hidden=true;blockSelect.replaceChildren();}
   summary.replaceChildren(el('p',t('请读取数据后查看概况。','Read a data table to view its overview.')));fillRoles(null);rejected.replaceChildren(rejectedTitle);invalidate();
  }
  function declarations(){
   const d=Object.fromEntries(Object.entries(fields).filter(([k])=>k!=='goal').map(([k,v])=>[k,v.type==='checkbox'?v.checked:v.value]));
   d.roles=Object.fromEntries(Object.entries(roles).filter(([,v])=>v.value||v.dataset.suggested).map(([k,v])=>[k,v.value]));
   if(d.design==='paired'&&d.pair_before&&d.pair_after&&!review?.wide)d.pair_order=[d.pair_before,d.pair_after];
   else{delete d.pair_before;delete d.pair_after;}
   if(d.design!=='independent'||reference.parentElement.hidden)delete d.reference_group;
   else if(!d.reference_group)d.unit_confirmed=false;
   return d;
  }
  // Keep the original editor and the preview separate. This surface never
  // enters the SVG, project history, exports or the clipboard.
  let sheetPreview;
  const resumeSheet=btn('返回数据核对','Review table',()=>{if(rows&&profile)showOverview(profile);});
  resumeSheet.id='discoveryReviewSheet';resumeSheet.hidden=true;inputs.before(resumeSheet);
  // Guided pairing already asks about measurements and replication on
  // the sheet. Keep the same editable controls available on demand.
  const editDesign=btn('编辑研究设计','Edit study design',()=>compactDesign(!form.classList.contains('sheet-summary')));
  editDesign.hidden=true;editDesign.id='editSheetDesign';form.before(editDesign);
  function compactDesign(active){
   form.classList.toggle('sheet-summary',active);
   editDesign.setAttribute('aria-expanded',String(!active));
   editDesign.textContent=active?t('编辑研究设计','Edit study design'):t('收起研究设计','Hide study design');
  }
  function hideSheet(){
   editDesign.hidden=true;compactDesign(false);
   form.classList.remove('sheet-editing');sheetPreview?.remove();sheetPreview=null;
   host.classList.remove('discovery-reviewing','reviewing-pairs');
   resumeSheet.hidden=!rows||previewPhase!=='idle'||!doc.body.classList.contains('studio-drawers');
   if(rows)syncContrast();
  }
  function rowNumber(index){
   const source=workbook||((descriptor?.kind==='xlsx')?descriptor:null);
   if(!source||source.edited||!Number.isInteger(index)||index<0)return null;
   const mapped=source.worksheetRows?.[index]??source.previewRows?.[index];
   if(Number.isInteger(mapped)&&mapped>0&&mapped<=1048576)return mapped;
   // Older projects do not contain skipped row offsets. Never guess an address.
   if(source.choices?.hidden==='exclude')return null;
   const header=Number(source.header??source.headerRow);
   return Number.isInteger(header)&&header>0&&header+index<=1048576?header+index:null;
  }
  function address(index,column){
   const line=rowNumber(index),sheetName=workbook?.selected||descriptor?.sheet;
   if(!line||typeof sheetName!=='string'||!sheetName||column<0)return '';
   if(!workbook&&descriptor.mapping){
    if(descriptor.mapping.targets?.[column]!==rows[0][column])return '';
    column=descriptor.mapping.indices?.[column];
    if(!Number.isInteger(column)||column<0||column>=100)return '';
   }
   let letters='';
   for(let i=column+1;i>0;i=Math.floor((i-1)/26))letters=String.fromCharCode(65+(i-1)%26)+letters;
   const tab=/[\s'!]/.test(sheetName)?"'"+sheetName.replaceAll("'","''")+"'":sheetName;
   return tab+'!'+letters+line;
  }
  function sourceRecord(container){
   const {pair,side}=pairSource,source=el('section',undefined,'pair-record');
   source.id='sheetSourceRecord';source.tabIndex=-1;
   const indices=side===null?[pair.id?pair.unknown:pair.row]:pair.cells[side].map(cell=>cell.row);
   const column=side===null?(pair.id?roles.group.value:roles.unit.value):review.wide?review.order[side]:roles.value.value;
   const j=rows[0].indexOf(column),title=[pair.id||t('缺少编号','Missing ID'),review.order[side],column];
   source.append(el('strong',[...new Set(title.filter(Boolean))].join(' · ')));
   if(!indices.length)source.append(el('p',t('此条件没有对应记录，请核对原表。','No matching record for this condition. Check the source table.')));
   const wrap=el('div',undefined,'sheet-preview-table'),table=el('table');
   table.setAttribute('aria-label',t('导入时的原始记录','Original records at import'));
   for(const i of [0,...indices.slice(0,10)]){
    if(i){
     const location=address(i,j)||t('记录 '+i+' · 导入表第 '+(i+1)+' 行（含表头）','Record '+i+' · imported row '+(i+1)+' (including header)');
     source.append(el('p',location+' · '+column+' = '+(String(rows[i][j]??'').trim()||t('空白','blank'))));
    }
    const tr=el('tr');tr.append(el('th',i?(rowNumber(i)??i+1):'#'));
    for(const [pos,value]of rows[i].entries()){
     const cell=el(i?'td':'th',String(value??'').trim()?value:t('空白','blank'));
     if(pos===j)cell.className='pair-cell-target';
     tr.append(cell);
    }
    table.append(tr);
   }
   if(indices.length){wrap.append(table);source.append(wrap);}
   if(indices.length>10)source.append(el('small',t('仅显示前 10 条','First 10 records only')));
   const pasted=sourceKind==='paste';
   source.append(btn(pasted?'编辑粘贴的数据':'重新导入文件',pasted?'Edit pasted table':'Reload file',()=>{
    if(inputs.classList.contains('source-collapsed'))changeInput.click();
    if(pasted)paste.focus();else upload.click();
   }));
   container.append(source);
  }
  function locateRecord(pair,side,refresh){
   const visible=pairFilter?review.pairs.filter(p=>p.issue):review.pairs;
   pairPage=Math.floor(visible.indexOf(pair)/30);
   pairSource={pair,side};refresh();
   const target=doc.getElementById('sheetSourceRecord');
   const marked=sheetPreview?.querySelector('.pair-source-row');
   if(marked)marked.closest('.pair-table').scrollTop=marked.offsetTop-marked.parentElement.firstChild.offsetHeight;
   target?.focus();
   target?.querySelector('td.pair-cell-target')?.scrollIntoView?.({block:'nearest',inline:'center'});
  }
  function roleHeader(column,refresh,wide=false){
   const th=el('th',column.length>64?column.slice(0,63)+'…':column),select=el('select');
   const keys=wide?['unit','before','after']:Object.keys(roles);
   const assigned=keys.filter(k=>roles[k].value===column);
   const label=k=>k==='before'?t('起点','Start'):k==='after'?t('终点','End'):roleName(k);
   const present=assigned[0]||'';
   th.scope='col';th.title=column;
   if(present)th.className='sheet-mapped';
   select.className='sheet-column-role';select.dataset.column=column;
   select.setAttribute('aria-label',t('列用途 · ','Role for ')+column);
   for(const key of ['',...keys]){
    const option=el('option',key?label(key):t('未指定','Unassigned'));option.value=key;select.append(option);
   }
   select.value=present;
   select.onchange=()=>{
    // Changing either end of an existing pair reverses the mapping atomically.
    // Clearing a suggestion must also suppress it when plotting and reopening.
    const next=select.value,other=roles[next]?.value||'';
    if(next===present)return;
    for(const key of assigned){roles[key].value=key===present?other:'';roles[key].dataset.suggested='true';}
    if(next)roles[next].value=column;
    if(assigned.includes('group')||next==='group'){before.value='';after.value='';}
    (roles[next]||roles[present]).onchange();
    refresh();
    queueMicrotask(()=>[...sheetPreview?.querySelectorAll('.sheet-column-role')||[]].find(n=>n.dataset.column===column)?.focus({preventScroll:true}));
   };
   th.append(select);
   return th;
  }
  function pairPreview(container,refresh){

   const controls=el('div',undefined,'pair-controls');
   function swap(){const previous=before.value;before.value=after.value;after.value=previous;changed();}
   function changed(){confirmed.checked=false;pairPage=0;pairSource=null;invalidate();refresh();}
   if(!review.wide&&review.groups?.length===2){
    const side=(field,other,id,label)=>{
     const box=el('label',label),select=el('select');select.id=id;
     const empty=el('option',t('请选择','Choose'));empty.value='';select.append(empty);
     for(const group of review.groups){const option=el('option',group);option.value=group;select.append(option);}
     select.value=review.groups.includes(field.value)?field.value:'';
     select.onchange=()=>{
      field.value=select.value;other.value=select.value?review.groups.find(g=>g!==select.value):'';
      changed();doc.getElementById(id)?.focus({preventScroll:true});
     };
     box.append(select);return box;
    };
    controls.append(side(before,after,'sheetPairBefore',t('条件 1','Condition 1')),side(after,before,'sheetPairAfter',t('条件 2','Condition 2')));
    if(review.order)controls.append(btn('交换方向','Swap direction',swap));
   }else if(review.wide&&review.order){
    controls.append(btn('交换方向','Swap direction',()=>{
     const previous=roles.before.value;
     roles.before.value=roles.after.value;roles.after.value=previous;roles.before.onchange();refresh();
    }));
   }
   if(!review.wide)container.append(controls);
   if(!review.pairs){
    const message=review.error==='columns'?t('在字段映射中指定对象、组别和测量值，或指定前后两列。','Map a unit, group and value, or map two measurement columns.'):
     review.error==='pair_order'?t('选择第一个条件，差值按条件 2 减条件 1 计算。','Choose the first condition. Difference = condition 2 − condition 1.'):
     t('配对长表需要两个不同的组别。核对组别列或选择其他设计。','Paired long tables need two groups. Check the group field or design.');
    container.append(el('p',message));return;
   }
   const {pairs,issues,order}=review;
   if(!issues)pairFilter=false;
   const filtered=pairFilter?pairs.filter(pair=>pair.issue):pairs;
   const pageSize=30;pairPage=Math.min(pairPage,Math.max(0,Math.ceil(filtered.length/pageSize)-1));
   const counts=el('div',undefined,'pair-totals');
   counts.append(el('strong',t(`${pairs.length-issues} 对完整 · ${issues} 对待核对`,`${pairs.length-issues} complete · ${issues} to review`)),el('span',direction.textContent));
   if(review.wide)counts.append(controls);
   if(issues){
    const toggle=btn(pairFilter?'显示全部':'只看待核对',pairFilter?'Show all':'Needs review',()=>{pairFilter=!pairFilter;pairPage=0;pairSource=null;refresh();});
    toggle.setAttribute('aria-pressed',String(pairFilter));counts.append(toggle);
   }
   const wrap=el('div',undefined,'sheet-preview-table pair-table'),table=el('table'),tr=el('tr');
   if(review.wide){
    for(const column of [roles.unit.value,...order])tr.append(roleHeader(column,refresh,true));
   }else for(const s of [t('对象','Unit'),...order])tr.append(el('th',s));
   tr.append(el('th',t('差值','Difference')));
   table.append(tr);
   for(const pair of filtered.slice(pairPage*pageSize,(pairPage+1)*pageSize)){
    const tr=el('tr');if(pair.issue)tr.className='pair-warning';
    if(pair.row===pairSource?.pair.row)tr.classList.add('pair-source-row');
    const id=el('td',pair.id||t('缺少编号','Missing ID'));id.title=pair.id;tr.append(id);
    const locate=side=>locateRecord(pair,side,refresh);
    for(const [side,cell]of pair.cells.entries()){
     const td=el('td'),issue=pair.status[side];
     if(issue){
      const label=issue==='incomplete_pairs'?t('缺失','Missing'):issue==='duplicate_cells'?t('重复','Duplicate'):t('非数值','Invalid');
      const b=btn(label,label,()=>locate(side));b.setAttribute('aria-label',[pair.id,order[side],label].join(' '));td.append(b);
     }else{td.textContent=String(cell[0].value);td.title=td.textContent;}
     tr.append(td);
    }
    const delta=el('td','—');
    if(!pair.issue)delta.textContent=Number.isFinite(pair.delta)?(pair.delta>0?'+':'')+Number(pair.delta.toPrecision(12)):'—';
    else if(pair.unknown||!pair.id)delta.replaceChildren(btn('核对','Review',()=>locate(null)));
    tr.append(delta);table.append(tr);
   }
   wrap.append(table);container.append(counts,wrap);
   if(filtered.length>pageSize){
    const prev=btn('上一页','Previous',()=>{pairPage--;refresh();}),next=btn('下一页','Next',()=>{pairPage++;refresh();});
    prev.disabled=pairPage===0;next.disabled=(pairPage+1)*pageSize>=filtered.length;
    container.append(prev,el('span',(pairPage+1)+' / '+Math.ceil(filtered.length/pageSize)),next);
   }
   if(pairSource)sourceRecord(container);

  }
  function compareViews(choices,ready,refresh){
   const panel=el('div',undefined,'sheet-comparison');
   for(const slot of [0,1]){
    const card=el('article'),select=el('select');
    select.setAttribute('aria-label',t('候选图 ','View ')+(slot+1));
    for(const c of ready){
     const option=el('option',name(c.chart_id));option.value=c.chart_id;option.disabled=comparison[1-slot]===c.chart_id;select.append(option);
    }
    const id=comparison[slot],asset=assets.get(id);
    select.value=id;select.onchange=()=>{comparison[slot]=select.value;refresh();};
    const open=btn('在画布预览','Preview on canvas',()=>previewCandidate(id));
    card.append(select,api.preview(asset.variants[asset.initialVariant].svg),el('p',candidate(id).reason[lang()]),open);
    panel.append(card);
   }
   choices.append(panel,btn('返回候选图','Back to views',()=>{comparison=null;refresh();}));
  }
  function showOverview(p){
   if(rows)leaveLanding();
   if(api.chooser||!rows?.length||!doc.body.classList.contains('studio-drawers')||previewPhase!=='idle')return;
   const area=doc.getElementById('viewport')?.parentElement;if(!area)return;
   hideSheet();resumeSheet.hidden=true;
   const canvas=el('section',undefined,'sheet-preview');sheetPreview=canvas;canvas.id='sheetPreview';
   const content=el('div',undefined,'sheet-content');
   const top=el('div',undefined,'sheet-preview-header'),heading=el('div');
   heading.append(el('h2',t('核对数据','Review data')),el('span',p.rows+t(' 行 · ',' rows · ')+Object.keys(p.columns).length+t(' 列',' columns')));
   top.append(heading,btn('返回画布','Show canvas',hideSheet));content.append(top);
   let showRaw=false,rawPage=0;
   const data=el('div'),choices=el('div',undefined,'sheet-decisions');content.append(data);host.classList.add('discovery-reviewing');
   function refresh(){
    if(sheetPreview!==canvas)return;
    choices.replaceChildren();data.replaceChildren();top.querySelector('#sheetToggleRaw')?.remove();
    const first=!fields.data_level.value;
    form.classList.add('sheet-editing');
    for(const control of [fields.data_level,fields.design,fields.outcome_type,fields.technical_replicates,fields.nesting]){
      control.parentElement.classList.toggle('sheet-required',!control.value);
    }
    const contrast=syncContrast(),ready=(result?.candidates||[]).filter(c=>assets.has(c.chart_id));
    host.classList.toggle('reviewing-pairs',!!review&&!ready.length);
    if(!review||review.error||review.issues||result?.profile?.confirmation_needed?.length){
     editDesign.hidden=true;compactDesign(false);
    }
    if((sourceKind==='paste'||review||contrast.independent)&&!workbook&&changeInput.hidden){changeInput.hidden=false;inputs.classList.add('source-collapsed');changeInput.textContent=t('更换数据','Change data');}
    heading.firstChild.textContent=ready.length?t('比较图形','Compare views'):review?t('核对配对','Check pairs'):t('核对数据','Review data');
    if(contrast.independent){
     const line=el('div',undefined,'pair-controls');
     if(!contrast.order.length){
      line.append(el('strong',t('原参照组已变更或记录不一致，请重新选择参照组。','The saved reference changed or conflicts with the analysis. Choose the reference again.')));
      for(const group of groupNames)line.append(btn(group,group,()=>{reference.value=group;confirmed.checked=false;invalidate();refresh();}));
      data.append(line);return;
     }
     const flip=btn('交换参照组','Swap reference',()=>{
      reference.value=contrast.order[1];confirmed.checked=false;invalidate();refresh();
     });
     line.append(el('strong',direction.textContent),flip);data.append(line);
    }
    if(ready.length){
     if(review)data.append(el('strong',direction.textContent,'sheet-contrast'));
     if(comparison&&comparison.every(id=>assets.has(id))){compareViews(choices,ready,refresh);return;}
     if(controller)data.append(el('small',t('正在生成其他候选图…','Rendering more views…')));
     const actionRow=el('div',undefined,'candidate-actions');
     actionRow.append(el('strong',t('选择图形，对照后再应用','Choose a view to preview')));
     if(ready.length>=2)actionRow.append(btn('并排比较','Compare side by side',()=>{comparison=ready.slice(0,2).map(c=>c.chart_id);refresh();}));
     choices.append(actionRow);
     const tiles=el('div',undefined,review?'sheet-tiles sheet-pair-tiles':'sheet-tiles');
     for(const c of ready){
       const a=assets.get(c.chart_id),v=a.variants[a.initialVariant];
       const tile=btn(name(c.chart_id),name(c.chart_id),()=>previewCandidate(c.chart_id));tile.dataset.chartId=c.chart_id;
       tile.prepend(api.preview(v.svg));tiles.append(tile);
     }
     choices.append(tiles);
     return;
    }
    if(!review?.pairs)showRaw=false;
    if(!showRaw)rawPage=0;
    if(review?.pairs){
     const toggle=btn(showRaw?'查看配对':'查看原表',showRaw?'Show pairs':'Show source',()=>{showRaw=!showRaw;pairSource=null;refresh();});
     toggle.id='sheetToggleRaw';toggle.setAttribute('aria-pressed',String(showRaw));
     top.insertBefore(toggle,top.lastChild);
    }
    const unitProblem=fields.data_level.value==='raw'&&['independent','paired','repeated'].includes(fields.design.value)
      ?ResearchDiscovery.unitIssue(rows,rows[0].indexOf(roles.unit?.value)):null;
    if(unitProblem){
      const {row,first,column}=unitProblem;
      const location=i=>address(i,column)||t('导入表第 '+(i+1)+' 行','Imported row '+(i+1));
      const notice=el('div',undefined,'sheet-first-issue');
      notice.id='sheetUnitIssue';notice.setAttribute('role','alert');
      const detail=first===row?location(row)+t(' 的编号不可见。',' has an invisible ID.'):
       [location(first),location(row)].join(' / ')+t(' 的编号仅有首尾空格或不可见字符差异。',' have IDs differing only by surrounding spaces or invisible characters.');
      const edit=sourceKind==='paste';
      notice.append(el('span',detail+t('请核对原表，未合并记录。',' Check the source. No records were merged.')),
       btn(edit?'编辑粘贴数据':'重新导入文件',edit?'Edit pasted data':'Reload file',()=>{
        if(edit){if(inputs.classList.contains('source-collapsed'))changeInput.click();paste.focus();}
        else upload.click();
       }));
      data.append(notice);
    }
    if(review&&!showRaw&&!unitProblem)pairPreview(data,refresh);
    if(!review||showRaw||unitProblem||!review.pairs&&['columns','pair_cells'].includes(review.error)){
     const groups=Object.entries(profile.sample_size_by_group.value);
     if(groups.length&&roles.value?.value)data.append(el('p',groups.slice(0,6).map(([n,c])=>n+'  '+c.valid).join('    ·    ')+(groups.length>6?' …':'')+t('  条有效观察','  valid observations')));
     const table=el('table'),wrap=el('div',undefined,'sheet-preview-table');
     const firstRow=showRaw?rawPage*30+1:1,lastRow=Math.min(rows.length-1,firstRow+(showRaw?29:5));
     for(let i=0;i<=lastRow;i=i===0?firstRow:i+1){
      const row=rows[i];
      const tr=el('tr');tr.append(el('th',i?(rowNumber(i)??i):'#'));
      for(const cell of row){
       if(!i){tr.append(roleHeader(cell,refresh));continue;}
       const value=String(cell??''),n=el('td',value.length>64?value.slice(0,63)+'…':value||'—');
       n.title=value;if(!value)n.className='sheet-missing';
       tr.append(n);
      }
      table.append(tr);
     }
     wrap.append(table);data.append(wrap);
     const missing=Object.values(profile.missingness.value).reduce((a,b)=>a+b,0);
     if(showRaw){
      if(rows.length>31){
       const prev=btn('上一页','Previous',()=>{rawPage--;refresh();}),next=btn('下一页','Next',()=>{rawPage++;refresh();});
       prev.disabled=rawPage===0;next.disabled=lastRow===rows.length-1;
       data.append(prev,el('span',(rawPage+1)+' / '+Math.ceil((rows.length-1)/30)),next);
      }
     }else data.append(el('small',t('仅预览前几行 · 缺失值 ','Sample rows only · Missing cells ')+missing+(!unitProblem&&fields.design.value==='independent'?t(' · 重复 ID ',' · Repeated IDs ')+profile.duplicate_id_count.value:'')));
    }
    if(unitProblem)return;
    const required=fields.data_level.value==='raw'?[fields.design,fields.outcome_type,fields.technical_replicates,fields.nesting]:[];
    const pending=first?[fields.data_level]:required.filter(f=>!f.value);
    if(review?.issues&&!pairSource&&!showRaw){
     const pair=review.pairs.find(r=>r.issue),index=pair.status.findIndex(Boolean);
     const side=index<0||!pair.id||pair.unknown?null:index;
     const col=side===null?(pair.id?roles.group.value:roles.unit.value):review.wide?review.order[side]:roles.value.value;
     const line=side===null?(pair.id?pair.unknown:pair.row):pair.cells[side][0]?.row;
     const target=line?address(line,rows[0].indexOf(col)):'';
     const locate=btn(target?'定位到 '+target:'定位待核对记录',target?'Locate '+target:'Locate a record',()=>{
      showRaw=false;locateRecord(pair,side,refresh);
     });
     locate.id='sheetLocateRecord';
     const reason=side===null?t('缺少标识','Missing identifier'):
      pair.status[side]==='duplicate_cells'?t('出现重复记录','Duplicate records'):
      pair.status[side]==='numeric'?t('非数值','Not numeric'):
      !line?t('没有对应记录','No matching observation'):t('缺少测量值','Missing value');
     const issue=el('div',undefined,'sheet-first-issue');
     issue.append(el('span',[pair.id,col,reason].filter(Boolean).join(' · ')),locate);
     const table=data.querySelector('.pair-table');
     if(table)table.before(issue);else choices.append(issue);
    }
    if(first||pending.length){
      const design=el('div',undefined,'sheet-checklist');
      const title=el('strong',first?t('选择数据类型','Choose data type'):t('研究设计','Study design'));
      const remaining=el('span',first?t('请核对表头与原始记录','Check the headers and records'):t('还需确认 ','To confirm · ')+pending.length);
      const focus=btn('去确认','Review',()=>{compactDesign(false);pending[0].focus();pending[0].scrollIntoView?.({block:'center'});});
      const columns=[roles.unit?.value,roles.before?.value,roles.after?.value];
      const suggest=columns.every(Boolean)&&new Set(columns).size===3&&(first||fields.data_level.value==='raw'&&!fields.design.value);
      if(suggest){
       const pair=btn('同一对象的两次测量','Two measurements per unit',()=>{
        fields.data_level.value='raw';fields.design.value='paired';confirmed.checked=false;
        invalidate();refresh();
        if(doc.getElementById('sheetOutcome-continuous')){
         editDesign.hidden=false;compactDesign(true);
         doc.getElementById('sheetOutcome-continuous').focus({preventScroll:true});
        }else fields.outcome_type.focus({preventScroll:true});
       });
       pair.id='sheetSuggestPaired';pair.className='primary';
       title.textContent=t('可能是配对数据','Possible paired data');
       focus.textContent=t('其他设计','Other design');
       design.append(title,pair,focus);
      }else if(review&&!review.error&&pending[0]===fields.outcome_type){
       title.textContent=t('测量值类型','Measurement type');
       design.append(title);
       for(const [value,zh,en]of [['continuous','连续数值','Continuous'],['binary','二分类','Binary'],['count','计数','Count']]){
        const pick=btn(zh,en,()=>{fields.outcome_type.value=value;confirmed.checked=false;invalidate();refresh();});
        pick.id='sheetOutcome-'+value;design.append(pick);
       }
      }else if(review&&!review.error&&pending.length===2&&pending[0]===fields.technical_replicates&&pending[1]===fields.nesting){
       title.textContent=t('有技术重复、批次或额外嵌套吗？','Technical replicates, batches or nesting?');
       const none=btn('均无','None',()=>{
        fields.technical_replicates.value='no';fields.nesting.value='none';confirmed.checked=false;invalidate();refresh();
       });
       none.id='sheetNoReplicatesOrNesting';focus.textContent=t('有或不确定','Yes or unsure');
       design.append(title,none,focus);
      }else design.append(title,remaining,focus);
      if(!review?.issues)choices.append(design);
    }else if(review?.error){
      if(review.error==='columns')choices.append(btn('核对字段','Review fields',()=>{roleSection.open=true;roleHeading.focus();}));
    }else if(result?.profile?.confirmation_needed.includes('binary_continuous_conflict')){
      choices.append(el('p',t(...messages.binary_continuous_conflict)));
      const revise=btn('重新选择结局类型','Review outcome type',()=>{
        fields.outcome_type.value='';confirmed.checked=false;invalidate();refresh();fields.outcome_type.focus();
      });
      revise.id='sheetReviewOutcome';choices.append(revise);
      choices.append(btn('核对字段','Review fields',()=>{roleSection.open=true;roleHeading.focus();}));
      return;
    }else if(fields.data_level.value==='raw'&&!confirmed.checked){
      const labels={unit:t('对象','Unit'),group:t('组别','Group'),value:t('测量值','Value'),before:t('条件 1','Condition 1'),after:t('条件 2','Condition 2')};
      const summary=Object.entries(roles).filter(([,v])=>v.value).map(([k,v])=>(labels[k]||roleName(k))+' → '+v.value).join(' · ');
      if(!review?.wide||showRaw)choices.append(el('p',summary));
      const b=btn('核对字段和实验单位','Review fields & units',()=>{roleSection.open=true;roleSection.scrollIntoView({block:'start'});roleHeading.focus({preventScroll:true});});
      const action=btn('确认并预览','Confirm & preview',()=>{
       if(controller||confirmed.checked)return;
       confirmed.click();recommend.click();
      });
      action.className='primary';action.id='sheetConfirmRoles';
      action.title=t('确认设计、字段和实验单位并预览','Confirm design, roles & units and preview');
      if(!review?.wide)choices.append(b);
      choices.append(action);
      if(review){
       const unit=fields.measurement_unit.value.trim();
       const details=[fields.outcome_type.selectedOptions[0].textContent,
        fields.technical_replicates.value==='no'?t('无技术重复','No technical replicates'):t('有技术重复','Technical replicates'),
        fields.nesting.value==='none'?t('无额外嵌套或批次','No nesting or batches'):fields.nesting.selectedOptions[0].textContent,unit];
       choices.prepend(el('p',details.filter(Boolean).join(' · ')));
      }
    }else{
      const b=btn('用这张表预览图形','Preview charts',()=>recommend.click());b.className='primary';b.id='sheetRecommend';b.disabled=!!controller;choices.append(b);
    }
    if(controller)choices.append(el('p',t('正在本机绘制预览…','Rendering locally…')));
    else if(result&&!ready.length){
     let reason=status.textContent;
     if(review&&!review.error&&!result.candidates.length){
      if(fields.outcome_type.value!=='continuous')reason=t('现有配对图只支持连续测量，不会将二分类或计数按连续值处理。','Paired views currently require continuous outcomes. Binary labels and counts are not treated as continuous.');
      else if(fields.technical_replicates.value!=='no'||fields.nesting.value!=='none')reason=t('有技术重复或嵌套关系，请先核对实验单位和批次。','Review the experimental units and batches before plotting replicates or nested data.');
      else if(result.excluded.some(x=>x.reasons.includes('sample_size')&&api.registry.charts.some(c=>c.chart_id===x.chart_id&&c.kind==='paired')))
       reason=t('当前配对图支持 3 至 36 对完整记录。原始记录未删减。','These paired views support 3–36 complete pairs. No records were removed.');
     }
     choices.append(el('p',reason));
    }
   }
   content.append(choices);canvas.append(content);area.append(canvas);
   canvas.refresh=refresh;refresh();
  }
  form.addEventListener('input',event=>{
   if([fields.data_level,fields.design,fields.outcome_type,fields.technical_replicates,fields.nesting,reference,before,after].includes(event.target)){
    confirmed.checked=false;pairSource=null;
   }
  },true);
  form.addEventListener('change',event=>{
    if(event.target!==confirmed&&event.target.id.startsWith('discovery-'))syncVisibility();
    queueMicrotask(()=>sheetPreview?.refresh?.());
  });
  roleSection.addEventListener('change',()=>queueMicrotask(()=>sheetPreview?.refresh?.()));
  function updateSummary(p,show=true){
   if(show&&!api.chooser&&rows&&!workbook&&fields.design.value==='paired'){changeInput.hidden=false;inputs.classList.add('source-collapsed');changeInput.textContent=t('更换数据','Change data');}
   summary.replaceChildren(el('strong',t('数据概况 · 观察到的信息','Data overview · observed')));
   summary.append(el('p',p.rows+t(' 行 · ',' rows · ')+Object.keys(p.columns).length+t(' 列',' columns')));
   for(const [g,c]of Object.entries(p.sample_size_by_group.value)){
    const counts=p.unit_issue?'':', '+t('不同 ID','distinct IDs')+' '+c.distinct_ids;
    summary.append(el('span',g+' · '+t('有效观察','valid observations')+' '+c.valid+counts+'  '));
   }
   summary.append(el('p',t('这里的行数及不同 ID 数不自动等于生物学样本量。','Row counts and distinct IDs are not automatically biological sample sizes.')));
   const describe=(field,item)=>{
    const option=[...field.options].find(o=>o.value===item.value);
    const status={declared:t('已指定','Declared'),inferred:t('推断','Inferred'),confirmed:t('已确认','Confirmed')}[item.source];
    return item.value&&option?option.textContent+(status?' · '+status:''):t('待确认','Pending');
   };
   summary.append(el('p',t('设计','Design')+' · '+describe(fields.design,p.design)+'　|　'+t('结局','Outcome')+' · '+describe(fields.outcome_type,p.outcome_type)));
   if(p.outcome_label?.value||p.measurement_unit?.value)summary.append(el('p',[p.outcome_label?.value,p.measurement_unit?.value].filter(Boolean).join(' · ')));
   if(p.research_purpose)summary.append(el('p',`${t('呈现重点','Presentation focus')}: ${p.research_purpose.value} · ${p.research_purpose.source}`));
   const missing=Object.entries(p.missingness.value).filter(([,v])=>v);if(missing.length)summary.append(el('p',t('缺失：','Missing: ')+missing.map(([k,v])=>`${k} (${v})`).join(', ')));
   const cols=el('details'),heading=el('summary',t('字段类型、范围与来源','Column types, ranges and provenance'));cols.append(heading);
   for(const [name,c]of Object.entries(p.columns))cols.append(el('p',`${name} · ${c.type} · ${t('唯一值','unique')} ${c.unique}${c.min!==undefined?` · ${c.min}–${c.max}`:''}`));
   for(const [role,source]of Object.entries(p.role_sources))if(p.roles[role])cols.append(el('p',`${role} → ${p.roles[role]} · ${source}`));summary.append(cols);
   if(p.confirmation_needed.length)summary.append(el('p',t('等待确认：','Awaiting confirmation: ')+p.confirmation_needed.map(k=>(messages[k]||[k,k])[lang()==='en'?1:0]).join(' · ')));
   if(show&&!api.chooser&&rows)showOverview(p);
  }
  function roleName(key){
    const labels={unit:['对象编号','Unit ID'],before:['条件 1','Condition 1'],after:['条件 2','Condition 2'],group:['组别','Group'],value:['测量值','Measurement'],time:['时间','Time'],experiment:['实验','Experiment'],outcome:['结局','Outcome'],sample:['样本','Sample'],mean:['均值','Mean'],category:['类别','Category'],x:['横轴','X'],y:['纵轴','Y'],sd:['标准差','SD'],n:['样本量','Sample size'],row:['行标识','Row'],column:['列标识','Column'],feature:['特征','Feature'],log2fc:['log₂FC','log₂FC'],adjusted_p:['校正 P 值','Adjusted P'],score:['预测分数','Score']};
    return labels[key]?t(...labels[key]):key;
  }
  function fillRoles(known,values={}){
   roleSection.replaceChildren(roleHeading);
   for(const key of Object.keys(roles))delete roles[key];
   if(!rows)return;
   for(const [role,value]of Object.entries(known||{})){
    const label=el('label',roleName(role)),select=el('select'),none=el('option','—');
    none.value='';select.append(none);
    for(const name of rows[0]){const o=el('option',name);o.value=name;select.append(o);}
    if(value||Object.hasOwn(values,role))select.dataset.suggested='true';
    select.value=Object.hasOwn(values,role)?values[role]:value||'';
    select.onchange=()=>{
     confirmed.checked=false;pairSource=null;pairPage=0;pairFilter=false;
     invalidate();profile=ResearchDiscovery.profile(rows,declarations());updateSummary(profile,false);
    };
    roles[role]=select;label.append(select);roleSection.append(label);
   }
  }
  function updateFields(observed=ResearchDiscovery.profile(rows)){leaveLanding();
   previousSource=null;acceptedPaste=sourceKind==='paste'?paste.value:'';syncRead();
   invalidate();confirmed.checked=false;profile=observed;fillRoles(profile.roles);
   offerReuse();syncVisibility();
   updateSummary(profile);status.textContent=t('请确认影响适用性的实验设计。','Confirm the design details that determine suitability.');}
  function readText(replace=false){
   if(!paste.value.trim()){
    if(!rows&&!workbook)paste.focus();
    return false;
   }
   if(!replace&&rows&&paste.value===acceptedPaste)return true;
   let parsed,observed;
   try{parsed=api.parse(paste.value);observed=ResearchDiscovery.profile(parsed);}
   catch{
    status.textContent=t('无法读取，请粘贴带唯一列名的 CSV / TSV。','Cannot read data. Paste CSV / TSV with unique headers.');
    syncRead();paintPreviewState();return false;
   }
   clearSource('paste',false,!replace&&sourceKind==='paste'&&!!rows);
   rows=parsed;origin=null;upload.value='';privateFilename='';updateFields(observed);return true;
  }
  function showBlocks(prior){
   const blocks=(workbook.blocks||[]).filter(x=>x.sheet===sheet.value);
   blockLabel.hidden=!blocks.length;headerLabel.hidden=!sheet.value||!!blocks.length;
   workbook.block=null;blockSelect.replaceChildren();
   if(!blocks.length)return;
   const prompt=el('option',t('选择要读取的面板','Choose a panel'));prompt.value='';prompt.disabled=true;
   blockSelect.append(prompt);
   for(const b of blocks){
    const opt=el('option',b.label+' · '+b.range+' · '+(b.end-b.header)+t(' 行',' rows'));
    opt.value=String(b.header);blockSelect.append(opt);
   }
   const previous=prior&&blocks.find(b=>b.label===prior.label&&b.range===prior.range);
   workbook.block=previous||(!prior&&blocks.length===1?blocks[0]:null);
   blockSelect.value=headerRow.value=workbook.block?String(workbook.block.header):'';
   workbook.header=headerRow.value;
  }
  function showSheets(book){
   workbook=book;workbookPanel.hidden=false;sheetLabel.hidden=false;
   syncRead();
   const prompt=el('option',t('请选择工作表','Choose a worksheet'));prompt.value='';prompt.disabled=true;
   sheet.replaceChildren(prompt);
   for(const name of book.sheets){const option=el('option',name);option.value=name;sheet.append(option);}
   sheet.value=book.selected;headerRow.value=book.header;showBlocks(book.block);
   if(!sheet.value)workbookStatus.textContent=t('选好工作表后可预览数据并指定表头行。','Select a sheet to preview its data and set the header row.');
  }
  function showWorkbookReview(){
   reviewBox.replaceChildren();
   const review=workbook.review,choices=workbook.choices||{};
   if(!review)return;
   const note=message=>reviewBox.append(el('p',message));
   const examples=entry=>entry.examples.join(', ')+(entry.count>entry.examples.length?'…':'');
   function choice(id,label,options,value,change){
    const field=el('label',label),select=el('select');select.id=controlId(id);
    const prompt=el('option',t('请选择','Choose'));prompt.value='';prompt.disabled=true;select.append(prompt);
    for(const [key,zh,en]of options){const option=el('option',t(zh,en));option.value=key;select.append(option);}
    select.value=value||'';
    select.onchange=()=>readSheet(change(select.value),select.id);
    field.append(select);reviewBox.append(field);
   }
   if(review.percent){
    const {cell,stored,plainCell,sameColumn}=review.percent;
    const scaled=Number(stored)*100;
    const example=Number.isFinite(scaled)?' ('+Number(scaled.toPrecision(12))+'%)':'';
    note(cell+t(' 的存储值为 ',' stores ')+stored+example+t('。导入不自动换算。','. No automatic conversion.'));
    if(plainCell){
     note(plainCell+t(' 是普通数值。',' is a plain number. ')+(sameColumn?t('同列格式混用。','Both formats occur in one column. '):'')+
      t('比较前请核对两侧的计量单位；如需换算，请先统一源表。','Check that measurements use the same scale before comparing. Correct the source first if needed.'));
     choice('discoveryPercentScale',t('百分比与普通数值','Percentages and plain numbers'),[
       ['stored','已核对，使用原始存储值','Verified, use stored values']
     ],choices.percent,percent=>({...choices,percent}));
    }
   }
   if(review.hiddenHeader)note(t(`表头所在的第 ${review.hiddenHeader} 行已隐藏，请核对行号。`,`Header row ${review.hiddenHeader} is hidden. Check the row number.`));
   if(review.hidden){
    const rows=examples(review.hidden),count=review.hidden.count;
    choice('discoveryHiddenRows',t(`${count} 个隐藏行（行号 ${rows}）`,`${count} hidden rows (rows ${rows})`),
     [['include','包含隐藏行','Include hidden rows'],['exclude','排除隐藏行','Exclude hidden rows']],choices.hidden,hidden=>({hidden}));
   }
   for(const field of review.padded||[]){
    const {column,name,count,cell,raw,display,rawDuplicates,displayDuplicates}=field;
    choice('discoveryPadding'+column,t(`${name} · ${count} 个数字有前导零格式（${cell}）`,`${name} · ${count} zero-padded cells (${cell})`),[
     ['raw',`原值 ${raw}`,`Stored ${raw}`],['display',`补零显示值 ${display}`,`Displayed ${display}`]
    ],choices.ids?.[column],mode=>({...choices,ids:{...choices.ids,[column]:mode}}));
    if(rawDuplicates||displayDuplicates)note(t(
     `重复记录数为原值 ${rawDuplicates} 条、显示值 ${displayDuplicates} 条。请核对是否为同一对象。`,
     `Repeated entries: ${rawDuplicates} stored, ${displayDuplicates} displayed. Check whether they identify the same unit.`));
   }
   if(review.ambiguous)note(t(`${examples(review.ambiguous)} 等单元格格式较复杂，仅使用原值。若为编号，请在 Excel 中先另存为文本。`,`Complex formats at ${examples(review.ambiguous)} use stored values. Save identifiers as text first.`));
   if(review.missing)note(t(`${review.missing.count} 个公式没有可用的计算结果（${examples(review.missing)}）。`,`${review.missing.count} formulas have no cached result (${examples(review.missing)}).`));
   if(review.errors)note(t(`${review.errors.count} 个 Excel 错误值（${examples(review.errors)}）。`,`${review.errors.count} Excel errors (${examples(review.errors)}).`));
   if(review.missing||review.errors)note(t('请在可信工作簿中修正并重算，保存后重新选择文件，或粘贴已核对的数值。','Correct and recalculate in a trusted workbook, save and reselect the file, or paste verified values.'));
   if(review.cached){
    const count=review.cached.count,refs=examples(review.cached);
    note(t(`${count} 个公式使用上次保存的结果（${refs}）。编辑器不计算公式，结果可能已过期。`,`${count} formula results were saved by Excel (${refs}). Studio does not calculate formulas. Cached values may be stale.`));
    if(!review.missing&&!review.errors)choice('discoveryFormulaValues',t('公式结果','Formula results'),[
     ['cached','已核对，使用已保存的结果','Use verified cached values']
    ],choices.formulas,formulas=>({...choices,formulas}));
   }
  }
  function showSample(data,issue){
   sample.replaceChildren();
   showWorkbookReview();
   const messages={
    block:t('请选择一张面板的数据。每次只读取所选范围。','Choose a panel. Only its data range will be read.'),
    index:t('索引与源数据范围不符。请核对 Index，或单独导入所需表格。','The Index does not match the data. Check the ranges or import the required table separately.'),
    empty:t('这一行下方没有数据，请检查表头行号或切换工作表。','No data below this row. Check the header row or switch sheets.'),
    header:t('列名有空白或重复，请指定包含完整列名的表头行。','Column names are blank or duplicated. Choose a row with unique column names.'),
    cell:t('单元格内容超过 1000 个字符，请检查数据。','A cell exceeds 1,000 characters. Check your data.'),
    size:t('最多支持 10,000 行数据和 100 列，请缩小表格。','Limit the table to 10,000 observations and 100 columns.'),
    review:t('预览 · 请先核对下方读取选项，再生成推荐。','Preview · Review the options below before finding views.'),
    formula:t('预览 · 请先处理缺少结果或出错的单元格。','Preview · Resolve missing formula results or errors first.'),
    read:t('无法读取此工作表，请切换工作表或导入 CSV。','Cannot read this sheet. Choose another sheet or import CSV.')
   };
   workbookStatus.textContent=messages[issue]||t(`已读取 ${data.length-1} 行数据 · ${data[0].length} 列`,`Loaded ${data.length-1} data rows · ${data[0].length} columns`);
   if(!data.length)return;
   const table=el('table');table.setAttribute('aria-label',t('工作表预览，最多显示 5 行 12 列','Sheet preview, up to 5 rows and 12 columns'));
   for(const [i,row]of data.slice(0,5).entries()){
    const number=workbook.previewRows?.[i]??Number(headerRow.value)+i;
    const hidden=workbook.review?.hidden?.examples.includes(number)||workbook.review?.hiddenHeader===number;
    const tr=el('tr'),index=el('th',String(number)+(hidden?t(' 隐藏',' hidden'):''));index.scope='row';tr.append(index);
    for(const value of row.slice(0,12)){const cell=el(i===0&&(!issue||issue==='review')?'th':'td',value);cell.title=value;tr.append(cell);}
    table.append(tr);
   }
   sample.append(table);
  }
  function resetSheet(){
   const sameTable=workbook.selected===sheet.value&&workbook.loadedBlock===(workbook.block?.header??null);
   saveSource();
   clearSource('file',true,sameTable);headerLabel.hidden=!sheet.value||!blockLabel.hidden;
   workbook.selected=sheet.value;workbook.header=headerRow.value;workbook.issue=null;workbook.preview=null;
   workbook.loadedBlock=workbook.block?.header??null;
   workbook.review=null;workbook.previewRows=null;workbook.worksheetRows=null;workbook.choices=null;
   status.textContent='';
  }
  async function readSheet(choices,focusId,priorHeaders){
   resetSheet();
   workbook.choices=choices;
   const ticket=sourceRevision,header=Number(headerRow.value);
   if(!sheet.value)return;
   if(!blockLabel.hidden&&!workbook.block){workbook.issue='block';showSample([],'block');return;}
   if(!Number.isInteger(header)||header<1||header>(workbook.block?1048576:10001)){
    workbookStatus.textContent=t('请输入 1 至 10001 之间的表头行号。','Enter a header row between 1 and 10001.');return;
   }
   workbookStatus.textContent=t('正在读取工作表…','Reading worksheet…');
   try{
    const data=await api.readWorkbook(workbook.file,{action:'inspect',sheet:sheet.value,headerRow:header,...(choices?{choices}:{})});
    if(destroyed||ticket!==sourceRevision)return;
    // Zero-padding rules refer to physical workbook positions. A renamed or
    // moved column must never inherit the previous occupant's identifier rule.
    if(priorHeaders&&choices?.ids){
     const active=data.review?.padded||[],kept={};
     for(const field of active){
      const {column,name}=field,prior=priorHeaders[column-1];
      if(prior&&prior===name&&choices.ids[column])kept[column]=choices.ids[column];
     }
     if(Object.keys(kept).length!==Object.keys(choices.ids).length){
      const corrected={...choices};
      if(Object.keys(kept).length)corrected.ids=kept;else delete corrected.ids;
      return readSheet(corrected,focusId);
     }
    }
    workbook.review=data.review;workbook.previewRows=data.previewRows;workbook.worksheetRows=data.worksheetRows;
    if(data.issue){workbook.issue=data.issue;workbook.preview=data.preview||[];showSample(workbook.preview,data.issue);return;}
    const source=await api.snapshotSource?.(data.rows,workbook.file,workbook);
    if(destroyed||ticket!==sourceRevision)return;
    descriptor=source||null;
    const observed=ResearchDiscovery.profile(data.rows);rows=data.rows;showSample(rows);
    if(approve)approve.disabled=false;else updateFields(observed);
   }catch{
    if(destroyed||ticket!==sourceRevision)return;
    resetSheet();workbook.issue='read';showSample([],workbook.issue);
   }finally{
    if(focusId&&!destroyed&&ticket===sourceRevision&&host.open&&doc.activeElement===doc.body)doc.getElementById(focusId)?.focus({preventScroll:true});
   }
  }
  sheet.onchange=()=>{headerRow.value='1';showBlocks();return readSheet();};
  blockSelect.onchange=()=>{
   workbook.block=workbook.blocks.find(b=>b.sheet===sheet.value&&String(b.header)===blockSelect.value);
   headerRow.value=blockSelect.value;return readSheet();
  };
  headerRow.oninput=()=>{resetSheet();workbookStatus.textContent=t('按回车或移开焦点更新预览。','Press Enter or leave this field to refresh the preview.');};
  headerRow.onchange=()=>readSheet();
  headerRow.onkeydown=event=>{if(event.key==='Enter'&&!event.isComposing){event.preventDefault();headerRow.blur();}};
  upload.onchange=()=>loadFile(upload.files[0]);
  async function loadFile(file){
   if(!file)return;
   saveSource();upload.value='';privateFilename=file.name;paste.value='';clearSource('file');syncRead();const ticket=sourceRevision;
   if(file.size>2000000){status.textContent=t('文件上限 2 MB','File limit: 2 MB');return;}
   const excel=/\.xlsx$/i.test(file.name);
   try{
    if(excel){
     workbookPanel.hidden=false;headerLabel.hidden=true;sheetLabel.hidden=true;
     workbookStatus.textContent=t('正在查找工作表…','Looking for worksheets…');
     const {sheets,blocks=[],issue}=await api.readWorkbook(file,{action:'sheets'});
     if(destroyed||ticket!==sourceRevision)return;
     if(!sheets?.length)throw Error('No worksheets');
     if(issue==='index'){workbookStatus.textContent=t('源数据索引无效。请核对 Index，或单独导入所需表格。','Invalid source ranges. Check the Index or import the required table separately.');return;}
     paste.value='';status.textContent='';sheetLabel.hidden=false;
     const previous=api.chooser?.previous,known=previous?.kind==='xlsx'&&sheets.includes(previous.sheet);
     showSheets({file,sheets,blocks,block:known?previous.block:null,
      selected:known?previous.sheet:previous?.sheet?'':blocks[0]?.sheet||(sheets.length===1?sheets[0]:''),
      header:known?String(previous.headerRow):'1'});
     if(previous?.sheet&&!known)workbookStatus.textContent=t('未找到上次工作表，请核对并重新选择。','Previous sheet not found. Review and select a sheet.');
     // Saved column choices are a starting point. Newly cached formulas
     // must be reviewed again, even if the filename is identical.
     const choices=known?copy(previous.choices||{}):undefined;
     if(choices){delete choices.formulas;delete choices.percent;}
     if(sheet.value)await readSheet(choices,null,api.chooser?.headers);
     return;
    }
    const data=api.parse(await (api.decodeFile?api.decodeFile(file):file.text()),file.name);
    const source=await api.snapshotSource?.(data,file);
    if(destroyed||ticket!==sourceRevision)return;
    descriptor=source||null;
    const observed=ResearchDiscovery.profile(data);rows=data;paste.value='';updateFields(observed);
   }catch(error){
    if(destroyed||ticket!==sourceRevision)return;
    clearSource('file');
    status.textContent=error.code==='offline'?t('请用桌面版打开 Excel，或在这里粘贴带列名的数据。','Open Excel files in the desktop app or paste data with headers here.'):t('无法读取文件，请检查文件或导入带列名的 CSV。','Cannot read this file. Check it or import CSV with headers.');
    if(excel){workbookPanel.hidden=false;sheetLabel.hidden=true;headerLabel.hidden=true;workbookStatus.textContent=status.textContent;}
   }
  };
  paste.oninput=()=>{
   if(sourceKind==='paste'&&rows&&paste.value!==acceptedPaste){saveSource();clearSource('paste');}
   if(!rows&&!workbook){sourceRevision++;sourceKind='paste';showFile();}
   syncRead();paintPreviewState();
   if(rows)status.textContent=pendingPaste()?t('点击“读取数据”切换到粘贴内容，或清空输入保留原表。','Read data to use this paste or clear it to keep the current table.'):'';
  };
  host.ondragover=e=>e.preventDefault();host.ondrop=e=>{e.preventDefault();if(e.dataTransfer.files.length){upload.files=e.dataTransfer.files;upload.onchange();}};
  function name(id){return api.registry.charts.find(c=>c.chart_id===id)?.names[lang()]||id;}
  function candidate(id){return result?.candidates.find(c=>c.chart_id===id);}
  function chooseVariant(asset,c){
   const id=c.chart_id;
   const exact=asset.variants.findIndex(v=>v.name===id&&(!v.size||v.size==='original'));
   const index=exact>=0?exact:asset.variants.findIndex(v=>v.name===id);
   if(index<0)throw Error('Requested view was not rendered');
   for(const key of ['pair_labels','group_order']){
    const expected=c.rendering.recipe[key];
    if(expected)for(const actual of [asset.recipe?.[key],asset.analysis?.[key]]){
     if(actual&&JSON.stringify(actual)!==JSON.stringify(expected))throw Error('Displayed conditions changed');
    }
   }
   if(id==='estimation_graphic'){
    const actual=asset.analysis?.group_order||asset.recipe?.order;
    if(actual&&JSON.stringify(actual)!==JSON.stringify(c.rendering.recipe.order))throw Error('Contrast changed');
    const method=asset.analysis?.primary_estimand?.ci_method;
    if(method&&method!=='Welch-Satterthwaite')throw Error('Unexpected interval method');
   }
   return {...asset,initialVariant:index,recipe:{...asset.recipe,studio_view:id}};
  }
  function decoratedAsset(id){
   const asset=assets.get(id),c=candidate(id);if(!asset||!c)return null;
   const declared=declarations(),signature=JSON.stringify(declared);
   if(decoratedCache?.source===asset&&decoratedCache.serial===serial&&decoratedCache.signature===signature)return decoratedCache.value;
   const value={...asset,discovery:{chartId:id,goal:goal.value,declarations:copy(declared),sourceRows:copy(rows),tableKey:asset.table?.sha256,trace:copy(c.trace)}};
   if(descriptor&&asset.table)value.table={...asset.table,source:copy(descriptor)};
   decoratedCache={source:asset,serial,signature,value};return value;
  }
  function currentContext(){return !runContext||runContext===api.context().key;}
  function metaFor(id,revision,signal,selection=id,preserveFailure=false){const generation=serial,asset=assets.get(id);return {revision,signal,isCurrent:()=>!destroyed&&host.open&&generation===serial&&revision===previewRevision&&selectedChartId===selection&&assets.get(id)===asset&&currentContext(),onState:info=>{if(destroyed||generation!==serial||revision!==previewRevision||selectedChartId!==selection)return;if(['cancelled','invalidated','idle'].includes(info.status)){if(!committing){previewRevision++;previewAbort?.abort();previewAbort=null;}activeChartId=null;previewPhase='idle';previewFailed=false;}else if(info.status==='error'){previewFailed=true;previewPhase='error';}else if(info.status==='pending-heavy'){previewPhase=preserveFailure?'error':'pending-heavy';previewFailed=preserveFailure;}paintPreviewState();}};}
  async function previewCandidate(id,options={}){
   if(pendingPaste()){paste.focus();return false;}
   if(committing||!api.previewCandidate||!assets.has(id)||!currentContext()){if(!currentContext())invalidate();return false;}
   previewAbort?.abort();previewAbort=new AbortController();const revision=++previewRevision,failedFor=options.failedFor&&assets.has(options.failedFor)?options.failedFor:null;selectedChartId=failedFor||id;previewFailed=!!failedFor;previewPhase=failedFor?'error':'pending';const meta=metaFor(id,revision,previewAbort.signal,selectedChartId,!!failedFor);paintPreviewState();
   try{const ok=await api.previewCandidate(decoratedAsset(id),meta);if(!meta.isCurrent())return false;if(ok===false)throw Error('Preview rejected');activeChartId=id;previewPhase=failedFor?'error':'previewing';previewFailed=!!failedFor;paintPreviewState();return true;}
   catch(error){if(!meta.isCurrent()||meta.signal.aborted)return false;previewPhase='error';previewFailed=true;paintPreviewState();return false;}
  }
  async function applyCandidate(id){
   if(pendingPaste()){paste.focus();return false;}
   if(committing||!assets.has(id)||!currentContext()){if(!currentContext())invalidate();return false;}
   if(previewFailed&&selectedChartId===id)return false;selectedChartId=id;
   if(api.commitCandidate&&api.previewCandidate&&(activeChartId!==id||previewPhase!=='previewing'))if(!await previewCandidate(id))return false;
   const asset=decoratedAsset(id),revision=previewRevision,signal=previewAbort?.signal||new AbortController().signal,meta=metaFor(id,revision,signal);committing=true;paintPreviewState();
   try{const ok=api.commitCandidate?await api.commitCandidate(asset,meta):await api.apply(asset);if(ok===false)throw Error('Apply rejected');if(destroyed)return false;committing=false;host.close();return true;}
   catch(error){if(!destroyed){committing=false;previewFailed=true;previewPhase='error';status.textContent=t('无法应用，请检查目标是否锁定或已经更改。','Cannot apply. Check whether the destination is locked or changed.');paintPreviewState();}return false;}
  }
  function drawCards(){
   cards.replaceChildren();entries.clear();rejected.replaceChildren(rejectedTitle);if(!result){paintPreviewState();return;}
   for(const x of result.excluded||[])rejected.append(el('p',name(x.chart_id)+' · '+x.reasons.map(k=>(messages[k]||[k,k])[lang()==='en'?1:0]).join(' / ')+(x.missing.length?' · '+x.missing.join(', '):'')));
   for(const [i,c]of result.candidates.entries()){
    const card=el('article',undefined,'discovery-card');card.dataset.kind=c.kind;card.dataset.chartId=c.chart_id;card.append(el('small',i===0?t('最推荐','Recommended'):t('可选替代','Alternative')),el('h3',name(c.chart_id)),el('p',c.reason[lang()]));
    const art=el('div',undefined,'discovery-art'),label=el('small',t('用户真实数据预览','Your actual data preview')),detail=el('p',c.limitation[lang()]);
    const show=btn('在画布对照','Compare on canvas',()=>previewCandidate(c.chart_id));show.className='discovery-preview';const apply=btn('应用到编辑器','Apply to editor',()=>applyCandidate(c.chart_id));apply.className='primary discovery-apply';
    card.append(label,art,detail,show,apply);cards.append(card);entries.set(c.chart_id,{card,art,show,apply});const asset=assets.get(c.chart_id);
    if(asset){const variant=asset.variants[asset.initialVariant];art.append(api.preview(variant.svg));}else if(c.renderer_status==='contract_rejected')art.textContent=t('当前数据未通过绘图合同，或本地绘图服务不可用。','The renderer rejected this table, or the local engine is unavailable.');else art.textContent=controller?t('等待本地绘图结果…','Waiting for the local renderer…'):t('该方案尚未完成绘图；可重新推荐。','This view did not finish rendering. Recompute recommendations.');
   }
   filter.onchange();paintPreviewState();
  }
  function literatureDraft(){const section=evidence.querySelector('details'),semantics=evidence.querySelectorAll('.literature-semantics input');return {open:!!section?.open,topic:evidence.querySelector('.literature-topic')?.value||'',sample:semantics[0]?.value||'',assay:semantics[1]?.value||'',mode:evidence.querySelector('.literature-semantics select')?.value||'evidence'};}
  function mountLiterature(draft){
   literature?.destroy();literature=null;const usable=result?.candidates.filter(c=>assets.has(c.chart_id))||[];if(!usable.length)return;
   literature=StudioLiterature.mount(evidence,{getContext:()=>({views:usable.map(c=>c.chart_id),goal:goal.value,language:lang(),contextKey:String(serial)}),validateTopic:text=>ResearchDiscovery.publicQueryAllowed(text,rows,[privateFilename,api.context().title]),onPreview:view=>{const entry=entries.get(view);entry?.card.scrollIntoView?.({block:'nearest'});if(entry)previewCandidate(view);}});
   if(draft){const semantics=evidence.querySelectorAll('.literature-semantics input');if(evidence.querySelector('details'))evidence.querySelector('details').open=!!draft.open;if(evidence.querySelector('.literature-topic'))evidence.querySelector('.literature-topic').value=draft.topic||'';if(semantics[0])semantics[0].value=draft.sample||'';if(semantics[1])semantics[1].value=draft.assay||'';if(evidence.querySelector('.literature-semantics select'))evidence.querySelector('.literature-semantics select').value=draft.mode||'evidence';}
  }
  async function run(){
   if(pendingPaste()){paste.focus();return;}
   invalidate();if(!rows){status.textContent=t('请先读取一份数据。','Read a data table first.');return;}const ticket=serial,context=api.context();runContext=context.key;controller=new AbortController();
   try{result=ResearchDiscovery.discover({rows,declarations:declarations(),goal:goal.value},api.registry);profile=result.profile;updateSummary(profile);drawCards();
    if(!result.candidates.length){
     const conflict=profile.confirmation_needed.find(key=>['ambiguous_id','binary_continuous_conflict'].includes(key));
     status.textContent=conflict?t(...messages[conflict]):t('暂时没有满足条件的方案；请查看待确认项及排除原因。','No eligible views yet. Review confirmations and exclusion reasons.');
     return;
    }
    status.textContent=t('正在用您的真实数据绘制预览…','Rendering previews with your actual data…');
    if(!descriptor&&sourceKind==='workbench')descriptor=context.source;
    if(!descriptor&&api.snapshotSource){
     const snapshot=await api.snapshotSource(rows,null,null,paste.value);
     if(ticket!==serial||destroyed)return;
     descriptor=snapshot;
    }
    for(const c of result.candidates){
     try{
      const raw=await api.render(c,controller.signal);if(ticket!==serial||destroyed)return;
      const asset=chooseVariant(raw,c),entry=entries.get(c.chart_id);
      entry.art.replaceChildren(api.preview(asset.variants[asset.initialVariant].svg));
      assets.set(c.chart_id,asset);c.renderer_status='rendered';paintPreviewState();sheetPreview?.refresh?.();
     }catch{
      if(ticket!==serial||destroyed)return;c.renderer_status='contract_rejected';
      entries.get(c.chart_id).art.textContent=t('无法生成此图，请核对数据与本机绘图服务。','Unable to render this view. Check data and the local renderer.');
     }
    }
    if(ticket!==serial||destroyed)return;controller=null;filter.onchange();const usable=result.candidates.filter(c=>assets.has(c.chart_id));status.textContent=t(`已生成 ${usable.length} 个真实数据方案；可先在画布对照，再应用。`,`Generated ${usable.length} actual-data views. Compare on canvas, then apply.`);mountLiterature();
    sheetPreview?.refresh?.();
   }catch{if(ticket===serial&&!destroyed)status.textContent=t('无法推荐，请检查数据及设计。','Cannot recommend. Check the data and design.');}
    finally{if(ticket===serial&&!destroyed){controller=null;paintPreviewState();sheetPreview?.refresh?.();}}
  }
  function snapshot(){
   const saved=copy({version:1,contextKey:api.context().key,rows,paste:paste.value,privateFilename,origin,runContext,sourceKind,declarations:declarations(),goal:goal.value,filter:filter.value,profile,result,assets:[...assets],selectedChartId,activeChartId,previewPhase,previewFailed,roleOpen:roleSection.open,backgroundOpen:background.open,overviewOpen:overview.open,rejectedOpen:rejected.open,literature:literatureDraft(),scrollTop:host.scrollTop});
   if(workbook)workbookDrafts.set(saved,{...workbook});
   if(previousSource)sourceDrafts.set(saved,previousSource);
   if(previousDesign)designDrafts.set(saved,previousDesign);
   if(descriptor)saved.tableSource=copy(descriptor);
   return saved;
  }
  function restore(saved){leaveLanding();
   if(!saved||saved.version!==1)return false;cancelPreview('restoring-ui');serial++;controller?.abort();controller=null;decoratedCache=null;rows=copy(saved.rows);paste.value=typeof saved.paste==='string'?saved.paste:'';privateFilename=typeof saved.privateFilename==='string'?saved.privateFilename:'';upload.value='';origin=saved.origin;sourceKind=['file','paste','workbench'].includes(saved.sourceKind)?saved.sourceKind:saved.privateFilename?'file':saved.rows||saved.paste?'paste':null;profile=copy(saved.profile);const same=saved.contextKey===api.context().key;
   sourceRevision++;showFile();workbook=null;workbookPanel.hidden=true;sample.replaceChildren();
   previousSource=sourceDrafts.get(saved)||null;
   acceptedPaste=rows&&sourceKind==='paste'?paste.value:'';syncRead();
   previousDesign=designDrafts.get(saved)||null;offerReuse();
   const book=workbookDrafts.get(saved);
   descriptor=copy(saved.tableSource)||null;
   if(book){
    showSheets(book);
    if(rows||book.issue)showSample(rows||book.preview||[],book.issue);
    else if(book.selected)readSheet(book.choices);
   }
   for(const [key,value]of Object.entries(saved.declarations||{}))if(fields[key])fields[key].type==='checkbox'?fields[key].checked=!!value:fields[key].value=value;goal.value=saved.goal||'auto';filter.value=saved.filter||'';fillRoles(profile?.roles||saved.declarations?.roles,saved.declarations?.roles);syncContrast();
   if(groupNames.includes(saved.declarations?.reference_group))reference.value=saved.declarations.reference_group;
   else if(saved.declarations?.reference_group==='')requireReference();
   if(profile)updateSummary(profile);else summary.replaceChildren(el('p',t('请读取数据后查看概况。','Read a data table to view its overview.')));
   result=same?copy(saved.result):null;assets=new Map(same?copy(saved.assets||[]):[]);runContext=same&&result?api.context().key:'';selectedChartId=same?saved.selectedChartId:null;activeChartId=null;previewFailed=!!(same&&(saved.previewFailed||saved.previewPhase==='error'));previewPhase=previewFailed?'error':'idle';resumePreview=same&&['previewing','error'].includes(saved.previewPhase)&&assets.has(saved.activeChartId)?{chartId:saved.activeChartId,failedFor:previewFailed?(saved.selectedChartId||saved.activeChartId):null}:null;roleSection.open=!!saved.roleOpen;background.open=!!saved.backgroundOpen;overview.open=saved.overviewOpen!==false;rejected.open=!!saved.rejectedOpen;drawCards();mountLiterature(saved.literature);host.scrollTop=Number(saved.scrollTop)||0;status.textContent=same?t('已保留本机数据、设计与已完成方案；尚未应用。','Local data, design and completed views retained; not applied.'):t('目标已变化；已保留输入，请重新推荐。','The destination changed. Inputs retained; recompute recommendations.');syncVisibility();restored=true;return true;
  }
  // On the first blank canvas the existing picker and paste field move
  // together. The sheet dialog, parsing and provenance remain single-source.

  const landingMarker=el('span'),statusMarker=el('span');landingMarker.hidden=true;statusMarker.hidden=true;
  const steps=el('ol',undefined,'discovery-steps');
  for(const [label,detail] of [
    [t('导入表格','Import a table'),t('选择文件，或粘贴带列名的数据。','Choose a file or paste data with headers.')],
    [t('核对数据','Review data'),t('确认列名、分组和实验单位。','Check columns, groups and experimental units.')],
    [t('比较图形','Compare charts'),t('选择预览，满意后再应用。','Preview a chart before applying it.')]
  ]){
    const item=el('li');item.append(el('strong',label),el('p',detail));steps.append(item);
  }
  steps.hidden=true;host.append(steps);
  function leaveLanding(){
   if(!landing)return;
   landingMarker.replaceWith(inputs);statusMarker.replaceWith(status);
   host.classList.remove('discovery-starting');current.hidden=false;steps.hidden=true;
   landing.remove();landing=null;syncRead();
   doc.defaultView.removeEventListener('resize',placeLanding);
  }
  function placeLanding(){
   if(destroyed||api.chooser||!host.open||rows||!doc.body.classList.contains('studio-drawers')||
      doc.body.classList.contains('studio-mobile')||doc.defaultView.innerWidth<920||api.context().provenance!=='blank-canvas'){
    leaveLanding();return;
   }
   if(landing)return;
   const area=doc.getElementById('viewport')?.parentElement;if(!area)return;
   landing=el('section');landing.id='discoveryStart';
   const content=el('div',undefined,'discovery-first-card');
   const heading=el('h2',t('用表格作图','Create a chart from data'));
   const sub=el('p',t('拖入文件，或从 Excel 复制并粘贴。数据只在本机处理。','Drop a file or paste cells from Excel. Data stay on this device.'));
   inputs.before(landingMarker);status.before(statusMarker);
   current.hidden=!api.context().rows;
   use.hidden=!paste.value.trim();
   content.append(heading,sub,inputs,status);
   landing.append(content);area.append(landing);
   steps.hidden=false;host.classList.add('discovery-starting');
   landing.ondragover=host.ondragover;landing.ondrop=e=>{if(e.dataTransfer.files.length){e.stopPropagation();host.ondrop(e);}};
   landing.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!e.isComposing){e.preventDefault();e.stopPropagation();host.close();return;}
    if(e.target===paste&&e.key==='Enter'&&(e.metaKey||e.ctrlKey)&&!e.isComposing&&paste.value.trim()){e.preventDefault();use.click();}
    if(textTarget(e.target))e.stopPropagation();
   });
   landing.addEventListener('keyup',onKeyUp);
   doc.defaultView.addEventListener('resize',placeLanding);
  }
  function onClose(){leaveLanding();hideSheet();decoratedCache=null;serial++;controller?.abort();controller=null;cancelPreview('closed');literature?.destroy();literature=null;if(lastFocus?.isConnected)lastFocus.focus({preventScroll:true});lastFocus=null;}
  const textTarget=target=>!!target?.closest?.('input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="textbox"]');const onKeyDown=event=>{if(event.key==='Escape'&&!event.isComposing){event.preventDefault();event.stopPropagation();if(api.chooser)api.chooser.done(null);else if(!committing)cancelPreview('escape');}else if(textTarget(event.target))event.stopPropagation();},onKeyUp=event=>{if(textTarget(event.target)||event.key==='Escape'&&!event.isComposing)event.stopPropagation();};host.addEventListener('close',onClose);host.addEventListener('keydown',onKeyDown);host.addEventListener('keyup',onKeyUp);
  syncVisibility();paintPreviewState();
  if(api.chooser){
   // Data refresh uses the very same worksheet picker and risk controls,
   // independently of any open draft in Figure Discovery.
   const {file,done}=api.chooser;
   host.classList.remove('discovery-docked');host.setAttribute('aria-modal','true');
   title.textContent=t('核对 Excel 导入设置','Review Excel import settings');
   intro.textContent=api.chooser.title||file.name;
   for(const node of [sheet,headerRow,reviewBox,workbookStatus,status])node.id=controlId(node.id);
   approve=btn('预览变更','Preview changes',()=>{if(rows&&descriptor)done({rows,source:descriptor});});
   if(api.chooser.importing)approve.textContent=t('下一步','Continue');
   approve.id='sourceApprove';approve.className='primary';approve.disabled=true;
   const actions=el('footer');actions.append(btn('取消','Cancel',()=>done(null)),approve);
   host.replaceChildren(title,intro,workbookPanel,status,actions);
   host.ondrop=null;host.ondragover=null;
   loadFile(file);
  }
  return {snapshot,restore,
   loadInput(input){
    if(destroyed||api.chooser||!host.open)return;
    if(input.file)return loadFile(input.file);
    paste.value=input.text||'';
    if(input.rows&&input.source){
     clearSource('file');rows=copy(input.rows);origin=null;upload.value='';updateFields();
    }else if(!readText(true))return;
    if(rows&&input.source){
     descriptor=copy(input.source);privateFilename=descriptor.name||'';
     sourceKind=privateFilename?'file':'paste';showFile();sheetPreview?.refresh?.();
    }
    host.scrollTop=0;
   },
   destroy(){if(destroyed)return;onClose();destroyed=true;host.removeEventListener('close',onClose);host.removeEventListener('keydown',onKeyDown);host.removeEventListener('keyup',onKeyUp);host.ondragover=host.ondrop=null;host.replaceChildren();},
   cancel:cancelPreview,
   open(){if(destroyed)return false;upload.value='';if(!restored&&runContext&&runContext!==api.context().key){runContext='';clearSource(sourceKind||'workbench');}if((!opened||!rows&&!result)&&!restored&&!sourceKind){origin=null;runContext='';const c=api.context();if(c.rows&&!['synthetic-template','blank-canvas','user-import'].includes(c.provenance)){loadWorkbench(c);}}else if(result){if(profile)showOverview(profile);drawCards();if(!literature)mountLiterature();status.textContent=t(`本机保留 ${assets.size} 个已完成方案；尚未应用。`,`Retained ${assets.size} completed local views; not applied.`);}else if(rows&&profile&&!sheetPreview)showOverview(profile);opened=true;restored=false;syncVisibility();lastFocus=doc.activeElement;if(!host.open)host.show();api.reveal?.();placeLanding();const resume=resumePreview;resumePreview=null;if(resume)previewCandidate(resume.chartId,{failedFor:resume.failedFor});return true;},
   refresh(){if(committing){paintPreviewState();return;}if(host.open&&(origin&&api.context().key!==origin||runContext&&api.context().key!==runContext)){runContext='';clearSource(sourceKind||'workbench');}else if(host.open)paintPreviewState();}
  };
 }
 return {mount};
})();
if(typeof module!=='undefined')module.exports=FigureDiscoveryUI;
