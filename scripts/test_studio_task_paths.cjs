// Starter, search vocabulary and first-screen targets on public synthetic fixtures.
'use strict';
const {chromium}=require('playwright'),H=require('./test_studio_carbon_helpers.cjs');
const {path,assert}=H,demo=require('../demo/first-figure/first-figure.json');
const file=require('url').pathToFileURL(path.resolve(process.argv[2])).href;
const sizes=[[1280,720],[1366,768],[1440,900],[1920,1080]];
(async()=>{
  const browser=await chromium.launch({headless:true,channel:process.env.STUDIO_TIFF_BROWSER||'chrome'});
  const {page:p,errors,remote}=await H.browserPage(browser,{viewport:{width:1280,height:720},locale:'zh-CN'});
  const $=selector=>p.locator(selector).first(),action=id=>$('[data-selection-action="'+id+'"]');
  const settle=()=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
  const hit=async selector=>{
    await $(selector).waitFor({state:'visible'});
    const rect=await $(selector).evaluate(n=>{
      const r=n.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
      return [n.contains(document.elementFromPoint(x,y)),Math.floor(x),Math.floor(y)];
    });
    assert(rect[0],selector+' must be usable on arrival at '+JSON.stringify(p.viewportSize())+' '+rect);
  };
  const matrix=async selector=>{
    for(const [width,height] of sizes){await p.setViewportSize({width,height});await settle();await hit(selector);}
    await p.setViewportSize({width:1280,height:720});await settle();
  };
  const queries=async groups=>{
    await p.keyboard.press('Control+k');await $('#commandQuery').waitFor();
    const wrong=await p.evaluate(groups=>{
      const input=document.querySelector('#commandQuery'),wrong=[];
      for(const [expected,tokens] of Object.entries(groups))for(const text of tokens.split('|')){
        input.value=text;input.dispatchEvent(new Event('input',{bubbles:true}));
        const actual=document.querySelector('#commandDialog button[id^="command-"]')?.id;
        if(!expected.split('/').some(id=>actual==='command-'+id))wrong.push([text,expected,actual]);
      }
      return wrong;
    },groups);
    assert.deepEqual(wrong,[],'unexpected top search result '+JSON.stringify(wrong));
    await $('#commandQuery').fill('zzz-does-not-match');
    assert.deepEqual(await p.locator('#commandDialog button[id^="command-"]').evaluateAll(nodes=>nodes.map(n=>n.id)),[],'unexpected partial keyword match');
    await $('#suggest-usage-guide').waitFor();
    await $('#commandQuery').fill('');await p.keyboard.press('Escape');await $('#commandDialog').waitFor({state:'hidden'});
  };
  try{
    p.setDefaultTimeout(15000);
    await p.goto(file,{timeout:60000});await p.waitForFunction(()=>!document.body.inert);
    await $('#language').selectOption('zh-CN');
    for(const [width,height]of [[910,512],[1280,720]]){
      await p.setViewportSize({width,height});await settle();
      for(const id of ['startDiscovery','startImportImage','startOpenProject','startFluorescence','startBlot','startExample','dismissProjectStart'])await hit('#'+id);
    }
    await $('#startExample').click();await action('data-table').waitFor();await settle();
    await hit('[data-selection-action="data-table"]');
    assert(await $('#drawerTaskbar').evaluate(n=>n.closest('header')?.getBoundingClientRect().height<70));
    await H.newProject(p,'Paper setup');await $('#startRecent').waitFor();
    await $('#startRecent').click();await action('data-table').waitFor();
    await H.newProject(p,'Image setup');await $('#startImportImage').waitFor();
    await $('#startImportImage').click();await $('#imageFile').setInputFiles(path.join(H.ROOT,'scripts/fixtures/feedback-five-image.png'));
    await action('scale-bar').waitFor();await hit('[data-selection-action="scale-bar"]');
    assert.equal(await $('#scope').inputValue(),'element');assert.equal(await p.locator('#importContentDialog[open]').count(),0);
    await queries({'scale-bar':'加标尺|加个比例尺|加比例尺|标尺|比例尺|请帮我加个标尺|给放大图加比例尺|比例尺在哪|添加标尺|add a scale bar',inset:'图片放大|局部放大|放大框',
      'scale-bar/calibrate':'标定',annotations:'加箭头|画箭头|加文字',rectify:'切图|拉直比例尺',layout:'拼图|两列等宽|三列排版',
      'match-image-width':'同宽|等宽|两张图一样宽|帮我把两张图调成一样宽|same width|equal image widths|match widths'});
    await action('scale-bar').click();await $('.studio-tool-bank[data-tool="scale-bar"]').waitFor();
    await $('#drawerBack').click();await settle();
    const imported=await H.save(p);
    await $('#artboard image[data-key]').dblclick();await $('#imageRectifyDialog:not([hidden])').waitFor();
    assert.deepEqual((await H.save(p)).state,imported.state,'opening crop must not modify the photo');
    await H.loadProject(p,demo);await action('data-table').waitFor();
    const before=await H.save(p);
    await queries({'stat-annotation':'加星号|标显著性|显著性|P值|加 P 值|隐藏显著性|去掉星号','figure-workbook':'导出源数据|导出Excel|源数据|投稿材料|源表|导出 Excel',
      'data-table':'改数据|换成新表|换数据',fonts:'统一字体|调字号|改字号|把字调大一点|字太小|字体小一点|larger text',caption:'图注',marks:'误差线|加误差棒',axes:'改坐标轴|去掉网格线',
      'context-color/palette':'换颜色|改颜色|换配色','save-picture':'保存为图片','chart-variants':'改成柱状图|柱状图',layout:'调整间距',
      'legend-style':'图例',relations:'多图联动','save-tiff':'导出TIF|导出TIFF|保存tiff','paper-figures':'补充材料',research:'分析单位',
      'panel-picture':'只导出这张图|单独导出小图|仅保存当前图|导出面板A',
      'object-align':'让它们对齐|左对齐|均匀分布','export':'我要投Nature|改成双栏|设置单栏',
      'vision':'颜色分不清|色盲','statistics':'P值怎么算|统计方法'});
    await action('data-table').click();
    await matrix('#editableData input[data-row="1"][data-column="1"]');
    await $('#exportMenu summary').click();await settle();
    for(const id of ['deliverPicture','deliverSettings','deliverSource','deliverShare'])await hit('#'+id);
    await $('#deliverPicture').click();await $('#imageExportDialog[open]').waitFor();
    assert.equal(await $('#imageExportFormat').inputValue(),'png');await $('#closeImageExport').click();
    await $('#deliverSource').click();await matrix('#researchWorkbook');
    await p.keyboard.press('Escape');await $('#researchWorkbook').waitFor({state:'hidden'});
    const after=await H.save(p);assert.deepEqual(after.state,before.state);assert.deepEqual(after.history,before.history);
    assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);
    console.log('Task paths passed. Start screen, raster, search, reopened chart, table, workbook and export.');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
