/* Synthetic chart roles only; planner has no write access to the live models. */
'use strict';
const assert=require('node:assert/strict'),{JSDOM}=require('jsdom');
const root='../skills/polish-sci-figures/assets/figure-studio/';
const painter=require(root+'style-preview.js').chartPainter,core=require(root+'studio.js'),categories=require(root+'group-spacing.js');
const clone=x=>JSON.parse(JSON.stringify(x)),page=new JSDOM('<!doctype html><body></body>');
const doc=page.window.document;
function graph({roles=['A','B'],colors=['#ff2255','#00bc86'],family='Arial',size=10,width=1}={}){
  const groups=roles.map((label,i)=>({label,tick:'t'+i,members:['t'+i,'p'+i]}));
  const meta=JSON.stringify({version:1,axes:[{axis:'a',groups}]});
  const div=doc.createElement('div');
  div.innerHTML='<svg><g id="a"><metadata id="studio-category-groups">'+meta+'</metadata>'+
    roles.map((label,i)=>'<g id="p'+i+'"><circle data-key="e'+i+'" fill="'+colors[i]+'"/></g><g id="t'+i+'"/>').join('')+
    '<text data-key="e5" font-family="'+family+'" font-size="'+size+'">log<tspan data-key="e6" font-size="'+size*.7+'" font-style="italic" baseline-shift="sub">2</tspan></text>'+
    '<text data-key="e7" data-stat-result="true">P = 0.01</text><line data-key="e8" stroke-width="'+width+'" stroke="#123456"/></g></svg>';
  return div.firstElementChild;
}
const graphs={s:graph({size:12,width:2}),t:graph({roles:['B','A'],colors:['#0033ad','#aa4466'],family:'Calibri'}),u:graph(),l:graph()};
const base={order:['s','t','u','l'],panels:Object.fromEntries(Object.keys(graphs).map(id=>[id,{variant:0,edits:{},statistics:{p:.01},geometry:{barWidth:.6,groupGap:1}}]))};
base.panels.s.markStyle={pointScale:1.35,errorWidth:2,errorsVisible:false,pointsVisible:false};
base.panels.t.markStyle={pointScale:1,errorsVisible:true};base.panels.t.errorDirection='positive';
base.panels.u.lockedElements={0:['e6','e8']};base.panels.l.locked=true;
const host={
  chart:id=>({panel:base.panels[id],svg:graphs[id],base:graphs[id],unit:1,marks:{points:[{}],errors:[{}]}}),
  objects:svg=>[...svg.querySelectorAll('[data-key]')],axes:svg=>[...svg.querySelectorAll('line')],
  size:n=>parseFloat(n.getAttribute('font-size')),factor:()=>1,valid:core.validValue,
  paint:(n,p)=>n.getAttribute(p)||'none',hex:v=>v.startsWith('#')?v:null,chromatic:()=>true,
  categories:categories.validateMetadata,visible:()=>true,blocked:id=>base.panels[id].locked?'locked':'',
  edit(next,id,vi,k,p,v){const a=next.panels[id].edits;(a[vi]||={});(a[vi][k]||={})[p]=v;},
  sync(){},read(id){return painter.read(this,id);}
};
const prior=clone(base),source=host.read('s'),all=['typography','axes','marks','groups'];
const planned=painter.plan(host,base,source,['t','u','s','l','t'],all),t=planned.next.panels.t;
assert.deepEqual(prior,base);assert.equal(planned.count,1);
for(const id of ['u','s','l'])assert.deepEqual(planned.next.panels[id],base.panels[id]);
assert.deepEqual(t.edits[0].e5,{'font-family':'Arial','font-size':'12'});
assert.deepEqual(t.edits[0].e6,{'font-family':'Arial','font-size':'8.4'});
assert(!t.edits[0].e7);assert.equal(t.edits[0].e8['stroke-width'],'2');
assert.equal(t.edits[0].e0.fill,'#00bc86');assert.equal(t.edits[0].e1.fill,'#ff2255');
assert.deepEqual(t.markStyle,{pointScale:1.35,errorsVisible:true,errorWidth:2});
assert.equal(t.errorDirection,'positive');assert.deepEqual(t.statistics,base.panels.t.statistics);assert.deepEqual(t.geometry,base.panels.t.geometry);
assert.deepEqual(painter.plan(host,base,source,['t'],['axes']).next.panels.t.edits,{0:{e8:{'stroke-width':'2'}}});
graphs.t=graph({roles:['C','D']});assert.equal(painter.plan(host,base,source,['t'],['groups']).count,0);
graphs.t=graph({roles:['A','C'],colors:['#bbb333','#ff2255']});
assert.equal(painter.plan(host,base,source,['t'],['groups']).count,0,'A must not merge into the colour for C');
console.log('PASS immutable chart transfer, reversed group labels, collision, locks, subscript scale, axes, protected p-values and CI direction.');
page.window.close();
