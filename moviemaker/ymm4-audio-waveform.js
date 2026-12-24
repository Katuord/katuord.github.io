/* MovieMaker Web — YMM4-style audio waveform and audio-reactive waveform figure. */
(() => {
  'use strict';
  const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>Array.from(r.querySelectorAll(s));
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,Number(v)||0));
  const audioTypes=new Set(['audio','voice','video']);
  const decoded=new WeakMap(), pending=new WeakMap(), frameMemo=new WeakMap(), lastFrame=new WeakMap(), smoothState=new WeakMap(), originalRoundRect=new WeakMap();
  let decodeCtx=null;

  function getContext(){
    const C=window.AudioContext||window.webkitAudioContext;
    if(!C)return null;
    if(!decodeCtx||decodeCtx.state==='closed')decodeCtx=new C();
    return decodeCtx;
  }
  function getAsset(id){
    if(typeof findAsset==='function'){const a=findAsset(id);if(a)return a;}
    return (state.assets||[]).find(a=>String(a.id)===String(id))||null;
  }
  function sourceOf(a){return a&&(a.data||a.dataUrl||a.src||a.url||a.objectUrl)||'';}
  function createPeaks(buffer,bins=4096){
    const min=new Float32Array(bins),max=new Float32Array(bins);
    min.fill(1);max.fill(-1);
    for(let ch=0;ch<Math.max(1,buffer.numberOfChannels);ch++){
      const channel=buffer.getChannelData(ch),length=channel.length;
      for(let b=0;b<bins;b++){
        const from=Math.floor(b*length/bins),to=Math.max(from+1,Math.floor((b+1)*length/bins));
        const span=Math.max(1,to-from),probes=Math.min(128,span);
        let lo=1,hi=-1;
        for(let j=0;j<probes;j++){
          const i=from+Math.floor(j*Math.max(0,span-1)/Math.max(1,probes-1));
          const v=channel[i]||0;if(v<lo)lo=v;if(v>hi)hi=v;
        }
        if(lo<min[b])min[b]=lo;if(hi>max[b])max[b]=hi;
      }
    }
    for(let i=0;i<bins;i++)if(min[i]===1&&max[i]===-1)min[i]=max[i]=0;
    return {buffer,min,max,bins,duration:buffer.duration,sampleRate:buffer.sampleRate};
  }
  async function decodeAsset(asset){
    if(!asset)return null;
    if(decoded.has(asset))return decoded.get(asset);
    if(pending.has(asset))return pending.get(asset);
    const src=sourceOf(asset),ctx=getContext();if(!src||!ctx)return null;
    const work=(async()=>{
      try{
        const response=await fetch(src);if(!response.ok)throw new Error('音声データを読み込めません');
        const bytes=await response.arrayBuffer();
        if(bytes.byteLength>120*1024*1024)throw new Error('波形解析の上限サイズを超えています');
        const buffer=await ctx.decodeAudioData(bytes.slice(0)),result=createPeaks(buffer);
        decoded.set(asset,result);return result;
      }catch(e){console.warn('Audio waveform decode failed',asset.name||asset.id,e);decoded.set(asset,null);return null;}
      finally{pending.delete(asset);}
    })();
    pending.set(asset,work);return work;
  }
  window.mmDecodeAudioAsset=id=>decodeAsset(getAsset(id));
  window.mmGetAudioWaveData=id=>decoded.get(getAsset(id))||null;

  function speedOf(item){
    try{if(typeof currentValue==='function')return clamp(currentValue(item,'speed',state.playhead)||1,.0625,16);}catch{}
    return clamp(item.speed??1,.0625,16);
  }
  function itemTime(item,t){return Math.max(0,Number(item.inPoint||0)+(t-Number(item.start||0))*speedOf(item));}
  function sourceClips(wave){
    const mode=wave.waveSourceMode||'timeline',all=(state.items||[]).filter(i=>audioTypes.has(i.type)&&i.assetId&&!i.muted);
    if(mode==='asset'){
      const a=getAsset(wave.waveAssetId);
      return a?[{id:'visualizer-'+a.id,type:'audio',assetId:a.id,start:Number(wave.start||0),dur:Number(wave.dur||1),inPoint:0,speed:1}]:[];
    }
    if(mode==='scene'){
      const scene=String(wave.waveScene||state.scene||'メイン');
      return all.filter(i=>String(i.scene||'メイン')===scene);
    }
    const scene=String(wave.scene||state.scene||'メイン');
    return all.filter(i=>!i.scene||String(i.scene)===scene);
  }
  function sourceGain(item,time){
    let raw=50;
    try{if(typeof currentValue==='function')raw=currentValue(item,'volume',time)??item.volume??50;else raw=item.volume??50;}catch{raw=item.volume??50;}
    let gain=Number(raw)>1.5?Number(raw)/100:Number(raw);
    const local=Math.max(0,time-Number(item.start||0)),duration=Math.max(.001,Number(item.dur||1));
    const fadeIn=Number(item.fadeIn)||0,fadeOut=Number(item.fadeOut)||0;
    if(fadeIn>0)gain*=clamp(local/fadeIn,0,1);
    if(fadeOut>0)gain*=clamp((duration-local)/fadeOut,0,1);
    for(const fx of item.audioEffects||[]){
      if(!fx||fx.enabled===false)continue;
      const v=typeof window.mmGetEffectValue==='function'?window.mmGetEffectValue(item,fx,time):fx.value;
      if(fx.name==='音量')gain*=clamp(v??100,0,200)/100;
      else if(fx.name==='音量（dB）')gain*=Math.pow(10,clamp(v??0,-60,24)/20);
      else if(fx.name==='フェードイン')gain*=clamp(local/Math.max(.01,Number(v)||.5),0,1);
      else if(fx.name==='フェードアウト')gain*=clamp((duration-local)/Math.max(.01,Number(v)||.5),0,1);
    }
    return clamp(gain,0,100);
  }
  async function readSourceFrame(wave,count=512){
    const mode=wave.waveSourceMode||'timeline',time=Number(state.playhead||0);
    const samples=new Float32Array(count);let hits=0,sampleRate=48000;
    for(const clip of sourceClips(wave)){
      const asset=getAsset(clip.assetId);if(!asset)continue;
      const data=await decodeAsset(asset);if(!data?.buffer)continue;
      if(mode!=='asset'&&(time<Number(clip.start||0)||time>Number(clip.start||0)+Number(clip.dur||0)))continue;
      const b=data.buffer,channels=Math.max(1,b.numberOfChannels||1);
      const at=mode==='asset'?Math.max(0,Math.max(0,time-Number(wave.start||0))+Number(clip.inPoint||0)):itemTime(clip,time);
      const center=Math.floor(at*b.sampleRate),stride=Math.max(1,Math.floor(b.sampleRate*.045/count));
      const channelData=Array.from({length:channels},(_,c)=>b.getChannelData(c));
      for(let i=0;i<count;i++){
        const index=center+(i-Math.floor(count/2))*stride;if(index<0||index>=b.length)continue;
        let v=0;for(let c=0;c<channels;c++)v+=channelData[c][index]||0;
        samples[i]+=(v/channels)*sourceGain(clip,time);
      }
      sampleRate=b.sampleRate;hits++;
    }
    if(hits>1){const k=1/Math.sqrt(hits);for(let i=0;i<count;i++)samples[i]*=k;}
    return {samples,sampleRate,hits,time};
  }
  function fft(samples){
    const n=samples.length,re=new Float32Array(n),im=new Float32Array(n);
    for(let i=0;i<n;i++)re[i]=(samples[i]||0)*(.5-.5*Math.cos(2*Math.PI*i/(n-1)));
    for(let i=1,j=0;i<n;i++){let bit=n>>1;for(;j&bit;bit>>=1)j^=bit;j^=bit;if(i<j){const t=re[i];re[i]=re[j];re[j]=t;}}
    for(let size=2;size<=n;size<<=1){
      const half=size>>1,step=-2*Math.PI/size;
      for(let start=0;start<n;start+=size)for(let j=0;j<half;j++){
        const a=step*j,wr=Math.cos(a),wi=Math.sin(a),k=start+j,l=k+half;
        const tr=wr*re[l]-wi*im[l],ti=wr*im[l]+wi*re[l];
        re[l]=re[k]-tr;im[l]=im[k]-ti;re[k]+=tr;im[k]+=ti;
      }
    }
    const out=new Float32Array(n/2);
    for(let i=1;i<n/2;i++)out[i]=Math.hypot(re[i],im[i])/(n/2);
    return out;
  }
  function spectrum(frame,item){
    const mags=fft(frame.samples),n=Math.round(clamp(item.waveResolution??64,8,256));
    const low=clamp(item.waveFrequencyMin??40,10,frame.sampleRate/2-2),high=clamp(item.waveFrequencyMax??16000,low+1,frame.sampleRate/2);
    const l0=Math.log(low),l1=Math.log(high),shift=(clamp(item.waveFrequencyPosition??50,0,100)/100-.5)*(l1-l0)*.7;
    const values=new Float32Array(n);
    for(let i=0;i<n;i++){
      const fa=Math.exp(l0+shift+(l1-l0)*i/n),fb=Math.exp(l0+shift+(l1-l0)*(i+1)/n);
      const a=Math.max(1,Math.floor(fa*mags.length*2/frame.sampleRate)),b=Math.max(a+1,Math.ceil(fb*mags.length*2/frame.sampleRate));
      let peak=0;for(let k=a;k<=b&&k<mags.length;k++)peak=Math.max(peak,mags[k]);
      values[i]=clamp(Math.pow(peak,.38)*7.5,0,1);
    }
    const smoothing=clamp(item.waveSmoothing??25,0,100)/100,old=smoothState.get(item);
    // 100% smoothing must still react to incoming audio; use a bounded
    // attack/release filter rather than freezing the previous frame entirely.
    if(old&&old.length===n){
      const attack=Math.max(.18,1-smoothing*.82);
      const release=Math.max(.09,attack*.55);
      for(let i=0;i<n;i++){
        const target=values[i],previous=old[i],follow=target>previous?attack:release;
        values[i]=previous+(target-previous)*follow;
      }
    }
    smoothState.set(item,values);return values;
  }
  function bars(ctx,item,x,y,w,h,values){
    const n=values.length,cell=w/n,rawGap=clamp(item.waveGap??22,0,100),gap=item.waveStyle==='box'?clamp(.08+rawGap*.006,0,.68):clamp(.15+rawGap*.006,0,.75),bw=Math.max(.8,cell*(1-gap)),dir=item.waveDirection||'both';
    const baseline=dir==='top'?y+h:dir==='bottom'?y:y+h/2;
    for(let i=0;i<n;i++){
      const amp=clamp(values[i],0,1)*h*.48*clamp(item.waveThickness??72,1,100)/100;
      const top=dir==='bottom'?baseline:baseline-amp;
      const bottom=dir==='top'?baseline:dir==='bottom'?baseline+amp:baseline+amp;
      ctx.rect(x+i*cell+(cell-bw)/2,top,bw,Math.max(.7,bottom-top));
    }
  }
  function circularBars(ctx,item,x,y,w,h,values){
    const cx=x+w/2,cy=y+h/2,inner=Math.min(w,h)*.25,max=Math.min(w,h)*.22*clamp(item.waveThickness??72,1,100)/100,step=Math.PI*2/values.length,gap=clamp(item.waveGap??22,0,90)/100;
    for(let i=0;i<values.length;i++){
      const a=i*step-step*gap*.5,b=(i+1)*step-step*gap*.5,r=inner+clamp(values[i],0,1)*max;
      ctx.moveTo(cx+Math.cos(a)*inner,cy+Math.sin(a)*inner);
      ctx.lineTo(cx+Math.cos(a)*r,cy+Math.sin(a)*r);
      ctx.lineTo(cx+Math.cos(b)*r,cy+Math.sin(b)*r);
      ctx.lineTo(cx+Math.cos(b)*inner,cy+Math.sin(b)*inner);ctx.closePath();
    }
  }
  function curve(ctx,item,x,y,w,h,values){
    const dir=item.waveDirection||'both',base=dir==='top'?y+h:dir==='bottom'?y:y+h/2,top=[],bottom=[];
    for(let i=0;i<values.length;i++){
      const px=x+w*i/Math.max(1,values.length-1),amp=clamp(values[i],0,1)*h*.48*clamp(item.waveThickness??72,1,100)/100;
      top.push({x:px,y:base-(dir==='bottom'?0:amp)});
      bottom.push({x:px,y:base+(dir==='top'?0:amp)});
    }
    ctx.moveTo(top[0].x,top[0].y);
    for(let i=1;i<top.length;i++){const a=top[i-1],b=top[i];ctx.quadraticCurveTo((a.x+b.x)/2,(a.y+b.y)/2,b.x,b.y);}
    for(let i=bottom.length-1;i>=0;i--)ctx.lineTo(bottom[i].x,bottom[i].y);
    ctx.closePath();
  }
  function rawWave(ctx,item,x,y,w,h,samples){
    const dir=item.waveDirection||'both',base=dir==='top'?y+h:dir==='bottom'?y:y+h/2,amp=h*.46*clamp(item.waveThickness??72,1,100)/100;
    ctx.moveTo(x,base);
    for(let i=0;i<samples.length;i++){
      const v=clamp(samples[i],-1,1),py=dir==='top'?base-Math.abs(v)*amp:dir==='bottom'?base+Math.abs(v)*amp:base-v*amp;
      ctx.lineTo(x+w*i/Math.max(1,samples.length-1),py);
    }
    ctx.lineTo(x+w,base);ctx.closePath();
  }
  function drawVisualizer(ctx,item,x,y,w,h){
    const count=512,framePromise=sourceFramesCached(item,count);
    framePromise.then(frame=>{
      if(frame?.hits&&lastFrame.get(item)!==frame){
        lastFrame.set(item,frame);
        // Ignore late async results from an older playhead position.
        if(Math.abs(Number(state.playhead||0)-Number(frame.time||0))<=.09&&typeof renderPreview==='function')renderPreview();
      }
    });
    const frame=lastFrame.get(item);
    if(frame?.hits){
      if(item.waveDisplayMode==='waveform')rawWave(ctx,item,x,y,w,h,frame.samples);
      else{
        const values=spectrum(frame,item);
        if(item.waveLayout==='circle')circularBars(ctx,item,x,y,w,h,values);
        else if(item.waveStyle==='curve')curve(ctx,item,x,y,w,h,values);
        else bars(ctx,item,x,y,w,h,values);
      }
    }else{
      const empty=new Float32Array(Math.round(clamp(item.waveResolution??64,8,256)));
      if(item.waveLayout==='circle')circularBars(ctx,item,x,y,w,h,empty);
      else if(item.waveStyle==='curve')curve(ctx,item,x,y,w,h,empty);
      else bars(ctx,item,x,y,w,h,empty);
    }
  }
  async function sourceFramesCached(item,count){
    const time=Number(state.playhead||0);
    const key=[Math.round(time*30)/30,count,item.waveSourceMode||'timeline',item.waveAssetId||'',item.waveScene||''].join('|');
    const memo=frameMemo.get(item);
    if(memo&&memo.key===key)return memo.result?Promise.resolve(memo.result):memo.promise;
    const entry={key,promise:null,result:null};
    entry.promise=readSourceFrame(item,count).then(result=>{
      if(frameMemo.get(item)===entry){entry.result=result;entry.promise=null;}
      return result;
    });
    frameMemo.set(item,entry);
    return entry.promise;
  }

  // Force a preview refresh while a waveform figure is visible during playback.
  // The legacy play loop updates the playhead, but does not consistently repaint
  // audio-reactive figures on every frame on low-end browsers.
  if(typeof playLoop==='function'){
    const baseWavePlayLoop=playLoop;
    let lastWavePreview=0;
    playLoop=function(...args){
      const result=baseWavePlayLoop.apply(this,args);
      if(!playing)return result;
      const stamp=performance.now();
      if(stamp-lastWavePreview>=1000/24){
        lastWavePreview=stamp;
        const time=Number(state.playhead||0);
        const active=(state.items||[]).some(item=>item.type==='shape'&&item.shapeKind==='waveform'&&
          time>=Number(item.start||0)&&time<=Number(item.start||0)+Number(item.dur||0)&&
          !item.hidden&&(item.scene||'メイン')===(state.scene||'メイン'));
        if(active&&typeof renderPreview==='function')renderPreview();
      }
      return result;
    };
  }

  // Timeline waveform visibility: hover (default), always, or hidden.
  if(typeof state!=='undefined'){
    state.mmWaveformMode=state.mmWaveformMode||(state.wave?'always':'hover');
    state.wave=false;
  }
  function visible(item,hover){
    if(item.mmWaveformVisibility==='always')return true;
    if(item.mmWaveformVisibility==='hidden')return false;
    const mode=state.mmWaveformMode||'hover';
    return mode==='always'||(mode==='hover'&&hover);
  }
  function drawClipWave(clip,item,asset){
    const data=decoded.get(asset);if(!data?.min||!clip.isConnected)return;
    let canvas=clip.querySelector(':scope > .mm-waveform-canvas');
    if(!canvas){
      canvas=document.createElement('canvas');canvas.className='mm-waveform-canvas';
      canvas.style.cssText='position:absolute;left:6px;top:5px;width:calc(100% - 12px);height:calc(100% - 10px);pointer-events:none;z-index:0;opacity:.8';
      clip.insertBefore(canvas,clip.querySelector('.clip-label')||null);
    }
    const scale=Math.max(1,Math.min(2,Number(devicePixelRatio)||1));
    const w=Math.max(1,Math.min(4096,Math.round((clip.clientWidth-12)*scale))),h=Math.max(1,Math.round((clip.clientHeight-10)*scale));
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
    canvas.style.display='block';
    const ctx=canvas.getContext('2d');if(!ctx)return;
    ctx.clearRect(0,0,w,h);const from=Math.max(0,Number(item.inPoint||0)),to=Math.min(data.duration,from+Math.max(.01,Number(item.dur||1)*speedOf(item)));
    if(to<=from)return;
    const center=h/2,amplitude=h*.47;ctx.fillStyle='rgba(246,249,255,.84)';ctx.beginPath();ctx.moveTo(0,center);
    for(let x=0;x<w;x++){
      const t=from+(to-from)*x/Math.max(1,w-1),index=clamp(Math.floor(t/data.duration*data.bins),0,data.bins-1);
      ctx.lineTo(x,center-data.max[index]*amplitude);
    }
    for(let x=w-1;x>=0;x--){
      const t=from+(to-from)*x/Math.max(1,w-1),index=clamp(Math.floor(t/data.duration*data.bins),0,data.bins-1);
      ctx.lineTo(x,center-data.min[index]*amplitude);
    }
    ctx.closePath();ctx.fill();
  }
  async function loadClipWave(clip,item){
    const asset=getAsset(item.assetId);if(!asset)return;
    clip.dataset.mmWaveReady='loading';const data=await decodeAsset(asset);if(!data)return;
    clip.dataset.mmWaveReady='yes';if(visible(item,clip.dataset.mmWaveHover==='1'))drawClipWave(clip,item,asset);
  }
  function refreshTimelineWaves(){
    const viewport=$('#trackScroll')?.getBoundingClientRect();
    for(const clip of $('#timelineContent .clip')){
      const bounds=clip.getBoundingClientRect();
      const onScreen=!viewport||(bounds.right>viewport.left&&bounds.left<viewport.right&&bounds.bottom>viewport.top&&bounds.top<viewport.bottom);
      const item=(state.items||[]).find(v=>String(v.id)===String(clip.dataset.id));
      if(!item||!audioTypes.has(item.type)||!item.assetId)continue;
      const hover=clip.dataset.mmWaveHover==='1';
      if(visible(item,hover)&&onScreen){
        if(clip.dataset.mmWaveReady==='yes')drawClipWave(clip,item,getAsset(item.assetId));
        else if(clip.dataset.mmWaveReady!=='loading')loadClipWave(clip,item);
      }else{
        const c=clip.querySelector('.mm-waveform-canvas');if(c)c.style.display='none';
      }
      if(!clip.dataset.mmWaveEvents){
        clip.dataset.mmWaveEvents='1';
        clip.addEventListener('pointerenter',()=>{
          clip.dataset.mmWaveHover='1';
          if(visible(item,true)){if(clip.dataset.mmWaveReady==='yes')drawClipWave(clip,item,getAsset(item.assetId));else if(clip.dataset.mmWaveReady!=='loading')loadClipWave(clip,item);}
        });
        clip.addEventListener('pointerleave',()=>{
          clip.dataset.mmWaveHover='0';
          if(!visible(item,false)){const c=clip.querySelector('.mm-waveform-canvas');if(c)c.style.display='none';}
        });
      }
    }
  }
  if(typeof renderTimeline==='function'){
    const base=renderTimeline;
    renderTimeline=function(...args){const result=base.apply(this,args);try{refreshTimelineWaves();}catch(e){console.warn('Waveform timeline refresh failed',e);}return result;};
  }
  function addModeButton(){
    const stats=$('#timelineStats');if(!stats||$('#mmWaveformModeButton'))return;
    const b=document.createElement('button');b.id='mmWaveformModeButton';b.type='button';
    b.style.cssText='margin-right:8px;padding:4px 8px;font-size:11px;white-space:nowrap';
    const update=()=>{b.textContent='波形：'+({hover:'ホバー',always:'常時',hidden:'非表示'}[state.mmWaveformMode]||'ホバー');state.wave=false;};
    b.addEventListener('click',()=>{
      const modes=['hover','always','hidden'],i=modes.indexOf(state.mmWaveformMode||'hover');
      state.mmWaveformMode=modes[(i+1)%modes.length];update();renderTimeline();
      try{window.mmQueueAutoSave?.();}catch{}
    });
    stats.parentElement?.insertBefore(b,stats);update();
  }
  addModeButton();
  const trackViewport=$('#trackScroll');
  if(trackViewport&&!trackViewport.dataset.mmWaveScroll){
    trackViewport.dataset.mmWaveScroll='1';
    trackViewport.addEventListener('scroll',()=>requestAnimationFrame(refreshTimelineWaves),{passive:true});
  }
  document.addEventListener('keydown',event=>{
    if(!(event.ctrlKey||event.metaKey)||String(event.key).toLowerCase()!=='w')return;
    if(event.target?.matches?.('input,textarea,select,[contenteditable="true"]'))return;
    const selected=(state.items||[]).filter(i=>(state.selected||[]).includes(i.id)&&audioTypes.has(i.type));
    if(!selected.length)return;
    event.preventDefault();event.stopPropagation();
    if(typeof snapshot==='function')snapshot();
    selected.forEach(i=>i.mmWaveformVisibility=i.mmWaveformVisibility==='always'?'hidden':'always');
    renderTimeline();try{window.mmQueueAutoSave?.();}catch{}
  },true);

  // Audio-reactive "図形 > 波形" item.
  function field(label,control){const l=document.createElement('label');l.className='mm-waveform-field';const s=document.createElement('span');s.textContent=label;l.append(s,control);return l;}
  function selectField(item,key,label,options){
    const s=document.createElement('select');options.forEach(([v,t])=>{const o=document.createElement('option');o.value=v;o.textContent=t;s.append(o);});
    s.value=String(item[key]??options[0][0]);s.addEventListener('change',()=>{if(typeof snapshot==='function')snapshot();item[key]=s.value;renderPreview();window.mmQueueAutoSave?.();});return field(label,s);
  }
  function numberField(item,key,label,min,max,step){
    const i=document.createElement('input');i.type='number';i.min=String(min);i.max=String(max);i.step=String(step);i.value=String(item[key]??min);
    i.addEventListener('change',()=>{const v=Number(i.value);if(!Number.isFinite(v))return;if(typeof snapshot==='function')snapshot();item[key]=clamp(v,min,max);i.value=String(item[key]);renderPreview();window.mmQueueAutoSave?.();});return field(label,i);
  }
  function addWaveProperties(body,item){
    if(!body||body.querySelector('.mm-waveform-shape-controls'))return;
    const panel=document.createElement('details');panel.className='mm-waveform-shape-controls';panel.open=true;
    const title=document.createElement('summary');title.textContent='音声波形 / オーディオスペクトラム';panel.append(title);
    const sourceStatus=document.createElement('div');sourceStatus.className='mm-waveform-source-status';
    sourceStatus.textContent='音源の状態を確認しています…';panel.append(sourceStatus);
    const updateSourceStatus=async()=>{
      const mode=item.waveSourceMode||'timeline',clips=sourceClips(item);
      const ids=[...new Set(clips.map(clip=>clip.assetId).filter(Boolean))];
      if(!ids.length){sourceStatus.textContent=mode==='asset'?'音声素材を選択してください':'このタイムライン／シーンに音声アイテムがありません';return;}
      sourceStatus.textContent='音声データを解析中…';
      let ready=0,failed=0;
      for(const id of ids){const data=await decodeAsset(getAsset(id));if(data?.buffer)ready++;else failed++;}
      sourceStatus.textContent=ready
        ? '音源 '+ready+' 件を解析済み'+(failed?'（'+failed+' 件を読み込めません）':'')+'。再生すると音に合わせて動きます。'
        : '音声データを読み込めません。素材を再追加するか、音声ソースを選び直してください。';
      if(ready){frameMemo.delete(item);lastFrame.delete(item);renderPreview();}
    };
    panel.addEventListener('change',updateSourceStatus);
    panel.append(selectField(item,'waveSourceMode','音声ソース',[
      ['asset','音声ファイルを指定'],['timeline','タイムライン'],['scene','シーン']
    ]));
    const assetSelect=document.createElement('select'),none=document.createElement('option');none.value='';none.textContent='音声素材を選択';assetSelect.append(none);
    (state.assets||[]).filter(a=>['audio','video','sound','music'].includes(String(a.kind||a.type||'').toLowerCase())).forEach(a=>{
      const o=document.createElement('option');o.value=String(a.id);o.textContent=String(a.name||a.filename||a.title||a.id);assetSelect.append(o);
    });
    assetSelect.value=String(item.waveAssetId||'');
    assetSelect.addEventListener('change',()=>{if(typeof snapshot==='function')snapshot();item.waveAssetId=assetSelect.value;renderPreview();window.mmQueueAutoSave?.();});
    panel.append(field('参照する素材',assetSelect));
    const scene=document.createElement('input');scene.type='text';scene.value=String(item.waveScene||state.scene||'メイン');scene.placeholder='シーン名';
    scene.addEventListener('change',()=>{if(typeof snapshot==='function')snapshot();item.waveScene=scene.value.trim()||'メイン';renderPreview();window.mmQueueAutoSave?.();});
    panel.append(field('参照するシーン',scene));
    panel.append(selectField(item,'waveDisplayMode','表示方式',[['spectrum','スペクトラム'],['waveform','音声波形']]));
    panel.append(selectField(item,'waveStyle','スペクトラムの形',[['bars','棒線'],['curve','曲線'],['box','箱']]));
    panel.append(selectField(item,'waveLayout','配置',[['line','直線'],['circle','円形']]));
    panel.append(selectField(item,'waveDirection','方向',[['top','上'],['bottom','下'],['both','両方']]));
    panel.append(numberField(item,'waveResolution','解像度',8,256,1));
    panel.append(numberField(item,'waveFrequencyMin','周波数下限（Hz）',10,20000,1));
    panel.append(numberField(item,'waveFrequencyMax','周波数上限（Hz）',100,24000,1));
    panel.append(numberField(item,'waveFrequencyPosition','周波数位置',0,100,1));
    panel.append(numberField(item,'waveSmoothing','なめらかさ',0,100,1));
    panel.append(numberField(item,'waveThickness','太さ',1,100,1));
    panel.append(numberField(item,'waveGap','間隔',0,90,1));
    body.append(panel);
    updateSourceStatus();
  }
  function addWaveItemProperties(body,item){
    if(!body||body.querySelector('.mm-waveform-item-controls'))return;
    const panel=document.createElement('details');panel.className='mm-waveform-item-controls';
    const title=document.createElement('summary');title.textContent='タイムライン波形表示';panel.append(title);
    const select=document.createElement('select');
    [['inherit','全体設定に従う'],['always','このアイテムは常に表示'],['hidden','このアイテムは非表示']].forEach(([value,label])=>{
      const option=document.createElement('option');option.value=value;option.textContent=label;select.append(option);
    });
    select.value=String(item.mmWaveformVisibility||'inherit');
    select.addEventListener('change',()=>{
      if(typeof snapshot==='function')snapshot();
      item.mmWaveformVisibility=select.value;
      renderTimeline();window.mmQueueAutoSave?.();
    });
    const row=document.createElement('label');row.className='mm-waveform-field';
    const caption=document.createElement('span');caption.textContent='表示設定';
    row.append(caption,select);panel.append(row);body.append(panel);
  }
  if(typeof renderProperties==='function'){
    const base=renderProperties;
    renderProperties=function(...args){const result=base.apply(this,args);const item=typeof selectedItem==='function'?selectedItem():null;if(item?.type==='shape'&&item.shapeKind==='waveform')addWaveProperties($('#propertyBody'),item);else if(item&&audioTypes.has(item.type))addWaveItemProperties($('#propertyBody'),item);return result;};
  }
  if(typeof applyCanvasEffects==='function'){
    const base=applyCanvasEffects;
    applyCanvasEffects=function(ctx,item,...args){
      const result=base.apply(this,[ctx,item,...args]);
      if(ctx&&item?.type==='shape'&&item.shapeKind==='waveform'){
        if(!originalRoundRect.has(ctx))originalRoundRect.set(ctx,typeof ctx.roundRect==='function'?ctx.roundRect.bind(ctx):(x,y,w,h)=>ctx.rect(x,y,w,h));
        ctx.roundRect=(x,y,w,h)=>drawVisualizer(ctx,item,x,y,w,h);
      }else if(ctx&&originalRoundRect.has(ctx))ctx.roundRect=originalRoundRect.get(ctx);
      return result;
    };
  }

  const style=document.createElement('style');style.id='mm-audio-waveform-style';
  style.textContent=[
    '#mmWaveformModeButton{border:1px solid var(--mm-border,#777);border-radius:6px;background:var(--mm-panel-2,#30343b);color:var(--mm-text,#eee)}',
    '.mm-waveform-item-controls{margin-top:10px;padding:9px;border:1px solid var(--mm-border,#666);border-radius:8px}',
    '.mm-waveform-item-controls summary{cursor:pointer;font-weight:700;margin-bottom:8px}',
    '.mm-waveform-shape-controls{margin-top:10px;padding:9px;border:1px solid var(--mm-border,#666);border-radius:8px}',
    '.mm-waveform-shape-controls summary{cursor:pointer;font-weight:700;margin-bottom:8px}',
    '.mm-waveform-field{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:6px 0;font-size:12px}',
    '.mm-waveform-field>span{flex:1;min-width:0}',
    '.mm-waveform-source-status{margin:7px 0;padding:7px 9px;border:1px solid var(--mm-border,#666);border-radius:6px;background:var(--mm-panel-2,#252a32);font-size:11px;line-height:1.5;color:var(--mm-text,#ddd)}',
    '.mm-waveform-field input,.mm-waveform-field select{width:46%;min-width:90px;max-width:180px;box-sizing:border-box}'
  ].join('\n');
  document.head.append(style);
  if(typeof renderTimeline==='function')renderTimeline();
})();