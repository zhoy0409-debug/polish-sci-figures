/* Bounded, read-only checks. Imported text stays in this dialog and is never
 * added to the project, a revision log or a sharing copy. No remote targets,
 * macros, includes or embedded resources are evaluated. */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.StudioManuscriptReferences=api;
})(globalThis,function(){
'use strict';
const XML_LIMIT=8*1024*1024,MAX_TEXT=1000000,MAX_ENTRIES=2000;
const fail=msg=>{throw Error(msg);};
const invalid=()=>fail('无法读取此 Word 正文，请使用未加密的 .docx 或纯文本 / Cannot read Word body. Use an unencrypted .docx or plain text.');
const tooLarge=()=>fail('文稿过长，请拆分文稿后检查 / Document exceeds limits. Check smaller sections.');
const decode=bytes=>new TextDecoder('utf-8',{fatal:true}).decode(bytes);
async function wordBody(file){
  if(file.size>64*1024*1024)tooLarge();
  const tail=new DataView(await file.slice(Math.max(0,file.size-65557)).arrayBuffer());
  let offset=tail.byteLength-22;
  while(offset>=0&&(tail.getUint32(offset,true)!==0x06054b50||tail.getUint16(offset+20,true)+offset+22!==tail.byteLength))offset--;
  if(offset<0||tail.getUint32(offset+4,true)!==0)invalid();
  const count=tail.getUint16(offset+10,true),size=tail.getUint32(offset+12,true),index=tail.getUint32(offset+16,true);
  if(count>10000||size>4*1024*1024||index+size>file.size)invalid();
  const directory=new DataView(await file.slice(index,index+size).arrayBuffer());
  let item;
  for(let i=0,k=0;i<count;i++){
    if(k+46>size||directory.getUint32(k,true)!==0x02014b50)invalid();
    const u16=n=>directory.getUint16(k+n,true),u32=n=>directory.getUint32(k+n,true);
    const n=u16(28),next=k+46+n+u16(30)+u16(32);
    if(next>size)invalid();
    if(n===17&&decode(new Uint8Array(directory.buffer,k+46,n))==='word/document.xml'){
      if(item||u16(8)&1)invalid();
      item={method:u16(10),start:u32(42),compressed:u32(20),raw:u32(24),crc:u32(16)};
    }
    k=next;
  }
  if(!item)invalid();
  const {method,start,compressed,raw,crc}=item;
  if(raw>XML_LIMIT||compressed>XML_LIMIT)tooLarge();
  const header=new DataView(await file.slice(start,start+30).arrayBuffer());
  if(header.byteLength!==30||header.getUint32(0,true)!==0x04034b50||header.getUint16(8,true)!==method)invalid();
  const first=start+30+header.getUint16(26,true)+header.getUint16(28,true);
  if(first+compressed>index)invalid();
  let stream=file.slice(first,first+compressed).stream();
  if(method===8)stream=stream.pipeThrough(new DecompressionStream('deflate-raw'));
  else if(method!==0)invalid();
  const reader=stream.getReader(),bytes=new Uint8Array(raw);
  let used=0,checksum=-1;
  while(true){
    const {done,value}=await reader.read();if(done)break;
    if(used+value.length>raw){await reader.cancel();invalid();}
    bytes.set(value,used);used+=value.length;
    for(const byte of value){
      checksum^=byte;
      for(let j=0;j<8;j++)checksum=checksum>>>1^(checksum&1?0xedb88320:0);
    }
  }
  if(used!==raw||(~checksum>>>0)!==crc)invalid();
  return decode(bytes);
}
function wordLines(xml){
  if(/<!\s*(?:DOCTYPE|ENTITY)/i.test(xml))invalid();
  const doc=new DOMParser().parseFromString(xml,'application/xml');
  if(doc.querySelector('parsererror')||doc.documentElement.localName!=='document')invalid();
  const ns=doc.documentElement.namespaceURI;
  if(!['http://schemas.openxmlformats.org/wordprocessingml/2006/main','http://purl.oclc.org/ooxml/wordprocessingml/main'].includes(ns))invalid();
  const body=doc.getElementsByTagNameNS(ns,'body')[0];if(!body)invalid();
  const out=[];
  for(const p of body.getElementsByTagNameNS(ns,'p')){
    const row={text:'',defs:[],refs:[]};let instructions='';
    for(const node of p.getElementsByTagNameNS(ns,'*')){
      if(node.parentNode.closest('p')!==p||node.closest('del,moveFrom'))continue;
      switch(node.localName){
        case 't':row.text+=node.textContent;break;
        case 'tab':case 'br':row.text+=' ';break;
        case 'bookmarkStart':row.defs.push(node.getAttributeNS(ns,'name'));break;
        case 'fldSimple':instructions+=' '+node.getAttributeNS(ns,'instr')+' ';break;
        case 'instrText':instructions+=node.textContent;break;
        case 'fldChar':instructions+=' ';break;
        case 'hyperlink':row.refs.push(node.getAttributeNS(ns,'anchor'));break;
      }
    }
    for(const m of instructions.matchAll(/\b(?:REF|PAGEREF|NOTEREF)\s+"?([\w.-]+)/gi))row.refs.push(m[1]);
    row.refs=row.refs.filter(Boolean);row.defs=row.defs.filter(Boolean);out.push(row);
  }
  return out;
}
function quartoLines(text){
  if(text.length>MAX_TEXT)tooLarge();
  let fence='';
  return text.replace(/<!--[\s\S]*?-->/g,x=>x.replace(/[^\n]/g,' ')).split(/\r?\n/).map(line=>{
    const row={text:line,defs:[],refs:[]};
    const marker=line.match(/^\s*([~]{3,}|\x60{3,})/);
    if(marker){
      if(fence&&marker[1][0]===fence[0]&&marker[1].length>=fence.length){fence='';row.text='';return row;}
      if(!fence)fence=marker[1];
      const id=line.match(/^\s*(?:[~]{3,}|\x60{3,})\{[\w+-]+\s+(fig-[\w-]+)/);
      if(id)row.defs.push(id[1]);row.text='';return row;
    }
    if(fence){
      const label=line.match(/^\s*(?:#|\/\/)\|\s*label:\s*["']?(fig-[\w-]+)/);
      if(label)row.defs.push(label[1]);else row.text='';return row;
    }
    row.text=line.replace(/\x60[^\x60]*\x60/g,'');
    for(const m of row.text.matchAll(/\{[^{}\n]*#(fig-[\w-]+)[^{}\n]*\}/g))row.defs.push(m[1]);
    for(const m of row.text.matchAll(/(?:^|[^\w\\])@(?:\{)?(fig-[\w-]+)/g))row.refs.push(m[1]);
    return row;
  });
}
function inspect(lines,records,number,caption){
  const defs=new Map(),refs=new Set(),items=[];
  let total=0;
  for(const [i,row] of lines.entries()){
    if((total+=row.text.length)>MAX_TEXT||i>=50000||row.text.length>30000)tooLarge();
    for(const key of row.defs){if(!defs.has(key))defs.set(key,[]);defs.get(key).push(i+1);}
    for(const key of row.refs)refs.add(key);
  }
  const joined=caption.unfoldFigures(lines.map(r=>r.text).join('\n'));
  const excerpts=new Map();
  let offset=0,start=0;
  for(const [i,row] of lines.entries()){
    offset+=row.text.length;
    if(i===lines.length-1||joined[offset]==='\n'){
      if(offset-start>30000)tooLarge();
      excerpts.set(i,joined.slice(start,offset));
      start=offset+1;
    }
    offset++;
  }
  const add=(kind,index,label,targets=[])=>{
    if(items.length>=MAX_ENTRIES)tooLarge();
    items.push({kind,index:index+1,label,text:lines[index].text.slice(0,360),targets:targets.map(t=>t.id)});
  };
  for(const [i,row] of lines.entries()){
    for(const key of row.defs){
      if(defs.get(key).length>1)add('duplicate',i,key);
      else if(/^fig-/i.test(key)&&!refs.has(key))add('unused',i,key);
    }
    for(const key of new Set(row.refs)){
      const at=defs.get(key);
      add(!at?'unresolved':at.length===1?'linked':'duplicate',i,key+(at?' → '+at.join(', '):''));
    }
    const text=excerpts.get(i);
    if(!text||!caption.figureScopes(text).length)continue;
    const hit=caption.compare(text,records,number);
    if(hit.missing.length)add('missing',i,hit.missing.join(', '));
    if(hit.ambiguous.length)add('duplicate',i,hit.ambiguous.join(', '));
    if(hit.unassigned)add('uncertain',i,'');
    for(const n of hit.counts)add('count',i,n.label+' · '+n.name+' · '+n.text+' ≠ '+n.record,hit.targets.filter(r=>r.label===n.label));
    for(const e of hit.effects||[])add(e.status,i,[e.label,e.display].filter(Boolean).join(' · '),hit.targets.filter(r=>r.label===e.label));
    if(hit.targets.length)add('panel',i,hit.targets.map(r=>r.label).join(', '),hit.targets);
  }
  return items;
}
function mount(parent,{t,el,button,records,number,focus}){
  const box=el('details','','rs-card'),pick=el('input'),body=el('div');
  box.id='manuscriptCheck';pick.type='file';pick.hidden=true;pick.accept='.docx,.qmd,.md,.txt';pick.id='manuscriptFile';
  box.append(el('summary',t('检查 Word / Quarto 引用','Check Word / Quarto references')),
    el('p',t('仅检查所选文件。读取 Word 正文中的可见结果、书签和 REF 引用，或 Quarto 图标签与引用。不执行代码、不改写文件、不随工程保存。跨文件引用需要人工核实。',
      'One file only. Checks Word body text, bookmarks and REF fields or Quarto figure labels and references. No execution, write-back or project storage. Check external references manually.')),
    el('p',number?t('匹配明确归属的组样本量、两组相减的均值差及 95% CI。单位和其他结果请人工核实。当前图号 ','Checks explicit counts, signed mean differences and 95% CIs. Verify units and other results manually. Figure ')+number:t('请先在“结果与面板”填写图号，再核对正文面板。当前仅检查文档内部引用。','Choose a figure number to match printed panels. Checking internal references only.')),
    button(t('选取本机文稿','Select local manuscript'),()=>pick.click(),'manuscriptSelect'),pick,body);
  parent.append(box);
  let sequence=0;
  pick.onchange=async()=>{
    const file=pick.files[0];pick.value='';if(!file)return;
    const current=++sequence,word=/\.docx$/i.test(file.name);
    body.replaceChildren(el('p',t('正在检查…','Checking…')));
    try{
      if(!/\.(docx|qmd|md|txt)$/i.test(file.name))invalid();
      if(!word&&file.size>4*MAX_TEXT)tooLarge();
      const lines=word?wordLines(await wordBody(file)):quartoLines(decode(await file.arrayBuffer()));
      const hits=inspect(lines,records,number,number?StudioFigureCaption:{compare:()=>({targets:[],missing:[],ambiguous:[],counts:[]})});
      if(sequence!==current||!box.isConnected)return;
      const title={duplicate:t('重复或不唯一','Duplicate or ambiguous'),unresolved:t('本文件未找到目标','Unresolved here'),
        mismatch:t('均值差方向、数值或区间不符','Mean difference or interval mismatch'),reversed:t('方向相反，反向数值相符，请确认','Reversed contrast matches numerically. Confirm direction'),
        unverified:t('效应量或区间未核实','Estimate or interval unverified'),consistent:t('均值差和区间符合显示精度','Mean difference and interval match at displayed precision'),
        linked:t('已定位文档目标','Document target'),unused:t('本文件未引用','Not cited here'),panel:t('匹配面板','Panel match'),
        missing:t('未匹配面板','No panel'),count:t('样本量不符','Count mismatch'),uncertain:t('请核对归属','Check scope')};
      const unit=word?t('段 ','Paragraph '):t('行 ','Line ');
      const results=el('div'),controls=el('div','','rs-actions');
      const issues=hits.filter(h=>!['linked','panel','consistent'].includes(h.kind));
      body.replaceChildren(el('p',file.name+' · '+lines.length+t(word?' 段':' 行',word?' paragraphs':' lines')+t(' · 需核对 ',' · Review ')+issues.length),controls,results);
      function draw(items,page=0){
        results.replaceChildren();
        if(!items.length)results.append(el('p',t('没有匹配项。仅覆盖上述可识别引用。','No matches within the supported reference types.')));
        for(const item of items.slice(page,page+25)){
          const group=el('article','','rs-issue');
          const text=el('div');text.append(el('strong',unit+item.index+' · '+title[item.kind]+' '+item.label),el('p',item.text));
          group.append(text);
          for(const id of item.targets)group.append(button(t('定位 ','Locate ')+records.find(r=>r.id===id).label,()=>focus(id)));
          results.append(group);
        }
        if(page)results.append(button(t('上一页','Previous'),()=>draw(items,page-25)));
        if(page+25<items.length)results.append(button(t('下一页','Next'),()=>draw(items,page+25)));
      }
      controls.append(button(t('需核对','Review'),()=>draw(issues)),button(t('全部引用','All references'),()=>draw(hits)),
        button(t('清除文稿结果','Clear results'),()=>body.replaceChildren()));
      draw(issues.length?issues:hits);
    }catch(e){if(sequence===current)body.replaceChildren(el('p',e.message));}
  };
}
return {quartoLines,wordLines,wordBody,inspect,mount};
});
