'use strict';
// Exercise the rendered editor and the public project file, never editor internals.
const {chromium}=require('playwright');
const H=require('./test_studio_carbon_helpers.cjs');
const {assert,fs,path}=H;
const {pathToFileURL}=require('url');
const demo=require('../demo/first-figure/first-figure.json');
const url=process.argv[2].startsWith('http')?process.argv[2]:pathToFileURL(path.resolve(process.argv[2])).href;
(async()=>{
  const browser=await chromium.launch(process.env.STUDIO_TIFF_BROWSER==='chromium'?{headless:true}:{channel:'chrome',headless:true});
  const {page:p,context,errors,remote}=await H.browserPage(browser,{viewport:{width:1280,height:720}});
  const start=async page=>{
    page.setDefaultTimeout(18000);
    await page.goto(url);
    await page.waitForFunction(()=>!document.body.inert&&!!document.querySelector('#projectMenu summary'));
    await page.locator('#language').selectOption('zh-CN');await H.dismiss(page);
  };
  const paste=(page,value)=>page.locator('#viewport').evaluate((el,v)=>{
    document.activeElement.blur();
    const clipboardData=new DataTransfer();clipboardData.setData('text/plain',v);
    el.dispatchEvent(new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData}));
  },value);
  const search=async word=>{await p.keyboard.press('Control+k');await p.locator('#commandQuery').fill(word);};
  const phase=(page,name)=>page.locator('#autosaveStatus[data-phase="'+name+'"]').waitFor({state:'attached'});
  try{
    await start(p);
    await H.loadProject(p,demo);await phase(p,'saved');
    const q=p.locator('#commandQuery'),first=p.locator('#commandDialog .command-results button').first();
    await search('比例尺');
    for(const [word,expected]of Object.entries({'加比例尺':'物理比例尺','scale bar':'物理比例尺','整图格式刷':'整图格式刷','自动检查':'图形质检','对齐':'对象对齐','从文件刷新':'从文件刷新','更新 Excel':'从文件刷新','多图联动':'多图联动','换图':'替换当前小图','返回上一步':'撤销','快捷键':'快捷键','图注':'图注','灰度预览':'灰度','同一倍率':'物理比例尺','导入 Excel':'数据与智能选图','批量导出':'论文图集'})){
      await q.fill(word);assert.ok((await first.innerText()).includes(expected),word+' → '+await first.innerText());
    }
    for(const [word,command]of [
      ['换图','swap-image'],['请帮我换图！','swap-image'],['更换图片','swap-image'],['replace image','swap-image'],
      ['换图型','chart-variants'],['换图表类型','chart-variants'],['用同一份数据换图','chart-variants'],
      ['换成箱型图','chart-variants'],['change chart type','chart-variants']
    ]){
      await q.fill(word);assert.equal(await first.getAttribute('id'),'command-'+command,word);
    }
    await q.fill('整图格式刷');await p.locator('#editCommandPins').click();await first.click();await p.keyboard.press('Escape');
    await search('');assert.match(await first.innerText(),/整图格式刷/);
    await q.fill('小图来源');await q.press('Enter');
    await p.locator('#panelHandoffDialog').waitFor();assert.match(await p.locator('#panelHandoffDialog').innerText(),/demo-observations.csv/);
    await p.locator('#panelHandoffDialog section button').first().click();await p.keyboard.press('Escape');
    await search('图注');await q.press('Enter');await p.locator('#figureCaption[open]').waitFor();
    await p.keyboard.press('Escape');await p.evaluate(()=>{if(!document.getElementById('qualityWorkspace').hidden)document.getElementById('openQualityWorkspace').click();});
    console.log('PASS task search, pins, editability and captions');
    const original=await H.save(p);
    await search('换图');
    const [picker]=await Promise.all([p.waitForEvent('filechooser'),q.press('Enter')]);
    assert.equal(await picker.element().getAttribute('id'),'imageFile');
    await picker.setFiles({name:'replacement.svg',mimeType:'image/svg+xml',
      buffer:Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><text x="18" y="60">Replacement panel</text></svg>')});
    await p.locator('#artboard').getByText('Replacement panel',{exact:true}).first().waitFor();
    assert.equal((await H.save(p)).state.order.length,original.state.order.length);
    await p.locator('#undo').click();
    await p.locator('#artboard').getByText('Replacement panel',{exact:true}).first().waitFor({state:'hidden'});
    const restored=await H.save(p);
    assert.deepEqual(restored.state,original.state);
    assert.deepEqual(restored.project.panels[0].table,original.project.panels[0].table);
    assert.deepEqual(restored.project.panels[0].analysis,original.project.panels[0].analysis);
    console.log('PASS replace the selected panel from search and undo with original data and analysis');
    await H.newProject(p,'Conflict test');await phase(p,'saved');await paste(p,'Original');await phase(p,'saved');
    const b=await context.newPage();await start(b);await phase(b,'saved');
    await paste(b,'Other window');await phase(b,'saved');
    await paste(p,'Edited here');await phase(p,'conflict');
    for(const lang of ['en','zh-CN']){
      await p.locator('#language').selectOption(lang);await phase(p,'conflict');
      assert.ok(await p.locator('#saveConflict').isVisible());
      assert.doesNotMatch(await p.locator('#autosaveStatus').innerText(),/已自动保存|Saved locally/);
    }
    await p.locator('#saveConflict button').last().click();
    await p.locator('.revision-comparison[open]').waitFor();
    assert.equal(await p.locator('.revision-pair figure > svg').count(),2);
    await p.keyboard.press('Escape');
    const saving=p.waitForEvent('download');await p.locator('#saveConflictCopy').click();
    const copy=JSON.parse(fs.readFileSync(await (await saving).path(),'utf8'));
    assert.ok(JSON.stringify(copy.state).includes('Edited here'));
    const latest=await H.save(b);
    assert.notEqual(copy.project.id,latest.project.id);
    assert.ok(JSON.stringify(latest.state).includes('Other window'));
    assert.ok(!JSON.stringify(latest.state).includes('Edited here'));
    await H.loadProject(p,copy);await phase(p,'saved');
    assert.ok(!(await p.locator('#saveConflict').isVisible()));
    assert.ok((await p.locator('#artboard').textContent()).includes('Edited here'));
    assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);
    console.log('PASS two-window conflict, language switches, revision comparison, independent backup and recovery');
  }catch(e){console.error('Editor errors:',errors);throw e;}
  finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
