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
      if(settings.manual&&pitches.some(v=>Math.abs(v-settings.manual)>v*1e-9))errors(sample+' · 输入的标定与 OME 不符。',sample+' · Manual scale conflicts with OME.');
      const trusted=pitches.length===row.length&&pitches.length>0;
      const pitch=trusted?pitches[0]:settings.manual||null;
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
  function displayPlane(plane,component,crop,cfg,edge=0){
    const scale=edge?Math.min(1,edge/Math.max(crop.w,crop.h)):1;
    const w=Math.max(1,Math.round(crop.w*scale)),h=Math.max(1,Math.round(crop.h*scale));
    const rgba=new Uint8ClampedArray(w*h*4),rgb=[1,3,5].map(i=>parseInt(cfg.color.slice(i,i+2),16));
    const levels=1<<plane.bits,table=new Float64Array(levels);
    for(let i=0;i<levels;i++)table[i]=Math.pow(Math.min(1,Math.max(0,(i-cfg.low)/(cfg.high-cfg.low))),1/cfg.gamma);
    for(let y=0;y<h;y++){
      const offset=(crop.y+Math.floor(y*crop.h/h))*plane.width+crop.x;
      for(let x=0;x<w;x++){
        const value=table[plane.values[(offset+Math.floor(x*crop.w/w))*plane.samples+component]],k=(y*w+x)*4;
        rgba[k]=value*rgb[0];rgba[k+1]=value*rgb[1];rgba[k+2]=value*rgb[2];rgba[k+3]=255;
      }
    }
    return {w,h,rgba};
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
    const rgba=layer.rgba.slice();
    for(let y=0;y<layer.h;y++)for(let x=0;x<layer.w;x++){
      const i=(crop.y+Math.floor(y*crop.h/layer.h))*plane.width+crop.x+Math.floor(x*crop.w/layer.w);
      const v=plane.values[i*plane.samples+component],k=(y*layer.w+x)*4;
      if(v<cfg.low||v>cfg.high){
        rgba[k]=v<cfg.low?0:255;rgba[k+1]=v<cfg.low?185:58;rgba[k+2]=v<cfg.low?255:0;
      }else{
        const grey=Math.round((rgba[k]+rgba[k+1]+rgba[k+2])/3);
        rgba[k]=rgba[k+1]=rgba[k+2]=grey;
      }
    }
    return {...layer,rgba};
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
      for(const r of b.inputs){
        if(!hex.test(r.sha)||!sourceFor(owner,r.sha)||!nameOK(r.sample)||!nameOK(r.channel)||!Number.isInteger(r.page)||r.page<0||r.page>127||![0,1,2].includes(r.component)||typeof r.name!=='string'||r.name.length>255||!hex.test(r.nativeHash))bad();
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
  async function makePanel(layer,group,channel,batch,bar,slot){
    const {sample,pitch,crop,method,widthUm}=group;
    const w=360,h=w*layer.h/layer.w,title=sample+' · '+(channel||'Merge'),label=escape(title);
    const c=draw(layer),url=c.toDataURL('image/png');c.width=c.height=1;
    if(!url.startsWith('data:image/png;base64,')||url.length>19990000)throw Error(t('单张显示图过大，请缩小裁剪范围。','One display image is too large. Reduce the crop.'));
    const ctx=c.getContext('2d');ctx.font='bold 18px Arial';
    const font=Math.min(18,18*348/Math.max(1,ctx.measureText(title).width));
    if(font<6)throw Error(t('请缩短样本或通道名，确保图中文字可读。','Shorten the sample or channel name for legibility.'));
    const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'pt" height="'+(h+28)+'pt" viewBox="0 0 '+w+' '+(h+28)+'"><image x="0" y="28" width="'+w+'" height="'+h+'" href="'+url+'"/><text x="180" y="20" text-anchor="middle" font-family="Arial" font-weight="bold" font-size="'+font+'" fill="#17212b">'+label+'</text></svg>';
    const state=panelState(widthUm,method,pitch,crop,bar);
    const display=await fingerprint(JSON.stringify([batch,sample,channel,slot,state,svg]));
    const asset={name:title,provenance:'user-import',initialVariant:0,recipe:{},table:null,analysis:{fluorescence:{batch,sample,channel,slot,display,initial:copy(state)}},variants:[{name:'fluorescence',size:'original',preserveAspect:true,width:w,height:h+28,viewBox:[0,0,w,h+28],svg}]};
    return {asset,state};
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
    function snapshot(){
      const context=host.snapshot(),{base,owner,focus}=context;
      const info=id=>owner.panels.find(p=>p.id===id)?.analysis?.fluorescence;
      const active=info(focus),data=owner.fluorescence?.batches[active?.batch];
      const locked=id=>StudioPanelCommands.lockedReason(base,id)||base.panels[id].layoutLock;
      const canReplace=id=>{
        const p=base.panels[id],orig=info(id)?.initial;
        if(!orig||locked(id)||base.panelGroups?.some(g=>g.includes(id))||base.objectBorders?.some(b=>b.target?.panelId===id)||
           base.imageLinks?.some(l=>l.parent.panelId===id||l.child.panelId===id)||base.overlays?.some(a=>a.source?.panelId===id))return false;
        return Object.keys(p).every(k=>['label','frameOffset','geometry'].includes(k)||JSON.stringify(p[k])===JSON.stringify(orig[k]))&&
          Object.keys(orig).every(k=>Object.hasOwn(p,k));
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
      if(panelId&&active)context.columns=owner.fluorescence.batches[active.batch].channels.length+Number(owner.fluorescence.batches[active.batch].merged);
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
      act(top,t('关闭','Close'),()=>dialog.close(),'fluoClose');
      const body=node('div',dialog,null,'fl-body'),left=node('div',body,null,'fl-side'),right=node('div',body,null,'fl-stage');
      const work=node('fieldset',left),browse=node('div',work,null,'fl-line'),file=node('input',work,null,null,'fluoFiles');
      file.hidden=true;file.type='file';file.multiple=true;file.accept='.png,.jpg,.jpeg,.tif,.tiff';
      act(browse,t('选择多个文件…','Choose files…'),()=>file.click(),'fluoBrowse','primary');
      act(browse,t('清空','Clear'),()=>reset(),'fluoReset');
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
      const clipping=input(display,t('仅预览 · 标出显示范围外的像素','Preview only · highlight out-of-range pixels'),'checkbox',false,'fluoClip');
      const calibration=node('div',display,null,'fl-line');
      const manual=input(calibration,t('补充标定（μm/像素）','Missing scale (μm/px)'),'number','','fluoPitch');
      const bar=input(calibration,t('比例尺长度（μm）','Bar length (μm)'),'number','','fluoBar');
      manual.placeholder=t('仅已知时','If known');bar.placeholder=t('选填','Optional');
      node('p',display,t('优先使用完整 OME 中可信的方形像素标定。补充标定仅适用于采集设置相同的图像。尺长留空可稍后添加。','Uses verified square OME pixel sizes. Supply a common calibration only for matching acquisitions. Leave length blank to add bars later.'));
      const stageHead=node('div',right,null,'fl-line fl-stage-head'),title=node('h3',stageHead);
      const jumps=node('div',stageHead,null,'fl-line');
      const jump=(target,focus)=>{target.scrollIntoView({block:'nearest',inline:'nearest'});focus?.focus({preventScroll:true});};
      act(jumps,t('视野与通道','Files'),()=>jump(rules,ruleTitle),'fluoJumpFiles');
      act(jumps,t('显示范围','Ranges'),()=>jump(channelList.firstElementChild||channelList),'fluoJumpRanges');
      act(jumps,t('比例尺','Scale'),()=>jump(calibration,bar),'fluoJumpScale');
      const preview=node('div',right,null,'fl-preview','fluoPreview');
      const bottom=node('footer',dialog,null,'fl-foot'),msg=node('div',bottom,null,'fl-feedback');
      const status=node('p',msg,'',null,'fluoStatus');status.setAttribute('role','status');
      const confirm=input(msg,t('已核对每行来自同一视野，通道已配准，显示和标定适用于这些图像。','I verified matching fields, registered channels, display ranges and calibration.'),'checkbox',false,'fluoConfirm');
      const actions=node('div',bottom,null,'fl-line'),replace=input(actions,t('更新原组','Update group'),'checkbox',false,'fluoReplace');
      const keep=act(actions,t('加入画布','Add to canvas'),()=>run(apply),'fluoApply','primary');
      const browser=StudioScientificTiffBrowser.create(),signalOwner=new AbortController(),signal=signalOwner.signal;
      let inputs=[],configs=new Map(),crops=new Map(),busy=false,plan=null,existing=null,notice='',timer,pendingCell=null,subset=null;
      const sourceCards=new Map();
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
        // A crop belongs to a field, not to a recycled name.
        const changed=new Set();
        for(const {r,parsed} of matches)if(r.sample!==parsed.sample){changed.add(r.sample);changed.add(parsed.sample);}
        for(const name of changed)crops.delete(name);
        for(const {r,parsed} of matches)Object.assign(r,parsed);
        preference=remember.checked?rule.value:'auto';
        try{if(remember.checked)localStorage.setItem(ruleKey,rule.value);else localStorage.removeItem(ruleKey);}catch{
          notice=t('无法在本机记住规则，仅本次有效。','Local storage unavailable. Pattern applies to this session only.');
        }
        if(changed.size)notice+=(notice?'\n':'')+t('已重新分配视野，请核对对应图像的裁剪。','Reassigned fields. Review the crops for those fields.');
        rules.open=false;render();
      }
      const planes=new Map(),sources=new Set();
      function refreshButton(){keep.disabled=busy||!plan||!confirm.checked;keep.textContent=replace.checked?t('更新组图','Update panels'):t('加入画布','Add to canvas');}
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
        manual.value=bar.value='';notice='';merged.checked=true;mono.checked=clipping.checked=false;replace.checked=false;confirm.checked=false;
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
        return {...data,src,sha:src.sha,name:saved?.name||src.name,page,enabled:true,sample:saved?.sample??sample,channel:saved?.channel??channel,component:saved?.component??(data.samples===1?0:-1)};
      }
      async function importFiles(files,cell=null){
        if(cell&&(files.length!==1||inputs.some(r=>r.enabled&&r.sample===cell.sample&&r.channel===cell.channel))){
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
            inputs.push(...added);
          }catch(e){if(signal.aborted)return;errors.push(file.name+' · '+e.message);purge();}
        }
        notice=errors.join('\n');render();
        if(cell&&!errors.length)focusSources([inputs.at(-1)]);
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
        configs=new Map(b.channels.map(c=>[c.name,{...c}]));crops=new Map(b.crops);
        manual.value=b.manual??'';bar.value=b.bar??'';merged.checked=b.merged;mono.checked=!!b.mono;clipping.checked=false;
        const ids=base.order.filter(id=>context.info(id)?.batch===active.batch).sort((a,b)=>context.info(a).slot-context.info(b).slot);
        const expected=unique(inputs.map(r=>r.sample)).length*(b.channels.length+Number(b.merged));
        existing=ids.length===expected&&ids.every((id,i)=>context.info(id).slot===i&&context.canReplace(id))?ids:null;
        replace.checked=!!existing;
        if(!existing)notice=t('原组有锁定、后续编辑或缺失面板，仅可新增，原组保留。','Existing edits, locks or missing panels. Add a new group to preserve them.');
        render();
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
          content.append(draw(displayPlane(r,r.component,full,{low:0,high:range,gamma:1,color:'#ffffff'},640)));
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
        inputs.forEach((r,i)=>{
          const card=node('div',mapping,null,'fl-source'),header=node('div',card,null,'fl-line');
          sourceCards.set(r,card);
          const check=input(header,r.name,'checkbox',r.enabled);check.onchange=()=>{r.enabled=check.checked;render();};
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
                inputs[i]={...data,sample:r.sample,channel:r.channel,component:r.samples===data.samples?r.component:data.component};
                crops.delete(r.sample);
              }finally{purge();render();}
            });
            if(!r.src.ome||choices.length>1)act(meta,t('加一层','Add plane'),()=>{if(inputs.length<48){inputs.splice(i+1,0,{...r,unconfirmed:true});render();}});
          }
          const original=sourcePreview(meta,r);
          const fields=node('div',card,null,'fl-line');
          const sample=input(fields,t('视野 / 样本','Field / sample'),'text',r.sample),channel=input(fields,t('通道','Channel'),'text',r.channel);
          sample.dataset.flSample=i;channel.dataset.flChannel=i;
          sample.oninput=channel.oninput=()=>{r.sample=sample.value.trim();r.channel=channel.value.trim();schedule(true);};
          if(r.samples===3){
            const component=select(fields,t('RGB 分量','Component'),[[-1,t('分量','Component')],[0,'R'],[1,'G'],[2,'B']],r.component);
            component.onchange=()=>{original.open=false;r.component=Number(component.value);update();};
            act(meta,t('加分量','Add component'),()=>{if(inputs.length<48){inputs.splice(i+1,0,{...r,component:-1,channel:''});render();}});
          }
        });
      }
      function renderChannels(){
        channelList.replaceChildren();const m=matrix(inputs);
        if(!m.channels.length)return;
        node('h3',channelList,t('2　统一各通道原生显示窗','2　Set shared native ranges'));
        node('p',channelList,t('同一通道的各行共用显示范围。上下限之间按 1/γ 映射，仅用于显示。','One range per channel across all rows. Gamma uses 1/γ for display only.'));
        for(const [index,name] of m.channels.entries()){
          if(!nameOK(name))continue;
          const bits=m.bits.get(name),max=(1<<bits)-1;
          if(configs.get(name)?.bits!==bits)configs.set(name,{name,bits,color:channelColor(name,index),low:0,high:max,gamma:1,include:true});
          const cfg=configs.get(name),row=node('div',channelList,null,'fl-channel'),head=node('div',row,null,'fl-line');
          const color=input(head,name,'color',cfg.color);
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
      function settings(){
        const selected=inputs.filter(r=>r.enabled);
        const cfg={manual:manual.value?manual.valueAsNumber:null,bar:bar.value?bar.valueAsNumber:null,crops};
        const m=matrix(inputs,cfg);
        if(selected.some(r=>r.unconfirmed))m.problems.unshift(t('请逐项选择原生层面。OME 的 Z/T 编号从 0 开始。','Choose each native plane. OME Z/T indices start at zero.'));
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
          if(ratio>39||ratio<.03||cfg.bar&&ratio<.16)m.problems.push(t('裁剪范围过窄，请扩大裁剪范围或取消比例尺。','Crop is too narrow. Enlarge it or remove the bar.'));
        }
        if(m.groups.reduce((n,g)=>n+g.crop.w*g.crop.h*cols,0)>64000000)m.problems.push(t('本次输出超过 6400 万像素，请裁剪后再试。','Output exceeds 64 megapixels. Crop or split the batch.'));
        return {...m,...cfg,cols,rows,old,channels,selected,merged:merged.checked,mono:mono.checked};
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
        plan=null;confirm.checked=false;refreshButton();clearTimeout(timer);
        refreshChannels||=resetChannels;
        timer=setTimeout(()=>{if(refreshChannels)renderChannels();refreshChannels=false;update();},140);
      }
      function render(){clearTimeout(timer);refreshChannels=false;renderRows();renderChannels();update();}
      function update(){
        plan=null;confirm.checked=false;preview.replaceChildren();refreshButton();
        const empty=!inputs.length;display.hidden=confirm.parentElement.hidden=jumps.hidden=empty;
        replace.parentElement.hidden=!existing;
        title.textContent=empty?t('先选择同一批次的通道图像','Choose a set of channel images'):t('3　预览并同步裁剪','3　Preview and crop by field');
        if(empty){
          node('div',preview,t('拖入原始通道图像，按样本排入网格。\n不推断缺失通道，不按单图拉伸信号。','Drop source images to arrange rows by field.\nMissing channels are never inferred. No per-image normalization.'),'fl-empty');
          show(t('仅在本机处理 · 保留原始文件','Processed locally · originals retained'));return;
        }
        const m=settings();
        if(subset)act(preview,t('恢复分批前的勾选','Restore preceding selection'),()=>{
          for(const r of subset)if(inputs.includes(r))r.enabled=true;subset=null;render();
        },'fluoRestoreBatch');
        if(m.problems.length){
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
          if(crops.size)act(preview,t('还原全部裁剪','Reset all crops'),()=>{crops.clear();update();});
          show(t('请核对提示。当前工程没有改动。','Check the issues. Your project is unchanged.'),true);return;
        }
        node('p',preview,t('拖动任一图像框选同视野区域。每行独立裁剪，通道和合并图同步。','Drag on a preview to crop that field across all channels and the merge.'));
        node('p',preview,t('直方图按裁剪区全部原始像素统计，纵轴为对数。低于和高于指超出显示范围，不等于采集饱和。','Histograms use all native pixels in each crop on a log count scale. Outside the display window does not imply detector saturation.'));
        if(clipping.checked)node('p',preview,t('单通道预览中，蓝色低于下限，橙色高于上限。标记按预览尺寸采样，不进入成图。','Single-channel preview only. Blue is below range, orange above. Markers are sampled at preview size and never exported.'),'fl-alert');
        for(const g of m.groups)previewRow(g,m);
        plan=m;
        const count=m.rows*m.cols;
        show(m.rows+t(' 个视野 · ',' fields · ')+count+t(' 张小图 · 生成后可一次撤销',' panels · one undo')+
          (m.old?t(' · 更新原组',' · update group'):context.blank?'':t(' · 追加到底部',' · append below')));
        refreshButton();
      }
      function layers(g,m,edge,visit){
        let sum=null;
        for(const cfg of m.channels){
          const r=g.row.find(r=>r.channel===cfg.name),layer=displayPlane(r,r.component,g.crop,cfg,edge);
          if(m.merged&&cfg.include)sum=merge(sum,layer);
          const single=m.mono?displayPlane(r,r.component,g.crop,{...cfg,color:'#ffffff'},edge):layer;
          visit(edge&&clipping.checked?markClipped(single,r,r.component,g.crop,cfg):single,cfg.name,r,cfg);
        }
        if(sum)visit(sum,null);
      }
      function previewRow(g,m){
        const row=node('div',preview,null,'fl-group'),meta=node('div',row,null,'fl-line');
        row.dataset.sample=g.sample;
        node('strong',meta,g.sample);
        node('small',meta,g.crop.w+' × '+g.crop.h+' px · '+(g.widthUm?(g.method==='ome'?'OME ':'')+g.widthUm+' μm':t('未标定','Uncalibrated')));
        if(crops.has(g.sample))act(meta,t('还原裁剪','Reset crop'),()=>{crops.delete(g.sample);update();});
        const tiles=node('div',row,null,'fl-tiles');tiles.style.setProperty('--fl-cols',m.cols);
        layers(g,m,480,(layer,channel,plane,cfg)=>{
          const tile=node('div',tiles,null,'fl-tile');
          const locate=act(tile,channel||'Merge',()=>focusSources(channel?[plane]:g.row.filter(r=>configs.get(r.channel)?.include)),null,'fl-tile-label');
          locate.title=t('定位左侧原文件','Locate source files');
          locate.setAttribute('aria-label',g.sample+' · '+(channel||'Merge')+' · '+locate.title);
          const surface=node('div',tile,null,'fl-surface'),canvas=draw(layer);surface.append(canvas);
          if(m.bar){
            const line=node('span',surface,m.bar+' μm','fl-bar');line.style.width=(m.bar/g.widthUm*100)+'%';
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
          let start,outline;
          const point=e=>{const r=surface.getBoundingClientRect();return [(e.clientX-r.x)/r.width,(e.clientY-r.y)/r.height].map(v=>Math.min(1,Math.max(0,v)));};
          surface.onpointerdown=e=>{
            if(e.button!==0||start)return;
            e.preventDefault();surface.setPointerCapture(e.pointerId);start=point(e);outline=node('div',surface,null,'fl-roi');
          };
          const move=e=>{
            if(!start)return;const [x,y]=point(e);
            const r={x:Math.min(start[0],x),y:Math.min(start[1],y),w:Math.abs(start[0]-x),h:Math.abs(start[1]-y)};
            Object.assign(outline.style,{left:r.x*100+'%',top:r.y*100+'%',width:r.w*100+'%',height:r.h*100+'%'});return r;
          };
          surface.onpointermove=move;
          surface.onpointercancel=()=>{start=null;outline?.remove();};
          surface.onpointerup=e=>{
            const r=move(e);surface.onpointercancel();if(!r||r.w*canvas.clientWidth<5||r.h*canvas.clientHeight<5)return;
            const c=g.crop,x=Math.floor(r.x*c.w),y=Math.floor(r.y*c.h);
            crops.set(g.sample,{x:c.x+x,y:c.y+y,w:Math.min(c.w,Math.ceil((r.x+r.w)*c.w))-x,h:Math.min(c.h,Math.ceil((r.y+r.h)*c.h))-y});update();
          };
        });
      }
      async function apply(){
        if(!plan||!confirm.checked)return;
        const m=plan;
        const record={instance:crypto.randomUUID(),inputs:m.selected.map(({sha,name,page,sample,channel,component,nativeHash,position})=>({sha,name,page,sample,channel,component,nativeHash,position:position||null})),
          channels:m.channels,merged:m.merged,mono:m.mono,manual:m.manual,bar:m.bar,crops:m.groups.map(g=>[g.sample,g.crop])};
        const id=await fingerprint(JSON.stringify(record)),products=[];
        for(const group of m.groups){
          show(t('正在生成原始像素尺寸显示图 · ','Rendering at native resolution · ')+group.sample);
          await new Promise(resolve=>setTimeout(resolve,0));if(signal.aborted)return;
          const pending=[];
          layers(group,m,0,(layer,channel)=>pending.push(makePanel(layer,group,channel,id,m.bar,products.length+pending.length)));
          products.push(...await Promise.all(pending));
        }
        if(signal.aborted)return;
        const prepared=assemble(context,products,m.cols,m.rows,{id,data:record},new Set(m.selected.map(i=>i.src)),m.old);
        await host.commit(context,prepared,signal);
        if(!signal.aborted)dialog.close();
      }
      file.onchange=()=>{const items=[...file.files];file.value='';run(()=>importFiles(items));};
      fill.onchange=()=>{const items=[...fill.files],cell=pendingCell;fill.value='';pendingCell=null;if(items.length&&cell)run(()=>importFiles(items,cell));};
      dialog.ondragover=e=>{e.preventDefault();e.stopPropagation();};
      dialog.ondrop=e=>{e.preventDefault();e.stopPropagation();const items=[...e.dataTransfer.files];run(()=>importFiles(items));};
      for(const el of [manual,bar,merged,mono,clipping,replace])el.oninput=()=>schedule();
      confirm.onchange=refreshButton;
      dialog.onclose=()=>{clearTimeout(timer);signalOwner.abort();browser.destroy();dialog.remove();};
      document.body.append(dialog);dialog.showModal();reset();
      if(active)run(loadGroup);
    }
    return {open};
  }
  return {create,filename,parseRule,splitFields,extent,matrix,distribution,markClipped,displayPlane,merge,validate,verify,assemble,panelState};
});
