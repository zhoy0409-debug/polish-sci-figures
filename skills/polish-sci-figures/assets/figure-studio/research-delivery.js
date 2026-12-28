/* Portable source tables. Workbook text is always an inline string, never a formula. */
const StudioDelivery=(()=>{
  const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const pkg='http://schemas.openxmlformats.org/package/2006/relationships';
  const mime='application/vnd.openxmlformats-officedocument.spreadsheetml.';
  function escape(s){
    const v=String(s??'');
    if(v.length>32767||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/.test(v))throw Error('单元格超长或包含控制字符，请检查原表 / Invalid Excel text');
    return v.replace(/_x[0-9a-f]{4}_/gi,m=>'_x005F_'+m.slice(1)).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  }
  function column(i){
    let s='';for(++i;i;i=Math.floor((i-1)/26))s=String.fromCharCode(65+(i-1)%26)+s;
    return s;
  }
  // A measurement's displayed precision belongs in the cell style. Never
  // coerce identifiers, formulas or values outside Excel's numeric range.
  const measurementCell=Symbol();
  function measurement(raw,formats){
    if(typeof raw!=='string')return raw;
    const m=/^[+-]?(\d+)(?:\.(\d+))?([Ee][+-]?\d+)?$/.exec(raw);
    if(!m||m[1].length>1&&m[1].startsWith('0'))return raw;
    const digits=(m[1]+(m[2]||'')).replace(/^0+/,'').replace(/0+$/,'');
    const value=Math.abs(Number(raw));
    if(digits.length>15||value>9.99999999999999e307||digits&&value<2.2250738585072014e-308)return raw;
    const places=m[2]?.length||0;
    let style=0;
    if(places&&m[2].endsWith('0')){
      if(places>30)return raw;
      const code='0.'+'0'.repeat(places)+(m[3]?'E+00':'');
      if(!formats.has(code))formats.set(code,formats.size+2);
      style=formats.get(code);
    }
    return {[measurementCell]:raw,style};
  }
  function worksheet(rows,widths,frozen=1){
    const cols=widths.map((w,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+w+'" customWidth="1"/>').join('');
    const cells=rows.map(({values,heading},i)=>{
      const text=values.map((value,j)=>{
        const address=column(j)+(i+1);
        const attr=' r="'+address+'" s="'+(heading?1:0)+'"';
        if(value?.[measurementCell]!==undefined)
          return '<c r="'+address+'" s="'+value.style+'"><v>'+value[measurementCell]+'</v></c>';
        if(typeof value==='number'&&Number.isFinite(value)&&String(value).split(/e/i)[0].replace(/\D/g,'').replace(/^0+/,'').length<=15)
          return '<c'+attr+'><v>'+value+'</v></c>';
        return '<c'+attr+' t="inlineStr"><is><t xml:space="preserve">'+escape(value)+'</t></is></c>';
      }).join('');
      return '<row r="'+(i+1)+'"'+(heading?' ht="22" customHeight="1"':'')+'>'+text+'</row>';
    });
    return '<worksheet xmlns="'+ns+'"><sheetViews><sheetView workbookViewId="0"><pane ySplit="'+frozen+'" topLeftCell="A'+(frozen+1)+'" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>'+cols+'</cols><sheetData>'+cells.join('')+'</sheetData></worksheet>';
  }
  const row=(values,heading=false)=>({values,heading});
  function entries(panels,number,blots=[]){
    if(!panels.length&&!blots.length)throw Error('请先勾选内容 / Select content first');
    const title='Fig '+(String(number||'').replace(/[^a-z0-9._-]/gi,'').slice(0,22)||'1');
    const index=[row(['Figure','Panel','Data range','Unit ID column','Design','Primary test','Primary P','Annotation method','Annotation P','Role','Comparison','Displayed','Revision','Table SHA-256','Measurement units / notes','Independent unit and replication','Binding reviewed'],true)];
    const data=[],widths=[],formats=new Map(),notes=[row(['Panel','Field','Value'],true)];
    let count=0;
    for(const panel of panels){
      const {rows,analysis:a}=panel,label=panel.label||panel.id,anno=a.annotation;
      count+=rows.length*rows[0].length;
      if(count>350000||data.length+rows.length+2>1048576)throw Error('请分批导出较大的表 / Export large tables separately');
      const first=data.length+2;
      data.push(row([title,label],true));
      const numbers=new Set(panel.measures||[]);
      rows.forEach((r,i)=>{
        const values=r.map((v,j)=>{
          widths[j]=Math.max(widths[j]||15,Math.min(45,String(v).length+4));
          if(i&&numbers.has(rows[0][j]))return measurement(v,formats);
          return v;
        });
        data.push(row(values,i===0));
      });
      index.push(row([title,label,'A'+first+':'+column(rows[0].length-1)+(first+rows.length-1),a.experimental_unit_column||panel.unit||'',a.design,
        a.primary_test?.name,a.primary_test?.p_value,anno?.method,anno?.p_value,anno?.role,anno?.comparisonId,anno?String(anno.active):'',panel.revision,panel.tableKey,panel.notes,
        panel.replication?.text||'',panel.replication?.text?(panel.replication.verified?'yes':'review needed'):'not specified']));
      for(const k of ['primary_test','primary_estimand','multiplicity','group_n','group_order','scope','annotation'])
        if(a[k]!=null)notes.push(row([label,k,JSON.stringify(a[k])]));
    }
    const sheets=[['Index',worksheet(index,[16,12,20,22,18,34,24,34,24,19,27,12,22,22,32,48,23])]];
    if(data.length)sheets.push([title,worksheet(data,widths,panels.length===1?2:1)],['Analysis',worksheet(notes,[16,26,100])]);
    if(blots.length)sheets.push(['Blots',worksheet([row(['Panel','Uncropped source reference','Revision'],true),...blots.map(b=>row([b.label,b.ref,b.revision]))],[18,66,28])]);
    const parts=sheets.map((_,i)=>['worksheets/sheet'+(i+1)+'.xml','worksheet']).concat([['styles.xml','styles']]);
    const relationships=(items,root=false)=>'<Relationships xmlns="'+pkg+'">'+items.map(([path,kind],i)=>'<Relationship Id="rId'+(i+1)+'" Type="'+(root&&i?pkg+'/metadata':rel)+'/'+kind+'" Target="'+path+'"/>').join('')+'</Relationships>';
    const codes=[...formats.keys()];
    const custom=formats.size?'<numFmts count="'+formats.size+'">'+codes.map((code,i)=>
      '<numFmt numFmtId="'+(164+i)+'" formatCode="'+code+'"/>').join('')+'</numFmts>':'';
    const xfs=codes.map((_,i)=>'<xf numFmtId="'+(164+i)+'" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>').join('');
    const styles='<styleSheet xmlns="'+ns+'">'+custom+'<fonts count="2"><font><sz val="11"/><name val="Arial"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Arial"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF165A58"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="'+(2+formats.size)+'"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFill="1" applyFont="1"/>'+xfs+'</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
    return [
      ['[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>'+[...parts,['workbook.xml','sheet.main']].map(([path,kind])=>'<Override PartName="/xl/'+path+'" ContentType="'+mime+kind+'+xml"/>').join('')+'</Types>'],
      ['_rels/.rels',relationships([['xl/workbook.xml','officeDocument'],['docProps/core.xml','core-properties']],true)],
      ['docProps/core.xml','<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:creator>a</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">'+new Date().toISOString()+'</dcterms:created></cp:coreProperties>'],
      ['xl/workbook.xml','<workbook xmlns="'+ns+'" xmlns:r="'+rel+'"><sheets>'+sheets.map(([name],i)=>'<sheet name="'+escape(name)+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join('')+'</sheets></workbook>'],
      ['xl/_rels/workbook.xml.rels',relationships(parts)],['xl/styles.xml',styles],...sheets.map(([,body],i)=>['xl/'+parts[i][0],body])
    ];
  }
  function workbook(panels,number,blots){
    return StudioWBPptx.archive(entries(panels,number,blots),mime+'sheet');
  }
  // Standalone review snapshot. No document history, source bytes or source
  // table in a review packet. Coordinates always refer to this exact PNG.
  const schema='figure-studio-local-comments/1';
  function validateReview(p){
    const good=s=>typeof s==='string'&&s.length<=256;
    if(p?.schema!==schema||!good(p.project)||!good(p.id)||!Array.isArray(p.panels)||p.panels.length>100||
      !p.panels.every(r=>good(r.id)&&good(r.label)&&/^[a-f0-9]{64}$/.test(r.revision))||
      !Array.isArray(p.comments)||p.comments.length>300||new Set(p.comments.map(c=>c.id)).size!==p.comments.length||
      !p.comments.every(c=>good(c.id)&&p.panels.some(r=>r.id===c.panel)&&typeof c.text==='string'&&c.text.trim()&&c.text.length<=1200&&
        typeof c.done==='boolean'&&[c.x,c.y].every(x=>Number.isFinite(x)&&x>=0&&x<=1))||
      typeof p.preview!=='string'||p.preview.length>30000000||!p.preview.startsWith('data:image/png;base64,iVBORw0KGgo')||
      !/^[a-zA-Z0-9+/=]+$/.test(p.preview.slice(22)))throw Error('批注文件无效 / Invalid comment file');
    // Build a fresh projection so added fields never propagate on re-export.
    return {schema,id:p.id,project:p.project,preview:p.preview,
      panels:p.panels.map(({id,label,revision})=>({id,label,revision})),
      comments:p.comments.map(({id,panel,x,y,text,done})=>({id,panel,x,y,text,done}))};
  }
  function mergeReviews(previous,incoming,t){
    const doc=validateReview(incoming);
    if(previous.id!==doc.id||previous.preview!==doc.preview||previous.project!==doc.project||JSON.stringify(previous.panels)!==JSON.stringify(doc.panels))throw Error(t('原图或版本不一致','Snapshot mismatch'));
    const conflicts=[],byId=new Map(doc.comments.map(c=>[c.id,c]));
    for(const old of previous.comments){
      const other=byId.get(old.id);
      if(!other)doc.comments.push(old);
      else if(['text','panel','x','y'].some(k=>old[k]!==other[k]))throw Error(t('同一批注的原文或位置冲突','Conflicting text or location'));
      else if(old.done!==other.done)conflicts.push({id:old.id,local:old.done,incoming:other.done});
    }
    // Neither participant has precedence. In particular an incoming re-open
    // must never be silently marked as addressed by an older local snapshot.
    return {doc:validateReview(doc),conflicts};
  }
  function comments({box,records,projectId,t,el,button,save,locate,current,readPreview,status,memory}){
    const panel=el('details'),summary=el('summary',t('离线定点批注','Offline comments')),body=el('div'),tools=el('div','','rs-actions');
    panel.className='rs-card';panel.append(summary,el('p',t('仅导出当前画面、图号、版本标识和意见。对方可在此打开文件并回传。请先核对图中可见信息。','Only the rendered view, panel labels, revision IDs and comments travel. Open the file here to reply. Check all visible information first.')),tools,body);box.append(panel);
    const id=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('');
    function render(doc){
      memory.packet=doc;memory.merge=null;body.replaceChildren();panel.open=true;tools.hidden=false;
      const board=el('div','','rs-board'),image=el('img'),pick=el('select'),msg=el('textarea'),list=el('div'),spot=el('b','+','rs-pin');
      image.src=doc.preview;image.alt=t('批注时的成图','Snapshot at review');spot.hidden=true;
      board.append(image,spot);
      function point(node,x,y){node.style.left=(100*x)+'%';node.style.top=(100*y)+'%';}
      let x=.5,y=.5;
      image.onclick=e=>{const b=image.getBoundingClientRect();x=(e.clientX-b.left)/b.width;y=(e.clientY-b.top)/b.height;spot.hidden=false;point(spot,x,y);msg.focus();};
      pick.setAttribute('aria-label',t('留言面板','Panel for comment'));
      for(const [i,r] of doc.panels.entries())pick.add(new Option(r.label||'#'+(i+1),r.id));
      msg.maxLength=1200;msg.rows=2;msg.placeholder=t('先选面板，点击图中位置后填写意见','Select a panel, click the image and add a comment');
      const controls=el('div','','rs-actions');
      controls.append(pick,button(t('添加批注','Add note'),()=>{
        if(spot.hidden||!pick.value||!msg.value.trim()||doc.comments.length>=300)throw Error(msg.placeholder+t('，最多 300 条',' (up to 300)'));
        doc.comments.push({id:id(),panel:pick.value,x,y,text:msg.value.trim(),done:false});render(doc);
      },'researchAddNote'),button(t('导出画面和批注','Save snapshot and comments'),()=>save(validateReview(doc),'figure-comments.json'),'researchSaveNotes'));
      body.append(board,msg,controls,el('p',t('批注只在本次会话中保留，请单独保存后回传。','Save separately before leaving this session.')),list);
      for(const [i,c] of doc.comments.entries()){
        const original=doc.panels.find(r=>r.id===c.panel);
        const r=doc.project===projectId&&records.find(r=>r.id===c.panel);
        const line=el('article','','rs-card'),pin=el('button',String(i+1),'rs-pin');pin.type='button';point(pin,c.x,c.y);board.append(pin);
        pin.onclick=()=>{line.scrollIntoView({block:'center'});line.focus();};line.tabIndex=-1;
        const title=el('strong',(i+1)+' · '+(original.label||original.id)+' · '+(!r?t('仅旧图，未关联','Snapshot only'):r.revision!==original.revision||r.pending?t('图已变更，请比对','Changed, compare'):t('版本匹配','Matched')));
        line.append(title,el('p',c.text));const check=el('input'),label=el('label','','rs-confirm');check.type='checkbox';check.checked=c.done;
        check.onchange=()=>{c.done=check.checked;};label.append(check,el('span',t('已处理','Addressed')));line.append(label);
        if(r)line.append(button(t('查看当前面板','View current panel'),()=>locate(r.id)));
        list.append(line);
      }
    }
    function resolve(merge){
      const {doc,conflicts}=merge,choices=new Map(),labels=new Map(doc.panels.map(r=>[r.id,r.label||r.id]));
      memory.merge=merge;body.replaceChildren();panel.open=true;tools.hidden=true;
      const message=el('p',t('批注状态不一致，请逐条选择。确认前不会更改本地批注。','Choose a status for each conflicting comment. Local notes will not change until you confirm.'),'rs-warn');
      message.id='reviewNoteConflict';body.append(message);
      const state=done=>done?t('已处理','Addressed'):t('待处理','Open');
      for(const c of conflicts){
        const note=doc.comments.find(x=>x.id===c.id),line=el('label'),pick=el('select');
        pick.add(new Option(t('请选择保留状态','Choose a status'),''));
        pick.add(new Option(t('保留本地 · ','Keep local · ')+state(c.local),'local'));
        pick.add(new Option(t('使用传入 · ','Use incoming · ')+state(c.incoming),'incoming'));
        pick.dataset.noteConflict=c.id;choices.set(c.id,pick);
        line.append(el('span',labels.get(note.panel)+' · '+note.text),pick);body.append(line);
      }
      const actions=el('div','','rs-actions');
      actions.append(button(t('确认合并','Confirm merge'),()=>{
        current();const result=validateReview(doc);
        for(const conflict of conflicts){
          const choice=choices.get(conflict.id);
          if(!choice.value){choice.focus();throw Error(t('请先选择每条批注的状态。','Choose a status for every conflicting note.'));}
          result.comments.find(x=>x.id===conflict.id).done=conflict[choice.value];
        }
        render(result);status.textContent=t('批注已合并，请导出保存。','Notes merged. Export to save.');
      },'researchResolveNotes','primary'),button(t('取消合并','Cancel merge'),()=>render(memory.packet),'researchCancelMerge'));
      body.append(actions);message.scrollIntoView({block:'nearest'});
    }
    const open=el('input');open.type='file';open.accept='.json';open.hidden=true;open.id='reviewNoteInput';
    open.onchange=async()=>{
      try{
        const f=open.files[0];if(!f)return;if(f.size>33000000)throw Error('File > 33 MB');
        const doc=validateReview(JSON.parse(await f.text()));current();if(!body.isConnected)return;
        const previous=memory.packet;
        if(previous&&previous.id===doc.id){
          const merged=mergeReviews(previous,doc,t);
          if(merged.conflicts.length)resolve(merged);
          else{render(merged.doc);status.textContent=t('批注已合并，重复内容已跳过。','Notes merged. Duplicates skipped.');}
          return;
        }else if(previous?.comments.length&&!confirm(t('载入另一张图将替换本次批注。已单独保存？','Replace this review? Save it separately first.')))return;
        render(validateReview(doc));
      }catch(e){status.textContent=e.message;}
    };
    tools.append(button(t('用当前成图批注','Annotate current figure'),async()=>{
      if(memory.packet?.comments.length&&!confirm(t('新建将替换本次批注。已单独保存？','Start over? Save the current notes separately first.')))return;
      const result=await readPreview();current();
      render(validateReview({schema,id:id(),project:projectId,preview:result.preview,panels:records.map(({id,label,revision})=>({id,label,revision})),comments:[]}));
    },'researchNewNotes'),button(t('打开或合并批注','Open or merge comments'),()=>{open.value='';open.click();},'researchLoadNotes'),open);
    if(memory.merge)resolve(memory.merge);
    else if(memory.packet)render(memory.packet);
  }
  return {entries,workbook,validateReview,mergeReviews,comments};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=StudioDelivery;
