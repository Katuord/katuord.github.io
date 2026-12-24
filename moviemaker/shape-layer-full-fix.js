/* MovieMaker Web: draggable layer ordering + vector shape paths. */
(() => {
  const $ = (s, r=document) => r.querySelector(s);
  const $$ = (s, r=document) => Array.from(r.querySelectorAll(s));
  const clampN = (v,lo,hi) => Math.max(lo,Math.min(hi,Number(v)||0));

  // Reorder complete lanes atomically. The source row is also held in a
  // closure (not only DataTransfer), since some browsers strip custom MIME types.
  function reorderLayer(from,to){
    from=Math.round(Number(from));to=Math.round(Number(to));
    const count=Math.max(0,Number(state.layerCount)||0);
    if(!Number.isInteger(from)||!Number.isInteger(to)||from<0||to<0||from>=count||to>=count||from===to)return false;
    snapshot();
    const layerMap=new Map();
    for(let old=0;old<count;old++){
      let next=old;
      if(from<to){if(old===from)next=to;else if(old>from&&old<=to)next=old-1;}
      else{if(old===from)next=to;else if(old>=to&&old<from)next=old+1;}
      layerMap.set(old,next);
    }
    // Touch every item, including hidden scenes and non-visual media.
    for(const item of state.items){
      const old=Math.round(Number(item.layer)||0);
      if(layerMap.has(old))item.layer=layerMap.get(old);
    }
    // Avoid renderAll(): its legacy collision normalizer may move clips in time.
    renderTimeline();
    renderPreview();
    renderProperties();
    if(typeof updateTransport==='function')updateTransport();
    if(typeof updateLayerButton==='function')updateLayerButton();
    toast('レイヤー '+String(from).padStart(2,'0')+' を '+String(to).padStart(2,'0')+' に移動しました');
    return true;
  }

  let mmDragSourceLayer=null;
  function attachLayerDrag(){
    const heads=$('#trackHeads');
    if(!heads||heads.dataset.mmLayerDnDReady==='2')return;
    heads.dataset.mmLayerDnDReady='2';
    const layerAt=head=>{
      if(!head)return -1;
      const value=Number(head.dataset.mmLayerIndex);
      return Number.isInteger(value)?value:Array.from(heads.querySelectorAll(':scope > .track-head')).indexOf(head);
    };
    const clearMarks=()=>$$('.track-head.mm-layer-drop-target,.track-head.mm-layer-dragging',heads)
      .forEach(node=>node.classList.remove('mm-layer-drop-target','mm-layer-dragging'));
    const prepare=()=>{
      $$('.track-head',heads).forEach((head,index)=>{
        head.draggable=true;
        head.tabIndex=0;
        head.dataset.mmLayerIndex=String(index);
        head.classList.add('mm-layer-draggable');
        head.title='ドラッグしてレイヤー順を変更 / Alt + ↑↓ でも移動できます';
      });
    };
    prepare();
    heads.addEventListener('dragstart',event=>{
      const head=event.target.closest('.track-head');
      if(!head||event.target.closest('button')){event.preventDefault();return}
      const from=layerAt(head);
      if(from<0){event.preventDefault();return}
      mmDragSourceLayer=from;
      try{
        event.dataTransfer?.setData('text/plain',String(from));
        event.dataTransfer?.setData('application/x-mm-layer-index',String(from));
        if(event.dataTransfer)event.dataTransfer.effectAllowed='move';
      }catch(error){console.warn('Layer drag payload fallback',error)}
      head.classList.add('mm-layer-dragging');
      event.stopPropagation();
    });
    heads.addEventListener('dragover',event=>{
      const head=event.target.closest('.track-head');
      if(!head||mmDragSourceLayer===null)return;
      event.preventDefault();
      if(event.dataTransfer)event.dataTransfer.dropEffect='move';
      clearMarks();head.classList.add('mm-layer-drop-target');
    });
    heads.addEventListener('drop',event=>{
      const head=event.target.closest('.track-head');
      if(!head)return;
      event.preventDefault();event.stopPropagation();
      let from=mmDragSourceLayer;
      if(!Number.isInteger(from)){
        const raw=event.dataTransfer?.getData('application/x-mm-layer-index')||
                  event.dataTransfer?.getData('text/plain')||'';
        from=/^\d+$/.test(raw)?Number(raw):null;
      }
      const to=layerAt(head);
      mmDragSourceLayer=null;clearMarks();
      if(Number.isInteger(from)&&from>=0)reorderLayer(from,to);
    });
    heads.addEventListener('dragend',()=>{
      mmDragSourceLayer=null;clearMarks();
    });
    heads.addEventListener('keydown',event=>{
      const head=event.target.closest('.track-head');
      if(!head||!event.altKey||!['ArrowUp','ArrowDown'].includes(event.key))return;
      event.preventDefault();
      reorderLayer(layerAt(head),layerAt(head)+(event.key==='ArrowUp'?-1:1));
    });
    new MutationObserver(prepare).observe(heads,{childList:true});
  }
  if(typeof renderTimeline==='function'){
    const baseRenderTimeline=renderTimeline;
    renderTimeline=function(...args){
      const result=baseRenderTimeline.apply(this,args);
      attachLayerDrag();
      return result;
    };
  }
  attachLayerDrag();

  // Shape catalog and shared Canvas path renderer.
  const shapeOptions=[
    ['roundedRect','角丸四角形'],['rect','四角形'],['ellipse','楕円'],['circle','円'],
    ['triangle','三角形'],['diamond','ひし形'],['pentagon','五角形'],['hexagon','六角形'],
    ['star','星形'],['superPolygon','スーパー多角形'],['waveform','波形'],['speechBubble','吹き出し'],
    ['arrow','矢印'],['heart','ハート'],['cross','十字'],['burst','集中線・爆発'],
    ['lightning','稲妻'],['chevron','山形'],['parallelogram','平行四辺形'],
    ['trapezoid','台形'],['line','直線']
  ];
  const shapeForContext=new WeakMap(),patchedContexts=new WeakSet();

  function pointList(count,rx,ry,start=-Math.PI/2,inner=null){
    const pts=[];
    for(let i=0;i<(inner==null?count:count*2);i++){
      const angle=start+i*Math.PI*2/(inner==null?count:count*2);
      const radius=inner==null||i%2===0?1:inner;
      pts.push({x:Math.cos(angle)*rx*radius,y:Math.sin(angle)*ry*radius});
    }
    return pts;
  }
  // Rounded polygon geometry shared by every polygonal super-shape.
  // Roundness is a real corner radius (0 = sharp, 100 = heavily rounded),
  // measured against the shorter adjacent edge so it scales with the object.
  function tracePoints(ctx,pts,roundness=0){
    if(!pts||pts.length<3)return;
    const amount=Math.pow(clampN(roundness,0,100)/100,.9)*.48;
    if(amount<=.001){
      ctx.moveTo(pts[0].x,pts[0].y);
      for(let i=1;i<pts.length;i++)ctx.lineTo(pts[i].x,pts[i].y);
      ctx.closePath();return;
    }
    const corners=pts.map((p,i)=>{
      const prev=pts[(i+pts.length-1)%pts.length],next=pts[(i+1)%pts.length];
      const lp=Math.hypot(prev.x-p.x,prev.y-p.y),ln=Math.hypot(next.x-p.x,next.y-p.y);
      const d=Math.min(lp,ln)*amount;
      const ap=lp>0?d/lp:0,an=ln>0?d/ln:0;
      return {
        before:{x:p.x+(prev.x-p.x)*ap,y:p.y+(prev.y-p.y)*ap},
        after:{x:p.x+(next.x-p.x)*an,y:p.y+(next.y-p.y)*an}
      };
    });
    ctx.moveTo(corners[0].before.x,corners[0].before.y);
    for(let i=0;i<pts.length;i++){
      const p=pts[i],c=corners[i];
      ctx.lineTo(c.before.x,c.before.y);
      ctx.quadraticCurveTo(p.x,p.y,c.after.x,c.after.y);
    }
    ctx.closePath();
  }
  function shapeNumericValue(item,key,fallback){
    try{
      const value=typeof currentValue==='function'?currentValue(item,key,state.playhead):item[key];
      return Number.isFinite(Number(value))?Number(value):fallback;
    }catch{return Number(item[key]??fallback)}
  }
  function drawShapePath(ctx,it,x,y,w,h,fallbackRadius){
    const kind=it.shapeKind||'roundedRect',hw=Math.abs(w)/2,hh=Math.abs(h)/2;
    const round=clampN(shapeNumericValue(it,'roundness',0),0,100),n=Math.round(clampN(shapeNumericValue(it,'vertexCount',4),0,100));
    ctx.beginPath();
    if(kind==='roundedRect'){const native=ctx.__mmOriginalRoundRect||(typeof ctx.roundRect==='function'?ctx.roundRect.bind(ctx):null);if(native)native(x,y,w,h,it.radius??fallbackRadius??12);else ctx.rect(x,y,w,h);return}
    if(kind==='rect'){ctx.rect(x,y,w,h);return}
    if(kind==='ellipse'||kind==='circle'){const radius=Math.min(hw,hh);ctx.ellipse(x+w/2,y+h/2,kind==='circle'?radius:hw,kind==='circle'?radius:hh,0,0,Math.PI*2);return}
    if(kind==='line'){ctx.moveTo(x,y+h/2);ctx.lineTo(x+w,y+h/2);return}
    if(kind==='superPolygon'){
      // 0 circle, 1 drop, 2 lemon, 3 triangle,
      // 4 four-point sparkle, 5 five-point star, 6+ more spikes.
      const cx=x+w/2,cy=y+h/2;
      if(n<=0){ctx.ellipse(cx,cy,hw,hh,0,0,Math.PI*2);return}
      if(n===1){
        ctx.moveTo(cx,cy-hh);
        ctx.bezierCurveTo(cx+hw*1.04,cy-hh*.72,cx+hw*1.12,cy+hh*.72,cx,cy+hh);
        ctx.bezierCurveTo(cx-hw*1.12,cy+hh*.72,cx-hw*1.04,cy-hh*.72,cx,cy-hh);
        ctx.closePath();return;
      }
      if(n===2){
        const pinch=.10+.58*(round/100);
        ctx.moveTo(cx-hw,cy);
        ctx.bezierCurveTo(cx-hw*.48,cy-hh*pinch,cx+hw*.48,cy-hh*pinch,cx+hw,cy);
        ctx.bezierCurveTo(cx+hw*.48,cy+hh*pinch,cx-hw*.48,cy+hh*pinch,cx-hw,cy);
        ctx.closePath();return;
      }
      if(n===3){
        tracePoints(ctx,pointList(3,hw,hh),round);
        return;
      }
      // Roundness reference for vertexCount=4, left to right:
      // 0 = sharp four-point sparkle; 5 softens it; 20 rounds the inward
      // curves; 50 approaches a diamond; 100 becomes a circle.
      // Vertex count 0 is handled separately above and remains a circle.
      const count=Math.max(4,Math.min(100,n));
      const amount=round/100;
      if(count===4){
        // Four concave cubic-Bézier sides. At roundness 0 the control
        // points stay close to the centre, making each side visibly cave in.
        // At roundness 100 the control points become the circle's quarter-arc
        // handles, so the four-point sparkle turns into a true circle.
        const k=.5522847498307936;
        const near=.02;
        const c1=near+(k-near)*amount;
        const c2=near+(1-near)*amount;
        ctx.moveTo(cx,cy-hh);
        ctx.bezierCurveTo(cx+hw*c1,cy-hh*c2,cx+hw*c2,cy-hh*c1,cx+hw,cy);
        ctx.bezierCurveTo(cx+hw*c2,cy+hh*c1,cx+hw*c1,cy+hh*c2,cx,cy+hh);
        ctx.bezierCurveTo(cx-hw*c1,cy+hh*c2,cx-hw*c2,cy+hh*c1,cx-hw,cy);
        ctx.bezierCurveTo(cx-hw*c2,cy-hh*c1,cx-hw*c1,cy-hh*c2,cx,cy-hh);
        ctx.closePath();
        return;
      }
      const inner=count===5?.43:.30;
      tracePoints(ctx,pointList(count,hw,hh,-Math.PI/2,inner),round);
      return;
    }
    if(kind==='waveform'){
      const cy=y+h/2;
      ctx.moveTo(x,cy);
      for(let i=0;i<=24;i++){
        const px=x+w*i/24,amp=(.16+.72*Math.abs(Math.sin(i*1.71)))*hh;
        ctx.lineTo(px,cy+(i%2?-amp:amp));
      }
      return;
    }
    let pts=[];
    if(kind==='triangle')pts=pointList(3,hw,hh);
    else if(kind==='diamond')pts=[{x:0,y:-hh},{x:hw,y:0},{x:0,y:hh},{x:-hw,y:0}];
    else if(kind==='pentagon')pts=pointList(5,hw,hh);
    else if(kind==='hexagon')pts=pointList(6,hw,hh);
    else if(kind==='star')pts=pointList(Math.round(clampN(it.vertexCount??5,3,24)),hw,hh,-Math.PI/2,.43);
    else if(kind==='arrow')pts=[{x:-hw,y:-hh*.28},{x:hw*.12,y:-hh*.28},{x:hw*.12,y:-hh},{x:hw,y:0},{x:hw*.12,y:hh},{x:hw*.12,y:hh*.28},{x:-hw,y:hh*.28}];
    else if(kind==='speechBubble'){
      ctx.moveTo(-hw+12,-hh);ctx.lineTo(hw-12,-hh);ctx.quadraticCurveTo(hw,-hh,hw,-hh+12);
      ctx.lineTo(hw,hh*.45);ctx.quadraticCurveTo(hw,hh*.58,hw-12,hh*.58);
      ctx.lineTo(-hw*.15,hh*.58);ctx.lineTo(-hw*.48,hh);ctx.lineTo(-hw*.42,hh*.58);
      ctx.lineTo(-hw+12,hh*.58);ctx.quadraticCurveTo(-hw,hh*.58,-hw,hh*.45);
      ctx.lineTo(-hw,-hh+12);ctx.quadraticCurveTo(-hw,-hh,-hw+12,-hh);ctx.closePath();return;
    } else if(kind==='heart'){
      ctx.moveTo(0,hh*.82);ctx.bezierCurveTo(-hw*1.35,hh*.05,-hw*1.08,-hh*.78,-hw*.45,-hh*.72);
      ctx.bezierCurveTo(-hw*.12,-hh*.72,0,-hh*.48,0,-hh*.34);
      ctx.bezierCurveTo(0,-hh*.48,hw*.12,-hh*.72,hw*.45,-hh*.72);
      ctx.bezierCurveTo(hw*1.08,-hh*.78,hw*1.35,hh*.05,0,hh*.82);ctx.closePath();return;
    } else if(kind==='cross')pts=[{x:-hw*.3,y:-hh},{x:hw*.3,y:-hh},{x:hw*.3,y:-hh*.3},{x:hw,y:-hh*.3},{x:hw,y:hh*.3},{x:hw*.3,y:hh*.3},{x:hw*.3,y:hh},{x:-hw*.3,y:hh},{x:-hw*.3,y:hh*.3},{x:-hw,y:hh*.3},{x:-hw,y:-hh*.3},{x:-hw*.3,y:-hh*.3}];
    else if(kind==='burst')pts=pointList(Math.round(clampN(it.vertexCount??16,6,48)),hw,hh,-Math.PI/2,.18);
    else if(kind==='lightning')pts=[{x:-hw*.12,y:-hh},{x:hw*.55,y:-hh*.08},{x:hw*.12,y:-hh*.02},{x:hw*.28,y:hh},{x:-hw*.55,y:hh*.08},{x:-hw*.12,y:hh*.02}];
    else if(kind==='chevron')pts=[{x:-hw,y:-hh},{x:hw*.35,y:-hh},{x:hw,y:0},{x:hw*.35,y:hh},{x:-hw,y:hh},{x:-hw*.35,y:0}];
    else if(kind==='parallelogram')pts=[{x:-hw*.72,y:-hh},{x:hw,y:-hh},{x:hw*.72,y:hh},{x:-hw,y:hh}];
    else if(kind==='trapezoid')pts=[{x:-hw*.68,y:-hh},{x:hw*.68,y:-hh},{x:hw,y:hh},{x:-hw,y:hh}];
    else pts=pointList(6,hw,hh);
    tracePoints(ctx,pts,round);
  }
  function patchShapeContext(ctx,it){
    if(!ctx||!it||it.type!=='shape')return;
    if(!patchedContexts.has(ctx)){
      const native=typeof ctx.roundRect==='function'?ctx.roundRect.bind(ctx):null;
      ctx.__mmOriginalRoundRect=native;
      const intercepted=function(x,y,w,h,r){
        const shape=shapeForContext.get(this);
        if(!shape){if(native)return native(x,y,w,h,r);return this.rect(x,y,w,h)}
        shapeForContext.delete(this);drawShapePath(this,shape,x,y,w,h,r);
        const liveStrokeWidth=shapeNumericValue(shape,'strokeWidth',10);
        // Keep the animated outline width and color consistent in preview and export.
        this.strokeStyle=shape.stroke||'#ffffff';
        this.lineWidth=Math.max(0,liveStrokeWidth);
        if(this!==pctx&&liveStrokeWidth>0)this.stroke();
      };
      try{Object.defineProperty(ctx,'roundRect',{value:intercepted,writable:true,configurable:true})}
      catch{try{ctx.roundRect=intercepted}catch{}}
      patchedContexts.add(ctx);
    }
    shapeForContext.set(ctx,it);
  }
  const baseApplyCanvasEffects=applyCanvasEffects;
  applyCanvasEffects=function(ctx,item,...args){
    const result=baseApplyCanvasEffects.call(this,ctx,item,...args);
    if(item?.type==='shape')patchShapeContext(ctx,item);else shapeForContext.delete(ctx);
    return result;
  };

  function openShapePicker(){
    const content=document.createElement('div'),search=document.createElement('input'),grid=document.createElement('div');
    search.placeholder='図形を検索';search.style.cssText='width:100%;box-sizing:border-box;margin-bottom:9px';
    grid.className='mm-shape-picker-grid';
    const fill=()=>{
      grid.replaceChildren();const query=search.value.trim().toLowerCase();
      shapeOptions.filter(([key,label])=>(key+' '+label).toLowerCase().includes(query)).forEach(([key,label])=>{
        const button=document.createElement('button');button.type='button';button.className='mm-shape-choice';
        const icon=document.createElement('canvas');icon.width=60;icon.height=42;
        const text=document.createElement('span');text.textContent=label;button.append(icon,text);
        const c=icon.getContext('2d');c.translate(30,21);c.fillStyle='#4b91d3';c.strokeStyle='#d9e9ff';c.lineWidth=1.6;
        if(key==='waveform'){
          c.beginPath();c.moveTo(-18,0);
          for(let i=0;i<=20;i++){const px=-18+i*1.8,amp=(.18+.82*Math.abs(Math.sin(i*1.17)))*15;c.lineTo(px,(i%2?-1:1)*amp)}
          c.stroke();
        }else{
          drawShapePath(c,{shapeKind:key,vertexCount:key==='superPolygon'?4:5,roundness:key==='superPolygon'?0:30},-18,-14,36,28,8);
          c.fill();c.stroke();
        }
        button.addEventListener('click',()=>{
          const audio=(state.assets||[]).find(a=>['audio','video','sound','music'].includes(String(a.kind||a.type||'').toLowerCase()));
          const defaults=key==='waveform'?{
            waveSourceMode:audio?'asset':'timeline',waveAssetId:audio?.id||'',waveScene:state.scene||'メイン',
            waveDisplayMode:'spectrum',waveStyle:'bars',waveLayout:'line',waveDirection:'both',
            waveResolution:64,waveFrequencyMin:40,waveFrequencyMax:16000,waveFrequencyPosition:50,
            waveSmoothing:42,waveThickness:78,waveGap:28
          }:{};
          addItem('shape',{
            shapeKind:key,vertexCount:key==='superPolygon'?4:5,roundness:key==='superPolygon'?0:28,
            fill:'#3e9a85',stroke:'#3e9a85',strokeWidth:10,title:label,width:900,height:420,...defaults
          });
          closeDialog();
        });
        grid.append(button);
      });
    };
    search.addEventListener('input',fill);fill();content.append(search,grid);
    showDialog('図形を追加',content,[['閉じる',closeDialog]]);search.focus();
  }
  const shapeButton=$('[data-add="shape"]');
  if(shapeButton)shapeButton.onclick=e=>{e.preventDefault();openShapePicker()};

  function shapeLocalTime(item){
    return Math.max(0,Math.min(Number(item.dur)||1,Number(state.playhead||0)-Number(item.start||0)));
  }
  function ensureShapePoints(item,key,def){
    item.points=item.points||{};
    let points=item.points[key];
    const base=Number(item[key]??def),duration=Math.max(.001,Number(item.dur)||1);
    if(!Array.isArray(points)||points.length<2){
      points=[
        {t:0,v:base,ease:'linear',c1:[.25,.1],c2:[.25,1]},
        {t:duration,v:base,ease:'linear',c1:[.25,.1],c2:[.25,1]}
      ];
      item.points[key]=points;
    }
    points.sort((a,b)=>Number(a.t)-Number(b.t));
    if(Number(points[0].t)>0.0001)points.unshift({...points[0],t:0,v:base});
    if(Number(points[points.length-1].t)<duration-.0001)points.push({...points[points.length-1],t:duration,v:base});
    return points;
  }
  function setShapeNumeric(item,key,value){
    const points=item.points?.[key];
    if(Array.isArray(points)&&points.length>=2){
      const t=shapeLocalTime(item),frame=1/Math.max(1,Number(state.fps)||30);
      const nearest=points.reduce((best,p)=>Math.abs(Number(p.t)-t)<Math.abs(Number(best.t)-t)?p:best,points[0]);
      if(Math.abs(Number(nearest.t)-t)<=frame*.5)nearest.v=value;
      else{points.push({...nearest,t,v:value});points.sort((a,b)=>Number(a.t)-Number(b.t))}
      if(t<=frame*.25)item[key]=value;
    }else item[key]=value;
  }
  function addShapeAnimation(row,key,label,min,max,step,def){
    const button=document.createElement('button');button.type='button';button.className='mm-shape-animate';button.textContent='動き';button.title=label+'を時間変化させる';
    const panel=document.createElement('div');panel.className='mm-shape-animation-panel';panel.hidden=true;
    const points=()=>ensureShapePoints(itemForRow,key,def);
    let itemForRow=null;
    // The current item is captured by the numeric-field factory via the owner
    // argument set immediately after this helper returns.
    button.addEventListener('click',()=>{
      const open=panel.hidden;panel.hidden=!open;
      if(open){const pts=points();sync(pts);drawCurve()}
    });
    const values=document.createElement('div');values.className='mm-shape-animation-values';
    const start=document.createElement('input');start.type='number';start.step=String(step);start.min=String(min);start.max=String(max);
    const end=document.createElement('input');end.type='number';end.step=String(step);end.min=String(min);end.max=String(max);
    const makeValue=(title,input)=>{const l=document.createElement('label');l.textContent=title;l.append(input);return l};
    const ease=document.createElement('select');
    const easingNames=Array.isArray(EASES)?EASES:['linear','easeIn','easeOut','easeInOut'];
    easingNames.forEach(name=>{const o=document.createElement('option');o.value=name;o.textContent=(typeof EASE_LABELS!=='undefined'&&EASE_LABELS[name])||name;ease.append(o)});
    const sync=pts=>{start.value=String(pts[0].v);end.value=String(pts[pts.length-1].v);ease.value=pts[0].ease||'linear';};
    const update=(which,input)=>{
      const v=clampN(input.value,min,max);snapshot();
      const pts=points();
      if(which==='start'){pts[0].v=v;itemForRow[key]=v}
      else pts[pts.length-1].v=v;
      input.value=String(v);renderPreview();renderTimeline();
    };
    start.addEventListener('change',()=>update('start',start));
    end.addEventListener('change',()=>update('end',end));
    ease.addEventListener('change',()=>{snapshot();points()[0].ease=ease.value;renderPreview()});
    values.append(makeValue('開始',start),makeValue('終了',end),makeValue('イージング',ease));
    const note=document.createElement('div');note.className='mm-shape-animation-note';note.textContent='開始から終了まで、選択したイージングで補間します。中間点を追加すると区間ごとに調整できます。';
    const graph=document.createElement('canvas');graph.width=240;graph.height=54;graph.className='mm-shape-animation-graph';
    const drawCurve=()=>{
      const c=graph.getContext('2d');if(!c)return;c.clearRect(0,0,graph.width,graph.height);
      c.strokeStyle='rgba(130,150,175,.35)';c.lineWidth=1;c.strokeRect(5,5,graph.width-10,graph.height-10);
      c.strokeStyle=getComputedStyle(document.documentElement).getPropertyValue('--mm-accent').trim()||'#4b91d3';c.lineWidth=2;c.beginPath();
      for(let i=0;i<=80;i++){const x=i/80,y=typeof easeValue==='function'?easeValue(ease.value,x):x;const px=5+x*(graph.width-10),py=graph.height-5-y*(graph.height-10);if(i)c.lineTo(px,py);else c.moveTo(px,py)}
      c.stroke();
    };
    panel.append(values,note,graph);row.append(button,panel);
    return owner=>{itemForRow=owner};
  }
  function shapeSettings(item){
    const section=document.createElement('details');section.className='prop-section mm-shape-settings';section.open=true;
    const summary=document.createElement('summary');summary.textContent='図形の種類・形状';section.append(summary);
    const body=document.createElement('div');body.className='prop-content';
    const shapeSelect=document.createElement('select');
    shapeOptions.forEach(([key,label])=>{const o=document.createElement('option');o.value=key;o.textContent=label;shapeSelect.append(o)});
    shapeSelect.value=item.shapeKind||'roundedRect';
    const selectRow=document.createElement('label');selectRow.className='prop-row';
    const st=document.createElement('span');st.textContent='図形の種類';selectRow.append(st,shapeSelect);body.append(selectRow);
    const makeField=(label,key,min,max,step,def)=>{
      const row=document.createElement('label');row.className='prop-row mm-shape-number';
      const title=document.createElement('span');title.textContent=label;
      const input=document.createElement('input');input.type='number';input.min=String(min);input.max=String(max);input.step=String(step);input.value=String(item[key]??def);
      input.addEventListener('change',()=>{snapshot();item[key]=clampN(input.value,min,max);if(key==='vertexCount')item[key]=Math.round(item[key]);renderPreview()});
      row.append(title,input);return row;
    };
    const makeRangeField=(label,key,min,max,step,def)=>{
      const row=document.createElement('label');row.className='prop-row mm-shape-number';
      const title=document.createElement('span');title.textContent=label;
      const controls=document.createElement('div');controls.className='mm-shape-range-controls';
      const range=document.createElement('input');range.type='range';
      range.min=String(min);range.max=String(max);range.step=String(step);range.value=String(clampN(shapeNumericValue(item,key,Number(item[key]??def)),min,max));
      const number=document.createElement('input');number.type='number';
      number.min=String(min);number.max=String(max);number.step=String(step);number.value=String(shapeNumericValue(item,key,Number(item[key]??def)));
      let captured=false;
      const begin=()=>{if(!captured){snapshot();captured=true}};
      const apply=value=>{
        const v=clampN(value,min,max),next=step===1?Math.round(v):Number(v.toFixed(3));
        setShapeNumeric(item,key,next);
        range.value=String(next);number.value=String(next);
        renderPreview();
      };
      range.addEventListener('pointerdown',begin);
      range.addEventListener('keydown',begin);
      number.addEventListener('focus',()=>{captured=false});
      number.addEventListener('keydown',begin);
      range.addEventListener('input',()=>{begin();apply(range.value)});
      number.addEventListener('input',()=>{begin();if(number.value!=='')apply(number.value)});
      const finish=()=>{captured=false};
      range.addEventListener('change',finish);number.addEventListener('change',finish);
      controls.append(range,number);row.append(title,controls);
      const bindAnimation=addShapeAnimation(row,key,label,min,max,step,def);
      bindAnimation(item);
      return row;
    };
    const sizeMode=document.createElement('select');
    [['widthHeight','幅・高さで指定'],['sizeAspect','サイズ・縦横比で指定']].forEach(([value,label])=>{const o=document.createElement('option');o.value=value;o.textContent=label;sizeMode.append(o)});
    sizeMode.value=item.shapeSizeMode||'widthHeight';
    const modeRow=document.createElement('label');modeRow.className='prop-row';
    const modeTitle=document.createElement('span');modeTitle.textContent='サイズ指定';modeRow.append(modeTitle,sizeMode);body.append(modeRow);
    const sizeInput=makeField('サイズ','shapeSize',1,4000,1,500);
    const aspectInput=makeField('縦横比（幅÷高さ）','shapeAspect',.1,10,.01,1);
    sizeInput.hidden=sizeMode.value!=='sizeAspect';aspectInput.hidden=sizeMode.value!=='sizeAspect';
    sizeMode.addEventListener('change',()=>{snapshot();item.shapeSizeMode=sizeMode.value;sizeInput.hidden=aspectInput.hidden=sizeMode.value!=='sizeAspect';if(sizeMode.value==='sizeAspect'){item.shapeSize=Number(item.shapeSize||500);item.shapeAspect=Number(item.shapeAspect||1);item.width=item.shapeSize;item.height=item.shapeSize/item.shapeAspect;renderPreview()}});
    const vertices=makeRangeField('頂点数','vertexCount',0,100,1,4);
    const roundness=makeRangeField('丸み','roundness',0,100,1,0);
    const lineWidth=makeRangeField('線の太さ','strokeWidth',0,500,1,10);
    sizeInput.addEventListener('change',()=>{if(sizeMode.value==='sizeAspect'){item.shapeSize=clampN(sizeInput.querySelector('input')?.value??item.shapeSize,1,4000);item.width=item.shapeSize;item.height=item.shapeSize/Math.max(.1,Number(item.shapeAspect||1));renderPreview()}});
    aspectInput.addEventListener('change',()=>{if(sizeMode.value==='sizeAspect'){item.shapeAspect=Math.max(.1,Number(item.shapeAspect||1));item.height=Number(item.shapeSize||500)/item.shapeAspect;renderPreview()}});
    const updateFields=()=>{
      const k=shapeSelect.value,superMode=k==='superPolygon',starMode=k==='star'||k==='burst';
      vertices.hidden=!(superMode||starMode);
      roundness.hidden=!(superMode||starMode||k==='roundedRect'||k==='speechBubble');
    };
    shapeSelect.addEventListener('change',()=>{snapshot();item.shapeKind=shapeSelect.value;updateFields();renderPreview();renderTimeline();renderProperties()});
    body.append(sizeInput,aspectInput,vertices,roundness,lineWidth);
    const makeColor=(label,key,fallback)=>{
      const row=document.createElement('label');row.className='prop-row';
      const title=document.createElement('span');title.textContent=label;
      const input=document.createElement('input');input.type='color';input.value=item[key]||fallback;
      let captured=false;input.addEventListener('focus',()=>{if(!captured){snapshot();captured=true}});
      input.addEventListener('input',()=>{item[key]=input.value;if(key==='fill')item.stroke=input.value;renderPreview()});
      row.append(title,input);return row;
    };
    body.append(makeColor('色','fill','#3e9a85'));
    section.append(body);updateFields();return section;
  }
  const baseRenderProperties=renderProperties;
  renderProperties=function(...args){
    const result=baseRenderProperties.apply(this,args);
    const item=selectedItem(),body=$('#propertyBody');
    if(item?.type==='shape'&&body&&state.activeTab==='item'&&!body.querySelector('.mm-shape-settings'))body.append(shapeSettings(item));
    return result;
  };

  const style=document.createElement('style');style.id='mm-shape-layer-full-style';
  style.textContent=[
    '.track-head.mm-layer-draggable{cursor:grab!important;position:relative!important}',
    '.track-head.mm-layer-draggable:active{cursor:grabbing!important}',
    '.track-head.mm-layer-dragging{opacity:.42!important}',
    '.track-head.mm-layer-drop-target{outline:2px solid var(--mm-accent,#4b91d3)!important;outline-offset:-2px!important;background:color-mix(in srgb,var(--mm-accent,#4b91d3) 18%,transparent)!important}',
    '.mm-shape-picker-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;max-height:55vh;overflow:auto}',
    '.mm-shape-choice{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;min-height:82px;padding:7px 4px;border:1px solid var(--mm-border,#555);border-radius:7px;background:var(--mm-panel-2,#303135);color:var(--mm-text,#eee);cursor:pointer}',
    '.mm-shape-choice:hover{border-color:var(--mm-accent,#4b91d3);background:var(--mm-panel-3,#3b414b)}',
    '.mm-shape-choice canvas{width:60px;height:42px;display:block}',
    '.mm-shape-choice span{font-size:11px}',
    '.mm-shape-settings .prop-row[hidden]{display:none!important}',
    '.mm-shape-settings .prop-row input,.mm-shape-settings .prop-row select{min-width:0;width:100%;max-width:150px;box-sizing:border-box}',
    '.mm-shape-range-controls{display:flex;align-items:center;gap:8px;width:100%;min-width:0}',
    '.mm-shape-range-controls input[type=range]{flex:1;min-width:60px;max-width:none!important;accent-color:var(--mm-accent,#4b91d3)}',
    '.mm-shape-range-controls input[type=number]{flex:0 0 72px;width:72px!important;max-width:72px!important}',
    '.mm-shape-animate{flex:0 0 42px!important;min-width:42px!important;height:22px!important;padding:0 4px!important;font-size:10px!important}',
    '.mm-shape-animation-panel{display:flex;flex-direction:column;gap:6px;padding:7px;margin:5px 0 8px 0;border:1px solid var(--mm-border,#555);border-radius:5px;background:var(--mm-panel-2,#303135)}',
    '.mm-shape-animation-panel[hidden]{display:none!important}',
    '.mm-shape-animation-values{display:grid;grid-template-columns:1fr 1fr 1.2fr;gap:6px}',
    '.mm-shape-animation-values label{display:flex;flex-direction:column;gap:3px;font-size:10px;color:var(--mm-muted,#888)}',
    '.mm-shape-animation-values input,.mm-shape-animation-values select{box-sizing:border-box;width:100%;min-width:0;height:26px}',
    '.mm-shape-animation-note{font-size:10px;color:var(--mm-muted,#888)}',
    '.mm-shape-animation-graph{width:100%;height:54px;display:block}'
  ].join('\n');
  document.head.append(style);
})();