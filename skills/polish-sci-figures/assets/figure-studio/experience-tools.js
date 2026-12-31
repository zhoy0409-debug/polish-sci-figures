/* Discoverable workflow navigation and local command search; existing controls remain. */
'use strict';
const StudioExperienceTools=(()=>{
  const taskGuide=typeof StudioUsageGuide!=='undefined'?StudioUsageGuide:typeof require==='function'?require('./usage-guide.js'):null;
  // Rearrange existing controls once. Never clone fields, rebuild a live draft,
  // touch project state, or add canvas reads to the selection hot path.
  function workspaceHierarchy(doc,language){
    if(!doc.defaultView?.matchMedia?.('(min-width: 751px)').matches||!doc.querySelector('.navigator'))return null;
    const labels=[],menus=[],node=id=>doc.getElementById(id);
    const title=(el,zh,en)=>{labels.push([el,zh,en]);return el;};
    function foldSection(section,id,zh,en){
      if(!section)return null;
      const box=doc.createElement('details'),summary=title(doc.createElement('summary'),zh,en);
      box.id=id;box.className='workspace-disclosure';
      for(const attr of section.attributes)if(attr.name!=='id'&&attr.name!=='class')box.setAttribute(attr.name,attr.value);
      section.replaceWith(box);box.append(summary);
      const heading=section.querySelector(':scope > h2');heading?.remove();
      box.append(...section.childNodes);return box;
    }
    const navigator=doc.querySelector('.navigator'),inspector=doc.querySelector('.inspector');
    const help=doc.createElement('details');help.id='workspaceEditingHelp';help.className='workspace-disclosure';help.append(title(doc.createElement('summary'),'操作提示','Editing tips'));
    const notes=[...navigator.children].filter(el=>el.matches('p.muted'));
    if(notes.length){notes[0].before(help);help.append(...notes);}
    foldSection(node('masters')?.closest('section'),'workspaceLayout','排版与间距','Layout & spacing');
    foldSection(node('versions')?.closest('section'),'workspaceVersions','版本与检查点','Versions & checkpoints');
    const text=foldSection(node('typePanel'),'typePanel','文字与字体','Text & fonts');
    const appearance=foldSection(node('elementStroke')?.closest('section'),'workspaceObjectStyle','颜色与线条','Colour & lines');
    foldSection(node('categorySpacingControls'),'categorySpacingControls','图表组间距','Chart group spacing');
    if(text&&node('textRole'))text.querySelector('summary').after(node('textRole').parentElement);
    const rich=node('richTextControls');
    if(rich){const box=doc.createElement('details');box.id='workspaceCharacterFormats';box.className='workspace-disclosure';rich.before(box);box.append(title(doc.createElement('summary'),'文字内容与字符格式','Text content & character formatting'),rich);}
    const secondary=doc.createElement('section');secondary.dataset.pane='detail';secondary.className='workspace-secondary-properties';
    if(text)text.after(secondary);
    for(const id of ['paragraphPanel','objectAlignmentPanel']){const box=node(id);if(box){box.open=false;secondary.append(box);}}
    if(node('componentStyle'))node('componentStyle').open=false;
    // Context/selection and the five existing mode tabs always precede details.
    const tabs=inspector?.querySelector('.inspector-tabs');
    if(tabs){const heading=inspector.querySelector('.inspector-heading');if(heading)inspector.prepend(heading);}
    function menu(id,zh,en,controls,bar){
      if(!bar)return null;
      const box=doc.createElement('details'),summary=title(doc.createElement('summary'),zh,en),content=doc.createElement('div');
      box.id=id;box.className='workspace-tool-disclosure';content.className='workspace-tool-menu';content.setAttribute('role','group');box.append(summary,content);bar.append(box);
      for(const [zh,en,nodes]of controls){const section=doc.createElement('div');section.className='workspace-menu-section';section.append(title(doc.createElement('p'),zh,en));for(const control of nodes)if(control)section.append(control);content.append(section);}
      box.addEventListener('toggle',()=>{if(!box.open)return;for(const other of menus)if(other!==box)other.open=false;const rect=summary.getBoundingClientRect(),width=Math.min(284,doc.defaultView.innerWidth-24);content.style.width=width+'px';content.style.left=Math.max(12,Math.min(rect.left,doc.defaultView.innerWidth-width-12))+'px';content.style.top=Math.min(rect.bottom+6,doc.defaultView.innerHeight-180)+'px';});
      menus.push(box);return box;
    }
    const canvas=doc.querySelector('.canvas-layoutbar'),quick=node('canvasQuickToolbar');
    menu('workspaceCanvasTools','画布工具','Canvas tools',[
      ['整图缩放','Panel scaling',['selectPanelContent','fitPanelContent'].map(node)],
      ['网格与参考线','Grid & guides',['toggleGuides','insertTrackMenu','quickGuideAction'].map(node)]
    ],canvas);
    menu('workspaceSelectionTools','更多工具','More tools',[
      ['对象组织','Object organization',['quickGroup','quickUnlockSelected','unlockAll'].map(node)],
      ['尺寸与比例','Size & proportions',[quick?.querySelector('.quick-resize-group'),...['restoreShape','restoreAllShapes'].map(node)]],
      ['剪贴板','Clipboard',[quick?.querySelector('.quick-clipboard-group')]],
      ['文字与颜色工具','Text & colour tools',[quick?.querySelector('.text-tools')]]
    ],quick);
    doc.addEventListener('pointerdown',event=>{for(const box of menus)if(box.open&&!box.contains(event.target))box.open=false;});
    doc.addEventListener('keydown',event=>{if(event.key==='Escape'&&!event.isComposing&&!event.defaultPrevented)for(const box of menus)if(box.open){box.open=false;box.querySelector('summary').focus();event.preventDefault();break;}});
    doc.defaultView.addEventListener('resize',()=>menus.forEach(box=>{box.open=false;}));
    doc.body.classList.add('workspace-focused');
    let previousLanguage=null;
    function refresh(){const lang=language();if(lang===previousLanguage)return;previousLanguage=lang;for(const [el,zh,en]of labels)el.textContent=lang==='en'?en:zh;}
    function reveal(id){const target=node(id);if(!target)return false;api.onReveal?.(target);const pane=target.closest('[data-pane]')?.dataset.pane;if(pane&&doc.querySelector('[data-tab="'+pane+'"]')?.getAttribute('aria-pressed')!=='true')doc.querySelector('[data-tab="'+pane+'"]')?.click();if(target.localName==='details')target.open=true;for(let p=target.parentElement;p;p=p.parentElement)if(p.localName==='details')p.open=true;target.scrollIntoView({block:'nearest'});(target.localName==='details'?target.querySelector('button,input,select,summary'):target)?.focus();target.classList.add('workspace-found-control');doc.defaultView.setTimeout(()=>target.classList.remove('workspace-found-control'),1400);return true;}
    const shortcuts=doc.createElement('nav');shortcuts.id='workspaceNavigatorTabs';shortcuts.setAttribute('aria-label','Workspace sections');
    for(const [id,zh,en]of [['layerSearch','图层','Layers'],['rows','排版','Layout'],['exportWidth','导出','Export']]){const button=title(doc.createElement('button'),zh,en);button.type='button';button.dataset.workspaceJump=id;button.onclick=()=>reveal(id);shortcuts.append(button);}
    node('projectTitle')?.after(shortcuts);
    const api={refresh,reveal,text,appearance};refresh();return api;
  }
  const guideTopics=[
    {id:'first-figure',title:['从素材到成图','Make your first figure'],steps:[
      ['journey','开始：导入素材','Start: import artwork','导入素材、在画布上修改、运行质检，然后导出。每一步的入口会留在画布上方。','Import artwork, edit it on the canvas, review it, and export. The next action stays above the canvas.']
    ]},
    {id:'projects',title:['打开与保存工程','Open & save a project'],steps:[
      ['open','打开工程','Open project','用保存过的工程继续编辑，恢复图层和撤销记录。','Resume a saved project with its layers and undo history.'],
      ['import','导入已有图件','Import artwork','把现有的 SVG、PDF、图片或流程图导入画布。','Bring an existing SVG, PDF, image or diagram onto the canvas.'],
      ['save','保存工程备份','Save project backup','从备份重开可以继续编辑；投稿图从导出菜单生成。','Reopen this backup to continue editing. Use Export for submission files.']
    ]},
    {id:'data',title:['从数据作图','Make a chart from data'],steps:[
      ['discovery','打开智能选图','Open chart discovery','导入 Excel 时先选工作表和表头行，核对预览和变量后再选图型。','For Excel files, choose the sheet and header row. Verify the preview and variables before selecting a chart.'],
      ['templates','查看可编辑模板','Browse editable templates','也可以先选一个模板，再换成你的数据。','You can also start with a template and replace its sample data.'],
      ['data-table','编辑数据与联动图','Edit data & link charts','在「多图数据联动」选图型、新增联动图。编辑数据后，预览并更新关联图。','In Link charts, choose a type and add a linked chart. Edit the table and review the linked charts before updating.'],
      ['chart-painter','打开整图格式刷','Open chart format painter','选参考图和目标图，对比预览后应用样式。','Select the reference and targets. Compare the preview before applying styles.'],
      ['statistics','打开统计分析','Open statistics','生成图形后可核对统计设置、结果与标注。','After plotting, review the analysis settings, results and annotations.']
    ]},
    {id:'labels',title:['组图与图号','Layouts & panel labels'],steps:[
      ['layout','打开排版与间距','Open layout & spacing','先确定小图的行列、尺寸和间距。','Set the rows, columns, sizes and spacing of the panels.'],
      ['align','练习图号磁吸','Try panel-label snapping','固定 A，直接拖 B 或 C 靠近 A 的文字基线；辅助线出现时对象同时贴齐。松手保留，Alt 临时跳过。不同字号也按基线对齐。','Keep A fixed and drag B or C near A’s text baseline. The label snaps as the guide appears; release to keep, or hold Alt to bypass. Different sizes also align by baseline.']
    ]},
    {id:'images',title:['处理科研图片','Work with scientific images'],steps:[
      ['import','导入原图','Import source images','选用原始图片或已保存的工程，便于核对来源。','Start from source images or a saved project so you can verify provenance.'],
      ['tiff-import','导入科学 TIFF','Import scientific TIFF','从导入选择 TIF/TIFF，在科学 TIFF 窗口选平面与显示范围，预览后保留。','Import a TIF/TIFF, choose its plane and display range, preview, then keep.'],
      ['rectify','打开矫正工具','Open straightening tools','选中需要拉直的图，先比较预览，再保留调整。','Choose an image to straighten and compare the preview before keeping it.'],
      ['inset','打开局部放大工具','Open inset tools','选原图和放大区域；添加物理比例尺需要真实标定。','Choose the source image and region. A physical scale bar requires calibration.'],
      ['calibrate','两点标定（任意角度）','Two-point calibration (any angle)','先选原图，再从已知距离的一端拖到另一端；输入真实长度和单位。','Select the source, drag across a known distance, then enter its actual length and unit.'],
      ['scale-bar','添加比例尺与批量标定','Add scale bars & batch calibrate','选原图或放大图加尺。批量标定前核对采集设置和视野宽度一致，且图片未经裁切或重采样。','Add a bar to a source or inset. Before batch calibration, verify matching acquisition settings and field widths with no cropping or resampling.'],
      ['duplicates','打开图片查重','Open duplicate screening','核对检查范围，开始后逐项复核疑似重复。','Check the screening scope, then review any possible duplicates.']
    ]},
    {id:'ai',title:['让 AI 帮你精修','Refine with AI'],steps:[
      ['handoff','打开局部任务','Open scoped task','先选目标小图或图号，填写要改的内容，然后复制任务到 ChatGPT 或 Claude。','Select a panel or label, describe the edit and copy the task into ChatGPT or Claude.'],
      ['clipboard','前往剪贴板预览','Go to clipboard preview','复制回复后，从剪贴板预览。核对原值和新值，再决定是否保留。','Copy the reply, then preview from the clipboard. Check the before and after values before keeping it.']
    ]},
    {id:'export',title:['质检与投稿导出','Review & export'],steps:[
      ['review','打开图形质检','Open figure review','按最终尺寸查看投稿预检，定位问题。可在排版建议中预览对齐当前网格。','Use Preflight at final size to locate findings. Preview grid alignment under Layout suggestions.'],
      ['export-settings','打开导出设置','Open export settings','调整最终宽度和分辨率，核对投稿预检和实际尺寸。','Set the final width and resolution, then check Preflight and the resulting size.'],
      ['export-menu','打开导出选项','Open export options','按投稿要求选择文件格式。保留工程备份，方便之后修改。','Choose the submission format and retain a project backup for later edits.']
    ]},
    {id:'all',title:['全部功能与操作步骤','All functions & steps'],steps:[]}
  ];
  function create(host){
    const doc=host.document||document,en=()=>host.language()==='en',t=(zh,eng)=>en()?eng:zh;
    const hierarchy=workspaceHierarchy(doc,host.language);
    const support=typeof StudioSupport!=='undefined'?StudioSupport.create(host):null;
    const actions=[
      {id:'discovery',zh:'数据与智能选图',en:'Data & discovery',terms:'选图 数据 推荐 Excel XLSX 工作表 表头 表头行 预览 公式 隐藏行 前导零 chart data discover worksheet header formula hidden rows leading zeros',run:()=>host.discovery()},
      {id:'edit',zh:'编辑图形',en:'Edit artwork',terms:'文字 字体 对齐 edit text font align',run:()=>host.edit()},
      {id:'images',zh:'图片工具',en:'Image tools',terms:'图片 图像 照片 显微图 荧光 image photo fluorescence microscopy',run:()=>openImages()},
      {id:'axes',zh:'坐标轴设置',en:'Axis settings',terms:'坐标 横轴 纵轴 范围 长度 尺寸 刻度 间隔 外观 axis range size ticks scale',run:()=>host.axes()},
      {id:'export',zh:'投稿导出',en:'Publication export',terms:'投稿 导出 投稿预检 svg png tif tiff export print preflight',run:()=>host.export()},
      {id:'text-color',zh:'更改所选文字颜色',en:'Change selected text colour',terms:'改字色 字色 文字颜色 text font color colour',run:()=>host.textColor?host.textColor():host.edit()},
      {id:'label-color',zh:'图号改色',en:'Change panel label colour',terms:'图号 字体色 改色 label panel letter font color colour',run:()=>host.labelColor?host.labelColor():host.textColor?.()},
      {id:'typography',zh:'统一组图文字规格',en:'Unify figure typography',terms:'一键统一字号 统一字号 字号规范 typography size font uniform',run:()=>host.typography?host.typography():host.edit()},
      {id:'appearance',zh:'界面主题与画布周边',en:'Interface theme and canvas surround',terms:'外观 深色 浅色 主题 carbon pearl jade theme appearance surround',run:()=>host.appearance?.()},
      {id:'border',zh:'给选中对象加边框',en:'Frame selected objects',terms:'边框 透明框 病理图 形状 border frame outline',run:()=>host.borders()},
      {id:'duplicates',zh:'图片查重',en:'Screen image duplicates',terms:'查重 重复 重叠 图像完整性 duplicate overlap integrity',run:()=>host.duplicates('all')},
      {id:'rectify',zh:'一键矫正与微调',en:'Auto straighten & refine',terms:'照片 拍斜 透视 四角 拉正 矫正 裁剪 拉直 标尺 电泳 条带 泳道 WB western blot ruler deskew perspective rectify straighten crop photo corners',run:()=>host.selectedImage?.()?host.rectify?.():openImages('rectify')},
      {id:'color',zh:'匹配参考图／图片颜色与显示',en:'Match reference / image display',terms:'校色 一键校色 调色 颜色 色调 亮度 对比度 参考色 统一图片颜色 colour color reference brightness contrast',run:()=>(host.selectedImage?.()||host.context?.().kind==='images')?host.color():openImages('color')},
      {id:'links',zh:'关联总览与放大图',en:'Link overview and detail',terms:'定位 局部 放大图 关联 来源 ROI overview detail localization link inset',run:()=>host.links()},
      {id:'inset',zh:'绘制局部放大图',en:'Create a zoom inset',terms:'裁剪 放大 局部 ROI crop inset zoom',run:()=>openImages('inset')}
    ];
    // Resolve the later-mounted tools when invoked; keep the five main workflows.
    if(typeof host.review==='function')actions.push({id:'review',zh:'图形质检与问题定位',en:'Review figure and locate issues',terms:'图形质检 图形检查 投稿预检 自动预检 分辨率 有效DPI 组名 组色 样本量 草稿 过期统计 标定来源 统一间距 对齐当前网格 排版建议 effective dpi sample size group colours data drafts stale statistics align current grid layout suggestions 最终字号 线宽 色盲 色觉 灰度 查找 替换 记号 上下标 figure review quality preflight text size line width colour blind color grayscale find replace notation',run:()=>host.review()});
    if(typeof host.submissionProfiles==='function')actions.push({id:'submission-profile',zh:'投稿配置与尺寸预检',en:'Submission profiles and size review',terms:'投稿配置 期刊要求 最大高度 配置导入 submission profile requirements maximum height',run:()=>host.submissionProfiles()});
    if(support)actions.push({id:'feedback',zh:'使用反馈',en:'Send feedback',terms:'反馈 建议 不好用 问题 错误 联系作者 feedback problem suggestion bug contact',run:()=>support.openFeedback()},{id:'download-metrics',zh:'下载统计（扣除验收）',en:'Downloads excluding QA',terms:'下载 统计 下载量 验收 download count metrics statistics QA',run:()=>support.openMetrics()});
    if(hierarchy)for(const [id,target,zh,eng,terms]of [
      ['layout','rows','排版、行列与图间距','Layout, grid & spacing','排版 布局 行列 间距 layout grid gap spacing'],
      ['layers','layerSearch','查找图层与对象','Find layers & objects','图层 元素 查找 layer object search'],
      ['checkpoints','versionName','保存版本与检查点','Save a version checkpoint','保存版本 检查点 checkpoint version'],
      ['fonts','font','字体与字号','Fonts & text size','字体 字号 整图格式刷 图表格式刷 font typography text size chart format painter copy style'],
      ['paragraph','para-line-height','段落、行距与字距','Paragraph & text spacing','段落 行距 字距 缩进 paragraph spacing indent'],
      ['colour-lines','colorHex','颜色、线宽与透明度','Colour, stroke & opacity','颜色 线宽 透明度 color colour stroke opacity'],
      ['canvas-tools','selectPanelContent','缩放整图与画布工具','Panel scaling & canvas tools','缩放整图 适合格子 网格 辅助线 canvas scaling fit guides'],
      ['group','quickGroup','组合与取消组合','Group & ungroup','组合 取消组合 group ungroup'],
      ['lock','quickLock','锁定与解锁对象','Lock & unlock objects','锁定 解锁 lock unlock'],
      ['clipboard','quickCopy','复制、剪切与粘贴','Copy, cut & paste','复制 剪切 粘贴 copy cut paste clipboard'],
      ['aspect','selectionAspect','缩放比例与还原比例','Resize & restore proportions','缩放 比例 拉伸 还原 aspect resize proportions'],
      ['guides','quickGuideAction','对齐参考线','Alignment guides','参考线 辅助线 guides alignment'],
      ['scale-bar','scaleSummary','物理比例尺与标定','Physical scale bar & calibration','比例尺 标定 批量标定原图 微米 同步标定 同步比例尺 同规格 采集设置 scale bar batch calibration micron calibrate multiple images'],
      ['panel-label','panelLabel','面板图号与编号','Panel labels & numbering','图号 编号 标签 panel label numbering'],
      ['annotations','overlayType','插入文字、线条与形状','Insert text, lines & shapes','插入 文字 线条 箭头 矩形 椭圆 annotation insert text line shape'],
      ['statistics','methodConfigureStatistics','统计分析与已有结果','Statistical analysis & existing results','统计 分析 比较 检验 statistical analysis test comparison'],
      ['data-table','pasteData','查看与编辑数据表','View & edit the data table','数据表 编辑 编辑数据 粘贴 多图数据联动 新增联动图 关联图 联动更新 预览并更新 数据同步 data table edit paste link charts linked chart sync review update'],
      ['open-project','load','打开工程','Open a project','打开 工程 项目 open project'],
      ['save-project','save','保存工程备份','Save a project backup','保存 工程 备份 save project backup'],
      ['history-undo','undo','撤销编辑','Undo an edit','撤销 ctrl z undo'],
      ['history-redo','redo','重做编辑','Redo an edit','重做 ctrl y redo'],
      ['legend-style','componentRole','坐标文字与图例样式','Axis text & legend styling','图例 标题 刻度 文字 legend title tick style'],
      ['category-spacing','categorySpacing','图表组间距','Chart group spacing','组间距 类别 间隔 category group spacing'],
      ['chart-variants','chartGoal','同数据图形与推荐','Same-data chart alternatives','候选 图型 推荐 变体 candidates chart alternatives'],
      ['panel-geometry','sizes','小图方向、比例与跨格','Panel orientation, proportions & span','横版 竖版 跨格 分面 orientation portrait landscape facet span'],
      ['palette','palettes','图表配色方案','Chart colour palettes','换色 一键换色 换配色 改色 配色 色板 互补色 整图格式刷 图表格式刷 palette scheme complementary chart format painter copy style'],
      ['marks','markControls','样本点与误差棒','Sample points & error bars','样本点 误差棒 points error bars'],
      ['bars','barGeometry','柱宽与柱间距','Bar width & spacing','柱宽 柱形 间距 bar width gap'],
      ['heatmap','heatmapTools','热图数值与显示','Heatmap values & display','热图 小数 数值 heatmap decimals values'],
      ['stat-annotation','statisticalAnnotations','统计标注与条件表','Statistical annotations & condition table','统计标注 括号 P值 条件表 statistical annotations brackets condition'],
      ['preferences','memoryDetails','本机偏好设置','Local preferences','偏好 记忆 重置 preferences memory reset'],
      ['object-align','objectAlignmentPanel','对象对齐与等距分布','Align & distribute objects','对象对齐 等距 分布 左对齐 水平居中 align distribute objects']
    ])actions.push({id,zh,en:eng,terms,target,run:()=>{if(['fonts','paragraph','colour-lines'].includes(id))host.edit();hierarchy.reveal(target);const control=doc.getElementById(target);if(control?.disabled)host.say(control.title||t('请先在画布选中适用的对象。','Select an applicable object on the canvas first.'));}});
    if(typeof host.westernBlot==='function')actions.push({id:'western-blot',zh:'WB 条带处理与组图',en:'WB processing & composition',terms:'WB western blot 蛋白 条带 剪膜 整膜 曝光 裁切 拉正 marker kDa PPT PowerPoint',run:()=>host.westernBlot()});
    if(typeof host.guideCalibration==='function')actions.push({id:'calibrate',zh:'两点标定（任意角度）',en:'Two-point calibration (any angle)',terms:'标定 斜线 垂直 比例尺 calibration diagonal vertical scale bar',run:()=>host.selectedImage?.()?host.guideCalibration():openImages('calibrate')});
    actions.push({id:'usage-guide',zh:'使用向导',en:'Usage guide',terms:'帮助 怎么用 找不到 入门 教程 开始 用法 walkthrough help how to onboarding start',run:()=>openGuide()});
    for(const [id,target,zh,eng,terms] of [
      ['fluorescence','openFluorescence','多通道荧光组图','Fluorescence panels','免疫荧光 共聚焦 合并通道 多通道 IF DAPI merge channels microscopy'],
      ['panel-templates','openPanelTemplates','科研组图模板','Figure templates','模板 测序 组图 病理 布局 组图排版 科研模板 template grid panels'],
      ['research','researchOpen','科研规划与复核','Plan & review figures','Results 结果段 证据链 面板 论文组图 模拟审稿 科研复核 图例 source data 源数据 panel evidence peer review'],
      ['share-copy','shareOpen','制作分享副本','Create sharing copy','隐私 只读 分享副本 协作 合作者 交付 privacy share copy'],
      ['paper-figures','openPaperFigures','论文图集','Paper figures','论文 多画板 补图 主图 批量导出 核对 配色 图集 manuscript paper figures'],
      ['local-edits','openLocalEdits','批量修改指令','Batch commands','自然语言 指令 修改 字体 配色 行 列 保护 undo batch edits commands']
    ])if(doc.getElementById(target))actions.push({id,zh,en:eng,terms,dialogOnly:true,run:()=>doc.getElementById(target).click()});
    const categories=[
      ['data','数据与图表','Data & charts'],['style','文字与对象样式','Text & object style'],['image','图片处理','Image processing'],
      ['layout','排版与画布','Layout & canvas'],['annotation','标注与测量','Annotations & measurement'],['export','检查与导出','Review & export'],['project','工程与界面','Project & interface']
    ];
    const categoryIds={data:['discovery','axes','statistics','data-table','category-spacing','chart-variants','marks','bars','heatmap','legend-style'],style:['edit','text-color','label-color','typography','border','fonts','paragraph','colour-lines','palette','local-edits'],image:['images','fluorescence','rectify','color','western-blot'],layout:['layout','panel-templates','paper-figures','layers','canvas-tools','group','lock','clipboard','aspect','guides','object-align','panel-geometry'],annotation:['links','inset','scale-bar','calibrate','panel-label','annotations','stat-annotation'],export:['export','review','submission-profile','research','share-copy','duplicates'],project:['appearance','checkpoints','open-project','save-project','history-undo','history-redo','feedback','download-metrics','preferences']};
    for(const action of actions)action.category=categories.find(([id])=>categoryIds[id].includes(action.id))?.[0]||'project';
    const nav=doc.createElement('nav');nav.id='workflowNavigation';nav.className='workflow-navigation';nav.setAttribute('aria-label','Figure Studio workflows');
    doc.querySelector('.workspace')?.before(nav);
    const searchButton=doc.createElement('button');searchButton.id='commandSearch';searchButton.type='button';searchButton.className='command-search-trigger';doc.querySelector('.toolbar')?.append(searchButton);
    const help=doc.createElement('details'),helpTitle=doc.createElement('summary'),helpContent=doc.createElement('div');
    help.id='studioHelpMenu';help.className='header-menu';helpTitle.setAttribute('role','button');helpContent.className='header-menu-content';
    const helpGuide=button('',()=>{help.open=false;openGuide();},'openStudioGuide');
    const startGuide=button('',openGuide,'startStudioGuide');
    helpContent.append(helpGuide);help.append(helpTitle,helpContent);doc.querySelector('.toolbar')?.append(help);
    (doc.querySelector('.project-start-other')||doc.querySelector('.project-start-actions'))?.append(startGuide);
    let feedbackButton=null,metricsButton=null;
    if(support){
      feedbackButton=button('',()=>{help.open=false;support.openFeedback();},'openStudioFeedback');
      metricsButton=button('',()=>{help.open=false;support.openMetrics();},'openDownloadMetrics');
      helpContent.append(feedbackButton,metricsButton);
    }
    const commands=doc.createElement('dialog');commands.id='commandDialog';commands.className='experience-dialog';doc.body.append(commands);
    const images=doc.createElement('dialog');images.id='imageToolsDialog';images.className='experience-dialog image-tools-dialog';doc.body.append(images);
    const guide=doc.createElement('dialog');guide.id='studioUsageGuide';guide.className='experience-dialog usage-guide';guide.setAttribute('aria-labelledby','studioUsageGuideTitle');doc.body.append(guide);
    let selectedTopic=guideTopics[0].id;
    let guidedTask=null,coachLanguage=null,guideActionId=null;
    const coach=doc.createElement('details'),coachTitle=doc.createElement('summary'),coachBody=doc.createElement('div'),coachSteps=doc.createElement('ol');
    coach.id='studioTaskCoach';coach.className='studio-task-coach';coach.hidden=true;coach.open=true;
    const coachHelp=button('',()=>openGuide(guidedTask?.id),'taskCoachHelp'),coachClose=button('',()=>{const anchor=host.captureViewAnchor?.();coach.hidden=true;guidedTask=null;host.restoreViewAnchor?.(anchor);},'taskCoachClose');
    coachBody.append(coachSteps,coachHelp,coachClose);coach.append(coachTitle,coachBody);
    doc.getElementById('viewport')?.before(coach);
    function paintCoach(){
      if(!guidedTask)return;
      coachLanguage=host.language();coachTitle.textContent=t('操作提示：','Steps: ')+t(guidedTask.zh,guidedTask.en);
      coachSteps.replaceChildren(...taskGuide.steps(guidedTask.id,host.language()).map(text=>{const li=doc.createElement('li');li.textContent=text;return li;}));
      coachHelp.textContent=t('查看完整向导','Full guide');coachClose.textContent=t('收起提示','Dismiss tips');
    }
    function showCoach(id,zh,eng){
      if(!taskGuide?.get(id))return;
      const anchor=host.captureViewAnchor?.();pauseJourney();guidedTask={id,zh,en:eng};coach.hidden=false;coach.open=true;paintCoach();host.restoreViewAnchor?.(anchor);
    }
    const journeyBar=doc.createElement('section'),journeyCopy=doc.createElement('div'),journeyTitle=doc.createElement('strong'),journeyHint=doc.createElement('span'),journeyActions=doc.createElement('div');
    journeyBar.id='studioFirstFigure';journeyBar.className='first-figure-guide';journeyBar.hidden=true;
    journeyTitle.setAttribute('role','status');journeyCopy.append(journeyTitle,journeyHint);
    journeyActions.className='first-figure-actions';
    const journeyTool=button('',()=>{
      if(journey.stage==='export')return openExportSettings(true);
      if(journey.content?.kind==='raster')return host.color();
      const action=actions.find(item=>item.id==='colour-lines');
      if(action)launch(action);else host.edit();
    });
    const journeyAnnotate=button('',()=>click('quickInsertText'));
    journeyAnnotate.hidden=true;
    const journeyNext=button('',()=>nextInJourney()),journeySkip=button('',pauseJourney);
    journeyNext.className='primary';journeyActions.append(journeyAnnotate,journeyTool,journeyNext,journeySkip);journeyBar.append(journeyCopy,journeyActions);
    doc.getElementById('viewport')?.before(journeyBar);
    const reviewNext=button('',()=>openExportMenu(true));
    const reviewSize=button('',()=>openExportSettings(true));
    const reviewSkip=button('',pauseJourney);
    const reviewFormat=doc.createElement('p');reviewFormat.className='quality-first-figure-format';
    let journey=null,journeyLanguage=null;
    const group=doc.createElement('div');group.className='quick-tool-group experience-context';group.id='contextImageActions';doc.getElementById('canvasQuickToolbar')?.prepend(group);
    const hint=doc.createElement('button');hint.id='imageScreeningHint';hint.type='button';hint.hidden=true;hint.className='image-screening-hint';hint.onclick=()=>launch(()=>host.duplicates('all'));nav.append(hint);
    const primaryColor=doc.createElement('button');
    primaryColor.id='contextColorAction';
    primaryColor.type='button';
    primaryColor.hidden=true;
    group.before(primaryColor);
    const colorAliases=new Set(['换颜色','改颜色','换色','一键换色','改色','校色','一键校色','调色','换配色','recolor','recolour','auto color','auto colour']);
    function colorAction(kind,objectOnly=false){
      const names={photo:['校色','Auto colour'],chart:objectOnly?['图元改色','Change object colour']:['换配色','Change palette'],raster:['显示调整','Adjust display'],wb:['WB 显示设置','WB display settings']};
      const name=names[kind];
      if(!name||!host.contextColor)return null;
      return {id:'context-color',zh:name[0],en:name[1],category:kind==='chart'?'style':'image',run:()=>host.contextColor(kind,objectOnly)};
    }
    let workbench=null;
    const recent=[];
    function recall(id){
      if(!id||['history-undo','history-redo','usage-guide','feedback'].includes(id))return;
      const index=recent.indexOf(id);if(index!==-1)recent.splice(index,1);
      recent.unshift(id);if(recent.length>3)recent.pop();
    }
    function launch(action){try{commands.close();images.close();recall(action?.id);if(typeof action!=='function'&&workbench?.prepare(action))return;const result=typeof action==='function'?action():action.run();if(result?.catch)result.catch(e=>host.say(e.message));}catch(e){host.say(e.message);}}
    function button(label,run,id){const b=doc.createElement('button');b.type='button';b.textContent=label;if(id)b.id=id;b.onclick=()=>launch(run);return b;}
    const click=id=>doc.getElementById(id)?.click();
    function openExportSettings(guided=false){
      if(guided&&host.leaveReviewForExport?.()===false)return;
      const action=actions.find(item=>item.id==='export');if(action)launch(action);
    }
    function openExportMenu(guided=false){
      if(guided&&host.leaveReviewForExport?.()===false)return;
      const menu=doc.getElementById('exportMenu');
      if(!menu)return;
      if(workbench||!menu.open)menu.querySelector('summary')?.click();
      doc.getElementById('export')?.focus();
    }
    function paintJourney(){
      journeyLanguage=host.language();
      journeyBar.hidden=!journey||journey.paused;
      const reviewActions=doc.getElementById('qualityFirstFigureActions');
      if(reviewActions){
        reviewActions.hidden=journeyBar.hidden||journey.stage!=='export';
        if(!reviewActions.hidden&&!reviewActions.hasChildNodes())reviewActions.append(reviewFormat,reviewSize,reviewNext,reviewSkip);
        reviewNext.textContent=t('下一步：打开导出选项','Next: open export options');
        reviewSize.textContent=t('导出尺寸','Export dimensions');
        reviewSkip.textContent=t('跳过，直接编辑','Skip to editing');
      }
      if(journeyBar.hidden)return;
      journeyBar.dataset.stage=journey.stage;
      journeyBar.setAttribute('aria-label',t('首次编辑流程','First figure workflow'));
      const content=journey.content;
      const raster=content?.kind==='raster',mixed=content?.kind==='mixed',rasterPdf=!!content?.rasterPdf;
      journeyBar.classList.toggle('first-figure-raster-pdf',rasterPdf&&journey.stage==='edit');
      const exportHint=rasterPdf
        ?t('质检可检查新加的标注。扫描图内细节请看预览。PNG 合成整页和标注，保存工程可继续改标注。','Review can check added annotations. Inspect details inside the scanned image in the preview. PNG combines the page and annotations. Save the project to keep the annotations editable.')
        :raster
        ?t('核对尺寸和图内细节后可选 PNG。想继续排版可保存工程。','Check final dimensions and details, then choose PNG. Save the project to keep editing the layout.')
        :mixed
          ?t('SVG 保留可编辑内容，图片层仍是位图。需要整张图片时可选 PNG。','SVG retains editable objects. Image layers stay raster. Choose PNG for a single image.')
          :t('核对最终尺寸。SVG 保留矢量和可编辑文字，PNG 可直接作为图片使用。','Check the final dimensions. SVG retains vectors and editable text. PNG is ready to use as an image.');
      reviewFormat.hidden=!raster&&!mixed;
      reviewFormat.textContent=exportHint;
      const editHints=[];
      if(raster){
        editHints.push(rasterPdf
          ?t('本页是一张图片，可调整整页显示。图内文字和线条不能单独改，新加的标注可单独编辑。','This page is one image. You can adjust the whole page. Its internal text and lines cannot be edited separately. New annotations are editable.')
          :t('可调整整张图片的显示或另加标注。图内文字和线条不能单独改。','Adjust the whole image or add annotations. Text and lines inside the image cannot be edited separately.'));
      }else if(content){
        if(content.text)editHints.push(t('双击画布上的可编辑文字，输入后按 Enter 确认。','Double-click editable text on the canvas, then press Enter to keep the change.'));
        if(content.vector&&(!content.text||mixed))
          editHints.push(t('点选矢量图形可改颜色或线条。','Select a vector shape to change its colour or stroke.'));
        if(mixed)editHints.push(t('图片层内部的字不能单独改。','Text inside image layers cannot be edited separately.'));
        if(content.outlined)editHints.push(t('轮廓字可作为图形调整。','Outlined text can be adjusted as shapes.'));
      }
      const stages={
        import:[t('导入素材','Import artwork'),t('选择一个 SVG、PDF 或图片文件。','Choose an SVG, PDF, or image file.'),t('导入素材','Import artwork')],
        edit:[t('修改图件','Edit artwork'),editHints.join(t('',' ')),t('打开图形质检','Open figure review')],
        review:[t('检查图形','Review the figure'),t('在质检面板点「检查当前图形」。完成后这里会显示导出入口。','Click Review current figure in the review panel. Export becomes available here when the check finishes.'),t('前往检查按钮','Go to review button')],
        export:[t('导出成图','Export the figure'),exportHint,t('打开导出选项','Open export options')],
        done:[t('图形已导出','Figure exported'),t('还要继续编辑时，可用「保存」留一份工程备份。','Use Save to keep a project backup for later editing.'),t('完成向导','Finish guide')]
      };
      const [title,hint,next]=stages[journey.stage];
      journeyTitle.textContent=title;journeyHint.textContent=hint;journeyNext.textContent=next;
      const editTool=journey.stage==='edit'&&(raster||(!content?.text&&!!content?.vector));
      journeyAnnotate.hidden=journey.stage!=='edit'||!rasterPdf;
      journeyAnnotate.textContent=t('添加文字标注','Add text annotation');
      journeyTool.hidden=!editTool&&journey.stage!=='export';
      journeyTool.textContent=editTool
        ?(rasterPdf?t('调整整页显示','Adjust page display'):raster?t('打开图片显示','Open image display'):t('打开颜色工具','Open colour tools'))
        :t('导出尺寸','Export dimensions');
      journeySkip.textContent=t('跳过，直接编辑','Skip to editing');journeySkip.hidden=journey.stage==='done';
    }
    function startJourney(){
      guidedTask=null;coach.hidden=true;
      if(journey){journey.paused=false;paintJourney();journeyNext.focus();return;}
      journey={stage:'import',content:null,paused:false,owner:host.journeyOwner?.()};paintJourney();click('quickImportFiles');
    }
    function pauseJourney(){
      if(!journey||journey.paused)return;
      const focusWasInside=journeyBar.contains(doc.activeElement);
      const focusWasOnReview=doc.activeElement===reviewSkip;
      journey.paused=true;paintJourney();
      if(focusWasInside)helpTitle.focus();
      else if(focusWasOnReview)doc.getElementById('qualityScan')?.focus();
    }
    function nextInJourney(){
      if(journey.stage==='import')click('quickImportFiles');
      if(journey.stage==='edit'||journey.stage==='review'){
        journey.stage='review';paintJourney();host.review?.();
      }else if(journey.stage==='export')openExportMenu(true);
      else if(journey.stage==='done'){journey=null;paintJourney();helpTitle.focus();}
    }
    function guidingImport(){
      return !!journey&&!journey.paused&&['import','edit'].includes(journey.stage)&&journey.owner===host.journeyOwner?.();
    }
    function journeyEvent(event,readContent){
      if(!journey)return;
      if(event==='imported'&&['import','edit'].includes(journey.stage)){journey.stage='edit';journey.content=readContent();}
      else if(event==='reviewed'&&['edit','review'].includes(journey.stage))journey.stage='export';
      else if(event==='exported'&&journey.stage==='export')journey.stage='done';
      else return;
      paintJourney();
      if(event==='reviewed'&&!journey.paused)
        reviewNext.scrollIntoView?.({block:'nearest'});
    }
    function openGuide(actionId){
      if(actionId){guideActionId=workbench?.menus.find(item=>item.id===actionId)?.action.id||actionId;selectedTopic='all';}
      if(guide.open)guide.close();
      const heading=doc.createElement('div'),title=doc.createElement('h2');
      heading.className='command-heading';title.id='studioUsageGuideTitle';title.textContent=t('使用向导','Usage guide');
      const skip=button(t('跳过，直接编辑','Skip to editing'),()=>{
        guide.close();pauseJourney();
        if(doc.getElementById('projectStart')?.hidden===false)doc.getElementById('dismissProjectStart')?.click();
      },'skipStudioGuide');
      heading.append(title,skip);
      const body=doc.createElement('div'),topicNav=doc.createElement('nav'),details=doc.createElement('section'),status=doc.createElement('p');
      status.id='usageGuideStatus';status.setAttribute('role','status');
      body.className='usage-guide-body';topicNav.setAttribute('aria-label',t('选择任务','Choose a task'));
      details.className='usage-guide-steps';details.setAttribute('aria-labelledby','usageGuideTopicTitle');body.append(topicNav,details);
      const command=id=>{const found=actions.find(a=>a.id===id);if(found)launch(found);};
      const routes={
        journey:startJourney,
        open:()=>click('load'),import:()=>click('quickImportFiles'),save:()=>click('save'),
        'tiff-import':()=>click('quickImportFiles'),
        discovery:()=>command('discovery'),
        templates:()=>{
          if(doc.getElementById('startTemplates')?.disabled){
            host.say(t('可编辑模板需要本地绘图引擎。仍可打开工程或导入现有图形。','Editable templates need the local rendering engine. You can still open a project or import artwork.'));return;
          }
          click('startTemplates');
        },
        'data-table':()=>command('data-table'),'scale-bar':()=>command('scale-bar'),
        'chart-painter':()=>click('chartStylePainter'),
        statistics:()=>command('statistics'),
        layout:()=>{if(workbench){workbench.openTool('layout');const controls=doc.getElementById('workspaceLayout');if(controls)controls.open=true;}else click('mobileTab-panels');doc.getElementById('rows')?.focus();},
        align:()=>host.guideMagnet?.()||doc.getElementById('viewport')?.focus(),
        rectify:()=>command('rectify'),inset:()=>openImages('inset'),calibrate:()=>command('calibrate'),duplicates:()=>host.duplicates('all'),
        arrow:()=>host.guideAnnotation?.('arrow'),
        handoff:()=>host.guideHandoff?.('request'),clipboard:()=>host.guideHandoff?.('clipboard'),
        review:()=>command('review'),'export-settings':openExportSettings,'export-menu':openExportMenu
      };
      const routeGuide={open:'open-project',import:'images',save:'save-project',align:'object-align',handoff:'ai-request',clipboard:'ai-preview','export-settings':'export','export-menu':'export'};
      function runTask(id,zh,eng,run){
        if(host.canGuideNavigate?.()===false){status.textContent=t('请先保留或取消当前预览，再从向导打开其他工具。当前草稿仍在，尚未提交。','Keep or cancel the current preview before opening another tool. Your draft is still open.');return;}
        guide.close();if(id==='journey'){guidedTask=null;coach.hidden=true;}else showCoach(id,zh,eng);run();
      }
      function directory(){
        const name=doc.createElement('h3');name.id='usageGuideTopicTitle';name.textContent=t('全部功能与操作步骤','All functions & steps');
        const query=doc.createElement('input');query.id='usageGuideQuery';query.type='search';query.placeholder=t('搜索：箭头、TIFF、空格、组合、磁吸…','Search: arrows, TIFF, spaces, grouping, snap…');query.setAttribute('aria-label',t('搜索功能用法','Search function instructions'));
        const results=doc.createElement('div'),instructions=doc.createElement('section');results.className='usage-guide-directory';instructions.id='usageGuideInstructions';
        const recipes=[
          {id:'chart-painter',zh:'整图格式刷',en:'Chart format painter',terms:'图表格式刷 复制样式 copy chart style',run:routes['chart-painter']},
          {id:'tiff-import',zh:'导入科学 TIFF',en:'Import scientific TIFF',terms:'tif tiff 16位 多页 导入 import page plane',run:routes['tiff-import']},
          {id:'arrow',zh:'插入箭头与双向箭头',en:'Insert arrows and double arrows',terms:'箭头 双向 arrow line shape',run:routes.arrow},
          {id:'ai-request',zh:'请 AI 检查当前图',en:'Ask AI to check this figure',terms:'AI Skill 交接 handoff',run:routes.handoff},
          {id:'ai-preview',zh:'预览 AI 修改',en:'Preview AI changes',terms:'AI 预览 修改 clipboard preview',run:routes.clipboard}
        ].filter(a=>a.id!=='arrow'||host.guideAnnotation);
        const items=[...actions.filter(a=>a.id!=='usage-guide'&&taskGuide?.get(a.id)),...recipes];
        function explain(a){
          guideActionId=a.id;
          for(const b of results.children)b.setAttribute('aria-pressed',String(b.dataset.guideAction===a.id));
          const h=doc.createElement('h4'),ol=doc.createElement('ol');h.textContent=t(a.zh,a.en);
          for(const text of taskGuide.steps(a.id,host.language())){const li=doc.createElement('li');li.textContent=text;ol.append(li);}
          instructions.replaceChildren(h,ol,button(t('打开并保留操作提示','Open with on-canvas steps'),()=>runTask(a.id,a.zh,a.en,()=>launch(a)),'usageGuideLaunch'));
        }
        function paint(){
          const words=query.value.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
          const found=items.filter(a=>words.every(word=>(a.zh+' '+a.en+' '+a.terms+' '+taskGuide.steps(a.id,host.language()).join(' ')).toLocaleLowerCase().includes(word)));
          results.replaceChildren(...found.map(a=>{const b=button(t(a.zh,a.en),()=>explain(a));b.dataset.guideAction=a.id;return b;}));
          if(!found.length){results.textContent=t('未找到。试试“箭头”“空格”“校色”或 Ctrl K 功能检索。','No matches. Try arrows, spaces, colour, or Ctrl K function search.');instructions.replaceChildren();}
          else explain(found.find(a=>a.id===guideActionId)||found[0]);
        }
        query.oninput=paint;details.replaceChildren(name,query,results,instructions);paint();
      }
      function show(topic){
        selectedTopic=topic.id;
        for(const item of topicNav.children)item.setAttribute('aria-pressed',String(item.dataset.guideTopic===selectedTopic));
        if(topic.id==='all'){directory();return;}
        const name=doc.createElement('h3'),list=doc.createElement('ol');name.id='usageGuideTopicTitle';name.textContent=t(...topic.title);
        for(const [route,zh,eng,copy,english] of topic.steps){
          const item=doc.createElement('li'),text=doc.createElement('p');text.textContent=t(copy,english);
          const caption=route==='journey'&&journey?t('继续首次流程','Resume first figure'):t(zh,eng);
          item.append(text,button(caption,()=>runTask(routeGuide[route]||route,zh,eng,routes[route]),'usageGuideStep-'+route));list.append(item);
        }
        details.replaceChildren(name,list);
      }
      for(const topic of guideTopics){const tab=button(t(...topic.title),()=>show(topic));tab.dataset.guideTopic=topic.id;topicNav.append(tab);}
      guide.replaceChildren(heading,status,body);show(guideTopics.find(topic=>topic.id===selectedTopic)||guideTopics[0]);
      guide.showModal();topicNav.querySelector('[aria-pressed="true"]')?.focus();
    }
    function openCommands(){
      commands.replaceChildren();const header=doc.createElement('div');header.className='command-heading';const h=doc.createElement('h2');h.textContent=t('功能检索','Find a function');header.append(h,button(t('关闭','Close'),()=>commands.close()));
      const input=doc.createElement('input');input.type='search';input.id='commandQuery';input.placeholder=t('试试“改成 85 mm”“显示样本量”“加比例尺”…','Try “width 85 mm”, “show sample size”, “scale bar”…');input.setAttribute('aria-label',t('搜索功能','Search commands'));
      const categoryBar=doc.createElement('div');categoryBar.className='command-categories';categoryBar.setAttribute('role','group');categoryBar.setAttribute('aria-label',t('功能分类','Function categories'));
      const results=doc.createElement('div');results.className='command-results';results.setAttribute('aria-label',t('检索结果','Search results'));let currentCategory='common';
      const common=['discovery','fonts','border','rectify','layout','review','export','usage-guide'];
      const byId=id=>doc.getElementById(id);
      const showKeys=()=>{
        const dialog=doc.createElement('dialog'),title=doc.createElement('h2');
        title.textContent=t('常用快捷键','Keyboard shortcuts');dialog.append(title);
        for(const [key,zh,eng]of [['Ctrl / ⌘ K','功能检索','Find a function'],['↑ ↓ / Enter','选择或打开检索结果','Select or launch a result'],['Ctrl / ⌘ Z','撤销','Undo'],['F2','编辑选中文字','Edit selected text'],['← ↑ ↓ →','微调选中对象','Nudge selection'],['Esc','退出当前操作','Cancel current operation']]){
          const line=doc.createElement('p'),kbd=doc.createElement('kbd');kbd.textContent=key;line.append(kbd,'　'+t(zh,eng));dialog.append(line);
        }
        const close=doc.createElement('button');close.textContent=t('关闭','Close');close.onclick=()=>dialog.close();dialog.onclose=()=>dialog.remove();dialog.append(close);doc.body.append(dialog);dialog.showModal();
      };
      const reviewTask=id=>{
        if(byId('qualityWorkspace')?.hidden!==false)byId('openQualityWorkspace')?.click();
        const el=byId(id);if(!el)return;
        if(id==='figureCaption'){el.open=true;el.scrollIntoView?.({block:'nearest'});el.querySelector('summary')?.focus();}else el.click();
      };
      const activate=id=>{
        const el=byId(id);
        if(el&&!el.disabled)return el.click();
        host.say(el?.title||t('请先选择适用的小图或数据表。','Select a compatible panel or table first.'));
      };
      const dedicated=[
        ['match-image-width','layout','图片同宽 · 等比缩小到最窄一张','Match image widths to the narrowest','同宽 等宽 一样宽 图片一样宽 两张图一样宽 宽度一致 统一图片宽度 equal width same width match widths',()=>host.imageArrangement?.('width')],
        ['print-figure','export','打印或存为 PDF','Print or save as PDF','保存成pdf 打印 pdf print as pdf',()=>host.printFigure?.()],
        ['focus-canvas','project','专注画布','Focus canvas','只看画布 隐藏工具 专注模式 focus canvas',()=>activate('drawerImmersive')],
        ['save-picture','export','保存为图片','Save as image','保存图片 导出图片 图片另存为 导出成图片 save picture save as image export image',()=>host.savePicture?host.savePicture():openExportMenu()],
        ['panel-picture','export','单独导出小图','Export one panel','只导出选中小图 单独导出小图 单图另存为 export selected panel',()=>host.savePanelPicture?.(input.value)],
        ['save-tiff','export','导出 TIFF 图片','Export TIFF image','TIF TIFF 无损图 导出图像 export image',()=>byId('tiff')?.click()],
        ['paint-figure','style','整图格式刷','Chart style painter','图表格式刷 格式刷 复制样式 复制格式 copy style format painter',()=>activate('chartStylePainter')],
        ['relations','data','多图联动与数据关系','Linked figures & data sources','多图联动 多图数据联动 数据联动 工作簿关系 关联图 数据源 linked charts',()=>activate('openDataRelations')],
        ['data-trace','data','图表与数据定位','Trace chart records','在图中选点 定位数据点 高亮来源 原始行 数据定位 trace source row highlight data point',()=>{
          workbench?.openTool('data-table');
          const target=byId('dataTracePick');
          if(!target||byId('dataLinkStrip')?.hidden||target.disabled)return host.say(t('请选择有已应用数据的图表。','Select a chart with an applied data table.'));
          if(target.getAttribute('aria-pressed')!=='true')target.click();
        }],
        ['refresh-source','data','从文件刷新','Refresh from file','更新 Excel 更新Excel 刷新数据 更换数据源 更换数据 refresh data update excel update data',()=>byId('refreshDataSource')&&!byId('refreshDataSource').disabled?activate('refreshDataSource'):activate('openDataRelations')],
        ['swap-image','image','替换当前小图','Replace current panel','换图 替换图片 换图片 replace image',()=>activate('importImage')],
        ['vision','export','灰度与色觉预览','Grayscale & colour vision preview','灰度预览 灰度 色盲 色觉预览 色盲模拟 color blindness grayscale preview',()=>reviewTask('qualityVision')],
        ['caption','export','图注、正文与返修','Caption and manuscript review','图注 图例说明 返修 figure caption',()=>reviewTask('figureCaption')],
        ['figure-workbook','export','按图导出 Excel 与分析索引','Export figure workbook','源数据 投稿材料 source data xlsx WB',()=>doc.dispatchEvent(new doc.defaultView.CustomEvent('studio:open-source-data'))],
        ['figure-comments','project','离线定点批注','Offline comments','合作者 导师 交流 回传 圈选 留言 review pins',()=>byId('shareOpen')?.dispatchEvent(new CustomEvent('studio-comments'))],
        ['shortcuts','project','常用快捷键','Keyboard shortcuts','快捷键 快捷操作 shortcuts hotkeys',showKeys],
        ['handoff','project','小图来源与可编辑范围','Panel sources & editability','来源追溯 交接 可编辑性 handoff provenance',()=>activate('panelHandoff')]
      ].map(([id,category,zh,en,terms,run])=>({id,category,zh,en,terms,run,dialogOnly:true}));
      const aliases={'scale-bar':['加比例尺','比例尺','同一倍率','标尺','添加比例尺','插入标尺','scale bar','scalebar','add scale bar'],review:['自动检查','投稿检查','投稿预检','preflight','图形质检'],discovery:['导入 excel','导入excel','excel','excel 导入','import excel'],inset:['放大局部','局部放大'],'history-undo':['返回上一步','撤销','undo'],'object-align':['对齐','等间距','等距','align','distribute'],'paper-figures':['批量导出','batch export'],vision:['灰度预览','色盲','色觉','色盲模拟','color blindness'],'refresh-source':['更新 excel','刷新数据','update data','更换数据'],'paint-figure':['整图格式刷','格式刷','图表格式刷']};
      Object.assign(aliases,{
        discovery:[...aliases.discovery,'配对','配对图','配对样本','实验前后','前后对比','独立样本','火山图','配对设计','交换组别','切换组别','交换参照组','paired','paired data','before and after','volcano plot','independent samples','swap groups'],
        statistics:['置信区间','标准差','confidence interval','standard deviation'],
        'history-undo':[...aliases['history-undo'],'撤回','撤消'],
        'scale-bar':[...aliases['scale-bar'],'校准','显微镜','标定','校准比例尺','calibration','calibrate','加标尺','加个比例尺','加个标尺','图像比例尺','画标尺','添加标尺','画比例尺','放标尺','add a scale bar'],
        inset:[...aliases.inset,'图片放大','放大框','放大局部','局部细节','画放大图'],
        'save-tiff':['导出tif','导出tiff','保存tif','保存tiff','export tif','export tiff'],
        'legend-style':['图例','改图例','图例样式','legend'],caption:['图注','改图注','caption'],
        research:['分析单位','实验单位','重复结构','analysis unit','experimental unit'],
        'stat-annotation':['显著性标记','显著性标识','加星号','星号','标星','显著性','标显著性','加显著性','标注显著性','显著性标注','加P值','标P值','p值','significance','add stars','significance stars','p value','p-value'],
        'data-table':['改数据','修改数据','编辑表格','看数据','看源表','原始数据','数据表','粘贴数据','edit data','edit table'],
        'figure-workbook':['源表','源数据','投稿材料','导出源数据','原始数据导出','导出excel','excel导出','导出表格','导出xlsx','source data','export excel','export data','export workbook'],
        'save-picture':['保存为图片','保存图片','存为图片','另存为图片','导出图片','图片另存为','export image','save picture'],
        'swap-image':['换图','换图片','换小图','换一张图','换张图','更换图','更换图片','更换小图','替换这张图','替换图片','替换当前小图','replace image','replace current panel'],
        'chart-variants':['换图型','换图形','换图表','切换图型','更换图型','change chart type'],
        'paper-figures':[...aliases['paper-figures'],'补充材料','补充图','supplementary figures'],
        'panel-templates':['组图','科研组图','组图模板','拼图模板','figure template'],
        marks:['调大散点','调小散点','调大点','调小点','点大小','放大散点','缩小散点','point size','larger points','误差线','误差棒','加误差棒','加误差线','调整误差线','error bar','error bars'],
        axes:['去掉网格线','网格线','设置坐标轴','改坐标轴','grid lines','gridlines'],
        rectify:['切图','裁图','裁切','裁剪','裁剪图片','crop image'],layout:['拼图','排版','排图','间距','调整间距','arrange panels'],
        annotations:['画箭头','加箭头','加文字','插入箭头','add arrow','add text'],fonts:['改字号','调字号','修改字体','字体大小','统一字体','font size'],
        'submission-profile':['单栏','双栏','单栏宽度','改成单栏','双栏宽度','期刊尺寸','投稿尺寸','single column','double column'],
        'panel-picture':['只导出选中的图','仅导出当前图','单独导出小图','导出这张小图','export selected panel']
      });
      const key='figure-studio:favorite-commands',pins=new Set();
      try{for(const id of JSON.parse(localStorage.getItem(key)||'[]'))if(typeof id==='string')pins.add(id);}catch{}
      const pin=doc.createElement('button');pin.type='button';pin.id='editCommandPins';pin.textContent=t('固定常用','Pin favourites');
      let pinning=false;pin.setAttribute('aria-pressed','false');
      pin.onclick=()=>{pinning=!pinning;pin.setAttribute('aria-pressed',String(pinning));pin.textContent=pinning?t('完成固定','Done'):t('固定常用','Pin favourites');paint();input.focus();};
      header.insertBefore(pin,header.lastElementChild);
      const normalize=x=>x.normalize('NFKC').toLowerCase().replace(/[\s…。，！？!?]+/g,'').replace(/^(?:请帮我|请问|帮我|我要|我想|怎么|如何|请)+/,'');
      const catalog=[...dedicated,...actions];
      const paint=()=>{const q=input.value.trim().toLowerCase(),words=q.split(/\s+/);results.replaceChildren();
        for(const b of categoryBar.children)b.setAttribute('aria-pressed',String(!q&&b.dataset.category===currentCategory));
        const term=normalize(q),context=host.context?.()||{};
        // Decide the destination from the verb before broad terms like "Excel".
        const type=term.replace(/^(?:(?:把|将)?(?:这张图|本图|当前图表|散点图?|柱状图|小提琴图|箱线图|雨云图|图表|图型|图形))?(?:改成|换成|改为|换为|更换为|画|做|切换成|切换为|预览|changeto|switchto|preview)/,'');
        const variant=/^(?:柱状图|柱形图|条形图|散点图?|箱线图?|箱[型形须]图|盒须图|小提琴图?|雨云图|折线图|配对轨迹图?|barplot|barchart|boxplot|scatterplot|violinplot|raincloudplot|boxandwhiskerplot|pairedtrajectories)$/.test(type);
        // Match the requested operation before generic words such as “image” or “text”.
        // A sentence suggests a tool only. Numbers never apply measurements or edits.
        const pointColour=(!!byId('focus-hex')&&/^(?:换颜色|改颜色|改色|换色|修改颜色|changecolou?r)$/.test(term))||/^(?:调整|设置|改|改变|修改|换|更换)?(?:样本点|散点|点|圆点)(?:的)?(?:颜色|色|配色)$|^(?:change)?(?:point|marker|dot)colou?r$/.test(term);
        const pointSize=/^(?:调大|调小|放大|缩小|调整|设置|改变|修改)?(?:样本点|散点|圆点|点)(?:的)?(?:大小|尺寸)?$|^(?:pointsize|largerpoints|smallerpoints)$/.test(term)&&term!=='点'&&term!=='散点';
        function intent(value){
          if(pointColour)return 'marks';
          // “换图” replaces the current panel. Only a chart type or an
          // explicit request to reuse the data selects another visualization.
          const chartRequest=value.replace(/^用?(?:同一份|同一|相同|当前|这份)数据/,'');
          if(/^(?:换|更换|切换|改|改变|修改)(?:图表类型|图表|图形|图型|图的类型)$|^(?:change|switch)charttype$/.test(chartRequest)||
             (chartRequest!==value&&/^(?:换|更换|切换|改|改变|修改)图$/.test(chartRequest)))return context.chart?'chart-variants':'discovery';
          if(/^(?:统计|显著性|显著|差异)(?:学)?(?:显著性)?星号$|^(?:statistical|significance)stars?$/.test(value))return 'stat-annotation';
          if(/(?:显著性|差异|统计|比较|星号)(?:标注)?(?:横线|连线|括号|横杠)|(?:significance|statistical|comparison)(?:bar|line|bracket)s?|^p值(?:显示|保留|小数)/.test(value))return 'stat-annotation';
          if(/^(统一颜色|统一配色|改变配色|统一组别颜色)$/.test(value)&&context.chart)return 'palette';
          if(/^(更改组名|修改组名|更换组名|改组名|重命名组别)$/.test(value))return context.chart?'data-table':'discovery';
          if(/(?:原始?数据|源数据).*(?:在哪|哪里|查看|位置)|(?:查看|定位|找到)(?:原始?数据|原表)|source(?:row|table)/.test(value))return context.chart?'data-table':'discovery';
          if(/(?:保存|导出|存成|另存|打印|export|save|print).*pdf|^pdf$/.test(value))return 'print-figure';
          if(/(?:点|圆点|散点|标记|dot|marker|points?).{0,4}(?:大|小|粗|细|尺寸|size|bigger)|(?:放大|缩小|bigger).{0,3}(?:点|marker|dot)/.test(value))return 'marks';
          if(/(?:拼|摆|分|排|布).{0,3}(?:[一二两三四五六七八九]|[1-9]\d?)(?:排|行|列)|(?:rows|columns)$/.test(value))return 'layout';
          if(/(?:加|标|排|插入|添加).{0,3}(?:a[、,]?b[、,]?c|图号|面板编号)/.test(value))return 'panel-label';
          if(/(?:画|添加|插入|绘制)?虚线|dashedline/.test(value))return 'annotations';
          if(/(?:统一|同步|设置|修改|调整).{0,6}(?:[xy]轴|坐标轴)|[xy]轴.*(?:范围|最小|最大|起点)|[xy]axis/.test(value))return 'axes';
          if(/(?:加|标|添加|显示).{0,4}(?:显著性|星号)|significancestars/.test(value))return 'stat-annotation';
          if(/(?:恢复|回到|退回|返回|撤消)(?:上一步|上步|刚才)|^undo$/.test(value))return 'history-undo';
          if(/只看画布|隐藏(?:侧栏|工具栏)|专注(?:画布|模式)|focuscanvas/.test(value))return 'focus-canvas';
          if(/(?:字号|字体大小)(?:改成|设置为|调到|改为)?\d/.test(value))return 'fonts';
          if(/(?:两组|组别|组间).*(?:颜色|配色)|交换颜色/.test(value))return 'palette';
          if(/(?:仅|只|单独).{0,5}(?:导出|保存).*(?:图|面板|panel)|(?:导出|保存)(?:图|面板)[a-z0-9]$/.test(value))return 'panel-picture';
          if(/(?:投稿?|投到|我要投|提交|适配|改成|改为)?(?:nature|science|cell)(?:投稿|期刊|终稿|主图)?$|(?:改|设|变|调|排).{0,3}(?:单栏|双栏)/.test(value))return 'submission-profile';
          if(/(?:比例尺|标尺|scalebar)/.test(value)&&!/(?:拉直|矫正|校正|旋转|straighten)/.test(value))return 'scale-bar';
          if(/(?:对齐|等距分布|分布均匀|均匀分布|alignobjects)/.test(value)&&!/(?:坐标|段落|文字|文本|轴)/.test(value))return 'object-align';
          if(/(?:列|行).{0,3}(?:等宽|等高|一样宽|一样高|间距)|(?:两|三|四|[2-6])列排/.test(value))return 'layout';
          if(/(?:同宽|等宽|一样宽|宽度(?:统一|相同|一致|一样)|统一.{0,6}宽度|(?:same|equal|match)(?:image)?widths?)/.test(value))return 'match-image-width';
          if(/(?:字|字号|字体|文字).{0,5}(?:大点|小点|太小|太大|加大|放大|调大|调小|变大|变小|增大|缩小|大一|小一)|(?:放大|增大|缩小|调大|调小).{0,3}(?:字号|字|字体)|(?:larger|smaller)text/.test(value))return 'fonts';
          if(/(?:去掉|删|移除|隐藏|取消).{0,5}(?:星号|显著性|显著标|p值)/.test(value))return 'stat-annotation';
          if(/p值.*(?:来|源|算)|(?:统计|检验)方法/.test(value))return 'statistics';
          if(/(?:换数据|换表|换成新表|重新导入数据)/.test(value))return 'data-table';
          if(/(?:颜色|色彩).*(?:分不清|难区分|不好区分)|色盲|色觉/.test(value))return 'vision';
          if(/(?:导出|保存|export).*tiff?$/.test(value))return 'save-tiff';
        }
        const destination=intent(term)||(variant?(context.chart?'chart-variants':'discovery'):Object.keys(aliases).find(id=>aliases[id].some(x=>normalize(x)===term)));
        // Keep Chinese substring search and mixed phrases like “我的Excel表”, but
        // don't let standalone English keywords match fragments of unrelated words.
        const tokens=q.split(/[\s\u3400-\u9fff]+/);
        const related=w=>w.length>1&&(/^[a-z0-9]+$/.test(w)?tokens.includes(w):q.includes(w));
        const score=a=>{
          if(a.id==='download-metrics'&&!/(?:下载|验收|downloads?|metrics|^qa$)/.test(term))return 0;
          if(destination===a.id)return 150;
          const exact=[a.zh,a.en,...(aliases[a.id]||[])].some(v=>normalize(v)===term);
          const label=(a.zh+' '+a.en).toLowerCase(),text=label+' '+a.terms.toLowerCase();
          const value=exact?100:label.includes(q)?70:words.every(w=>text.includes(w))?50:a.terms.toLowerCase().split(' ').some(related)?10:0;
          return value+(value&&context.image&&a.category==='image'?1:0);
        };
        const found=catalog.filter(a=>q?score(a)>0&&!(pointColour&&context.chart&&a.category==='image'):currentCategory==='common'?common.includes(a.id)||pins.has(a.id)||recent.includes(a.id):a.category===currentCategory);
        const rank=id=>recent.includes(id)?3-recent.indexOf(id):0;
        found.sort((a,b)=>(q?score(b)-score(a):0)||Number(pins.has(b.id))-Number(pins.has(a.id))||(!q&&currentCategory==='common'?rank(b.id)-rank(a.id):0));
        const matches=workbench?(()=>{const rows=new Map();for(const a of found){const item=workbench.menus.find(x=>x.aliases.includes(a.id)),id=item?.id||a.id;if(!rows.has(id))rows.set(id,{...(item?.action||a),id,category:item?.owner||a.category,run:a.run});}return [...rows.values()];})():found.map(a=>({...a}));
        const preferred=colorAliases.has(term)?colorAction(host.context?.().color,q==='改色'):null;
        if(preferred)matches.unshift(preferred);
        // Bind requests to a preview, never to a download or a destructive edit.
        if(!pinning&&q){
          const width=term.match(/^(?:(?:把|将)?(?:整张图|整图|组图|图|figure)?(?:导出|输出|保存|export)?(?:单栏|双栏|singlecolumn|doublecolumn)?(?:宽度|宽|图宽|width)?(?:改成|改为|设为|设置为|调到|调成|设置|为|到|to|=|:)?)(\d{1,4}(?:\.\d{1,4})?)(mm|毫米|cm|厘米)$/);
          const mm=width&&Number((Number(width[1])*(/cm|厘米/.test(width[2])?10:1)).toFixed(4));
          if(host.previewWidth&&mm>=1&&mm<=2000){
            matches.unshift({id:'preview-width',category:'export',dialogOnly:true,
              zh:'预览整图 · 宽 '+mm+' mm',en:'Preview figure · '+mm+' mm wide',
              hint:t('按比例计算高度，可在预览中选择导出格式','Height follows the aspect ratio. Choose the format in preview.'),
              run:()=>host.previewWidth(mm)});
          }
          const samples=/^(?:查看|核对|看|显示|标注|检查|列出|添加|show|check|view|display|add)?(?:各组|每组|组别|group)?(?:样本量|样本数|每组例数|samplesizes?|groupcounts?|n值|n)$/.test(term);
          if(samples&&context.chart){
            matches.unshift({id:'sample-counts',category:'data',dialogOnly:true,
              zh:'核对样本量与来源',en:'Review sample sizes and source',
              hint:t('查看当前小图的分析记录和原表，不添加图内文字','Inspect the saved analysis and table without adding labels'),
              run:()=>{
                const show=()=>{
                  const box=byId('focusInspector'),b=box?.querySelector('[data-view="result"]');
                  if(!b?.getClientRects().length||!box._showCounts)return workbench?.runShortcut('data-table');
                  box._showCounts();b.focus({preventScroll:true});b.scrollIntoView({block:'nearest'});
                };
                if(!byId('focusInspector')?.getClientRects().length&&workbench){
                  workbench.openCategory('data');doc.defaultView.requestAnimationFrame(show);
                }else show();
              }});
          }else if(samples&&!context.chart){
            const item=matches.find(x=>x.id==='discovery')||catalog.find(x=>x.id==='discovery');
            if(item){
              if(matches.includes(item))matches.splice(matches.indexOf(item),1);
              matches.unshift({...item,zh:'导入数据并核对实验单位',en:'Import data and check experimental units'});
            }
          }
          if(context.chart&&host.previewVariant){
            const candidates=[
              [/^(箱线图?|箱形图|箱型图|箱须图|盒须图|boxplot|boxandwhiskerplot)$/,['box_raw_points','compare_box_points','compare_box']],
              [/^(小提琴图?|violinplot)$/,['violin_raw_points','compare_violin']],
              [/^(柱状图|柱形图|条形图|barplot|barchart)$/,['bar_raw_points','compare_bar_points']],
              [/^(雨云图|raincloudplot)$/,['raincloud','compare_raincloud']],
              [/^(散点图|scatterplot)$/,['raw_points_estimate_ci','compare_strip_median']],
              [/^(配对轨迹图?|pairedtrajectories)$/,['paired_trajectories']]
            ].find(([pattern])=>pattern.test(type))?.[1];
            const suggestion=candidates&&host.previewVariant(candidates);
            if(suggestion){
              const i=matches.findIndex(x=>x.id==='chart-variants');if(i>=0)matches.splice(i,1);
              matches.unshift({id:'chart-variants',category:'data',dialogOnly:true,
                zh:'预览 · '+suggestion.name,en:'Preview · '+suggestion.name,
                hint:t('使用当前小图的数据，确认后再切换','Uses this panel’s data. Confirm to switch.'),
                run:suggestion.run});
            }
          }
        }
        // Use the inspector already bound to this selection. Search never changes data or style.
        const field=pointColour?'focus-hex':pointSize?'focus-value-pointScale':'';
        const fieldNode=field&&byId(field);
        if(fieldNode&&!fieldNode.disabled&&fieldNode.closest('#focusInspector')?.getClientRects().length&&!pinning){
          const target=byId('focusInspector').querySelector('.focus-scope [aria-pressed="true"]')?.textContent;
          matches.unshift({id:pointColour?'point-color':'point-size',category:'style',dialogOnly:true,
            zh:pointColour?'修改散点颜色':'调整散点大小',en:pointColour?'Point colour':'Point size',
            hint:target||t('当前选择','Current selection'),run:()=>{
              const active=byId(field);if(!active||active.disabled)return;
              if(!active.getClientRects().length)byId('focusInspector')?.querySelector('[data-view="style"]')?.click();
              active.scrollIntoView({block:'nearest'});active.focus();active.select();
            }});
        }
        if(destination==='discovery'&&/配对|实验前后|独立样本|交换组别|交换参照组|切换组别|前后对比|paired|beforeandafter|swapgroups|independentsamples/.test(term)){
          const match=matches.find(x=>x.id==='discovery');
          if(match){
            match.hint=t('核对对象编号、条件顺序和重复结构，不自动更改设计','Review IDs, condition order and replication before choosing a design');
            match.zh='核对组别与配对设计';match.en='Review groups and pairing';
            const launchDiscovery=match.run;
            match.run=()=>{launchDiscovery();doc.defaultView.requestAnimationFrame(()=>{
              const design=byId('discovery-design'),level=byId('discovery-data_level');
              const input=[design,level,byId('discoveryData')].find(n=>n?.getClientRects().length);
              input?.focus();
            });};
          }
        }
        const sections=[];
        if(q||currentCategory==='common'&&(pins.size||recent.length)){
          for(const action of matches){
            if(sections.at(-1)?.id!==action.category)sections.push({id:action.category,items:[]});
            sections.at(-1).items.push(action);
          }
        }else for(const [id] of categories)sections.push({id,items:matches.filter(a=>a.category===id)});
        for(const {id,items}of sections){if(!items.length)continue;const [,zh,eng]=categories.find(c=>c[0]===id);const group=doc.createElement('section');group.className='command-category-results';const heading=doc.createElement('h3');heading.textContent=t(zh,eng);group.append(heading);
          for(const a of items){const b=button('',a,'command-'+a.id),name=doc.createElement('strong');name.textContent=en()?a.en:a.zh;b.setAttribute('aria-label',name.textContent);b.append(name);
            if(destination==='stat-annotation'&&a.id===destination&&/^p值(?:显示|保留|小数)/.test(term)&&!pinning){
              b.onclick=()=>{launch(a);const field=byId('annotationPFormat');field?.scrollIntoView({block:'center'});field?.focus();};
              a.hint=t('标准格式保留三位小数，极小值显示为 P < 0.001','Standard shows three decimal places and uses P < 0.001 for small values');
            }
            if(a.id==='fonts'&&destination==='fonts'&&!pinning){
              const match=term.match(/(?:字号|字体大小)(?:改成|设置为|调到|改为)?(\d+(?:\.\d+)?)(?:pt|磅)?$/);
              if(match&&+match[1]>=.1&&+match[1]<=1000){
                b.onclick=()=>{launch(a);const field=byId('fontSize');
                  if(field&&!field.disabled){field.focus();field.value=match[1];field.dispatchEvent(new doc.defaultView.Event('input',{bubbles:true}));}
                };
                name.textContent+=' · '+match[1]+' pt '+t('预览','preview');
              }
            }
            const tip=a.hint?a.hint:(a.id==='scale-bar'&&!context.image)?t('先选原图或放大图，再设置标定和尺长','Select a source image or inset to calibrate it.'):
              a.id==='match-image-width'?t('按住 Shift 选中两张或更多图片。仅改排版，可撤销。','Shift-click two or more images. Only the layout changes.'):
              a.id==='object-align'&&context.selectionCount<2?t('按住 Shift 再选一个对象，即可对齐','Shift-click a second object to align.'):
              a.id==='fonts'?t('调整所选文字或当前小图的字号','Change the size of the selection or panel text.'):
              a.id==='export'&&destination==='submission-profile'?t('按期刊和图件类型选择宽度，再预检','Choose the journal and figure type before checking.'):null;
            if(q&&tip&&!pinning){const detail=doc.createElement('small');detail.className='command-task-tip';detail.textContent=tip;b.append(detail);}
            b.classList.toggle('command-starred',pins.has(a.id));
            if(pinning){
              b.setAttribute('aria-pressed',String(pins.has(a.id)));b.classList.add('command-pin-mode');
              b.onclick=()=>{if(pins.has(a.id))pins.delete(a.id);else pins.add(a.id);
                try{localStorage.setItem(key,JSON.stringify([...pins]));}catch{host.say(t('当前环境无法保存偏好。','Preferences are unavailable.'));}
                paint();byId(b.id)?.focus();};
            }
            const shortcut={ 'history-undo':'Ctrl Z','history-redo':'Ctrl Y' }[a.id];if(shortcut){const hint=doc.createElement('kbd');hint.textContent=shortcut;b.append(hint);}group.append(b);}results.append(group);}
        if(!matches.length){
          const p=doc.createElement('p');p.textContent=t('未找到。也可以从当前任务直接开始。','No matches. Start from the current task.');results.append(p);
          const ids=context.image?['scale-bar','inset','rectify']:context.chart?['data-table','stat-annotation','figure-workbook']:['discovery','images','layout'];
          for(const id of [...ids,'usage-guide']){const a=catalog.find(v=>v.id===id);if(a){const b=button(en()?a.en:a.zh,a,'suggest-'+id);results.append(b);}}
        }
      };
      for(const [id,zh,eng]of [['common','常用','Common'],...categories]){const b=doc.createElement('button');b.type='button';b.dataset.category=id;b.textContent=t(zh,eng);b.onclick=()=>{currentCategory=id;input.value='';paint();};categoryBar.append(b);}
      input.oninput=paint;input.onkeydown=event=>{if(event.isComposing||event.keyCode===229)return;if(event.key==='ArrowDown'){event.preventDefault();results.querySelector('button')?.focus();}else if(event.key==='Enter'){event.preventDefault();results.querySelector('button')?.click();}};
      results.addEventListener('keydown',event=>{const buttons=[...results.querySelectorAll('button')],i=buttons.indexOf(doc.activeElement);if(['ArrowDown','ArrowUp'].includes(event.key)){event.preventDefault();buttons[(i+(event.key==='ArrowDown'?1:buttons.length-1))%buttons.length]?.focus();}});
      commands.append(header,input,categoryBar,results);paint();commands.showModal();input.focus();
    }
    function openImages(focus){
      if(workbench&&!focus){workbench.openCategory('image');return;}
      images.replaceChildren();const h=doc.createElement('h2');h.textContent=t('图片工具','Image tools');images.append(h,button(t('返回编辑器','Back to editor'),()=>images.close()));
      const sources=host.images(),intro=doc.createElement('p');intro.textContent=t(`当前有 ${sources.length} 张可识别图片。所有工具在本机运行；只有点击“开始检查”才扫描。`,`There are ${sources.length} identifiable images. Tools run locally; screening starts only when you click Start.`);images.append(intro);
      const label=doc.createElement('label');label.textContent=t('目标图片（校正、颜色、局部放大与比例尺）','Target image (perspective, display, inset and scale bar)');const select=doc.createElement('select');select.id='imageToolTarget';const empty=doc.createElement('option');empty.value='';empty.textContent=t('请选择图片','Choose an image');select.append(empty);sources.forEach((source,i)=>{const o=doc.createElement('option');o.value=i;o.textContent=source.label||source.name||t(`图片 ${i+1}`,`Image ${i+1}`);select.append(o);});const current=host.selectedImage?.(),index=sources.findIndex(r=>current&&r.panelId===current.panelId&&r.variant===current.variant&&r.key===current.key);if(index>=0)select.value=index;else if(sources.length===1)select.value='0';label.append(select);images.append(label);
      const selectedAction=run=>()=>{if(select.value==='')throw Error(t('请先在上方选择一张图片。','Choose a target image above first.'));host.selectImage(sources[+select.value]);run();};
      const cards=doc.createElement('div');cards.className='image-tool-cards';
      const entries=[
        ['border',t('对象边框','Object borders'),t('独立装饰框；不改原图，不是 ROI。','Independent decorative frame; no source-pixel changes. Not an ROI.'),()=>host.borders(),false],
        ['duplicates',t('图片查重','Screen duplicates'),t('比较不同图片的像素或来源重叠；不检测同一图片内部复制，不判定学术不端。','Compare pixels or overlapping sources across images. No within-image copy detection or misconduct verdict.'),()=>host.duplicates('all'),sources.length<2],
        ['rectify',t('一键矫正与微调','Auto straighten & refine'),t('自动识别边界、标尺拉正或四角微调，先在画布预览。保留原图，不生成内容。','Use automatic outlines, a ruler or four-corner refinement, then preview on canvas. The original is retained; no content is generated.'),selectedAction(()=>host.rectify?.()),!sources.length],
        ['color',t('图片颜色与显示 → 匹配参考图','Image display → Match reference'),t('单图手动显示／明场参考色；荧光保留共同显示参数，不用于替代信号定量。','Manual display / brightfield reference colour. Fluorescence uses shared display parameters, not signal normalization.'),selectedAction(()=>host.color()),!sources.length],
        ['links',t('关联总览与放大图','Link overview and detail'),t('仅尝试同源或重叠视野；预览原图坐标，无法定位时不猜框。','For shared or overlapping fields only. Review source coordinates; no guessed ROI after failure.'),()=>host.links(),sources.length<2],
        ['calibrate',t('两点标定（任意角度）','Two-point calibration (any angle)'),t('在原图拖出已知距离，再输入真实长度与单位。','Drag a known distance on the source, then enter its actual length and unit.'),selectedAction(()=>host.guideCalibration?.()),!sources.length],
        ['inset',t('绘制局部放大／比例尺','Create inset / scale bar'),t('在当前图内选 ROI。物理比例尺需要真实采集标定。','Select an ROI in the image. Physical scale bars require acquisition calibration.'),selectedAction(()=>host.inset()),!sources.length]
      ];
      for(const [id,title,description,run,unavailable]of entries.filter(row=>!workbench||!focus||row[0]===focus)){const card=doc.createElement('article'),b=doc.createElement('button');b.type='button';b.id='imageTool-'+id;b.textContent=title;b.onclick=()=>{if(unavailable){const note=card.querySelector('[role="status"]');note.textContent=id==='duplicates'||id==='links'?t('请先导入至少两张独立图片；查重也可从原入口添加本机文件或体验示例。','Import at least two images first. Duplicate screening also accepts local files or its built-in example.'):t('请先导入图片。','Import an image first.');if(id==='duplicates')launch(()=>host.duplicates('files'));return;}if(['rectify','color','inset','calibrate'].includes(id)&&select.value===''){const note=card.querySelector('[role="status"]');note.textContent=t('请先选择目标图片。','Choose a target image first.');select.focus();return;}launch(run);};const p=doc.createElement('p');p.textContent=description;const status=doc.createElement('p');status.setAttribute('role','status');card.append(b,p,status);cards.append(card);}images.append(cards);
      const disclosure=doc.createElement('details');disclosure.open=false;const summary=doc.createElement('summary');summary.textContent=t('检查状态与限制','Screening state and limits');const status=host.duplicateStatus?.(),note=doc.createElement('p');const states={idle:t('未启动','Not started'),running:t('检查中','Running'),review:t('需人工复核','Needs review'),complete:t('已完成','Complete'),unavailable:t('不能检查','Unavailable')};note.textContent=(states[status?.state]||states.idle)+' · '+t('未检查不等于通过；压平组图计一张图。','Not checked does not mean passed. A flattened montage counts as one image.');disclosure.append(summary,note);images.append(disclosure);images.showModal();if(focus)doc.getElementById('imageTool-'+focus)?.focus();
    }
    function refresh(){
      hierarchy?.refresh();
      if(guidedTask&&coachLanguage!==host.language())paintCoach();
      workbench?.refresh();
      if(journey&&journey.owner!==host.journeyOwner?.()){journey=null;paintJourney();}
      else if(journey&&journeyLanguage!==host.language())paintJourney();
      helpTitle.textContent=t('向导','Guide');helpGuide.textContent=startGuide.textContent=t('使用向导','Usage guide');
      const skipStart=doc.getElementById('dismissProjectStart');
      if(skipStart)skipStart.textContent=t('空白编辑','Blank canvas');
      if(support){feedbackButton.textContent=t('使用反馈','Send feedback');metricsButton.textContent=t('下载统计（扣除验收）','Downloads excluding QA');}
      for(const a of actions.slice(0,5)){let b=nav.querySelector('[data-workflow="'+a.id+'"]');if(!b){b=button('',a);b.dataset.workflow=a.id;nav.append(b);}b.textContent=en()?a.en:a.zh;}
      searchButton.textContent=t('功能检索 · Ctrl K','Find function · Ctrl K');searchButton.title=searchButton.textContent;searchButton.onclick=openCommands;group.replaceChildren();
      for(const [id,zh,eng]of [['openObjectBorder','对象边框','Object borders'],['openImageTools','图片工具','Image tools']]){const b=doc.getElementById(id);if(b)b.textContent=t(zh,eng);}
      const count=doc.querySelectorAll('#artboard svg image[data-key]').length;hint.hidden=count<2;hint.textContent=t('已导入多张图片 · 可手动查重','Multiple images · Screen duplicates');hint.title=t('点击后先确认检查范围，不会自动扫描。','Review the scope before starting; no automatic scan.');nav.append(hint);
      const context=host.context?.()||{},preferred=colorAction(context.color);
      workbench?.selection?.(context);
      primaryColor.hidden=!preferred;
      if(preferred){
        primaryColor.textContent=t(preferred.zh,preferred.en);
        primaryColor.title=context.color==='raster'?t('位图整体显示调整。逐个图元换色请导入源 SVG 或原始数据。','Adjust raster display. Import the source SVG or data to recolour individual elements.'):primaryColor.textContent;
        primaryColor.onclick=()=>launch(preferred.run);
      }
      if(context.selected){group.append(button(t('边框','Borders'),()=>host.borders(),'quickObjectBorder'));if(context.image){if(host.rectify)group.append(button(t('透视校正','Perspective'),()=>host.rectify(),'quickImageRectify'));group.append(button(t('颜色与显示','Image display'),()=>host.color(),'quickImageDisplay'));if(!workbench)group.append(button(t('图片查重','Duplicates'),()=>host.duplicates('selected'),'quickImageDuplicates'),button(t('关联放大图','Link detail'),()=>host.links(),'quickImageLinks'));}}
    }
    doc.addEventListener('keydown',event=>{if(!event.defaultPrevented&&!event.isComposing&&event.keyCode!==229&&(event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k'&&!doc.querySelector('dialog[open]')){event.preventDefault();openCommands();}});
    const drawers=host.drawerWorkspace||(typeof StudioDrawerWorkspace!=='undefined'?StudioDrawerWorkspace:null);
    if(hierarchy&&drawers)workbench=drawers.create({document:doc,language:host.language,hierarchy,actions,categories,legacyNavigation:nav,launch,savePicture:host.savePicture,drawInset:host.inset,imageArrangement:host.imageArrangement,syncPane:host.syncPane,captureViewAnchor:host.captureViewAnchor,restoreViewAnchor:host.restoreViewAnchor,onGuide:openGuide});
    refresh();return {refresh,openImages,openCommands,openGuide,journeyEvent,guidingImport,actions,nav,workbench};
  }
  return {create,workspaceHierarchy};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=StudioExperienceTools;
