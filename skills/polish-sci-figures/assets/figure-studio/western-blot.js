/* Local WB composition. Acquisition bytes remain immutable; row crops are
 * display derivatives, never densitometry data or generated band content. */
'use strict';
const StudioWesternBlot=(()=>{
  const SCHEMA='figure-studio-western-blot/1',MAX_SOURCES=16,MAX_ROWS=16;
  const finite=Number.isFinite;
  function snapshot(m){return {...m,sources:m.sources.map(({href,...s})=>({...JSON.parse(JSON.stringify(s)),href})),rows:m.rows.map(({output,...r})=>({...JSON.parse(JSON.stringify(r)),output})),lanes:[...m.lanes],conditions:m.conditions.map(c=>({...c,values:[...c.values]})),marker:{...m.marker,anchors:m.marker.anchors.map(a=>({...a}))},groups:m.groups?.map(g=>({...g})),layout:m.layout?{...m.layout}:undefined};}
  const escape=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
  function check(ok,message){if(!ok)throw Error(message);}
  function text(x){return typeof x==='string'&&x.length<=200&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(x);}
  const checked=new Map(),hashes=new Map();function remember(cache,href,value){cache.set(href,value);let size=0;for(const h of cache.keys())size+=h.length;while(size>32000000||cache.size>64){const h=cache.keys().next().value;size-=h.length;cache.delete(h);}}
  function raster(href){if(checked.has(href))return href;check(typeof href==='string'&&href.length<=28000000&&/^data:image\/(png|jpeg|webp);base64,[a-zA-Z0-9+/]+=*$/.test(href),'需要嵌入的 PNG、JPEG 或 WebP 显示图 / Embedded raster required');remember(checked,href,true);return href;}
  async function hash(href){raster(href);if(hashes.has(href))return hashes.get(href);const raw=atob(href.slice(href.indexOf(',')+1)),bytes=new Uint8Array(raw.length);for(let start=0;start<raw.length;start+=262144){for(let i=start;i<Math.min(raw.length,start+262144);i++)bytes[i]=raw.charCodeAt(i);if(start)await new Promise(r=>setTimeout(r,0));}const digest=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');remember(hashes,href,digest);return digest;}
  async function blob(href){raster(href);const raw=atob(href.slice(href.indexOf(',')+1)),bytes=new Uint8Array(raw.length);for(let start=0;start<raw.length;start+=262144){for(let i=start;i<Math.min(raw.length,start+262144);i++)bytes[i]=raw.charCodeAt(i);if(start)await new Promise(r=>setTimeout(r,0));}return new Blob([bytes],{type:href.slice(5,href.indexOf(';'))});}
  function empty(){return {schema:SCHEMA,sources:[],rows:[],lanes:[''],conditions:[],layout:{font:'Arial',fontSize:14,rowGap:14},marker:{name:'',anchors:[]},displayOnly:true,quantitativeUse:false};}
  function corners(row,source){
    check(['cx','cy','width','height','angle'].every(k=>finite(row[k]))&&row.width>=2&&row.height>=2&&row.width<=32767&&row.height<=32767&&Math.abs(row.angle)<=45,'裁切范围或角度无效 / Invalid crop or angle');
    const a=row.angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
    const points=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,y])=>({x:row.cx+x*row.width/2*c-y*row.height/2*s,y:row.cy+x*row.width/2*s+y*row.height/2*c}));
    check(points.every(p=>p.x>=0&&p.y>=0&&p.x<=source.width&&p.y<=source.height),'旋转后的四角必须在原图内，请缩小裁切范围 / Rotated crop must stay inside the source');return points;
  }
  function segmentCorners(row,source,index){const points=corners(row,source),lane=source.lanes[index],rad=row.angle*Math.PI/180,c=Math.cos(rad),s=Math.sin(rad),left=(lane.left-row.cx)/c+row.width/2,right=(lane.right-row.cx)/c+row.width/2;check(left>=-1e-7&&right<=row.width+1e-7,'所选泳道超出当前行裁切范围 / A selected lane is outside this row crop');return [{x:points[0].x+left*c,y:points[0].y+left*s},{x:points[0].x+right*c,y:points[0].y+right*s},{x:points[3].x+right*c,y:points[3].y+right*s},{x:points[3].x+left*c,y:points[3].y+left*s}];}
  function validate(m,{rendered=false}={}){
    if(m?.laneApproval!=null)check(typeof m.laneApproval==='string'&&m.laneApproval.length<=500000,'泳道复核记录无效 / Invalid lane review');
    check(m?.schema===SCHEMA&&m.displayOnly===true&&m.quantitativeUse===false,'WB 记录无效 / Invalid WB record');
    check(Array.isArray(m.sources)&&m.sources.length<=MAX_SOURCES&&Array.isArray(m.rows)&&m.rows.length<=MAX_ROWS,'最多 16 张来源和 16 条带行 / Limit: 16 sources and rows');
    const ids=new Set();let size=0;
    for(const s of m.sources){check(text(s.id)&&s.id&&!ids.has(s.id)&&text(s.name)&&text(s.exposure)&&text(s.sampleSet),'来源记录无效 / Invalid source');ids.add(s.id);raster(s.href);size+=s.href.length;check(size<=100000000,'WB 原图合计超过本机工作流上限 / WB source limit exceeded');check(Number.isInteger(s.width)&&Number.isInteger(s.height)&&s.width>0&&s.height>0&&s.width*s.height<=32000000&&/^[a-f0-9]{64}$/.test(s.sha256),'来源尺寸或哈希无效 / Invalid source dimensions or hash');}
    for(const s of m.sources){if(s.display)check(finite(s.display.exposureEv)&&Math.abs(s.display.exposureEv)<=2&&finite(s.display.contrast)&&s.display.contrast>=.5&&s.display.contrast<=1.5,'全源图显示参数无效 / Invalid source-wide display parameters');if(s.lanes)check(Array.isArray(s.lanes)&&s.lanes.length>=1&&s.lanes.length<=24&&s.lanes.every((l,i)=>text(l.name)&&finite(l.left)&&finite(l.right)&&l.left>=0&&l.right<=s.width&&l.right-l.left>=2&&(!i||l.left>=s.lanes[i-1].right)),'泳道边界无效或重叠 / Invalid or overlapping lane bounds');}
    const rows=new Set();for(const r of m.rows){const s=m.sources.find(x=>x.id===r.sourceId);check(s&&text(r.id)&&r.id&&!rows.has(r.id)&&text(r.protein)&&text(r.mass),'条带行记录无效 / Invalid row');rows.add(r.id);corners(r,s);if(r.laneOrder)check(s.lanes&&Array.isArray(r.laneOrder)&&r.laneOrder.length>=1&&r.laneOrder.length<=24&&new Set(r.laneOrder).size===r.laneOrder.length&&r.laneOrder.every(i=>Number.isInteger(i)&&i>=0&&i<s.lanes.length),'泳道顺序不得重复且须来自同一源图 / Lane order must be unique and from one source');if(r.displayScale!==undefined)check(finite(r.displayScale)&&r.displayScale>=.25&&r.displayScale<=1,'图片显示比例为 25–100% / Display scale: 25–100%');if(rendered){validateOutput(r.output,s,corners(r,s));raster(r.output?.href);check(/^[a-f0-9]{64}$/.test(r.output?.sha256)&&Number.isInteger(r.output.width)&&Number.isInteger(r.output.height)&&r.output.width>0&&r.output.height>0,'条带输出无效 / Invalid row output');if(r.laneOrder){check(r.output.segments?.length===r.laneOrder.length,'泳道映射数量不匹配 / Lane mapping count mismatch');r.output.segments.forEach((segment,i)=>{check(segment.sourceLane===r.laneOrder[i],'泳道原始顺序记录不匹配 / Original lane order mismatch');validateOutput(segment,s,segmentCorners(r,s,segment.sourceLane));raster(segment.href);check(/^[a-f0-9]{64}$/.test(segment.sha256),'泳道输出记录无效 / Invalid lane output');});}else check(!r.output.segments,'未声明的泳道拼接 / Undeclared lane splicing');}}
    check(Array.isArray(m.lanes)&&m.lanes.length>=1&&m.lanes.length<=24&&m.lanes.every(text),'泳道标签最多 24 列 / Limit: 24 lane labels');
    check(Array.isArray(m.conditions)&&m.conditions.length<=8&&m.conditions.every(r=>text(r.name)&&Array.isArray(r.values)&&r.values.length===m.lanes.length&&r.values.every(text)),'条件行须与泳道列数一致 / Conditions must match lane count');
    check(text(m.marker?.name)&&Array.isArray(m.marker?.anchors)&&m.marker.anchors.length<=32,'Marker 记录无效 / Invalid marker');
    for(const a of m.marker.anchors){const s=m.sources.find(x=>x.id===a.sourceId);check(s&&finite(a.x)&&finite(a.y)&&a.x>=0&&a.y>=0&&a.x<=s.width&&a.y<=s.height&&finite(a.kDa)&&a.kDa>0&&a.kDa<=1000,'Marker 坐标或 kDa 无效 / Invalid marker anchor');}
    for(const r of m.rows)if(r.massEstimate){const e=r.massEstimate,estimate=estimateMass(e.anchors,e.y),rad=r.angle*Math.PI/180,dx=e.x-r.cx,dy=e.y-r.cy;check(e.method==='piecewise-linear-log10-kDa-vs-source-y'&&e.sourceId===r.sourceId&&finite(e.x)&&Math.abs(r.angle)<=.5&&Math.abs(dx*Math.cos(rad)+dy*Math.sin(rad))<=r.width/2+1e-6&&Math.abs(-dx*Math.sin(rad)+dy*Math.cos(rad))<=r.height/2+1e-6&&Math.abs(e.kDa-estimate)<1e-8*Math.max(1,estimate),'分子质量估计记录无效或目标已离开选区 / Invalid mass estimate or target outside crop');}
    if(m.groups)check(Array.isArray(m.groups)&&m.groups.length<=8&&m.groups.every(g=>text(g.label)&&Number.isInteger(g.start)&&Number.isInteger(g.end)&&g.start>=0&&g.end>=g.start&&g.end<m.lanes.length),'分组括号范围无效 / Invalid group bracket range');if(m.layout)check(['Arial','Times New Roman','Helvetica','Calibri'].includes(m.layout.font)&&finite(m.layout.fontSize)&&m.layout.fontSize>=8&&m.layout.fontSize<=24&&finite(m.layout.rowGap)&&m.layout.rowGap>=4&&m.layout.rowGap<=80,'字体或间距无效 / Invalid font or spacing');return true;
  }
  function validateOutput(output,source,points){
    const a=output?.audit;check(output?.href?.startsWith('data:image/png;base64,')&&a?.schema==='figure-studio-image-rectification/1'&&a.nonGenerative===true&&a.displayOnly===true&&a.quantitativeUse===false&&a.preview===false&&a.sourceSha256===source.sha256&&a.sourceWidth===source.width&&a.sourceHeight===source.height&&a.outputWidth===output.width&&a.outputHeight===output.height&&Array.isArray(a.corners)&&a.corners.length===4&&points?.length===4&&a.corners.every((p,i)=>finite(p.x)&&finite(p.y)&&Math.abs(p.x-points[i].x)<1e-6&&Math.abs(p.y-points[i].y)<1e-6),'WB 几何记录与原图不匹配 / WB geometry provenance mismatch');
    check(a.outputSha256===(output.geometryOutputSha256||output.sha256),'WB 输出记录不匹配 / WB output provenance mismatch');if(output.sourceWideDisplay)check(source.display&&output.sourceWideDisplay.exposureEv===source.display.exposureEv&&output.sourceWideDisplay.contrast===source.display.contrast,'WB 行显示参数与全源图不一致 / Inconsistent source-wide display');
    const H=StudioImageRectify.homography(points,output.width,output.height);check(Array.isArray(a.H)&&a.H.length===9&&a.H.every((v,i)=>finite(v)&&Math.abs(v-H[i])<=1e-8*Math.max(1,Math.abs(H[i]))),'WB 重采样变换不匹配 / WB resampling transform mismatch');
  }
  async function verify(m){validate(m,{rendered:true});for(const s of m.sources)check(await hash(s.href)===s.sha256,'WB 原图校验失败 / WB source checksum mismatch');for(const r of m.rows){check(await hash(r.output.href)===r.output.sha256,'WB 条带校验失败 / WB output checksum mismatch');for(const segment of r.output.segments||[])check(await hash(segment.href)===segment.sha256,'WB 泳道校验失败 / WB lane checksum mismatch');}return true;}
  async function addSource(m,href,name,dimensions,extra={}){raster(href);check(m.sources.length<MAX_SOURCES,'最多导入 16 张来源 / Limit: 16 sources');const mime=href.slice(5,href.indexOf(';')),header=atob(href.slice(href.indexOf(',')+1,href.indexOf(',')+49)),bits=mime==='image/png'?header.charCodeAt(24):8,s={id:'s'+Date.now().toString(36)+'-'+m.sources.length,href,name:name.slice(0,200),exposure:'',sampleSet:'',width:dimensions.width,height:dimensions.height,sha256:await hash(href),metadata:{mime,encodedBitsPerSample:bits,displayBitsPerSample:8,acquisitionMetadata:'not inferred'},...extra};const duplicate=m.sources.find(v=>v.sha256===s.sha256);if(duplicate)s.duplicateOf=duplicate.id;validate({...m,sources:[...m.sources,s]});m.sources.push(s);return s;}
  function validateDraft(draft){check(draft&&Number.isInteger(draft.version)&&draft.version>=0&&/^panel-\d+$/.test(draft.panelId),'WB 草稿记录无效 / Invalid WB draft');const m=draft.model;validate({...m,rows:[],conditions:[],lanes:[''],groups:undefined,layout:undefined});check(Array.isArray(m.rows)&&m.rows.length<=MAX_ROWS&&m.rows.every(r=>text(r.id)&&text(r.protein)&&text(r.mass)&&m.sources.some(s=>s.id===r.sourceId)&&['cx','cy','width','height','angle'].every(k=>finite(r[k]))),'WB 草稿条带无效 / Invalid WB draft rows');check(!draft.ui||['lanes','conditions','marker'].every(k=>typeof draft.ui[k]==='string'&&draft.ui[k].length<=10000),'WB 草稿字段过长 / WB draft field limit');return true;}
  async function verifyDraft(draft){validateDraft(draft);for(const s of draft.model.sources)check(await hash(s.href)===s.sha256,'WB 草稿原图校验失败 / WB draft source checksum mismatch');return true;}
  function addRow(m,sourceId,box){check(m.rows.length<MAX_ROWS,'最多 16 行 / Limit: 16 rows');const r={id:'r'+Date.now().toString(36)+'-'+m.rows.length,sourceId,protein:'',mass:'',angle:0,...box};corners(r,m.sources.find(x=>x.id===sourceId));m.rows.push(r);return r;}
  // Read the source map independently for each membrane. Matching column
  // counts alone cannot verify a permuted lane or a sample-specific condition.
  function laneReview(m){
    const issues=[],rows=[],hasTitles=m.lanes.some(name=>name.trim()),hasConditions=m.conditions.length>0||!!m.groups?.length;
    const signature=JSON.stringify([m.lanes,m.conditions.map(c=>[c.name,c.values]),(m.groups||[]).map(g=>[g.label,g.start,g.end]),
      m.rows.map(r=>[r.id,r.sourceId,r.protein,r.laneOrder||[],r.cx,r.cy,r.width,r.height,r.angle,r.displayScale??1]),
      m.sources.filter(s=>m.rows.some(r=>r.sourceId===s.id)).map(s=>[s.id,s.sha256,s.sampleSet,s.exposure,s.lanes?.map(l=>[l.left,l.right,l.name])])]);
    for(const r of m.rows){
      const source=m.sources.find(s=>s.id===r.sourceId);
      if(!source?.lanes?.length)continue;
      const order=r.laneOrder||source.lanes.map((_,i)=>i),cells=[];
      const changed=order.length!==source.lanes.length||order.some((index,i)=>index!==i);
      for(let i=0;i<Math.max(order.length,m.lanes.length);i++){
        const index=order[i],lane=source.lanes[index],expected=lane?.name?.trim()||'',actual=m.lanes[i]?.trim()||'';
        const conditions=m.conditions.map(c=>[c.name,c.values[i]??'']);
        const issue=(kind)=>issues.push({kind,rowId:r.id,sourceId:source.id,column:i,expected,actual});
        let kind='';
        if(hasTitles||hasConditions){
          if(!lane||i>=m.lanes.length)kind='count';
          else if(!r.laneOrder&&Math.abs((lane.left+lane.right)/2-r.cx)>=r.width*Math.cos(r.angle*Math.PI/180)/2)kind='outside';
          else if(hasTitles&&(!expected||!actual))kind='missing';
          else if(hasTitles&&expected!==actual)kind='name';
          else if(changed&&hasConditions)kind='conditions';
          else if(changed&&expected&&order.filter(j=>source.lanes[j]?.name.trim()===expected).length>1)kind='ambiguous';
        }
        if(kind)issue(kind);
        cells.push({column:i,sourceIndex:index,expected,actual,conditions,kind});
      }
      rows.push({rowId:r.id,sourceId:source.id,protein:r.protein,sourceName:source.name,cells});
    }
    const blocked=issues.some(x=>x.kind==='count'||x.kind==='outside');
    const confirmed=!blocked&&!!issues.length&&m.laneApproval===signature;
    return {rows,issues,signature,blocked,confirmed,pending:!!issues.length&&!confirmed};
  }
  // Only remap by an exact, unique permutation. Never infer correspondence
  // from exposure, lane count, column position or a second membrane.
  function headerPlan(m,rowId){
    const r=m.rows.find(r=>r.id===rowId),source=m.sources.find(s=>s.id===r?.sourceId);
    if(!source?.lanes?.length)return null;
    const order=r.laneOrder||source.lanes.map((_,i)=>i),lanes=order.map(i=>source.lanes[i]?.name.trim());
    if(!lanes.length||lanes.some(name=>!name))return null;
    const old=m.lanes.map(v=>v.trim()),positions=lanes.map(name=>old.indexOf(name));
    const unique=names=>new Set(names).size===names.length;
    const bijective=old.length===lanes.length&&unique(old)&&unique(lanes)&&positions.every(i=>i>=0);
    if((m.conditions.length||m.groups?.length)&&!bijective)return null;
    const conditions=m.conditions.map(c=>({...c,values:positions.map(i=>c.values[i])}));
    const groups=[];
    for(const group of m.groups||[]){
      const ids=positions.map((old,i)=>old>=group.start&&old<=group.end?i:-1).filter(i=>i>=0);
      if(!ids.length||ids.at(-1)-ids[0]+1!==ids.length)return null;
      groups.push({...group,start:ids[0],end:ids.at(-1)});
    }
    return {lanes,conditions,groups};
  }
  function warnings(m,language='zh-CN'){
    const t=(z,e)=>language==='en'?e:z,out=[];
    for(const r of m.rows){const source=m.sources.find(s=>s.id===r.sourceId);if(!source?.exposure||!source.sampleSet)out.push(t('请填写 '+(r.protein||'未命名蛋白')+' 的曝光与样本集合；系统不推断可比性。','Enter the exposure and sample set for '+(r.protein||'the unnamed protein')+'; comparability is not inferred.'));}
    const by=new Map();for(const r of m.rows){if(!r.protein)continue;const source=m.sources.find(s=>s.id===r.sourceId),key=r.protein.trim().toLowerCase(),old=by.get(key);if(old&&(old.exposure!==source.exposure||old.sampleSet!==source.sampleSet))out.push(t(r.protein+' 使用了不同曝光或样本集合，请核对比较条件。',r.protein+' uses different exposures or sample sets. Review the comparison conditions.'));by.set(key,source);}
    const sets=new Set(m.rows.map(r=>m.sources.find(s=>s.id===r.sourceId)?.sampleSet).filter(Boolean));if(sets.size>1)out.push(t('组图使用不同膜／样本集合；请在图注明确区分，系统未确认内参配对。','This figure uses different membranes/sample sets. Distinguish them in the legend; control pairing is unconfirmed.'));
    for(const r of m.rows){const source=m.sources.find(s=>s.id===r.sourceId),n=r.laneOrder?.length||source?.lanes?.length;if(n&&m.lanes.some(Boolean)&&n!==m.lanes.length)out.push(t((r.protein||'未命名行')+' 的映射泳道数与组图标题数不同，请核对；系统不扭曲条带来强行对齐。',(r.protein||'The unnamed row')+' has a different lane count from the figure headings. Review the mapping; bands are not distorted to force alignment.'));}const review=laneReview(m);
    if(review.pending)out.push(t('泳道与标题或条件的对应关系需复核。','Review the mapping between source lanes, headings and conditions.'));
    return [...new Set(out)];
  }
  function estimateMass(anchors,y){
    check(Array.isArray(anchors)&&anchors.length>=2&&anchors.length<=32&&finite(y),'需要同一原图的至少两个已知 Marker 点 / At least two known markers on the same source are required');
    const a=anchors.map(v=>({y:v.y,kDa:v.kDa})).sort((a,b)=>a.y-b.y);check(a.every(v=>finite(v.y)&&finite(v.kDa)&&v.kDa>0&&v.kDa<=1000)&&a.every((v,i)=>!i||v.y>a[i-1].y&&v.kDa<a[i-1].kDa),'Marker 应沿向下迁移方向递增、kDa 递减且无重复位置 / Marker migration must increase downward as mass decreases');
    check(y>=a[0].y&&y<=a.at(-1).y,'目标需位于标定点之间；不进行外推 / Target must be inside the calibrated range');const i=Math.max(1,a.findIndex(v=>v.y>=y)),lo=a[i-1],hi=a[i],f=(y-lo.y)/(hi.y-lo.y);return 10**(Math.log10(lo.kDa)*(1-f)+Math.log10(hi.kDa)*f);
  }
  async function displayResult(result,source,signal){
    const adjustment=source.display;if(!adjustment||adjustment.exposureEv===0&&adjustment.contrast===1)return {href:result.href,sha256:result.audit.outputSha256};
    const bitmap=await createImageBitmap(await blob(result.href)),canvas=new OffscreenCanvas(result.width,result.height),ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(bitmap,0,0);bitmap.close();const image=ctx.getImageData(0,0,result.width,result.height),lut=Array.from({length:256},(_,i)=>Math.round(StudioImageColor.transform([i/255,i/255,i/255],{mode:'fluorescence',...adjustment})[0]*255));
    for(let start=0;start<image.data.length;start+=262144){if(signal?.aborted)throw new DOMException('Cancelled','AbortError');for(let i=start;i<Math.min(image.data.length,start+262144);i+=4)for(let c=0;c<3;c++)image.data[i+c]=lut[image.data[i+c]];await new Promise(r=>setTimeout(r,0));}ctx.putImageData(image,0,0);const encodedBlob=await canvas.convertToBlob({type:'image/png'});canvas.width=canvas.height=1;const href=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(encodedBlob);});return {href,sha256:await hash(href),geometryOutputSha256:result.audit.outputSha256,sourceWideDisplay:{...adjustment}};
  }
  async function render(m,{signal,onProgress}={}){
    validate(m);check(m.rows.length>0,'先框选至少一条带行 / Select a band row first');const value=snapshot(m);
    for(let i=0;i<value.rows.length;i++){if(signal?.aborted)throw new DOMException('Cancelled','AbortError');const r=value.rows[i],source=value.sources.find(s=>s.id===r.sourceId),points=corners(r,source);
      const key=JSON.stringify([source.sha256,points,r.laneOrder,source.lanes?.map(l=>[l.left,l.right,l.name]),source.display]);
      if(r.output?.key!==key){const width=Math.min(4096,Math.round(r.width)),height=Math.max(1,Math.round(width*r.height/r.width)),result=await StudioImageRectify.rectify(source.href,{corners:points,width,height,signal});r.output={key,...await displayResult(result,source,signal),width:result.width,height:result.height,audit:result.audit};
        if(r.laneOrder){const segments=[],rad=r.angle*Math.PI/180,c=Math.cos(rad),s=Math.sin(rad);for(const index of r.laneOrder){const lane=source.lanes[index],left=(lane.left-r.cx)/c+r.width/2,right=(lane.right-r.cx)/c+r.width/2;check(left>=-1e-7&&right<=r.width+1e-7,'所选泳道超出当前行裁切范围 / A selected lane is outside this row crop');const quad=[{x:points[0].x+left*c,y:points[0].y+left*s},{x:points[0].x+right*c,y:points[0].y+right*s},{x:points[3].x+right*c,y:points[3].y+right*s},{x:points[3].x+left*c,y:points[3].y+left*s}],w=Math.max(1,Math.round((right-left)*width/r.width)),v=await StudioImageRectify.rectify(source.href,{corners:quad,width:w,height,signal});segments.push({sourceLane:index,name:lane.name,sourceBounds:{left:lane.left,right:lane.right},...await displayResult(v,source,signal),width:w,height,audit:v.audit});}r.output.segments=segments;}
      }
      onProgress?.(i+1,value.rows.length);await new Promise(r=>setTimeout(r,0));
    }validate(value,{rendered:true});return {model:value,...compose(value)};
  }
  // Use precisely the same origin, scale and splice gaps for the headers
  // and the pixels. Whole rows project source lane centres onto the crop.
  function rowLayout(row,source,count,left=100,plotWidth=430){
    const segments=row.output.segments,w=plotWidth*(row.displayScale??1);
    const split=i=>i>0&&segments[i].sourceLane!==segments[i-1].sourceLane+1;
    const total=segments?segments.reduce((n,s,i)=>n+s.width+(split(i)?8:0),0):row.output.width;
    const scale=w/total,h=scale*row.output.height;
    let offset=left;
    const parts=segments?.map((s,i)=>{
      const gap=split(i)?8*scale:0,width=s.width*scale,x=offset+gap;
      offset=x+width;
      return {x,width,separator:gap?x-gap/2:null,segment:s};
    });
    const span=row.width*Math.cos(row.angle*Math.PI/180);
    const lanes=Array.from({length:count},(_,i)=>{
      const part=parts?.[i],lane=source?.lanes?.[i];
      if(part)return {center:part.x+part.width/2,width:part.width};
      if(!segments&&lane){
        const center=left+w*(.5+((lane.left+lane.right)/2-row.cx)/span);
        if(center>left&&center<left+w)return {center,width:w*(lane.right-lane.left)/span};
      }
      // Undeclared bounds use even spacing. Missing columns are preview-only
      // when a mapping is present and cannot pass laneReview.
      return {center:left+w*(i+.5)/count,width:w/count};
    });
    return {w,h,lanes,parts};
  }
  function compose(m){
    validate(m,{rendered:true});const width=600,left=100,right=70,plotWidth=width-left-right,gap=m.layout?.rowGap??14,font=m.layout?.font||'Arial',fontSize=m.layout?.fontSize||14,objects=[];
    const label=(text,x,y,size=fontSize,anchor='start',rowId=null)=>objects.push({type:'text',text,x,y,size,font,anchor,rowId}),line=(x1,y1,x2,y2)=>objects.push({type:'line',x1,y1,x2,y2});
    const wrap=(value,available,size=fontSize)=>{const n=Math.max(1,Math.floor(available/(size*.62)));return String(value).match(new RegExp('.{1,'+n+'}','gu'))||[''];};
    const textBlock=(value,x,y,available,anchor,size=fontSize,rowId=null,id=null)=>{const lines=wrap(value,available,size);objects.push({type:'text',id,text:String(value),lines,x,y,size,font,anchor,rowId,textWidth:available});return lines.length*size*1.2;};
    let y=18,prior='';
    const labelled=m.conditions.length||m.lanes.some(Boolean)||m.groups?.length;
    for(const [index,row] of m.rows.entries()){
      const {w,h,lanes,parts}=rowLayout(row,m.sources.find(s=>s.id===row.sourceId),m.lanes.length,left,plotWidth);
      const key=JSON.stringify(lanes.map(l=>[l.center.toFixed(4),l.width.toFixed(4)]));
      if(!index||labelled&&key!==prior){
        const prefix=index?'wb-row-'+row.id+'-':'wb-';
        if(index)y+=fontSize;
        for(const [i,g] of (m.groups||[]).entries()){
          const a=lanes[g.start],b=lanes[g.end],x1=Math.max(left,a.center-a.width*.35),x2=Math.min(left+w,b.center+b.width*.35);
          const height=textBlock(g.label,(x1+x2)/2,y,Math.max(1,x2-x1),'middle',fontSize-1,null,prefix+'group-'+i);
          line(x1,y+height,x2,y+height);line(x1,y+height,x1,y+height+4);line(x2,y+height,x2,y+height+4);y+=height+12;
        }
        const laneSize=Math.min(13,fontSize),available=i=>Math.max(1,lanes[i].width-4);
        const laneHeight=Math.max(...m.lanes.map((value,i)=>textBlock(value,lanes[i].center,y,available(i),'middle',laneSize,null,prefix+'lane-'+i)));
        y+=laneHeight+12;
        for(const [j,condition] of m.conditions.entries()){
          let height=textBlock(condition.name,left-10,y,left-16,'end',fontSize-1,null,prefix+'condition-'+j+'-name');
          condition.values.forEach((v,i)=>height=Math.max(height,textBlock(v,lanes[i].center,y,available(i),'middle',fontSize-1,null,prefix+'condition-'+j+'-value-'+i)));
          y+=height+8;
        }
        if(labelled){line(left,y,left+w,y);y+=18;}else y+=8;
        if(!index&&m.rows.some(r=>r.mass))label('kDa',width-right+10,y-8,12);
      }
      prior=key;
      check(h<=900,'条带行过高，请重新裁切 / Crop a narrower band row');
      const proteinLines=wrap(row.protein,left-18),massLines=wrap(row.mass,right-14,fontSize-1),rowHeight=Math.max(h,proteinLines.length*fontSize*1.2,massLines.length*(fontSize-1)*1.2),imageY=y+(rowHeight-h)/2;
      if(parts)for(const {x,width,separator,segment} of parts){
        if(separator!=null)line(separator,imageY,separator,imageY+h);
        objects.push({type:'image',href:segment.href,x,y:imageY,width,height:h,rowId:row.id,sourceLane:segment.sourceLane});
      }else objects.push({type:'image',href:row.output.href,x:left,y:imageY,width:w,height:h,rowId:row.id});
      textBlock(row.protein,left-10,y+(rowHeight-proteinLines.length*fontSize*1.2)/2+fontSize,left-18,'end',fontSize,row.id,'wb-row-'+row.id+'-protein');if(row.mass)textBlock(row.mass,width-right+10,y+(rowHeight-massLines.length*(fontSize-1)*1.2)/2+fontSize-1,right-14,'start',fontSize-1,row.id,'wb-row-'+row.id+'-mass');y+=rowHeight+gap;
    }
    let proteinIndex=0,massIndex=0;for(const object of objects){if(object.type==='image')object.id='wb-row-'+object.rowId+(object.sourceLane===undefined?'-image':'-lane-'+object.sourceLane);else if(object.type==='text'&&object.rowId&&!object.id){const row=m.rows.find(r=>r.id===object.rowId);object.id='wb-row-'+object.rowId+(object.text===row.protein?'-protein':'-mass');}}for(let i=0;i<objects.length;i++)objects[i].id||='wb-object-'+i;const height=y+8;check(height<=14400,'组图太高，请缩短标签或减少条带行 / Figure is too tall');
    const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'pt" height="'+height+'pt" viewBox="0 0 '+width+' '+height+'">'+objects.map(o=>o.type==='image'?'<image id="'+escape(o.id)+'" x="'+o.x+'" y="'+o.y+'" width="'+o.width+'" height="'+o.height+'" href="'+o.href+'" preserveAspectRatio="none"/>':o.type==='line'?'<line id="'+escape(o.id)+'" x1="'+o.x1+'" y1="'+o.y1+'" x2="'+o.x2+'" y2="'+o.y2+'" stroke="#252525" stroke-width="0.7"/>':'<text id="'+escape(o.id)+'" x="'+o.x+'" y="'+o.y+'" font-family="'+font+'" font-size="'+o.size+'" text-anchor="'+o.anchor+'" fill="#202020">'+(o.lines&&o.lines.length>1?o.lines.map((text,i)=>'<tspan x="'+o.x+'" y="'+(o.y+i*o.size*1.2)+'">'+escape(text)+'</tspan>').join(''):escape(o.text))+'</text>').join('')+'</svg>';
    return {width,height,svg,objects};
  }
  function asset(result){return {name:'Western blot',variants:[{name:'western_blot',svg:result.svg,width:result.width,height:result.height,viewBox:[0,0,result.width,result.height],size:'original',preserveAspect:true}],initialVariant:0,recipe:{source:'WB composition',operation:'western-blot',version:1},analysis:{westernBlot:snapshot(result.model)},table:null,provenance:'user-import'};}
  return {SCHEMA,empty,validate,validateDraft,verify,verifyDraft,hash,blob,snapshot,addSource,addRow,corners,warnings,rowLayout,laneReview,headerPlan,estimateMass,render,compose,asset,escape,clearCaches(){checked.clear();hashes.clear();}};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=StudioWesternBlot;
