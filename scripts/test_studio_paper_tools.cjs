'use strict';
const assert=require('node:assert/strict');
const tools=require('../skills/polish-sci-figures/assets/figure-studio/paper-tools.js');
for(const spec of tools.catalog)for(let count=1;count<=24;count++){
  const {items,rows}=tools.slots(spec,count),seen=new Set();
  assert.equal(items.length,count);
  assert(rows<=24);
  for(const {place:{col,row,cs}}of items){
    assert(row>=0&&row<rows&&col>=0&&col+cs<=spec.cols);
    for(let i=col;i<col+cs;i++){const key=row+'-'+i;assert(!seen.has(key));seen.add(key);}
  }
}
const base={order:['a','b'],panels:{a:{edits:{},frameOffset:{x:10}},b:{scales:{}}}};
const next=tools.layout(base,tools.catalog[0],['b','a']);
assert.deepEqual(next.grid.places.b,{row:0,col:0,cs:2,rs:1});
assert.deepEqual(next.grid.places.a,{row:0,col:2,cs:1,rs:1});
assert.equal(base.panels.a.frameOffset.x,10);assert(!next.panels.a.frameOffset);
assert.throws(()=>tools.layout(base,tools.catalog[1],['b','b']));
assert.throws(()=>tools.slots({cols:2,roles:['one'],widths:[3]},2));
const plan=tools.parse('统一字体 Arial，字号 8 pt，Control 蓝色，Treatment 红色，误差棒加粗，比例尺右下角，保护 B 和 E');
assert.deepEqual(plan.unknown,[]);assert.deepEqual(plan.exclude,['B','E']);assert.equal(plan.font,'Arial');
assert.equal(plan.size,8);assert.equal(plan.corner,'br');assert(plan.thick);
assert.deepEqual(plan.colors,[['Control','#2563eb'],['Treatment','#dc2626']]);
assert.deepEqual(tools.parse('排成 2 行 3 列，间距 8 pt').grid,[2,3]);
assert.deepEqual(tools.parse('grid 2x3, gap 0, size 7, B 和 E 面板不要改变').exclude,['B','E']);
assert.deepEqual(tools.parse('scale bar top left, protect A and C').exclude,['A','C']);
for(const t of ['字号 8，字号 9','改变统计结果','删除图片','font Arial, 画个图','grid 0x4','gap 101','Control red, Control blue','font 1','fetch("https://example.org")'])assert(tools.parse(t).unknown.length,t);
const a={label:'Fig_1',colors:[['Control','#123456','A']],images:[['same','B'],['same','C']]};
const b={label:'Fig_S1',colors:[['Control','#223456','B']],images:[['same','D']]};
assert.deepEqual(tools.compare([a]),[]);assert.deepEqual(tools.compare([a,b]).map(v=>v.kind),['colour','image']);
const textStyle=tools.typography([{kind:'text',family:'Arial',sizePt:8},{kind:'text',family:'Arial',sizePt:8.001},{kind:'line',strokePt:.5}]);
assert.deepEqual(textStyle,{family:'Arial',sizePt:8,strokePt:null});
assert.equal(tools.typography([{kind:'text',sizePt:7},{kind:'text',sizePt:8}]).sizePt,null);
assert.deepEqual(tools.compare([{...a,typography:textStyle},{...b,typography:{family:'arial',sizePt:9}}]).filter(x=>x.kind==='style').map(x=>x.name),['sizePt']);
console.log('PASS templates, 192 layouts, batch commands and paper comparisons');
