'use strict';
// Exercise the copy of the project shipped in the Windows distribution.
const {chromium} = require('playwright');
const H = require('../scripts/test_studio_carbon_helpers.cjs');
const {fs, assert} = H;

async function run() {
  const [url, file] = process.argv.slice(2);
  const original = JSON.parse(fs.readFileSync(file, 'utf8'));
  const source = original.project.panels[0];
  assert.equal(source.table.rows.length, 25);
  assert.equal(source.variants.length, 3);
  const browser = await chromium.launch();
  const test = await H.browserPage(browser);
  const page = test.page;
  try {
    await page.goto(H.localUrl(url));
    await H.loadProject(page, original, 'first-figure.json');
    const panel = page.locator('#artboard svg[data-panel="panel-0"]').first();
    const active = async () => Number(await panel.getAttribute('data-variant'));
    const views = new Set([await active()]);
    assert.equal(source.variants[await active()].name, 'estimation_graphic');
    await H.revealTool(page, 'candidates');
    const cards = page.locator('#candidates button.candidate');
    await cards.nth(2).waitFor();
    for (let i = 0; i < 3; i++) {
      await cards.nth(i).click();
      await page.mouse.move(0, 0);
      await page.waitForFunction(index => document.querySelectorAll('#candidates button.candidate')[index]?.classList.contains('active'), i);
      const saved = await H.save(page);
      const choice = saved.state.panels['panel-0'].variant;
      assert.equal(await active(), choice);
      assert.deepEqual(saved.project.panels[0].analysis, source.analysis);
      assert.deepEqual(saved.project.panels[0].table, source.table);
      views.add(choice);
    }
    assert.equal(views.size, 3);
    const edited = await H.save(page);
    const index = edited.state.panels['panel-0'].variant;
    await H.loadProject(page, edited, 'reopen.json');
    assert.equal(await active(), index);
    const restored = await H.save(page);
    assert.deepEqual(restored.state, edited.state);
    assert.deepEqual(restored.project.panels[0].analysis, source.analysis);
    assert.deepEqual(restored.project.panels[0].table, source.table);
    const svg = (await H.exportBytes(page, 'export')).toString('utf8');
    assert(svg.includes('<svg') && svg.includes('Control') && svg.includes('Treatment'));
    assert.deepEqual(test.errors, []);
    console.log(JSON.stringify({views:[...views], syntheticUnits:24, saveAndReopen:true, svgExport:true, analysisPreserved:true}));
  } finally {
    await browser.close();
  }
}
run().catch(error => {console.error(error); process.exitCode=1;});
