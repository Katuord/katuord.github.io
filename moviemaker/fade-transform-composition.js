/* Keep keyframed numeric transforms active while the built-in item
   entrance/exit transition is set to Fade. The transition controls opacity;
   it must not suppress x/y/scale/rotation/size keyframes. */
(() => {
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,Number(v)||0));
  const frame=()=>1/Math.max(1,Number(state.fps)||30);
  const local=(item,time)=>clamp(Number(time??state.playhead??0)-Number(item.start||0),0,Math.max(0,Number(item.dur)||0));
  const numericKeys=new Set(['x','y','width','height','scale','rotation','opacity','volume','pan','speed','vertexCount','roundness','strokeWidth']);
  const hasCurve=(item,key)=>Array.isArray(item?.points?.[key])&&item.points[key].length>=2;

  function curveValue(item,key,time,fallback){
    const pts=item.points[key].slice().sort((a,b)=>Number(a.t)-Number(b.t));
    const t=local(item,time);
    if(t<=Number(pts[0].t||0))return Number(pts[0].v??fallback);
    if(t>=Number(pts[pts.length-1].t||0))return Number(pts[pts.length-1].v??fallback);
    let i=0;while(i<pts.length-2&&t>Number(pts[i+1].t))i++;
    const a=pts[i],b=pts[i+1],span=Math.max(.000001,Number(b.t)-Number(a.t));
    const u=clamp((t-Number(a.t))/span,0,1);
    let eased=u;
    try{if(typeof easeValue==='function')eased=easeValue(a.ease||'linear',u,a.c1,a.c2)}catch{}
    return Number(a.v??fallback)+(Number(b.v??fallback)-Number(a.v??fallback))*eased;
  }
  function transitionFade(item,time){
    const t=local(item,time),duration=Math.max(.01,Number(item.dur)||.01);
    let alpha=1;
    if(item.enterAnim==='フェード'){
      const span=clamp(Number(item.enterDuration??.5),.01,duration);
      const p=clamp(t/span,0,1);
      let e=p;try{if(typeof easeValue==='function')e=easeValue(item.enterEase||'easeOut',p)}catch{}
      alpha*=e;
    }
    if(item.exitAnim==='フェード'){
      const span=clamp(Number(item.exitDuration??.5),.01,duration);
      const p=clamp((t-(duration-span))/span,0,1);
      let e=p;try{if(typeof easeValue==='function')e=easeValue(item.exitEase||'easeIn',p)}catch{}
      alpha*=1-e;
    }
    return clamp(alpha,0,1);
  }

  const previousCurrentValue=currentValue;
  currentValue=function(item,prop,time=state.playhead){
    if(item&&numericKeys.has(prop)&&hasCurve(item,prop)){
      const fallback=Number(item[prop]??0);
      const value=curveValue(item,prop,time,fallback);
      if(prop==='opacity')return value*transitionFade(item,time);
      return value;
    }
    const value=previousCurrentValue.call(this,item,prop,time);
    // Recompute this envelope once for static opacity too, so Fade is still
    // applied exactly once if the legacy currentValue chain is replaced.
    if(prop==='opacity'&&item&&(item.enterAnim==='フェード'||item.exitAnim==='フェード')){
      const raw=Number(item.opacity??100);
      return (Number.isFinite(Number(value))?Number(value):raw)*transitionFade(item,time);
    }
    return value;
  };

  const previousTransform=itemPreviewTransform;
  itemPreviewTransform=function(item,items,time=state.playhead){
    if(!item||!item.points||!Object.keys(item.points).some(key=>numericKeys.has(key)&&hasCurve(item,key))){
      return previousTransform.call(this,item,items,time);
    }
    // Rebuild the non-keyframed baseline through the same existing renderer.
    // This retains the Fade envelope, effect-stack transforms, slides, zoom,
    // blur, and other transitions without letting them cancel property curves.
    const staticItem={...item,points:{}};
    const result=previousTransform.call(this,staticItem,items,time)||{};
    const applyDelta=(key,field,convert=value=>value)=>{
      if(!hasCurve(item,key))return;
      const base=Number(item[key]??(key==='scale'||key==='opacity'?100:0));
      const animated=curveValue(item,key,time,base);
      if(!Number.isFinite(animated))return;
      const delta=convert(animated-base);
      result[field]=(Number(result[field])||0)+delta;
    };
    applyDelta('x','x');
    applyDelta('y','y');
    applyDelta('rotation','rotation',v=>v*Math.PI/180);
    if(hasCurve(item,'scale')){
      const base=Number(item.scale??100),animated=curveValue(item,'scale',time,base);
      const ratio=Math.abs(base)>1e-6?animated/base:animated/100;
      result.scale=(Number(result.scale)||1)*ratio;
    }
    if(hasCurve(item,'opacity')){
      const base=Number(item.opacity??100),animated=curveValue(item,'opacity',time,base);
      const ratio=Math.abs(base)>1e-6?animated/base:animated/100;
      result.opacity=(Number(result.opacity??100))*ratio;
    }
    return result;
  };

  // Inform the UI renderer that the non-effect transition and property curves
  // are composed independently; the built-in Fade does not replace keyframes.
  window.mmFadeKeepsTransformKeyframes=true;
})();
