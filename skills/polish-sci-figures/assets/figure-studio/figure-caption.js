/* Compare local caption and revision notes with figure records. */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.StudioFigureCaption=api;
})(typeof globalThis==='object'?globalThis:this,function(){
  'use strict';
  // Only explicit panel references are recognised. Naked letters and ambiguous
  // sample-size claims must be left for human review.
  function references(line,number=''){
    const labels=new Set(),figures=new Set();
    const ref=/(?:\b(?:[Ff]ig(?:ure)?s?\.?)|图)\s*([Ss]?\d+)\s*[(（]?([A-Za-z])?(?![a-zA-Z0-9])(?:[)）]?\s*[-–—~至]\s*[(（]?([A-Za-z])(?![a-zA-Z0-9]))?|(?:\b[Pp]anels?|面板|小图)\s*[(（]?([A-Za-z])(?![a-zA-Z0-9])(?:[)）]?\s*[-–—~至]\s*[(（]?([A-Za-z])(?![a-zA-Z0-9]))?|[(（]([A-Z])[)）]/g;
    const matches=Array.from(line.matchAll(ref));
    for(const m of matches)if(m[1])figures.add(m[1].toUpperCase());
    for(const m of matches){
      if(number&&(m[1]?m[1].toUpperCase()!==number:figures.size&&(!figures.has(number)||figures.size>1)))continue;
      const first=(m[2]||m[4]||m[6])?.toUpperCase(),last=(m[3]||m[5])?.toUpperCase();
      if(!first)continue;
      labels.add(first);
      if(last&&last>=first)for(let i=first.charCodeAt(0)+1;i<=last.charCodeAt(0);i++)labels.add(String.fromCharCode(i));
    }
    return [...labels];
  }
  function draft(records,english){
    return records.map(r=>{
      const names=r.groups.map(g=>g.name+' (n = '+g.n+')').join(english?', ':'，');
      const prefix=r.label?'('+r.label+') ':'';
      return prefix+(names?names+(r.method?(english?'. ':'。')+r.method:'')+(english?'.':'。'):english?'[Describe the panel and source]':'[补充小图内容与来源]');
    }).join('\n');
  }
  function compare(line,records,number){
    const labels=references(line,number),targets=[],missing=[],ambiguous=[],counts=[];
    for(const label of labels){
      const found=records.filter(r=>r.label.trim().toUpperCase()===label);
      if(!found.length)missing.push(label);
      else if(found.length>1)ambiguous.push(label);
      else targets.push(found[0]);
    }
    if(targets.length===1&&labels.length===1){
      for(const g of targets[0].groups){
        const name=g.name.replace(/[.*+?^$()|[\]\\]/g,'\\$&');
        const rx=new RegExp('(?:^|[\\s),，;；:：）])'+name+'\\s*[(（]\\s*n\\s*=\\s*(\\d+)\\s*[)）]','gu');
        for(const match of line.matchAll(rx))if(Number(match[1])!==g.n)counts.push({name:g.name,record:g.n,text:Number(match[1])});
      }
    }
    return {labels,targets,missing,ambiguous,counts};
  }
  function mount(host){
    const doc=host.document,t=(zh,en)=>host.language()==='en'?en:zh;
    const root=doc.createElement('details');root.id='figureCaption';root.className='figure-caption';
    function el(tag,id,parent=root){
      const n=doc.createElement(tag);if(id)n.id=id;parent.append(n);return n;
    }
    const translations=[];
    function named(tag,id,zh,en,parent){
      const n=el(tag,id,parent);n.textContent=t(zh,en);translations.push([n,zh,en]);return n;
    }
    named('summary','','图注、正文与返修','Legends, text & revisions');
    named('p','','生成分组、样本量与方法草稿。仅核对本图单字母引用和单面板明确组名后的样本量。请人工核对含义、检验与单位。','Draft groups, counts and methods. Checks single-letter references and explicit group counts for one panel per line. Verify meaning, tests and units manually.');
    const zh=named('button','captionZh','中文草稿','Chinese draft'),en=named('button','captionEn','英文草稿','English draft');
    const output=el('textarea','captionDraft');output.readOnly=true;output.rows=3;output.hidden=true;output.setAttribute('aria-label','图注草稿 / Caption draft');
    const figure=el('input','captionNumber',named('label','','图号（可选，例如 2 或 S1）','Figure number (optional, e.g. 2 or S1)'));figure.maxLength=8;
    const text=el('textarea','captionInput',named('label','','粘贴图注、正文片段或审稿意见，每行一项','Paste legend, text or reviewer comments, one per line'));
    text.placeholder='Fig. 2A · Control (n = 12)';text.rows=4;text.maxLength=30000;
    const check=named('button','captionCheck','核对并定位','Check & locate'),save=named('button','captionSave','保存返修记录','Save revision log');
    named('p','','内容仅在本次会话中保留。保存记录会包含粘贴的文字及相关组名。','Session only. Saved records include pasted text and related group names.');
    const status=el('p','captionStatus');status.setAttribute('role','status');
    const items=el('ol','captionResults');
    let owner,entries=[],language,busy=false,serial=0,edited=false,lastState;
    function refresh(){
      const id=host.captionProject();
      if(id!==owner){owner=id;serial++;entries=[];edited=false;items.replaceChildren();text.value='';figure.value='';output.value='';output.hidden=true;status.textContent='';}
      const state=host.captionState();
      if(lastState&&lastState!==state){
        output.hidden=true;
        if(entries.length)status.textContent=t('工程已更新，请重新核对修订记录。','The figure changed. Recheck your revision log.');
      }
      lastState=state;
      if(language!==host.language()){
        language=host.language();
        for(const [n,zh,en]of translations){
          if(n.firstChild?.nodeType===3)n.firstChild.nodeValue=t(zh,en);
        }
      }
    }
    function reset(){serial++;edited=true;items.replaceChildren();status.textContent='';}
    text.oninput=figure.oninput=reset;
    const select=rs=>rs.map(({id,label,revision,method,pending,groups})=>({id,label,revision,method,pending,groups:groups.map(({name,n})=>({name,n}))}));
    function draw(records){
      items.replaceChildren();
      for(const entry of entries){
        const line=entry.comment,match=compare(line,records,entry.figure);
        const now=select(match.targets),item=el('li','',items);
        el('strong','',item).textContent=line;
        const info=(zh,en)=>{el('p','',item).textContent=t(zh,en);};
        if(!match.labels.length)info('未找到本图的明确引用，请人工核对。','No explicit reference to this figure. Review manually.');
        if(match.missing.length)info('未找到面板 '+match.missing.join(', '),'Panel not found · '+match.missing.join(', '));
        if(match.ambiguous.length)info('图号重复 '+match.ambiguous.join(', '),'Duplicate labels · '+match.ambiguous.join(', '));
        for(const n of match.counts)info(n.name+' 样本量不符，文中 '+n.text+'，记录 '+n.record,n.name+' count differs. Text '+n.text+', record '+n.record);
        if(now.some(r=>r.pending))info('含草稿或过期统计，未引用该图结果。','Results omitted for pending data or outdated statistics.');
        for(const r of now){
          const b=el('button','',item);b.textContent=t('定位 ','Locate ')+r.label;
          b.onclick=()=>{if(owner!==host.captionProject()||!host.locate({panel:r.id}))info('请重新核对。','Check again.');};
        }
        const previous=entry.after||entry.before;
        const changed=JSON.stringify(now)!==JSON.stringify(previous);
        if(changed)info('目标面板或绑定记录已变化，请重新复核。','Target panel or binding changed. Review again.');
        if(entry.after&&changed){entry.lastConfirmed=entry.after;delete entry.after;delete entry.confirmedAt;}
        if(entry.before.length||now.length){
          const log=el('details','',item);
          el('summary','',log).textContent=t('初次记录与当前版本','First check and current version');
          const summary=rows=>rows.map(r=>[r.label,String(r.revision).slice(0,10),...r.groups.map(g=>g.name+' (n = '+g.n+')')].join(' · ')).join(' / ')||'—';
          el('p','',log).textContent=t('初次 · ','Before · ')+summary(entry.before);
          el('p','',log).textContent=t('当前 · ','Now · ')+summary(now);
        }
        const note=el('textarea','',item);note.rows=2;note.maxLength=1000;note.value=entry.note;
        note.placeholder=t('处理说明（可选）','Revision note (optional)');note.setAttribute('aria-label',note.placeholder);
        const flag=el('label','',item),box=el('input','',flag);box.type='checkbox';box.checked=!!entry.after;
        flag.append(t('已人工核对','Reviewed manually'));
        box.onchange=async()=>{
          const requested=box.checked;box.checked=false;
          if(!requested){delete entry.after;delete entry.confirmedAt;return;}
          await run(latest=>{
            const next=select(compare(line,latest,entry.figure).targets);
            if(JSON.stringify(next)!==JSON.stringify(now)){draw(latest);status.textContent=t('图形已变更，请对照后确认。','The figure changed. Compare and confirm again.');return;}
            entry.after=next;entry.confirmedAt=new Date().toISOString();box.checked=true;
          });
        };
        note.oninput=()=>{entry.note=note.value;box.checked=false;delete entry.after;delete entry.confirmedAt;};
      }
    }
    async function run(fn){
      refresh();if(busy)return;busy=true;status.textContent='';
      const before=serial;
      try{
        const records=await host.captionPanels();
        if(owner===host.captionProject()&&before===serial)await fn(records);
      }catch(e){status.textContent=e.message;}
      finally{busy=false;}
    }
    zh.onclick=en.onclick=e=>{const english=e.target===en;run(records=>{output.value=draft(records,english);output.hidden=false;});};
    check.onclick=()=>run(records=>{
      const num=figure.value.trim().toUpperCase();
      if(num&&!/^S?\d+$/.test(num))throw Error(t('请填写图号，如 2 或 S1。','Enter a figure number such as 2 or S1.'));
      const lines=text.value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
      if(!lines.length||lines.length>100)throw Error(t('每次可核对 1 至 100 行。','Enter between 1 and 100 lines.'));
      if(!entries.length||edited){
        const prior=entries.slice();
        entries=lines.map(comment=>{
          const index=prior.findIndex(row=>row.figure===num&&row.comment===comment);
          return index<0?{comment,figure:num,before:select(compare(comment,records,num).targets),note:''}:prior.splice(index,1)[0];
        });
        edited=false;
      }
      draw(records);
    });
    save.onclick=()=>run(async records=>{
      if(!entries.length||edited)throw Error(t('请先核对。','Run a check first.'));
      draw(records);
      await host.download({schema:'figure-studio-revisions/1',author:'a',createdAt:new Date().toISOString(),projectId:owner,entries},'figure-revisions.json');
    });
    root.ontoggle=refresh;refresh();
    return {element:root,refresh};
  }
  return {references,draft,compare,mount};
});
