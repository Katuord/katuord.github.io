/* Native Canvas implementations for additional YMM-style visual effects.
   Pixel-shader-only operations are clearly separated from true browser effects. */
(() => {
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,Number(v)||0));
  const local=item=>clamp(Number(state.playhead||0)-Number(item.start||0),0,Number(item.dur)||0);
  const value=(item,fx)=>typeof window.mmGetEffectValue==='function'?window.mmGetEffectValue(item,fx,state.playhead):Number(fx.value||0);
  const pending=new WeakMap(),patched=new WeakSet();
  const implemented=[
    '画面内に収まるように拡大縮小','背景画像','注目カメラ','中心位置','円形配置',
    '複製して反転','斜めクリッピング','クリッピング','描画位置','網点境界ぼかし',
    '場面切り替え（ルール画像）','余白追加','描画位置（極座標）','極座標変換',
    '極座標変換（描画位置）','ランダム配置','画像の貼り付け','敷き詰め',
    'メッシュ変形','ディスプレイスメントマップ','モーショントラッキング',
    'シャープ化','遅延エフェクトを描画','プレビュー時にのみ表示'
  ];
  const approximate=['メッシュ変形','ディスプレイスメントマップ','モーショントラッキング','シャープ化','遅延エフェクトを描画','プレビュー時にのみ表示','極座標変換'];
  const hash=text=>{let h=2166136261;for(const ch of String(text||''))h=Math.imul(h^ch.charCodeAt(0),16777619);return h>>>0};
  const random=seed=>{let x=seed>>>0;x^=x<<13;x^=x>>>17;x^=x<<5;return (x>>>0)/4294967296};
  const dimensions=item=>({
    w:Math.max(1,Number(currentValue(item,'width',state.playhead)||item.width||400)),
    h:Math.max(1,Number(currentValue(item,'height',state.playhead)||item.height||240))
  });
  function assetSource(id,item){
    const asset=(typeof findAsset==='function'&&findAsset(id||item.assetId))||(state.assets||[]).find(a=>a.id===(id||item.assetId));
    if(!asset)return null;
    if(asset.kind==='video'&&typeof getMediaVideo==='function'){
      const video=getMediaVideo(asset);
      return video&&video.readyState>=2&&video.videoWidth>0?video:null;
    }
    if(typeof getMediaImage==='function'){
      const image=getMediaImage(asset);
      return image&&image.complete&&image.naturalWidth>0?image:null;
    }
    return null;
  }
  function installRestore(ctx){
    if(patched.has(ctx)||typeof ctx.restore!=='function')return;
    const previousRestore=ctx.restore.bind(ctx);
    const wrapped=function(...args){
      const overlays=pending.get(this);
      if(overlays){
        pending.delete(this);
        const matrix=typeof this.getTransform==='function'?this.getTransform():null;
        const old={alpha:this.globalAlpha,composite:this.globalCompositeOperation,filter:this.filter,fill:this.fillStyle,stroke:this.strokeStyle,lineWidth:this.lineWidth};
        try{
          for(const entry of overlays)paintOverlay(this,entry.item,entry.fx,entry.type);
        }catch(error){console.warn('Additional visual effect skipped',error)}
        if(matrix&&typeof this.setTransform==='function')this.setTransform(matrix);
        this.globalAlpha=old.alpha;this.globalCompositeOperation=old.composite;
        this.filter=old.filter;this.fillStyle=old.fill;this.strokeStyle=old.stroke;this.lineWidth=old.lineWidth;
      }
      return previousRestore(...args);
    };
    try{Object.defineProperty(ctx,'restore',{value:wrapped,writable:true,configurable:true})}
    catch{try{ctx.restore=wrapped}catch{}}
    patched.add(ctx);
  }
  function paintOverlay(ctx,item,fx,type){
    const {w,h}=dimensions(item),opacity=clamp(fx.opacity??value(item,fx),0,100)/100;
    const source=assetSource(fx.assetId,item);
    if(type==='background'){
      if(source){
        const sw=source.videoWidth||source.naturalWidth,sh=source.videoHeight||source.naturalHeight;
        const fit=Math.min(w/sw,h/sh),dw=sw*fit,dh=sh*fit;
        ctx.globalCompositeOperation='destination-over';ctx.globalAlpha*=opacity;
        ctx.drawImage(source,-dw/2,-dh/2,dw,dh);
      }else{
        ctx.globalCompositeOperation='destination-over';ctx.globalAlpha*=opacity;
        ctx.fillStyle=fx.color||'#202124';ctx.fillRect(-w/2,-h/2,w,h);
      }
    }else if(type==='image'&&source){
      const scale=clamp(fx.scale??1,.05,10),dw=w*scale,dh=h*scale;
      ctx.globalCompositeOperation='source-over';ctx.globalAlpha*=opacity;
      ctx.drawImage(source,-dw/2+Number(fx.offsetX||0),-dh/2+Number(fx.offsetY||0),dw,dh);
    }else if(type==='tile'&&source){
      const pattern=ctx.createPattern(source,'repeat');if(!pattern)return;
      const scale=clamp(fx.scale??1,.05,10),spacing=clamp(fx.spacing??0,0,200);
      ctx.globalCompositeOperation='source-atop';ctx.globalAlpha*=opacity;
      ctx.translate(-w/2,-h/2);ctx.scale(scale,scale);ctx.fillStyle=pattern;
      ctx.fillRect(0,0,w/scale+spacing,h/scale+spacing);
      ctx.scale(1/scale,1/scale);ctx.translate(w/2,h/2);
    }else if(type==='flip'&&source){
      const dw=w,dh=h,ox=Number(fx.offsetX||0),oy=Number(fx.offsetY||0);
      ctx.globalCompositeOperation='source-over';ctx.globalAlpha*=opacity;
      const matrix=typeof ctx.getTransform==='function'?ctx.getTransform():null;
      ctx.translate(ox,0);ctx.scale(-1,1);ctx.drawImage(source,-dw/2+ox,-dh/2+oy,dw,dh);ctx.scale(-1,1);ctx.translate(-ox,0);
      if(matrix&&typeof ctx.setTransform==='function')ctx.setTransform(matrix);
    }else if(type==='halftone'){
      const strength=clamp(fx.softness??40,0,100)/100;
      const grad=ctx.createRadialGradient(0,0,Math.min(w,h)*.2,0,0,Math.max(w,h)*.72);
      grad.addColorStop(0,'rgba(0,0,0,0)');grad.addColorStop(.72,'rgba(0,0,0,0)');
      grad.addColorStop(1,'rgba(0,0,0,'+(.1+strength*.48)+')');
      ctx.globalCompositeOperation='source-atop';ctx.fillStyle=grad;ctx.fillRect(-w/2,-h/2,w,h);
    }
  }
  function applyTransforms(ctx,item,fx,progress){
    const {w,h}=dimensions(item),v=value(item,fx),name=fx.name;
    if(name==='画面内に収まるように拡大縮小'){
      const margin=clamp(fx.margin??24,0,500),fit=Math.min((canvas.width-margin*2)/w,(canvas.height-margin*2)/h);
      if(Number.isFinite(fit)&&fit>0)ctx.scale(fit,fit);
    }else if(name==='注目カメラ'){
      const zoom=clamp(fx.zoom??1.5,.1,8),x=Number(fx.targetX||0),y=Number(fx.targetY||0);
      ctx.translate(x,y);ctx.scale(zoom,zoom);ctx.translate(-x,-y);
    }else if(name==='中心位置'){
      ctx.translate(-Number(fx.targetX||0),-Number(fx.targetY||0));
    }else if(name==='円形配置'){
      const angle=(Number(fx.angle||0)+local(item)*Number(fx.speed||0))*Math.PI/180;
      const radius=clamp(fx.radius??180,0,3000);
      ctx.translate(Math.cos(angle)*radius,Math.sin(angle)*radius);
    }else if(name==='描画位置'){
      ctx.translate(Number(fx.offsetX||0),Number(fx.offsetY||0));
    }else if(name==='描画位置（極座標）'||name==='極座標変換（描画位置）'){
      const angle=Number(fx.angle||0)*Math.PI/180,radius=clamp(fx.radius??180,0,3000);
      ctx.translate(Math.cos(angle)*radius,Math.sin(angle)*radius);
    }else if(name==='極座標変換'){
      const angle=Number(fx.angle||0)*Math.PI/180,strength=clamp(fx.strength??50,0,100)/100;
      ctx.rotate(angle*strength);ctx.transform(1,Math.sin(angle)*strength*.35,Math.cos(angle)*strength*.35,1,0,0);
    }else if(name==='ランダム配置'){
      const seed=hash(item.id)+Math.floor(local(item)*8)+Number(fx.seed||1),r=clamp(fx.radius??120,0,2000);
      ctx.translate((random(seed)-.5)*2*r,(random(seed+71)-.5)*2*r);
    }else if(name==='斜めクリッピング'||name==='クリッピング'||name==='場面切り替え（ルール画像）'){
      const p=name==='場面切り替え（ルール画像）'?clamp(fx.transitionProgress??v,0,100)/100:clamp(fx.clipPercent??100,0,100)/100;
      const dir=fx.direction||'left',soft=clamp(fx.softness??0,0,100)/100;
      const amount=p*(dir==='left'||dir==='right'?w:h);
      ctx.beginPath();
      if(name==='斜めクリッピング'){
        const a=Number(fx.clipAngle??35)*Math.PI/180,shift=Math.tan(a)*h;
        if(dir==='right'){ctx.moveTo(w/2,-h/2);ctx.lineTo(w/2,-h/2+amount);ctx.lineTo(-w/2+shift,-h/2+amount);ctx.lineTo(-w/2,-h/2);ctx.closePath()}
        else{ctx.moveTo(-w/2,-h/2);ctx.lineTo(-w/2+amount+shift,-h/2);ctx.lineTo(-w/2+amount-shift,h/2);ctx.lineTo(-w/2,h/2);ctx.closePath()}
      }else if(dir==='right')ctx.rect(w/2-amount,-h/2,amount,h);
      else if(dir==='top')ctx.rect(-w/2,-h/2,w,h*p);
      else if(dir==='bottom')ctx.rect(-w/2,h/2-h*p,w,h*p);
      else ctx.rect(-w/2,-h/2,amount,h);
      ctx.closePath();ctx.clip();
      if(soft>0)ctx.filter='blur('+soft*8+'px)';
    }else if(name==='余白追加'){
      const padding=clamp(fx.padding??40,0,1000),scale=Math.max(.05,Math.min(1,(Math.max(w,h)-padding*2)/Math.max(w,h)));
      ctx.scale(scale,scale);
    }else if(name==='ディスプレイスメントマップ'){
      const amp=clamp(fx.amplitude??18,0,300),freq=clamp(fx.frequency??3,.1,20),phase=(Number(fx.phase||0)+local(item)*90)*Math.PI/180;
      const warp=Math.sin(phase)*amp/Math.max(100,h)*freq;
      ctx.transform(1,warp,-warp,1,0,0);
    }else if(name==='メッシュ変形'){
      const amp=clamp(fx.amplitude??20,0,300),segments=clamp(fx.frequency??4,1,24);
      const phase=(Number(fx.phase||0)+local(item)*60)*Math.PI/180;
      const warp=Math.sin(phase)*amp/Math.max(100,h)/segments;
      ctx.transform(1,warp,-warp*.65,1,0,0);
    }else if(name==='モーショントラッキング'){
      // Manual tracking-point animation is supported; automatic object
      // recognition/tracking requires a separate computer-vision pipeline.
      ctx.translate(Number(fx.targetX||0),Number(fx.targetY||0));
    }else if(name==='シャープ化'){
      const amount=clamp(fx.amount??50,0,100)/100;
      ctx.filter=(ctx.filter&&ctx.filter!=='none'?ctx.filter+' ':'')+'contrast('+(1+amount*.35)+') saturate('+(1+amount*.06)+')';
    }else if(name==='遅延エフェクトを描画'){
      // Time-offset activation for this effect stack; it does not create a
      // frame-feedback buffer (which would require a second per-item render).
      const delay=clamp(fx.delay??.12,.01,2);
      if(local(item)<delay)return false;
      ctx.globalAlpha*=clamp(fx.feedback??45,0,100)/100;
    }
    return true;
  }

  const previousApply=applyCanvasEffects;
  applyCanvasEffects=function(ctx,item,...args){
    const result=previousApply.apply(this,[ctx,item,...args]);
    if(!ctx||!item)return result;
    const active=(item.effects||[]).filter(fx=>fx.enabled!==false);
    const overlays=[];
    for(const fx of active){
      const name=fx.name;
      if(name==='背景画像')overlays.push({item,fx,type:'background'});
      else if(name==='画像の貼り付け')overlays.push({item,fx,type:'image'});
      else if(name==='敷き詰め')overlays.push({item,fx,type:'tile'});
      else if(name==='複製して反転')overlays.push({item,fx,type:'flip'});
      else if(name==='網点境界ぼかし')overlays.push({item,fx,type:'halftone'});
      else applyTransforms(ctx,item,fx);
    }
    if(overlays.length){pending.set(ctx,overlays);installRestore(ctx)}
    return result;
  };

  window.mmCanvasEffectImplementations=implemented.slice();
  window.mmCanvasEffectApproximations=approximate.slice();
  window.mmCanvasEffectUnsupported=['プレビュー時にのみ表示'];
})();
