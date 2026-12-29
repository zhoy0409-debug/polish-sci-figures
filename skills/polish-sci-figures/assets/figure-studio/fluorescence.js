/* Local fluorescence panels. Original samples and display images are distinct. */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;else root.StudioFluorescence=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const schema='fluorescence/1',copy=value=>JSON.parse(JSON.stringify(value));
  const t=(zh,en)=>typeof StudioI18n!=='undefined'&&StudioI18n.language==='en'?en:zh;
  const unique=items=>[...new Set(items)],hex=/^[a-f0-9]{64}$/,nameOK=s=>typeof s==='string'&&s.trim()===s&&s.length>0&&s.length<=80&&!/[\u0000-\u001F]/.test(s);
  const planesLimit=80000000,sourceLimit=80000000;
  const palette=['#00ff77','#ff3455','#4280ff','#ffca00','#e568ff','#40ecff'];
  function channelColor(name,index){
    if(/^(dapi|hoechst.*|blue|405)$/i.test(name))return '#447bff';
    if(/^(fitc|gfp|egfp|af488|alexa488|green|488)$/i.test(name))return '#00ff50';
    if(/^(tritc|rfp|cy3|mcherry|af594|594|red|561)$/i.test(name))return '#ff364b';
    if(/^(cy5|647|af647|farred)$/i.test(name))return '#ff58d8';
    return palette[index%palette.length];
  }
  // Only the displayed RGB choice is known. An identical colour cannot
  // establish whether two source planes were acquired independently.
  function mergeColours(channels){
    const groups=new Map(),used=[];
    for(const c of channels)if(c.include){
      const key=c.color.toLowerCase();
      if(!groups.has(key)){groups.set(key,[]);used.push(key);}
      groups.get(key).push(c.name);
    }
    const conflicts=[...groups.values()].filter(names=>names.length>1),changes=new Map();
    if(!conflicts.length)return {conflicts,changes};
    // Reuse the submission checker's colour simulations. Prefer a candidate
    // whose closest pair stays distinct across all of the simulated views.
    const quality=typeof StudioFigureQuality==='undefined'?require('./figure-quality.js'):StudioFigureQuality;
    const views=[undefined,...Object.keys(quality.VISION)],cache=new Map();
    const ink=c=>{
      if(!cache.has(c))cache.set(c,views.map(view=>quality.lab(c,view)));
      return cache.get(c);
    };
    const distance=(a,b)=>Math.min(...ink(a).map((lab,i)=>quality.deltaE(lab,ink(b)[i])));
    for(const names of conflicts)for(const name of names.slice(1)){
      // Preserve unaffected colours and the first channel of each pair.
      const score=colour=>Math.min(...used.map(existing=>distance(colour,existing)));
      const candidates=['#ff7fc0','#ffd143','#36dbff','#ff5542','#4775ff','#00ff72'];
      const best=candidates.map(color=>({color,score:score(color)})).sort((a,b)=>b.score-a.score)[0].color;
      changes.set(name,best);used.push(best);
    }
    return {conflicts,changes};
  }
  function filename(value){
    const stem=value.replace(/(?:\.ome)?\.(?:tiff?|png|jpe?g)$/i,'');
    const pieces=stem.split(/([_.\s-]+)/),matches=[];
    pieces.forEach((v,i)=>{if(!(i%2)&&/^(?:dapi|hoechst\d*|fitc|eg?fp|gfp|yfp|cfp|rfp|mcherry|tritc|cy[357]|af\d{3}|alexa\d{3}|red|green|blue|farred|ch?\d{1,2}|405|488|561|594|647)$/i.test(v))matches.push(i);});
    // A single standalone token is a suggestion. Ambiguous names require review.
    if(matches.length!==1)return {sample:stem,channel:''};
    const index=matches[0],channel=pieces[index].toUpperCase();
    pieces.splice(index?index-1:index,2);
    return {sample:pieces.join(''),channel};
  }
  // Rules describe a file name layout, never the actual samples or channel names.
  const namingOptions=[
    ['auto',null,false],['last_', '_',false],['first_', '_',true],
    ['last-', '-',false],['first-', '-',true],['last.', '.',false],['first.', '.',true],
    ['last ', ' ',false],['first ', ' ',true]
  ];
  function parseRule(name,rule){
    const spec=namingOptions.find(([id])=>id===rule);if(!spec)return null;
    if(rule==='auto'){const result=filename(name);return nameOK(result.sample)&&nameOK(result.channel)?result:null;}
    const [,delimiter,first]=spec,stem=name.replace(/(?:\.ome)?\.(?:tiff?|png|jpe?g)$/i,'');
    const at=first?stem.indexOf(delimiter):stem.lastIndexOf(delimiter);
    if(at<1||at===stem.length-1)return null;
    const a=stem.slice(0,at).trim(),b=stem.slice(at+1).trim();
    if(!nameOK(a)||!nameOK(b))return null;
    return first?{sample:b,channel:a}:{sample:a,channel:b};
  }
  function splitFields(groups,columns,maxPanels=24,maxRows=24){
    if(columns<1||columns>6||maxPanels<columns||maxRows<1)return [];
    const limit=Math.min(maxRows,Math.floor(maxPanels/columns));
    const batches=[];let batch=[],pixels=0;
    for(const g of groups){
      const size=g.crop.w*g.crop.h*columns;
      if(size>64000000)return [];
      if(batch.length===limit||pixels+size>64000000){batches.push(batch);batch=[];pixels=0;}
      batch.push(g.sample);pixels+=size;
    }
    if(batch.length)batches.push(batch);
    return batches;
  }
  function extent(plane,component){
    let low=Infinity,high=-Infinity;
    for(let i=component;i<plane.values.length;i+=plane.samples){
      const v=plane.values[i];if(v<low)low=v;if(v>high)high=v;
    }
    return [low,high];
  }
  // A name is a label, not a key into image settings. Resolve each edit
  // from the original member identities, including incomplete intermediate
  // rows while somebody is typing. Only an intact group keeps its settings.
  function projectAxis(items,axis,key,temporary){
    const idToNames=new Map(),groups=new Map(),names=new Map();
    for(const r of items){
      const id=r[key],name=r[axis];
      if(!idToNames.has(id))idToNames.set(id,new Set());
      idToNames.get(id).add(name);
      if(!groups.has(name))groups.set(name,[]);
      groups.get(name).push(r);
    }
    for(const [name,rows] of groups){
      const id=rows[0][key];
      if(rows.every(r=>r[key]===id)&&idToNames.get(id).size===1)names.set(name,id);
      else{
        const membership=axis+':'+rows.map(r=>r.inputId).sort().join(',');
        if(!temporary.has(membership))temporary.set(membership,crypto.randomUUID());
        names.set(name,temporary.get(membership));
      }
    }
    return names;
  }
  function matrix(inputs,settings={}){
    const problems=[],choices=inputs.filter(r=>r.enabled),samples=unique(choices.map(r=>r.sample)),channels=unique(choices.map(r=>r.channel));
    const groups=[],bits=new Map(),planes=new Set(),errors=(s,en)=>problems.push(t(s,en));
    if(!choices.length)errors('请选择通道图像。','Choose channel images.');
    for(const item of choices){
      if(!nameOK(item.sample)||!nameOK(item.channel))errors(item.name+' · 请核对样本和通道名（1–80 字）。',item.name+' · Check sample and channel names (1–80 characters).');
      if(item.samples===3&&![0,1,2].includes(item.component))errors(item.name+' · 请选择 RGB 分量。',item.name+' · Select an RGB component.');
      const key=[item.sha,item.page,item.component].join('/');
      if(planes.has(key))errors(item.name+' · 原始平面重复。',item.name+' · Duplicate source plane.');planes.add(key);
      if(bits.has(item.channel)&&bits.get(item.channel)!==item.bits)errors(item.channel+' · 同一通道位深不一致。',item.channel+' · Bit depth differs across samples.');
      bits.set(item.channel,item.bits);
    }
    if(channels.length>6||samples.length*channels.length>24)errors('单组图最多 6 列、24 张小图。','A figure supports up to 6 columns and 24 panels.');
    for(const sample of samples){
      const row=choices.filter(r=>r.sample===sample),first=row[0];
      for(const ch of channels){
        const n=row.filter(r=>r.channel===ch).length;
        if(n!==1)errors(sample+' × '+ch+(n?' · 重复':' · 缺图'),sample+' × '+ch+(n?' · Duplicate':' · Missing'));
      }
      if(row.some(r=>r.width!==first.width||r.height!==first.height))errors(sample+' · 同视野图像尺寸不一致。',sample+' · Image dimensions differ.');
      const positions=unique(row.filter(r=>r.position).map(r=>r.position.Z+'/'+r.position.T));
      if(positions.length>1)errors(sample+' · Z/T 不一致，请选择同一层和时间点。',sample+' · Match the Z plane and time point.');
      const pitches=row.map(r=>r.pixelUm).filter(v=>v>0);
      if(pitches.some(v=>Math.abs(v-pitches[0])>v*1e-9))errors(sample+' · OME 标定不一致。',sample+' · OME calibrations conflict.');
      const manual=settings.rowPitch?.get(sample)??settings.manual;
      if(manual!=null&&(!Number.isFinite(manual)||manual<=0))errors(sample+' · 标定需为正数。',sample+' · Enter a positive pixel size.');
      if(manual&&pitches.some(v=>Math.abs(v-manual)>v*1e-9))errors(sample+' · 输入的标定与 OME 不符。',sample+' · Manual scale conflicts with OME.');
      const trusted=pitches.length===row.length&&pitches.length>0;
      const pitch=trusted?pitches[0]:manual||null;
      const crop=settings.crops?.get(sample)||{x:0,y:0,w:first.width,h:first.height};
      if(![crop.x,crop.y,crop.w,crop.h].every(Number.isInteger)||crop.x<0||crop.y<0||crop.w<1||crop.h<1||crop.x+crop.w>first.width||crop.y+crop.h>first.height)
        errors(sample+' · 请检查裁剪范围。',sample+' · Check the crop.');
      const widthUm=pitch?Number((crop.w*pitch).toPrecision(14)):null;
      if(pitch&&(!(pitch>0)||widthUm>1e12||widthUm<1e-9))errors(sample+' · 标定超出范围。',sample+' · Calibration out of range.');
      if(settings.bar&&(!widthUm||settings.bar<=0||settings.bar>widthUm*.8))errors(sample+' · 请核对标定，尺长应在可见宽度的 80% 内。',sample+' · Check calibration. The bar must fit within 80% of the visible width.');
      groups.push({sample,row,pitch,method:trusted?'ome':'width',widthUm,crop});
    }
    return {groups,channels,bits,problems:unique(problems)};
  }
  // Build a display lookup at the source bit depth. Averaging raw intensities
  // before windowing, gamma or saturated RGB addition would change the preview.
  function displayLookup(bits,cfg,clipped){
    const levels=1<<bits,rgb=[1,3,5].map(i=>parseInt(cfg.color.slice(i,i+2),16)),table=new Uint8ClampedArray(levels*4);
    for(let i=0;i<levels;i++){
      const v=Math.pow(Math.min(1,Math.max(0,(i-cfg.low)/(cfg.high-cfg.low))),1/cfg.gamma),j=i*4;
      table[j]=v*rgb[0];table[j+1]=v*rgb[1];table[j+2]=v*rgb[2];table[j+3]=255;
      if(clipped){
        if(i<cfg.low||i>cfg.high){
          table[j]=i<cfg.low?0:255;table[j+1]=i<cfg.low?185:58;table[j+2]=i<cfg.low?255:0;
        }else table[j]=table[j+1]=table[j+2]=Math.round((table[j]+table[j+1]+table[j+2])/3);
      }
    }
    return table;
  }
  function renderDisplay(sources,crop,edge,clipped=false){
    const scale=edge?Math.min(1,edge/Math.max(crop.w,crop.h)):1;
    const w=Math.max(1,Math.round(crop.w*scale)),h=Math.max(1,Math.round(crop.h*scale));
    const rgba=new Uint8ClampedArray(w*h*4);
    const maps=sources.map(({plane,component,cfg})=>({plane,component,table:displayLookup(plane.bits,cfg,clipped)}));
    function readRow(y,pixels,offset){
      for(let c=0;c<maps.length;c++){
        const {plane,component,table}=maps[c],{samples,values}=plane;
        let p=((crop.y+y)*plane.width+crop.x)*samples+component;
        for(let x=0,k=offset;x<crop.w;x++,p+=samples,k+=4){
          const j=values[p]*4;
          if(!c){
            pixels[k]=table[j];pixels[k+1]=table[j+1];pixels[k+2]=table[j+2];pixels[k+3]=255;
          }else{
            pixels[k]+=table[j];pixels[k+1]+=table[j+1];pixels[k+2]+=table[j+2];
          }
        }
      }
    }
    if(scale===1){
      for(let y=0;y<h;y++)readRow(y,rgba,y*w*4);
      return {w,h,rgba};
    }
    // Exact area filtering with a single native scanline. A source pixel is
    // w × h integer units, a preview pixel crop.w × crop.h of the same units.
    const row=new Uint8ClampedArray(crop.w*4),sum=new Float64Array(w*3),area=crop.w*crop.h;
    let last=-1;
    for(let y=0;y<h;y++){
      const top=y*crop.h,bottom=top+crop.h;
      sum.fill(0);
      for(let v=Math.floor(top/h);v*h<bottom;v++){
        const dy=Math.min(bottom,(v+1)*h)-Math.max(top,v*h);
        if(v!==last){readRow(v,row,0);last=v;}
        for(let x=0;x<w;x++){
          const left=x*crop.w,right=left+crop.w,j=x*3;
          for(let u=Math.floor(left/w);u*w<right;u++){
            const weight=dy*(Math.min(right,(u+1)*w)-Math.max(left,u*w)),p=u*4;
            sum[j]+=weight*row[p];sum[j+1]+=weight*row[p+1];sum[j+2]+=weight*row[p+2];
          }
        }
      }
      for(let x=0;x<w;x++){
        const k=(y*w+x)*4,j=x*3;
        rgba[k]=sum[j]/area;rgba[k+1]=sum[j+1]/area;rgba[k+2]=sum[j+2]/area;rgba[k+3]=255;
      }
    }
    return {w,h,rgba};
  }
  function displayPlane(plane,component,crop,cfg,edge=0){
    return renderDisplay([{plane,component,cfg}],crop,edge);
  }
  // A centred, unfiltered window. Leave pixels outside the selected crop
  // transparent instead of moving the centre or copying the nearest edge.
  function nativeWindow(plane,component,crop,x,y,size=25){
    const rgba=new Uint8ClampedArray(size*size*4),half=size>>1,max=(1<<plane.bits)-1;
    for(let j=0;j<size;j++)for(let i=0;i<size;i++){
      const u=x+i-half,v=y+j-half;
      if(u<0||v<0||u>=crop.w||v>=crop.h)continue;
      const value=plane.values[((crop.y+v)*plane.width+crop.x+u)*plane.samples+component],k=(j*size+i)*4;
      rgba[k]=rgba[k+1]=rgba[k+2]=255*value/max;rgba[k+3]=255;
    }
    return {w:size,h:size,rgba};
  }
  // Count native samples in the selected ROI, independent of preview scaling,
  // display colour and gamma. Cache only the most recent crop per component.
  const histograms=new WeakMap();
  function distribution(plane,component,crop,low,high){
    const {width,values,bits,samples}=plane,levels=1<<bits;
    const key=[width,samples,bits,crop.x,crop.y,crop.w,crop.h].join('/');
    let cache=histograms.get(values);
    if(!cache){cache=new Map();histograms.set(values,cache);}
    let h=cache.get(component);
    if(h?.key!==key){
      const counts=new Uint32Array(levels),bins=new Uint32Array(64);
      for(let y=crop.y;y<crop.y+crop.h;y++){
        let k=(y*width+crop.x)*samples+component;
        for(let x=0;x<crop.w;x++,k+=samples)counts[values[k]]++;
      }
      let min=levels,max=-1;
      for(let i=0;i<levels;i++)if(counts[i]){
        bins[Math.floor(i*64/levels)]+=counts[i];min=Math.min(i,min);max=i;
      }
      h={key,counts,bins,min,max};cache.set(component,h);
    }
    let under=0,over=0;
    for(let i=h.min;i<low&&i<=h.max;i++)under+=h.counts[i];
    for(let i=h.max;i>high&&i>=h.min;i--)over+=h.counts[i];
    return {total:crop.w*crop.h,under,over,min:h.min,max:h.max,bins:h.bins,levels};
  }
  function markClipped(layer,plane,component,crop,cfg){
    return renderDisplay([{plane,component,cfg}],crop,Math.max(layer.w,layer.h),true);
  }
  function merge(into,layer){
    if(!into)return {...layer,rgba:layer.rgba.slice()};
    if(into.w!==layer.w||into.h!==layer.h)throw Error('Mismatched image dimensions');
    // Additive RGB display. Uint8ClampedArray clips saturated display pixels only.
    for(let i=0;i<into.rgba.length;i++)into.rgba[i]+=layer.rgba[i];
    return into;
  }
  const codec=()=>typeof StudioScientificTiff==='undefined'?require('./scientific-tiff.js'):StudioScientificTiff;
  const sourceFor=(owner,sha)=>owner.scientificSources?.[sha]||owner.fluorescence?.sources?.[sha];
  const bytesFrom=source=>codec().decodeBase64(source.data,source.bytes);
  function encode(bytes){
    let text='';for(let i=0;i<bytes.length;i+=32768)text+=String.fromCharCode(...bytes.subarray(i,i+32768));
    return btoa(text);
  }
  const bad=()=>{throw Error(t('荧光图的原始文件、通道或显示记录不一致。','Fluorescence sources, channels or displays are inconsistent.'));};
  function validate(owner){
    const f=owner.fluorescence;
    if(!f){if(owner.panels.some(p=>p.analysis?.fluorescence))bad();return;}
    if(f.schema!==schema||!f.sources||!f.batches||Object.keys(f.batches).length>512)bad();
    let total=0;
    for(const [hash,s] of Object.entries(f.sources)){
      if(!hex.test(hash)||!s||hash!==s.sha256||!Number.isInteger(s.bytes)||s.bytes<1||s.bytes>64000000||typeof s.name!=='string'||s.name.length>255||typeof s.data!=='string'||s.data.length!==Math.ceil(s.bytes/3)*4)bad();
      total+=s.bytes;
    }
    if(total>sourceLimit)bad();
    for(const [key,b] of Object.entries(f.batches)){
      if(!hex.test(key)||!b||!Array.isArray(b.inputs)||!b.inputs.length||b.inputs.length>24||!Array.isArray(b.channels)||!b.channels.length||b.channels.length>6||typeof b.merged!=='boolean'||!Array.isArray(b.crops)||b.crops.length>24||JSON.stringify(b).length>100000)bad();
      if(b.mono!==undefined&&typeof b.mono!=='boolean')bad();
      if(b.columnLabels!==undefined&&typeof b.columnLabels!=='boolean')bad();
      if(b.rowPitch!==undefined){
        if(!Array.isArray(b.rowPitch)||b.rowPitch.length>24)bad();
        const seen=new Set();
        for(const pair of b.rowPitch){
          if(!Array.isArray(pair)||pair.length!==2||!b.inputs.some(r=>r.sample===pair[0])||seen.has(pair[0])||
            !Number.isFinite(pair[1])||pair[1]<=0)bad();
          seen.add(pair[0]);
        }
      }
      for(const r of b.inputs){
        if(!hex.test(r.sha)||!sourceFor(owner,r.sha)||!nameOK(r.sample)||!nameOK(r.channel)||!Number.isInteger(r.page)||r.page<0||r.page>127||![0,1,2].includes(r.component)||typeof r.name!=='string'||r.name.length>255||!hex.test(r.nativeHash))bad();
      }
      for(const [axis,key] of [['sample','fieldId'],['channel','channelId']]){
        if(!b.inputs.some(r=>r[key]!=null))continue;
        const ids=new Map(),names=new Map();
        for(const r of b.inputs){
          if(typeof r[key]!=='string'||!(/^[a-f0-9-]{36}$/i).test(r[key])||
            ids.has(r[key])&&ids.get(r[key])!==r[axis]||names.has(r[axis])&&names.get(r[axis])!==r[key])bad();
          ids.set(r[key],r[axis]);names.set(r[axis],r[key]);
        }
      }
      for(const c of b.channels)if(!nameOK(c.name)||!/^#[\da-f]{6}$/i.test(c.color)||![c.low,c.high,c.gamma].every(Number.isFinite)||c.low<0||c.high<=c.low||c.high>65535||c.gamma<.1||c.gamma>10||typeof c.include!=='boolean')bad();
      for(const pair of b.crops)if(!Array.isArray(pair)||!nameOK(pair[0])||!pair[1]||!['x','y','w','h'].every(k=>Number.isInteger(pair[1][k])))bad();
      for(const k of ['manual','bar'])if(b[k]!==null&&(!Number.isFinite(b[k])||b[k]<=0))bad();
    }
    for(const panel of owner.panels){
      const ref=panel.analysis?.fluorescence;if(!ref)continue;
      const batch=f.batches[ref.batch];
      if(!hex.test(ref.batch)||!batch||!hex.test(ref.display)||!Number.isInteger(ref.slot)||ref.slot<0||ref.slot>23||!batch.inputs.some(r=>r.sample===ref.sample&&(!ref.channel||r.channel===ref.channel))||
         ref.channel===null&&!batch.merged||ref.channel!==null&&!nameOK(ref.channel)||panel.variants.length!==1||panel.variants[0].name!=='fluorescence')bad();
    }
  }
  const fingerprint=value=>codec().digest(new TextEncoder().encode(value));
  async function verify(owner){
    validate(owner);
    for(const [key,s] of Object.entries(owner.fluorescence?.sources||{}))if(await codec().digest(await bytesFrom(s))!==key)bad();
    for(const [key,b] of Object.entries(owner.fluorescence?.batches||{}))if(await fingerprint(JSON.stringify(b))!==key)bad();
    for(const panel of owner.panels){
      const ref=panel.analysis?.fluorescence;if(!ref)continue;
      if(await fingerprint(JSON.stringify([ref.batch,ref.sample,ref.channel,ref.slot,ref.initial,panel.variants[0].svg]))!==ref.display)bad();
    }
  }
  function draw(layer){
    const c=document.createElement('canvas');c.width=layer.w;c.height=layer.h;
    c.getContext('2d').putImageData(new ImageData(layer.rgba,layer.w,layer.h),0,0);return c;
  }
  const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  function panelState(widthUm,method,pitch,crop,bar){
    const p={variant:0,edits:{}};
    if(widthUm){
      const record={method,widthUm,...(method==='ome'?{widthPx:crop.w,heightPx:crop.h,pixelUm:pitch}:{})};
      p.calibrationRecords={0:{e1:record}};
      if(bar)p.scales={0:{e1:{calibration:widthUm,length:bar,position:'br',thickness:3,size:13,bold:true,background:false,alpha:.65,font:'Arial',color:'#ffffff'}}};
      else p.imageCalibrations={0:{e1:widthUm}};
    }
    return p;
  }
  // A batch's original bar is not authoritative after a canvas edit. Resolve
  // each active panel from the current project, separately from its source ID.
  function measures(p){
    const scale=p?.scales?.[0]?.e1||null;
    return {scale,width:p?.imageCalibrations?.[0]?.e1??scale?.calibration??null,record:p?.calibrationRecords?.[0]?.e1||null};
  }
  // Only generated members of the same acquisition row share its native
  // crop. Never infer linkage from panel sizes, names or canvas positions.
  const sameWidth=(a,b)=>Math.abs(a-b)<=Math.max(a,b)*1e-8;
  function physicalFields(owner,state){
    const fields=new Map(),byId=new Map();
    if(!owner?.fluorescence)return byId;
    const assets=new Map(owner.panels.filter(a=>a.analysis?.fluorescence).map(a=>[a.id,a.analysis.fluorescence]));
    for(const id of state.order){
      const ref=assets.get(id);if(!ref)continue;
      const token=JSON.stringify([ref.batch,ref.sample]),p=state.panels[id];
      if(!fields.has(token))fields.set(token,{sample:ref.sample,entries:[],widths:[],ome:null});
      const field=fields.get(token),m=measures(p),initial=measures(ref.initial);
      if(initial.record?.method==='ome')field.ome=initial.record;
      for(const width of [m.width,m.scale?.calibration])if(width>0)field.widths.push(width);
      field.entries.push({panelId:id,variant:0,key:'e1',label:ref.channel||'Merge',width:m.width});
      byId.set(id,field);
    }
    for(const field of fields.values()){
      const width=field.ome?.widthUm??field.widths[0];
      field.conflict=field.widths.some(w=>!sameWidth(w,width));
      field.label=field.sample+' · '+field.entries.map(e=>e.label).join(' / ');
    }
    return byId;
  }
  function remapInset(a,before,after){
    if(a.type!=='inset'||a.locked||a.source?.variant!==0||a.source?.key!=='e1'||
      before.w!==a.source.widthPx||before.h!==a.source.heightPx)return null;
    const old=a.roi,x=before.x+old.x*before.w-after.x,y=before.y+old.y*before.h-after.y,w=old.w*before.w,h=old.h*before.h;
    if(x< -1e-8||y< -1e-8||x+w>after.w+1e-8||y+h>after.h+1e-8)return null;
    return {x:Math.max(0,x/after.w),y:Math.max(0,y/after.h),w:w/after.w,h:h/after.h};
  }
  function planeKey(list,sample,channel){
    return JSON.stringify(list.filter(r=>r.sample===sample&&(!channel||r.channel===channel))
      .map(r=>[r.sha,r.page,r.component]).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))));
  }
  // Match decoded source values, never a scaled/coloured preview. An equal
  // plane can have a legitimate use (e.g. a blank), so require review only.
  function reusedPlanes(selected){
    const seen=new Map();
    for(const r of selected){
      if(!hex.test(r.nativeHash)||r.component<0||r.unconfirmed)continue;
      const key=JSON.stringify([r.nativeHash,r.width,r.height,r.bits,r.samples,r.component]);
      if(!seen.has(key))seen.set(key,[]);
      seen.get(key).push(r);
    }
    return [...seen.values()].filter(rows=>rows.length>1&&new Set(rows.map(r=>r.sha+'/'+r.page)).size>1);
  }
  // Each generated panel has one image (e1) and a title (e2). Rebind
  // exact field/separator/channel titles, never guess inside free text.
  function panelTitle(sample,channel,slot,cols,columnLabels){
    const name=channel||'Merge';
    if(!columnLabels||slot===0)return sample+' · '+name;
    if(slot<cols)return name;
    return slot%cols===0?sample:'';
  }
  // Compact titles only identify panels while the original field/channel
  // matrix survives. Derive the presentation from the current snapshot so
  // earlier projects, previews, standalone exports and undo all agree.
  function titleLayout(owner,state,onlyPanel=null){
    const result=new Map(),groups=new Map();
    if(!owner?.fluorescence)return result;
    const refs=new Map(owner.panels.map(p=>[p.id,p.analysis?.fluorescence]));
    for(const [index,id] of state.order.entries()){
      const ref=refs.get(id),batch=owner.fluorescence.batches[ref?.batch];
      if(!ref||!batch)continue;
      const p=state.panels[id],edit=p.edits?.[0]?.e2,offset=p.frameOffset;
      const place=state.grid?.places?.[id]||{row:Math.floor(index/state.columns),col:index%state.columns,rs:1,cs:1};
      const cols=batch.channels.length+Number(batch.merged);
      const full=panelTitle(ref.sample,ref.channel,ref.slot,cols,false);
      const original=panelTitle(ref.sample,ref.channel,ref.slot,cols,batch.columnLabels);
      const manual=typeof edit?.text==='string'||!!edit?.['rich-text']||edit?.hidden==='true';
      const text=edit?.hidden==='true'?'':edit?.text??edit?.['rich-text']?.text??original;
      const sep=text.slice(ref.sample.length,text.length-(ref.channel||'Merge').length);
      const complete=text===full||text.startsWith(ref.sample)&&text.endsWith(ref.channel||'Merge')&&/^[\s·/|:：.‐–—_-]+$/.test(sep);
      const shifted=!!(offset?.x||offset?.y);
      if(!groups.has(batch))groups.set(batch,[]);
      groups.get(batch).push({ref,id,cols,place,original,full,manual,text,complete,shifted});
    }
    for(const [batch,items] of groups){
      items.sort((a,b)=>a.ref.slot-b.ref.slot);
      const {cols,place:start}=items[0];
      const compact=!!batch.columnLabels&&!onlyPanel&&items.length===cols*batch.crops.length&&
        items.every(({ref,place,shifted,original,text,complete},i)=>ref.slot===i&&!shifted&&
          place.rs===1&&place.cs===1&&place.row===start.row+Math.floor(i/cols)&&place.col===start.col+i%cols&&
          (!original||original===text||complete));
      for(const {id,ref,full,original,manual,text,complete} of items){
        const expanded=!!batch.columnLabels&&!compact;
        result.set(id,{full,expanded,replace:expanded&&!manual&&original!==full,
          review:manual&&!complete&&(!compact||text!==original),text,
          batch:ref.batch,channel:ref.channel||'Merge'});
      }
    }
    return result;
  }
  function renderTitle(svg,plan){
    if(!plan?.replace)return;
    const title=svg.querySelector('text[data-key="e2"]');if(!title)return;
    title.textContent=plan.full;
    // A compact label may have been much shorter. Fit the generated text
    // within the original 360 pt panel, without modifying the source SVG.
    const ctx=document.createElement('canvas').getContext('2d');
    const size=parseFloat(title.style.fontSize||title.getAttribute('font-size'))||18;
    ctx.font=(title.style.fontWeight||title.getAttribute('font-weight')||'bold')+' '+size+'px '+(title.style.fontFamily||title.getAttribute('font-family')||'Arial');
    const width=ctx.measureText(plan.full).width;
    if(width>348)title.style.fontSize=size*348/width+'px';
  }
  function titlePlan(ref,sample,channel,p,caption=null){
    const text=p.edits?.[0]?.e2?.text;
    if(typeof text!=='string'||p.edits[0].e2.hidden==='true')return null;
    const old=ref.channel||'Merge',next=channel||'Merge',suggestion=caption??(sample+' · '+next);
    if(caption!=null)return text===caption?null:{text,suggestion:caption,linked:false};
    const sep=text.slice(ref.sample.length,text.length-old.length);
    if(text.startsWith(ref.sample)&&text.endsWith(old)&&/^[\s·/|:：.‐–—_-]+$/.test(sep)){
      const linked=sample+sep+next;
      return text===linked?null:{text,suggestion:linked,linked:true};
    }
    if(text===suggestion)return null;
    return {text,suggestion,linked:false};
  }
  function barError(width,length,crop){
    if(length==null)return '';
    if(!(length>0&&Number.isFinite(length)))return t('尺长需为正数。','Use a positive bar length.');
    if(!width)return t('请先补充像素标定，或本行不加比例尺。','Enter pixel size or omit bars for this row.');
    if(crop.h/crop.w<.16)return t('选区高度不足，请扩大选区或本行不加尺。','Increase crop height or omit bars for this row.');
    if(length>width*.8)return t('可见宽度 ','Visible width ')+Number(width.toPrecision(12))+
      t(' μm，尺长最多 ',' μm, maximum bar ')+Number((width*.8).toPrecision(12))+' μm';
    return '';
  }
  function reeditPlan(context,ids,groups,channels,{merged,bar:commonBar,changeBar,changePitch,confirmSource,selected,inlineBars=false,columnLabels=false}){
    const cells=[],issues=[],changes=[],{base,owner}=context;
    let insetCount=0,sourceCount=0,cropCount=0;
    for(const g of groups){
      const bar=g.ownBar?g.bar:commonBar;
      for(const channel of [...channels,...(merged?[null]:[])]){
        const id=ids[cells.length],ref=context.info(id),p=base.panels[id];
        const batch=owner.fluorescence.batches[ref.batch],before=new Map(batch.crops).get(ref.sample),after=g.crop;
        const who=g.sample+' · '+(channel||'Merge');
        const problem=(cn,en)=>issues.push(who+' · '+t(cn,en));
        if(!before){issues.push(t('缺少原始裁剪记录。','Original crop unavailable.'));return {issues,cells};}
        const newSource=planeKey(batch.inputs,ref.sample,ref.channel)!==planeKey(selected,g.sample,channel);
        const newCrop=['x','y','w','h'].some(key=>before[key]!==after[key]);
        const known=measures(p),overlays=(base.overlays||[]).filter(a=>a.source?.panelId===id);
        const cell={id,source:newSource,crop:newCrop,insets:[],annotation:panelState(g.widthUm,g.method,g.pitch,after,bar)};
        const caption=columnLabels?panelTitle(g.sample,channel,cells.length,channels.length+Number(merged),true):null;
        cell.title=titlePlan(ref,g.sample,channel,p,caption);
        if(newSource){
          sourceCount++;
          if(overlays.length)problem('替换原图前请先处理关联的局部放大图。','Review linked insets before replacing a source.');
          if(Object.keys(p.edits||{}).some(k=>Object.keys(p.edits[k]||{}).length))
            problem('原图有对象编辑，替换来源时请新增一组。','Edited objects depend on the original. Add a new group for replacement.');
          if(g.method!=='ome'&&!confirmSource){
            cell.annotation=panelState(null,null,null,after,null);
            if(bar)problem('新来源需重新标定。请确认实际像素尺寸，或清空尺长后再添加。','Confirm pixel size for the replacement or clear the bar length.');
          }
        }else{
          if(newCrop)cropCount++;
          const calibrating=g.changePitch??changePitch;
          let width=calibrating?g.widthUm:known.width;
          let record=calibrating?cell.annotation.calibrationRecords?.[0]?.e1:known.record;
          if(!calibrating&&newCrop&&width){
            if(!record)problem('旧工程缺少标定依据，请重新标定。','Reconfirm the calibration before cropping this older project.');
            const pitch=width/before.w;
            width=Number((pitch*after.w).toPrecision(14));
            // Preserve the original physical pixel pitch. A traced segment
            // outside the new crop is not a valid trace in the new panel.
            record=record?.method==='ome'?{method:'ome',pixelUm:record.pixelUm,widthPx:after.w,heightPx:after.h,widthUm:width}:{method:'width',widthUm:width};
          }
          const length=changeBar||g.ownBar?bar:known.scale?.length;
          const next=cell.annotation=panelState(width,'width',null,after,length);
          if(width&&record)next.calibrationRecords[0].e1=copy(record);
          cell.barIssue=barError(width,length,after);
          if(cell.barIssue&&!inlineBars)issues.push(who+' · '+cell.barIssue);
          if(length&&width&&known.scale)next.scales[0].e1={...copy(known.scale),calibration:width,length};
          if(!width&&known.width&&calibrating)problem('重新标定不能清除原有依据，请填写有效标定。','Enter a valid replacement calibration.');
          if(newCrop&&p.edits?.[0]?.e1&&Object.keys(p.edits[0].e1).length)problem('原图有对象编辑，重新裁剪前请核对。','Check image edits before recropping.');
          for(const overlay of overlays){
            const roi=remapInset(overlay,before,after);
            if(!roi){problem('裁剪超出局部放大选区或放大图已锁定，请保留完整选区并解锁。','Keep the entire inset ROI inside the crop and unlock it first.');continue;}
            if(overlay.scaleLengthUm&&(!width||overlay.scaleLengthUm>width*roi.w*.8*(1+1e-8))){
              problem('局部放大图的比例尺超出范围，请先调整。','Adjust the linked inset scale bar before updating.');continue;
            }
            cell.insets.push({id:overlay.id,roi:newCrop?roi:copy(overlay.roi),widthPx:after.w,heightPx:after.h});insetCount++;
          }
        }
        const v=measures(cell.annotation);
        if(newSource)cell.barIssue=barError(v.width,bar,after);
        changes.push({slot:cells.length,kind:newSource?'replace-source':newCrop?'crop':'same-plane',beforeWidth:known.width,width:v.width,beforeBar:known.scale?.length??null,bar:v.scale?.length??null,linked:cell.insets.length});
        cells.push(cell);
      }
      const widths=cells.slice(-channels.length-Number(merged)).map(c=>measures(c.annotation).width).filter(v=>v>0);
      if(widths.some(w=>!sameWidth(w,g.method==='ome'?g.widthUm:widths[0])))
        issues.push(g.sample+t(' · 同一视野的标定不一致。请回到画布，点比例尺核对原图全宽。',' · Conflicting field calibration. Check the full width in Scale bar on the canvas.'));
    }
    return {cells,issues,changes,insetCount,sourceCount,cropCount};
  }
  async function makePanel(layer,group,channel,batch,bar,slot,cell,caption){
    const {sample,pitch,crop,method,widthUm}=group;
    const w=360,h=w*layer.h/layer.w,title=sample+' · '+(channel||'Merge'),label=escape(caption);
    const c=draw(layer),url=c.toDataURL('image/png');c.width=c.height=1;
    if(!url.startsWith('data:image/png;base64,')||url.length>19990000)throw Error(t('单张显示图过大，请缩小裁剪范围。','One display image is too large. Reduce the crop.'));
    const ctx=c.getContext('2d');ctx.font='bold 18px Arial';
    const font=Math.min(18,18*348/Math.max(1,ctx.measureText(caption).width));
    if(font<6)throw Error(t('请缩短样本或通道名，确保图中文字可读。','Shorten the sample or channel name for legibility.'));
    const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'pt" height="'+(h+28)+'pt" viewBox="0 0 '+w+' '+(h+28)+'"><image x="0" y="28" width="'+w+'" height="'+h+'" href="'+url+'"/><text x="180" y="20" text-anchor="middle" font-family="Arial" font-weight="bold" font-size="'+font+'" fill="#17212b">'+label+'</text></svg>';
    const state=cell?.annotation||panelState(widthUm,method,pitch,crop,bar);
    const display=await fingerprint(JSON.stringify([batch,sample,channel,slot,state,svg]));
    const asset={name:title,provenance:'user-import',initialVariant:0,recipe:{},table:null,analysis:{fluorescence:{batch,sample,channel,slot,display,initial:copy(state)}},variants:[{name:'fluorescence',size:'original',preserveAspect:true,width:w,height:h+28,viewBox:[0,0,w,h+28],svg}]};
    return {asset,state,cell};
  }
  async function readFile(file,browser,signal){
    if(file.size<8||file.size>64000000)throw Error(t('单个原始文件需小于 64 MB。','Each source must be at most 64 MB.'));
    const bytes=new Uint8Array(await file.arrayBuffer()),head=bytes.slice(0,4).join(',');
    if(['73,73,42,0','77,77,0,42','73,73,43,0','77,77,0,43'].includes(head)){
      const {sourceId,metadata}=await browser.upload(file,signal);
      try{
        const ome=metadata.ome;
        if(ome&&!ome.complete)throw Error(t('OME 的 C/Z/T 映射不完整。请先导出已核实的单平面图像。','Incomplete OME C/Z/T mapping. Export verified individual planes first.'));
        const sha=metadata.fileSha256;
        const source=codec().sourceRecord({name:file.name,data:encode(bytes),bytes:file.size,sha256:sha,metadata});
        return {sha,name:file.name,source,sourceId,metadata,tiff:true,pages:metadata.pages,ome};
      }catch(error){browser.release(sourceId);throw error;}
    }
    if(head==='137,80,78,71'){
      if(bytes[24]!==8)throw Error(t('仅支持 8 位 PNG。请用原生 TIFF 保留 16 位数据。','Only 8-bit PNG is supported. Use native TIFF for 16-bit data.'));
    }else if(!(bytes[0]===255&&bytes[1]===216&&bytes[2]===255))throw Error(t('请选择 TIFF、PNG 或 JPEG。','Choose TIFF, PNG or JPEG.'));
    const img=await createImageBitmap(file);
    try{
      const {width,height}=img;
      if(!width||!height||width*height>32000000||Math.max(width,height)>32768)throw Error(t('图像尺寸超出限制。','Image dimensions exceed the limit.'));
      const c=document.createElement('canvas');c.width=width;c.height=height;
      const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(img,0,0);
      const rgba=ctx.getImageData(0,0,width,height).data;c.width=c.height=1;
      let mono=true;
      for(let i=0;i<rgba.length;i+=4){
        if(rgba[i+3]!==255)throw Error(t('请使用无透明像素的原始通道图像。','Use source channels without transparent pixels.'));
        if(rgba[i]!==rgba[i+1]||rgba[i]!==rgba[i+2])mono=false;
      }
      const samples=mono?1:3,values=new Uint8Array(width*height*samples);
      for(let n=0;n<width*height;n++)for(let i=0;i<samples;i++)values[n*samples+i]=rgba[n*4+i];
      const sha=await codec().digest(bytes),nativeHash=await codec().digest(values);
      return {sha,name:file.name,source:{name:file.name,bytes:file.size,sha256:sha,data:encode(bytes)},plane:{values,nativeHash},
        pages:[{index:0,width,height,bitsPerSample:[8],samplesPerPixel:samples,supported:true}]};
    }finally{img.close();}
  }
  async function readPlane(source,index,browser,signal){
    const page=source.pages[index];
    if(!page?.supported)throw Error(page?.unsupportedReason||t('该平面无法读取。','Unable to read this plane.'));
    const width=page.width,height=page.height,bits=page.bitsPerSample[0],samples=page.samplesPerPixel;
    let native=source.plane;
    if(source.tiff){
      const result=await browser.request({action:'fluorescence-plane',sourceId:source.sourceId,page:index},signal);
      native={values:result.values,nativeHash:result.native.samplesSha256};
    }
    if(native.values.length!==width*height*samples||native.values.BYTES_PER_ELEMENT*8!==bits)bad();
    const scale=source.tiff&&codec().omeScale(source.metadata,{page:index,display:{resampled:false,size:[width,height]}});
    return {...native,width,height,bits,samples,pixelUm:scale?.pixelUm||null,position:page.omePosition||null};
  }
  const keyOf=(s,index)=>s.sha+'@'+index;
  function assemble(host,products,cols,rows,record,files,replacing){
    const {owner,base}=host,assets=products.map((x,i)=>({...x.asset,id:'panel-'+(host.first+i)}));
    const candidate={...owner,panels:[...owner.panels,...assets]},next=copy(base);
    const f=candidate.fluorescence={schema,batches:{...owner.fluorescence?.batches,[record.id]:record.data},sources:{...owner.fluorescence?.sources}};
    for(const s of files){
      if(s.tiff)candidate.scientificSources={...candidate.scientificSources,[s.sha]:owner.scientificSources?.[s.sha]||s.source};
      else f.sources[s.sha]=s.source;
    }
    let start=0;
    if(replacing){
      if(replacing.length!==products.length||replacing.some((id,i)=>!host.canReplace(id)||host.info(id).slot!==i))
        throw Error(t('原组图的数量、顺序或编辑已变化，请改为新增组图。','The existing panels changed. Add as a new group.'));
      next.grid=copy(host.grid);
    }else if(host.blank){
      next.order=[];next.panels={};next.columns=cols;next.grid={rows,places:{}};
    }else{
      start=host.grid.rows;next.grid=copy(host.grid);next.columns=Math.max(cols,base.columns);
      next.grid.rows+=rows;
      if(next.grid.widths)while(next.grid.widths.length<next.columns)next.grid.widths.push(next.grid.widths.at(-1));
      if(next.grid.heights)while(next.grid.heights.length<next.grid.rows)next.grid.heights.push(next.grid.heights.at(-1));
    }
    assets.forEach((asset,i)=>{
      const id=asset.id,p=next.panels[id]=products[i].state;
      if(replacing){
        const old=replacing[i];
        next.grid.places[id]=next.grid.places[old];delete next.grid.places[old];
        for(const prop of ['label','frameOffset','geometry'])if(next.panels[old][prop]!=null)p[prop]=next.panels[old][prop];
        if(products[i].cell){
          const cell=products[i].cell;
          if(cell.id!==old)bad();
          if(!cell.source){
            p.edits=copy(next.panels[old].edits||{});
            if(cell.title){
              const choice=cell.title.linked?'sync':cell.title.choice;
              if(!['sync','keep'].includes(choice))throw Error(t('请核对手工标题。','Review the edited title.'));
              if(choice==='sync')p.edits[0].e2.text=cell.title.suggestion;
            }
          }
          for(const update of cell.insets){
            const inset=next.overlays?.find(a=>a.id===update.id&&a.source?.panelId===old);
            if(!inset||inset.locked)bad();
            inset.source={...inset.source,panelId:id,widthPx:update.widthPx,heightPx:update.heightPx};
            inset.roi=copy(update.roi);
          }
        }
        if(next.researchPlan?.rows)for(const row of next.researchPlan.rows)if(row.panel===old)row.panel=id;
        delete next.panels[old];next.order[next.order.indexOf(old)]=id;
      }else{
        next.grid.places[id]={row:start+Math.floor(i/cols),col:i%cols,rs:1,cs:1};
        next.order.push(id);
      }
    });
    validate(candidate);return {candidate,next,assets};
  }
  function create(host){
    let current=null;
    // Project identity is the object, not its file name. Never persist
    // uncommitted native planes in localStorage, exports or history.
    const sessionDrafts=new WeakMap();
    function snapshot(){
      const context=host.snapshot(),{base,owner,focus}=context;
      const info=id=>owner.panels.find(p=>p.id===id)?.analysis?.fluorescence;
      const active=info(focus),data=owner.fluorescence?.batches[active?.batch];
      const locked=id=>StudioPanelCommands.lockedReason(base,id)||base.panels[id].layoutLock;
      const canReplace=id=>{
        const p=base.panels[id],orig=info(id)?.initial;
        if(!orig||locked(id)||base.panelGroups?.some(g=>g.includes(id))||base.objectBorders?.some(b=>b.target?.panelId===id)||
           base.imageLinks?.some(l=>l.parent.panelId===id||l.child.panelId===id))return false;
        return Object.keys(p).every(k=>['label','frameOffset','geometry','edits','scales','imageCalibrations','calibrationRecords'].includes(k)||JSON.stringify(p[k])===JSON.stringify(orig[k]));
      };
      const fixed=!!base.masterFrame||base.order.some(locked);
      const id=base.order[0],blank=!fixed&&base.order.length===1&&owner.panels.find(p=>p.id===id)?.provenance==='blank-canvas'&&
        !base.overlays?.length&&!base.objectBorders?.length&&!Object.keys(base.panels[id].edits||{}).length&&!base.panels[id].insertedElements&&!base.panels[id].label;
      return {...context,info,canReplace,blank,fixed,columns:data?data.channels.length+Number(data.merged):0,
        first:1+Math.max(...owner.panels.map(p=>Number(p.id.slice(6))))};
    }
    function open(panelId){
      if(current?.open)return;
      const context=snapshot(),{owner,base}=context,active=context.info(panelId||context.focus);
      if(active)context.columns=owner.fluorescence.batches[active.batch].channels.length+Number(owner.fluorescence.batches[active.batch].merged);
      const dialog=document.createElement('dialog');current=dialog;dialog.id='fluorescenceDialog';dialog.setAttribute('aria-labelledby','fluoTitle');
      const node=(tag,parent,text,cls,id)=>{
        const el=document.createElement(tag);if(text!=null)el.textContent=text;if(cls)el.className=cls;if(id)el.id=id;parent?.append(el);return el;
      };
      const act=(parent,label,handler,id,cls)=>{
        const el=node('button',parent,label,cls,id);el.type='button';el.onclick=handler;return el;
      };
      const input=(parent,label,type,value,id)=>{
        const outer=node('label',parent,null,type==='checkbox'?'fl-check':'fl-field');
        const el=node('input',outer,null,null,id);el.type=type;
        if(type==='checkbox')el.checked=!!value;else el.value=value??'';
        if(type==='number')el.step='any';if(type==='text')el.maxLength=80;
        el.setAttribute('aria-label',label);node('span',outer,label);return el;
      };
      const select=(parent,label,items,value)=>{
        const el=node('select',parent);el.setAttribute('aria-label',label);
        for(const [v,text]of items){const opt=node('option',el,text);opt.value=v;}
        el.value=value;return el;
      };
      const top=node('header',dialog,null,'fl-head'),head=node('div',top);
      node('h2',head,t('多通道荧光组图','Fluorescence panels'),null,'fluoTitle');
      node('p',head,t('每行一个视野，每列一个通道。缺图可直接拖到空格，点击通道名可定位原图。','One field per row. Drop a missing file into its cell or click a channel to find the source.'));
      const close=act(top,t('关闭','Close'),requestClose,'fluoClose');
      close.title=t('未应用的修改仅在当前工程会话内暂存，刷新或退出会清除。','Unapplied changes stay in this project session only. Reloading or exiting clears them.');
      const body=node('div',dialog,null,'fl-body'),left=node('div',body,null,'fl-side'),right=node('div',body,null,'fl-stage');
      const work=node('fieldset',left),browse=node('div',work,null,'fl-line'),file=node('input',work,null,null,'fluoFiles');
      file.hidden=true;file.type='file';file.multiple=true;file.accept='.png,.jpg,.jpeg,.tif,.tiff';
      act(browse,t('选择多个文件…','Choose files…'),()=>file.click(),'fluoBrowse','primary');
      act(browse,t('清空','Clear'),()=>{
        if(inputs.length&&!window.confirm(t('清空本次导入、裁剪与显示参数？画布上的图不会改变。','Clear imported files, crops and display settings? Placed panels will stay unchanged.')))return;
        forgetDraft();reset();baseline=signature();
      },'fluoReset');
      const savedNotice=node('div',work,null,'fl-note','fluoDraftNotice');savedNotice.hidden=true;
      node('p',work,t('可拖入 TIFF、OME-TIFF 或 8 位 PNG/JPEG。文件名示例 WT01_DAPI.tif、WT01_FITC.tif。彩色图需指定 RGB 分量。','Drop TIFF, OME-TIFF or 8-bit PNG/JPEG files. Try WT01_DAPI.tif and WT01_FITC.tif. Select a component for RGB images.'));
      const fill=node('input',work,null,null,'fluoFill');fill.type='file';fill.hidden=true;fill.accept=file.accept;
      const ruleKey='figure-studio:fluo-name-rule:1';
      let preference='auto';
      try{const v=localStorage.getItem(ruleKey);if(namingOptions.some(([id])=>id===v))preference=v;}catch{}
      const rules=node('details',work,null,'fl-rules'),ruleTitle=node('summary',rules,t('按文件名批量分配视野和通道','Assign fields and channels from filenames'));
      const rulePanel=node('div',rules),rule=select(rulePanel,t('命名规则','Filename pattern'),namingOptions.map(([id,sep,first])=>{
        const ch=t('通道','Channel'),field=t('视野','Field');
        return [id,sep?(first?ch+sep+field:field+sep+ch):t('自动识别常见通道','Detect common channels')];
      }),preference);rule.id='fluoRule';
      const remember=input(rulePanel,t('本机记住此规则，仅保存分隔方式','Remember this pattern locally, without filenames'),'checkbox',preference!=='auto','fluoRemember');
      const ruleInfo=node('div',rulePanel,null,'fl-rule-info','fluoRuleInfo');
      const assign=act(rulePanel,t('应用到勾选的单文件图像','Apply to checked single-plane files'),applyRule,'fluoAssign');
      rule.onchange=rulePreview;
      const mapping=node('div',work,null,'fl-mapping','fluoMapping'),channelList=node('div',work,null,'fl-channels','fluoChannels');
      const display=node('div',work,null,'fl-display');
      const merged=input(display,t('生成合并图 · RGB 加色，饱和处截断','Add merge · additive RGB, clipped at saturation'),'checkbox',true,'fluoMerged');
      const mono=input(display,t('单通道用灰度，合并图保留伪彩','Grayscale single channels, colour merge'),'checkbox',false,'fluoMono');
      const columnLabels=input(display,t('精简标题 · 首行标通道，首列标视野','Compact labels · channels on top, fields in the first column'),'checkbox',false,'fluoColumnLabels');
      const clipping=input(display,t('仅预览 · 标出显示范围外的像素','Preview only · highlight out-of-range pixels'),'checkbox',false,'fluoClip');
      const calibration=node('div',display,null,'fl-calibration'),scaleLine=node('div',calibration,null,'fl-line');
      const manual=input(scaleLine,t('补充标定（μm/像素）','Missing scale (μm/px)'),'number','','fluoPitch');
      const bar=input(scaleLine,t('默认尺长（μm）','Default bar (μm)'),'number','','fluoBar');
      const barScope=node('div',calibration,null,'fl-line','fluoBarScope');
      const exceptions=node('small',barScope,null,null,'fluoBarExceptions');
      exceptions.setAttribute('role','status');bar.setAttribute('aria-describedby',exceptions.id);
      const unify=act(barScope,t('统一尺长','Unify length'),()=>{
        if(!(bar.valueAsNumber>0)){bar.focus();return;}
        for(const [name,key] of fields)if(inputs.some(r=>r.enabled&&r.sample===name))rowBars.delete(key);
        clearTimeout(timer);changeBar=true;update();bar.focus();
      },'fluoUnifyBars');
      barScope.hidden=true;
      const reconfirm=input(display,t('已按采集记录重新核实替换来源的像素尺寸','I rechecked the replacement pixel size against acquisition records'),'checkbox',false,'fluoReconfirm');
      reconfirm.parentElement.hidden=true;
      manual.placeholder=t('仅已知时','If known');bar.placeholder=t('选填','Optional');
      node('p',display,t('优先使用完整 OME 中可信的方形像素标定。补充标定仅适用于采集设置相同的图像。尺长留空可稍后添加。','Uses verified square OME pixel sizes. Supply a common calibration only for matching acquisitions. Leave length blank to add bars later.'));
      const stageHead=node('div',right,null,'fl-line fl-stage-head'),title=node('h3',stageHead);
      const jumps=node('div',stageHead,null,'fl-line');
      const jump=(target,focus)=>{target.scrollIntoView({block:'nearest',inline:'nearest'});focus?.focus({preventScroll:true});};
      act(jumps,t('视野与通道','Files'),()=>jump(rules,ruleTitle),'fluoJumpFiles');
      act(jumps,t('显示范围','Ranges'),()=>{
        const card=channelList.querySelector('.fl-channel.fl-focused')||channelList.querySelector('.fl-channel');
        (card||channelList).scrollIntoView({block:'center',inline:'nearest'});
        card?.querySelector('input[type=number]')?.focus({preventScroll:true});
      },'fluoJumpRanges');
      act(jumps,t('比例尺','Scale'),()=>jump(calibration,bar),'fluoJumpScale');
      const preview=node('div',right,null,'fl-preview','fluoPreview');
      const bottom=node('footer',dialog,null,'fl-foot'),msg=node('div',bottom,null,'fl-feedback');
      const status=node('p',msg,'',null,'fluoStatus');status.setAttribute('role','status');
      const pending=act(msg,'',()=>{},'fluoPending');pending.hidden=true;
      const confirm=input(msg,t('已核对每行来自同一视野，通道已配准，显示和标定适用于这些图像。','I verified matching fields, registered channels, display ranges and calibration.'),'checkbox',false,'fluoConfirm');
      const actions=node('div',bottom,null,'fl-line'),replace=input(actions,t('更新原组','Update group'),'checkbox',false,'fluoReplace');
      const keep=act(actions,t('加入画布','Add to canvas'),()=>run(apply),'fluoApply','primary');
      const browser=StudioScientificTiffBrowser.create(),signalOwner=new AbortController(),signal=signalOwner.signal;
      // Route only the focused loupe's arrows before the editor's document
      // guard blocks canvas shortcuts. Rebuilding rows leaves no handlers.
      const lensKeys=new WeakMap();
      window.addEventListener('keydown',event=>{
        if(!dialog.open||!dialog.contains(event.target)||event.isComposing||event.altKey||event.ctrlKey||event.metaKey)return;
        lensKeys.get(event.target)?.(event);
      },{capture:true,signal});
      let inputs=[],configs=new Map(),crops=new Map(),busy=false,plan=null,existing=null,notice='',timer,pendingCell=null,subset=null;
      let changeBar=false,changePitch=false,previewInk=false;
      const rowBars=new Map(),rowPitch=new Map(),pitchEdits=new Set(),panFields=new Set();
      let reuseReview=null,baseline='',restoring=false;
      const draftKey=active?.batch||'new';
      const drafts=sessionDrafts.get(owner)||new Map();
      sessionDrafts.set(owner,drafts);
      const savedDraft=drafts.get(draftKey);
      const sourceCards=new Map();
      // Persist IDs on new batches. For older projects seed each ID once
      // from the saved membership, before any label can be changed.
      const ranges=new Map(),regions=new Map(),draftIds=new Map();
      let fields=new Map(),colours=new Map(),previous=null,review=null;
      function initialiseBindings(){
        for(const r of inputs){
          if(!r.inputId)r.inputId=crypto.randomUUID();
          for(const [axis,key] of [['sample','fieldId'],['channel','channelId']]){
            if(!r[key])r[key]=inputs.find(x=>x[axis]===r[axis]&&x[key])?.[key]||crypto.randomUUID();
          }
        }
        fields=projectAxis(inputs,'sample','fieldId',draftIds);
        colours=projectAxis(inputs,'channel','channelId',draftIds);
        crops=new Map([...fields].filter(([,id])=>regions.has(id)).map(([name,id])=>[name,regions.get(id)]));
        configs=new Map();
        // Drop abandoned temporary settings; keep persistent originals through
        // temporary duplicate names, edits to one source and incomplete rows.
        const active=new Set([...fields.values(),...colours.values()]);
        for(const [k,id] of draftIds)if(draftIds.size>128&&!active.has(id)){ranges.delete(id);regions.delete(id);draftIds.delete(k);}
      }
      function cropField(sample,value){
        const id=fields.get(sample);
        if(value){regions.set(id,value);crops.set(sample,value);}
        else{regions.delete(id);crops.delete(sample);panFields.delete(id);}
        for(const [r,card] of sourceCards)if(r.sample===sample){
          const disclosure=card.querySelector('.fl-original');if(disclosure?.open)disclosure.ontoggle();
        }
        update();
      }
      function describe(r){
        const crop=crops.get(r.sample)||{x:0,y:0,w:r.width,h:r.height};
        const cfg=configs.get(r.channel),scale=r.pixelUm||rowPitch.get(fields.get(r.sample))||manual.valueAsNumber;
        const range=cfg?[cfg.low,cfg.high].join('–')+' · γ '+cfg.gamma+' · '+cfg.color+(cfg.include?' +':' −'):'—';
        return {sample:r.sample,channel:r.channel,fieldId:fields.get(r.sample),channelId:colours.get(r.channel),
          sha:r.sha,page:r.page,component:r.component,name:r.name,
          text:r.name+' · '+r.sample+' × '+r.channel+' · '+[crop.x,crop.y,crop.w,crop.h].join(', ')+' px · '+range+
            ' · '+(scale>0?scale+' μm/px':t('未标定','Uncalibrated'))};
      }
      function checkpoint(){
        if(!previous&&plan)previous=new Map(inputs.filter(r=>r.enabled).map(r=>[r.inputId,describe(r)]));
      }
      function changes(m){
        review=null;
        if(!previous||m.problems.length)return;
        const list=m.selected.map(r=>[previous.get(r.inputId),describe(r)]).filter(([a,b])=>a&&(
          a.sample!==b.sample||a.channel!==b.channel||a.fieldId!==b.fieldId||a.channelId!==b.channelId||
          a.sha!==b.sha||a.page!==b.page||a.component!==b.component));
        if(!list.length)return;
        const moved=list.some(([a,b])=>a.fieldId!==b.fieldId||a.channelId!==b.channelId||a.sha!==b.sha||a.page!==b.page||a.component!==b.component);
        const panel=node('details',preview,null,'fl-revision','fluoChanges');
        node('summary',panel,(moved?t('重新分配 · 核对受影响的原图','Reassigned · verify affected originals'):t('改名 · 保留视野与通道参数','Renamed · field and channel settings retained'))+' · '+list.length);
        node('p',panel,t('原图 · 视野 × 通道 · 裁剪 x, y, 宽, 高 · 显示范围与伽马 · 伪彩和参与合并状态 · 标定','File · field × channel · crop x, y, width, height · range and gamma · colour and merge inclusion · calibration'));
        for(const [a,b] of list){
          const pair=node('div',panel,null,'fl-pair');
          node('p',pair,t('原　','Before  ')+a.text);node('p',pair,t('现　','After  ')+b.text);
        }
        if(moved){
          panel.open=true;
          node('p',panel,t('重新组合的视野或通道从全幅或全范围开始。更换单个来源时，请检查沿用的参数和比例尺。','Regrouped fields or channels start with full crops or ranges. Check inherited settings and scale bars on replaced sources.'));
          review=input(preview,t('已逐项核对重新分配的图像与显示参数','I checked the reassigned images and display settings'),'checkbox',false,'fluoReviewChanges');
          review.onchange=refreshButton;
        }
        if(!list.some(([a,b])=>a.sha!==b.sha||a.page!==b.page||a.component!==b.component))act(panel,t('恢复原分组与名称','Restore original assignments'),()=>{
          for(const r of inputs){const a=previous.get(r.inputId);if(a){r.sample=a.sample;r.channel=a.channel;}}
          previous=null;render();
        },'fluoRestoreNames');
      }
      function rename(parent,axis,old){
        const field=axis==='sample',label=field?t('整行改名','Rename row'):t('整列改名','Rename column');
        const action=act(parent,label,()=>{
          const form=node('div',parent,null,'fl-line fl-rename-form'),text=input(form,label,'text',old);
          action.hidden=true;text.focus();text.select();
          const cancel=()=>{form.remove();action.hidden=false;action.focus();};
          const accept=()=>{
            const next=text.value.trim();
            if(old===next)return cancel();
            if(!nameOK(next)||inputs.some(r=>r[axis]===next)||!field&&merged.checked&&/^merge$/i.test(next)){
              text.setCustomValidity(t('请输入唯一名称，合并图保留 Merge。','Use a unique name. Merge is reserved for the composite.'));text.reportValidity();return;
            }
            checkpoint();for(const r of inputs)if(r[axis]===old)r[axis]=next;
            render();
            const focus=field?[...preview.querySelectorAll('.fl-group')].find(n=>n.dataset.sample===next):[...channelList.querySelectorAll('.fl-channel')].find(n=>n.dataset.channel===next);
            if(focus)jump(focus,focus.querySelector('.fl-rename'));
          };
          text.oninput=()=>text.setCustomValidity('');
          text.onkeydown=e=>{if(e.isComposing)return;if(e.key==='Enter'||e.key==='Escape'){e.preventDefault();e.stopPropagation();if(e.key==='Enter')accept();else cancel();}};
          act(form,t('应用','Apply'),accept,null,'fl-rename-apply');act(form,t('取消','Cancel'),cancel);
        },null,'fl-rename '+(field?'fl-rename-field':'fl-rename-channel'));
        action.setAttribute('aria-label',label+' · '+old);
      }
      function namedRows(){
        const eligible=inputs.filter(r=>r.enabled&&r.src.pages.length===1&&!r.src.ome&&inputs.filter(k=>k.enabled&&k.src===r.src).length===1);
        return eligible.map(r=>({r,parsed:parseRule(r.name,rule.value)})).filter(o=>o.parsed);
      }
      function rulePreview(){
        const matches=namedRows();ruleInfo.replaceChildren();
        for(const {r,parsed} of matches)node('p',ruleInfo,r.name+' → '+parsed.sample+' × '+parsed.channel);
        const skipped=inputs.filter(r=>r.enabled).length-matches.length;
        if(skipped)node('p',ruleInfo,skipped+t(' 项保持原样（多层、已拆分或未匹配）。',' unchanged (multi-plane, split or unmatched).'));
        if(!inputs.length)node('p',ruleInfo,t('先导入文件，然后核对分配预览。','Import files to preview assignments.'));
        assign.disabled=!matches.length;
      }
      function applyRule(){
        const matches=namedRows();if(!matches.length)return;
        checkpoint();
        const changed=new Set();
        for(const {r,parsed} of matches)if(r.sample!==parsed.sample){changed.add(r.sample);changed.add(parsed.sample);}
        // Crop and display ownership are resolved from source membership in renderChannels.
        for(const {r,parsed} of matches)Object.assign(r,parsed);
        preference=remember.checked?rule.value:'auto';
        try{if(remember.checked)localStorage.setItem(ruleKey,rule.value);else localStorage.removeItem(ruleKey);}catch{
          notice=t('无法在本机记住规则，仅本次有效。','Local storage unavailable. Pattern applies to this session only.');
        }
        if(changed.size)notice+=(notice?'\n':'')+t('已重新分配视野，请核对对应图像的裁剪。','Reassigned fields. Review the crops for those fields.');
        rules.open=false;render();
      }
      const planes=new Map(),sources=new Set();
      const needsReview=()=>review&&!review.checked||reuseReview&&!reuseReview.checked||
        plan?.revision?.cells.some(c=>c.title&&!c.title.linked&&!c.title.choice);
      function refreshButton(){
        keep.disabled=busy||!plan||!confirm.checked||!!needsReview();
        keep.textContent=replace.checked?t('更新组图','Update panels'):t('加入画布','Add to canvas');
        pending.hidden=!plan||!needsReview();
        if(!pending.hidden){
          const choice=[...preview.querySelectorAll('#fluoTitles select')].find(el=>!el.value);
          const source=review&&!review.checked;
          const target=choice||(source?review:reuseReview);
          pending.textContent=choice?t('定位待核对的手工标题','Review edited title'):source?t('定位重新分配的原图','Review reassigned sources'):t('定位相同像素的原图','Review matching pixels');
          pending.onclick=()=>{target.closest('.fl-review,.fl-check')?.scrollIntoView({block:'center'});target.focus({preventScroll:true});};
        }
        close.disabled=busy;
      }
      function signature(){
        return JSON.stringify([inputs.map(r=>[r.sha,r.page,r.component,r.enabled,r.sample,r.channel,r.unconfirmed]),[...ranges],[...regions],[...rowBars],
          [...rowPitch],[...pitchEdits],columnLabels.checked,manual.value,bar.value,merged.checked,mono.checked,clipping.checked,replace.checked,changeBar,changePitch]);
      }
      function forgetDraft(){drafts.delete(draftKey);savedNotice.hidden=true;savedNotice.replaceChildren();}
      function requestClose(){
        if(busy||restoring)return;
        if(inputs.length&&signature()!==baseline){
          drafts.set(draftKey,{
            rows:inputs.map(({src,name,sha,page,nativeHash,inputId,fieldId,channelId,sample,channel,component,enabled,unconfirmed})=>
              ({source:src.source,name,sha,page,nativeHash,inputId,fieldId,channelId,sample,channel,component,enabled,unconfirmed})),
            ranges,regions,draftIds,rowBars,rowPitch,pitchEdits,columnLabels:columnLabels.checked,previous,existing,manual:manual.value,bar:bar.value,changePitch,changeBar,
            merged:merged.checked,mono:mono.checked,clipping:clipping.checked,replace:replace.checked,rule:rule.value,notice
          });
        }
        dialog.close();
      }
      async function restoreDraft(draft){
        restoring=true;
        try{
          const loaded=new Map();
          show(t('正在本机恢复荧光草稿…','Restoring fluorescence draft locally…'));
          for(const saved of draft.rows){
            if(!loaded.has(saved.sha)){
              const src=await readFile(new File([await bytesFrom(saved.source)],saved.name),browser,signal);
              if(src.sha!==saved.sha)bad();
              sources.add(src);loaded.set(src.sha,src);
            }
            const item=await row(loaded.get(saved.sha),saved.page,saved);
            inputs.push({...item,inputId:saved.inputId,enabled:saved.enabled,unconfirmed:saved.unconfirmed});
          }
          for(const [key,map] of Object.entries({ranges,regions,draftIds,rowBars,rowPitch}))
            for(const [id,value] of draft[key])map.set(id,structuredClone(value));
          for(const id of draft.pitchEdits)pitchEdits.add(id);
          columnLabels.checked=draft.columnLabels;
          previous=draft.previous;notice=draft.notice;
          existing=draft.existing?.every(id=>base.order.includes(id)&&context.canReplace(id))?draft.existing:null;
          manual.value=draft.manual;bar.value=draft.bar;changePitch=draft.changePitch;changeBar=draft.changeBar;
          merged.checked=draft.merged;mono.checked=draft.mono;clipping.checked=draft.clipping;rule.value=draft.rule;
          replace.checked=!!existing&&draft.replace;
          savedNotice.hidden=false;
          node('span',savedNotice,t('已恢复本次会话的草稿。请重新核对，加入画布后再保存工程。','Draft restored for this session. Review and apply it before saving the project.'));
          act(savedNotice,t('放弃草稿','Discard draft'),()=>{
            if(!window.confirm(t('放弃草稿并回到画布原状？','Discard this draft and return to the placed panels?')))return;
            forgetDraft();reset();baseline=signature();if(active)run(loadGroup);
          },'fluoDiscardDraft');
          render();
        }catch(e){clear();render();throw e;}
        finally{restoring=false;}
      }
      const show=(text,error=false)=>{status.textContent=text;status.classList.toggle('fl-error',!!error);};
      async function run(fn){
        if(busy||signal.aborted)return;
        busy=true;work.disabled=true;right.inert=true;replace.disabled=true;refreshButton();
        try{await fn();}catch(e){if(!signal.aborted)show(e.message,true);}
        finally{busy=false;work.disabled=false;right.inert=false;replace.disabled=false;refreshButton();}
      }
      function clear(){
        for(const s of sources)if(s.sourceId)browser.release(s.sourceId);
        sources.clear();planes.clear();configs.clear();crops.clear();inputs=[];plan=null;existing=null;pendingCell=null;subset=null;
        regions.clear();ranges.clear();draftIds.clear();previous=null;review=null;fields.clear();colours.clear();
        rowBars.clear();rowPitch.clear();pitchEdits.clear();panFields.clear();manual.value=bar.value='';notice='';merged.checked=true;columnLabels.checked=mono.checked=clipping.checked=false;replace.checked=false;confirm.checked=false;
        changeBar=changePitch=reconfirm.checked=false;reconfirm.parentElement.hidden=true;bar.placeholder=t('选填','Optional');
      }
      function reset(){clear();render();}
      function purge(){
        const keys=new Set(inputs.map(r=>keyOf(r,r.page)));
        for(const [k]of planes)if(!keys.has(k))planes.delete(k);
        for(const s of sources)if(!inputs.some(r=>r.src===s)){if(s.sourceId)browser.release(s.sourceId);sources.delete(s);}
      }
      async function row(src,page,saved){
        const key=keyOf(src,page),meta=src.pages[page];
        if(!meta)bad();
        if(!planes.has(key)){
          const size=[...planes.values()].reduce((sum,p)=>sum+p.values.byteLength,0)+meta.width*meta.height*meta.samplesPerPixel*meta.bitsPerSample[0]/8;
          if(size>planesLimit)throw Error(t('本次解码超过 80 MB，请分组导入。','Decoded data exceeds 80 MB. Import smaller batches.'));
          planes.set(key,await readPlane(src,page,browser,signal));
        }
        const data=planes.get(key),position=data.position,parsed=filename(src.name);
        if(saved&&saved.nativeHash!==data.nativeHash)bad();
        const resolved=position&&src.ome.sizes.C>1;
        const sample=resolved?src.name.replace(/(?:\.ome)?\.tiff?$/i,''):parsed.sample;
        const channel=(position&&src.ome.channels[position.C]?.name?.trim())||(resolved?'C'+position.C:parsed.channel);
        return {...data,fieldId:saved?.fieldId,channelId:saved?.channelId,src,sha:src.sha,name:saved?.name||src.name,page,enabled:true,sample:saved?.sample??sample,channel:saved?.channel??channel,component:saved?.component??(data.samples===1?0:-1)};
      }
      async function importFiles(files,cell=null){
        if(cell&&(files.length!==1||cell.prior&&!inputs.includes(cell.prior)||!cell.prior&&inputs.some(r=>r.enabled&&r.sample===cell.sample&&r.channel===cell.channel))){
          show(t('请选择一个文件填入一个空格。','Choose one file per empty cell.'),true);return;
        }
        const errors=[];confirm.checked=false;
        for(const file of files){
          show(t('正在本机读取 ','Reading locally ')+file.name);
          try{
            if(inputs.length>=48||[...sources].reduce((sum,s)=>sum+s.source.bytes,0)+file.size>sourceLimit)throw Error(t('超过 48 个条目或 80 MB。','Limit of 48 entries or 80 MB.'));
            const src=await readFile(file,browser,signal);sources.add(src);
            const ome=src.ome;
            if(ome&&ome.sizes.C>6)throw Error(t('超过 6 个通道，请先导出需要的通道。','Over six channels. Export the required planes first.'));
            const selected=ome?src.pages.filter(p=>p.omePosition?.Z===0&&p.omePosition?.T===0):[src.pages[0]];
            if((cell&&selected.length!==1)||inputs.length+selected.length>48)throw Error(cell?
              t('补图请选择单通道文件，多通道文件请从左侧添加。','Fill a cell with a single channel. Import multichannel files from the sidebar.'):
              t('超过 48 个条目，请按完整视野分批。','Over 48 entries. Split by complete field.'));
            const added=[];
            for(const page of selected){
              const item=await row(src,page.index);
              if(cell){
                if(ome&&item.channel&&item.channel!==cell.channel)throw Error(t('通道与 OME 标注不同，请从左侧添加并核对。','Channel differs from OME metadata. Add from the sidebar and review.'));
                item.sample=cell.sample;item.channel=cell.channel;
              }else if(preference!=='auto'&&!ome&&src.pages.length===1){
                const parsed=parseRule(src.name,preference);if(parsed)Object.assign(item,parsed);
              }
              if(ome&&(ome.sizes.Z>1||ome.sizes.T>1)||!ome&&src.pages.length>1)item.unconfirmed=true;
              added.push(item);
            }
            if(cell?.prior){
              checkpoint();
              Object.assign(added[0],{fieldId:cell.prior.fieldId,channelId:cell.prior.channelId,inputId:cell.prior.inputId});
              inputs.splice(inputs.indexOf(cell.prior),1,...added);
              purge();
            }else inputs.push(...added);
            reconfirm.checked=false;
          }catch(e){if(signal.aborted)return;errors.push(file.name+' · '+e.message);purge();}
        }
        notice=errors.join('\n');render();
        if(cell&&!errors.length)focusSources(inputs.filter(r=>r.sample===cell.sample&&r.channel===cell.channel));
      }
      async function loadGroup(){
        const b=owner.fluorescence.batches[active.batch],loaded=new Map();
        show(t('正在核实原始图像…','Verifying originals…'));
        for(const r of b.inputs){
          if(!loaded.has(r.sha)){
            const src=await readFile(new File([await bytesFrom(sourceFor(owner,r.sha))],r.name),browser,signal);
            if(src.sha!==r.sha)bad();
            sources.add(src);loaded.set(r.sha,src);
          }
          inputs.push(await row(loaded.get(r.sha),r.page,r));
        }
        initialiseBindings();
        for(const c of b.channels)ranges.set(colours.get(c.name),{...c});
        crops=new Map(b.crops);
        for(const [sample,crop] of crops)regions.set(fields.get(sample),crop);
        manual.value=b.manual??'';bar.value=b.bar??'';merged.checked=b.merged;mono.checked=!!b.mono;clipping.checked=false;
        columnLabels.checked=!!b.columnLabels;
        for(const [sample,pitch] of b.rowPitch||[])rowPitch.set(fields.get(sample),pitch);
        const ids=base.order.filter(id=>context.info(id)?.batch===active.batch).sort((a,b)=>context.info(a).slot-context.info(b).slot);
        const expected=unique(inputs.map(r=>r.sample)).length*(b.channels.length+Number(b.merged));
        existing=ids.length===expected&&ids.every((id,i)=>context.info(id).slot===i&&context.canReplace(id))?ids:null;
        const current=ids.map(id=>measures(base.panels[id]));
        const lengths=unique(current.map(v=>v.scale?.length??null));
        bar.value=lengths.length===1?(lengths[0]??''):'';
        // Restore explicit row exceptions only if still backed by the live
        // bars. A later edit on the canvas takes precedence over the batch.
        if(existing&&Array.isArray(b.rowBars)&&b.rowBars.length&&b.rowBars.every(pair=>Array.isArray(pair)&&pair.length===2)){
          const saved=new Map(b.rowBars);
          if(current.every((v,i)=>{
            const name=context.info(ids[i]).sample;
            return (v.scale?.length??null)===(saved.has(name)?saved.get(name):b.bar);
          })){
            bar.value=b.bar??'';
            for(const [name,length] of saved)if(fields.has(name))rowBars.set(fields.get(name),length);
          }
        }
        if(lengths.length>1&&!rowBars.size)bar.placeholder=t('各图保留原尺长','Keep individual bars');
        if(existing){
          const unchanged=current.every((v,i)=>{
            const sample=context.info(ids[i]).sample,crop=crops.get(sample);
            const pitch=rowPitch.get(fields.get(sample))??b.manual;
            if(v.record?.method==='ome')return true;
            return pitch==null?v.width==null:!!crop&&v.width>0&&sameWidth(v.width,crop.w*pitch);
          });
          if(!unchanged){
            manual.value='';
            // The canvas may have been recalibrated after placement. Show
            // only a common, fully documented value for the entire field.
            rowPitch.clear();
            for(const [sample,key] of fields){
              const members=ids.filter(id=>context.info(id).sample===sample).map(id=>measures(base.panels[id]));
              if(!members.length||members.some(v=>!v.record||!v.width)||members.every(v=>v.record.method==='ome'))continue;
              if(crops.get(sample)?.w>0&&members.every(v=>sameWidth(v.width,members[0].width)))rowPitch.set(key,Number((members[0].width/crops.get(sample).w).toPrecision(14)));
            }
          }
        }
        replace.checked=!!existing;
        if(!existing){
          const fixed=ids.filter(id=>!context.canReplace(id)).map(id=>owner.panels.find(p=>p.id===id)?.name||id);
          notice=t('原组有锁定、对象关联或缺失面板。解除相关限制后可更新，也可以另加一组。','Locked, linked or missing panels. Resolve these first or add a new group.')+' '+fixed.join(' / ');
        }
        render();baseline=signature();
        const found=inputs.filter(r=>r.sample===active.sample&&(!active.channel||r.channel===active.channel));
        if(found.length)focusSources(found,false);
        const tile=[...preview.querySelectorAll('.fl-group')].find(el=>el.dataset.sample===active.sample);
        if(tile){tile.classList.add('fl-focused');tile.scrollIntoView({block:'nearest'});}
      }
      const remove=r=>{inputs=inputs.filter(item=>item!==r);purge();render();};
      function focusSources(list,focus=true){
        for(const [r,card] of sourceCards)card.classList.toggle('fl-focused',list.includes(r));
        const card=sourceCards.get(list[0]);if(!card)return;
        const target=card.querySelector('select,.fl-field input')||card.querySelector('input');
        jump(card,focus?target:null);
      }
      function sourcePreview(meta,r){
        const disclosure=node('details',meta,null,'fl-original');
        node('summary',disclosure,t('查看全幅','Full plane'));
        const content=node('div',disclosure);
        disclosure.ontoggle=()=>{
          content.replaceChildren();if(!disclosure.open)return;
          if(r.unconfirmed||r.component<0){node('p',content,t('先选择层面和分量。','Choose a plane and component.'));return;}
          const range=(1<<r.bits)-1,full={x:0,y:0,w:r.width,h:r.height};
          const frame=node('div',content,null,'fl-native-frame');
          frame.append(draw(displayPlane(r,r.component,full,{low:0,high:range,gamma:1,color:'#ffffff'},640)));
          const roi=crops.get(r.sample);
          if(roi){
            const outline=node('div',frame,null,'fl-roi');
            Object.assign(outline.style,{left:roi.x/r.width*100+'%',top:roi.y/r.height*100+'%',width:roi.w/r.width*100+'%',height:roi.h/r.height*100+'%'});
            node('p',content,'ROI · '+[roi.x,roi.y,roi.w,roi.h].join(', ')+' px');
          }
          node('p',content,t('原始平面 · 全幅灰度预览 ','Full native plane · grayscale ')+
            '0–'+range+' · γ = 1'+(r.samples===3?' · '+'RGB'[r.component]:''));
          jump(disclosure);
        };
        return disclosure;
      }
      function renderRows(){
        mapping.replaceChildren();sourceCards.clear();rulePreview();
        ruleTitle.textContent=t('按文件名批量分配','Assign from filenames')+(preference!=='auto'?' · '+t('已记住规则','Saved pattern'):'');
        if(notice){
          const d=node('div',mapping,notice,'fl-alert');
          act(d,t('知道了','Dismiss'),()=>{notice='';d.remove();update();});
        }
        if(!inputs.length)return;
        node('h3',mapping,t('1　核对视野与通道','1　Verify fields and channels'));
        node('p',mapping,t('可单独重新分配文件。仅改名称请用预览的整行改名或显示范围的整列改名。','Reassign individual files here. For labels only, rename a preview row or a range column.'));
        inputs.forEach((r,i)=>{
          const card=node('div',mapping,null,'fl-source'),header=node('div',card,null,'fl-line');
          sourceCards.set(r,card);
          const check=input(header,r.name,'checkbox',r.enabled);check.onchange=()=>{r.enabled=check.checked;render();};
          if(r.enabled&&nameOK(r.sample)&&nameOK(r.channel))act(header,t('换源','Replace'),()=>{
            pendingCell={sample:r.sample,channel:r.channel,prior:r};fill.click();
          },null,'fl-replace-source');
          act(header,'×',()=>remove(r)).setAttribute('aria-label',t('移除 ','Remove ')+r.name);
          const meta=node('div',card,null,'fl-line fl-meta');
          node('small',meta,r.width+' × '+r.height+' · '+r.bits+' bit'+(r.pixelUm?' · '+r.pixelUm+' μm/px':'')+(r.position?' · C'+r.position.C+' Z'+r.position.Z+' T'+r.position.T:''));
          const download=node('a',meta,t('原文件','Original'));download.href='#';download.title='SHA-256 '+r.sha;
          download.onclick=e=>{e.preventDefault();run(async()=>{
            const href=URL.createObjectURL(new Blob([await bytesFrom(r.src.source)]));
            const link=document.createElement('a');link.download=r.name;link.href=href;link.click();setTimeout(()=>URL.revokeObjectURL(href),30000);
          });};
          if(!r.enabled)return;
          if(r.src.pages.length>1){
            const choices=r.src.pages.filter(p=>p.supported&&(!r.src.ome||p.omePosition?.C===r.position.C)).map(p=>[p.index,t('页 ','Page ')+(p.index+1)+(p.omePosition?' · C'+p.omePosition.C+' Z'+p.omePosition.Z+' T'+p.omePosition.T:'')]);
            if(r.unconfirmed)choices.unshift(['',t('请选择层面','Choose plane')]);
            const choice=select(meta,t('层面','Plane'),choices,r.unconfirmed?'':r.page);
            choice.onchange=()=>run(async()=>{
              try{
                if(choice.value===''){r.unconfirmed=true;return;}
                const data=await row(r.src,Number(choice.value));
                checkpoint();
                inputs[i]={...data,inputId:r.inputId,fieldId:r.fieldId,channelId:r.channelId,sample:r.sample,channel:r.channel,component:r.samples===data.samples?r.component:data.component};
                regions.delete(fields.get(r.sample));
              }finally{purge();render();}
            });
            if(!r.src.ome||choices.length>1)act(meta,t('加一层','Add plane'),()=>{if(inputs.length<48){inputs.splice(i+1,0,{...r,inputId:null,unconfirmed:true});render();}});
          }
          const original=sourcePreview(meta,r);
          const fields=node('div',card,null,'fl-line');
          const sample=input(fields,t('视野 / 样本','Field / sample'),'text',r.sample),channel=input(fields,t('通道','Channel'),'text',r.channel);
          sample.dataset.flSample=i;channel.dataset.flChannel=i;
          sample.oninput=channel.oninput=()=>{checkpoint();original.open=false;r.sample=sample.value.trim();r.channel=channel.value.trim();schedule(true);};
          if(r.samples===3){
            const component=select(fields,t('RGB 分量','Component'),[[-1,t('分量','Component')],[0,'R'],[1,'G'],[2,'B']],r.component);
            component.onchange=()=>{checkpoint();original.open=false;r.component=Number(component.value);update();};
            act(meta,t('加分量','Add component'),()=>{if(inputs.length<48){inputs.splice(i+1,0,{...r,inputId:null,channelId:null,component:-1,channel:''});render();}});
          }
        });
      }
      function renderChannels(){
        previewInk=false;
        initialiseBindings();
        channelList.replaceChildren();const m=matrix(inputs);
        if(!m.channels.length)return;
        node('h3',channelList,t('2　统一各通道原生显示窗','2　Set shared native ranges'));
        node('p',channelList,t('同一通道的各行共用显示范围。上下限之间按 1/γ 映射，仅用于显示。','One range per channel across all rows. Gamma uses 1/γ for display only.'));
        for(const [index,name] of m.channels.entries()){
          if(!nameOK(name))continue;
          const bits=m.bits.get(name),max=(1<<bits)-1;
          const id=colours.get(name);
          if(ranges.get(id)?.bits!==bits)ranges.set(id,{name,bits,color:channelColor(name,index),low:0,high:max,gamma:1,include:true});
          const saved=ranges.get(id);saved.name=name;configs.set(name,saved);
          const cfg=configs.get(name),row=node('div',channelList,null,'fl-channel'),head=node('div',row,null,'fl-line');
          const color=input(head,name,'color',cfg.color);
          row.dataset.channel=name;rename(head,'channel',name);
          if(active?.channel===name)row.classList.add('fl-focused');
          const enabled=input(head,t('参与合并','Merge'),'checkbox',cfg.include);
          const fields=node('div',row,null,'fl-line');
          const low=input(fields,t('下限','Min'),'number',cfg.low),high=input(fields,t('上限','Max'),'number',cfg.high),gamma=input(fields,'γ','number',cfg.gamma);
          for(const control of [low,high]){control.min='0';control.max=max;}
          gamma.min='.1';gamma.max='10';
          const adjust=()=>{
            Object.assign(cfg,{color:color.value,low:low.valueAsNumber,high:high.valueAsNumber,gamma:gamma.valueAsNumber,include:enabled.checked});
            schedule();
          };
          for(const control of [low,high,gamma,color,enabled])control.oninput=adjust;
          act(head,t('同通道全范围','Shared min/max'),()=>{
            const ranges=inputs.filter(r=>r.enabled&&r.channel===name&&r.component>=0).map(r=>extent(r,r.component));
            if(!ranges.length)return;
            const lo=Math.min(...ranges.map(p=>p[0])),hi=Math.max(...ranges.map(p=>p[1]));
            low.value=lo<hi?lo:0;high.value=lo<hi?hi:max;adjust();
          });
        }
      }
      function reviewColours(m){
        const {conflicts,changes}=mergeColours(m.channels);
        const names=conflicts.flat();
        for(const card of channelList.querySelectorAll('.fl-channel')){
          card.classList.toggle('fl-same-colour',names.includes(card.dataset.channel));
          if(names.includes(card.dataset.channel))card.querySelector('input[type=color]').setAttribute('aria-describedby','fluoMergeHint');
        }
        if(!conflicts.length){previewInk=false;return;}
        const box=node('div',preview,null,'fl-review fl-colours','fluoMergeColours');
        const hint=node('div',box,null,null,'fluoMergeHint');hint.setAttribute('role','status');
        node('strong',hint,previewInk?t('预览配色 · 未应用','Colour preview · not applied'):t('合并图中有同色通道','Some channels share a merge colour'));
        node('p',hint,conflicts.map(group=>group.join(' / ')).join(' · ')+t('　同色无法区分来源。请先核实通道是否独立采集，伪彩只影响显示。',' · Colour alone cannot distinguish these sources. Verify separate acquisition. Pseudocolour affects display only.'));
        const controls=node('div',box,null,'fl-line');
        if(!previewInk){
          act(controls,t('预览区分配色','Preview distinct colours'),()=>{previewInk=true;update();},'fluoTryColours');
          node('small',controls,t('也可保留原色继续','You can also keep the current colours'));
          return;
        }
        m.channels=m.channels.map(cfg=>{
          if(!changes.has(cfg.name))return cfg;
          const color=changes.get(cfg.name);
          const chip=node('span',controls,cfg.name+' '+color,'fl-colour-chip');
          chip.style.setProperty('--chip',color);
          return {...cfg,color};
        });
        act(controls,t('采用配色','Apply colours'),()=>{
          for(const [name,color] of changes)configs.get(name).color=color;
          renderChannels();update();
        },'fluoAcceptColours','primary');
        act(controls,t('保留原色','Keep original colours'),()=>{previewInk=false;update();},'fluoKeepColours');
        confirm.disabled=true;
      }
      function settings(){
        const selected=inputs.filter(r=>r.enabled);
        const cfg={manual:manual.value?manual.valueAsNumber:null,bar:bar.value?bar.valueAsNumber:null,crops};
        const perField=new Map([...fields].filter(([,id])=>rowPitch.has(id)).map(([sample,id])=>[sample,rowPitch.get(id)]));
        const m=matrix(inputs,{...cfg,bar:null,rowPitch:perField});
        if(selected.some(r=>r.unconfirmed))m.problems.unshift(t('请逐项选择原生层面。OME 的 Z/T 编号从 0 开始。','Choose each native plane. OME Z/T indices start at zero.'));
        if(merged.checked&&m.channels.some(name=>/^merge$/i.test(name)))m.problems.push(t('Merge 是合并图名称，请重命名单通道或取消合并。','Merge is reserved for the composite. Rename the channel or disable merging.'));
        for(const v of [manual,bar])if(v.validity.badInput||v.value&&!(v.valueAsNumber>0))m.problems.push(t('请填写正数或留空。','Enter a positive value or leave blank.'));
        const channels=m.channels.map(name=>configs.get(name));
        for(const c of channels)if(!c||!/^#[0-9a-f]{6}$/i.test(c.color)||!Number.isFinite(c.low)||!(c.low>=0&&c.high>c.low&&c.high<(1<<c.bits)&&c.gamma>=.1&&c.gamma<=10))
          m.problems.push(t('请核对通道的显示上下限和 γ（0.1–10）。','Check channel ranges and γ (0.1–10).'));
        const include=channels.filter(c=>c?.include);
        if(merged.checked&&include.length<2)m.problems.push(t('请勾选至少两个通道参与合并，或关闭合并图。','Choose at least two channels to merge, or turn off merge.'));
        const cols=channels.length+Number(merged.checked),rows=m.groups.length;
        const count=cols*rows,old=replace.checked?existing:null;
        if(cols>6||count+(old||context.blank?0:base.order.length)>24||!old&&!context.blank&&context.grid.rows+rows>24)
          m.problems.push(t('画布容量不足（最多 6 列、24 张小图），请分批或新建组图。','Not enough space (6 columns, 24 panels). Split the batch or start a new figure.'));
        if(old&&(old.length!==count||cols!==context.columns))m.problems.push(t('通道或视野数有变化，请取消“更新原组”。','The grid size changed. Uncheck Update group.'));
        if(!old&&!context.blank&&context.fixed)m.problems.push(t('当前画布有固定边界或锁定对象，建议新建组图。','This canvas has fixed bounds or locks. Start a new figure.'));
        for(const g of m.groups){
          const ratio=g.crop.h/g.crop.w;
          if(ratio>39||ratio<.03)m.problems.push(t('裁剪范围过窄，请扩大裁剪范围。','Crop is too narrow. Enlarge it.'));
          const key=fields.get(g.sample);
          g.ownBar=rowBars.has(key);g.bar=g.ownBar?rowBars.get(key):cfg.bar;
          g.changePitch=pitchEdits.has(key)||changePitch&&!rowPitch.has(key);
        }
        if(m.groups.reduce((n,g)=>n+g.crop.w*g.crop.h*cols,0)>64000000)m.problems.push(t('本次输出超过 6400 万像素，请裁剪后再试。','Output exceeds 64 megapixels. Crop or split the batch.'));
        const revision=old&&!m.problems.length?reeditPlan(context,old,m.groups,m.channels,{
          merged:merged.checked,selected,bar:cfg.bar,changeBar,changePitch,confirmSource:reconfirm.checked,inlineBars:true,columnLabels:columnLabels.checked
        }):null;
        if(revision)m.problems.push(...revision.issues);
        for(const [index,g]of m.groups.entries()){
          const cells=revision?.cells.slice(index*cols,(index+1)*cols);
          g.barIssue=cells?unique(cells.map(c=>c.barIssue).filter(Boolean)).join(' · '):barError(g.widthUm,g.bar,g.crop);
        }
        return {...m,...cfg,cols,rows,old,channels,selected,merged:merged.checked,mono:mono.checked,revision,perField,columnLabels:columnLabels.checked};
      }
      function cellMatrix(m){
        const fields=unique(m.selected.map(r=>r.sample)).filter(nameOK);
        const channels=unique(m.selected.map(r=>r.channel)).filter(nameOK);
        if(!fields.length||!channels.length||channels.length>6)return;
        node('p',preview,t('格内为全幅灰度缩略图。点击定位来源，重复格可再次点击逐项查看。','Full-plane grayscale thumbnails. Select a cell to locate its source. Click duplicates again to cycle through them.'));
        const grid=node('div',preview,null,'fl-matrix','fluoMatrix');
        grid.style.setProperty('--fl-count',channels.length);
        node('strong',grid,t('视野','Field'));
        for(const name of channels)node('strong',grid,name);
        for(const sample of fields){
          node('strong',grid,sample);
          for(const channel of channels){
            const items=m.selected.filter(r=>r.sample===sample&&r.channel===channel);
            const conflict=items.some(r=>m.selected.some(k=>k!==r&&r.sha===k.sha&&r.page===k.page&&r.component===k.component));
            const missing=!items.length,duplicate=items.length>1||conflict;
            const label=missing?t('+ 补图','+ Add'):duplicate?t('重复','Duplicate')+(items.length>1?' × '+items.length:''):
              items[0].unconfirmed||items[0].component<0?t('待选择','Choose'):t('定位','Locate');
            let next=0;
            const matches=conflict?m.selected.filter(r=>items.some(k=>k.sha===r.sha&&k.page===r.page&&k.component===r.component)):items;
            const button=act(grid,label,()=>{
              if(missing){pendingCell={sample,channel};fill.click();return;}
              focusSources(matches.slice(next).concat(matches.slice(0,next)));next=(next+1)%matches.length;
            },null,missing?'fl-missing':duplicate?'fl-duplicate':'fl-locate');
            button.dataset.sample=sample;button.dataset.channel=channel;
            button.setAttribute('aria-label',sample+' × '+channel+' · '+label);
            button.title=missing?t('点击或拖入单个通道文件','Click or drop a single-channel file'):matches.map(r=>r.name).join('\n');
            if(!missing&&!duplicate&&!items[0].unconfirmed&&items[0].component>=0){
              const r=items[0],crop={x:0,y:0,w:r.width,h:r.height};
              const thumbnail=draw(displayPlane(r,r.component,crop,{low:0,high:(1<<r.bits)-1,gamma:1,color:'#ffffff'},88));
              const image=document.createElement('img');image.alt='';image.src=thumbnail.toDataURL('image/png');image.draggable=false;
              button.replaceChildren(image);node('span',button,r.name);
            }
            button.ondragover=e=>{e.preventDefault();e.stopPropagation();button.classList.add('fl-focused');};
            button.ondragleave=()=>button.classList.remove('fl-focused');
            button.ondrop=e=>{
              e.preventDefault();e.stopPropagation();button.classList.remove('fl-focused');
              if(!missing){focusSources(matches);show(t('此格已有原图，请核对后先移除。','This cell is occupied. Review it before removing the source.'),true);return;}
              const files=[...e.dataTransfer.files];run(()=>importFiles(files,{sample,channel}));
            };
          }
        }
      }
      function splitAdvice(m){
        if(m.old||m.cols>6||!m.rows||m.cols<1)return;
        const chunks=splitFields(m.groups,m.cols,context.blank?24:24-base.order.length,context.blank?24:24-context.grid.rows);
        if(chunks.length<2)return;
        node('p',preview,t('建议按完整视野分批。选择一批只会暂时取消其余视野的勾选，加入后会关闭窗口。','Split by complete fields. Choosing a batch unchecks other fields temporarily. Adding closes this window.'));
        const choices=node('div',preview,null,'fl-batches');
        chunks.forEach((fields,i)=>{
          const part=act(choices,(i+1)+' · '+fields.join(' / '),()=>{
            subset=inputs.filter(r=>r.enabled);
            for(const r of subset)r.enabled=fields.includes(r.sample);
            render();
          });
          part.dataset.part=String(i);
        });
      }
      let refreshChannels=false;
      function schedule(resetChannels=false){
        // Avoid a checked-then-unchecked flash while the preview is being rebuilt.
        previewInk=false;
        const previousColours=preview.querySelector('#fluoMergeColours');
        if(previousColours)previousColours.inert=true;
        confirm.disabled=true;
        plan=null;confirm.checked=false;refreshButton();clearTimeout(timer);
        refreshChannels||=resetChannels;
        timer=setTimeout(()=>{if(refreshChannels)renderChannels();refreshChannels=false;update();},140);
      }
      function render(){clearTimeout(timer);reconfirm.checked=false;refreshChannels=false;renderRows();renderChannels();update();}
      function reviewTitles(m){
        const cells=m.revision?.cells.filter(c=>c.title)||[];
        if(!cells.length)return;
        const box=node('div',preview,null,'fl-review','fluoTitles');
        node('strong',box,t('画布标题与组图名称','Canvas titles and panel names'));
        for(const cell of cells){
          const {text,suggestion,linked}=cell.title;
          const pair=node('div',box,null,'fl-pair');
          node('p',pair,t('画布文字　','Canvas text  ')+text);
          node('p',pair,(linked?t('将同步为　','Will update to  '):t('组图名称　','Panel name  '))+suggestion);
          if(!linked){
            const choice=select(pair,suggestion,[
              ['',t('手工标题，请选用哪一项','Edited title — select an action')],
              ['sync',t('同步为组图名称','Use panel name')],['keep',t('已核对，保留手工标题','Verified, keep custom title')]
            ],'');
            choice.onchange=()=>{cell.title.choice=choice.value;confirm.checked=false;refreshButton();};
          }
        }
      }
      function reviewPixels(m){
        const duplicates=reusedPlanes(m.selected);
        if(!duplicates.length)return;
        const box=node('div',preview,null,'fl-review','fluoReuse');
        node('strong',box,t('检测到相同原始像素，请核对来源','Matching source pixels — review the files'));
        node('p',box,t('不同文件或页的解码像素完全相同。请核实是否为预期复用或空白图。','Decoded planes match across files or pages. Check for intentional reuse or blank frames.'));
        for(const list of duplicates){
          const pair=node('div',box,null,'fl-reuse-list');
          for(const r of list){
            const button=act(pair,'',()=>focusSources([r]));
            const thumb=draw(displayPlane(r,r.component,{x:0,y:0,w:r.width,h:r.height},{low:0,high:(1<<r.bits)-1,gamma:1,color:'#ffffff'},112));
            const img=node('img',button);img.alt='';img.src=thumb.toDataURL();
            node('span',button,r.sample+' · '+r.channel);node('small',button,r.name+' · '+t('页 ','Page ')+(r.page+1));
          }
        }
        reuseReview=input(box,t('已核对上述原图，保留这些位置','I verified these sources and their placement'),'checkbox',false,'fluoReuseConfirm');
        reuseReview.onchange=()=>{confirm.checked=false;refreshButton();};
      }
      function barControls(g,row,meta){
        const key=fields.get(g.sample);
        const panel=node('div',row,null,'fl-row-bar');
        panel.hidden=!g.barIssue&&!g.ownBar;
        if(g.barIssue){
          node('p',panel,g.sample+' · '+g.barIssue,'fl-alert');
          row.classList.add('fl-invalid-scale');
        }
        const line=node('div',panel,null,'fl-line');
        const field=input(line,t('本行尺长（μm）','Row bar (μm)'),'number',g.visibleBar??'');
        field.placeholder=g.mixedBars?t('各图尺长不同','Mixed lengths'):t('留空不加尺','Blank for no bars');
        const accept=()=>{
          if(field.validity.badInput||field.value&&!(field.valueAsNumber>0)){
            field.setCustomValidity(t('请填正数或留空。','Enter a positive value or leave blank.'));field.reportValidity();return;
          }
          rowBars.set(key,field.value?field.valueAsNumber:null);update();
        };
        field.oninput=()=>{
          field.setCustomValidity('');
          // A pending edit must neither commit the previous length nor
          // disappear when another field refreshes the preview.
          if(!field.validity.badInput)rowBars.set(key,field.value?field.valueAsNumber:null);
          plan=null;confirm.checked=false;refreshButton();
          show(t('按 Enter 或点「仅改本行」预览新尺长。','Press Enter or select Set row to preview the bar.'));
        };
        field.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();accept();}};
        act(line,t('仅改本行','Set row'),accept,null,'fl-set-row-bar');
        if(g.ownBar)act(line,t('恢复原设置','Reset row'),()=>{rowBars.delete(key);update();},null,'fl-reset-row-bar');
        if(panel.hidden)act(meta,t('本行比例尺','Row bar'),()=>{panel.hidden=false;jump(panel,field);field.select();});
        else if(!g.widthUm&&!g.ownBar)act(line,t('补充标定','Calibrate'),()=>jump(calibration,manual));
      }
      function update(){
        confirm.disabled=false;
        for(const card of channelList.querySelectorAll('.fl-same-colour')){
          card.classList.remove('fl-same-colour');
          card.querySelector('input[type=color]').removeAttribute('aria-describedby');
        }
        barScope.hidden=true;exceptions.textContent='';
        plan=null;reuseReview=null;confirm.checked=false;preview.replaceChildren();refreshButton();
        const empty=!inputs.length;display.hidden=confirm.parentElement.hidden=jumps.hidden=empty;
        close.textContent=empty?t('关闭','Close'):t('关闭 · 会话暂存','Close · session draft');
        replace.parentElement.hidden=!existing;
        title.textContent=empty?t('先选择同一批次的通道图像','Choose a set of channel images'):t('3　预览并同步裁剪','3　Preview and crop by field');
        if(empty){
          node('div',preview,t('拖入原始通道图像，按样本排入网格。\n不推断缺失通道，不按单图拉伸信号。','Drop source images to arrange rows by field.\nMissing channels are never inferred. No per-image normalization.'),'fl-empty');
          show(t('仅在本机处理 · 保留原始文件','Processed locally · originals retained'));return;
        }
        const m=settings();
        const overrides=m.groups.filter(g=>g.ownBar);
        const mixed=!changeBar&&m.revision&&m.revision.changes.some(c=>c.bar!==m.bar)&&!overrides.length;
        if(overrides.length||mixed){
          barScope.hidden=false;
          const names=overrides.map(g=>g.sample);
          exceptions.textContent=mixed?t('保留各图尺长，输入默认值可统一。','Individual lengths kept. Set a default to unify.'):
            names.length+t(' 行单独设置 · ',' row overrides · ')+names.slice(0,2).join(' / ')+(names.length>2?' …':'');
          exceptions.title=names.join(' / ');
          unify.hidden=!!mixed;unify.disabled=!(bar.valueAsNumber>0);
          unify.textContent=unify.disabled?t('先填默认尺长','Enter a length'):t('全部改为 ','Set all to ')+bar.valueAsNumber+' μm';
        }
        changes(m);
        reconfirm.parentElement.hidden=!m.revision?.sourceCount||!m.manual&&!m.perField.size;
        if(m.revision){
          const revision=m.revision,fields=[
            t('原位更新','Update in place'),t('更换来源 ','New sources ')+revision.sourceCount,
            t('裁剪变化 ','Recropped ')+revision.cropCount,t('同步放大图 ','Linked insets ')+revision.insetCount
          ];
          const audit=node('details',preview,null,'fl-revision','fluoRevision');
          node('summary',audit,fields.join(' · '));
          for(const entry of revision.changes||[]){
            const cell=revision.cells[entry.slot],name=owner.panels.find(p=>p.id===cell.id)?.name||cell.id;
            const describe=(width,bar)=>width?Number(width.toPrecision(8))+' μm / '+(bar?bar+' μm':'—'):t('未标定','Uncalibrated');
            node('p',audit,name+' · '+(entry.kind==='replace-source'?t('更换来源','Source changed'):entry.kind==='crop'?t('裁剪改变','Crop changed'):t('原平面','Same plane'))+
              t(' · 全宽 / 尺长 ',' · Width / bar ')+describe(entry.beforeWidth,entry.beforeBar)+' → '+describe(entry.width,entry.bar));
          }
          if(revision.sourceCount||revision.cropCount)node('p',preview,t('来源或裁剪已改变。请展开上方对照，确认标定、选区和图像归属。','Source or crop changed. Expand the comparison above to verify calibration, ROI and attribution.'),'fl-note');
        }
        if(subset)act(preview,t('恢复分批前的勾选','Restore preceding selection'),()=>{
          for(const r of subset)if(inputs.includes(r))r.enabled=true;subset=null;render();
        },'fluoRestoreBatch');
        if(m.problems.length){
          previewInk=false;
          title.textContent=t('3　核对映射，点空格补图','3　Review mapping and fill blanks');
          splitAdvice(m);
          cellMatrix(m);
          const alerts=unique(m.problems);
          for(const issue of alerts.slice(0,6))node('p',preview,issue,'fl-alert');
          if(alerts.length>6){
            const more=node('details',preview);
            node('summary',more,t('其余提示','More issues')+' · '+(alerts.length-6));
            for(const issue of alerts.slice(6))node('p',more,issue,'fl-alert');
          }
          if(crops.size)act(preview,t('还原全部裁剪','Reset all crops'),()=>{regions.clear();crops.clear();update();});
          if(rowPitch.size)act(preview,t('撤销按行补充标定','Reset field overrides'),()=>{rowPitch.clear();pitchEdits.clear();reconfirm.checked=false;update();});
          show(t('请核对提示。当前工程没有改动。','Check the issues. Your project is unchanged.'),true);return;
        }
        m.expandedTitles=!!(m.old&&m.columnLabels&&titleLayout(owner,base).get(m.old[0])?.expanded);
        if(m.expandedTitles)
          node('p',preview,t('画布已改变行列或标题，画布和导出将补全自动标题。恢复原行列与表头后可精简。','The layout or headings changed. Automatic titles expand on the canvas and in exports until the original grid and headings return.'),'fl-title-hint');
        if(m.merged)reviewColours(m);
        reviewTitles(m);reviewPixels(m);
        const shared=m.groups.map(g=>g.sample);
        for(const row of channelList.querySelectorAll('.fl-channel')){
          const cfg=configs.get(row.dataset.channel);if(!cfg)continue;
          const scope=row.querySelector('.fl-range-scope')||node('small',row,null,'fl-range-scope');
          scope.textContent=t('显示范围同步 ','Display range across ')+shared.length+
            (shared.length===1?t(' 个视野',' field'):t(' 个视野',' fields'))+
            (m.merged&&cfg.include?(shared.length===1?t('和对应合并图',' and its merge'):t('和对应合并图',' and their merges')):'');
          scope.title=shared.join(' · ');
        }
        node('p',preview,t('拖动框选区域，同一行同步预览和裁剪。','Drag a region to preview and crop only this row.'));
        node('p',preview,t('直方图按裁剪区全部原始像素统计，纵轴为对数。低于和高于指超出显示范围，不等于采集饱和。','Histograms use all native pixels in each crop on a log count scale. Outside the display window does not imply detector saturation.'));
        if(clipping.checked)node('p',preview,t('单通道预览中，蓝色低于下限，橙色高于上限。缩略图按面积混合标记，精确数量请看直方图。标记不进入成图。','Single-channel preview only. Blue is below range, orange above. Thumbnails blend markers by area. See histogram counts for exact totals. Markers are never exported.'),'fl-alert');
        for(const g of m.groups)previewRow(g,m);
        const invalid=m.groups.filter(g=>g.barIssue);
        if(invalid.length){
          const labels=invalid[0].sample.slice(0,28)+(invalid.length>1?' +'+(invalid.length-1):'');
          show(t('请核对行内比例尺，超限尺暂不显示。','Review row bars. Invalid bars are hidden. ')+labels,true);
          const target=preview.querySelector('.fl-invalid-scale');
          act(status,t('定位','Locate'),()=>jump(target.querySelector('.fl-row-bar'),target.querySelector('.fl-row-bar input')));
          return;
        }
        if(previewInk){
          show(t('仅预览，选择采用配色或保留原色后再确认。','Preview only. Apply the colours or keep the originals before confirming.'));
          act(status,t('定位','Locate'),()=>jump(preview.querySelector('#fluoMergeColours'),preview.querySelector('#fluoAcceptColours')));
          return;
        }
        plan=m;
        const count=m.rows*m.cols;
        show(m.rows+(m.rows===1?t(' 个视野 · ',' field · '):t(' 个视野 · ',' fields · '))+count+
          (count===1?t(' 张小图 · 生成后可一次撤销',' panel · one undo'):t(' 张小图 · 生成后可一次撤销',' panels · one undo'))+
          (m.old?t(' · 更新原组',' · update group'):context.blank?'':t(' · 追加到底部',' · append below')));
        refreshButton();
      }
      function layers(g,m,edge,visit){
        const reduced=edge&&Math.max(g.crop.w,g.crop.h)>edge,combined=[];
        let sum=null;
        for(const cfg of m.channels){
          const r=g.row.find(r=>r.channel===cfg.name),included=m.merged&&cfg.include;
          const clipped=!!edge&&clipping.checked;
          const single=renderDisplay([{plane:r,component:r.component,cfg:m.mono?{...cfg,color:'#ffffff'}:cfg}],g.crop,edge,clipped);
          if(included){
            if(reduced)combined.push({plane:r,component:r.component,cfg});
            else sum=merge(sum,m.mono||clipped?displayPlane(r,r.component,g.crop,cfg):single);
          }
          visit(single,cfg.name,r,cfg);
        }
        if(combined.length)sum=renderDisplay(combined,g.crop,edge);
        if(sum)visit(sum,null);
      }
      function fieldCalibration(g,row,meta){
        const key=fields.get(g.sample),custom=rowPitch.has(key);
        const value=g.pitch?Number(g.pitch.toPrecision(10))+' μm/px':t('补充标定','Calibrate');
        if(g.method==='ome'){node('small',meta,'OME · '+value);return;}
        const area=node('div',row,null,'fl-line fl-pitch-edit');area.hidden=true;
        const edit=input(area,t('本视野（μm/像素）','This field (μm/px)'),'number',g.pitch??'');
        const toggle=act(meta,(custom?t('本行 ','Row '):'')+value,()=>{
          if(!area.hidden)return update();
          area.hidden=false;toggle.setAttribute('aria-expanded','true');
          jump(area,edit);edit.select();
        },null,'fl-pitch-toggle');
        toggle.setAttribute('aria-expanded','false');
        const accept=()=>{
          const v=edit.valueAsNumber;
          if(!(v>0&&Number.isFinite(v)&&v*g.crop.w>=1e-9&&v*g.crop.w<=1e12)){
            edit.setCustomValidity(t('请按采集记录输入有效的正数。','Enter a valid positive pixel size from acquisition records.'));edit.reportValidity();return;
          }
          if(g.row.some(r=>r.pixelUm>0&&Math.abs(r.pixelUm-v)>r.pixelUm*1e-9)){
            edit.setCustomValidity(t('与本行 OME 标定不符。','This conflicts with the OME calibration.'));edit.reportValidity();return;
          }
          rowPitch.set(key,v);pitchEdits.add(key);reconfirm.checked=false;update();
        };
        edit.oninput=()=>{edit.setCustomValidity('');plan=null;confirm.checked=false;refreshButton();
          show(t('按 Enter 或点「应用到本行」核对标定。','Press Enter or select Apply to row to check the calibration.'));};
        edit.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();accept();}};
        act(area,t('应用到本行','Apply to row'),accept,null,'fl-pitch-apply');
        if(custom&&(!replace.checked||manual.valueAsNumber>0))act(area,manual.valueAsNumber>0?t('使用统一标定','Use common scale'):t('取消本行设置','Reset field'),()=>{
          rowPitch.delete(key);pitchEdits.add(key);reconfirm.checked=false;update();
        });
        act(area,t('取消','Cancel'),update);
      }
      function previewRow(g,m){
        const row=node('div',preview,null,'fl-group'),meta=node('div',row,null,'fl-line fl-meta');
        row.dataset.sample=g.sample;
        node('strong',meta,g.sample);
        let slot=m.groups.indexOf(g)*m.cols;
        node('small',meta,g.crop.w+' × '+g.crop.h+' px'+(m.revision?'':' · '+(g.widthUm?(g.method==='ome'?'OME ':'')+g.widthUm+' μm':t('未标定','Uncalibrated'))));
        fieldCalibration(g,row,meta);
        rename(meta,'sample',g.sample);
        const full=g.row[0],c=g.crop,cropped=c.w<full.width||c.h<full.height;
        const field=fields.get(g.sample);
        let pan=cropped&&panFields.has(field),native=false;
        const surfaces=[];
        const compare=act(meta,t('原图对照','Compare source'),()=>{
          native=!native;
          row.classList.toggle('fl-native',native);
          compare.setAttribute('aria-pressed',String(native));
          compare.textContent=native?t('返回显示图','Back to display'):t('原图对照','Compare source');
          redraw(c);
          if(magnify)inspectPixel(pixelX,pixelY);else scope.textContent=description();
        },null,'fl-compare');
        compare.setAttribute('aria-pressed','false');
        let magnify=false,pixelX=Math.floor(c.w/2),pixelY=Math.floor(c.h/2);
        const lens=act(meta,t('像素放大','Pixel loupe'),()=>{
          magnify=!magnify;
          if(magnify&&pan){
            pan=false;panFields.delete(field);row.classList.remove('fl-pan');
            meta.querySelector('.fl-pan-toggle')?.setAttribute('aria-pressed','false');
          }
          lens.setAttribute('aria-pressed',String(magnify));
          row.classList.toggle('fl-magnify',magnify);
          for(const obj of surfaces){
            if(!obj.plane)continue;
            if(!magnify){obj.zoom.remove();obj.zoom=null;continue;}
            obj.zoom=node('div',null,null,'fl-lens');
            obj.surface.after(obj.zoom);
          }
          if(magnify)inspectPixel(pixelX,pixelY);else resetCursor();
        },null,'fl-lens-toggle');
        lens.setAttribute('aria-pressed','false');
        lensKeys.set(lens,e=>{
          if(!magnify)return;
          const step={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
          if(!step)return;
          e.preventDefault();e.stopPropagation();
          inspectPixel(pixelX+step[0],pixelY+step[1]);
        });
        if(cropped){
          const hand=act(meta,t('整行平移','Pan row'),()=>{
            if(magnify)lens.click();
            pan=!pan;hand.setAttribute('aria-pressed',String(pan));row.classList.toggle('fl-pan',pan);
            if(pan)panFields.add(field);else panFields.delete(field);
            scope.textContent=description();
          },null,'fl-pan-toggle');
          hand.setAttribute('aria-pressed',String(pan));row.classList.toggle('fl-pan',pan);
          act(meta,t('还原裁剪','Reset crop'),()=>cropField(g.sample,null));
        }
        const lengths=m.revision?unique(m.revision.cells.slice(slot,slot+m.cols).map(c=>measures(c.annotation).scale?.length??null)):[g.bar];
        barControls({...g,visibleBar:lengths.length===1?lengths[0]:null,mixedBars:lengths.length>1},row,meta);
        const scope=node('small',row,null,'fl-crop-scope');
        const names=m.channels.map(c=>c.name);if(m.merged)names.push('Merge');
        const label=t('本行裁剪同步 ','Crop this row · ')+names.join(' · ');
        const description=()=>native?t('仅预览 · 原图灰度，全位深范围，γ = 1。','Preview only · native grayscale, full bit range, γ = 1.'):
          pan?t('拖动任一通道，整行同步平移。','Drag any channel to pan this field.'):label;
        scope.textContent=description();
        function redraw(roi){
          let i=0;
          layers({...g,crop:roi},m,480,(layer,channel,plane)=>{
            const {canvas}=surfaces[i++];
            if(native&&channel)layer=displayPlane(plane,plane.component,roi,{low:0,high:(1<<plane.bits)-1,gamma:1,color:'#ffffff'},480);
            canvas.getContext('2d').putImageData(new ImageData(layer.rgba,layer.w,layer.h),0,0);
          });
        }
        const resetCursor=()=>{for(const obj of surfaces)obj.cursor.hidden=true;scope.textContent=description();};
        function inspectPixel(x,y){
          pixelX=Math.max(0,Math.min(c.w-1,x));pixelY=Math.max(0,Math.min(c.h-1,y));
          for(const obj of surfaces){
            obj.cursor.hidden=false;obj.cursor.style.left=(pixelX+.5)/c.w*100+'%';obj.cursor.style.top=(pixelY+.5)/c.h*100+'%';
            if(!obj.zoom)continue;
            const layer=nativeWindow(obj.plane,obj.plane.component,c,pixelX,pixelY);
            if(!obj.zoom.firstChild)obj.zoom.append(draw(layer));
            else obj.zoom.firstChild.getContext('2d').putImageData(new ImageData(layer.rgba,layer.w,layer.h),0,0);
          }
          const readings=g.row.map(r=>r.channel+' '+r.values[((c.y+pixelY)*r.width+c.x+pixelX)*r.samples+r.component]);
          scope.textContent=t('原始值 ','Native values ')+[c.x+pixelX,c.y+pixelY].join(', ')+' px · '+readings.join(' · ')+
            (magnify?t(' · 单通道原始灰度 25 × 25 px，移动、轻触或用方向键核对，关闭放大后可裁剪。',' · Native grayscale 25 × 25 px. Move, tap or use arrow keys. Turn off the loupe to crop.'):'');
        }
        const tiles=node('div',row,null,'fl-tiles');tiles.style.setProperty('--fl-cols',m.cols);
        layers(g,m,480,(layer,channel,plane,cfg)=>{
          const tile=node('div',tiles,null,'fl-tile');
          const index=slot++,cell=m.revision?.cells[index];
          const caption=panelTitle(g.sample,channel,index,m.cols,m.columnLabels&&!m.expandedTitles);
          const locate=act(tile,m.columnLabels?caption:channel||'Merge',()=>focusSources(channel?[plane]:g.row.filter(r=>configs.get(r.channel)?.include)),null,'fl-tile-label');
          locate.classList.toggle('fl-label-muted',m.columnLabels&&!caption);
          locate.title=t('定位左侧原文件','Locate source files');
          locate.setAttribute('aria-label',g.sample+' · '+(channel||'Merge')+' · '+locate.title);
          const surface=node('div',tile,null,'fl-surface'),canvas=draw(layer);surface.append(canvas);
          node('span',surface,channel?t('原始灰度','Native gray'):t('当前合并图','Current merge'),'fl-compare-badge');
          const cursor=node('span',surface,null,'fl-probe');cursor.hidden=true;
          surfaces.push({surface,canvas,cursor,plane});
          const info=cell&&measures(cell.annotation);
          const length=info?info.scale?.length:g.bar,width=info?info.width:g.widthUm;
          if(info)node('small',tile,width?t('全宽 ','Width ')+Number(width.toPrecision(7))+' μm':t('未标定','Uncalibrated'));
          if(length&&width&&!barError(width,length,g.crop)){
            const line=node('span',surface,null,'fl-bar');
            const pos=info?.scale?.position||'br';
            line.style.setProperty('--bar-length',(length/width*100)+'%');
            line.style.color=info?.scale?.color||'#ffffff';
            line.classList.toggle('fl-bar-left',pos.endsWith('l'));
            if(pos.startsWith('t')){line.style.bottom='auto';line.style.top='3%';}
            node('span',line,length+' μm');
          }
          for(const inset of cell?.insets||[]){
            const outline=node('div',surface,null,'fl-inset-roi');
            Object.assign(outline.style,{left:inset.roi.x*100+'%',top:inset.roi.y*100+'%',width:inset.roi.w*100+'%',height:inset.roi.h*100+'%'});
          }
          if(channel){
            const info=distribution(plane,plane.component,g.crop,cfg.low,cfg.high);
            const graphic=node('div',tile,null,'fl-histogram'),peak=Math.log1p(Math.max(...info.bins));
            graphic.setAttribute('aria-hidden','true');
            for(const v of info.bins){
              const bin=node('i',graphic);bin.style.height=(100*Math.log1p(v)/peak)+'%';
            }
            for(const bound of [cfg.low,cfg.high]){
              const rule=node('b',graphic);rule.style.left=(100*bound/(info.levels-1))+'%';
            }
            const report=node('small',tile,null,'fl-counts');
            const percent=n=>n>0&&100*n/info.total<.01?'<0.01%':(100*n/info.total).toFixed(2)+'%';
            report.textContent=t('范围 ','Range ')+info.min+'–'+info.max+' · '+info.total+' px';
            const counts=node('div',tile,t('低于 ','Below ')+percent(info.under)+' · '+t('高于 ','Above ')+percent(info.over),'fl-clipped');
            counts.dataset.under=info.under;counts.dataset.over=info.over;
            counts.title=info.under+' / '+info.total+' < '+cfg.low+'\n'+info.over+' / '+info.total+' > '+cfg.high;
            if(info.under||info.over)counts.classList.add('fl-outside');
          }
          let start,outlines=[],panning=false,pointer=null,frame=0,pending=null;
          const point=e=>{const r=surface.getBoundingClientRect();return [(e.clientX-r.x)/r.width,(e.clientY-r.y)/r.height].map(v=>Math.min(1,Math.max(0,v)));};
          surface.onpointerdown=e=>{
            if(e.button!==0||start||!e.isPrimary)return;
            if(magnify){e.preventDefault();surface.setPointerCapture(e.pointerId);lens.focus({preventScroll:true});move(e);return;}
            resetCursor();pointer=e.pointerId;
            e.preventDefault();surface.setPointerCapture(pointer);start=point(e);
            panning=cropped&&(pan||e.shiftKey);
            if(panning){row.classList.add('fl-panning');return;}
            outlines=Array.from(tiles.querySelectorAll('.fl-surface'),target=>node('div',target,null,'fl-roi'));
          };
          const move=e=>{
            if(pointer!=null&&pointer!==e.pointerId)return;
            const [x,y]=point(e);
            if(!start){
              inspectPixel(Math.floor(x*c.w),Math.floor(y*c.h));
              return;
            }
            if(panning){
              pending={...c,x:Math.max(0,Math.min(full.width-c.w,c.x+Math.round((start[0]-x)*c.w))),
                y:Math.max(0,Math.min(full.height-c.h,c.y+Math.round((start[1]-y)*c.h)))};
              if(!frame)frame=requestAnimationFrame(()=>{frame=0;if(row.isConnected&&pending)redraw(pending);});
              scope.textContent=g.sample+' · '+[pending.x,pending.y].join(', ')+' px · '+c.w+' × '+c.h+' px';
              return pending;
            }
            const r={x:Math.min(start[0],x),y:Math.min(start[1],y),w:Math.abs(start[0]-x),h:Math.abs(start[1]-y)};
            for(const outline of outlines)Object.assign(outline.style,{left:r.x*100+'%',top:r.y*100+'%',width:r.w*100+'%',height:r.h*100+'%'});
            return r;
          };
          surface.onpointermove=move;
          surface.onpointerleave=()=>{if(!start&&!magnify)resetCursor();};
          surface.onpointercancel=surface.onlostpointercapture=()=>{
            if(!start)return;
            if(frame)cancelAnimationFrame(frame);
            if(panning){row.classList.remove('fl-panning');if(row.isConnected)redraw(c);}
            start=null;pointer=null;panning=false;pending=null;frame=0;resetCursor();
            for(const outline of outlines)outline.remove();outlines=[];
          };
          surface.onpointerup=e=>{
            if(!start||pointer!==e.pointerId)return;
            const wasPan=panning,r=move(e);surface.onpointercancel();
            if(wasPan){
              if(r&&(r.x!==c.x||r.y!==c.y))cropField(g.sample,r);
              return;
            }
            if(!r||r.w*canvas.clientWidth<5||r.h*canvas.clientHeight<5)return;
            const x=Math.floor(r.x*c.w),y=Math.floor(r.y*c.h);
            cropField(g.sample,{x:c.x+x,y:c.y+y,w:Math.min(c.w,Math.ceil((r.x+r.w)*c.w))-x,h:Math.min(c.h,Math.ceil((r.y+r.h)*c.h))-y});
          };
        });
      }
      async function apply(){
        if(!plan||!confirm.checked||needsReview())return;
        const m=plan;
        const record={instance:crypto.randomUUID(),inputs:m.selected.map(({sha,name,page,sample,channel,component,nativeHash,position})=>({sha,name,page,sample,channel,fieldId:fields.get(sample),channelId:colours.get(channel),component,nativeHash,position:position||null})),
          channels:m.channels,merged:m.merged,mono:m.mono,manual:m.manual,bar:m.bar,crops:m.groups.map(g=>[g.sample,g.crop])};
        if(m.revision)record.revision={previous:active.batch,changes:m.revision.changes};
        if(m.columnLabels)record.columnLabels=true;
        if(m.perField.size)record.rowPitch=[...m.perField].filter(([sample])=>m.groups.some(g=>g.sample===sample));
        if(reuseReview)record.reuseChecked=true;
        if(m.groups.some(g=>g.ownBar))record.rowBars=m.groups.filter(g=>g.ownBar).map(g=>[g.sample,g.bar]);
        const id=await fingerprint(JSON.stringify(record)),products=[];
        for(const group of m.groups){
          show(t('正在生成原始像素尺寸显示图 · ','Rendering at native resolution · ')+group.sample);
          await new Promise(resolve=>setTimeout(resolve,0));if(signal.aborted)return;
          const pending=[];
          layers(group,m,0,(layer,channel)=>{
            const slot=products.length+pending.length;
            const caption=panelTitle(group.sample,channel,slot,m.cols,m.columnLabels);
            pending.push(makePanel(layer,group,channel,id,group.bar,slot,m.revision?.cells[slot],caption));
          });
          products.push(...await Promise.all(pending));
        }
        if(signal.aborted)return;
        const prepared=assemble(context,products,m.cols,m.rows,{id,data:record},new Set(m.selected.map(i=>i.src)),m.old);
        await host.commit(context,prepared,signal);
        if(!signal.aborted){forgetDraft();dialog.close();}
      }
      file.onchange=()=>{const items=[...file.files];file.value='';run(()=>importFiles(items));};
      fill.onchange=()=>{const items=[...fill.files],cell=pendingCell;fill.value='';pendingCell=null;if(items.length&&cell)run(()=>importFiles(items,cell));};
      dialog.ondragover=e=>{e.preventDefault();e.stopPropagation();};
      dialog.ondrop=e=>{e.preventDefault();e.stopPropagation();const items=[...e.dataTransfer.files];run(()=>importFiles(items));};
      mapping.addEventListener('input',()=>{reconfirm.checked=false;},true);
      for(const el of [manual,bar,merged,mono,columnLabels,clipping,replace,reconfirm])el.oninput=()=>{
        if(el===bar)changeBar=true;
        if(el===manual){changePitch=true;reconfirm.checked=false;}
        schedule();
      };
      for(const el of [manual,bar])el.onfocus=()=>calibration.scrollIntoView({block:'nearest'});
      confirm.onchange=refreshButton;
      dialog.oncancel=e=>{e.preventDefault();requestClose();};
      dialog.onclose=()=>{clearTimeout(timer);signalOwner.abort();browser.destroy();dialog.remove();};
      document.body.append(dialog);dialog.showModal();reset();baseline=signature();
      if(savedDraft)run(()=>restoreDraft(savedDraft));else if(active)run(loadGroup);
    }
    return {open};
  }
  return {create,filename,parseRule,splitFields,extent,projectAxis,matrix,distribution,markClipped,displayPlane,renderDisplay,nativeWindow,merge,mergeColours,validate,verify,assemble,panelState,physicalFields,reeditPlan,remapInset,reusedPlanes,titlePlan,panelTitle,titleLayout,renderTitle,barError};
});
