'use strict';
const assert=require('node:assert/strict');
const dir='../skills/polish-sci-figures/assets/figure-studio/';
const quality=require(dir+'quality-workspace.js');
const paper=require(dir+'paper-tools.js');
const painter=require(dir+'style-preview.js').chartPainter;
function fixture(){
  return {output:{widthMm:85,heightMm:60,dpi:600},profile:{minTextPt:8,minLinePt:.25},
    issues:[{code:'linked-data'},{code:'small-text'}],summary:{issues:2},
    coverage:[{check:'A',status:'partial'},{check:'B',status:'unverifiable'},{check:'C',status:'measured'}]};
}
const revision={},single=quality.attachReview(fixture(),revision);
assert.deepEqual(single.review,{automatic:2,blocking:1,profile:0,manual:{total:2,pending:2,confirmed:0},file:'unchecked'});
single.manualReview[0].confirmed=true;
single.manualReview[0].note='Local note';
const report=quality.attachReview(fixture(),revision,{ok:true});
assert.deepEqual(report.review.manual,{total:2,pending:1,confirmed:1});
assert.equal(report.review.file,'verified');
assert.equal(JSON.parse(JSON.stringify(report)).manualReview[0].note,'Local note');
assert.equal(quality.attachReview(fixture(),{},{ok:false}).review.manual.pending,2);
assert.equal(quality.attachReview(fixture(),{},{ok:false}).review.file,'failed');
assert.equal(quality.reviewSummary(null,{ok:true}).automatic,null);
const custom=fixture();custom.output.widthMm=180;
assert.equal(quality.attachReview(custom,revision).review.manual.confirmed,0);
const base={order:['p1','p2','p3'],columns:2,gap:9,gapY:12,
  grid:{rows:2,manualTracks:true,widths:[200,160],heights:[150,150],places:{p1:{row:0,col:0,cs:1,rs:2},p2:{row:0,col:1,cs:1,rs:1},p3:{row:1,col:1,cs:1,rs:1}}},
  panels:{p1:{label:{x:5,y:7,text:'Private text'},scales:{a:100}},p2:{markPalette:{a:'red'}},p3:{dataLink:'private'}}};
const saved=paper.template(base,'My grid',['overview','inset','graph'],true);
assert(!/Private text|scales|private|markPalette|p1/.test(JSON.stringify(saved)));
const mini={order:['a','b'],columns:2,gap:2,panels:{a:{label:{x:9,y:2,text:'Own text'}},b:{}}};
const result=paper.layout(mini,saved,['a',null,'b']);
assert.deepEqual(result.grid.places,{a:base.grid.places.p1,b:base.grid.places.p3});
assert.deepEqual(result.grid.widths,[200,160]);
assert.equal(result.gapY,12);
assert.deepEqual(result.panels.a.label,{x:5,y:7,text:'Own text'});
assert.equal(mini.panels.a.label.x,9);
assert.throws(()=>paper.layout(mini,{...saved,cells:[saved.cells[0],saved.cells[0],saved.cells[2]]},['a',null,'b']));
assert.throws(()=>paper.layout(mini,{...saved,tracks:{widths:[NaN,160],heights:[150,150]}},['a',null,'b']));
const info={texts:new Map([['label',[{family:'Arial',pt:9,el:{textContent:'Private text'}}]]]),lines:new Map(),
  groups:new Map([['Treatment',{current:'#456abc',channels:['Private text']}]]),
  marks:{points:[{raw:'Private text'}],errors:[{lineWidth:2}]},panel:{markStyle:{pointScale:1.2,errorsVisible:false}}};
const recipe=painter.styleRecipe(info,['typography','groups','marks']);
assert(!/Private text|errorsVisible/.test(JSON.stringify(recipe)));
const restored=painter.recipeInfo(JSON.parse(JSON.stringify(recipe)),()=>true);
assert.equal(restored.groups.get('Treatment').current,'#456abc');
assert.equal(restored.texts.get('label')[0].pt,9);
assert.equal(restored.panel.markStyle.pointScale,1.2);
assert.equal(restored.panel.markStyle.errorWidth,2);
assert.deepEqual(painter.styleRecipe(info,['axes']),{axes:[]});
assert.equal(painter.recipeInfo({groups:[['A','url(x)']]},()=>true).groups.size,0);
console.log('PASS shared review counts, manual evidence, revision invalidation, saved slots and style-only recipes');
