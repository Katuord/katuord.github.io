/* YMM4-style transform inspector and direct preview handles. */
(() => {
  const $=(s,r=document)=>r.querySelector(s);
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,Number(v)||0));
  const visualTypes=new Set(['shape','text','image','video','screen','group','effect']);
  const specs=[
    ['x','X',-3000,3000,1,0],['y','Y',-3000,3000,1,0],
    ['width','幅',1,6000,1,500],['height','高さ',1,6000,1,500],
    ['scale','拡大率',1,1000,1,100],['rotation','回転',-3600,3600,1,0],
    ['opacity','不透明度',0,100,1,100]
  ];
  const frame=()=>1/Math.max(1,Number(state.fps)||30);
  const localTime=item=>clamp(Number(state.playhead||0)-Number(item.start||0),0,Math.max(frame(),Number(item.dur)||frame()));
  const read=(item,key,def)=>{
    if(item[key]===undefined||item[key]===null)return def;
    try{const v=typeof currentValue==='function'?currentValue(item,key,state.playhead):item[key];return Number.isFinite(Number(v))?Number(v):def}
    catch{return Number(item[key]??def)}
  };
  function setValue(item,key,value){
    const points=item.points?.[key];
    if(Array.isArray(points)&&points.length>1){
      const t=localTime(item),eps=frame()*.5;
      const nearest=points.reduce((best,p)=>Math.abs(Number(p.t)-t)<Math.abs(Number(best.t)-t)?p:best,points[0]);
      if(Math.abs(Number(nearest.t)-t)<=eps)nearest.v=value;
      else{points.push({...nearest,t,v:value,ease:nearest.ease||'linear'});points.sort((a,b)=>Number(a.t)-Number(b.t))}
      if(t<=eps)item[key]=value;
    }else item[key]=value;
  }
  function addInspector(item,body){
    if(!visualTypes.has(item.type)||body.querySelector('.mm-transform-inspector'))return;
    // The legacy inspector caps rotation at 180 degrees. Hide that row and
    // always expose the extended control below (±3600°), avoiding two controls
    // for one property while preserving the keyframe data on the item.
    const oldRotationControl=body.querySelector('[data-prop-range="rotation"],[data-prop-number="rotation"]');
    const oldRotationRow=oldRotationControl?.closest('.prop-slider-row');
    if(oldRotationRow){
      oldRotationRow.hidden=true;
      oldRotationRow.style.setProperty('display','none','important');
      const oldAnimationPanel=oldRotationRow.nextElementSibling;
      if(oldAnimationPanel?.classList.contains('mm-animation-panel')){
        oldAnimationPanel.hidden=true;
        oldAnimationPanel.style.setProperty('display','none','important');
      }
    }
    const missing=specs.filter(([key])=>key==='rotation'||!body.querySelector('[data-prop-range="'+key+'"],[data-prop-number="'+key+'"]'));
    if(!missing.length)return;
    const section=document.createElement('details');section.className='prop-section mm-transform-inspector';section.open=true;
    const summary=document.createElement('summary');summary.textContent='変形・配置';section.append(summary);
    const content=document.createElement('div');content.className='prop-content';
    for(const [key,label,min,max,step,def] of missing){
      const row=document.createElement('div');row.className='prop-row mm-transform-row';
      const title=document.createElement('span');title.textContent=label;
      const controls=document.createElement('div');controls.className='mm-transform-controls';
      const range=document.createElement('input');range.type='range';range.min=min;range.max=max;range.step=step;range.dataset.propRange=key;
      const number=document.createElement('input');number.type='number';number.min=min;number.max=max;number.step=step;number.dataset.propNumber=key;
      const initial=read(item,key,Number(item[key]??def));range.value=String(clamp(initial,min,max));number.value=String(initial);
      let history=false;const begin=()=>{if(!history){snapshot();history=true}};
      const apply=raw=>{const n=Number(raw);if(!Number.isFinite(n))return;const value=clamp(n,min,max);begin();setValue(item,key,value);range.value=String(value);number.value=String(value);renderPreview()};
      range.addEventListener('pointerdown',begin);range.addEventListener('keydown',begin);range.addEventListener('input',()=>apply(range.value));
      number.addEventListener('focus',()=>{history=false});number.addEventListener('keydown',begin);number.addEventListener('input',()=>{if(number.value.trim()!=='')apply(number.value)});
      const finish=()=>{history=false;renderTimeline();renderPreview()};
      range.addEventListener('change',finish);number.addEventListener('change',finish);
      controls.append(range,number);row.append(title,controls);content.append(row);
    }
    const hint=document.createElement('p');hint.className='muted tiny';hint.textContent='再生位置に応じて中間点を編集できます。プレビューの外側ハンドルで回転・サイズ変更できます。';content.append(hint);
    section.append(content);body.append(section);
  }
  const oldProperties=renderProperties;
  renderProperties=function(...args){const result=oldProperties.apply(this,args);const item=selectedItem(),body=$('#propertyBody');if(item&&body)addInspector(item,body);requestAnimationFrame(updateHandles);return result};

  const canvas=$('#previewCanvas'),stage=canvas?.closest('.stage-wrap')||canvas?.parentElement;
  let overlay=null,box=null,drag=null,raf=0;
  function buildOverlay(){
    if(!stage||!canvas||overlay?.isConnected)return;
    if(getComputedStyle(stage).position==='static')stage.style.position='relative';
    overlay=document.createElement('div');overlay.className='mm-transform-overlay';
    box=document.createElement('div');box.className='mm-transform-bounds';
    for(const [name,mode] of [['nw','resize'],['ne','resize'],['sw','resize'],['se','resize'],['top','rotate'],['right','rotate'],['bottom','rotate'],['left','rotate']]){
      const h=document.createElement('button');h.type='button';h.className='mm-transform-handle mm-'+name;h.title=mode==='rotate'?'ドラッグして回転':'ドラッグしてサイズ変更';h.setAttribute('aria-label',h.title);
      h.addEventListener('pointerdown',e=>beginDrag(e,mode,name));box.append(h);
    }
    overlay.append(box);stage.append(overlay);
  }
  function transformNow(item){
    try{if(typeof itemPreviewTransform==='function')return itemPreviewTransform(item,state.items,state.playhead)||{}}
    catch(error){console.warn('Transform lookup failed',error)}
    return {x:read(item,'x',0),y:read(item,'y',0),scale:read(item,'scale',100)/100,rotation:read(item,'rotation',0)*Math.PI/180};
  }
  function updateHandles(){
    buildOverlay();if(!overlay||!canvas)return;
    const item=selectedItem();
    if(!item||!visualTypes.has(item.type)||!canvas.width||!canvas.height){overlay.hidden=true;return}
    const c=canvas.getBoundingClientRect(),s=stage.getBoundingClientRect();
    if(c.width<2||c.height<2){overlay.hidden=true;return}
    const tr=transformNow(item),sx=c.width/canvas.width,sy=c.height/canvas.height,sc=Math.max(.001,Number(tr.scale??1));
    const w=Math.max(1,read(item,'width',500)*sc),h=Math.max(1,read(item,'height',500)*sc);
    const cx=c.left-s.left+c.width/2+Number(tr.x||0)*sx,cy=c.top-s.top+c.height/2+Number(tr.y||0)*sy;
    box.style.left=cx+'px';box.style.top=cy+'px';box.style.width=w*sx+'px';box.style.height=h*sy+'px';
    box.style.transform='translate(-50%,-50%) rotate('+(Number(tr.rotation)||0)+'rad)';overlay.hidden=false;
  }
  function beginDrag(event,mode,handle){
    const item=selectedItem();if(!item||event.button!==0)return;
    event.preventDefault();event.stopPropagation();snapshot();
    const c=canvas.getBoundingClientRect(),s=stage.getBoundingClientRect(),tr=transformNow(item),sx=c.width/canvas.width,sy=c.height/canvas.height;
    const cx=c.left-s.left+c.width/2+Number(tr.x||0)*sx,cy=c.top-s.top+c.height/2+Number(tr.y||0)*sy;
    drag={pointerId:event.pointerId,mode,handle,item,startX:event.clientX,startY:event.clientY,cx,cy,
      startRotation:read(item,'rotation',Number(item.rotation||0)),startWidth:read(item,'width',500),startHeight:read(item,'height',500),
      scale:Math.max(.001,Number(tr.scale??1)),angle:Math.atan2(event.clientY-cy,event.clientX-cx),sx,sy,rotation:Number(tr.rotation)||0};
    event.currentTarget.setPointerCapture?.(event.pointerId);
    window.addEventListener('pointermove',moveDrag,{passive:false});window.addEventListener('pointerup',endDrag,{once:true});window.addEventListener('pointercancel',endDrag,{once:true});
    document.body.classList.add('mm-transform-dragging');
  }
  function moveDrag(event){
    const d=drag;if(!d||event.pointerId!==d.pointerId)return;event.preventDefault();
    if(d.mode==='rotate'){
      const angle=Math.atan2(event.clientY-d.cy,event.clientX-d.cx);
      const delta=(angle-d.angle)*180/Math.PI;
      setValue(d.item,'rotation',d.startRotation+delta);
    }else{
      const dx=(event.clientX-d.startX)/d.sx,dy=(event.clientY-d.startY)/d.sy,cos=Math.cos(d.rotation),sin=Math.sin(d.rotation);
      const lx=(dx*cos+dy*sin)/d.scale,ly=(-dx*sin+dy*cos)/d.scale;
      const sx=d.handle.includes('w')?-1:1,sy=d.handle.includes('n')?-1:1;
      setValue(d.item,'width',Math.max(1,d.startWidth+sx*2*lx));setValue(d.item,'height',Math.max(1,d.startHeight+sy*2*ly));
    }
    if(!raf)raf=requestAnimationFrame(()=>{raf=0;renderPreview();updateHandles()});
  }
  function endDrag(event){
    if(!drag||event&&event.pointerId!==drag.pointerId)return;
    window.removeEventListener('pointermove',moveDrag);window.removeEventListener('pointerup',endDrag);window.removeEventListener('pointercancel',endDrag);
    drag=null;document.body.classList.remove('mm-transform-dragging');renderTimeline();renderProperties();renderPreview();updateHandles();
  }
  if(canvas&&stage){
    buildOverlay();const oldPreview=renderPreview;
    renderPreview=function(...args){const result=oldPreview.apply(this,args);requestAnimationFrame(updateHandles);return result};
    window.addEventListener('resize',()=>requestAnimationFrame(updateHandles),{passive:true});
    if(typeof ResizeObserver!=='undefined'){const observer=new ResizeObserver(()=>requestAnimationFrame(updateHandles));observer.observe(stage);observer.observe(canvas)}
  }
  const style=document.createElement('style');style.id='mm-ymm-transform-style';
  style.textContent=[
    '.mm-transform-inspector{margin-top:8px!important}',
    '.mm-transform-row{display:grid!important;grid-template-columns:minmax(65px,84px) minmax(0,1fr)!important;gap:8px!important;align-items:center!important}',
    '.mm-transform-controls{display:flex!important;gap:7px!important;align-items:center!important;min-width:0!important}',
    '.mm-transform-controls input[type=range]{flex:1 1 auto!important;min-width:35px!important;width:100%!important}',
    '.mm-transform-controls input[type=number]{flex:0 0 72px!important;width:72px!important;max-width:72px!important}',
    '.mm-transform-overlay{position:absolute;inset:0;z-index:45;pointer-events:none;overflow:visible!important}',
    '.mm-transform-overlay[hidden]{display:none!important}',
    '.mm-transform-bounds{position:absolute;box-sizing:border-box;border:1px solid var(--mm-accent,#4b91d3);outline:1px solid #ffffffaa;pointer-events:none;transform-origin:center center}',
    '.mm-transform-handle{position:absolute;display:block;width:12px;height:12px;min-width:12px;padding:0!important;border:2px solid #fff!important;border-radius:50%!important;background:var(--mm-accent,#2878c7)!important;box-shadow:0 1px 5px #0009!important;pointer-events:auto!important;touch-action:none!important}',
    '.mm-transform-handle.mm-nw{left:-6px;top:-6px}.mm-transform-handle.mm-ne{right:-6px;top:-6px}.mm-transform-handle.mm-sw{left:-6px;bottom:-6px}.mm-transform-handle.mm-se{right:-6px;bottom:-6px}',
    '.mm-transform-handle.mm-top{left:50%;top:-24px;transform:translateX(-50%)}.mm-transform-handle.mm-bottom{left:50%;bottom:-24px;transform:translateX(-50%)}',
    '.mm-transform-handle.mm-left{left:-24px;top:50%;transform:translateY(-50%)}.mm-transform-handle.mm-right{right:-24px;top:50%;transform:translateY(-50%)}',
    'body.mm-transform-dragging,body.mm-transform-dragging *{user-select:none!important;-webkit-user-select:none!important}'
  ].join('\n');
  document.head.append(style);
})();
