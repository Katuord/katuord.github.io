/* Real-time audio FX for MovieMaker Web.
   Only clips with enabled audio FX enter Web Audio; untouched clips keep the
   native HTMLAudioElement route. */
(() => {
  const AudioContextCtor=window.AudioContext||window.webkitAudioContext;
  if(!AudioContextCtor)return;
  let audioContext=null;
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,Number(v)||0));
  const enabledFx=item=>(item.audioEffects||[]).filter(fx=>fx&&fx.enabled!==false);
  const fxValue=(item,fx)=>typeof window.mmGetEffectValue==='function'
    ? window.mmGetEffectValue(item,fx,state.playhead) : Number(fx.value||0);
  const fxParam=(item,fx,key,fallback)=>typeof window.mmGetEffectParameter==='function'
    ? window.mmGetEffectParameter(item,fx,key,state.playhead) : (fx?.[key]??fallback);
  const byName=(item,name)=>enabledFx(item).filter(fx=>fx.name===name);
  const first=(item,name)=>byName(item,name)[0];
  const val=(item,name,fallback)=>{const fx=first(item,name);return fx?fxValue(item,fx):fallback};
  function getContext(){
    if(!audioContext||audioContext.state==='closed')audioContext=new AudioContextCtor();
    if(audioContext.state==='suspended')audioContext.resume().catch(error=>console.warn('AudioContext resume failed',error));
    return audioContext;
  }
  function curveFor(amount,type){
    const n=2048,curve=new Float32Array(n),drive=1+clamp(amount,0,100)/12;
    for(let i=0;i<n;i++){
      const x=i*2/(n-1)-1;
      if(type==='bit') {const steps=Math.max(2,Math.round(amount||8));curve[i]=Math.round(x*steps)/steps}
      else curve[i]=Math.tanh(x*drive)/Math.tanh(drive);
    }
    return curve;
  }
  function startLfo(ctx,frequency,depth,target,param,offset=0){
    const osc=ctx.createOscillator(),gain=ctx.createGain();
    osc.type='sine';osc.frequency.value=frequency;gain.gain.value=depth;
    if(offset&&param){param.value=offset}
    osc.connect(gain);gain.connect(param||target.gain);osc.start();
    return [osc,gain];
  }
  function makeNoise(ctx,amount,nodes,output){
    const length=ctx.sampleRate*2,buffer=ctx.createBuffer(1,length,ctx.sampleRate),data=buffer.getChannelData(0);
    for(let i=0;i<length;i++)data[i]=Math.random()*2-1;
    const src=ctx.createBufferSource(),gain=ctx.createGain();
    src.buffer=buffer;src.loop=true;gain.gain.value=clamp(amount,0,100)/100*.08;
    src.connect(gain);gain.connect(output);src.start();nodes.push(src,gain);
  }
  function addDelayMix(ctx,input,seconds,feedback,wet,nodes,modulation){
    const dry=ctx.createGain(),delay=ctx.createDelay(2),wetGain=ctx.createGain(),mix=ctx.createGain(),fb=ctx.createGain();
    dry.gain.value=1-clamp(wet,0,100)/100*.55;
    wetGain.gain.value=clamp(wet,0,100)/100*.65;
    delay.delayTime.value=seconds;fb.gain.value=clamp(feedback,0,.85);
    input.connect(dry);dry.connect(mix);
    input.connect(delay);delay.connect(wetGain);wetGain.connect(mix);
    delay.connect(fb);fb.connect(delay);
    if(modulation){const pair=startLfo(ctx,modulation.frequency,modulation.depth,null,delay.delayTime,seconds);nodes.push(...pair)}
    nodes.push(dry,delay,wetGain,mix,fb);
    return mix;
  }
  function addConvolutionReverb(ctx,input,amount,nodes){
    const wet=clamp(amount,0,100)/100;
    const convolver=ctx.createConvolver();
    const duration=1.4+wet*2.4,length=Math.max(1,Math.floor(ctx.sampleRate*duration));
    const impulse=ctx.createBuffer(2,length,ctx.sampleRate);
    const decay=2.2+wet*3.8;
    for(let channel=0;channel<2;channel++){
      const data=impulse.getChannelData(channel);
      for(let i=0;i<length;i++){
        const t=i/length;
        data[i]=(Math.random()*2-1)*Math.pow(1-t,decay);
      }
    }
    convolver.buffer=impulse;
    const dry=ctx.createGain(),wetGain=ctx.createGain(),mix=ctx.createGain();
    dry.gain.value=1-wet*.42;wetGain.gain.value=wet*.78;
    input.connect(dry);input.connect(convolver);
    convolver.connect(wetGain);dry.connect(mix);wetGain.connect(mix);
    nodes.push(convolver,dry,wetGain,mix);
    return mix;
  }
  function addStereoWidth(ctx,input,width,nodes){
    const amount=clamp(width,0,200)/100;
    const splitter=ctx.createChannelSplitter(2),merger=ctx.createChannelMerger(2);
    const leftDirect=ctx.createGain(),leftCross=ctx.createGain(),rightDirect=ctx.createGain(),rightCross=ctx.createGain();
    leftDirect.gain.value=(1+amount)/2;leftCross.gain.value=(1-amount)/2;
    rightDirect.gain.value=(1+amount)/2;rightCross.gain.value=(1-amount)/2;
    input.connect(splitter);
    splitter.connect(leftDirect,0);splitter.connect(leftCross,1);
    splitter.connect(rightDirect,1);splitter.connect(rightCross,0);
    leftDirect.connect(merger,0,0);leftCross.connect(merger,0,0);
    rightDirect.connect(merger,0,1);rightCross.connect(merger,0,1);
    nodes.push(splitter,merger,leftDirect,leftCross,rightDirect,rightCross);
    return merger;
  }
  function buildGraph(source,item){
    const fx=enabledFx(item);if(!fx.length)return null;
    const ctx=getContext(),nodes=[],oscillators=[];
    const mediaSource=ctx.createMediaElementSource(source.el);
    source.mmMediaSource=mediaSource;
    nodes.push(mediaSource);
    let input=mediaSource,pitch=1,envelope=ctx.createGain(),panNode=null;
    const liveEffects=[];
    const watch=(effect,apply)=>liveEffects.push({effect,apply});
    const connect=node=>{input.connect(node);input=node;nodes.push(node);return node};
    // Shared envelope gain keeps timeline fades and audio FX in one graph.
    connect(envelope);envelope.gain.value=1;
    for(const effect of fx){
      const name=effect.name,v=fxValue(item,effect);
      if(name==='音量'){
        const g=ctx.createGain();g.gain.value=clamp(v,0,200)/100;connect(g);
        watch(effect,(value,now)=>g.gain.setTargetAtTime(clamp(value,0,200)/100,now,.015));
      }else if(name==='音量（dB）'){
        const g=ctx.createGain();g.gain.value=Math.pow(10,clamp(v,-60,12)/20);connect(g);
        watch(effect,(value,now)=>g.gain.setTargetAtTime(Math.pow(10,clamp(value,-60,12)/20),now,.015));
      }else if(name==='ラウドネス'){
        const g=ctx.createGain();g.gain.value=Math.pow(10,clamp(v,-24,0)/20);connect(g);
        watch(effect,(value,now)=>g.gain.setTargetAtTime(Math.pow(10,clamp(value,-24,0)/20),now,.015));
      }else if(name==='ノーマライズ'){
        const g=ctx.createGain();g.gain.value=Math.pow(10,clamp(v,-12,0)/20);connect(g);
        watch(effect,(value,now)=>g.gain.setTargetAtTime(Math.pow(10,clamp(value,-12,0)/20),now,.015));
      }else if(name==='パン'){
        panNode=ctx.createStereoPanner();panNode.pan.value=clamp(v,-100,100)/100;connect(panNode);
        watch(effect,(value,now)=>panNode.pan.setTargetAtTime(clamp(value,-100,100)/100,now,.015));
      }else if(['ローパスフィルタ','ハイパスフィルタ','バンドパスフィルタ','ノッチフィルタ','ピークフィルタ','ローシェルフフィルタ','ハイシェルフフィルタ','イコライザー'].includes(name)){
        const f=ctx.createBiquadFilter();
        const frequencies={'ローパスフィルタ':'lowpass','ハイパスフィルタ':'highpass','バンドパスフィルタ':'bandpass','ノッチフィルタ':'notch','ピークフィルタ':'peaking','ローシェルフフィルタ':'lowshelf','ハイシェルフフィルタ':'highshelf','イコライザー':'peaking'};
        f.type=frequencies[name];
        if(name==='イコライザー'){f.frequency.value=1000;f.gain.value=clamp(v,-24,24)}
        else if(name==='ローシェルフフィルタ'){f.frequency.value=250;f.gain.value=clamp(v,-24,24)}
        else if(name==='ハイシェルフフィルタ'){f.frequency.value=5000;f.gain.value=clamp(v,-24,24)}
        else{f.frequency.value=clamp(v,20,20000);if(name==='ピークフィルタ')f.Q.value=1.4}
        connect(f);
        watch(effect,(value,now)=>{
          if(name==='イコライザー'||name==='ローシェルフフィルタ'||name==='ハイシェルフフィルタ')f.gain.setTargetAtTime(clamp(value,-24,24),now,.02);
          else f.frequency.setTargetAtTime(clamp(value,20,20000),now,.02);
        });
      }else if(name==='フィルター'){
        const f=ctx.createBiquadFilter();
        const types=['lowpass','highpass','bandpass','notch','peaking','lowshelf','highshelf'];
        f.type=types.includes(effect.filterType)?effect.filterType:'lowpass';
        f.frequency.value=clamp(v,20,20000);f.Q.value=clamp(fxParam(item,effect,'q',.707),.1,20);
        f.gain.value=clamp(fxParam(item,effect,'gain',0),-24,24);connect(f);
        watch(effect,(value,now)=>{
          f.frequency.setTargetAtTime(clamp(value,20,20000),now,.02);
          f.Q.setTargetAtTime(clamp(fxParam(item,effect,'q',.707),.1,20),now,.02);
          f.gain.setTargetAtTime(clamp(fxParam(item,effect,'gain',0),-24,24),now,.02);
        });
      }else if(name==='コンプレッサー'||name==='リミッター'||name==='サイドチェイン'||name==='ゲート'||name==='エキスパンダー'||name==='デノイズ'||name==='ノイズ除去'||name==='ディエッサー'){
        const c=ctx.createDynamicsCompressor();
        c.threshold.value=name==='リミッター'?-6:name==='ゲート'?-48:name==='ディエッサー'?-28:-24;
        c.knee.value=name==='リミッター'?0:18;c.ratio.value=name==='リミッター'?20:name==='エキスパンダー'?2.5:4;
        c.attack.value=.004;c.release.value=.18;connect(c);
        if(name==='ディエッサー'){const f=ctx.createBiquadFilter();f.type='peaking';f.frequency.value=6500;f.gain.value=-Math.abs(v)/5;connect(f)}
        if(name==='ノイズ除去'||name==='デノイズ'){const f=ctx.createBiquadFilter();f.type='highpass';f.frequency.value=65+v*1.4;connect(f)}
      }else if(name==='ディストーション'||name==='オーバードライブ'||name==='チューブディストーション'){
        const shaper=ctx.createWaveShaper();shaper.curve=curveFor(v,'drive');shaper.oversample='4x';connect(shaper);
      }else if(name==='ビットクラッシャー'){
        const shaper=ctx.createWaveShaper();shaper.curve=curveFor(v,'bit');connect(shaper);
      }else if(name==='エコー'||name==='ディレイ'||name==='瞬間ループ'){
        const seconds=name==='ディレイ'?clamp(v,1,1000)/1000:name==='瞬間ループ'?.12:.24;
        input=addDelayMix(ctx,input,seconds,.32,name==='エコー'?42:28,nodes);
      }else if(name==='リバーブ'){
        input=addConvolutionReverb(ctx,input,v,nodes);
      }else if(name==='コーラス'||name==='フランジャー'||name==='フェイザー'){
        const delay=name==='フランジャー'?.004:name==='フェイザー'?.012:.018;
        input=addDelayMix(ctx,input,delay,.2,clamp(v,0,100),nodes,{frequency:name==='コーラス'?.8: name==='フェイザー'?.35:.2,depth:name==='フランジャー'?.003: .006});
      }else if(name==='トレモロ'||name==='ビブラート'||name==='ロボット化'||name==='音波'){
        if(name==='ビブラート'){
          const delay=ctx.createDelay(.1);delay.delayTime.value=.012;input.connect(delay);input=delay;nodes.push(delay);
          const pair=startLfo(ctx,4+v/30,.001+v/10000,null,delay.delayTime);oscillators.push(...pair);
        }else{
          const g=ctx.createGain();g.gain.value=name==='トレモロ'?.72:name==='ロボット化'?.5:.8;connect(g);
          const osc=ctx.createOscillator(),depth=ctx.createGain();osc.type=name==='ロボット化'?'square':'sine';
          osc.frequency.value=name==='ロボット化'?35: name==='音波'?110:4+v/18;
          depth.gain.value=name==='トレモロ'?.28:name==='ロボット化'?.5:.2;
          osc.connect(depth);depth.connect(g.gain);osc.start();oscillators.push(osc,depth);
        }
      }else if(name==='エンハンサー'){
        const low=ctx.createBiquadFilter();low.type='lowshelf';low.frequency.value=140;low.gain.value=-clamp(v,0,100)/9;connect(low);
        const presence=ctx.createBiquadFilter();presence.type='peaking';presence.frequency.value=2800;presence.Q.value=.85;presence.gain.value=clamp(v,0,100)/7;connect(presence);
        const high=ctx.createBiquadFilter();high.type='highshelf';high.frequency.value=9000;high.gain.value=clamp(v,0,100)/8;connect(high);
        const comp=ctx.createDynamicsCompressor();comp.threshold.value=-22;comp.ratio.value=1.8;comp.attack.value=.012;comp.release.value=.16;connect(comp);
      }else if(name==='ピッチシフト'){
        pitch*=Math.pow(2,clamp(v,-12,12)/12);
      }else if(name==='タイムストレッチ'){
        pitch*=clamp(v,.25,4);
      }else if(name==='ステレオ幅'){
        input=addStereoWidth(ctx,input,v,nodes);
      }else if(name==='左右反転'){
        const splitter=ctx.createChannelSplitter(2),merger=ctx.createChannelMerger(2);
        input.connect(splitter);splitter.connect(merger,0,1);splitter.connect(merger,1,0);
        input=merger;nodes.push(splitter,merger);
      }else if(name==='逆位相'){
        const g=ctx.createGain();g.gain.value=-1;connect(g);
      }else if(name==='チャンネルミキサー'){
        const g=ctx.createGain();g.gain.value=clamp(v,0,200)/100;connect(g);
      }else if(name==='ノイズ'){
        const mix=ctx.createGain();input.connect(mix);makeNoise(ctx,v,nodes,mix);input=mix;nodes.push(mix);
      }else if(name==='フェードイン'||name==='フェードアウト'){
        // Applied continuously by the playback loop below.
      }else if(name==='ボイスチェンジャー'||name==='フォルマント'){
        const f=ctx.createBiquadFilter();f.type='peaking';f.frequency.value=name==='フォルマント'?1200:1800;
        f.Q.value=1.2;f.gain.value=clamp(v,-12,12)*1.5;connect(f);
      }
    }
    const output=ctx.createGain();input.connect(output);output.connect(ctx.destination);nodes.push(output);
    const graph={ctx,nodes,oscillators,envelope,output,pitch,liveEffects,noise:fx.some(f=>f.name==='ノイズ'),disconnected:false};
    source.el.playbackRate=clamp(Number(source.el.playbackRate||1)*pitch,.0625,16);
    return graph;
  }
  function attach(source){
    const item=source.item;if(!item||!enabledFx(item).length||source.mmAudioGraph)return;
    try{
      source.mmAudioGraph=buildGraph(source,item);
      source.mmPitchMultiplier=source.mmAudioGraph?.pitch||1;
    }catch(error){
      console.warn('Audio FX bypassed safely:',item.title,error);
      // If a media source was created before a node failed, connect it dry.
      try{if(source.mmMediaSource)source.mmMediaSource.connect(getContext().destination)}catch{}
    }
  }
  const baseSync=syncAudioPlayback;
  syncAudioPlayback=function(...args){
    const result=baseSync.apply(this,args);
    // The legacy player creates one Audio element per eligible timeline item.
    // Recreate the same ordered list so each Web Audio graph receives its
    // owning clip and can evaluate that clip's effect keyframes during playback.
    const audioItems=(state.items||[])
      .filter(item=>['audio','voice','video'].includes(item.type))
      .filter(item=>item.assetId&&!item.muted&&Number(item.start||0)+Number(item.dur||0)>Number(state.playhead||0));
    let sourceIndex=0;
    for(const item of audioItems){
      const asset=typeof findAsset==='function'?findAsset(item.assetId):null;
      if(!asset||!asset.data)continue;
      const source=playSources[sourceIndex++];
      if(!source)continue;
      source.item=item;
      attach(source);
    }
    return result;
  };
  const baseStopAudio=stopAudioPlayback;
  stopAudioPlayback=function(...args){
    for(const source of playSources||[]){
      const graph=source.mmAudioGraph;if(!graph||graph.disconnected)continue;
      graph.disconnected=true;
      try{graph.oscillators.forEach(node=>{try{node.stop?.()}catch{};try{node.disconnect?.()}catch{}})}catch{}
      try{graph.nodes.forEach(node=>{try{node.disconnect?.()}catch{}})}catch{}
    }
    return baseStopAudio.apply(this,args);
  };
  const basePlayLoop=playLoop;
  let lastAudioFxTick=0;
  playLoop=function(now){
    const result=basePlayLoop.apply(this,arguments);
    if(!playing)return result;
    const stamp=Number(now)||performance.now();if(stamp-lastAudioFxTick<1000/30)return result;
    lastAudioFxTick=stamp;
    for(const source of playSources||[]){
      const graph=source.mmAudioGraph,item=source.item;if(!graph||!item)continue;
      try{
        const local=Math.max(0,Number(state.playhead)-Number(item.start||0));
        let envelope=1;
        for(const fx of enabledFx(item)){
          const v=fxValue(item,fx);
          if(fx.name==='フェードイン')envelope*=clamp(local/Math.max(.01,v||.5),0,1);
          if(fx.name==='フェードアウト')envelope*=clamp((Number(item.dur||0)-local)/Math.max(.01,v||.5),0,1);
        }
        graph.envelope.gain.setTargetAtTime(envelope,graph.ctx.currentTime,.015);
        for(const entry of graph.liveEffects||[]){
          try{entry.apply(fxValue(item,entry.effect),graph.ctx.currentTime)}catch(error){console.warn('Audio effect automation skipped',entry.effect?.name,error)}
        }
        let livePitch=1;
        for(const fx of enabledFx(item)){
          if(fx.name==='ピッチシフト')livePitch*=Math.pow(2,clamp(fxValue(item,fx),-12,12)/12);
          else if(fx.name==='タイムストレッチ')livePitch*=clamp(fxValue(item,fx),.25,4);
        }
        const globalRate=clamp(Number(document.querySelector('#playSpeed')?.value||1),.1,4);
        const base=clamp(Number(currentValue(item,'speed',state.playhead)||1)*globalRate*livePitch,.0625,16);
        if(Math.abs(source.el.playbackRate-base)>.001)source.el.playbackRate=base;
      }catch{}
    }
    return result;
  };
  window.addEventListener('pagehide',()=>{try{audioContext?.close()}catch{}},{once:true});
})();