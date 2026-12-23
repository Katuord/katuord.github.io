/* YMM4-style background fill renderer.
   Transparent-content bounds, signed padding, brush patterns, blend modes,
   and Background Only are rendered in the item draw pass. */
(() => {
  if (typeof applyCanvasEffects !== 'function') return;
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,Number(v)||0));
  const imageBoundsCache=new WeakMap(),textBoundsCache=new Map(),brushCache=new Map();
  const measure=document.createElement('canvas').getContext('2d');
  const blendModes=new Set(['source-over','multiply','screen','overlay','darken','lighten','color-dodge','color-burn','hard-light','soft-light','difference','exclusion','hue','saturation','color','luminosity','lighter']);

  function textBounds(item,w,h){
    const text=String(item.text??item.title??'');if(!text)return null;
    const family=String(item.fontFamily||'Noto Sans JP');
    const safe=/^(serif|sans-serif|monospace|cursive|fantasy|system-ui)$/i.test(family)?family:'"'+family.replace(/"/g,'')+'"';
    const size=Math.max(1,Number(item.fontSize)||72),weight=String(item.fontWeight||'700');
    const font=(item.fontStyle==='italic'?'italic':'normal')+' '+weight+' '+size+'px '+safe+', sans-serif';
    const lh=size*clamp(item.lineHeight??1.22,.8,2.5);
    const key=[text,font,w,h,lh,item.textAlign,item.outline].join('|');
    const old=textBoundsCache.get(item);if(old?.key===key)return old.bounds;
    measure.font=font;measure.textBaseline='middle';measure.textAlign=['left','center','right'].includes(item.textAlign)?item.textAlign:'center';
    const lines=[];
    for(const source of text.split('\n')){
      let line='';for(const ch of source){const next=line+ch;if(line&&measure.measureText(next).width>w){lines.push(line);line=ch}else line=next}lines.push(line);
    }
    const visible=lines.slice(0,Math.max(1,Math.floor(h/lh))),startY=-(visible.length-1)*lh/2;
    const x=measure.textAlign==='left'?-w/2:measure.textAlign==='right'?w/2:0;
    const stroke=Math.max(0,Number(item.outline)||0);
    let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
    visible.forEach((line,i)=>{
      const m=measure.measureText(line),y=startY+i*lh;
      const l=Number.isFinite(m.actualBoundingBoxLeft)?m.actualBoundingBoxLeft:m.width/2;
      const r=Number.isFinite(m.actualBoundingBoxRight)?m.actualBoundingBoxRight:m.width/2;
      const a=Number.isFinite(m.actualBoundingBoxAscent)?m.actualBoundingBoxAscent:size*.8;
      const d=Number.isFinite(m.actualBoundingBoxDescent)?m.actualBoundingBoxDescent:size*.2;
      left=Math.min(left,x-l-stroke);right=Math.max(right,x+r+stroke);
      top=Math.min(top,y-a-stroke);bottom=Math.max(bottom,y+d+stroke);
    });
    const bounds=Number.isFinite(left)?{left,top,right,bottom}:null;
    textBoundsCache.set(item,{key,bounds});if(textBoundsCache.size>500)textBoundsCache.clear();
    return bounds;
  }

  function alphaBounds(image){
    if(!image||!image.complete||!image.naturalWidth||!image.naturalHeight)return null;
    if(imageBoundsCache.has(image))return imageBoundsCache.get(image);
    let bounds=null;
    try{
      const size=128,c=document.createElement('canvas');c.width=size;c.height=size;
      const cx=c.getContext('2d',{willReadFrequently:true});cx.drawImage(image,0,0,size,size);
      const data=cx.getImageData(0,0,size,size).data;
      let x0=size,y0=size,x1=-1,y1=-1;
      for(let y=0;y<size;y++)for(let x=0;x<size;x++)if(data[(y*size+x)*4+3]>8){
        x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);
      }
      if(x1>=x0&&y1>=y0)bounds={left:x0/size,top:y0/size,right:(x1+1)/size,bottom:(y1+1)/size};
    }catch(error){console.warn('Background fill alpha scan skipped',error)}
    imageBoundsCache.set(image,bounds);return bounds;
  }

  function boundsFor(item,w,h){
    if(item.type==='text'||item.type==='voice')return textBounds(item,w,h);
    if(item.type==='image'){
      const asset=typeof findAsset==='function'?findAsset(item.assetId):null;
      const img=asset&&typeof getMediaImage==='function'?getMediaImage(asset):null,b=alphaBounds(img);
      if(b)return {left:-w/2+b.left*w,top:-h/2+b.top*h,right:-w/2+b.right*w,bottom:-h/2+b.bottom*h};
    }
    return {left:-w/2,top:-h/2,right:w/2,bottom:h/2};
  }

  function brush(ctx,fx,r){
    const a=fx.color||'#202124',b=fx.color2||'#30343b',kind=String(fx.pattern||'solid');
    const x=r.left,y=r.top,w=Math.max(1,r.right-r.left),h=Math.max(1,r.bottom-r.top);
    if(kind==='linear'){
      const angle=(Number(fx.patternAngle)||0)*Math.PI/180,cx=x+w/2,cy=y+h/2,dx=Math.cos(angle)*w/2,dy=Math.sin(angle)*h/2;
      const g=ctx.createLinearGradient(cx-dx,cy-dy,cx+dx,cy+dy);g.addColorStop(0,a);g.addColorStop(1,b);return g;
    }
    if(kind==='radial'){
      const cx=x+w/2,cy=y+h/2,g=ctx.createRadialGradient(cx,cy,0,cx,cy,Math.max(w,h)/2);g.addColorStop(0,a);g.addColorStop(1,b);return g;
    }
    if(kind==='image'){
      const asset=typeof findAsset==='function'?findAsset(fx.assetId):null,img=asset&&typeof getMediaImage==='function'?getMediaImage(asset):null;
      if(img&&img.complete&&img.naturalWidth){const p=ctx.createPattern(img,'repeat');try{if(p?.setTransform&&typeof DOMMatrix==='function')p.setTransform(new DOMMatrix().scale(clamp(fx.patternScale??1,.05,20)))}catch{}if(p)return p}
      return a;
    }
    if(['stripes','dots','grid'].includes(kind)){
      const spacing=Math.round(clamp(fx.patternSpacing??24,4,256)),width=clamp(fx.patternSize??3,1,spacing/2);
      const key=[kind,a,b,spacing,width,Number(fx.patternAngle)||0].join('|');let tile=brushCache.get(key);
      if(!tile){
        tile=document.createElement('canvas');tile.width=spacing;tile.height=spacing;
        const t=tile.getContext('2d');t.fillStyle=b;t.fillRect(0,0,spacing,spacing);t.fillStyle=a;t.strokeStyle=a;
        if(kind==='dots'){t.beginPath();t.arc(spacing/2,spacing/2,width*1.25,0,Math.PI*2);t.fill()}
        else if(kind==='grid'){t.lineWidth=width;t.beginPath();t.moveTo(0,0);t.lineTo(spacing,0);t.moveTo(0,0);t.lineTo(0,spacing);t.stroke()}
        else{t.lineWidth=width;t.beginPath();t.moveTo(spacing/2,0);t.lineTo(spacing/2,spacing);t.stroke()}
        brushCache.set(key,tile);if(brushCache.size>80)brushCache.delete(brushCache.keys().next().value);
      }
      const p=ctx.createPattern(tile,'repeat');
      try{const angle=Number(fx.patternAngle)||0;if(p?.setTransform&&angle&&typeof DOMMatrix==='function')p.setTransform(new DOMMatrix().rotate(angle))}catch{}
      return p||a;
    }
    return a;
  }

  function drawFill(ctx,item,fx){
    const w=Math.max(1,Number(currentValue(item,'width',state.playhead)??item.width??400));
    const h=Math.max(1,Number(currentValue(item,'height',state.playhead)??item.height??240));
    const b=boundsFor(item,w,h);if(!b)return false;
    const padding=clamp(fx.padding??0,-4000,4000);
    const r={left:b.left-padding,top:b.top-padding,right:b.right+padding,bottom:b.bottom+padding};
    if(r.right<=r.left||r.bottom<=r.top)return false;
    const intensity=clamp(typeof window.mmGetEffectValue==='function'?window.mmGetEffectValue(item,fx,state.playhead):(fx.value??100),0,100)/100;
    const opacity=clamp(fx.opacity??100,0,100)/100;if(intensity<=0||opacity<=0)return false;
    const priorFilter=ctx.filter;
    ctx.save();
    try{
      ctx.filter='none';
      const mode=String(fx.blendMode||'source-over');ctx.globalCompositeOperation=blendModes.has(mode)?mode:'source-over';
      ctx.globalAlpha*=intensity*opacity;ctx.fillStyle=brush(ctx,fx,r);
      ctx.fillRect(r.left,r.top,r.right-r.left,r.bottom-r.top);
    }finally{ctx.restore();if(priorFilter!==undefined)ctx.filter=priorFilter}
    return true;
  }

  const previousApply=applyCanvasEffects;
  applyCanvasEffects=function(ctx,item,...args){
    if(!ctx||!item)return previousApply.apply(this,[ctx,item,...args]);
    const fills=Array.from(item.effects||[]).filter(fx=>fx.name==='背景塗りつぶし'&&fx.enabled!==false);
    if(!fills.length)return previousApply.apply(this,[ctx,item,...args]);
    const flags=fills.map(fx=>[fx,fx.enabled]);flags.forEach(([fx])=>{fx.enabled=false});
    let result;
    try{result=previousApply.apply(this,[ctx,item,...args])}
    finally{flags.forEach(([fx,enabled])=>{fx.enabled=enabled})}
    let drew=false,backgroundOnly=false;
    for(const fx of fills){try{if(drawFill(ctx,item,fx)){drew=true;backgroundOnly=backgroundOnly||!!fx.backgroundOnly}}catch(error){console.error('Background fill failed',error)}}
    if(drew&&backgroundOnly&&window.__mmBackgroundOnlyIds instanceof Set)window.__mmBackgroundOnlyIds.add(item.id);
    return result;
  };

  const bgDefaults={color:'#202124',color2:'#30343b',opacity:100,padding:0,pattern:'solid',patternAngle:0,patternSpacing:24,patternSize:3,patternScale:1,blendMode:'source-over',backgroundOnly:false};
  function normalizeBackgroundFillParameters(){
    if(!Array.isArray(state?.items))return;
    for(const item of state.items)for(const fx of item.effects||[]){
      if(fx.name!=='背景塗りつぶし')continue;
      for(const [key,value] of Object.entries(bgDefaults))if(fx[key]===undefined)fx[key]=value;
    }
  }
  normalizeBackgroundFillParameters();
  if(typeof renderProperties==='function'){
    const priorRenderProperties=renderProperties;
    renderProperties=function(...args){
      normalizeBackgroundFillParameters();
      return priorRenderProperties.apply(this,args);
    };
  }

  if(typeof renderPreview==='function'){
    const oldRenderPreview=renderPreview;
    renderPreview=function(...args){
      const prior=window.__mmBackgroundOnlyIds;window.__mmBackgroundOnlyIds=new Set();
      try{return oldRenderPreview.apply(this,args)}
      finally{window.__mmBackgroundOnlyIds=prior||null}
    };
  }
  window.mmYmm4BackgroundFill={parameters:['color','color2','opacity','padding','pattern','patternAngle','patternSpacing','patternSize','assetId','patternScale','blendMode','backgroundOnly'],patterns:['solid','linear','radial','stripes','dots','grid','image'],blendModes:Array.from(blendModes)};
})();