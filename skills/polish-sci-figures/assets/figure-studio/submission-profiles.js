/* Offline, versioned guidance. A selected snapshot is not a journal certification. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.StudioSubmissionProfiles=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const SCHEMA='figure-studio-submission-profile/1',LIBRARY='figure-studio-submission-library/1',MAX_PROFILES=24,MAX_BYTES=100000;
  const keys=['schema','name','source','checkedOn','notes','widthMm','dpi','maxHeightMm','minTextPt','minLinePt'];
  const EXTENDED='figure-studio-submission-profile/2',checked='2026-12-25';
  // Snapshot IDs are immutable. Retain older rules when refreshing a source.
  // Targets (suggested width and output resolution) are separate from source limits.
  const nature='https://research-figure-guide.nature.com/figures/building-and-exporting-figure-panels/';
  const bmj='https://authors.bmj.com/writing-and-formatting/formatting-your-paper/';
  const catalog=[];
  function add(key,title,source,zh,en,rules){
    catalog.push(Object.freeze({id:key+'-20261225',title,source,checked,zh,en,...rules}));
  }
  for(const width of [89,183])add('nature-main-'+width,'Nature · '+width+' mm',nature,
    '正刊主图，保留可编辑文字，另核对字体嵌入。','Main figures in Nature. Keep editable text and check font embedding separately.',
    {target:width,widths:[89,183],maxHeight:170,minText:5,maxText:7,formats:['svg','ai','eps','pdf','ps','psd']});
  add('nature-ed','Nature · Extended Data',nature,
    '仅限扩展数据图，优先 JPEG。','Extended Data figures only. JPEG preferred.',
    {formats:['jpg','tif','eps'],colour:'RGB',maxDpi:300,maxMB:10});
  for(const [key,title] of [['plosone','PLOS ONE'],['plosmedicine','PLOS Medicine']])add(key,title,
    'https://journals.plos.org/'+key+'/s/figures',
    '普通投稿图。尺寸按内容核对，请另查白边、文件命名与 TIFF 压缩。','Regular figure files. Confirm dimensions excluding whitespace, filenames and TIFF compression.',
    {minWidth:66.8,maxWidth:190.5,maxHeight:222.3,minDpi:300,maxDpi:600,minText:8,maxText:12,fonts:['Arial','Times','Symbol'],formats:['tif','eps'],colour:'RGB 8-bit / Gray',maxMB:10});
  for(const width of [85,180])add('frontiers-'+width,'Frontiers · '+width+' mm','https://www.frontiersin.org/guidelines/author-guidelines',
    '通用图片指南，EPS 仅接收后适用。化学结构另有要求。','General artwork. EPS after acceptance. Chemical structures have separate rules.',
    {target:width,widths:[85,180],minText:8,minLine:2,minDpi:300,maxDpi:300,colour:'RGB',formats:['tif','jpg','eps']});
  for(const line of [false,true])add('bmj-'+(line?'line':'image'),'BMJ · '+(line?'Line art':'Images'),bmj,
    (line?'线稿':'非线稿')+'，栅格图分辨率要求。TIFF 应为扁平单页，另核对具体刊物。', (line?'Line art':'Other images')+'. Resolution applies to raster images. Use single-page flat TIFF. Check the individual journal.',
    {minDpi:line?1200:300,formats:['tif','eps','jpg','pdf']});
  const ruleFor=id=>catalog.find(item=>item.id===id);
  // Only suggest encoders actually present in the offline editor. A draft
  // can still be saved as PNG even if a journal lists vector formats only.
  function recommendFormat(profile,stage='submission'){
    if(stage==='draft')return 'png';
    const rule=ruleFor(profile?.ruleId);
    return rule?.formats.find(format=>['svg','tif','png'].includes(format))||'svg';
  }
  function preset(id,widthMm){
    const r=ruleFor(id);if(!r)throw Error('Unknown journal snapshot');
    return validate({schema:EXTENDED,ruleId:id,name:r.title,source:r.source,checkedOn:r.checked,notes:'',
      widthMm:r.target||Math.min(r.maxWidth||2000,Math.max(r.minWidth||20,Math.round((widthMm||90)*10)/10)),
      dpi:r.maxDpi||r.minDpi||600,maxHeightMm:r.maxHeight??null,minTextPt:r.minText??8,maxTextPt:r.maxText??null,minLinePt:r.minLine??.25});
  }
  function describe(r,english){
    const parts=[english?r.en:r.zh,'v'+r.checked];
    if(r.widths)parts.push(r.widths.join(' / ')+' mm');
    if(r.maxWidth)parts.push(r.minWidth+'–'+r.maxWidth+' mm');
    if(r.maxHeight)parts.push((english?'Height':'高度')+' ≤ '+r.maxHeight+' mm');
    if(r.minDpi||r.maxDpi)parts.push((r.minDpi===r.maxDpi?r.minDpi:r.maxDpi&&r.minDpi?r.minDpi+'–'+r.maxDpi:r.maxDpi?'≤ '+r.maxDpi:'≥ '+r.minDpi)+' dpi');
    const main=r.id?.startsWith('nature-main-');
    if(main)parts.push(english?'Final panel labels a, b, c · bold upright 8 pt':'终稿面板号 a、b、c · 粗体正体 8 pt');
    if(r.minText)parts.push((main?(english?'Other text ':'其他文字 '):(english?'Text ':'字号 '))+(r.maxText?r.minText+'–'+r.maxText:'≥ '+r.minText)+' pt');
    if(r.fonts)parts.push(r.fonts.join(', '));
    if(r.minLine)parts.push((english?'Line ':'线宽 ')+'≥ '+r.minLine+' pt');
    if(r.maxMB)parts.push('≤ '+r.maxMB+' MB');
    return parts.concat(r.formats.join(' / ').toUpperCase(),r.colour||[]).join(' · ');
  }
  function checkRule(profile,output){
    const rule=ruleFor(profile?.ruleId),issues=[];
    if(!rule)return issues;
    const r=rule,{widthMm:w,heightMm:h,format,dpi,colour,depth,bytes}=output;
    const flag=(code,zh,en)=>issues.push({code,zh:r.title+' · '+zh,en:r.title+' · '+en});
    if((r.widths&&!r.widths.some(n=>Math.abs(w-n)<.06))||w<r.minWidth-.06||w>r.maxWidth+.06)
      flag('journal-width','核对成图宽度','Check figure width');
    if(h>r.maxHeight+.06)flag('journal-height','成图高度超过 '+r.maxHeight+' mm','Height exceeds '+r.maxHeight+' mm');
    if(format!=='svg'&&(dpi<r.minDpi-.1||dpi>r.maxDpi+.1))
      flag('journal-dpi','栅格分辨率不符合指南','Raster resolution outside guidance');
    if(format&&!r.formats.includes(format))flag('journal-format','请核对文件格式，指南列出 '+r.formats.join(', '),'Check the format. Listed options include '+r.formats.join(', '));
    if(colour&&r.colour&&(!r.colour.includes(colour)||colour==='RGB'&&r.colour.includes('8-bit')&&depth!==8))
      flag('journal-colour','核对颜色模式和位深','Check colour model and bit depth');
    if(bytes>r.maxMB*1e6)flag('journal-bytes','文件超过 '+r.maxMB+' MB','File exceeds '+r.maxMB+' MB');
    return issues;
  }
  function validate(value){
    const fail=()=>{throw Error('Invalid submission profile / 投稿配置无效');};
    const v2=value?.schema===EXTENDED,allowed=v2?keys.concat('ruleId','maxTextPt'):keys;
    if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(key=>!allowed.includes(key))||!v2&&value.schema!==SCHEMA)fail();
    if(v2&&(value.ruleId!==''&&!ruleFor(value.ruleId)||value.maxTextPt!==null&&(!Number.isFinite(value.maxTextPt)||value.maxTextPt<value.minTextPt||value.maxTextPt>120)))fail();
    for(const [key,max]of [['name',80],['source',500],['checkedOn',10],['notes',800]])if(typeof value[key]!=='string'||value[key].length>max||/[\u0000-\u001f\u007f]/.test(value[key]))fail();
    if(!value.name.trim()||value.name!==value.name.trim())fail();
    // A source is a researcher-supplied reference, never fetched or rendered as HTML.
    if(value.checkedOn&&(!/^\d{4}-\d{2}-\d{2}$/.test(value.checkedOn)||!Number.isFinite(Date.parse(value.checkedOn))||new Date(value.checkedOn).toISOString().slice(0,10)!==value.checkedOn))fail();
    for(const [key,min,max]of [['widthMm',20,2000],['minTextPt',4,36],['minLinePt',.1,3]])if(!Number.isFinite(value[key])||value[key]<min||value[key]>max)fail();
    if(!(v2?[300,600,900,1200]:[600,900,1200]).includes(value.dpi)||value.maxHeightMm!==null&&(!Number.isFinite(value.maxHeightMm)||value.maxHeightMm<20||value.maxHeightMm>2000))fail();
    return Object.fromEntries(allowed.map(key=>[key,value[key]]));
  }
  function library(profiles){
    if(!Array.isArray(profiles)||profiles.length>MAX_PROFILES)throw Error('最多保存 24 个配置 / Up to 24 profiles');
    const result=profiles.map(validate);if(new Set(result.map(p=>p.name)).size!==result.length)throw Error('配置名称重复 / Duplicate profile name');
    return {schema:LIBRARY,profiles:result};
  }
  function parse(text){
    if(typeof text!=='string'||new TextEncoder().encode(text).length>MAX_BYTES)throw Error('配置文件超过 100 KB / Profile file exceeds 100 KB');
    const value=JSON.parse(text);
    if(value?.schema===SCHEMA||value?.schema===EXTENDED)return library([value]);
    if(!value||value.schema!==LIBRARY||Object.keys(value).some(k=>!['schema','profiles'].includes(k)))throw Error('不支持的配置文件 / Unsupported profile file');
    return library(value.profiles);
  }
  function assess(value,output,thresholds){
    const p=validate(value);
    if(!output||!['widthMm','heightMm','dpi'].every(key=>Number.isFinite(output[key]))||output.widthMm<=0||output.heightMm<=0)throw Error('缺少实际导出尺寸 / Actual export dimensions required');
    const checks=[{id:'width',ok:Math.abs(output.widthMm-p.widthMm)<.01,actual:output.widthMm,required:p.widthMm,unit:'mm'},{id:'dpi',ok:output.dpi===p.dpi,actual:output.dpi,required:p.dpi,unit:'dpi'}];
    if(p.maxHeightMm!==null)checks.push({id:'height',ok:output.heightMm<=p.maxHeightMm+.01,actual:output.heightMm,maximum:p.maxHeightMm,unit:'mm'});
    if(thresholds)checks.push({id:'review-thresholds',ok:thresholds.minTextPt===p.minTextPt&&thresholds.minLinePt===p.minLinePt,actual:{minTextPt:thresholds.minTextPt,minLinePt:thresholds.minLinePt},required:{minTextPt:p.minTextPt,minLinePt:p.minLinePt}});
    const guidance=checkRule(p,output),rule=ruleFor(p.ruleId);
    return {schema:'figure-studio-submission-assessment/1',profile:p,checks,guidance,rule,settingsMatch:checks.every(c=>c.ok),certified:false};
  }
  return {SCHEMA,EXTENDED,LIBRARY,MAX_PROFILES,MAX_BYTES,validate,library,parse,assess,catalog:Object.freeze(catalog),preset,ruleFor,checkRule,describe,recommendFormat};
});
