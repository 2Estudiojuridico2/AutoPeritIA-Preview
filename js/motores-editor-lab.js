
const $=id=>document.getElementById(id);
const status=(id,msg)=>{const e=$(id);if(e)e.textContent=msg};
const loaded=new Set();
function activate(name){
  document.querySelectorAll('.panel').forEach(p=>p.classList.toggle('active',p.id==='panel-'+name));
  document.querySelectorAll('.tab').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.tab===name)));
  if(!loaded.has(name)){loaded.add(name);init[name]?.().catch(e=>{console.error(e);status(name+'Status','No se pudo iniciar: '+e.message)})}
}
document.querySelectorAll('[data-tab]').forEach(b=>b.addEventListener('click',()=>activate(b.dataset.tab)));
document.querySelectorAll('[data-open]').forEach(b=>b.addEventListener('click',()=>activate(b.dataset.open)));
const init={};


function inspector(hostId, engine){
  const host=$(hostId); if(!host)return null;
  const box=document.createElement('section');box.className='object-inspector';
  box.innerHTML='<div class="inspector-head"><strong>Propiedades del elemento</strong><span class="inspector-selection">Sin objeto seleccionado</span><label class="inspector-mode">Panel <select class="inspector-tab"><option value="format">Formato</option><option value="geometry">Geometría</option><option value="arrange">Organizar</option><option value="view">Vista</option></select></label></div><div class="inspector-grid"><label>Tipo<input data-prop="type" readonly value="—"></label><label>Posición X<input data-prop="x" type="number" step="0.1"></label><label>Posición Y<input data-prop="y" type="number" step="0.1"></label><label>Ancho<input data-prop="w" type="number" step="0.1"></label><label>Alto<input data-prop="h" type="number" step="0.1"></label><label>Rotación °<input data-prop="rotation" type="number" step="1"></label></div><div class="inspector-actions"><button type="button" class="inspector-apply">Aplicar cambios</button><span class="inspector-hint">Seleccioná una figura; modificá sus valores y aplicalos.</span></div>';
  host.insertAdjacentElement('afterend',box);
  const fields=Object.fromEntries([...box.querySelectorAll('[data-prop]')].map(e=>[e.dataset.prop,e]));
  let selected=null, adapter=null;
  function show(obj,api){
    selected=obj;adapter=api||null;
    if(!obj){box.querySelector('.inspector-selection').textContent='Sin objeto seleccionado';Object.entries(fields).forEach(([k,e])=>{if(k!=='type')e.value='';else e.value='—'});return}
    const d=adapter.read(obj);box.querySelector('.inspector-selection').textContent='Elemento seleccionado · '+d.type;
    Object.entries(d).forEach(([k,v])=>{if(fields[k])fields[k].value=Number.isFinite(Number(v))?Math.round(Number(v)*100)/100:(v??'')});
  }
  box.querySelector('.inspector-apply').onclick=()=>{if(!selected||!adapter)return;adapter.write(selected,{x:Number(fields.x.value),y:Number(fields.y.value),w:Number(fields.w.value),h:Number(fields.h.value),rotation:Number(fields.rotation.value)});adapter.refresh?.();show(selected,adapter)};
  box.querySelector('.inspector-tab').onchange=e=>{box.dataset.mode=e.target.value;box.querySelector('.inspector-hint').textContent=({format:'Formato: color, trazo y estilo se habilitan según el motor.',geometry:'Geometría: posición y dimensiones editables del objeto seleccionado.',arrange:'Organizar: posición, tamaño y orientación.',view:'Vista: el panel conserva la selección al cambiar de herramienta.'})[e.target.value]};
  return {show,box};
}

