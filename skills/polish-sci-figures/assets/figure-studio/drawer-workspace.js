/* One canonical tool location per task. Original controls and scientific
   controllers are retained; drawer navigation owns no project state. */
'use strict';
const StudioDrawerWorkspace=(()=>{
  const ALIASES={edit:'fonts',typography:'fonts',paragraph:'fonts','text-color':'colour-lines','label-color':'colour-lines','submission-profile':'export',group:'organization',lock:'organization',aspect:'canvas-tools'};
  const SEARCH_ONLY=new Set(['appearance','checkpoints','open-project','save-project','history-undo','history-redo','feedback','download-metrics','layers','preferences','usage-guide','calibrate']);
  const OWNER={duplicates:'export','legend-style':'data'};
  function canonical(action){return ALIASES[action.id]||action.id;}
  function catalog(actions){
    const byId=new Map(actions.map(a=>[a.id,a])),result=new Map();
    for(const a of actions){if(SEARCH_ONLY.has(a.id)||a.id==='images')continue;const id=canonical(a),primary=byId.get(id)||a,owner=OWNER[primary.id]||primary.category;
      if(!result.has(id))result.set(id,{id,owner,action:primary,aliases:[]});
      const item=result.get(id);item.aliases.push(a.id);
    }
    const organization=result.get('organization');if(organization)organization.action={...organization.action,zh:'组合、锁定与解锁',en:'Group, lock & unlock'};
    return [...result.values()];
  }
  function create(adapter){
    const doc=adapter.document,win=doc.defaultView;if(!win?.matchMedia?.('(min-width: 751px)').matches||win.matchMedia('(pointer: coarse)').matches)return null;
    const workspace=doc.querySelector('.workspace'),left=doc.querySelector('.navigator'),right=doc.querySelector('.inspector');if(!workspace||!left||!right)return null;
    const node=id=>doc.getElementById(id),en=()=>adapter.language()==='en',t=(zh,eng)=>en()?eng:zh,labels=[],menus=catalog(adapter.actions);
    const el=(name,cls)=>{const n=doc.createElement(name);if(cls)n.className=cls;return n;},caption=(n,zh,eng)=>{labels.push([n,zh,eng]);return n;},button=(id,zh,eng,run)=>{const b=caption(el('button'),zh,eng);b.type='button';b.id=id;b.onclick=run;return b;};
    let category='style',view='catalog',active=null,leftView='project',previousLanguage=null,immersive=null,quickKindObserver=null;
    doc.body.classList.add('studio-drawers');workspace.classList.add('studio-drawer-shell');
    const oldLeft=[...left.children],oldRight=[...right.children],leftRail=el('nav','studio-drawer-rail'),rail=el('nav','studio-drawer-rail'),leftBody=el('div','studio-drawer-body'),body=el('div','studio-drawer-body'),bank=el('div','studio-tool-bank'),list=el('div','studio-tool-list'),context=el('div','studio-drawer-context');
    leftRail.setAttribute('aria-label',t('工程抽屉','Project drawers'));rail.setAttribute('aria-label',t('工具抽屉','Tool drawer'));
    function heading(container,closeId,close,zh='收起',eng='Collapse'){const h=el('div','studio-drawer-heading'),title=el('strong');h.append(title,button(closeId,zh,eng,close));container.append(h);return title;}
    const leftTitle=heading(leftBody,'drawerCloseProject',()=>openLeft(false)),title=heading(body,'drawerCloseTools',()=>openRight(false),'收起面板','Hide panel');
    const toolHelp=button('drawerToolHelp','怎么用','How to use',()=>adapter.onGuide?.(active));toolHelp.hidden=true;title.parentElement.append(toolHelp);
    const closeTools=title.parentElement.querySelector('#drawerCloseTools'),back=el('button','studio-drawer-return'),backLabel=caption(el('span'),'返回','Back');back.id='drawerBack';back.type='button';
    const arrow=doc.createElementNS('http://www.w3.org/2000/svg','svg'),chevron=doc.createElementNS('http://www.w3.org/2000/svg','path');arrow.setAttribute('viewBox','0 0 16 16');arrow.setAttribute('aria-hidden','true');chevron.setAttribute('d','m10 4-4 4 4 4');arrow.append(chevron);back.append(arrow,backLabel);back.onclick=returnToCategory;back.hidden=true;title.parentElement.append(back);body.append(context,list,bank);
    body.id='drawerToolBody';
    // Shortcut buttons reuse the existing tools. Selecting an object should
    // never open a drawer, start an edit, or throw away an unfinished form.
    const quick=el('section','drawer-context-actions'),quickTitle=el('strong'),
      quickGrid=el('div'),quickHint=el('p');
    quick.id='selectionActions';quickTitle.id='selectionActionsTitle';
    quick.setAttribute('aria-labelledby',quickTitle.id);quick.hidden=true;
    quick.append(quickTitle,quickGrid,quickHint);context.before(quick);
    // Only explicit navigation expands a category. A fresh selection starts with
    // the small, contextual set, without duplicating the entire command list.
    let expanded=false;
    const showAll=button('drawerShowAll','全部工具','All tools',()=>{
      expanded=!expanded;updateList();
    });
    list.id='drawerCatalog';showAll.setAttribute('aria-controls',list.id);list.before(showAll);
    function updateList(){
      body.dataset.mode=view==='tool'?'tool':expanded?'catalog':'selection';
      body.dataset.category=category;
      const ready=view==='catalog'&&!quick.hidden;
      showAll.hidden=!ready;list.hidden=view!=='catalog'||(ready&&!expanded);
      if(!ready)return;
      showAll.textContent=expanded?t('返回选中对象','Back to selection'):t('更多 · ','More · ')+categoryName(category);
      showAll.setAttribute('aria-expanded',String(expanded));
    }
    const labelsByAction={
      'image-width':['同宽','Same width'],'image-space':['等距','Even spacing'],
      'scale-bar':['比例尺','Scale bar'],inset:['局部放大','Zoom inset'],color:['亮度与颜色','Image display'],
      rectify:['裁剪与校正','Crop & align'],fonts:['字体与字号','Type & size'],painter:['格式刷','Copy style'],
      'colour-lines':['颜色与线条','Colour & stroke'],border:['边框','Border'],
      'object-align':['对齐与分布','Align & space'],organization:['组合与锁定','Group & lock'],
      'panel-label':['图号设置','Panel labels'],'data-table':['编辑数据','Edit data'],'chart-painter':['整图格式刷','Chart painter'],
      axes:['坐标轴','Axes'],palette:['配色','Palette'],'chart-variants':['更换图型','Chart type'],
      'style-library':['我的样式','My styles'],
      layout:['组图排版','Layout'],'panel-geometry':['小图大小','Panel size'],
      'result-source':['结果与来源','Result & source'],'western-blot':['WB 处理','Edit blot'],'fluorescence-group':['编辑同组通道','Edit channels'],clipboard:['复制与粘贴','Clipboard'],
      'stat-annotation':['统计标注','Significance'],'equal-bars':['批量比例尺','Scale bars']
    };
    let lastSelection={},shortcutKey='';
    function runShortcut(id){
      if(id==='image-width'||id==='image-space')return adapter.imageArrangement?.(id.slice(6));
      if(id==='result-source'){node('quickEditText')?.click();return;}
      if(id==='fluorescence-group'){node('openFluorescence')?.click();return;}
      if(id==='chart-painter'){node('chartStylePainter')?.click();return;}
      if(id==='style-library'){node('openLibrary')?.click();return;}
      if(id==='equal-bars'){node('scaleEqualBars')?.click();return;}
      if(id==='painter'){
        const brush=bank.querySelector('.text-format-painter');
        if(brush&&!brush.disabled){openTool('fonts');brush.click();brush.focus();}
        return;
      }
      if(id==='organization'){openTool(id);return;}
      if(id==='inset'){
        openTool(id);
        if(lastSelection.kind==='image')adapter.drawInset?.();
        else node('imageInsetsControls')?.querySelector('select:not(:disabled),input:not(:disabled)')?.focus({preventScroll:true});
        return;
      }
      const item=menus.find(item=>item.id===id);
      if(item)adapter.launch(item.action);
    }
    function selection(info){
      if(view==='catalog'&&lastSelection.kind!==info.kind)expanded=false;
      lastSelection=info;
      const {kind,chart,calibrated,readOnly,wb,fluorescence}=info;
      const key=JSON.stringify([kind,chart,calibrated,info.scaleInfo,readOnly,wb,fluorescence?.sample,fluorescence?.channel,info.boundResult,active,en()]);
      if(key===shortcutKey){updateList();return;}
      shortcutKey=key;
      let ids=[],name='',hint='';
      if(readOnly||!kind){quick.hidden=true;updateList();return;}
      if(kind==='locked'){
        name=t('已锁定','Locked');ids=['organization'];hint=t('解锁后可编辑所选对象。','Unlock to edit the selection.');
      }else if(fluorescence&&['image','panel'].includes(kind)){
        name=t('荧光通道','Fluorescence');
        ids=['fluorescence-group','scale-bar','inset','panel-geometry'];
        hint=[fluorescence.sample,fluorescence.channel||'Merge',info.scaleInfo,t('裁剪同步同视野，显示范围同步同通道。','Crop by field. Set the display range by channel.')].filter(Boolean).join(' · ');
      }else if(kind==='inset'||kind==='image'){
        name=kind==='inset'?t('放大图','Zoom inset'):t('原图','Source image');
        ids=wb?['western-blot']:kind==='inset'?['scale-bar','inset']:['scale-bar','inset','color','rectify'];
        if(!wb)hint=calibrated?[info.scaleInfo,t('原图和放大图共用标定。','Source and inset share the calibration.')].filter(Boolean).join(' · '):
          t('添加比例尺前，先沿原图已知标尺划线或输入原图全宽。','To add a scale bar, trace a known bar or enter the full source width.');
      }else if(kind==='text'&&info.boundResult){
        name=t('分析结果','Analysis result');ids=['result-source','fonts','colour-lines','object-align'];
        hint=t('双击查看计算来源。数值随分析更新。','Double-click to see the source. Values follow the analysis.');
      }else if(kind==='label'||kind==='text'||kind==='texts'){
        name=kind==='label'?t('图号','Panel label'):t('文字','Text');
        ids=['fonts','colour-lines',kind==='label'?'panel-label':'object-align',kind==='texts'?'organization':'painter'];
        hint=kind==='texts'?t('所选文字可一起调整。','Format the selected text together.'):t('双击文字或按 F2 编辑内容。','Double-click or press F2 to edit.');
      }else if(kind==='multiple'||kind==='images'){
        name=kind==='images'?t('多张图片','Images'):t('多选对象','Selection');
        ids=kind==='images'&&!wb?['image-width','object-align','image-space','color',...(node('scaleEqualBars')?['equal-bars']:[]),'organization']:['colour-lines','object-align','organization','clipboard'];
        if(kind==='images'&&!wb)hint=t('同宽按最窄一张等比缩小。三张起可等距。','Match the narrowest image. Space three or more images evenly.');
      }else if(kind==='panels'){
        name=t('多张小图','Panels');ids=['object-align','layout','panel-label','organization'];
      }else if(wb&&kind==='panel'){
        name=t('条带组图','Blot');ids=['western-blot','panel-geometry'];
      }else if(chart&&['canvas','panel','shape'].includes(kind)){
        name=t('数据图表','Chart');ids=['data-table','chart-variants','axes','stat-annotation','palette','chart-painter',...(node('openLibrary')?['style-library']:[])];
      }else if(kind==='shape'){
        name=t('图形','Shape');ids=['colour-lines','border','object-align','organization'];
      }else if(kind==='panel'){
        name=t('小图','Panel');ids=['panel-geometry','layout','panel-label','organization'];
      }
      // Keep a task's full working area when already editing that selection.
      quick.hidden=!ids.length||view==='tool';
      updateList();
      if(quick.hidden)return;
      quickTitle.textContent=name;
      quickHint.textContent=hint;quickHint.hidden=!hint;quickGrid.replaceChildren();
      for(const id of ids){
        const b=el('button');b.type='button';b.dataset.selectionAction=id;
        b.textContent=id==='inset'&&kind==='inset'?t('放大设置','Inset settings'):
          id==='color'&&kind==='images'?t('批量调色','Batch display'):
          id==='organization'&&kind==='locked'?t('解锁设置','Unlock options'):t(...labelsByAction[id]);
        b.onclick=()=>runShortcut(id);quickGrid.append(b);
      }
    }
    const leftGroups={project:el('div'),layers:el('div')};
    // Layout and output settings have one home in their task drawer. Versions
    // belong to the project drawer, not publication output.
    const layout=node('workspaceLayout'),output=node('exportOptions');
    for(const n of oldLeft){if(n===layout||n===output)continue;if(n.id==='layerPanel')leftGroups.layers.append(n);else leftGroups.project.append(n);}
    if(node('workspaceNavigatorTabs'))node('workspaceNavigatorTabs').hidden=true;
    leftBody.append(...Object.values(leftGroups));left.replaceChildren(leftRail,leftBody);
    bank.append(...oldRight);if(layout)bank.append(layout);if(output)bank.append(output);
    // Attach the bank before resolving IDs: getElementById never finds a
    // detached subtree. Reuse, rather than clone, every original control.
    right.replaceChildren(rail,body);
    // Keep the single selected-object/source context above every tool. It is
    // never cloned into separate category forms.
    for(const selector of ['.inspector-context','.inspector-selection','#importContentInfo','#scientificSourceInfo']){const n=bank.querySelector(selector);if(n)context.append(n);}
    const scope=node('scope')?.parentElement;if(scope)context.append(scope);
    for(const id of ['paragraphPanel','objectAlignmentPanel'])if(node(id))bank.append(node(id));
    const secondary=bank.querySelector('.workspace-secondary-properties');if(secondary&&!secondary.children.length)secondary.remove();
    const painter=doc.querySelector('#workspaceSelectionTools .text-tools');if(painter){painter.id='drawerFormattingTools';bank.append(painter);painter.querySelector('.text-spacing-toggle')?.setAttribute('hidden','');}
    function moveGroup(id,selector){const n=doc.querySelector(selector);if(n){n.id=id;bank.append(n);}return n;}
    moveGroup('drawerClipboard','#workspaceSelectionTools .quick-clipboard-group');
    const canvasControls=el('section');canvasControls.id='drawerCanvasControls';
    for(const id of ['selectPanelContent','fitPanelContent','selectionAspect','restoreShape','restoreAllShapes']){const n=node(id);if(n)canvasControls.append(n);}
    bank.append(canvasControls);
    // Separate chart geometry from object paint, and manual guides from
    // annotation appearance. All controls keep their original node/handler.
    const bars=node('barGeometry');if(bars){const box=el('section');box.dataset.pane='detail';box.id='drawerBars';box.append(bars);bank.append(box);}
    const guide=node('addHorizontalGuide')?.closest('details');if(guide){guide.id='drawerGuides';bank.append(guide);}
    if(guide)for(const id of ['toggleGuides','quickGuideAction'])if(node(id))guide.append(node(id));
    if(layout&&node('insertTrackMenu'))layout.append(node('insertTrackMenu'));
    const organization=node('groupSelection')?.closest('details');if(organization)for(const id of ['quickGroup','quickUnlockSelected','unlockAll'])if(node(id))organization.append(node(id));
    for(const id of ['workspaceCanvasTools','workspaceSelectionTools'])node(id)?.remove();
    if(node('memoryDetails'))leftGroups.project.append(node('memoryDetails'));
    const shape=node('overlayType')?.closest('.quick-tool-group');if(shape){shape.id='drawerInsertAnnotation';bank.append(shape);}
    const discovery=node('openDiscovery');if(discovery){const box=el('section');box.id='drawerDiscovery';box.append(discovery);bank.append(box);}
    const variants=node('sizes')?.closest('section');if(variants){const box=el('section');box.dataset.pane='explore';box.id='drawerPanelGeometry';for(const n of [...variants.children]){if(n.localName==='h2'&&n.nextElementSibling?.textContent?.includes('数据结构'))break;if(n===node('candidateHint')||n.contains(node('chartGoal')))break;box.append(n);if(n===node('slotChoices'))break;}bank.append(box);}
    const deliver=el('section','studio-delivery');deliver.id='drawerDeliver';
    deliver.append(
      button('deliverPicture','保存图片','Save image',()=>adapter.savePicture?adapter.savePicture():node('png')?.click()),
      button('deliverSettings','投稿设置','Publication settings',()=>node('dimensions')?.click()),
      button('deliverSource','源数据 Excel','Source data · Excel',()=>doc.dispatchEvent(new win.CustomEvent('studio:open-source-data'))),
      button('deliverShare','分享副本','Share a copy',()=>node('shareOpen')?.click())
    );
    bank.prepend(deliver);
    const exportActions=el('div','studio-drawer-export-actions');exportActions.id='drawerExportActions';for(const id of ['export','png','tiff'])if(node(id))exportActions.append(node(id));bank.append(exportActions);
    // Progressive disclosure uses the original fields and controllers. Opening
    // a tool never recreates its form or resets an in-flight preview.
    function disclosure(id,zh,eng){const box=el('details','drawer-advanced');box.id=id;box.append(caption(el('summary'),zh,eng));return box;}
    const fontPanel=node('typePanel');
    if(fontPanel){
      const paragraphTitle=node('paragraphPanel')?.querySelector('summary');if(paragraphTitle)caption(paragraphTitle,'行距、字距与缩进','Spacing & indents');
      const advanced=disclosure('drawerFontAdvanced','批量调整与字体替换','Batch changes & font replacement');
      // The unified editor owns both the live text field and character tools.
      // Keep the original host; a separate legacy-only drawer becomes empty
      // whenever renderRichTextControls hides the replaced legacy input.
      const content=node('workspaceCharacterFormats')||disclosure('drawerTextContent','文字内容','Text content');content.classList.add('drawer-advanced');
      content.addEventListener('toggle',()=>{if(content.open)win.requestAnimationFrame?.(()=>{if(content.open&&content.isConnected)content.scrollIntoView({block:'nearest'});});});
      for(const id of ['textRole','fontTargetInfo','replaceFontArial','replaceFontTimes','unifyTypography']){const n=node(id);if(!n)continue;const part=n.closest('label,.font-replacements')||n;advanced.append(part);}
      const note=fontPanel.querySelector('.font-replacement-note');if(note)advanced.append(note);
      for(const id of ['textContent','applyText']){const n=node(id);if(n)content.append(n.closest('label')||n);}
      fontPanel.append(content,advanced);fontPanel.open=true;
      const fontLabel=node('font')?.closest('label'),sizeLabel=node('fontSize')?.closest('label');
      if(fontLabel){fontPanel.querySelector('summary')?.after(fontLabel);if(sizeLabel)fontLabel.after(sizeLabel);}
      const first=bank.querySelector('[data-drawer-owner]')||bank.firstChild;bank.insertBefore(fontPanel,first);
      // Keep full character and paragraph controls after the basic type form.
      let after=fontPanel;for(const id of ['paragraphPanel','drawerFormattingTools']){const n=node(id);if(n){after.after(n);after=n;}}
    }
    const layoutBar=doc.querySelector('.canvas-layoutbar'),quickBar=node('canvasQuickToolbar');
    if(layoutBar&&quickBar){
      // A single contextual row replaces the two permanent canvas rows.
      const arrange=node('arrangePanels');if(arrange&&layout)layout.append(arrange);
      const duplicate=node('checkImageDuplicates');if(duplicate)exportActions.append(duplicate);
      const align=node('quickAlignAction');if(align&&node('objectAlignmentPanel'))node('objectAlignmentPanel').append(align);
      quickBar.append(...layoutBar.children);layoutBar.remove();
      const view=el('div','drawer-view-controls');view.id='drawerViewControls';
      for(const n of [node('dimensions'),node('zoom')?.closest('label')])if(n)view.append(n);
      quickBar.append(view);
      // Only toolbar layout is observed. Original nodes/handlers move together;
      // no object tree reads or extra controls enter the selection hot path.
      const overflow=el('div','drawer-quick-overflow'),more=button('drawerQuickMore','更多','More',()=>setMore(!quickBar.classList.contains('drawer-more-open'))),menu=el('div','drawer-quick-menu');
      menu.id='drawerQuickMenu';more.setAttribute('aria-controls',menu.id);more.setAttribute('aria-expanded','false');menu.setAttribute('role','group');overflow.append(more,menu);quickBar.insertBefore(overflow,view);overflow.hidden=true;
      const secondary=[node('quickImportFiles'),node('quickSwapImage'),node('boxSelect'),node('contextColorAction'),node('contextImageActions'),node('quickAlignmentToggle')?.closest('.quick-tool-group'),quickBar.querySelector('.quick-object-group'),node('quickDelete')].filter(Boolean).map(n=>{const marker=doc.createComment('toolbar '+n.id);n.before(marker);return{n,marker};});
      function setMore(open){quickBar.classList.toggle('drawer-more-open',open);more.setAttribute('aria-expanded',String(open));if(open){const r=more.getBoundingClientRect(),width=Math.min(240,win.innerWidth-24),top=r.bottom+6;menu.style.width=width+'px';menu.style.left=Math.max(12,Math.min(r.left,win.innerWidth-width-12))+'px';menu.style.top=top+'px';menu.style.maxHeight=Math.max(80,win.innerHeight-top-12)+'px';}}
      let compact=null,roomy=null,showImport=null,showSwap=null,viewInMenu=null,fittedAt=null;
      // Keep import and box selection visible when they fit. Move original
      // controls, so their handlers and keyboard behaviour stay identical.
      function reflowQuick(){
        const width=quickBar.clientWidth,editingType=['text','multiple'].includes(quickBar.dataset.selectionKind);
        const next=width<(editingType?1400:1200),room=width>=(editingType?1024:830);
        const small=win.innerWidth<=750,directImport=small?!editingType:width>=(editingType?720:390);
        const directSwap=small?!editingType:width>=(editingType?790:460);
        const compactView=small||(editingType&&width<530);
        if(next===compact&&room===roomy&&directImport===showImport&&directSwap===showSwap&&compactView===viewInMenu&&
           (fittedAt===null||width<=fittedAt))return;
        fittedAt=null;
        showSwap=directSwap;viewInMenu=compactView;
        compact=next;roomy=room;showImport=directImport;setMore(false);overflow.hidden=!compact;
        quickBar.classList.toggle('drawer-quick-compact',compact);
        for(const {n,marker}of secondary){
          if(compact&&!(showImport&&n.id==='quickImportFiles')&&!(showSwap&&n.id==='quickSwapImage')&&!(roomy&&n.id==='boxSelect'))menu.append(n);
          else marker.after(n);
        }
        // Small screens already have a dedicated Fit button above the canvas.
        if(viewInMenu)menu.append(view);else if(view.parentElement!==quickBar)quickBar.append(view);
      }
      // A translated label or a wider dimension readout can still wrap the
      // toolbar. Keep text controls and Replace in place, moving Box select first.
      function fitQuickRow(){
        if(!compact||win.innerWidth<=750||quickBar.clientHeight<=48)return;
        for(const id of ['boxSelect','quickImportFiles','quickSwapImage','drawerViewControls']){
          const control=node(id);
          if(control?.parentElement!==quickBar||control.hidden)continue;
          fittedAt=quickBar.clientWidth;menu.append(control);
          if(quickBar.clientHeight<=48)break;
        }
      }
      const quickObserver=typeof win.ResizeObserver==='function'?new win.ResizeObserver(()=>{
        reflowQuick();
        if(compact&&win.innerWidth>750&&quickBar.clientHeight>48)win.requestAnimationFrame(fitQuickRow);
      }):null;
      quickObserver?.observe(quickBar);win.addEventListener('resize',reflowQuick);win.requestAnimationFrame?.(reflowQuick);
      quickKindObserver=new win.MutationObserver(reflowQuick);
      quickKindObserver.observe(quickBar,{attributes:true,attributeFilter:['data-selection-kind']});
      doc.addEventListener('pointerdown',e=>{if(!overflow.contains(e.target))setMore(false);});
      doc.addEventListener('keydown',e=>{if(e.key==='Escape'&&!e.isComposing&&e.keyCode!==229&&!e.defaultPrevented&&quickBar.classList.contains('drawer-more-open')){setMore(false);more.focus();e.preventDefault();e.stopPropagation();}});
      menu.addEventListener('click',e=>{if(e.target.closest('button')&&!e.target.closest('input,select'))setMore(false);});
      const focusButton=button('drawerImmersive','专注画布','Focus canvas',()=>{if(immersive){const saved=immersive;immersive=null;openLeft(saved.left,saved.view);openRight(saved.right);}else{immersive={left:workspace.dataset.leftOpen==='true',right:workspace.dataset.rightOpen==='true',view:leftView};openLeft(false);openRight(false);}focusButton.setAttribute('aria-pressed',String(!!immersive));});
      focusButton.className='drawer-focus-canvas';focusButton.setAttribute('aria-pressed','false');view.append(focusButton);
    }
    const targets={fonts:['#typePanel','#workspaceCharacterFormats','#paragraphPanel','#drawerFormattingTools'], 'colour-lines':['#workspaceObjectStyle'],border:['#objectBorderDialog'],axes:['#professionalAxesHost','#axisControls'],'data-table':['section[data-pane="data"]'],statistics:['#methodExplorer','#dataInfo'],'stat-annotation':['#statisticalAnnotations','#conditionMatrixControls','#selectedStatisticalLine'],'category-spacing':['#categorySpacingControls'],'legend-style':['#componentStyle'],'chart-variants':['#chartGoal','#literatureExamples'],'panel-geometry':['#drawerPanelGeometry'],palette:['#palettes'],marks:['#markControls'],bars:['#drawerBars'],heatmap:['#heatmapTools'],preferences:['#memoryDetails'],rectify:['#imageRectifyDialog'],color:['#imageColorDialog'],links:['#imageLinksDialog'],inset:['#imageInsetsControls'],'scale-bar':['#physicalScale'], 'panel-label':['#panelLabelControls'],layout:['#workspaceLayout'],organization:['#groupSelection'], 'object-align':['#objectAlignmentPanel'],export:['#drawerDeliver','#exportOptions','#drawerExportActions','#qa'],guides:['#drawerGuides'],annotations:['#overlayFont','#drawerInsertAnnotation'],clipboard:['#drawerClipboard'],'canvas-tools':['#drawerCanvasControls'],review:['#qualityWorkspace']};
    function rootOf(n){if(!n||!bank.contains(n))return null;while(n.parentElement!==bank)n=n.parentElement;return n;}
    targets.discovery=['#drawerDiscovery'];targets.rectify.push('#imageRectifyControls','.rectify-completed');targets.color.push('#imageColorControls');targets.links.push('#imageLinksControls');
    function roots(id){const out=new Set();for(const selector of targets[id]||[])for(const n of bank.querySelectorAll(selector)){const root=rootOf(n);if(root)out.add(root);}return out;}
    for(const item of menus)for(const root of roots(item.id)){root.dataset.drawerOwner=item.id;root.dataset.drawerCategoryOwner=item.owner;if(item.id==='stat-annotation'&&root.dataset.pane==='detail')root.dataset.pane='annotation';}
    for(const [id,n]of Object.entries(leftGroups))n.dataset.drawerLeft=id;
    function resizeIf(changed,anchor){if(changed){win.dispatchEvent(new win.Event('resize'));adapter.restoreViewAnchor?.(anchor);}}
    function openLeft(open=true,next=leftView){if(open&&immersive){immersive=null;node('drawerImmersive')?.setAttribute('aria-pressed','false');}const changed=workspace.dataset.leftOpen!==String(open),anchor=changed&&adapter.captureViewAnchor?.();leftView=next;workspace.dataset.leftOpen=String(open);leftBody.hidden=!open;for(const [id,n]of Object.entries(leftGroups))n.hidden=id!==next;leftTitle.textContent=next==='layers'?t('图层与对象','Layers & objects'):t('工程与版本','Project & versions');for(const b of leftRail.children)b.setAttribute('aria-pressed',String(open&&b.dataset.view===next));resizeIf(changed,anchor);}
    function openRight(open=true){if(open&&immersive){immersive=null;node('drawerImmersive')?.setAttribute('aria-pressed','false');}const changed=workspace.dataset.rightOpen!==String(open),anchor=changed&&adapter.captureViewAnchor?.(),focusInside=body.contains(doc.activeElement);workspace.dataset.rightOpen=String(open);body.hidden=!open;const toggle=rail.firstElementChild;if(toggle){toggle.setAttribute('aria-pressed',String(open));toggle.setAttribute('aria-expanded',String(open));toggle.title=open?t('隐藏工具面板','Hide the tool panel'):t('展开工具面板，继续刚才的设置','Show the tool panel and resume your settings');if(!open&&focusInside)toggle.focus({preventScroll:true});}resizeIf(changed,anchor);}
    function selectRoots(id){bank.querySelectorAll(':scope > .studio-tool-active').forEach(n=>n.classList.remove('studio-tool-active'));for(const n of roots(id))n.classList.add('studio-tool-active');bank.dataset.tool=id;}
    function paneFor(fallback='detail'){if(view==='catalog')return 'detail';if(active==='palette')return 'palette';if(['chart-variants','panel-geometry','discovery'].includes(active))return 'explore';if(active==='data-table')return 'data';if(active==='inset'&&node('imageInsetsControls')?.dataset.pane==='annotation')return 'annotation';if(['annotations','stat-annotation'].includes(active))return 'annotation';return 'detail';}
    function syncNavigation(){const inTool=view==='tool';toolHelp.hidden=!inTool||!adapter.onGuide;back.hidden=!inTool;closeTools.hidden=inTool;back.title=t('返回“'+categoryName(category)+'”工具列表，保留当前设置','Back to '+categoryName(category)+' tools; keep current settings');back.setAttribute('aria-label',back.title);closeTools.title=t('隐藏整个工具面板；点击侧边“工具”恢复','Hide the tool panel; use Tools at the edge to restore it');}
    function returnToCategory(){const previous=active;openCategory(category,true);const target=[...list.children].find(n=>n.dataset.drawerTool===previous);if(target){target.focus({preventScroll:true});target.scrollIntoView({block:'nearest'});}}
    function openTool(id,label){const item=menus.find(x=>x.id===id);if(!item)return false;if(node('projectStart')?.hidden===false)node('dismissProjectStart')?.click();const changed=active!==id||view!=='tool';category=item.owner;active=id;view='tool';title.textContent=label||(en()?item.action.en:item.action.zh);syncNavigation();list.hidden=true;bank.hidden=false;context.hidden=id==='scale-bar'||id==='export';selectRoots(id);if(id==='fonts'&&fontPanel)fontPanel.open=true;openRight(true);updateBar();if(changed){body.scrollTop=0;adapter.syncPane?.(paneFor());}return true;}
    function openCategory(id,all=false){expanded=all;category=id;active=null;view='catalog';title.textContent=categoryName(id);syncNavigation();bank.hidden=true;context.hidden=false;list.hidden=false;list.replaceChildren();for(const item of menus.filter(x=>x.owner===id)){const b=el('button');b.type='button';b.dataset.drawerTool=item.id;b.textContent=en()?item.action.en:item.action.zh;b.onclick=()=>adapter.launch(item.action);list.append(b);}if(!list.children.length){const p=el('p');p.textContent=t('此类操作从顶部菜单进入，也可以使用功能检索。','Use the header menu or function search for these actions.');list.append(p);}body.scrollTop=0;openRight(true);updateBar();adapter.syncPane?.('detail');}
    const categories=adapter.categories.filter(row=>menus.some(item=>item.owner===row[0]));
    function categoryName(id){const row=categories.find(x=>x[0]===id);return row?(en()?row[2]:row[1]):id;}
    const taskbar=el('nav','studio-taskbar');taskbar.id='drawerTaskbar';taskbar.setAttribute('aria-label',t('工具类别','Tool categories'));for(const [id]of categories){const b=el('button');b.type='button';b.dataset.drawerCategory=id;b.onclick=()=>{if(node('projectStart')?.hidden===false)node('dismissProjectStart')?.click();openCategory(id,true);};taskbar.append(b);}const header=doc.querySelector('body>header'),controls=header?.querySelector('.header-controls');if(controls)controls.before(taskbar);else workspace.before(taskbar);adapter.legacyNavigation.hidden=true;
    const shortNames={data:['图表','Charts'],style:['样式','Style'],image:['图片','Images'],layout:['排版','Layout'],annotation:['标注','Labels'],export:['投稿','Publish']};
    function updateBar(){
      selection(lastSelection);
      for(const b of taskbar.children){
        const id=b.dataset.drawerCategory,name=categoryName(id);
        b.title=name;b.setAttribute('aria-label',name);
        b.textContent=shortNames[id]?t(...shortNames[id]):name;
        b.setAttribute('aria-pressed',String(id===category));
      }
    }
    for(const [id,zh,eng]of [['project','版本','Versions'],['layers','图层','Layers']]){const b=button('drawerLeft-'+id,zh,eng,()=>openLeft(workspace.dataset.leftOpen!=='true'||leftView!==id,id));b.dataset.view=id;leftRail.append(b);}
    const toolsToggle=button('drawerTools','工具','Tools',()=>openRight(workspace.dataset.rightOpen!=='true'));toolsToggle.setAttribute('aria-controls',body.id);rail.append(toolsToggle);
    function prepare(action){if(action.dialogOnly)return false;if(action.id==='layers'){openLeft(true,'layers');return;}if(action.id==='checkpoints'||action.id==='preferences'){openLeft(true,'project');if(action.id==='checkpoints'&&node('workspaceVersions'))node('workspaceVersions').open=true;return;}if(action.id==='images'){openCategory('image');return;}if(SEARCH_ONLY.has(action.id))return;const id=canonical(action),panel={border:'#objectBorderDialog',rectify:'#imageRectifyDialog',color:'#imageColorDialog',links:'#imageLinksDialog',axes:'[data-axis-settings]'}[id],existing=panel&&bank.querySelector(panel),resume=existing&&!existing.hidden;openTool(id,en()?action.en:action.zh);if(resume){existing.querySelector('input:not(:disabled):not([type=hidden]),select:not(:disabled),textarea:not(:disabled)')?.focus({preventScroll:true});return true;}}
    function revealControl(target){for(const item of menus)if([...roots(item.id)].some(n=>n.contains(target)||n===target)){openTool(item.id);return true;}if(leftGroups.layers.contains(target)){openLeft(true,'layers');return true;}if(leftGroups.project.contains(target)){openLeft(true,'project');return true;}return false;}
    doc.addEventListener('click',event=>{const b=event.target.closest('button,summary');if(!b)return;
      if(b.id==='dimensions'||b.closest('#exportMenu')&&b.localName==='summary'){if(b.localName==='summary')event.preventDefault();openTool('export');if(output)output.open=true;}
      if(['quickObjectBorder','openObjectBorder'].includes(b.id))openTool('border');
      if(['quickImageRectify','imageTool-rectify'].includes(b.id))openTool('rectify');
      if(['quickImageDisplay','imageTool-color'].includes(b.id))openTool('color');
      if(['quickImageLinks','imageTool-links'].includes(b.id))openTool('links');
      if(b.id==='openProfessionalAxes')openTool('axes');
    },true);
    // Observe only explicit tool-panel visibility, never the scientific SVG or
    // selection hot path. Programmatic/legacy entries land in their same owner.
    const observed=new Map();for(const [id,selector]of [['border','#objectBorderDialog'],['axes','[data-axis-settings]'],['color','#imageColorDialog'],['rectify','#imageRectifyDialog'],['links','#imageLinksDialog']]){const n=bank.querySelector(selector);if(!n)continue;observed.set(n,{id,hidden:n.hidden});}
    const observer=new win.MutationObserver(records=>{for(const record of records){const entry=observed.get(record.target);if(!entry)continue;const was=entry.hidden;entry.hidden=record.target.hidden;if(was&&!entry.hidden){openTool(entry.id);record.target.querySelector('input:not(:disabled):not([type=hidden]),select:not(:disabled),textarea:not(:disabled)')?.focus({preventScroll:true});}}});
    for(const n of observed.keys())observer.observe(n,{attributes:true,attributeFilter:['hidden']});
    function refresh(){const language=adapter.language();if(language===previousLanguage)return;previousLanguage=language;for(const [n,zh,eng]of labels){n.textContent=t(zh,eng);if(n.id==='drawerImmersive')n.title=t('隐藏／恢复两侧面板，保留当前视图','Hide / restore side panels, keeping the current view');}updateBar();leftTitle.textContent=leftView==='layers'?t('图层与对象','Layers & objects'):t('工程与版本','Project & versions');if(view==='catalog')openCategory(category,expanded);else if(active)title.textContent=en()?menus.find(x=>x.id===active).action.en:menus.find(x=>x.id===active).action.zh;syncNavigation();const toggle=rail.firstElementChild;if(toggle)toggle.title=workspace.dataset.rightOpen==='true'?t('隐藏工具面板','Hide the tool panel'):t('展开工具面板，继续刚才的设置','Show the tool panel and resume your settings');}
    adapter.hierarchy.onReveal=revealControl;
    refresh();openLeft(false);openCategory('style');
    return {runShortcut,openTool,openCategory,openLeft,openRight,prepare,revealControl,refresh,selection,paneFor,menus,bank,roots,destroy(){quickKindObserver?.disconnect();observer.disconnect();}};
  }
  return {create,catalog,canonical,SEARCH_ONLY};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=StudioDrawerWorkspace;
