/* Browser-native implementations for additional YMM-style visual effects.
   This is a real Canvas renderer extension, not just extra picker labels. */
(() => {
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,Number(v)||0));
  const effectValue=(item,fx)=>typeof window.mmGetEffectValue==='function'
    ? window.mmGetEffectValue(item,fx,state.playhead) : Number(fx.value||0);
  const pending=new WeakMap(),patched=new WeakSet();

  function active(item,name){return (item.effects||[]).find(fx=>fx.name===name&&fx.enabled!==false)}
  function seedFrom(value){let n=2166136261;for(const c of String(value||''))n=Math.imul(n^c.charCodeAt(0),16777619);return n>>>0}
  function random(seed){let x=seed>>>0;x^=x<<13;x^=x>>>17;x^=x<<5;return (x>>>0)/4294967296}

  function paintOverlays(ctx,item,effects){
    const w=Math.max(1,Number(currentValue(item,'width',state.playhead)||item.width||400));
    const h=Math.max(1,Number(currentValue(item,'height',state.playhead)||item.height||240));
    for(const fx of effects){
      const v=clamp(effectValue(item,fx),0,100)/100;
      if(v<=0)continue;
      if(fx.name==='背景塗りつぶし'){
        ctx.save();ctx.globalCompositeOperation='destination-over';ctx.globalAlpha*=v;
        ctx.fillStyle=fx.color||item.backgroundFill||'#202124';
        ctx.fillRect(-w/2,-h/2,w,h);ctx.restore();
      }else if(fx.name==='前景塗りつぶし'){
        ctx.save();ctx.globalCompositeOperation='source-atop';
        ctx.globalAlpha*=v;ctx.fillStyle=fx.color||item.foregroundFill||'#ffffff';
        ctx.fillRect(-w/2,-h/2,w,h);ctx.restore();
      }else if(fx.name==='グラデーション'){
        ctx.save();ctx.globalCompositeOperation='source-atop';ctx.globalAlpha*=v;
        const g=ctx.createLinearGradient(-w/2,-h/2,w/2,h/2);
        g.addColorStop(0,fx.colorA||'#ff4b6e');g.addColorStop(1,fx.colorB||'#3b8cff');
        ctx.fillStyle=g;ctx.fillRect(-w/2,-h/2,w,h);ctx.restore();
      }else if(['網点','漫画（スクリーントーン）','網点影','網点影（内側）','網点縁取り'].includes(fx.name)){
        const spacing=Math.max(4,14-v*8),radius=Math.max(.7,spacing*(.12+v*.1));
        ctx.save();ctx.globalCompositeOperation='source-atop';ctx.fillStyle=fx.color||'#111111';
        ctx.globalAlpha*=.35+v*.55;
        for(let y=-h/2+spacing/2;y<h/2;y+=spacing){
          for(let x=-w/2+spacing/2;x<w/2;x+=spacing){
            ctx.beginPath();ctx.arc(x,y,radius,0,Math.PI*2);ctx.fill();
          }
        }
        ctx.restore();
      }else if(fx.name==='パーティクル'||fx.name==='粒子化'||fx.name==='粒子化しながら登場退場'){
        const amount=Math.round(8+v*40),seed=seedFrom(item.id)+Math.floor(Number(state.playhead||0)*12);
        ctx.save();ctx.globalCompositeOperation='source-over';ctx.fillStyle=fx.color||'#b9e8ff';
        for(let i=0;i<amount;i++){
          const rx=random(seed+i*13),ry=random(seed+i*31+7),size=1+random(seed+i*47+3)*(2+v*5);
          const x=(rx-.5)*w*1.25,y=(ry-.5)*h*1.25;
          ctx.globalAlpha=.18+random(seed+i*59)*.55;
          ctx.beginPath();ctx.arc(x,y,size,0,Math.PI*2);ctx.fill();
        }
        ctx.restore();
      }else if(fx.name==='ノイズ'||fx.name==='ノイズ色ずれ'||fx.name==='ノイズ歪み'){
        const amount=Math.round(12+v*90),seed=seedFrom(item.id)+Math.floor(Number(state.playhead||0)*18);
        ctx.save();ctx.globalCompositeOperation='source-atop';
        for(let i=0;i<amount;i++){
          const x=(random(seed+i*7)-.5)*w,y=(random(seed+i*19+2)-.5)*h;
          const size=1+random(seed+i*29)*2;
          ctx.globalAlpha=.1+v*.5;ctx.fillStyle=i%2?'#ffffff':'#111111';
          ctx.fillRect(x,y,size,size);
        }
        ctx.restore();
      }else if(fx.name==='放射光'||fx.name==='ハロ'||fx.name==='グロー'){
        ctx.save();ctx.globalCompositeOperation='source-atop';ctx.globalAlpha*=.18+v*.5;
        const g=ctx.createRadialGradient(0,0,0,0,0,Math.max(w,h)*.72);
        g.addColorStop(0,fx.color||'#ffffff');g.addColorStop(1,'rgba(255,255,255,0)');
        ctx.fillStyle=g;ctx.fillRect(-w/2,-h/2,w,h);ctx.restore();
      }else if(fx.name==='影（内側）'){
        ctx.save();ctx.globalCompositeOperation='source-atop';
        const g=ctx.createRadialGradient(0,0,Math.min(w,h)*.18,0,0,Math.max(w,h)*.72);
        g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(1,'rgba(0,0,0,'+(.12+v*.52)+')');
        ctx.fillStyle=g;ctx.fillRect(-w/2,-h/2,w,h);ctx.restore();
      }
    }
  }

  function installRestore(ctx){
    if(patched.has(ctx))return;
    const native=typeof ctx.restore==='function'?ctx.restore.bind(ctx):null;
    if(!native)return;
    const wrapped=function(){
      const data=pending.get(this);
      if(data){pending.delete(this);try{paintOverlays(this,data.item,data.effects)}catch(error){console.warn('Effect overlay skipped',error)}}
      return native();
    };
    try{Object.defineProperty(ctx,'restore',{value:wrapped,writable:true,configurable:true})}
    catch{try{ctx.restore=wrapped}catch{}}
    patched.add(ctx);
  }

  const baseApply=applyCanvasEffects;
  applyCanvasEffects=function(ctx,item,...args){
    const result=baseApply.call(this,ctx,item,...args);
    if(!item||!ctx)return result;
    installRestore(ctx);
    const effects=(item.effects||[]).filter(fx=>fx.enabled!==false);
    const overlays=effects.filter(fx=>[
      '背景塗りつぶし','前景塗りつぶし','グラデーション','網点','漫画（スクリーントーン）',
      '網点影','網点影（内側）','網点縁取り','パーティクル','粒子化',
      '粒子化しながら登場退場','ノイズ','ノイズ色ずれ','ノイズ歪み','放射光','ハロ','グロー','影（内側）'
    ].includes(fx.name));
    if(overlays.length)pending.set(ctx,{item,effects:overlays});else pending.delete(ctx);

    // Transform-based effects that should work on both vector and raster items.
    for(const fx of effects){
      const v=effectValue(item,fx);
      if(['左右反転','上下反転','上下左右反転'].includes(fx.name)){
        const x=fx.name==='左右反転'||fx.name==='上下左右反転'?-1:1;
        const y=fx.name==='上下反転'||fx.name==='上下左右反転'?-1:1;
        ctx.scale(x,y);
      }else if(fx.name==='傾斜変形'){
        const amount=clamp(v,-100,100)/100;ctx.transform(1,0,amount,1,0,0);
      }else if(fx.name==='回転'){
        ctx.rotate(v*Math.PI/180);
      }else if((fx.name==='角丸め'||fx.name==='図形切り抜き')&&item.type!=='shape'){
        const w=Math.max(1,Number(currentValue(item,'width',state.playhead)||item.width||400));
        const h=Math.max(1,Number(currentValue(item,'height',state.playhead)||item.height||240));
        ctx.beginPath();
        if(fx.name==='図形切り抜き'||fx.shape==='circle')ctx.ellipse(0,0,w/2,h/2,0,0,Math.PI*2);
        else{
          const radius=Math.min(w,h)*clamp(fx.value??30,0,100)/200;
          ctx.roundRect(-w/2,-h/2,w,h,radius);
        }
        ctx.clip();
      }
    }
    return result;
  };

  // Expose a factual capability list for future UI/help. Effects that require
  // shader binaries, a node graph, or native YMM4 plugins remain separate.
  window.mmBrowserEffectImplementations=[
    '背景塗りつぶし','前景塗りつぶし','グラデーション','網点','漫画（スクリーントーン）',
    '網点影','網点影（内側）','網点縁取り','パーティクル','ノイズ',
    '放射光','ハロ','影（内側）','左右反転','上下反転','上下左右反転','傾斜変形','回転','角丸め','図形切り抜き'
  ];
})();