function download(name,data,type='application/json'){const blob=new Blob([data],{type});const u=URL.createObjectURL(blob);const a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1500)}
function roadSceneFabric(F,canvas){
  const {Rect,Line,Text,Group,Path}=F;
  canvas.clear();canvas.backgroundColor='#f7f9fb';
  canvas.add(new Rect({left:0,top:180,width:1200,height:170,fill:'#d8dde1',stroke:'#8d9aa4',strokeWidth:2,selectable:false,evented:false}));
  canvas.add(new Rect({left:500,top:0,width:190,height:520,fill:'#d8dde1',stroke:'#8d9aa4',strokeWidth:2,selectable:false,evented:false}));
  for(let x=20;x<1200;x+=42)canvas.add(new Line([x,264,x+22,264],{stroke:'#fff',strokeWidth:3,selectable:false,evented:false}));
  for(let y=12;y<520;y+=42)canvas.add(new Line([595,y,595,y+22],{stroke:'#fff',strokeWidth:3,selectable:false,evented:false}));
  canvas.add(new Text('ESCENARIO DE PRUEBA · INTERSECCIÓN',{left:18,top:15,fontSize:17,fill:'#23384b',selectable:false,evented:false}));
  const car=(x,y,color,label)=>new Group([new Rect({left:0,top:0,width:92,height:42,rx:8,ry:8,fill:color,stroke:'#203447',strokeWidth:2}),new Rect({left:18,top:6,width:48,height:30,rx:5,ry:5,fill:'#dcecf4',stroke:'#41677e'}),new Text(label,{left:7,top:46,fontSize:11,fill:'#203447'})],{left:x,top:y,originX:'center',originY:'center',hasControls:true});
  canvas.add(car(330,225,'#397da7','Vehículo A'));canvas.add(car(760,310,'#bd704d','Vehículo B'));
  canvas.add(new Path('M 150 390 C 240 360 300 430 405 395',{left:0,top:0,fill:'',stroke:'#c33d35',strokeWidth:4,strokeDashArray:[10,6]}));
  canvas.renderAll();
}
init.fabric=async()=>{
  const F=await import('https://esm.sh/fabric@6.7.1');const canvas=new F.Canvas('fabricCanvas',{selection:true,preserveObjectStacking:true});
  roadSceneFabric(F,canvas);const insp=inspector('fabricCanvas','fabric');const fabApi={read:o=>({type:o.type||'Objeto',x:o.left||0,y:o.top||0,w:o.getScaledWidth(),h:o.getScaledHeight(),rotation:o.angle||0}),write:(o,v)=>{o.set({left:v.x,top:v.y,angle:v.rotation,scaleX:v.w/(o.width||1),scaleY:v.h/(o.height||1)});},refresh:()=>canvas.requestRenderAll()};canvas.on('selection:created',e=>insp.show(e.selected?.[0]||canvas.getActiveObject(),fabApi));canvas.on('selection:updated',e=>insp.show(e.selected?.[0]||canvas.getActiveObject(),fabApi));canvas.on('selection:cleared',()=>insp.show(null));status('fabricStatus','Fabric.js 6.7.1 listo. Selección, arrastre, rotación y transformación activas.');
  $('fabAddCar').onclick=()=>{const g=new F.Group([new F.Rect({left:0,top:0,width:92,height:42,rx:8,ry:8,fill:'#4d9c76',stroke:'#173b2b',strokeWidth:2}),new F.Rect({left:18,top:6,width:48,height:30,rx:5,ry:5,fill:'#dcecf4'})],{left:400,top:100,originX:'center',originY:'center'});canvas.add(g);canvas.setActiveObject(g);canvas.requestRenderAll()};
  $('fabAddLine').onclick=()=>{const o=new F.Line([160,100,330,145],{stroke:'#e44b40',strokeWidth:4,perPixelTargetFind:true});canvas.add(o);canvas.setActiveObject(o);canvas.requestRenderAll()};
  $('fabAddCurve').onclick=()=>{const o=new F.Path('M 0 70 C 60 -40 160 150 230 20',{left:350,top:90,fill:'',stroke:'#8b50b5',strokeWidth:4});canvas.add(o);canvas.setActiveObject(o);canvas.requestRenderAll()};
  $('fabGroup').onclick=()=>{const a=canvas.getActiveObjects();if(a.length>1){const g=F.util.groupSVGElements(a);canvas.discardActiveObject();canvas.add(g);canvas.setActiveObject(g);canvas.requestRenderAll()}};
  $('fabDelete').onclick=()=>{canvas.getActiveObjects().forEach(o=>canvas.remove(o));canvas.discardActiveObject();canvas.requestRenderAll()};
  $('fabUndo').onclick=()=>status('fabricStatus','Fabric.js no incluye historial automático en este ejemplo; requiere implementar Command/History en la aplicación.');
  $('fabReset').onclick=()=>roadSceneFabric(F,canvas);
  $('fabSave').onclick=()=>download('prueba-fabric.json',JSON.stringify(canvas.toJSON(),null,2));
  $('fabLoad').onclick=()=>$('fabFile').click();$('fabFile').onchange=async e=>{const file=e.target.files[0];if(file){await canvas.loadFromJSON(await file.text());canvas.requestRenderAll();status('fabricStatus','Dibujo JSON recuperado.');e.target.value=''}};
  $('fabSvg').onclick=()=>download('prueba-fabric.svg',canvas.toSVG(),'image/svg+xml');
};

