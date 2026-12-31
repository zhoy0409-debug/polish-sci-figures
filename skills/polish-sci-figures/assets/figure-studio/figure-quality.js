/* Final-size, local figure review. Measurements are supplied by the real SVG renderer. */
(function(root,factory){const api=factory();
  api.inspectAsync=(manifest,settings={},options={})=>{
    if(options.signal?.aborted)return Promise.reject(Object.assign(Error('检查已取消'),{name:'AbortError'}));
    if(typeof root.Worker!=='function')return Promise.resolve().then(()=>api.inspect(manifest,settings));
    return new Promise((resolve,reject)=>{
      const source=`const rules=(${factory.toString()})();self.onmessage=e=>{try{self.postMessage({ok:true,result:rules.inspect(e.data.manifest,e.data.settings)});}catch(error){self.postMessage({ok:false,error:error.message});}};`,url=root.URL.createObjectURL(new root.Blob([source],{type:'text/javascript'}));let worker;
      const cleanup=()=>{worker?.terminate();root.URL.revokeObjectURL(url);options.signal?.removeEventListener('abort',abort);},abort=()=>{cleanup();reject(Object.assign(Error('检查已取消'),{name:'AbortError'}));};
      try{worker=new root.Worker(url,{name:'figure-quality-local'});worker.onmessage=event=>{cleanup();event.data.ok?resolve(event.data.result):reject(Error(event.data.error));};worker.onerror=event=>{cleanup();reject(Error(event.message||'后台质检失败'));};options.signal?.addEventListener('abort',abort,{once:true});worker.postMessage({manifest,settings});}catch(error){cleanup();reject(error);}
    });
  };
  if(typeof module==='object'&&module.exports)module.exports=api;else root.StudioFigureQuality=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const VERSION='figure-quality/1';
  const PROFILES=Object.freeze({general:Object.freeze({id:'general',name:'通用预检（非期刊认证）',minTextPt:8,minLinePt:.25,minContrast:3,background:'#ffffff'})});
  function profile(value={}){const p={...PROFILES.general,...value};if(!Number.isFinite(p.minTextPt)||p.minTextPt<4||p.minTextPt>36||!Number.isFinite(p.minLinePt)||p.minLinePt<.1||p.minLinePt>3||!Number.isFinite(p.minContrast)||p.minContrast<1||p.minContrast>21||!/^#[0-9a-f]{6}$/i.test(p.background))throw Error('预检阈值无效');return p;}
  function luminance(hex){if(!/^#[0-9a-f]{6}$/i.test(hex||''))return null;const c=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);return .2126*c[0]+.7152*c[1]+.0722*c[2];}
  function contrast(a,b){const x=luminance(a),y=luminance(b);return x===null||y===null?null:(Math.max(x,y)+.05)/(Math.min(x,y)+.05);}
  // Machado, Oliveira & Fernandes (2009), severity 1.0, in linear RGB.
  // Vision and notation rules stay identical to svg_final_size_qa.py.
  const VISION=Object.freeze({protan:[[.152286,1.052583,-.204868],[.114503,.786281,.099216],[-.003882,-.048116,1.051998]],deutan:[[.367322,.860646,-.227968],[.280085,.672501,.047413],[-.011820,.042940,.968881]],tritan:[[1.255528,-.076749,-.178779],[-.078411,.930809,.147602],[.004733,.691367,.303900]],grayscale:[[.2126,.7152,.0722],[.2126,.7152,.0722],[.2126,.7152,.0722]]});
  const MAX_CATEGORIES=24;
  function lab(hex,vision){
    let c=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);
    if(vision)c=VISION[vision].map(row=>Math.min(1,Math.max(0,row.reduce((sum,m,i)=>sum+m*c[i],0))));
    const [r,g,b]=c,[x,y,z]=[(.4124564*r+.3575761*g+.1804375*b)/.95047,.2126729*r+.7151522*g+.0721750*b,(.0193339*r+.1191920*g+.9503041*b)/1.08883].map(v=>v>216/24389?Math.cbrt(v):(24389/27*v+16)/116);
    return [116*y-16,500*(x-y),200*(y-z)];
  }
  function deltaE(p,q){ // CIEDE2000
    const rad=Math.PI/180,[l1,,b1]=p,[l2,,b2]=q;let a1=p[1],a2=q[1];
    const cb=(Math.hypot(a1,b1)+Math.hypot(a2,b2))/2,g=.5*(1-Math.sqrt(cb**7/(cb**7+25**7)));a1*=1+g;a2*=1+g;
    const c1=Math.hypot(a1,b1),c2=Math.hypot(a2,b2),h1=(Math.atan2(b1,a1)/rad+360)%360,h2=(Math.atan2(b2,a2)/rad+360)%360,flat=c1*c2===0;
    const dh=flat?0:((h2-h1+180)%360+360)%360-180,H=2*Math.sqrt(c1*c2)*Math.sin(dh/2*rad),L=(l1+l2)/2,C=(c1+c2)/2;
    const h=flat?h1+h2:Math.abs(h1-h2)<=180?(h1+h2)/2:(h1+h2+360)/2%360;
    const t=1-.17*Math.cos((h-30)*rad)+.24*Math.cos(2*h*rad)+.32*Math.cos((3*h+6)*rad)-.2*Math.cos((4*h-63)*rad),sl=1+.015*(L-50)**2/Math.sqrt(20+(L-50)**2),sc=1+.045*C,sh=1+.015*C*t;
    const rt=-Math.sin(60*Math.exp(-(((h-275)/25)**2))*rad)*2*Math.sqrt(C**7/(C**7+25**7)),x=(l2-l1)/sl,y=(c2-c1)/sc,z=H/sh;
    return Math.sqrt(Math.max(0,x*x+y*y+z*z+rt*y*z));
  }
  // Neutral inks carry axes and text; only chromatic colours are compared.
  function colorConflicts(colors){
    const list=[...new Set([...colors].map(c=>c.toLowerCase()))].filter(c=>/^#[0-9a-f]{6}$/.test(c)&&Math.hypot(...lab(c).slice(1))>=12).sort(),conflicts=[];
    if(list.length>MAX_CATEGORIES)return {conflicts,complete:false};
    for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++){
      const normal=deltaE(lab(list[i]),lab(list[j]));if(normal<12)continue;
      for(const vision of Object.keys(VISION)){const simulated=deltaE(lab(list[i],vision),lab(list[j],vision));if(simulated<6)conflicts.push({first:list[i],second:list[j],vision,normal:Math.round(normal*10)/10,simulated:Math.round(simulated*10)/10});}
    }
    return {conflicts:conflicts.sort((a,b)=>a.simulated-b.simulated),complete:true};
  }
  const SUB=s=>s.replace(/\d/g,d=>'₀₁₂₃₄₅₆₇₈₉'[d]),SUP=s=>s.replace(/[\d+-]/g,d=>d==='-'?'⁻':d==='+'?'⁺':'⁰¹²³⁴⁵⁶⁷⁸⁹'[d]);
  // Last entry: skip text with tspans, where a semantic subscript and a
  // baseline digit look identical once flattened.
  const NOTATION=[
    ['subscript',/\b(MIC|IC|EC|ED|LD|GI|TC|CC|LC)(50|90|99)\b/g,(m,a,b)=>a+SUB(b),true],
    ['subscript',/\b([Ll]og)(2|10)(?![\d.])/g,(m,a,b)=>a+SUB(b),true],
    ['subscript',/\b(?:H2O2|H2O|CO2|CaCl2|MgCl2)\b/g,m=>SUB(m),true],
    ['superscript',/\^\{?([-+−]?\d+)\}?/g,(m,a)=>SUP(a.replace('−','-')),false],
    ['scientific',/(?<![\w.])(\d(?:\.\d+)?)[eE]([-+]?)0*(\d+)(?![\w.])/g,(m,a,sign,b)=>a+' × 10'+SUP(sign.replace('+','')+b),false],
    ['sign',/(?<=\d)\s*[xX*]\s*(?=10[⁰¹²³⁴⁵⁶⁷⁸⁹⁻])/g,()=>' × ',false],
    ['sign',/\+\/-/g,()=>'±',false],['sign',/<=/g,()=>'≤',false],['sign',/>=/g,()=>'≥',false],['sign',/^-(?=\d)/g,()=>'−',false],
    ['unit',/(?<![^\d\s(\[/])u(?=(?:g|L|l|M|m|mol)(?:$|[\s)\]/.,·]))/g,()=>'µ',false],
    ['spacing',/\b([PpNnRrqQ])\s*([=<>≤≥])\s*(?=[\d.−-])/g,(m,a,b)=>a+' '+b+' ',false]
  ];
  function suggestNotation(text,plain=true){
    const codes=[];
    for(const [code,pattern,replacement,skipRich]of NOTATION){if(skipRich&&!plain)continue;const updated=text.replace(pattern,replacement);if(updated!==text&&!codes.includes(code))codes.push(code);text=updated;}
    return {text,codes};
  }
  // Many text fonts, including common Arial builds, lack Unicode sub/superscript
  // digits and silently fall back. Corrections use baseline characters plus
  // script ranges, so the figure keeps its declared family.
  function scriptRuns(value){
    const SUBS='₀₁₂₃₄₅₆₇₈₉',SUPS='⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺',runs=[];let text='';
    for(const c of value){
      const low=SUBS.indexOf(c),high=SUPS.indexOf(c),script=low>=0?'sub':high>=0?'super':null,last=runs.at(-1);
      if(script){if(last&&last.script===script&&last.end===text.length)last.end++;else runs.push({start:text.length,end:text.length+1,script});}
      text+=low>=0?String(low):high>=0?'0123456789−+'[high]:c;
    }
    return {text,runs};
  }
  // The editor wraps every edited phrase in tspans. Only positioned, resized,
  // shifted or differently styled runs carry formatting a text edit could lose.
  function plainText(el){
    const read=(n,css,attr)=>n.style?.[css]||n.getAttribute(attr)||'',weight=v=>v==='bold'?'700':v==='normal'||!v?'400':v,base={weight:weight(read(el,'fontWeight','font-weight')),style:read(el,'fontStyle','font-style')||'normal',size:read(el,'fontSize','font-size'),family:read(el,'fontFamily','font-family'),fill:read(el,'fill','fill')};
    return [...el.querySelectorAll('tspan')].every(n=>{
      if(['x','y','dx','dy','rotate'].some(k=>n.hasAttribute(k)))return false;
      const shift=read(n,'baselineShift','baseline-shift'),own=(css,attr,value,normal=v=>v)=>{const v=read(n,css,attr);return !v||normal(v)===value;};
      return (!shift||shift==='baseline'||parseFloat(shift)===0)&&own('fontWeight','font-weight',base.weight,weight)&&own('fontStyle','font-style',base.style)&&own('fontSize','font-size',base.size)&&own('fontFamily','font-family',base.family)&&own('fill','fill',base.fill);
    });
  }
  const intersection=(a,b)=>Math.max(0,Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y));
  // Keep source cells, subject identifiers and statistical payloads out of
  // the measurement worker. Count units only for an explicit independent,
  // one-complete-row-per-unit design. Other designs require source review.
  // Coordinates are relative to the plotted table. Never send raw subject IDs
  // to the review worker or infer an experimental design from duplicates.
  function unitKey(value){
    return String(value??'').replace(/[\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff]/g,'').trim();
  }
  function unitAudit(recipe,rows){
    if(!['independent','paired'].includes(recipe?.design)||!Array.isArray(rows)||rows.length<2||rows.length>10001||!Array.isArray(rows[0]))return null;
    const names=[recipe.group,recipe.subject,recipe.value];
    if(new Set(names).size!==3||!names.every(n=>typeof n==='string'&&n&&rows[0].filter(v=>v===n).length===1))return null;
    const [g,u,y]=names.map(n=>rows[0].indexOf(n)),units=new Map(),groups=new Set(),errors=[],paired=recipe.design==='paired';
    for(let i=1;i<rows.length;i++){
      const row=rows[i]||[],group=String(row[g]??'').trim(),id=unitKey(row[u]),v=String(row[y]??'').trim();
      if(group)groups.add(group);
      if(!group||!id||!v||!Number.isFinite(Number(v))){
        errors.push({code:'missing',row:i,column:!group?g:!id?u:y});continue;
      }
      let unit=units.get(id);
      if(!unit){unit=new Map();units.set(id,unit);}
      if(unit.size&&row[u]!==rows[unit.values().next().value][u]){
        errors.push({code:'repeat',row:i,column:u,first:unit.values().next().value});continue;
      }
      if(unit.size&&(!paired||unit.has(group))){
        errors.push({code:unit.has(group)?'repeat':'across',row:i,column:u,first:unit.get(group)||unit.values().next().value});
        continue;
      }
      unit.set(group,i);
    }
    let complete=0;
    if(paired&&groups.size===2)for(const unit of units.values()){
      if(unit.size===2)complete++;else errors.push({code:'unpaired',row:unit.values().next().value,column:u});
    }
    return {rows:rows.length-1,unique:units.size,complete:paired&&groups.size===2?complete:null,errors};
  }
  function bindingSummary(analysis,recipe,rows){
    const order=analysis?.group_order,counts=analysis?.group_n;
    const primary=analysis?.primary_test?.p_value;
    const record={invalidP:primary!=null&&(!Number.isFinite(primary)||primary<0||primary>1)};
    if(!Array.isArray(order)||order.length<2||order.length>100||new Set(order).size!==order.length||!order.every(v=>typeof v==='string'&&v.length&&v.length<=200))return record;
    record.groups=order.map(name=>({name,n:counts&&Object.hasOwn(counts,name)&&Number.isSafeInteger(counts[name])?counts[name]:null}));
    const audit=unitAudit(recipe,rows);
    if(audit?.errors.length&&analysis.design===recipe.design)record.unitProblem={...audit.errors[0],count:audit.errors.length};
    if(!Array.isArray(rows)||rows.length<2||rows.length>10001||!Array.isArray(rows[0])||analysis.design!=='independent'||recipe?.design!=='independent'||analysis.rows_dropped_for_missing_group_or_outcome!==0)return record;
    const cols=[recipe.group,recipe.subject,recipe.value];
    if(!cols.every(name=>typeof name==='string'&&name&&rows[0].filter(v=>v===name).length===1)||new Set(cols).size!==3)return record;
    const [g,u,y]=cols.map(name=>rows[0].indexOf(name)),tallies=new Map(order.map(name=>[name,0])),units=new Set();
    for(const row of rows.slice(1)){
      if(!Array.isArray(row))return record;
      const group=row[g],unit=String(row[u]??'').trim(),value=String(row[y]??'').trim();
      if(!tallies.has(group)||!unit||units.has(unit)||!value||!Number.isFinite(Number(value)))return record;
      units.add(unit);tallies.set(group,tallies.get(group)+1);
    }
    for(const group of record.groups)group.observed=tallies.get(group.name);
    return record;
  }
  // A saved group count alone is not evidence of independent replication.
  // Show it separately from what can be reconciled against the identity column.
  function sampleReview(analysis,recipe,rows){
    // Discovery stores confirmed paired views as one row per unit. They
    // have no group_n; report complete records, not inferred independence.
    const view=recipe?.parameters?.view;
    if(recipe?.family==='gallery'&&['compare_paired_lines','compare_paired_change','paired_dumbbell'].includes(view)){
      if(analysis?.view!==view||!Array.isArray(rows)||rows.length<2||rows.length>10001||
         !Array.isArray(rows[0])||rows[0].length!==3||!['unit','before','after'].every(k=>rows[0].includes(k)))
        return {status:'unavailable'};
      const column=rows[0].indexOf('unit'),seen=new Map();
      for(let i=1;i<rows.length;i++){
        const row=rows[i],id=unitKey(row?.[column]);
        if(!Array.isArray(row)||row.length!==3||!id||seen.has(id))
          return {status:'conflict',issue:{row:i,column,code:!id?'missing':'repeat',first:seen.get(id)}};
        seen.set(id,i);
        for(const name of ['before','after']){
          const c=rows[0].indexOf(name),v=row[c];
          if(!String(v??'').trim()||!Number.isFinite(Number(v)))return {status:'conflict',issue:{row:i,column:c,code:'missing'}};
        }
      }
      return {status:'paired',pairs:seen.size,subject:'unit',wide:true};
    }
    const saved=bindingSummary(analysis,recipe,null).groups;
    if(!saved||saved.some(g=>g.n===null||g.n<1))return {status:'unavailable'};
    const unknown={status:'recorded',groups:saved};
    if(!Array.isArray(rows)||!rows.length||rows.length>10001||!rows.every(Array.isArray))return unknown;
    if(analysis.design!==recipe?.design)return {...unknown,status:'conflict'};
    const audit=unitAudit(recipe,rows);
    if(!audit)return unknown;
    const conflict={...unknown,status:'conflict',issue:audit.errors[0]};
    if(audit.errors.length||analysis.rows_dropped_for_missing_group_or_outcome>0)return conflict;
    const col=rows[0].indexOf(recipe.group),counts=new Map(saved.map(g=>[g.name,0]));
    for(let i=1;i<rows.length;i++){
      const group=String(rows[i][col]??'').trim();
      if(!counts.has(group))return conflict;
      counts.set(group,counts.get(group)+1);
    }
    if(saved.some(g=>g.n!==counts.get(g.name)))return conflict;
    if(recipe.design==='paired'&&(saved.length!==2||audit.complete!==audit.unique))return unknown;
    return {status:recipe.design,groups:saved,units:audit.unique,pairs:audit.complete,subject:recipe.subject};
  }
  // The worst effective resolution is determined by the largest singular
  // value of the source-pixel to output-point transform, even after rotation.
  function effectiveDpi(m,scale,sx,sy){
    const a=m.a*sx*scale,b=m.b*sx*scale,c=m.c*sy*scale,d=m.d*sy*scale;
    const stretch=(Math.hypot(a+d,b-c)+Math.hypot(a-d,b+c))/2;
    return stretch>0&&Number.isFinite(stretch)&&Math.abs(a*d-b*c)>1e-16?72/stretch:null;
  }
  function fluorescenceChecks(panels,issue){
    const channels=new Map();
    for(const {id,fluorescence:f} of panels){
      if(!f)continue;
      if(f.review){
        const target=f.text?{panel:id,variant:0,key:'e2'}:{panel:id};
        issue('field-title',{id,target},'来源为「'+f.full+'」，图中标题'+(f.text?'为「'+f.text+'」':'为空或已隐藏')+'。请核对视野和通道。手动标题已保留。',
          'Source: '+f.full+'. '+(f.text?'Title: '+f.text+'.':'The title is hidden or empty.')+' Check the field and channel. Manual edits are preserved.',{severity:'review'});
      }
      if(f.mergeWarning)issue('merge-colour',{id,target:{panel:id}},f.mergeWarning+' 在合并图中使用相同颜色。请核对通道及显示色。',
        f.mergeWarning+' share a display colour in this merge. Check channels and display colours.',{severity:'review'});
      if(!f.filter)continue;
      // Compare the effective linear filters, not the names of presets or
      // source files. Different acquisition batches need not share a window.
      const key=JSON.stringify([f.batch,f.channel]),previous=channels.get(key);
      const values=[...f.filter.slopes,f.filter.intercept],target={panel:id,variant:0,key:'e1'};
      if(!previous){channels.set(key,{values,target,full:f.full});continue;}
      if(values.some((value,i)=>Math.abs(value-previous.values[i])>1e-9)){
        issue('channel-display',{id,target},previous.full+' 与 '+f.full+' 在画布上的调色设置不同。请核对同通道图像是否适合直接比较。',
          previous.full+' and '+f.full+' have different display adjustments. Confirm that the same-channel images are comparable.',{related:previous.target,severity:'review'});
      }
    }
  }
  function scientificChecks(manifest,add,coverage){
    const panels=manifest.panels||[],colors=new Map(),names=new Map();
    let groups=0,marks=0,checkedN=0,recordedN=0,annotations=0;
    const issue=(code,item,zh,en,extra={})=>add(code,item,zh,{english:en,severity:'warning',...extra});
    fluorescenceChecks(panels,issue);
    const normal=s=>s.trim().replace(/\s+/g,' ');
    for(const panel of panels){
      const item={id:panel.id,target:{panel:panel.id}},bound=panel.bound&&!panel.stale;
      const conflict=bound&&panel.binding?.unitProblem;
      if(conflict){
        const records=[conflict.first,conflict.row].filter(Boolean),lines=records.map(n=>n+1).join(' / ');
        issue('unit-review',item,'请核对数据记录 '+records.join(' / ')+'（绘图表第 '+lines+' 行，含表头），共 '+conflict.count+' 处。请确认重复编号、配对与缺失值。样本量未核实。',
          'Check record(s) '+records.join(' / ')+' (plotted table row(s) '+lines+', including header). '+conflict.count+' issues. Verify repeats, pairing and missing values. Counts unverified.',{cell:conflict});
      }
      if(panel.reflowPending)issue('pending-layout',item,'排版更新尚未完成，请在图形重排后再次检查。','Layout is still updating. Review again after reflow.');
      if(panel.draft)issue('data-draft',item,'数据表有未应用的修改。本次检查使用画布上已确认的数据，请先应用或撤销草稿。','The table has pending edits. This review uses committed data. Apply or discard the draft.');
      if(panel.contrastConflict)issue('contrast-conflict',item,'工程中的组序或参照记录不一致。请在原表核对比较方向后重新生成图形。','The saved group order or reference conflicts with the analysis. Verify the direction against the source and regenerate the plot.');
      else if(panel.pairMismatch)issue('pair-direction',item,'配对图横轴与记录的条件顺序不一致。请核对左、右条件和差值方向，必要时从原表重新生成。','The paired axis differs from the recorded condition order. Check both labels and the right-minus-left direction. Regenerate from the source if needed.');
      if(panel.linkChanged)issue('linked-data',item,'关联小图使用的表格内容不一致，请核对数据来源。','Linked panels have different table content. Check their sources.');
      if(panel.displacedPoints>0)issue('displaced-points',item,panel.displacedPoints+' 个样本点或配对连线有手动位移，导出前请恢复原始位置。',panel.displacedPoints+' point(s) or pair lines have manual position overrides. Restore their positions before export.');
      if(panel.fieldConflict)issue('field-calibration',item,panel.fieldConflict+' · 同一视野标定不一致。请核对图像实际宽度后再导出。',panel.fieldConflict+' · Conflicting field calibration. Verify the source width before exporting.');
      if(panel.scaleWarning)issue('scale-unavailable',item,'原图比例尺无法绘制，请检查标定和裁剪范围。','A source bar cannot be rendered. Check calibration and crop bounds.');
      if(panel.annotationRequested){
        annotations++;
        if(!panel.annotationAvailable||!panel.renderedAnnotations)issue('missing-annotation',item,'已设置统计标注，成图中未找到可见的绑定结果。请检查数据和标注位置。','Statistical annotations are enabled but no bound result is visible. Check the data and annotation placement.');
      }
      if(!bound)continue;
      if(panel.binding?.invalidP)issue('invalid-p',item,'绑定的主检验 P 值不在 0 至 1 范围内，请检查分析记录。','The recorded primary test has an invalid P value. Check the analysis record.');
      for(const group of panel.binding?.groups||[]){
        groups++;
        const match=panel.visibleGroups?.find(g=>g.name===group.name);
        const current=match?.labelTarget?{id:panel.id,target:match.labelTarget}:item;
        if(group.n!=null){
          recordedN++;
          if(group.observed!=null){
            checkedN++;
            if(group.n!==group.observed)issue('sample-size',current,'组「'+group.name+'」记录的样本量为 '+group.n+'，绑定表格中有 '+group.observed+' 个不同的实验单位。请核对。','Group “'+group.name+'” has recorded n = '+group.n+' but the bound table contains '+group.observed+' distinct units. Check the analysis.');
          }
        }
        if(!match)continue;
        const label=match.label&&normal(match.label);
        if(label){
          const sample=label.match(/^(.+?)\s*[（(]\s*n\s*[=＝]\s*(\d+)\s*[)）]$/i);
          const display=sample&&normal(sample[1])===normal(group.name)?normal(sample[1]):label;
          if(display!==normal(group.name)){
            const key=normal(group.name),prior=names.get(key);
            issue('group-label',current,'显示名称「'+label+'」与绑定组名「'+group.name+'」不同，请核对是否为有意改名。','The displayed label “'+label+'” differs from the bound group “'+group.name+'”. Confirm the rename.',{severity:'review',related:prior?.target});
          }else if(sample&&group.n!=null&&Number(sample[2])!==group.n){
            issue('sample-label',current,'「'+label+'」与绑定记录中的 n = '+group.n+' 不符，请核对图内标注。','“'+label+'” differs from the recorded n = '+group.n+'. Check the sample label.');
          }
          if(!names.has(normal(group.name)))names.set(normal(group.name),current);
        }
        if(!match.paint)continue;
        marks++;
        const prior=colors.get(group.name),target=match.paintTarget||item.target;
        if(!prior)colors.set(group.name,{paint:match.paint,target,id:panel.id});
        else if(prior.id!==panel.id&&prior.paint!==match.paint)issue('group-colour',{id:panel.id,target},'同名组「'+group.name+'」使用了 '+prior.paint+' 和 '+match.paint+'。若两处含义相同，请统一颜色。','Group “'+group.name+'” uses '+prior.paint+' and '+match.paint+'. Check whether these groups should share a colour.',{related:prior.target,severity:'review'});
      }
    }
    const cover=(check,title,status,detail,english)=>coverage.push({check,title,status,detail,english});
    if(panels.length){
      cover('分组名称与颜色','Group names and colours',marks?'partial':'unverifiable',
        '绑定分组 '+groups+' 个，其中 '+marks+' 个有明确的成图标记颜色。仅比对有绑定的分类标签和同名组，不推断组别等价。',
        groups+' bound groups, '+marks+' with identifiable marker colours. Only bound category labels and matching group names are compared. Group equivalence requires review.');
      cover('样本量与标注','Sample counts and annotations',checkedN||annotations?'partial':'unverifiable',
        '记录样本量 '+recordedN+' 组，可按独立实验单位核对 '+checkedN+' 组。检查了 '+annotations+' 张小图的统计标注显示状态。未重算检验。',
        'Recorded counts for '+recordedN+' groups. Checked '+checkedN+' against distinct independent units and annotation visibility on '+annotations+' panels. No tests were recomputed.');
    }
    const images=manifest.images||[],dpi=manifest.output?.dpi;
    let measured=0,calibrated=0,minimum=null;
    for(const image of images){
      const effective=image.dpi;
      if(!Number.isFinite(effective)||effective<=0)continue;
      measured++;minimum=Math.min(minimum??Infinity,effective);
      if(Number.isFinite(dpi)&&effective<dpi-1)issue('image-dpi',image,'该图像在成图中约为 '+Math.round(effective)+' dpi，低于目标 '+dpi+' dpi。请检查原图像素或缩小显示尺寸。','Effective resolution is about '+Math.round(effective)+' dpi against a target of '+dpi+' dpi. Check source pixels or reduce display size.',{dpi:effective,threshold:dpi,severity:'review'});
    }
    for(const image of images)if(image.widthUm>0)calibrated++;
    for(const inset of manifest.insetWarnings||[])issue('scale-unavailable',inset,'放大图的原图或比例尺不可用。请检查关联原图、标定和放大窗大小。','The linked image or scale bar is unavailable. Check the source, calibration and inset size.');
    if(images.length){
      cover('图像有效分辨率','Effective image resolution',!measured?'unverifiable':measured===images.length?'measured':'partial',
        '可测 '+measured+' / '+images.length+' 处图像'+(measured?'，最低约 '+Math.round(minimum)+' dpi':'')+'。按嵌入像素和实际输出尺寸计算，不能识别此前的插值放大。',
        measured+' of '+images.length+' images measured'+(measured?', minimum about '+Math.round(minimum)+' dpi':'')+'. Based on embedded pixels and final size. Prior resampling cannot be detected.');
      cover('比例尺与原图','Scale and source',calibrated?'partial':'unverifiable',
        calibrated+' / '+images.length+' 处图像有工程标定记录。放大图沿用原图标定。未验证仪器参数、印在图片中的标尺或图像真实性。',
        calibrated+' of '+images.length+' images have project calibration. Insets inherit source calibration. Instrument settings, flattened bars and image authenticity are not verified.');
    }
    return {groups,marks,checkedN,recordedN,annotations,images:images.length,measured,minimumDpi:minimum,calibrated};
  }
  // Fast path for straight primitives. Curves use native SVG arc length below.
  function pathSegments(d){
    if(!d||d.length>4096||/[^\s,.\d+\-eEmMlLhHvV]/.test(d))return [];
    const parts=d.match(/[mMlLhHvV]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g)||[];
    if(!parts.length||!/^m$/i.test(parts[0]))return [];
    const out=[];let x=0,y=0,cmd,i=0;
    while(i<parts.length){
      if(/^[mMlLhHvV]$/.test(parts[i]))cmd=parts[i++];
      const k=cmd.toLowerCase(),relative=cmd===k;
      const nx=k==='v'?x:(relative?x:0)+Number(parts[i++]);
      const ny=k==='h'?y:(relative?y:0)+Number(parts[i++]);
      if(!Number.isFinite(nx)||!Number.isFinite(ny))return [];
      if(k==='m')cmd=relative?'l':'L';
      else if(x!==nx||y!==ny)out.push([x,y,nx,ny]);
      x=nx;y=ny;
      if(out.length>96)return [];
    }
    return out;
  }
  function lineGeometry(node,m,scale){
    let segments=[];
    const val=k=>node[k].baseVal.value;
    if(node.localName==='path')segments=pathSegments(node.getAttribute('d'));
    // A single continuous path only. Joining across M commands would
    // invent line crossings. Keep the sampling cost bounded at final size.
    if(node.localName==='path'&&!segments.length&&typeof node.getTotalLength==='function'){
      const d=node.getAttribute('d')||'';
      if(d.length<=4096&&/[cqsta]/i.test(d)&&(d.match(/[mM]/g)||[]).length===1){
        const len=node.getTotalLength(),factor=scale*Math.max(Math.hypot(m.a,m.b),Math.hypot(m.c,m.d));
        const n=Math.ceil(len*factor/4);
        if(n>0&&n<=256){
          let a=node.getPointAtLength(0);
          for(let i=1;i<=n;i++){
            const b=node.getPointAtLength(len*i/n);
            segments.push([a.x,a.y,b.x,b.y]);a=b;
          }
        }
      }
    }
    else if(node.localName==='line')segments=[[val('x1'),val('y1'),val('x2'),val('y2')]];
    else if(node.localName==='polyline'&&node.points.numberOfItems<=97){
      for(let i=1;i<node.points.numberOfItems;i++){
        const a=node.points.getItem(i-1),b=node.points.getItem(i);
        segments.push([a.x,a.y,b.x,b.y]);
      }
    }else if(node.localName==='rect'&&!val('rx')&&!val('ry')){
      const x=val('x'),y=val('y'),r=x+val('width'),b=y+val('height');
      segments=[[x,y,r,y],[r,y,r,b],[r,b,x,b],[x,b,x,y]];
    }
    const pt=(x,y)=>[(m.a*x+m.c*y+m.e)*scale,(m.b*x+m.d*y+m.f)*scale];
    return segments.map(([x,y,u,v])=>[...pt(x,y),...pt(u,v)]);
  }
  function crossesBox([x,y,u,v],box,clip){
    // Segment length inside the glyph-line core. This excludes merely
    // touching the outer box, underlines and most adjacent leader lines.
    const dx=u-x,dy=v-y;
    let first=0,last=1;
    for(const [pos,delta,key,length,margin]of [[x,dx,'x','width',.14],[y,dy,'y','height',.23]]){
      const low=Math.max(box[key]+box[length]*margin,clip[key]);
      const high=Math.min(box[key]+box[length]*(1-margin),clip[key]+clip[length]);
      if(low>high)return false;
      if(Math.abs(delta)<1e-9){if(pos<low||pos>high)return false;continue;}
      const a=(low-pos)/delta,b=(high-pos)/delta;
      first=Math.max(first,Math.min(a,b));last=Math.min(last,Math.max(a,b));
      if(first>=last)return false;
    }
    return (last-first)*Math.hypot(dx,dy)>=Math.max(.8,Math.min(2.2,box.height*.32,box.width*.28));
  }
  function checkCollisions(items,buckets,cell,add,coverage,full){
    let comparisons=0,limited=!full,checked=0;
    const order=new Map(items.map((item,i)=>[item,i]));
    shapes:for(const item of items){
      if(!item.segments?.length&&!item.coveringAnnotation)continue;
      const b=item.box,nearby=new Set();
      const x1=Math.floor(b.x/cell),x2=Math.floor((b.x+b.width)/cell);
      const y1=Math.floor(b.y/cell),y2=Math.floor((b.y+b.height)/cell);
      if((x2-x1+1)*(y2-y1+1)>1024||![x1,x2,y1,y2].every(Number.isSafeInteger)){limited=true;continue;}
      for(let x=x1;x<=x2;x++)for(let y=y1;y<=y2;y++)for(const text of buckets.get(x+':'+y)||[])nearby.add(text);
      checked++;
      for(const text of nearby){
        comparisons+=1+(item.segments?.length||0);
        if(comparisons>180000){limited=true;break shapes;}
        if(text.rotated||text.clipped||!text.box.height||!text.box.width)continue;
        if(text.target&&sameTarget(text.target,item.target))continue;
        const drawnAfter=order.get(item)>order.get(text);
        if(!drawnAfter&&text.background)continue;
        const overlap=item.coveringAnnotation&&drawnAfter&&intersection(b,text.box)>.5*text.box.width*text.box.height;
        const crossed=item.segments?.some(segment=>crossesBox(segment,text.box,b));
        if(!overlap&&!crossed)continue;
        const annotation=!!item.target?.annotation;
        const caption=(text.text||'').slice(0,60);
        add(annotation?'annotation-overlap':'text-line-crossing',text,
          '“'+caption+'”'+(annotation?' 可能被标注遮挡。':' 可能被线条穿过。')+'请定位两处并按成图尺寸核实。',
          {english:'“'+caption+'” may be '+(annotation?'covered by an annotation.':'crossed by a line.')+' Locate both objects and review at final size.',related:item.target||null});
      }
    }
    if(checked||limited)coverage.push({check:'文字与线条、标注',title:'Text, lines and annotations',status:limited?'partial':'measured',
      detail:(limited?'部分线条未测量。':'')+'检查直线、单段路径曲线采样及前景矩形标注。虚线、复杂路径、斜排文字与图片内部需目视核对。',
      english:(limited?'Some lines unmeasured. ':'')+'Tests straight lines, sampled single-subpath curves and foreground annotation rectangles. Check dashed strokes, complex paths, rotated and raster text visually.'});
  }
  function sameTarget(a,b){
    if(!b)return false;
    if(a.annotation)return a.annotation===b.annotation;
    return a.panel===b.panel&&!!a.key&&a.key===b.key&&a.variant===b.variant;
  }
  function inspect(manifest,settings={}){
    const p=profile(settings),issues=[],items=manifest.items||[],paper=manifest.paper;let findingCount=0;
    if(!paper||!['x','y','width','height'].every(k=>Number.isFinite(paper[k]))||paper.width<=0||paper.height<=0)throw Error('缺少真实画布测量');
    const add=(code,item,message,extra={})=>{
      findingCount++;if(issues.length>=2000)return;
      const issue={id:code+':'+item.id+':'+findingCount,code,severity:'review',target:item.target||null,message,...extra};
      // Keep geometry in the measured output frame, independent of canvas zoom.
      if(item.box&&['x','y','width','height'].every(k=>Number.isFinite(item.box[k])))issue.bounds={...item.box};
      issues.push(issue);
    };
    const coverage=[],scientific=scientificChecks(manifest,add,coverage);
    const texts=[],buckets=new Map(),pairs=new Set(),cell=36;
    let pairLimit=false,comparisons=0;
    for(const item of items){
      const b=item.box;if(!b||!['x','y','width','height'].every(k=>Number.isFinite(b[k]))||b.width<0||b.height<0||!b.width&&!b.height)continue;
      if(b.x<paper.x-.6||b.y<paper.y-.6||b.x+b.width>paper.x+paper.width+.6||b.y+b.height>paper.y+paper.height+.6)add('outside-canvas',item,'内容超出最终画布，请检查是否会被裁切。',{severity:'warning'});
      if(item.kind==='text'&&item.clipped)add('text-clipped',item,'文字被内部裁切边界截断，请定位检查。',{severity:'warning'});
      if(item.kind==='text'){
        const g=p.guide;
        // Only explicit panel labels receive Nature's separate production rule.
        // A single 'a' in an axis title or a legend remains ordinary text.
        const natureLabel=g?.id?.startsWith('nature-main-')&&(item.target?.label===true||item.role==='panel-label');
        if(natureLabel){
          const size=Number.isFinite(item.sizePt)?item.sizePt.toFixed(1)+' pt':'—';
          if(!Number.isFinite(item.sizePt)||Math.abs(item.sizePt-8)>.05||!/^[a-z]$/.test(item.text?.trim())||
              (item.fontWeight!=null&&item.fontWeight!=='bold'&&!(Number(item.fontWeight)>=700))||
              (item.fontStyle!=null&&item.fontStyle!=='normal')){
            add('journal-panel-label',item,'此面板号为 '+size+'。Nature 正刊终稿主图请用 8 pt 粗体正体小写字母。',{
              english:'Panel label at '+size+'. Use 8 pt bold, upright lowercase letters for final Nature main figures.'});
          }
        }else if(p.maxTextPt&&item.sizePt>p.maxTextPt+.05)add('large-text',item,'最终字号 '+item.sizePt.toFixed(1)+' pt，超过设置上限 '+p.maxTextPt+' pt。',{english:'Final text size '+item.sizePt.toFixed(1)+' pt exceeds the '+p.maxTextPt+' pt limit.',sizePt:item.sizePt,thresholdPt:p.maxTextPt});
        if(g?.fonts&&item.family&&!g.fonts.some(f=>f.toLowerCase()===item.family.toLowerCase()))
          add('journal-font',item,'声明字体为 '+item.family+'，请核对指南列出的 '+g.fonts.join(' / ')+'。',{english:'Declared font '+item.family+'. Check against '+g.fonts.join(' / ')+'.'});
        if(!natureLabel&&g&&((item.sizePt>=p.minTextPt-.05&&item.sizePt<g.minText-.05)||(!(item.sizePt>p.maxTextPt+.05&&p.maxTextPt)&&item.sizePt>g.maxText+.05)))
          add('journal-text',item,'字号不在所选指南范围，请复核。',{english:'Text size is outside the selected guidance.'});
        if(!natureLabel&&Number.isFinite(item.sizePt)&&item.sizePt<p.minTextPt-.05)add('small-text',item,`最终字号 ${item.sizePt.toFixed(1)} pt，小于当前阈值 ${p.minTextPt} pt。`,{sizePt:item.sizePt,thresholdPt:p.minTextPt});
        // Contrast is evaluated only on a measured, opaque uniform background.
        if(item.background&&item.opaque){const ratio=contrast(item.color,item.background);if(ratio!==null&&ratio<p.minContrast)add('text-contrast',item,`文字与已确认背景的对比度 ${ratio.toFixed(2)}，低于 ${p.minContrast}。`,{contrast:ratio,threshold:p.minContrast});}
        const startX=Math.floor(b.x/cell),endX=Math.floor((b.x+b.width)/cell),startY=Math.floor(b.y/cell),endY=Math.floor((b.y+b.height)/cell),neighbours=new Set();
        // Pathological huge boxes are not inserted into millions of cells.
        if(!pairLimit&&[startX,endX,startY,endY].every(Number.isSafeInteger)&&(endX-startX+1)*(endY-startY+1)<=1024){
          for(let x=startX;x<=endX;x++)for(let y=startY;y<=endY;y++)for(const old of buckets.get(x+':'+y)||[])neighbours.add(old);
          for(const old of neighbours){if(++comparisons>100000){pairLimit=true;break;}if(item.target&&old.target&&JSON.stringify(item.target)===JSON.stringify(old.target))continue;const area=intersection(b,old.box),minArea=Math.min(b.width*b.height,old.box.width*old.box.height);if(area>1&&area/minArea>.15){const id=[item.id,old.id].sort().join('|');if(!pairs.has(id)){pairs.add(id);add('text-overlap',item,'两段文字的外接框相交，请定位检查；斜排文字可能只是外接框相交。',{related:old.target,otherText:old.text});}}}
          if(!pairLimit)for(let x=startX;x<=endX;x++)for(let y=startY;y<=endY;y++){const key=x+':'+y;if(!buckets.has(key))buckets.set(key,[]);buckets.get(key).push(item);}
        }else if(!pairLimit)pairLimit=true;
        const notation=suggestNotation(item.text||'',item.plain!==false);
        if(notation.codes.length)add('notation',item,`“${(item.text||'').slice(0,60)}” 建议写作 “${notation.text.slice(0,60)}”。`,{text:item.text,suggestion:notation.text,rules:notation.codes,plain:item.plain!==false});
        texts.push(item);
      }else if(item.kind==='line'&&item.strokePt>=p.minLinePt-.005&&item.strokePt<p.guide?.minLine-.005){
        add('journal-line',item,'线宽低于指南的 '+p.guide.minLine+' pt。',{english:'Line is thinner than the recommended '+p.guide.minLine+' pt.'});
      }else if(item.kind==='line'&&Number.isFinite(item.strokePt)&&item.strokePt>0&&item.strokePt<p.minLinePt-.005)add('thin-line',item,`最终线宽 ${item.strokePt.toFixed(2)} pt，小于当前阈值 ${p.minLinePt} pt。`,{strokePt:item.strokePt,thresholdPt:p.minLinePt});
    }
    checkCollisions(items,buckets,cell,add,coverage,!pairLimit&&!manifest.lineLimit);
    if(!texts.length||items.some(i=>i.kind==='image'))coverage.push({check:'图片及轮廓文字',title:'Raster or outlined labels',status:'unverifiable',
      detail:'无法核实图片内部或已转轮廓的文字是否遮挡或穿线。请在成品上放大查看。',english:'Cannot evaluate text collisions inside bitmaps or glyph outlines. Enlarge the final file for review.'});
    const families=new Map();for(const item of texts)if(item.family)families.set(item.family.toLowerCase(),item.family);
    if(families.size>1)add('mixed-fonts',{id:'figure',target:null},'可见文字使用了多种字体：'+[...families.values()].join('、')+'。',{families:[...families.values()]});
    const painted=new Map();for(const item of items)if(item.kind!=='text')for(const c of item.paints||[])if(c&&!painted.has(c))painted.set(c,item);
    const vision=colorConflicts(painted.keys()),byVision=new Map();for(const c of vision.conflicts){if(!byVision.has(c.vision))byVision.set(c.vision,[]);byVision.get(c.vision).push(c);}
    const visionNames={protan:'红色盲',deutan:'绿色盲',tritan:'蓝色盲',grayscale:'灰度'};
    for(const [name,hits]of byVision)add('color-merge',painted.get(hits[0].first),`${visionNames[name]}视觉下有 ${hits.length} 对颜色难以区分：${hits.slice(0,4).map(c=>c.first+' / '+c.second).join('，')}。若颜色承担分组含义，请增加形状、线型或直接标注。`,{vision:name,conflicts:hits.slice(0,20),count:hits.length});
    coverage.unshift({check:'最终尺寸、可测文字和线条',status:'measured',detail:`${items.length} 个可测对象；${texts.length} 段文字。`},{check:'文字相交',status:pairLimit?'partial':'measured',detail:pairLimit?'达到空间比较上限；结果不代表完整检查。':'外接框筛查，需人工确认。'},{check:'文字与背景对比',status:items.some(i=>i.kind==='text'&&i.background&&i.opaque)?'partial':'unverifiable',detail:'只检查已测得的均匀不透明背景；图片、渐变及复杂遮挡不作推断。'},{check:'色觉与灰度区分',status:!painted.size?'unverifiable':vision.complete?'measured':'partial',detail:vision.complete?'按声明颜色模拟；不判断颜色是否承担分组含义，也不含图片与渐变。':'颜色较多，按连续色标处理，未逐对比较。'});
    for(const panel of manifest.panels||[]){const a=panel.analysis;coverage.push({panel:panel.id,check:'统计与数据设计',status:panel.bound?'recorded':'unverifiable',detail:panel.bound?'存在结构化数据与分析记录；本预检不重新验证模型假设或证明统计正确。':'缺少可核对的结构化数据绑定，无法从图像确认独立性、配对、重复类型或误差含义。'});if(panel.stale)add('stale-statistics',{id:panel.id,target:{panel:panel.id}},'当前统计记录已过期，请按当前数据重新核对或计算。',{severity:'warning'});if(panel.bound&&a?.primary_estimand?.ci95){const ci=a.primary_estimand.ci95;if(!Array.isArray(ci)||ci.length!==2||!ci.every(Number.isFinite)||ci[0]>ci[1])add('invalid-interval',{id:panel.id,target:{panel:panel.id}},'绑定的置信区间无效；请返回数据分析核查。',{severity:'warning'});}}
    if(findingCount>issues.length)coverage.push({check:'报告容量',status:'partial',detail:`已检测 ${findingCount} 项，保留前 2000 项；请分批修正后重新检查。`});
    if(manifest.unmeasured)coverage.push({check:'无法测量的对象',status:'partial',detail:`${manifest.unmeasured} 个对象无法获得可靠几何，不作为通过项目。`});
    if(manifest.unverifiedClips)coverage.push({check:'复杂裁切',status:'partial',detail:`${manifest.unverifiedClips} 个对象的复杂裁切无法可靠核实；保留原始外接框供人工检查。`});
    return {schema:VERSION,profile:p,paper,issues,coverage,scientific,output:manifest.output,images:manifest.images,summary:{objects:items.length,texts:texts.length,issues:findingCount,reportedIssues:issues.length,overlapComplete:!pairLimit},limitations:['文字相交为外接框筛查，不是逐像素遮挡认证。','不从文字或图片猜测样本单位、误差棒含义、标定或统计模型。','检查结果对应本次快照；编辑或改变导出尺寸后需要重新检查。']};
  }
  function rgb(value){const match=/^rgba?\(\s*(\d+)\s*[, ]\s*(\d+)\s*[, ]\s*(\d+)(?:\s*[,/]\s*([\d.]+))?\s*\)$/.exec(value||'');return match&&(!match[4]||+match[4]===1)?'#'+match.slice(1,4).map(n=>Math.min(255,+n).toString(16).padStart(2,'0')).join(''):null;}
  async function measure(svg,{signal,panels=[],readImage,validateGroups,output,yieldTask=()=>new Promise(r=>setTimeout(r,0))}={}){
    const doc=svg.ownerDocument,view=doc.defaultView,rootMatrix=svg.getScreenCTM();if(!rootMatrix)throw Error('画布尚未渲染');
    const inv=rootMatrix.inverse(),vb=svg.viewBox.baseVal,scale=svg.width.baseVal.value/Math.max(1e-12,vb.width)*72/96,items=[],styles=new WeakMap(),matrices=new WeakMap(),byId=new Map([...svg.querySelectorAll('[id]')].map(n=>[n.id,n]));let unmeasured=0,unverifiedClips=0,segmentBudget=35000,skippedPaths=false;
    const styleOf=node=>{if(!styles.has(node))styles.set(node,view.getComputedStyle(node));return styles.get(node);},matrixOf=node=>{if(!matrices.has(node))matrices.set(node,inv.multiply(node.getScreenCTM()));return matrices.get(node);};
    const transformedBox=(b,m)=>{const points=[[b.x,b.y],[b.x+b.width,b.y],[b.x,b.y+b.height],[b.x+b.width,b.y+b.height]].map(([x,y])=>({x:m.a*x+m.c*y+m.e,y:m.b*x+m.d*y+m.f})),xs=points.map(p=>p.x),ys=points.map(p=>p.y);return {x:Math.min(...xs)*scale,y:Math.min(...ys)*scale,width:(Math.max(...xs)-Math.min(...xs))*scale,height:(Math.max(...ys)-Math.min(...ys))*scale};};
    const boxOf=node=>transformedBox(node.getBBox(),matrixOf(node));
    function clipping(node,box){let result={...box},unknown=false,excluded=false;for(let ancestor=node;ancestor&&ancestor!==svg;ancestor=ancestor.parentElement){
      const value=ancestor.getAttribute('clip-path')||styleOf(ancestor).clipPath;if(!value||value==='none')continue;
      const id=/url\(\s*["']?[^"'()]*#([^"'()#]+)["']?\s*\)/.exec(value)?.[1],clip=byId.get(id),rect=clip?.children.length===1&&clip.firstElementChild;
      if(!rect||rect.localName!=='rect'||clip.getAttribute('clipPathUnits')==='objectBoundingBox'||Number(rect.getAttribute('rx')||0)>0||Number(rect.getAttribute('ry')||0)>0){unknown=true;continue;}
      let m=matrixOf(ancestor);for(const part of [clip,rect]){const transform=part.transform?.baseVal?.consolidate()?.matrix;if(transform)m=m.multiply(transform);}if(Math.abs(m.b)>1e-8||Math.abs(m.c)>1e-8){unknown=true;continue;}
      const bounds=transformedBox(rect.getBBox(),m),x=Math.max(result.x,bounds.x),y=Math.max(result.y,bounds.y),right=Math.min(result.x+result.width,bounds.x+bounds.width),bottom=Math.min(result.y+result.height,bounds.y+bounds.height);if(right<x||bottom<y)excluded=true;result={x,y,width:Math.max(0,right-x),height:Math.max(0,bottom-y)};
    }if(unknown)unverifiedClips++;return {box:result,excluded:excluded||unknown,clipped:result.width<box.width-.05||result.height<box.height-.05};}
    // Only labelled chart artists with validated category metadata can
    // participate. Imported artwork and legend swatches alone are ambiguous.
    const roles=new WeakMap(),panelInfo=new Map(panels.map(panel=>[panel.id,{...panel,renderedAnnotations:0,visibleGroups:[]}]));
    const images=[],insetWarnings=[];
    for(const frame of svg.querySelectorAll('svg[data-panel]')){
      const panel=panelInfo.get(frame.getAttribute('data-panel'));
      if(!panel)continue;
      panel.scaleWarning=frame.hasAttribute('data-scale-warning');
      if(panel.pairOrder){
        const axis=frame.querySelector('g[id$="axes_1"]');
        const ticks=[...axis?.querySelectorAll('g[id*="xtick_"]')||[]];
        const clean=text=>String(text).replace(/\s+/g,'');
        // Resolve both ticks of the known categorical axis, including wrapped labels.
        if(ticks.length===2)panel.pairMismatch=ticks.some((tick,i)=>
          clean([...tick.querySelectorAll('text')].filter(n=>styleOf(n).display!=='none'&&styleOf(n).visibility!=='hidden').map(n=>n.textContent).join(''))!==clean(panel.pairOrder[i]));
        delete panel.pairOrder;
      }
      if(!validateGroups||!panel.binding?.groups?.length)continue;
      const names=panel.binding.groups.map(g=>g.name);
      const matches=[];
      for(const meta of frame.querySelectorAll('metadata[id$="studio-category-groups"]')){
        if(!validateGroups(meta.textContent))continue;
        for(const axis of JSON.parse(meta.textContent).axes)if(axis.groups.length===names.length&&axis.groups.every((g,i)=>g.label===names[i]))matches.push(axis);
      }
      if(matches.length!==1)continue;
      for(const g of matches[0].groups){
        const shown={name:g.label};
        panel.visibleGroups.push(shown);
        for(const member of g.members){
          const node=byId.get(member);
          if(node&&frame.contains(node)){
            if(/-label$/.test(member))roles.set(node,{shown,type:'label'});
            if(/-(?:points|bar)$|(?:^|-)studio-bar-\d+$/.test(member))roles.set(node,{shown,type:'mark'});
          }
        }
      }
    }
    for(const el of svg.querySelectorAll('[data-inset-unavailable],[data-inset-scale-unavailable]')){
      const annotation=el.closest('[data-annotation]')?.getAttribute('data-annotation');
      if(annotation)insetWarnings.push({id:annotation,target:{annotation}});
    }
    function recordArtist(node,target,style,text,box,m,opacity){
      if(!box.width||!box.height)return;
      if(node.localName==='image'){
        const info={id:'image-'+images.length,target};
        try{
          const source=readImage?.(node,target);
          if(source){
            info.dpi=effectiveDpi(m,scale,source.sx,source.sy);
            if(Number.isFinite(source.widthUm)&&source.widthUm>0)info.widthUm=source.widthUm;
            if(source.source)info.source=source.source;
          }
        }catch{/* Unknown pixels are reported as unmeasured. */}
        images.push(info);
      }
      if(text&&target?.panel&&panelInfo.has(target.panel)&&node.hasAttribute('data-stat-result'))panelInfo.get(target.panel).renderedAnnotations++;
      if(!target?.panel||!panelInfo.get(target.panel)?.visibleGroups.length)return;
      for(let element=node;element&&element!==svg;element=element.parentElement){
        const role=roles.get(element);
        if(!role)continue;
        const {shown,type}=role;
        if(type==='label'&&text){
          shown.label=((shown.label||'')+' '+node.textContent.trim()).trim().slice(0,250);
          shown.labelTarget=target;
        }else if(type==='mark'&&!text){
          const fill=Number(style.fillOpacity)*opacity>.01&&rgb(style.fill);
          if(!fill||shown.multiple||shown.paint&&shown.paint!==fill){
            shown.multiple=true;delete shown.paint;
          }else{shown.paint=fill;shown.paintTarget=target;}
        }
        break;
      }
    }
    const nodes=[...svg.querySelectorAll('text,path,line,polyline,polygon,rect,circle,ellipse,image,use')];
    for(let i=0;i<nodes.length;i++){
      if(i%120===0){if(signal?.aborted)throw Object.assign(Error('检查已取消'),{name:'AbortError'});await yieldTask();}
      const node=nodes[i];if(node.closest('defs,clipPath,mask,[data-editor-guides],[data-grid-resize-guides]'))continue;
      const style=styleOf(node);let opacity=1,hidden=false;for(let parent=node;parent&&parent!==svg.parentElement;parent=parent.parentElement){const s=styleOf(parent);opacity*=Number(s.opacity);if(s.display==='none'||s.visibility==='hidden'||s.visibility==='collapse'){hidden=true;break;}}if(hidden||opacity<.01)continue;
      const transparent=value=>/^rgba\([^)]*[,/]\s*0(?:\.0+)?\s*\)$/.test(value),text=node.localName==='text',stroked=style.stroke!=='none'&&!transparent(style.stroke)&&Number(style.strokeOpacity)>=.01,filled=style.fill!=='none'&&!transparent(style.fill)&&Number(style.fillOpacity)>=.01;if(text&&(!node.textContent.trim()||!filled&&!stroked))continue;if(!text&&!stroked&&!filled&&!['image','use'].includes(node.localName))continue;
      try{const rawBox=boxOf(node),clipped=clipping(node,rawBox),box=text&&clipped.clipped?rawBox:clipped.box,m=matrixOf(node),factor=Math.hypot(m.c,m.d)*scale,pan=node.closest('svg[data-panel]'),label=node.closest('[data-panel-label]'),annotation=node.closest('[data-annotation]'),key=node.getAttribute('data-key'),target=pan&&key?{panel:pan.getAttribute('data-panel'),variant:+pan.getAttribute('data-variant'),key}:label?{panel:label.getAttribute('data-panel-label'),label:true}:annotation?{annotation:annotation.getAttribute('data-annotation')}:pan?{panel:pan.getAttribute('data-panel')}:null;
        recordArtist(node,target,style,text,box,m,opacity);
        let background=null;
        // Only a containing, opaque, unfiltered, axis-aligned rectangle behind
        // the text can establish its actual background. No assumed white canvas.
        if(text){let previous=node.previousElementSibling;for(let count=0;previous&&count++<12;previous=previous.previousElementSibling){if(['metadata','title','desc','defs'].includes(previous.localName))continue;const previousStyle=view.getComputedStyle(previous);if(previousStyle.display==='none'||previousStyle.visibility==='hidden'||Number(previousStyle.opacity)===0)continue;if(previous.localName!=='rect')break;const bs=view.getComputedStyle(previous),bm=inv.multiply(previous.getScreenCTM()),bb=boxOf(previous);if(Math.abs(bm.b)>1e-6||Math.abs(bm.c)>1e-6||previous.hasAttribute('filter')||bs.filter!=='none'||bs.clipPath!=='none'||Number(previous.getAttribute('rx')||0)>0||Number(previous.getAttribute('ry')||0)>0||Number(bs.opacity)!==1||Number(bs.fillOpacity)!==1)continue;if(bb.x<=box.x&&bb.y<=box.y&&bb.x+bb.width>=box.x+box.width&&bb.y+bb.height>=box.y+box.height){background=rgb(bs.fill);break;}}}
        const geometry={};
        if(text){
          geometry.rotated=Math.abs(m.a*m.b)+Math.abs(m.c*m.d)>1e-7;
          if(label)Object.assign(geometry,{role:'panel-label',fontWeight:style.fontWeight,fontStyle:style.fontStyle});
        }
        else if(!clipped.excluded&&opacity>.4){
          if(stroked&&Number(style.strokeOpacity)*opacity>.4&&style.strokeDasharray==='none'&&parseFloat(style.strokeWidth)>0&&segmentBudget>0){
            const segments=lineGeometry(node,m,scale);
            if(segments.length){geometry.segments=segments;segmentBudget-=segments.length;}
            else if(node.localName==='path')skippedPaths=true;
          }
          if(annotation&&node.localName==='rect'&&filled&&Number(style.fillOpacity)*opacity>.7&&
             Math.abs(m.b)+Math.abs(m.c)<1e-6)geometry.coveringAnnotation=true;
        }
        items.push({id:'object-'+i,kind:text?'text':stroked?'line':'graphic',target,box,...geometry,paints:text?[]:[filled&&node.localName!=='line'?rgb(style.fill):null,stroked?rgb(style.stroke):null].filter(Boolean),...(text?{text:node.textContent.slice(0,500),plain:plainText(node),family:style.fontFamily.split(',')[0].trim().replace(/^["']|["']$/g,''),sizePt:parseFloat(style.fontSize)*factor,color:rgb(style.fill),background,opaque:opacity===1&&Number(style.fillOpacity)===1,clipped:clipped.clipped}:stroked?{strokePt:parseFloat(style.strokeWidth)*(style.vectorEffect==='non-scaling-stroke'?72/96:factor)}:{})});
      }catch{unmeasured++;}
    }
    return {paper:{x:vb.x*scale,y:vb.y*scale,width:vb.width*scale,height:vb.height*scale},items,panels:[...panelInfo.values()],images,insetWarnings,output,unmeasured,lineLimit:skippedPaths||segmentBudget<=0,unverifiedClips};
  }
  return {VERSION,PROFILES,VISION,profile,pathSegments,crossesBox,bindingSummary,unitAudit,sampleReview,effectiveDpi,inspect,measure,contrast,lab,deltaE,colorConflicts,suggestNotation,scriptRuns,plainText};
});
