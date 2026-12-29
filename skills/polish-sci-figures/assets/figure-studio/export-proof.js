/* Verify encoded artwork before download. */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.StudioExportProof=api;
})(typeof globalThis==='object'?globalThis:this,function(){
  'use strict';
  const requireValue=condition=>{if(!condition)throw Error('Invalid export');};
  const view=async(blob,start,end)=>new DataView(await blob.slice(start,end).arrayBuffer());
  const round=n=>Math.round(n*1000)/1000;
  const dpiMm=(pixels,dpi)=>round(pixels/dpi*25.4);
  function size(actual,width,height,x,y){
    requireValue(width>0&&height>0&&width<=32767&&height<=32767&&width*height<=120000000);
    requireValue(Number.isFinite(x)&&Number.isFinite(y)&&x>0&&y>0);
    Object.assign(actual,{widthPx:width,heightPx:height,dpi:round(x),dpiY:round(y),widthMm:dpiMm(width,x),heightMm:dpiMm(height,y)});
  }
  async function png(blob,a){
    const head=await view(blob,0,33);
    requireValue(head.getUint32(0)===0x89504e47&&head.getUint32(4)===0x0d0a1a0a&&head.getUint32(8)===13&&head.getUint32(12)===0x49484452);
    const w=head.getUint32(16),h=head.getUint32(20);
    a.depth=head.getUint8(24);a.colour=({0:'Gray',2:'RGB',4:'Gray',6:'RGB'})[head.getUint8(25)];
    requireValue(a.depth===8&&a.colour);
    const start=await view(blob,0,Math.min(blob.size,65536)),end=await view(blob,-12,blob.size);
    requireValue(end.getUint32(0)===0&&end.getUint32(4)===0x49454e44&&end.getUint32(8)===0xae426082);
    let density;
    for(let p=33;p+12<=start.byteLength;){
      const length=start.getUint32(p),tag=start.getUint32(p+4);
      if(tag===0x49444154)break;
      if(tag===0x70485973){
        requireValue(length===9&&start.getUint8(p+16)===1&&!density);
        density=[start.getUint32(p+8)*.0254,start.getUint32(p+12)*.0254];
      }
      p+=12+length;
    }
    requireValue(density);
    size(a,w,h,...density);
  }
  // Read Studio's uncompressed, little-endian classic RGB TIFF. Check every
  // strip against the actual file boundary and visit every decoded pixel.
  async function tif(blob,a){
    const d=await view(blob,0,Math.min(blob.size,16384)),tags=new Map();
    requireValue(d.getUint32(0)===0x49492a00);
    const start=d.getUint32(4,true),count=d.getUint16(start,true);
    requireValue(count<=64&&d.getUint32(start+2+12*count,true)===0);
    for(let i=0;i<count;i++){
      const p=start+2+12*i,key=d.getUint16(p,true),type=d.getUint16(p+2,true),length=d.getUint32(p+4,true);
      const stride=({3:2,4:4,5:8})[type];requireValue(stride&&length>0&&length<=1024&&!tags.has(key));
      const offset=length*stride<=4?p+8:d.getUint32(p+8,true);
      tags.set(key,Array.from({length},(_,j)=>{
        const pos=offset+j*stride;
        return type===3?d.getUint16(pos,true):d.getUint32(pos,true)/(type===5?d.getUint32(pos+4,true):1);
      }));
    }
    const tag=k=>tags.get(k)?.[0];
    requireValue(tag(259)===1&&tag(262)===2&&tag(277)===3&&tag(296)===2&&tags.get(258).join(',')==='8,8,8'&&tag(274)===1);
    const w=tag(256),h=tag(257),rows=tag(278),offsets=tags.get(273),counts=tags.get(279);
    size(a,w,h,tag(282),tag(283));
    requireValue(rows>0&&rows<=64&&offsets.length===Math.ceil(h/rows)&&counts.length===offsets.length);
    let ink=false,different=false,first=-1,next=0;
    for(let i=0;i<offsets.length;i++){
      const at=offsets[i],length=counts[i];
      requireValue(length===w*3*Math.min(rows,h-i*rows)&&(i?at===next:at>=start+2+count*12+4)&&at+length<=blob.size);
      next=at+length;
      const rgb=new Uint8Array(await blob.slice(at,next).arrayBuffer());
      for(let j=0;j<length;j+=3){
        const value=(rgb[j]<<16)|(rgb[j+1]<<8)|rgb[j+2];
        if(first===-1)first=value;
        if(value!==0xffffff)ink=true;
        if(value!==first)different=true;
      }
    }
    requireValue(next===blob.size);
    Object.assign(a,{colour:'RGB',depth:8,pages:1,content:!ink?'white':different?'varied':'uniform',strips:counts.length});
  }
  async function svg(blob,a){
    const doc=new DOMParser().parseFromString(await blob.text(),'image/svg+xml'),root=doc.documentElement;
    requireValue(root.localName==='svg'&&root.namespaceURI==='http://www.w3.org/2000/svg'&&!doc.querySelector('parsererror'));
    const mm=key=>{
      const m=/^([\d.e+_-]+)(pt|mm|px|in|cm)$/i.exec(root.getAttribute(key));
      const n=Number(m?.[1])*({pt:25.4/72,mm:1,px:25.4/96,in:25.4,cm:10})[m?.[2]?.toLowerCase()];
      requireValue(Number.isFinite(n)&&n>0);return round(n);
    };
    a.widthMm=mm('width');a.heightMm=mm('height');
    const vb=(root.getAttribute('viewBox')||'').trim().split(/[,\s]+/).map(Number);
    requireValue(vb.length===4&&vb.every(Number.isFinite)&&vb[2]>0&&vb[3]>0);
    a.textCount=doc.querySelectorAll('text').length;
    const fonts=new Set();
    for(const n of doc.querySelectorAll('[font-family],[style]')){
      const f=n.style?.fontFamily||n.getAttribute('font-family');
      if(f&&fonts.size<32)fonts.add(f.slice(0,120));
    }
    a.declaredFonts=[...fonts];
    const images=Array.from(doc.querySelectorAll('image'));
    a.imageCount=images.length;
    a.embeddedImages=images.filter(n=>/^data:image\//i.test(n.getAttribute('href')||n.getAttributeNS('http://www.w3.org/1999/xlink','href')||'')).length;
    a.fontFaceDeclarations=Array.from(doc.querySelectorAll('style')).some(s=>/@font-face\b/i.test(s.textContent));
  }
  async function pixels(blob,format,a){
    const canvas=document.createElement('canvas'),img=new Image(),url=URL.createObjectURL(blob);
    try{
      await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=reject;img.src=url;});
      if(format==='png')requireValue(img.naturalWidth===a.widthPx&&img.naturalHeight===a.heightPx);
      const scale=Math.min(1,1800/Math.max(img.naturalWidth,img.naturalHeight));
      canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
      const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(img,0,0,canvas.width,canvas.height);
      const p=ctx.getImageData(0,0,canvas.width,canvas.height).data;
      let first=-1,ink=false;
      a.content='uniform';a.sample=[canvas.width,canvas.height];
      for(let i=0;i<p.length;i+=4){
        const v=(p[i]<<16)|(p[i+1]<<8)|p[i+2];
        if(first<0)first=v;
        if(v!==0xffffff)ink=true;
        if(v!==first){a.content='varied';break;}
      }
      if(!ink)a.content='white';
    }finally{URL.revokeObjectURL(url);canvas.width=canvas.height=0;}
  }
  const hash=async blob=>Array.from(new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256',await blob.arrayBuffer())),n=>n.toString(16).padStart(2,'0')).join('');
  async function check(blob,expected={}){
    const {format}=expected,a={},issues=[],limits=[];
    const result={schema:'figure-studio-export-proof/1',format,bytes:blob.size,verified:'encoded-file',diskVerified:false,certified:false,actual:a,issues,limits,checkedAt:new Date().toISOString()};
    const fail=(code,zh,en)=>issues.push({code,zh,en}),note=(code,zh,en)=>limits.push({code,zh,en});
    try{
      requireValue(['svg','png','tif'].includes(format));
      if(format==='svg'){
        await svg(blob,a);
        if(a.imageCount!==a.embeddedImages)fail('linked-image','部分图片未嵌入文件。','Some images are not embedded.');
        if(a.textCount)note('fonts','可读文字及字体声明已统计。请核对实际字体、字形和嵌入。','Text and font declarations counted. Verify font availability, glyphs and embedding.');
        if(!a.textCount||a.imageCount)note('text-coverage','位图与轮廓内部的文字无法自动复查遮挡或穿线。请放大成品核对。','Text inside bitmaps and outlines cannot be checked for crossings. Inspect the enlarged output.');
      }else{
        if(format==='png')await png(blob,a);else await tif(blob,a);
        if(['widthPx','heightPx'].some(k=>expected[k]!=null&&expected[k]!==a[k]))fail('pixels','解码像素尺寸与目标不符。','Decoded dimensions differ from the requested pixel size.');
        if(Math.abs(a.dpi-a.dpiY)>.05||Math.abs(a.dpi-expected.dpi)>.05)fail('dpi','文件的分辨率标记与目标或两轴不符。','Resolution tags disagree with each other or the target.');
        note('raster','栅格文件无法回读文字和字体，请查导出前的预检。','Text and font information is flattened. Refer to preflight.');
      }
      const tolerance=format==='svg'?.005:.51*25.4/a.dpi+.005;
      const axes=['widthMm','heightMm'];
      const mismatch=axes.some(k=>Math.abs(expected[k]-a[k])>tolerance);
      if(axes.every(k=>Number.isFinite(expected[k])&&Number.isFinite(a[k]))){
        result.dimensions={
          requested:{widthMm:expected.widthMm,heightMm:expected.heightMm},
          difference:{widthMm:round(a.widthMm-expected.widthMm),heightMm:round(a.heightMm-expected.heightMm)},
          toleranceMm:tolerance,withinTolerance:!mismatch
        };
      }
      if(mismatch)fail('size','文件物理尺寸与目标不符。','Physical dimensions differ from the target.');
      if(format!=='tif')await pixels(blob,format,a);
      if(a.content!=='varied')fail('blank','成图可能空白或为纯色，请目视核对。','Output appears blank or flat. Check visually.');
      note('content','仅筛查空白或纯色。请按最终尺寸核对裁切、字符与科学内容。','Blank or flat output screening only. Check clipping, glyphs and scientific content at final size.');
    }catch{fail('decode','未能完整解码成品，请打开导出文件核对。','Could not fully decode the file. Reopen the export to verify it.');}
    if(blob.size<=64*1024*1024&&globalThis.crypto?.subtle){
      try{result.sha256=await hash(blob);}catch{/* Optional disk comparison. */}
    }
    result.ok=!issues.length;
    return result;
  }
  async function matchFile(file,proof){
    return !!proof.sha256&&file.size===proof.bytes&&await hash(file)===proof.sha256;
  }
  function publish(proof,{name,language,download}){
    const doc=document,t=(zh,en)=>language()==='en'?en:zh;
    const total=proof.issues.length+(proof.guidance?.length||0);
    const label=()=>t('上次成品复检','Last export check')+' · '+(total?total+t(' 项待核对',' to review'):t('查看结果','View result'));
    function show(){
      const dialog=doc.createElement('dialog');dialog.id='exportProof';dialog.className='experience-dialog';
      const el=(tag,text)=>{const item=doc.createElement(tag);item.textContent=text;dialog.append(item);return item;};
      const close=el('button',t('关闭','Close'));close.onclick=()=>dialog.close();
      el('h2',t('成品复检','Export check'));
      if(proof.review&&typeof StudioQualityWorkspace!=='undefined')el('p',StudioQualityWorkspace.reviewText(proof.review,t));
      if(proof.reviewBasis&&typeof StudioQualityWorkspace!=='undefined')el('p',StudioQualityWorkspace.basisText(proof.reviewBasis,t));
      el('p',name+' · '+(proof.bytes/1e6).toFixed(2)+' MB · '+new Date(proof.checkedAt).toLocaleString());
      const a=proof.actual;
      if(a.widthMm){
        const size=x=>round(x.widthMm)+' × '+round(x.heightMm)+' mm';
        el('p',(proof.dimensions?t('目标 ','Target ')+size(proof.dimensions.requested)+' · ':'')+t('实测 ','Measured ')+size(a));
        if(proof.dimensions){
          const {difference,withinTolerance}=proof.dimensions;
          const signed=n=>(n>0?'+':'')+n+' mm';
          el('p',t('宽度偏差 ','Width difference ')+signed(difference.widthMm)+' · '+t('高度偏差 ','Height difference ')+signed(difference.heightMm)+
            (withinTolerance?t(' · 在容差内',' · Within tolerance'):t(' · 超出容差',' · Outside tolerance')));
        }
        if(a.dpi)el('p',a.widthPx+' × '+a.heightPx+' px · '+a.dpi+' × '+a.dpiY+' dpi · '+a.colour+' '+a.depth+' bit');
      }
      if(a.textCount!=null)el('p',a.textCount+t(' 个文字对象',' text objects')+' · '+a.embeddedImages+'/'+a.imageCount+t(' 个图片对象已嵌入',' images embedded')+(a.declaredFonts.length?' · '+a.declaredFonts.join(', '):''));
      if(a.content)el('p',(a.sample?t('渲染抽查 ','Rendered sample ')+a.sample.join(' × '):t('逐条带读取','All strips read'))+' · '+(a.content==='varied'?t('有像素变化','Pixel variation found'):t('未见像素变化','No pixel variation')));
      for(const issue of [...proof.issues,...(proof.guidance||[])])el('p','! '+t(issue.zh,issue.en));
      for(const row of proof.limits)el('p',t(row.zh,row.en));
      const status=el('p','');status.setAttribute('role','status');
      const refresh=()=>{status.textContent=proof.diskVerified?t('所选文件与导出内容逐字节摘要一致。','The selected file matches the export by SHA-256.'):t('已检查生成文件，尚未核对磁盘副本。','Checked the encoded file. Disk copy not verified.');};
      refresh();
      if(proof.sha256){
        const file=doc.createElement('input');file.type='file';file.hidden=true;dialog.append(file);
        el('button',t('选择已保存文件核对','Compare saved file')).onclick=()=>file.click();
        file.onchange=async()=>{
          const f=file.files[0];if(!f)return;file.value='';proof.diskVerified=false;
          try{proof.diskVerified=await matchFile(f,proof);refresh();
            if(!proof.diskVerified)status.textContent=t('文件与导出内容不同，请确认选择了原始导出文件。','File differs. Check that you selected the unmodified export.');
          }catch{status.textContent=t('无法读取所选文件。','Could not read the selected file.');}
        };
      }else el('p',t('本机不支持当前文件的摘要核对，或文件超过 64 MiB。','File comparison is unavailable here or the file exceeds 64 MiB.'));
      el('button',t('保存复检记录','Save check report')).onclick=async()=>{
        try{await download(new Blob([JSON.stringify({...proof,name,author:'a'},null,2)],{type:'application/json'}),'figure-export-check.json');}
        catch(e){status.textContent=e.message;}
      };
      doc.body.append(dialog);dialog.onclose=()=>dialog.remove();dialog.showModal();
    }
    const menu=doc.querySelector('.studio-drawers #exportOptions')||doc.querySelector('#exportMenu .header-menu-content'),status=doc.getElementById('imageExportStatus');
    for(const [target,id]of [[menu,'lastExportCheck'],[status,'imageExportCheck']]){
      if(!target)continue;
      const b=doc.getElementById(id)||doc.createElement('button');b.id=id;b.type='button';b.hidden=false;b.textContent=label();
      b.onclick=()=>{const popover=target.closest('#exportMenu');if(popover)popover.open=false;show();};
      if(target.id==='exportOptions')target.querySelector('#optionsPreflight,summary')?.after(b);
      else if(target===menu)target.append(b);else target.after(b);
    }
    return label();
  }
  return {check,matchFile,publish};
});