init.paper=async()=>{
  await new Promise((resolve,reject)=>{if(window.paper)return resolve();const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/paper@0.12.18/dist/paper-full.min.js';s.onload=resolve;s.onerror=()=>reject(new Error('No se pudo cargar Paper.js'));document.head.append(s)});
  const p=window.paper,c=$('paperCanvas');p.setup(c);const project=p.project;let selected=null,showHandles=false,drawing=null,dragging=null,editSegment=null,editKind=null;
  const drawBase=()=>{project.clear();new p.Path.Rectangle({point:[0,180],size:[1200,170],fillColor:'#d8dde1',strokeColor:'#8d9aa4',strokeWidth:2});new p.Path.Rectangle({point:[500,0],size:[190,520],fillColor:'#d8dde1',strokeColor:'#8d9aa4',strokeWidth:2});for(let x=20;x<1200;x+=42)new p.Path.Line({from:[x,264],to:[x+22,264],strokeColor:'white',strokeWidth:3});for(let y=12;y<520;y+=42)new p.Path.Line({from:[595,y],to:[595,y+22],strokeColor:'white',strokeWidth:3});new p.PointText({point:[18,28],content:'ESCENARIO DE PRUEBA · INTERSECCIÓN',fillColor:'#23384b',fontSize:17});const a=new p.Path.RoundRectangle({rectangle:new p.Rectangle(285,205,92,42),radius:8,fillColor:'#397da7',strokeColor:'#203447',strokeWidth:2});a.data={label:'Vehículo A'};const b=new p.Path.RoundRectangle({rectangle:new p.Rectangle(715,290,92,42),radius:8,fillColor:'#bd704d',strokeColor:'#203447',strokeWidth:2});b.data={label:'Vehículo B'};const skid=new p.Path({segments:[[150,390],[240,360],[300,430],[405,395]],strokeColor:'#c33d35',strokeWidth:4,dashArray:[10,6],strokeCap:'round'});skid.smooth({type:'catmull-rom',factor:0.5});skid.data={label:'Huellas'};p.view.update()};
  drawBase();const insp=inspector('paperCanvas','paper');const paperApi={read:o=>({type:o.data?.label||o.className,x:o.bounds.x,y:o.bounds.y,w:o.bounds.width,h:o.bounds.height,rotation:o.rotation||0}),write:(o,v)=>{o.position=new p.Point(v.x+v.w/2,v.y+v.h/2);o.bounds=new p.Rectangle(v.x,v.y,v.w,v.h);o.rotation=v.rotation},refresh:()=>p.view.update()};status('paperStatus','Paper.js 0.12.18 listo. Arrastrá sobre el plano para dibujar; mové los objetos existentes.');
  const tool=new p.Tool();tool.onMouseDown=e=>{const hit=project.hitTest(e.point,{segments:true,stroke:true,fill:true,tolerance:9});if(hit&&hit.item&&hit.item.data?.label!=='base'){selected=hit.item;insp.show(selected,paperApi);dragging=selected;if(showHandles&&hit.segment&&['segment','handle-in','handle-out'].includes(hit.type)){editSegment=hit.segment;editKind=hit.type;dragging=null}else{editSegment=null;editKind=null}status('paperStatus','Seleccionado: '+(selected.data?.label||selected.className)+(editSegment?' · punto de control':' · objeto'));if(showHandles&&selected.segments)selected.selected=true}else{insp.show(null);drawing=new p.Path({strokeColor:'#176b9b',strokeWidth:3,strokeCap:'round',strokeJoin:'round'});drawing.add(e.point);selected=drawing;dragging=null}};
  tool.onMouseDrag=e=>{if(drawing)drawing.add(e.point);else if(editSegment){if(editKind==='segment')editSegment.point=editSegment.point.add(e.delta);else if(editKind==='handle-in')editSegment.handleIn=editSegment.handleIn.add(e.delta);else if(editKind==='handle-out')editSegment.handleOut=editSegment.handleOut.add(e.delta)}else if(dragging)dragging.position=dragging.position.add(e.delta)};
  tool.onMouseUp=()=>{if(drawing){if(drawing.segments.length<2)drawing.remove();else{drawing.simplify(2);drawing.data={label:'Trazo libre'};selected=drawing;insp.show(selected,paperApi)}drawing=null}p.view.update()};
  $('paperAddCurve').onclick=()=>{const path=new p.Path({segments:[new p.Segment([120,90],[0,0],[60,-70]),new p.Segment([360,130],[-60,80],[0,0])],strokeColor:'#8b50b5',strokeWidth:4});path.data={label:'Curva Bézier'};selected=path;insp.show(selected,paperApi);p.view.update()};
  $('paperAddRoad').onclick=()=>{const r=new p.Path.Rectangle({rectangle:new p.Rectangle(780,60,180,75),fillColor:'#d8dde1',strokeColor:'#536b7e',strokeWidth:2});r.data={label:'Forma vial'};selected=r;insp.show(selected,paperApi);p.view.update()};
  $('paperHandles').onclick=()=>{showHandles=!showHandles;project.deselectAll();if(showHandles&&selected)selected.selected=true;status('paperStatus',showHandles?'Puntos y manejadores visibles para el trazado seleccionado.':'Visualización de manejadores desactivada.')};
  $('paperBoolean').onclick=()=>{const a=new p.Path.Circle({center:[870,370],radius:45,insert:false}),b=new p.Path.Rectangle({point:[900,340],size:[75,65],insert:false});const result=a.unite(b);a.remove();b.remove();result.fillColor='#7aa7c8';result.strokeColor='#24516e';result.data={label:'Unión geométrica'};selected=result;status('paperStatus','Operación booleana de unión ejecutada sobre dos figuras.')};
  $('paperDelete').onclick=()=>{if(selected){selected.remove();selected=null;insp.show(null)}};
  $('paperReset').onclick=()=>{drawBase();selected=null;insp.show(null)};
  $('paperSvg').onclick=()=>download('prueba-paper.svg',project.exportSVG({asString:true}),'image/svg+xml');
  $('paperLoad').onclick=()=>$('paperFile').click();$('paperFile').onchange=async e=>{const file=e.target.files[0];if(file){project.importSVG(await file.text(),{insert:true});p.view.update();status('paperStatus','SVG importado como geometría vectorial.');e.target.value=''}};
};

init.maxgraph=async()=>{
  const M=await import('https://esm.sh/@maxgraph/core@0.25.3');const host=$('graphHost');host.innerHTML='';const graph=new M.Graph(host);
  graph.setPanning(true);graph.setConnectable(true);graph.setCellsMovable(true);graph.setCellsResizable(true);graph.setCellsEditable(true);graph.setGridEnabled(true);graph.setGridSize(20);graph.setTooltips(true);
  const insp=inspector('graphHost','maxgraph');const model=graph.getDataModel(),parent=graph.getDefaultParent(),undoManager=new M.UndoManager();let count=0;const historyListener=(sender,evt)=>undoManager.undoableEditHappened(evt.getProperty('edit'));model.addListener(M.InternalEvent.UNDO,historyListener);graph.getView().addListener(M.InternalEvent.UNDO,historyListener);
  const addCar=(x=130+count*35,y=130+count*25)=>{count++;return graph.insertVertex({parent,value:'Vehículo '+count,position:[x,y],size:[105,48],style:'rounded=1;arcSize=12;fillColor=#4b91b5;strokeColor=#183c55;fontColor=#ffffff;whiteSpace=wrap;align=center;verticalAlign=middle;'})};
  const addRoad=()=>graph.insertVertex({parent,value:'Calzada',position:[100,310],size:[370,80],style:'rounded=0;fillColor=#d8dde1;strokeColor=#8495a3;fontColor=#263b4c;'});
  model.beginUpdate();try{graph.insertVertex({parent,value:'INTERSECCIÓN · DIAGRAMA',position:[20,20],size:[360,34],style:'text;strokeColor=none;fillColor=none;fontSize=17;fontStyle=1;fontColor=#23384b;'});graph.insertVertex({parent,value:'Calzada principal',position:[50,190],size:[600,120],style:'fillColor=#d8dde1;strokeColor=#8495a3;fontColor=#263b4c;'});graph.insertVertex({parent,value:'Calzada transversal',position:[270,70],size:[150,380],style:'fillColor=#d8dde1;strokeColor=#8495a3;fontColor=#263b4c;'});addCar(115,225);addCar(470,255)}finally{model.endUpdate()}
  graph.getSelectionModel().addListener(M.InternalEvent.CHANGE,()=>{const c=graph.getSelectionCell();if(!c){insp.show(null);return}const g=c.getGeometry();insp.show(c,{read:o=>{const geo=model.getGeometry(o);return {type:'Nodo / conexión',x:geo?.x||0,y:geo?.y||0,w:geo?.width||0,h:geo?.height||0,rotation:0}},write:(o,v)=>{model.beginUpdate();try{const current=model.getGeometry(o),ng=current.clone();ng.x=v.x;ng.y=v.y;ng.width=v.w;ng.height=v.h;model.setGeometry(o,ng)}finally{model.endUpdate()}},refresh:()=>graph.refresh()})});
  status('graphStatus','maxGraph 0.25.3 listo. Selección, movimiento, conexiones, cuadrícula e historial del modelo.');
  $('graphAddCar').onclick=()=>addCar(130+count*30,130+count*20);
  $('graphAddRoad').onclick=()=>addRoad();
  $('graphAddEdge').onclick=()=>{const cells=graph.getSelectionCells();if(cells.length>=2)graph.insertEdge({parent,value:'Conexión',source:cells[0],target:cells[1],style:'strokeColor=#d24b40;strokeWidth=3;endArrow=block;'});else status('graphStatus','Seleccioná dos objetos para conectarlos.')};
  $('graphUndo').onclick=()=>undoManager.undo();$('graphRedo').onclick=()=>undoManager.redo();
  $('graphReset').onclick=()=>{graph.removeCells(graph.getChildCells(parent,true,true));count=0;model.beginUpdate();try{graph.insertVertex({parent,value:'Calzada principal',position:[50,190],size:[600,120],style:'fillColor=#d8dde1;strokeColor=#8495a3;'});graph.insertVertex({parent,value:'Calzada transversal',position:[270,70],size:[150,380],style:'fillColor=#d8dde1;strokeColor=#8495a3;'});addCar(115,225);addCar(470,255)}finally{model.endUpdate()}};
};

init.konva=async()=>{
  await new Promise((resolve,reject)=>{if(window.Konva)return resolve();const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/konva@9.3.18/konva.min.js';s.onload=resolve;s.onerror=()=>reject(new Error('No se pudo cargar Konva'));document.head.append(s)});
  const K=window.Konva,host=$('konvaStage');host.innerHTML='';const w=Math.max(700,host.clientWidth),h=520;let stage=new K.Stage({container:host,width:w,height:h}),layer=new K.Layer(),tr=new K.Transformer({rotateEnabled:true,ignoreStroke:true});stage.add(layer);layer.add(tr);
  const car=(x,y,color)=>{const g=new K.Group({x,y,draggable:true,name:'vehicle'});g.add(new K.Rect({x:0,y:0,width:92,height:42,cornerRadius:8,fill:color,stroke:'#203447',strokeWidth:2}));g.add(new K.Rect({x:18,y:6,width:48,height:30,cornerRadius:5,fill:'#dcecf4',stroke:'#41677e'}));g.on('click tap',()=>{tr.nodes([g]);insp.show(g,konvaApi);layer.draw()});layer.add(g);return g};
  const insp=inspector('konvaStage','konva');const konvaApi={read:o=>({type:o.name()||o.getClassName(),x:o.x(),y:o.y(),w:o.width()*o.scaleX(),h:o.height()*o.scaleY(),rotation:o.rotation()}),write:(o,v)=>o.setAttrs({x:v.x,y:v.y,width:v.w/Math.max(o.scaleX(),0.001),height:v.h/Math.max(o.scaleY(),0.001),rotation:v.rotation}),refresh:()=>layer.draw()};const buildScene=()=>{layer.getChildren().slice().forEach(n=>{if(n!==tr)n.destroy()});const road=new K.Rect({x:0,y:180,width:w,height:170,fill:'#d8dde1',stroke:'#8d9aa4',strokeWidth:2,listening:false});const cross=new K.Rect({x:w*.42,y:0,width:180,height:h,fill:'#d8dde1',stroke:'#8d9aa4',strokeWidth:2,listening:false});layer.add(road,cross);for(let x=15;x<w;x+=42)layer.add(new K.Line({points:[x,264,x+22,264],stroke:'white',strokeWidth:3,listening:false}));car(w*.25,220,'#397da7');car(w*.67,300,'#bd704d');tr.nodes([]);insp.show(null);layer.draw()};buildScene();stage.on('click tap',e=>{if(e.target===stage){tr.nodes([]);insp.show(null)}else if(e.target!==tr&&e.target.listening()){const node=e.target.findAncestor('.vehicle',true)||e.target;tr.nodes([node]);insp.show(node,konvaApi);layer.draw()}});
  status('konvaStatus','Konva 9.3.18 listo. Selección, arrastre y transformación con controles.');
  $('konvaAddCar').onclick=()=>car(100+Math.random()*w*.6,80+Math.random()*70,'#4d9c76');
  $('konvaAddLine').onclick=()=>{const l=new K.Line({points:[100,100,300,140],stroke:'#d24b40',strokeWidth:4,draggable:true});layer.add(l);layer.draw()};
  $('konvaAddCurve').onclick=()=>{const q=new K.Shape({sceneFunc:(ctx,shape)=>{ctx.beginPath();ctx.moveTo(120,90);ctx.bezierCurveTo(190,10,300,190,390,80);ctx.fillStrokeShape(shape)},stroke:'#8b50b5',strokeWidth:4,draggable:true});layer.add(q);layer.draw()};
  $('konvaDelete').onclick=()=>{tr.nodes().forEach(n=>n.destroy());tr.nodes([]);layer.draw()};
  $('konvaReset').onclick=()=>buildScene();$('konvaSave').onclick=()=>download('prueba-konva.json',stage.toJSON());$('konvaLoad').onclick=()=>$('konvaFile').click();$('konvaFile').onchange=async e=>{const file=e.target.files[0];if(file){const json=await file.text();stage.destroy();host.innerHTML='';stage=K.Node.create(json,host);layer=stage.findOne('Layer');tr=layer.findOne('Transformer');stage.on('click tap',ev=>{if(ev.target===stage)tr.nodes([])});status('konvaStatus','Dibujo JSON recuperado.');e.target.value=''}};$('konvaPng').onclick=()=>{const a=document.createElement('a');a.href=stage.toDataURL({pixelRatio:2});a.download='prueba-konva.png';a.click()};
};
$('svgOpen').onclick=()=>window.open('https://svgedit.netlify.app/index.html','_blank','noopener');
$('drawioOpen').onclick=()=>window.open('https://app.diagrams.net/','_blank','noopener');
