/* Compare local caption and revision notes with figure records. */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.StudioFigureCaption=api;
})(typeof globalThis==='object'?globalThis:this,function(){
  'use strict';
  // Keep the three figure series distinct even when the panel letters coincide.
  // Use compact IDs across plans, editor controls, reviewer logs and the CLI.
  const validFigure=value=>/^(?=.{1,12}$)(?:S|ED)?\d+$/i.test(value);
  const markerPattern=()=>/((?:\b(?:supp(?:lementary|lemental)?\.?|(?:extended|ext\.?)[\s‐‑-]+data|ed)\s+)?\bfig(?:ure)?s?\.?|(?:(?:[补補]充?|附|(?:扩展|拓展|擴展|延伸)(?:数据|數據|资料|資料)?)\s*)?[图圖])\s*(?:(s|ed)\s*)?(\d+)|\bpanels?\b|面板|小图|[(（]([A-Z])[)）]|(?:[,，;；、&]|和|与|及|\band\b|\bor\b)\s*((?:s|ed)?\d+)(?=[a-z](?![a-z0-9]))/gi;
  // Unwrap only hard breaks inside a figure identifier. Preserve offsets and
  // all other line breaks, including the boundary between reviewer comments.
  function unfoldFigures(text){
    return /[\r\n]/.test(text)?text.replace(markerPattern(),(raw,lead)=>lead?raw.replace(/[\r\n]/g,' '):raw):text;
  }
  function series(lead){
    if(/^(?:ext|ed|扩展|拓展|擴展|延伸)/i.test(lead))return 'ED';
    return /^(?:supp|补|補|附)/i.test(lead)?'S':'';
  }
  function qualify(short,series){
    return (/^\d/.test(short)?series:'')+short.toUpperCase();
  }
  // The whole sequence of references is tokenised BEFORE choosing one
  // figure. The end of a clause cannot consume counts from the next figure.
  function spans(line,number='',scopes){
    number=String(number||'').trim().toUpperCase();
    // A short form ("Figs. 2A and 3B") is a boundary only in an
    // established figure context. A shared list of *panels* has no digits.
    // Keep all offsets in the unmodified manuscript so updating a panel
    // letter never replaces a character inside "Supp. Fig." or the number.
    const marker=markerPattern();
    const statistic=(letter,end)=>/^[npqrtufz]$/i.test(letter)&&/^\s*(?:[=＝<>＜＞≤≥≠≈]|[-‐‑– ]?values?\b|值|每组|per\s+(?:group|arm)\b)/i.test(line.slice(end));
    const list=[];let m,figure='',prefix='';
    while((m=marker.exec(line))){
      const [,lead,s,digits,single,short]=m;
      if(lead){
        prefix=series(lead);
        const explicit=(s||'').toUpperCase();
        // An inconsistent double prefix must not silently point to either series.
        figure=prefix&&explicit&&prefix!==explicit?'?'+digits:(prefix||explicit)+digits;
        if(scopes)addFigureList(scopes,figure,line.slice(marker.lastIndex),lead,prefix);
      }else if(short){
        if(!figure)continue;
        figure=qualify(short,prefix);
        scopes?.add(figure);
      }
      const group={figure,labels:[],start:m.index,end:marker.lastIndex};
      const add=v=>{v=v.toUpperCase();if(!group.labels.includes(v))group.labels.push(v);};
      if(single){
        // Standalone lowercase parentheticals such as (n) are not panel IDs.
        if(!/^[A-Z]$/.test(single)||statistic(single,group.end))continue;
        add(single);group.at=m.index+1;
      }else{
        const head=/^\s*[(（]?([a-z])(?![a-z0-9])[)）]?/i.exec(line.slice(group.end));
        if(head&&!statistic(head[1],group.end+head[0].length)&&!(/^\s+[a-z](?:\s|$)/.test(head[0])&&lead&&head[1]==='a')){
          add(head[1]);group.at=group.end+head[0].indexOf(head[1]);group.end+=head[0].length;
        }
      }
      while(group.labels.length){
        const more=/^\s*(?:([-–—~至]|to\b)|[,，、&]\s*(?:and\s+)?|and\b|及|和|与)\s*[(（]?([A-Za-z])(?![A-Za-z0-9])[)）]?/i.exec(line.slice(group.end));
        if(!more||statistic(more[2],group.end+more[0].length)||(!more[1]&&more[2]==='a'&&/\s+a\s/i.test(more[0]+' ')))break;
        const last=more[2].toUpperCase(),prev=group.labels.at(-1);
        if(more[1]&&last>=prev){
          for(let j=prev.charCodeAt(0)+1;j<=last.charCodeAt(0);j++)add(String.fromCharCode(j));
        }else add(last);
        group.end+=more[0].length;
      }
      marker.lastIndex=group.end;list.push(group);
    }
    const figures=new Set(list.map(r=>r.figure).filter(Boolean));
    for(const [i,r]of list.entries()){
      r.stop=list[i+1]?.start??line.length;
      r.active=!number||(r.figure?r.figure===number:!figures.size||figures.size===1&&figures.has(number));
      r.ambiguous=!number&&figures.size>1||r.figure.startsWith('?');
    }
    return list;
  }
  function references(line,number=''){
    return [...new Set(spans(line,number).filter(g=>g.active).flatMap(g=>g.labels))];
  }
  function figureScopes(line){
    const scopes=new Set();
    spans(line,'',scopes);
    return [...scopes];
  }
  // Let the user pick an actual reference, without assuming the first figure
  // mentioned in the manuscript is the one on the canvas.
  function figurePicker(field,text,t){
    const doc=field.ownerDocument,menu=doc.createElement('select');
    menu.id=field.id+'Choices';
    menu.onchange=()=>{
      field.value=menu.value;
      field.dispatchEvent(new Event('input',{bubbles:true}));
    };
    function update(){
      const choices=figureScopes(text.value).filter(validFigure);
      const value=field.value.trim().toUpperCase();
      menu.hidden=!choices.length||choices.length===1&&choices[0]===value;
      menu.setAttribute('aria-label',t('选择文中图号','Choose a cited figure'));
      menu.replaceChildren(new Option(t('选择文中图号','Choose a cited figure'), ''));
      menu.options[0].disabled=true;
      for(const id of choices){
        const name=id.startsWith('ED')?t('扩展数据图 ','Extended Data Fig. '):
          id.startsWith('S')?t('补图 ','Supplementary Fig. '):t('主图 ','Fig. ');
        menu.add(new Option(name+id.replace(/^\D+/,''),id));
      }
      menu.value=choices.includes(value)?value:'';
    }
    field.addEventListener('input',update);text.addEventListener('input',update);update();
    return {menu,update};
  }
  // Include bare numbers and ranges in figure-specific plan exports without
  // treating a following sample size as another figure.
  function addFigureList(numbers,prev,rest,lead,seriesPrefix){
    numbers.add(prev);
    const plural=/fig(?:ure)?s\b/i.test(lead);
    for(;;){
      const next=/^(?:\s*[(（]?[a-z][)）]?(?![a-z0-9])(?:\s*[-–—]\s*[a-z](?![a-z0-9]))?)?\s*(,|，|、|&|和|与|及|至|[-–—]|\band\b|\bor\b|\bto\b)\s*(?:and\s+)?((?:s|ed)?\d+)(?!\d|\.\d)/i.exec(rest);
      if(!next)break;
      if(!plural&&/^[,，]$/.test(next[1])&&!/^(?:s|ed)/i.test(next[2])&&!/^[a-z](?![a-z0-9])/i.test(rest.slice(next[0].length)))break;
      const value=qualify(next[2],seriesPrefix),prefix=value.replace(/\d+$/,'');
      if(/^(?:[-–—至]|to)$/i.test(next[1])&&prev.replace(/\d+$/,'')===prefix){
        const a=Number(prev.slice(prefix.length)),b=Number(value.slice(prefix.length));
        if(Number.isSafeInteger(a)&&Number.isSafeInteger(b)&&b-a<=100)for(let i=a+1;i<b;i++)numbers.add(prefix+i);
      }
      numbers.add(value);prev=value;rest=rest.slice(next[0].length);
    }
  }
  function draft(records,english){
    return records.map(r=>{
      const names=r.groups.map(g=>g.name+' (n = '+g.n+')').join(english?', ':'，');
      const prefix=r.label?'('+r.label+') ':'';
      const annotation=!r.pending&&r.annotationText;
      const method=r.method?(annotation?(english?'Primary analysis · ':'主分析 · '):'')+r.method:'';
      const parts=[names,method,annotation,estimateLine(r,english)].filter(Boolean);
      return prefix+(parts.length?parts.join(english?'. ':'。')+(english?'.':'。'):english?'[Describe the panel and source]':'[补充小图内容与来源]');
    }).join('\n');
  }
  function estimateLine(record,english){
    if(!record?.estimand||record.pending||!record.groups?.length)return '';
    // Reuse the exact group/direction and numeric checks made by the
    // caption reviewer. Other models or ambiguous labels stay unfilled.
    const line=compareEffect('mean difference',record)?.display;
    if(!line)return '';
    return (english?'Mean difference, ':'均值差，')+line+(record.estimand.ciMethod?' · '+record.estimand.ciMethod:'');
  }
  // Compare only explicit two-group mean differences with a stated direction.
  // Unit conversion, model identity and alternative estimands require review.
  function compareEffect(body,panel){
    if(!/(?:\bmean difference\b|均值差|均数差|95\s*[%％]\s*(?:CI\b|confidence\s+interval\b|置信区间))/i.test(body))return null;
    const unknown={status:'unverified',label:panel?.label||'',display:''};
    const e=panel?.estimand;
    if(panel?.pending||!e||panel.groups.length!==2||!Number.isFinite(e.estimate)||!Array.isArray(e.ci95)||
        e.ci95.length!==2||!e.ci95.every(Number.isFinite)||e.ci95[0]>e.ci95[1])return unknown;
    const names=panel.groups.map(g=>g.name);
    if(names[0]===names[1]||names.some(n=>typeof n!=='string'||!n||n.length>100||/[()\r\n]/.test(n)))return unknown;
    const order=[names,[names[1],names[0]]].find(([a,b])=>e.name==='mean('+a+') - mean('+b+')'||e.name==='paired mean('+a+' - '+b+')');
    if(!order)return unknown;
    const escape=s=>s.replace(/[.*+?^$()|[\]\\]/g,'\\$&');
    const direction=(a,b)=>new RegExp('(?:^|[^\\p{L}\\d_])(?:mean\\()?'+escape(a)+'\\)?\\s*[-−–减]\\s*(?:mean\\()?'+escape(b)+'\\)?(?![\\p{L}\\d_])','u').test(body);
    const same=direction(...order),inverse=direction(order[1],order[0]);
    const original=[e.estimate,...e.ci95],fmt=n=>Number(n.toPrecision(6));
    unknown.display=order.join(' − ')+' = '+fmt(original[0])+' (95% CI '+fmt(original[1])+' – '+fmt(original[2])+')';
    if(same===inverse||/(?:adjusted|standardized|standardised|校正|调整后|标准化|sensitivity|bootstrap|敏感性|自助法|自举法)/i.test(body))return unknown;
    const numeric='([+−-]?(?:\\d{1,12}(?:\\.\\d{1,12})?|\\.\\d{1,12}))';
    const pairs=new RegExp(numeric+'\\s*[（(,，;；]?\\s*95\\s*[%％]\\s*(?:CI\\b|confidence\\s+interval\\b|置信区间)\\s*[:：=＝]?\\s*[\\[(（]?\\s*'+numeric+
      '\\s*(?:to|至|到|[-–—−,，])\\s*'+numeric+'(?![\\deE%％]|\\.\\d)','gi');
    const matches=[...body.matchAll(pairs)];
    if(matches.length!==1)return unknown;
    const m=matches[0],before=body.slice(0,m.index);
    if(/[\d.eE%％]$/.test(before)||/[\d]\s*,\s*$/.test(before)||
        /(?:median|risk ratio|odds ratio|hazard ratio|中位数|风险比|\b(?:HR|OR|RR|SD|SE)\b)/i.test(body))return unknown;
    const expected=same?original:[-original[0],-original[2],-original[1]];
    const mismatch=m.slice(1).some((text,i)=>{
      const value=Number(text.replace('−','-')),precision=(text.split('.')[1]||'').length;
      const tolerance=.5*10**(-precision)+Number.EPSILON*Math.max(1,Math.abs(expected[i]))*8;
      return (value*expected[i]<0)||Math.abs(value-expected[i])>tolerance;
    });
    return {...unknown,status:mismatch?'mismatch':inverse?'reversed':'consistent'};
  }
  function compare(line,records,number){
    const parts=spans(line,number),targets=[],missing=[],ambiguous=[],counts=[],effects=[];
    // Without an explicit choice, a multi-figure excerpt cannot safely be
    // linked to this canvas, even if two figures have an A and a B.
    if(parts.some(r=>r.ambiguous))return {labels:[],targets,missing,ambiguous,counts,effects,unassigned:true};
    const labels=[...new Set(parts.filter(g=>g.active).flatMap(g=>g.labels))];
    let unassigned=false;
    const unique=new Map();
    for(const label of labels){
      const found=records.filter(r=>r.label.trim().toUpperCase()===label);
      if(!found.length)missing.push(label);
      else if(found.length>1)ambiguous.push(label);
      else{targets.push(found[0]);unique.set(label,found[0]);}
    }
    for(const part of parts){
      if(!part.active)continue;
      const body=line.slice(part.end,part.stop);
      const panel=part.labels.length===1&&!part.ambiguous&&unique.get(part.labels[0]);
      const effect=compareEffect(body,panel);
      if(effect)effects.push(effect);
      let matched=0;
      const groups=panel&&!panel.pending?panel.groups:[];
      const names=new Map();
      for(const g of groups)names.set(g.name,(names.get(g.name)||0)+1);
      for(const g of groups){
        if(!g.name||names.get(g.name)!==1||!body.includes(g.name))continue;
        const name=g.name.replace(/[.*+?^$()|[\]\\]/g,'\\$&');
        const rx=new RegExp('(?:^|[),，;；:：）·。]|\\band\\b|[和与及])\\s*'+name+'\\s*[(（]\\s*[nN]\\s*[=＝]\\s*(\\d+)\\s*[)）]','gu');
        for(const match of body.matchAll(rx)){
          matched++;
          if(Number(match[1])!==g.n)counts.push({label:panel.label,name:g.name,record:g.n,text:Number(match[1])});
        }
      }
      if(part.ambiguous||matched<(body.match(/\b[nN]\s*[=＝]\s*\d+/g)||[]).length)unassigned=true;
    }
    return {labels,targets,missing,ambiguous,counts,effects,unassigned};
  }
  function effectMessage(effect,t){
    const names={mismatch:['均值差方向、数值或区间不符','Mean difference or interval mismatch'],
      reversed:['相减方向相反，按反向核算数值相符，请确认方向','Reversed contrast matches numerically. Confirm direction'],
      consistent:['均值差和区间与显示精度相符，仍需核实单位','Mean difference and interval match at displayed precision. Verify units'],
      unverified:['未能核实效应量和区间，请核对分组、方向及来源','Estimate and interval unverified. Check groups, direction and source']};
    return t(...names[effect.status])+(effect.display?' · '+effect.display:'');
  }
  const SCHEMA='figure-studio-revisions/1',MAX_BYTES=8*1024*1024;
  const newUid=()=>globalThis.crypto?.randomUUID?.()||require('node:crypto').randomUUID();
  // Compact, language-independent snapshots. Never store source tables, free
  // text from the worksheet or one P value on behalf of multiple contrasts.
  function evidence(r){
    const e=r.estimand,a=r.annotation;
    const mean=!r.pending&&e&&typeof e.name==='string'&&compareEffect('mean difference',r)?.display?
      {name:e.name,estimate:e.estimate,ci95:e.ci95.slice(),ciMethod:(e.ciMethod||'').slice(0,100)}:null;
    const mark=!r.pending&&a&&['primary','sensitivity'].includes(a.role)&&typeof a.method==='string'?
      {role:a.role,active:!!a.active,method:a.method.slice(0,120),p:Number.isFinite(a.p_value)&&a.p_value>=0&&a.p_value<=1?a.p_value:null}:null;
    return {mean,mark};
  }
  const select=rs=>rs.map(r=>({id:r.id,label:r.label,revision:r.revision,method:r.method,pending:r.pending,
    groups:r.groups.map(({name,n})=>({name,n})),evidence:evidence(r)}));
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  function markText(a,t,exact=false){
    if(!a)return '—';
    return [a.active?t('图上标注','Figure annotation'):t('未标注','Not annotated'),
      a.role==='sensitivity'?t('敏感性分析','Sensitivity analysis'):t('主分析','Primary analysis'),
      a.method,a.p===null?'':'P = '+(exact?a.p:Number(a.p.toPrecision(6)))].filter(Boolean).join(' · ');
  }
  function meanText(e,exact=false){
    const fmt=n=>exact?n:Number(n.toPrecision(6));
    return e?[e.name+' = '+fmt(e.estimate)+' (95% CI '+e.ci95.map(fmt).join(' – ')+')',e.ciMethod].filter(Boolean).join(' · '):'—';
  }
  // A revision hash includes presentation changes. Only describe differences
  // actually observed in two comparable snapshots of the same panel.
  function differences(before,now,t){
    const lines=[];
    for(const r of now){
      const prev=before.find(b=>r.id===b.id);
      if(!prev||prev.pending||r.pending)continue;
      const change=(name,a,b)=>{if(a!==b)lines.push((r.label||r.id)+' · '+name+'  '+a+' → '+b);};
      change(t('主分析方法','Primary method'),prev.method||'—',r.method||'—');
      const byName=groups=>new Map(groups.map(g=>[g.name,g.n]));
      const old=byName(prev.groups),next=byName(r.groups);
      if(old.size===prev.groups.length&&next.size===r.groups.length){
        for(const name of new Set([...old.keys(),...next.keys()]))change(name+' · n',old.get(name)??'—',next.get(name)??'—');
      }else if(!same(prev.groups,r.groups))lines.push((r.label||r.id)+t(' · 组名重复，请对照两版分组。',' · Duplicate group names. Compare both group lists.'));
      if(!prev.evidence||!r.evidence)continue;
      // Expand precision only when the usual display would hide a change.
      const compareValues=(key,label,format)=>{
        const a=prev.evidence[key],b=r.evidence[key];
        if(same(a,b))return;
        const exact=format(a)===format(b);
        change(label,format(a,exact),format(b,exact));
      };
      const a=prev.evidence.mean,b=r.evidence.mean,label=t('主分析均值差','Primary mean difference');
      if(a&&b&&a.name===b.name&&a.ciMethod===b.ciMethod&&same(a.ci95,b.ci95)){
        compareValues('mean',label+' · '+a.name,(e,exact)=>exact?e.estimate:Number(e.estimate.toPrecision(6)));
      }else compareValues('mean',label,meanText);
      compareValues('mark',t('标注设置','Annotation'),(a,exact)=>markText(a,t,exact));
    }
    return lines;
  }
  // R1, R2, ... are stable comment IDs, not reviewer assignments.
  // Guess only from a single explicit reviewer prefix on this very line.
  function reviewerPrefix(line){
    const text=line.normalize('NFKC').trim();
    const m=/^(?:reviewer\s*(?:(?:no\.?|number|#)\s*)?|审稿(?:人|专家)\s*#?\s*)([1-9]\d{0,2}|[一二三四五六七八九十])(?=[\s.:,、)）\-–—]|$)/i.exec(text);
    if(!m)return '';
    const rest=text.slice(m[0].length);
    if(/^\s*(?:[,，&、\/]|and\b|和|与|及)\s*#?(?:\d|[一二三四五六七八九十])/i.test(rest)||
       /(?:reviewer|审稿(?:人|专家))\s*(?:no\.?|number|#)?\s*(?:\d|[一二三四五六七八九十])/i.test(rest))return '';
    return /^\d/.test(m[1])?m[1]:String('一二三四五六七八九十'.indexOf(m[1])+1);
  }
  function parseLog(raw,projectId){
    const fail=code=>{throw Error(code);};
    if(typeof raw!=='string'||new Blob([raw]).size>MAX_BYTES)fail('invalid-log');
    let data;try{data=JSON.parse(raw);}catch{fail('invalid-log');}
    if(data?.schema!==SCHEMA||!Array.isArray(data.entries)||!data.entries.length||data.entries.length>100)fail('invalid-log');
    if(data.projectId!==projectId)fail('other-project');
    const str=(v,n)=>typeof v==='string'&&v.length<=n?v:fail('invalid-log');
    const snapshots=rows=>{
      if(!Array.isArray(rows)||rows.length>24)fail('invalid-log');
      const seen=new Set();
      return rows.map(r=>{
        if(!/^panel-\d+$/.test(str(r?.id,48))||seen.has(r.id)||!/^[a-f0-9]{64}$/.test(str(r.revision,64))||!Array.isArray(r.groups)||r.groups.length>1000)fail('invalid-log');
        seen.add(r.id);
        const row={id:r.id,label:str(r.label,512),revision:r.revision,method:str(r.method||'',120),pending:!!r.pending,
          groups:r.groups.map(g=>({name:str(g?.name,500),n:Number.isSafeInteger(g.n)&&g.n>=0?g.n:fail('invalid-log')}))};
        // Older v1 files have no evidence fields. Preserve this distinction
        // from a new snapshot with no applicable mean or figure annotation.
        if(r.evidence!==undefined){
          const {mean,mark}=r.evidence||{};
          if(mean!==null&&(!mean||!str(mean.name,240)||!Number.isFinite(mean.estimate)||!Array.isArray(mean.ci95)||
             mean.ci95.length!==2||!mean.ci95.every(Number.isFinite)||mean.ci95[0]>mean.ci95[1]||
             typeof mean.ciMethod!=='string'||mean.ciMethod.length>100))fail('invalid-log');
          if(mark!==null&&(!mark||!['primary','sensitivity'].includes(mark.role)||typeof mark.active!=='boolean'||
             typeof mark.method!=='string'||mark.method.length>120||
             mark.p!==null&&(!Number.isFinite(mark.p)||mark.p<0||mark.p>1)))fail('invalid-log');
          row.evidence=evidence({...row,estimand:mean,annotation:mark&&{...mark,p_value:mark.p}});
          if(Boolean(mean)!==Boolean(row.evidence.mean)||Boolean(mark)!==Boolean(row.evidence.mark))fail('invalid-log');
        }
        return row;
      });
    };
    if(data.sequence!=null&&(!Number.isSafeInteger(data.sequence)||data.sequence<0||data.sequence>99999999))fail('invalid-log');
    const ids=new Set(),uids=new Set(),entries=data.entries.map((v,i)=>{
      const comment=str(v?.comment,30000),figure=str(v.figure??'',12).toUpperCase(),id=str(v.id??'R'+(i+1),12);
      if(!/^R[1-9]\d{0,7}$/.test(id)||ids.has(id)||!comment.trim()||/[\r\n]/.test(comment)||figure&&!validFigure(figure))fail('invalid-log');
      ids.add(id);
      const uid=v.uid==null?newUid():str(v.uid,36);
      if(!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(uid)||uids.has(uid))fail('invalid-log');
      uids.add(uid);
      const entry={id,uid,comment,figure,before:snapshots(v.before),note:str(v.note??'',1000),reply:str(v.reply??'',4000)};
      if(v.original!=null){
        entry.original=str(v.original,30000);
        if(!entry.original.trim()||/[\r\n]/.test(entry.original))fail('invalid-log');
      }
      const prefix=reviewerPrefix(entry.original??entry.comment);
      entry.reviewer=v.reviewer==null?prefix:str(v.reviewer,3);
      if(entry.reviewer&&!/^[1-9]\d{0,2}$/.test(entry.reviewer))fail('invalid-log');
      if(prefix&&entry.reviewer!==prefix)entry.reviewer=prefix;
      if(v.bound!=null)entry.bound=snapshots(v.bound);
      if(v.after||v.lastConfirmed){
        entry.lastConfirmed=snapshots(v.after||v.lastConfirmed);
        if(v.confirmedAt||v.previousAt)entry.previousAt=str(v.confirmedAt||v.previousAt,64);
      }
      return entry;
    });
    if(new Set(entries.map(e=>e.figure)).size>1||entries.map(e=>e.comment).join('\n').length>30000)fail('invalid-log');
    return entries;
  }
  function resetConfirmation(entry){
    if(entry.after){entry.lastConfirmed=entry.after;entry.previousAt=entry.confirmedAt;}
    delete entry.confirmedAt;delete entry.after;
  }
  function amend(entry,comment,figure){
    if(entry.comment!==comment||entry.figure!==figure){
      entry.original??=entry.comment;
      entry.comment=comment;entry.figure=figure;
      resetConfirmation(entry);
    }
    return entry;
  }
  function reconcile(previous,lines,figure,records,nextId){
    const pool=new Set(previous),inferred=[];
    const rows=Array(lines.length);
    // Match exact text globally first so that inserting a line does not move
    // replies from one comment to another. Never fuzzy-match duplicate lines.
    for(const normalize of [s=>s,s=>s.normalize('NFKC').toLowerCase().replace(/\s+|[.,。；;]+$/g,'')]){
      lines.forEach((comment,i)=>{
        if(rows[i])return;
        const hits=[...pool].filter(e=>e.figure===figure&&normalize(e.comment)===normalize(comment));
        if(!hits.length||hits.length>1&&hits[0].comment!==comment)return;
        rows[i]=amend(hits[0],comment,figure);pool.delete(hits[0]);
      });
    }
    lines.forEach((comment,i)=>{
      if(rows[i])return;
      const prev=previous[i],match=compare(comment,records,figure);
      const retain=pool.has(prev)&&lines.length===previous.length&&prev.figure===figure&&
        reviewerPrefix(comment)===reviewerPrefix(prev.comment)&&
        same(figureScopes(comment),figureScopes(prev.comment))&&
        same(match.labels,references(prev.comment,prev.figure))&&match.labels.length>0;
      if(retain){rows[i]=amend(prev,comment,figure);pool.delete(prev);if(prev.note||prev.reply||prev.after||prev.lastConfirmed)inferred.push(prev.id);}
      else rows[i]={id:nextId(),uid:newUid(),comment,figure,before:select(match.targets),note:'',reply:'',reviewer:reviewerPrefix(comment)};
    });
    return {rows,inferred,removed:[...pool]};
  }
  function resolve(entry,records){
    const match=compare(entry.comment,records,entry.figure),bound=entry.bound??entry.before;
    const scopes=figureScopes(entry.comment);
    const wrongFigure=scopes.some(id=>!validFigure(id))||(entry.figure?
      scopes.length>0&&!scopes.includes(entry.figure.toUpperCase()):scopes.length>1);
    const targetIds=bound.map(r=>r.id);
    const stable=targetIds.map(id=>records.find(r=>r.id===id)).filter(Boolean);
    const now=select(bound.length?stable:match.targets);
    const redirected=!!bound.length&&!same(targetIds,match.targets.map(r=>r.id));
    const previous=entry.after||entry.lastConfirmed||entry.before;
    const comparable=now.map(({evidence,...panel},i)=>previous[i]?.evidence?{...panel,evidence}:panel);
    const changed=!same(comparable,previous);
    if(changed||wrongFigure)resetConfirmation(entry);
    return {match,now,redirected,changed,bound,wrongFigure,missing:targetIds.filter(id=>!stable.some(s=>s.id===id))};
  }
  function responseRows(entries,records){
    return entries.map(entry=>{
      const {now,missing,redirected,match}=resolve(entry,records);
      const ready=!!(entry.reviewer&&entry.after&&entry.reply.trim()&&!missing.length&&!redirected&&
        !match.missing.length&&!match.ambiguous.length&&!now.some(r=>r.pending));
      return {entry,now,missing,redirected,ready};
    });
  }
  function responseDraft(rows,scope,t){
    if(!scope)return '';
    const author=scope==='author';
    const place=(e,list)=>list.map(r=>r.label?(e.figure?'Fig. '+e.figure:'').replace(/^Fig\. ED/,'Extended Data Fig. ')+r.label:'').filter(Boolean).join(', ');
    return rows.filter(r=>author||r.ready&&r.entry.reviewer===scope).map(({entry:e,now,missing,redirected})=>{
      const before=place(e,e.before),current=place(e,now);
      const location=missing.length||!current?t('待确认','Unconfirmed'):current+(redirected?t('（请确认）',' (check)'):'');
      const reviewer=e.reviewer?t('审稿人 ','Reviewer ')+e.reviewer:t('未分配','Unassigned');
      const state=t(e.after?'已核对':e.note.trim()?'有修改说明，待核对':'待处理',e.after?'Reviewed':e.note.trim()?'Change noted, pending review':'Pending');
      return e.id+' · '+reviewer+(author?' · '+state:'')+'\n'+
        t('意见　','Comment  ')+(e.original??e.comment)+'\n'+
        (before||current?t('位置　','Location  ')+(before&&before!==location?before+' → ':'')+location+'\n':'')+
        t('回复　','Response  ')+(e.reply.trim()||t('［待填写］','[To complete]'));
    }).join('\n\n');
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
    named('p','','每行一条。按面板核对组样本量、明确写出两组相减方向的均值差与 95% CI。检验、单位与其他结果请人工核实。','One item per line. Checks group counts and explicit two-group mean differences with 95% CI by panel. Verify tests, units and other results manually.');
    const zh=named('button','captionZh','中文草稿','Chinese draft'),en=named('button','captionEn','英文草稿','English draft');
    const output=el('textarea','captionDraft');output.readOnly=true;output.rows=3;output.hidden=true;output.setAttribute('aria-label','图注草稿 / Caption draft');
    const figure=el('input','captionNumber',named('label','','图号（可选）','Figure number (optional)'));figure.maxLength=12;
    function numberHint(){figure.placeholder=t('主图 2 · 扩展数据 ED2 · 补图 S2','Main 2 · Extended Data ED2 · Suppl. S2');}
    numberHint();
    const text=el('textarea','captionInput',named('label','','粘贴图注、正文片段或审稿意见，每行一项','Paste legend, text or reviewer comments, one per line'));
    const picker=figurePicker(figure,text,t);figure.parentNode.after(picker.menu);
    text.placeholder='Fig. 2A · Control (n = 12)';text.rows=4;text.maxLength=30000;
    const check=named('button','captionCheck','核对并定位','Check & locate'),save=named('button','captionSave','保存返修记录','Save revision log');
    const section=el('div','captionFiles');section.className='caption-buttons';
    const keep=named('button','captionKeep','存本机草稿','Save locally',section);
    const restore=named('button','captionRestore','载入本机草稿','Load local draft',section);
    const load=named('button','captionImport','导入返修记录','Import log',section);
    const replies=named('button','captionReplies','导出回复草稿','Export responses',section);
    const file=el('input','captionFile');file.type='file';file.accept='.json,application/json';file.hidden=true;
    named('p','','文字、备注和组名不随工程保存。请单独保存记录或本机草稿。导入后须复核。','Comments, notes and group names are separate from your project. Save a log or a local draft. Verify imported items again.');
    const status=el('p','captionStatus');status.setAttribute('role','status');
    const proposal=el('div','captionProposed');proposal.hidden=true;
    const summary=el('p','captionProgress'),filter=el('select','captionFilter');
    filter.setAttribute('aria-label','筛选返修意见 / Filter revisions');
    for(const [value,cn,us]of [['all','全部意见','All comments'],['todo','待核实','Needs review'],['done','已核对','Reviewed'],['changed','版本有变化','Changed version']]){
      named('option','',cn,us,filter).value=value;
    }
    const items=el('ol','captionResults');
    let owner,entries=[],language,busy=false,serial=0,edited=false,lastState,lastData,sequence=0;
    let cached=null,undoImport=null,localBefore=null;
    // The linked-table preview only needs IDs from the open review log.
    // Do not copy reviewer text, private notes or replies into project data.
    host.bindReviewReferences?.(ids=>owner!==host.captionProject()||edited?[]:entries.filter(entry=>
      (entry.bound??entry.before).some(panel=>ids.includes(panel.id))).map(entry=>entry.id));
    const nextId=()=>{
      if(sequence>=99999999)throw Error(t('返修编号已用尽，请新建返修记录。','No revision numbers left. Start a new log.'));
      return 'R'+(++sequence);
    };
    const localKey=()=>SCHEMA+'/'+owner;
    function storage(){
      try{return localStorage.getItem(localKey());}catch{return null;}
    }
    const undo=named('button','captionUndoImport','撤回记录替换','Undo replacement');undo.hidden=true;
    const erase=named('button','captionForget','移除本机草稿','Remove local draft');erase.hidden=true;
    function localUI(){restore.disabled=!localBefore;erase.hidden=!localBefore;}
    function resetProposal(){proposal.replaceChildren();proposal.hidden=true;}
    function refresh(){
      const id=host.captionProject(),state=host.captionState(),generation=host.captionGeneration?.();
      if(id!==owner){
        owner=id;serial++;entries=[];edited=false;sequence=0;undoImport=null;cached=null;
        filter.hidden=true;undo.hidden=true;summary.textContent='';filter.value='all';resetProposal();
        items.replaceChildren();text.value='';figure.value='';output.value='';output.hidden=true;status.textContent='';
        localBefore=storage();localUI();picker.update();
      }
      if(lastState&&(lastState!==state||lastData!==generation)){
        output.hidden=true;resetProposal();cached=null;
        if(entries.length){
          items.replaceChildren();filter.hidden=true;summary.textContent='';
          status.textContent=t('工程已更新。请点“核对并定位”查看变化，备注和回复仍保留。','Figure changed. Check again to compare. Notes and responses are retained.');
        }
      }
      lastState=state;lastData=generation;
      if(language!==host.language()){
        language=host.language();resetProposal();numberHint();picker.update();
        for(const [n,zh,en]of translations)if(n.firstChild?.nodeType===3)n.firstChild.nodeValue=t(zh,en);
        if(cached&&!edited)draw(cached);
      }
    }
    function reset(){serial++;edited=true;resetProposal();items.replaceChildren();status.textContent='';summary.textContent='';filter.hidden=true;}
    text.oninput=figure.oninput=reset;
    function button(parent,cn,us,fn){
      const b=el('button','',parent);b.type='button';b.textContent=t(cn,us);b.onclick=fn;return b;
    }
    function ask(message,confirm){
      resetProposal();proposal.hidden=false;el('p','',proposal).textContent=message;
      button(proposal,'确认','Confirm',()=>{resetProposal();confirm();});
      button(proposal,'取消','Cancel',resetProposal);
      proposal.scrollIntoView({block:'nearest'});
    }
    function updateFilter(){
      const done=entries.filter(e=>e.after).length;
      summary.textContent=t('已核对 ','Reviewed ')+done+' / '+entries.length+' · '+t('已有回复 ','With responses ')+entries.filter(e=>e.reply.trim()).length;
      filter.hidden=!entries.length;
      for(const row of items.children)row.hidden=filter.value==='changed'?row.dataset.changed!=='true':filter.value!=='all'&&filter.value!==row.dataset.status;
    }
    filter.onchange=updateFilter;
    function draw(records){
      cached=records;items.replaceChildren();
      for(const entry of entries){
        const result=resolve(entry,records),{match,now,redirected,changed,bound,missing}=result;
        const item=el('li','',items);item.dataset.id=entry.id;item.dataset.changed=String(changed||redirected);
        const info=(zh,en)=>{el('p','',item).textContent=t(zh,en);};
        const action=(cn,us,fn)=>button(item,cn,us,fn);
        const caption=r=>(r.label||'—')+' · '+r.id;
        const notesChanged=()=>{serial++;resetProposal();resetConfirmation(entry);box.checked=false;item.dataset.status='todo';updateFilter();};
        item.dataset.status=entry.after?'done':'todo';
        el('strong','',item).textContent=entry.id+' · '+(entry.original??entry.comment);
        if(entry.original!=null)info('当前核对文字 · '+entry.comment,'Current working text · '+entry.comment);
        if(!match.labels.length)info('未找到本图的明确引用，请人工核对。','No explicit reference to this figure. Review manually.');
        if(match.missing.length)info('未找到面板 '+match.missing.join(', '),'Panel not found · '+match.missing.join(', '));
        if(match.ambiguous.length)info('图号重复 '+match.ambiguous.join(', '),'Duplicate labels · '+match.ambiguous.join(', '));
        if(match.unassigned)info('有跨图或不能唯一归属的引用或样本量，请人工核实。','Some references or counts cannot be assigned unambiguously. Check manually.');
        if(!redirected)for(const n of match.counts)info(n.label+' · '+n.name+' 样本量不符，文中 '+n.text+'，记录 '+n.record,n.label+' · '+n.name+' count differs. Text '+n.text+', record '+n.record);
        if(!redirected)for(const effect of match.effects)el('p','',item).textContent=effectMessage(effect,t);
        if(now.some(r=>r.pending))info('含草稿或过期统计，未引用该图结果。','Results omitted for pending data or outdated statistics.');
        if(missing.length)info('原小图已移除 · '+missing.join(', '),'Original panel removed · '+missing.join(', '));
        if(redirected)info('图号指向已变化。保留原面板关联，请核对引用。','Reference changed. The original panel link has been kept.');
        if(changed){
          const changes=differences(entry.lastConfirmed||entry.before,now,t);
          if(!changes.length)info('目标面板或绑定记录已变化，请重新复核。','Target panel or binding changed. Review again.');
          else{
            const delta=el('details','',item);delta.className='rs-changes';delta.open=changes.length<=3;
            el('summary','',delta).textContent=(entry.lastConfirmed?t('与上次核对相比','Since last review'):t('与初次记录相比','Since first check'))+
              t(' · '+changes.length+' 项变化',' · Changes '+changes.length);
            for(const line of changes)el('p','',delta).textContent=line;
          }
        }
        for(const r of now){
          const first=bound.find(b=>b.id===r.id);
          const current=first&&first.label!==r.label?first.label+' → '+r.label:r.label;
          const locate=action('定位 '+current,'Locate '+current,()=>{
            if(owner!==host.captionProject()||lastState!==host.captionState()||lastData!==host.captionGeneration?.()||!host.locate({panel:r.id}))info('请重新核对。','Check again.');
          });
          locate.title=caption(r);
        }
        if(redirected&&match.targets.length&&!match.ambiguous.length&&!match.missing.length){
          const dest=match.targets.map(caption).join(', ');
          action('改关联到 '+dest,'Relink to '+dest,()=>ask(t('按当前文字重新关联？将保留初次记录。','Relink by the current text and keep the first snapshot?'),()=>{
            entry.bound=select(match.targets);resetConfirmation(entry);draw(records);
          }));
        }
        const tokens=spans(entry.comment,entry.figure).filter(p=>p.active&&p.labels.length);
        if(bound.length===1&&now.length===1&&tokens.length===1&&tokens[0].labels.length===1&&
           bound[0].label.toUpperCase()===tokens[0].labels[0]&&/^[A-Za-z]$/.test(now[0].label)&&
           now[0].label!==bound[0].label&&records.filter(r=>r.label.toUpperCase()===now[0].label.toUpperCase()).length===1){
          const idx=tokens[0].at,replacement=entry.comment.slice(0,idx)+now[0].label+entry.comment.slice(idx+1);
          action('按新图号更新引用','Update reference',()=>ask(replacement,()=>{
            amend(entry,replacement,entry.figure);entry.bound=now;
            text.value=entries.map(e=>e.comment).join('\n');draw(records);
          }));
        }
        if(entry.before.length||now.length||entry.lastConfirmed){
          const log=el('details','',item);
          el('summary','',log).textContent=t('初次记录与当前版本','First check and current version');
          const describe=rows=>rows.map(r=>[caption(r),String(r.revision).slice(0,10),r.pending?t('统计待更新','Pending statistics'):'',
            !r.pending&&r.method&&t('主分析 · ','Primary analysis · ')+r.method,
            ...(r.pending?[]:r.groups.map(g=>g.name+' (n = '+g.n+')')),
            r.evidence?.mean&&meanText(r.evidence.mean),r.evidence?.mark&&markText(r.evidence.mark,t)].filter(Boolean).join(' · ')).join(' / ')||'—';
          el('p','',log).textContent=t('初次 · ','Before · ')+describe(entry.before);
          if(entry.lastConfirmed)el('p','',log).textContent=t('上次核对 · ','Last reviewed · ')+describe(entry.lastConfirmed);
          el('p','',log).textContent=t('当前 · ','Now · ')+describe(now);
        }
        const note=el('textarea','',item);note.rows=2;note.maxLength=1000;note.value=entry.note;
        note.placeholder=t('处理说明（可选）','Revision note (optional)');note.setAttribute('aria-label',note.placeholder);
        const response=el('details','',item);el('summary','',response).textContent=t('给审稿人的回复','Response to reviewer');
        const assign=el('select','',response);
        assign.setAttribute('aria-label',t('分配审稿人','Assign reviewer')+' · '+entry.id);
        const numbers=new Set(['1','2','3','4','5','6','7','8','9','10',...entries.map(e=>e.reviewer).filter(Boolean)]);
        for(const id of ['',...[...numbers].sort((a,b)=>a-b)]){
          const opt=el('option','',assign);opt.value=id;
          opt.textContent=id?t('审稿人 ','Reviewer ')+id:t('选择审稿人 · 未分配','Choose reviewer · Unassigned');
        }
        assign.value=entry.reviewer||'';
        assign.disabled=!!reviewerPrefix(entry.original??entry.comment);
        assign.onchange=()=>{entry.reviewer=assign.value;notesChanged();};
        const reply=el('textarea','',response);reply.rows=4;reply.maxLength=4000;reply.value=entry.reply;
        reply.setAttribute('aria-label',t('回复草稿','Response draft'));
        button(response,'复制本条回复','Copy this response',async()=>{
          if(!reply.value.trim()){reply.focus();return;}
          if(owner!==host.captionProject()||lastState!==host.captionState()||lastData!==host.captionGeneration?.()||((changed||redirected)&&!entry.after)||missing.length||now.some(r=>r.pending)){
            status.textContent=t('请先重新核对当前图形和回复。','Review this figure and response again.');return;
          }
          const copy=reply.value.trim();
          try{await navigator.clipboard.writeText(copy);status.textContent=entry.id+' · '+t('已复制回复','Response copied');}
          catch{reply.focus();reply.select();status.textContent=t('回复已选中，按 Ctrl/Cmd+C 复制。','Selected the response. Press Ctrl/Cmd+C to copy.');}
        });
        const flag=el('label','',item),box=el('input','',flag);
        box.type='checkbox';box.checked=!!entry.after;box.disabled=result.wrongFigure;
        if(result.wrongFigure)info('原句图号与当前选择不符。请按图拆分意见，选择对应图号后重新核对。','Check this comment under its own figure number. Split comments covering several figures.');
        flag.append(t('已人工核对','Reviewed manually'));
        box.onchange=async()=>{
          resetProposal();
          const requested=box.checked;box.checked=false;
          if(!requested){resetConfirmation(entry);item.dataset.status='todo';updateFilter();return;}
          await run(latest=>{
            const next=resolve(entry,latest).now;
            if(!same(next,now)){draw(latest);status.textContent=t('图形已变更，请对照后确认。','The figure changed. Compare and confirm again.');return;}
            if(!entry.before.length&&!entry.bound&&next.length)entry.bound=next;
            entry.after=next;entry.confirmedAt=new Date().toISOString();box.checked=true;
            item.dataset.status='done';updateFilter();
          });
        };
        note.oninput=()=>{entry.note=note.value;notesChanged();};
        reply.oninput=()=>{entry.reply=reply.value;notesChanged();};
      }
      updateFilter();
    }
    function showError(e){
      const list={
        'other-project':['记录属于其他工程，未导入任何内容。','The log belongs to another project. Nothing was imported.'],
        'invalid-log':['返修记录无效，或超过 8 MiB。','Invalid revision log or larger than 8 MiB.'],
        'check-first':['请先点“核对并定位”。','Run Check & locate first.'],
        'storage-error':['本机空间不足或无法使用。请下载返修记录。','Local storage unavailable. Download the log instead.']
      };
      status.textContent=list[e.message]?t(...list[e.message]):e.message;
    }
    async function run(fn){
      refresh();if(busy)return;busy=true;status.textContent='';
      const before=serial,project=owner;
      try{
        const records=await host.captionPanels();
        if(project===host.captionProject()&&before===serial)await fn(records);
      }catch(e){showError(e);}
      finally{busy=false;}
    }
    function replace(rows,records,remember=true){
      undoImport=remember&&entries.length?entries:null;undo.hidden=!undoImport;
      entries=rows;sequence=Math.max(sequence,...entries.map(e=>Number(e.id.slice(1))));
      edited=false;serial++;figure.value=entries[0]?.figure||'';
      text.value=entries.map(e=>e.comment).join('\n');picker.update();filter.value='all';draw(records);
      summary.scrollIntoView({block:'center'});
    }
    function checked(records){
      if(!entries.length||edited)throw Error('check-first');
      if(!cached||!same(records,cached))draw(records);
      return {schema:SCHEMA,author:'a',createdAt:new Date().toISOString(),projectId:owner,sequence,entries};
    }
    zh.onclick=en.onclick=e=>{const english=e.target===en;run(records=>{output.value=draft(records,english);output.hidden=false;});};
    check.onclick=()=>run(records=>{
      const num=figure.value.trim().toUpperCase();
      if(num&&!validFigure(num))throw Error(t('请填写图号，如 2、ED2 或 S2。','Enter a figure number such as 2, ED2 or S2.'));
      const lines=unfoldFigures(text.value).split(/\r?\n/).filter(x=>x.trim());
      if(!lines.length||lines.length>100)throw Error(t('每次可核对 1 至 100 行。','Enter between 1 and 100 lines.'));
      resetProposal();
      if(!entries.length||edited){
        const {rows,removed,inferred}=reconcile(JSON.parse(JSON.stringify(entries)),lines,num,records,nextId);
        const notices=[];
        if(removed.some(e=>e.note||e.reply||e.after||e.lastConfirmed))notices.push(t('无法匹配以下意见 ','Unmatched comments ')+removed.map(e=>e.id).join(', '));
        if(inferred.length)notices.push(t('按原位置和面板保留以下意见的备注和回复 ','Keep notes and responses by position and panel for ')+inferred.join(', '));
        if(notices.length)return ask(notices.join(' · ')+t('。请确认后逐项复核，可撤回替换。','. Confirm and review again. Replacement can be undone.'),()=>replace(rows,records));
        replace(rows,records,!!entries.length);
      }else{draw(records);summary.scrollIntoView({block:'center'});}
    });
    save.onclick=()=>run(async records=>{
      const log=checked(records);
      if(new Blob([JSON.stringify(log,null,2)]).size>MAX_BYTES)throw Error(t('记录超过 8 MiB，请分批核对。','Log exceeds 8 MiB. Work in batches.'));
      await host.download(log,'figure-revisions.json');
    });
    function persist(value){
      try{
        if(storage()!==localBefore)return status.textContent=t('其他窗口已修改本机草稿，请先下载本窗口记录。','Another window changed this draft. Download this log first.');
        if(value===null)localStorage.removeItem(localKey());else localStorage.setItem(localKey(),value);
        localBefore=value;localUI();
        status.textContent=value===null?t('本机草稿已移除。','Local draft removed.'):t('已保存本次快照。后续修改请再次保存。','Local snapshot saved. Save again after editing.');
      }catch{showError(Error('storage-error'));}
    }
    keep.onclick=()=>run(records=>{
      const raw=JSON.stringify(checked(records));
      if(localBefore)ask(t('更新此工程的本机返修草稿？','Replace the local revision draft for this project?'),()=>persist(raw));
      else persist(raw);
    });
    erase.onclick=()=>ask(t('移除此工程的本机草稿？当前列表仍会保留。','Remove this local draft? The current list will remain.'),()=>persist(null));
    function readLog(raw){
      run(records=>{
        if(edited&&text.value.trim())throw Error('check-first');
        const rows=parseLog(raw,owner),changed=rows.filter(e=>resolve(e,records).changed).length;
        const msg=t('将载入 '+rows.length+' 条，'+changed+' 条关联版本有变化。替换当前列表，保留回复，全部重新核对。',
          'Load '+rows.length+' entries, '+changed+' changed. Replace the current list, keep imported responses and recheck all entries.');
        const priorSequence=JSON.parse(raw).sequence||0;
        ask(msg,()=>{sequence=Math.max(sequence,priorSequence);replace(rows,records);});
      });
    }
    restore.onclick=()=>{localBefore=storage();localUI();if(localBefore)readLog(localBefore);};
    load.onclick=()=>file.click();
    file.onchange=async()=>{
      const f=file.files[0],version=serial;file.value='';if(!f)return;
      try{
        if(f.size>MAX_BYTES)throw Error('invalid-log');
        const data=await f.text();
        if(version===serial&&owner===host.captionProject())readLog(data);
      }catch(e){showError(e);}
    };
    undo.onclick=()=>run(records=>{
      if(undoImport)ask(t('恢复替换前的列表？当前列表修改将被替换。','Restore the previous list and replace edits in this one?'),()=>replace(undoImport,records,false));
    });
    replies.onclick=()=>run(records=>{
      checked(records);
      resetProposal();proposal.hidden=false;
      const rows=responseRows(entries,records);
      const ids=[...new Set(rows.map(r=>r.entry.reviewer).filter(Boolean))].sort((a,b)=>a-b);
      const choice=el('select','captionAudience',proposal);
      choice.setAttribute('aria-label',t('回复导出范围','Response export scope'));
      const option=(value,text)=>{const n=el('option','',choice);n.value=value;n.textContent=text;};
      option('',t('选择要导出的回复','Choose responses to export'));
      for(const id of ids){
        const count=rows.filter(r=>r.ready&&r.entry.reviewer===id).length;
        option(id,t('审稿人 ','Reviewer ')+id+t(' · 可导出 ',' · Ready ')+count);
      }
      option('author',t('作者总表 · 全部意见 ','Author copy · All comments ')+rows.length);
      const hint=el('p','',proposal),preview=el('textarea','captionResponsePreview',proposal);
      preview.rows=7;preview.readOnly=true;preview.setAttribute('aria-label',t('回复预览','Response preview'));
      const saveDraft=button(proposal,'下载预览内容','Download preview',()=>run(async latest=>{
        if(!choice.isConnected)return;
        checked(latest);
        const content=responseDraft(responseRows(entries,latest),choice.value,t);
        if(!content||preview.value!==content){
          resetProposal();status.textContent=t('内容有变化，请重新预览。','Content changed. Preview again.');return;
        }
        await host.downloadText(content,choice.value==='author'?'figure-responses.txt':'figure-reviewer-'+choice.value+'.txt');
      }));
      saveDraft.id='captionResponseDownload';
      button(proposal,'取消','Cancel',resetProposal);
      choice.onchange=()=>{
        const scope=choice.value,author=scope==='author';
        const ready=rows.filter(r=>r.ready&&r.entry.reviewer===scope);
        hint.textContent=author?t('仅供作者核对，包含所有审稿人的原话和待处理项。','For internal review. Includes all reviewers and pending items.'):
          !scope||!ready.length?t('在各条回复中选择审稿人，填写回复并核对后可分开下载。','Choose a reviewer in each response, write a reply and check the item to download it separately.'):
          t('仅含已核对的回复 · ','Reviewed replies only · ')+ready.map(r=>r.entry.id).join(', ');
        preview.value=responseDraft(rows,scope,t);
        preview.hidden=saveDraft.disabled=!preview.value;
      };
      choice.value=ids.length===1?ids[0]:'';
      choice.onchange();choice.focus();proposal.scrollIntoView({block:'center'});
    });
    root.ontoggle=refresh;refresh();
    return {element:root,refresh};
  }
  return {validFigure,unfoldFigures,figurePicker,references,spans,figureScopes,draft,compare,effectMessage,estimateLine,differences,parseLog,reconcile,resolve,responseRows,responseDraft,mount};
});
