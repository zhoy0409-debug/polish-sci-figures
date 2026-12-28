const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../skills/polish-sci-figures/assets/figure-studio/studio.js'),'utf8'),h=require('../skills/polish-sci-figures/assets/figure-studio/studio.js');
const range=(a,b)=>{const start=source.indexOf(a),end=source.indexOf(b,start+a.length);assert.ok(start>=0&&end>start,'Production section exists: '+a);return source.slice(start,end);};
const bounds={left:10,right:30,top:20,bottom:40};
let r=h.alignmentSnap(bounds,[{axis:'x',position:45},{axis:'y',position:65}],13,23,4);
assert.equal(r.dx,15);assert.equal(r.dy,25);assert.equal(r.guides.length,2);
r=h.alignmentSnap(bounds,[{axis:'x',position:44.5},{axis:'x',position:47,manual:true}],13,0,5);assert.equal(r.dx,17,'manual guide has priority');
r=h.alignmentSnap(bounds,[{axis:'x',position:44}],13,0,5,true);assert.equal(r.dx,13);assert.equal(r.guides.length,0,'Alt bypass is exact');
assert.equal(h.alignmentSnap(bounds,[{axis:'x',position:100}],3,4,5).dx,3);
{
 const moving={left:0,right:20,top:0,bottom:20},box=left=>({...moving,left,right:left+20});
 const targets=Object.assign([],{images:[box(10),box(90)]});
 const result=h.alignmentSnap(moving,targets,48,0,5);
 assert.equal(result.dx,50);assert.deepEqual(result.guides[0].segments,[[30,50],[70,90]]);
 assert.equal(h.alignmentSnap(moving,targets,173,0,5).dx,170);
 assert.equal(h.alignmentSnap(moving,targets,48,200,5).dx,48);
 assert.equal(h.alignmentSnap(moving,targets,48,0,5,true).dx,48);
 targets.push({axis:'x',position:47,manual:true});
 assert.equal(h.alignmentSnap(moving,targets,48,0,5).dx,47);
}
const many=Array.from({length:1200},(_,i)=>({id:'guide-'+i,axis:i%2?'x':'y',position:i*2}));assert.equal(h.validateAlignmentGuides(many).length,1200,'no arbitrary guide-count limit');
for(const bad of [[{id:'guide-1',axis:'z',position:0}],[{id:'guide-1',axis:'x',position:NaN}],[{id:'guide-1',axis:'x',position:-1}],[many[0],many[0]]])assert.throws(()=>h.validateAlignmentGuides(bad));
const buttons=Object.fromEntries(['addHorizontalGuide','addVerticalGuide','deleteAlignmentGuide','clearAlignmentGuides','alignmentGuideStatus'].map(id=>[id,{}]));let current={alignmentGuides:[]},commits=0,drawn=null;
const ctx={...h,imageLinks:null,copy:x=>JSON.parse(JSON.stringify(x)),state:()=>current,layout:()=>({width:400,height:300}),$:id=>buttons[id],T:x=>x,selectedAlignmentGuide:null,commit:next=>{current=next;commits++;return true;}};vm.createContext(ctx);require('./helpers/studio-object-group-fixture.cjs')(ctx);vm.runInContext(range('  function renderAlignmentGuideControls(', '  function namespace(')+range("  if($('addHorizontalGuide'))",'  setupQuickToolbar();'),ctx);
buttons.addHorizontalGuide.onclick();buttons.addVerticalGuide.onclick();assert.deepEqual(current.alignmentGuides.map(g=>[g.axis,g.position]),[['y',150],['x',200]]);assert.equal(commits,2);ctx.deleteAlignmentGuide();assert.equal(current.alignmentGuides.length,1);buttons.clearAlignmentGuides.onclick();assert.equal(current.alignmentGuides.length,0);
const history=new h.History({alignmentGuides:many});history.commit({alignmentGuides:[]});assert.equal(history.undo().alignmentGuides.length,1200);assert.equal(history.redo().alignmentGuides.length,0);
current={alignmentGuides:[{id:'guide-7',axis:'x',position:200}],panels:{},overlays:[]};commits=0;
const classList={add(){},remove(){},toggle(){}};const svg={classList,getBoundingClientRect:()=>({left:0,top:0,width:800,height:600}),setPointerCapture(){},querySelector:()=>null};
const animationFrames=new Map();let frameSerial=0;const flushFrames=()=>{const pending=[...animationFrames.values()];animationFrames.clear();pending.forEach(frame=>frame());};
Object.assign(ctx,{svg,l:{width:400,height:300},original:false,layoutMode:false,boxSelect:false,cancelQueuedZoom(){},chooseBehind:()=>false,beginOverlayPlacement:()=>false,window:{getSelection:()=>({removeAllRanges(){}})},drawAlignmentGuides:snapshot=>{drawn=JSON.parse(JSON.stringify(snapshot||current));},drawSelection(){},renderAlignmentGuideControls(){},selected:[],elementSelections:[],selectedAnnotations:[],selectedPanelLabel:null,labelDrag:null,overlayDrag:null,elementDrag:null,guideDrag:null,marquee:null,resizeDrag:null,panelDrag:null,dragging:null,suppressClick:false,snapLayer:{replaceChildren(){}},cancelSelectionGesture(){return false;},cancelAnimationFrame(){},selectionFrame:0,clearGhost(){},render(){},pending:null});
Object.assign(ctx,{requestAnimationFrame:frame=>{const token=++frameSerial;animationFrames.set(token,frame);return token;},cancelAnimationFrame:token=>animationFrames.delete(token),selectionResize:null});
vm.runInContext(range('    svg.onpointerdown=', '    svg.ondragstart='),ctx);
const target={closest:selector=>selector==='[data-alignment-guide]'?{dataset:{alignmentGuide:'guide-7'}}:null};const event=(x,extra={})=>({button:0,buttons:1,target,clientX:x,clientY:20,pointerId:1,preventDefault(){},...extra});
svg.onpointerdown(event(400));svg.onpointermove(event(430));assert.equal(current.alignmentGuides[0].position,200,'hover drag does not mutate saved state');assert.equal(drawn.alignmentGuides[0].position,200,'pointer events wait for a paint frame');assert.equal(animationFrames.size,1);flushFrames();assert.equal(drawn.alignmentGuides[0].position,215);assert.equal(commits,0);svg.onpointerup(event(430));assert.equal(current.alignmentGuides[0].position,215);assert.equal(commits,1,'pointerup commits once');
svg.onpointerdown(event(430));svg.onpointermove(event(500));svg.onpointercancel();flushFrames();assert.equal(current.alignmentGuides[0].position,215);assert.equal(commits,1,'cancel does not commit or allow a queued frame to return');
svg.onpointerdown(event(430));svg.onpointermove(event(450));svg.onlostpointercapture();assert.equal(commits,1,'lost capture cancels');
svg.onpointerdown(event(430));svg.onpointermove(event(460,{buttons:0}));assert.equal(commits,1,'button release outside cancels');
svg.onpointerdown(event(430));svg.onpointerup(event(430));assert.equal(commits,1,'selecting guide does not create history');
// Exercise the same native/overlay move functions with a mixed selection.
class Matrix{constructor(v=[1,0,0,1,0,0]){[this.a,this.b,this.c,this.d,this.e,this.f]=v;}inverse(){return new Matrix([1/this.a,0,0,1/this.d,-this.e/this.a,-this.f/this.d]);}transformPoint(p){return {x:this.a*p.x+this.c*p.y+this.e,y:this.b*p.x+this.d*p.y+this.f};}}
const native=(id,key)=>({id,vi:0,key,screen:{a:2,b:0,c:0,d:2,e:0,f:0},transform:'',el:{localName:'path',dataset:{key},getAttribute(name){return this[name]??null;},setAttribute(name,value){this[name]=value;},parentElement:{getScreenCTM:()=>new Matrix([2,0,0,2,0,0])}}});
current={alignmentGuides:[{id:'guide-1',axis:'x',position:45}],panels:{a:{edits:{0:{e900001:{'offset-x':'2'}}}},b:{edits:{}}},overlays:[{id:'annotation-1',x:.2,y:.2,w:.1,h:.1,locked:false}]};commits=0;
const items=[native('a','e900001'),native('b','e8123456'),native('b','e42')],groups=[{id:'a',vi:0,keys:['e900001']},{id:'b',vi:0,keys:['e8123456','e42']}];
svg.querySelectorAll=selector=>selector==='[data-panel]'?groups.map(group=>({dataset:{panel:group.id},querySelectorAll:()=>items.filter(item=>item.id===group.id).map(item=>item.el)})):[];
svg.contains=node=>items.some(item=>item.el===node);
Object.assign(ctx,{DOMMatrix:Matrix,paintSnapGuides:guides=>{ctx.painted=guides;},selectedNodes:()=>[],selectionGroups:()=>groups,selectionLayer:{setAttribute(name,value){this[name]=value;}},editsFor:(id,vi)=>current.panels[id].edits[vi]||{},setEdit:(state,id,vi,key,prop,value)=>{state.panels[id].edits[vi]||={};state.panels[id].edits[vi][key]||={};state.panels[id].edits[vi][key][prop]=value;},overlayNode:()=>({})});
vm.runInContext(range('function panelContentDelta(', 'function nudgeSelectionState(')+range('  function refreshInsetGraphics(', '  function overlayNode(')+range('    const snappedDelta=', '    const drawSelection=')+'\nglobalThis.captureSelectedDragItems=selectedDragItems;',ctx);
ctx.elementDrag={screen:{x:0,y:0},moved:false,nodes:items,overlayIds:['annotation-1'],alignment:{bounds:{left:10,right:30,top:20,bottom:40},targets:current.alignmentGuides.map(g=>({...g,manual:true}))},next:ctx.copy(current),base:current};
svg.onpointermove(event(26,{clientY:16}));assert.equal(animationFrames.size,1);assert.equal(commits,0);flushFrames();assert.equal(ctx.elementDrag.next.panels.a.edits[0].e900001['offset-x'],'17');assert.equal(ctx.elementDrag.next.panels.b.edits[0].e42['offset-x'],'15');assert.equal(ctx.elementDrag.next.panels.b.edits[0].e8123456['offset-y'],'8');assert.ok(Math.abs(ctx.elementDrag.next.overlays[0].x-.2375)<1e-10);for(const item of items)assert.equal(item.el.transform,'translate(15 8) ');assert.equal(ctx.painted[0].position,45);
svg.onpointerup(event(26,{clientY:16}));assert.equal(commits,1);assert.equal(current.panels.b.edits[0].e42['offset-x'],'15','native, generated statistics, matrix and overlay commit together');
const composite=range('  function composite(', '  let autosaveQueue=');assert.ok(!composite.includes('alignmentGuide')&&!composite.includes('editorSnap'),'reference and dynamic alignment guides never enter export composite');
const selected=ctx.captureSelectedDragItems(false);assert.deepEqual(JSON.parse(JSON.stringify(selected.map(item=>[item.id,item.key]))),[['a','e900001'],['b','e8123456'],['b','e42']],'the production selector includes native objects from every selected panel');assert.ok(selected.every(item=>item.screen===undefined),'ordinary clicks collect identity without reading geometry');
current.panels.b.lockedElements={0:['e42']};assert.deepEqual(JSON.parse(JSON.stringify(ctx.captureSelectedDragItems(true).map(item=>[item.id,item.key]))),[['a','e900001'],['b','e8123456']],'capture excludes locked members and supplies the same mixed-panel selection');assert.ok(ctx.captureSelectedDragItems(true).every(item=>item.screen&&item.el),'a movement capture supplies real native nodes and parent matrices');
const mark={dataset:{annotation:'annotation-1'},querySelector:()=>null},overlayTarget={closest:selector=>selector==='[data-annotation]'?mark:null};
Object.assign(ctx,{selectedAnnotations:['annotation-1'],selectionAfterMarquee:false,document:{querySelectorAll:()=>[]},renderOverlayProperties(){},canvasPoint:e=>({x:e.clientX/800,y:e.clientY/600})});
const beforeOverlay=JSON.stringify(current),beforeCommits=commits;svg.onpointerdown(event(40,{target:overlayTarget}));assert.deepEqual(JSON.parse(JSON.stringify(ctx.overlayDrag.nodes.map(item=>[item.id,item.key]))),[['a','e900001'],['b','e8123456']],'pointerdown on a selected annotation captures the selected native objects in both panels');assert.deepEqual(JSON.parse(JSON.stringify(ctx.overlayDrag.overlayIds)),['annotation-1']);assert.ok(ctx.overlayDrag.nodes.every(item=>item.screen===undefined),'pointerdown defers geometry until an actual movement');svg.onpointercancel();assert.equal(commits,beforeCommits);assert.equal(JSON.stringify(current),beforeOverlay,'cancelling mixed-selection capture leaves all saved artists untouched');
// During a free drag no other object needs measuring. Release Alt mid-drag
// and snapping must still use the bounds from the beginning of the gesture.
{
 let reads=0,scans=0;
 const moving={hasAttribute:()=>false},stationary={closest:()=>null};
 const fixture={
  svg:{getBoundingClientRect:()=>({left:0,top:0,width:400,height:300}),querySelectorAll:()=>{scans++;return [moving,stationary];}},
  l:{width:400,height:300,positions:[]},state:()=>({}),alignmentSnap:h.alignmentSnap,
  isVisibleObject:()=>true,paintSnapGuides(){},boundedObjectDelta:(_,value)=>value,
  objectScreenBox:node=>{
    reads++;
    return node===moving?{left:20,right:30,top:20,bottom:30}:{left:45,right:55,top:80,bottom:90};
  }
 };
 vm.createContext(fixture);
 vm.runInContext(range('    const alignmentContext=', '    const paintSnapGuides=')+
  range('    const snappedDelta=', '    const canvasElements=')+
  '\nglobalThis.measure=alignmentContext;globalThis.delta=snappedDelta;',fixture);
 const context=fixture.measure([moving],{deferObjects:true});
 const move=altKey=>fixture.delta(context,{x:0,y:0},{clientX:13,clientY:0,altKey},{}).dx;
 assert.equal(move(true),13);assert.equal(scans,0);assert.equal(reads,1);
 assert.equal(move(false),15);assert.equal(move(true),13);assert.equal(move(false),15);
 assert.equal(scans,1);assert.equal(reads,2);
}
console.log('Alignment guides: validation, unlimited count, add/remove/clear/undo, screen-scaled snapping, Alt bypass, real pointer drag/cancel, and export isolation passed');
