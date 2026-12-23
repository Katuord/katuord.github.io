/* MovieMaker Web: universal effect easing UI + animated parameter proxy. */
(() => {
  const $ = (s, r=document) => r.querySelector(s);
  const clamp = (v,a,b) => Math.max(a,Math.min(b,Number(v)||0));
  const easeNames = ['Linear'];
  ['Sine','Quad','Cubic','Quart','Quint','Expo','Circ','Back','Elastic','Bounce']
    .forEach(curve => ['In','Out','InOut','OutIn'].forEach(dir => easeNames.push('ease'+dir+curve)));
  const labels = {
    Linear:'直線', easeInSine:'Sine イン',easeOutSine:'Sine アウト',easeInOutSine:'Sine インアウト',
    easeInQuad:'Quad イン',easeOutQuad:'Quad アウト',easeInOutQuad:'Quad インアウト',
    easeInCubic:'Cubic イン',easeOutCubic:'Cubic アウト',easeInOutCubic:'Cubic インアウト',
    easeInQuart:'Quart イン',easeOutQuart:'Quart アウト',easeInOutQuart:'Quart インアウト',
    easeInQuint:'Quint イン',easeOutQuint:'Quint アウト',easeInOutQuint:'Quint インアウト',
    easeInExpo:'Expo イン',easeOutExpo:'Expo アウト',easeInOutExpo:'Expo インアウト',
    easeInCirc:'Circ イン',easeOutCirc:'Circ アウト',easeInOutCirc:'Circ インアウト',
    easeInBack:'Back イン',easeOutBack:'Back アウト',easeInOutBack:'Back インアウト',
    easeInElastic:'Elastic イン',easeOutElastic:'Elastic アウト',easeInOutElastic:'Elastic インアウト',
    easeInBounce:'Bounce イン',easeOutBounce:'Bounce アウト',easeInOutBounce:'Bounce インアウト'
  };
  const getEase = (name,t) => {
    t=clamp(t,0,1);
    if(name==='Linear')return t;
    const m=String(name||'').match(/^ease(InOut|OutIn|In|Out)(Sine|Quad|Cubic|Quart|Quint|Expo|Circ|Back|Elastic|Bounce)$/);
    if(!m)return t;
    const dir=m[1],curve=m[2];
    const inn=x=>{
      if(curve==='Sine')return 1-Math.cos(x*Math.PI/2);
      if(curve==='Quad')return x*x;
      if(curve==='Cubic')return x*x*x;
      if(curve==='Quart')return x*x*x*x;
      if(curve==='Quint')return x*x*x*x*x;
      if(curve==='Expo')return x===0?0:Math.pow(2,10*x-10);
      if(curve==='Circ')return 1-Math.sqrt(1-x*x);
      if(curve==='Back')return 2.70158*x*x*x-1.70158*x*x;
      if(curve==='Elastic')return x===0?0:x===1?1:-Math.pow(2,10*x-10)*Math.sin((x*10-10.75)*(2*Math.PI/3));
      if(curve==='Bounce'){
        const out=y=>{const n=7.5625,d=2.75;if(y<1/d)return n*y*y;if(y<2/d)return n*(y-=1.5/d)*y+.75;if(y<2.5/d)return n*(y-=2.25/d)*y+.9375;return n*(y-=2.625/d)*y+.984375};
        return 1-out(1-x);
      }
      return x;
    };
    const out=x=>1-inn(1-x);
    if(dir==='In')return inn(t);
    if(dir==='Out')return out(t);
    if(dir==='InOut')return t<.5?inn(t*2)/2:.5+out((t-.5)*2)/2;
    return t<.5?out(t*2)/2:.5+inn((t-.5)*2)/2;
  };
  const durationOf=item=>Math.max(.001,Number(item?.dur)||.001);
  const localTime=(item,time)=>clamp(Number(time??state.playhead)-Number(item?.start||0),0,durationOf(item));

  window.mmEffectEaseChoices = easeNames.slice();
  window.mmGetEffectParameter = (item,fx,key,time=state.playhead) => {
    const base=fx?.[key];
    const animation=fx?.parameterAnimations?.[key];
    if(!animation?.enabled)return base;
    const duration=durationOf(item);
    const start=clamp(animation.startTime??0,0,duration-.001);
    const end=clamp(animation.endTime??duration,start+.001,duration);
    const local=localTime(item,time);
    const a=animation.startValue??base,b=animation.endValue??base;
    if(typeof base==='number'){
      const from=Number(a),to=Number(b);
      if(local<=start)return from;
      if(local>=end)return to;
      const u=(local-start)/(end-start);
      let eased=u;try{eased=typeof easeValue==='function'?easeValue(animation.ease||'Linear',u,animation.c1,animation.c2):getEase(animation.ease,u)}catch{eased=getEase(animation.ease,u)}
      return from+(to-from)*eased;
    }
    if(typeof base==='string' && /^#[0-9a-f]{6}$/i.test(String(a)) && /^#[0-9a-f]{6}$/i.test(String(b))){
      let u=local<=start?0:local>=end?1:(local-start)/(end-start);
      try{u=typeof easeValue==='function'?easeValue(animation.ease||'Linear',u,animation.c1,animation.c2):getEase(animation.ease,u)}catch{u=getEase(animation.ease,u)}
      const ca=String(a).slice(1),cb=String(b).slice(1);
      const out=[0,2,4].map(i=>Math.round(parseInt(ca.slice(i,i+2),16)+(parseInt(cb.slice(i,i+2),16)-parseInt(ca.slice(i,i+2),16))*u).toString(16).padStart(2,'0'));
      return '#'+out.join('');
    }
    return base;
  };

  function defaultParamAnimation(item,fx,key) {
    if(!fx.parameterAnimations)fx.parameterAnimations={};
    if(!fx.parameterAnimations[key]){
      const value=fx[key],duration=durationOf(item);
      fx.parameterAnimations[key]={
        enabled:false,startTime:0,endTime:duration,
        startValue:value,endValue:value,ease:'easeInOut',
        c1:[.25,.1],c2:[.25,1]
      };
    }
    const a=fx.parameterAnimations[key];
    if(a.startValue===undefined)a.startValue=fx[key];
    if(a.endValue===undefined)a.endValue=fx[key];
    if(a.startTime===undefined)a.startTime=0;
    if(a.endTime===undefined)a.endTime=durationOf(item);
    if(!a.ease)a.ease='easeInOut';
    return a;
  }
  function beginSnapshot() { try { snapshot(); } catch {} }
  function changed() {
    try { renderPreview(); } catch {}
    try { window.mmQueueAutoSave?.(); } catch {}
  }
  function makeNumber(label,value,step,min,max,onChange) {
    const wrap=document.createElement('label');wrap.className='mm-universal-ease-field';
    const span=document.createElement('span');span.textContent=label;
    const input=document.createElement('input');input.type='number';input.step=String(step||1);
    if(min!==undefined)input.min=String(min);if(max!==undefined)input.max=String(max);
    input.value=String(Number(value)||0);
    input.addEventListener('change',()=>{const n=Number(input.value);if(Number.isFinite(n))onChange(n)});
    wrap.append(span,input);return wrap;
  }
  function makeColor(label,value,onChange) {
    const wrap=document.createElement('label');wrap.className='mm-universal-ease-field';
    const span=document.createElement('span');span.textContent=label;
    const input=document.createElement('input');input.type='color';input.value=/^#[0-9a-f]{6}$/i.test(String(value||''))?value:'#ffffff';
    input.addEventListener('change',()=>onChange(input.value));
    wrap.append(span,input);return wrap;
  }
  function addOneEffectEasing(item,fx,kind,host) {
    if(!host||host.querySelector(':scope > .mm-universal-ease'))return;
    const def=window.mmGetEffectDefinition(fx.name,kind);
    const root=document.createElement('details');root.className='mm-universal-ease';
    root.open=!!fx.animation?.enabled;
    const summary=document.createElement('summary');summary.textContent='時間変化・イージング';
    root.append(summary);
    const toggleRow=document.createElement('label');toggleRow.className='mm-universal-ease-toggle';
    const toggle=document.createElement('input');toggle.type='checkbox';toggle.checked=!!fx.animation?.enabled;
    const toggleText=document.createElement('span');toggleText.textContent='開始値から終了値へアニメーション';
    toggleRow.append(toggle,toggleText);root.append(toggleRow);
    const panel=document.createElement('div');panel.className='mm-universal-ease-grid';
    panel.hidden=!toggle.checked;
    const initial=Number(fx.value??def.value??50);
    function ensureAnimation(){
      if(!fx.animation)fx.animation={
        enabled:true,startTime:0,endTime:durationOf(item),
        startValue:initial,endValue:initial,ease:'easeInOut',
        c1:[.25,.1],c2:[.25,1]
      };
      const a=fx.animation;
      if(a.startValue===undefined)a.startValue=initial;
      if(a.endValue===undefined)a.endValue=initial;
      if(a.startTime===undefined)a.startTime=0;
      if(a.endTime===undefined)a.endTime=durationOf(item);
      if(!a.ease)a.ease='easeInOut';
      return a;
    }
    const current=fx.animation||{startTime:0,endTime:durationOf(item),startValue:initial,endValue:initial,ease:'easeInOut'};
    const edit=(key,value)=>{
      beginSnapshot();
      const a=ensureAnimation(),dur=durationOf(item);
      if(key==='startTime'){
        a.startTime=clamp(value,0,dur-.001);
        a.endTime=Math.max(a.startTime+.001,Math.min(dur,Number(a.endTime)||dur));
      }else if(key==='endTime')a.endTime=clamp(value,Number(a.startTime||0)+.001,dur);
      else if(key==='startValue')a.startValue=clamp(value,Number(def.min??-100000),Number(def.max??100000));
      else if(key==='endValue')a.endValue=clamp(value,Number(def.min??-100000),Number(def.max??100000));
      else a[key]=value;
      toggle.checked=!!a.enabled;panel.hidden=!toggle.checked;
      changed();
    };
    panel.append(
      makeNumber('開始（秒）',Number(current.startTime??0),.01,0,durationOf(item),v=>edit('startTime',v)),
      makeNumber('終了（秒）',Number(current.endTime??durationOf(item)),.01,0,durationOf(item),v=>edit('endTime',v)),
      makeNumber('開始値',Number(current.startValue??initial),Number(def.step||1),Number(def.min??-100000),Number(def.max??100000),v=>edit('startValue',v)),
      makeNumber('終了値',Number(current.endValue??initial),Number(def.step||1),Number(def.min??-100000),Number(def.max??100000),v=>edit('endValue',v))
    );
    const easeWrap=document.createElement('label');easeWrap.className='mm-universal-ease-field mm-universal-ease-select';
    const easeLabel=document.createElement('span');easeLabel.textContent='イージング';
    const select=document.createElement('select');
    easeNames.forEach(name=>{const option=document.createElement('option');option.value=name;option.textContent=labels[name]||name;select.append(option)});
    select.value=current.ease||'easeInOut';
    select.addEventListener('change',()=>edit('ease',select.value));
    easeWrap.append(easeLabel,select);panel.append(easeWrap);

    toggle.addEventListener('change',()=>{
      beginSnapshot();
      const a=ensureAnimation();a.enabled=toggle.checked;
      panel.hidden=!toggle.checked;root.open=toggle.checked;changed();
    });
    // The native effect card already contains the primary value easing UI.
    // Keep only independent parameter easing controls here to avoid duplicates.

    // Existing numeric and color parameters get the same independent easing.
    const excluded=new Set(['id','name','enabled','value','animation','parameterAnimations','points','duration','samples','trailDuration','start','dur']);
    const entries=Object.keys(fx).filter(key=>{
      if(excluded.has(key))return false;
      const value=fx[key];
      return typeof value==='number' || (typeof value==='string' && /^#[0-9a-f]{6}$/i.test(value));
    });
    if(entries.length){
      const extra=document.createElement('details');extra.className='mm-universal-ease-parameters';
      const extraSummary=document.createElement('summary');extraSummary.textContent='追加パラメータのイージング';extra.append(extraSummary);
      const grid=document.createElement('div');grid.className='mm-universal-ease-grid';
      entries.forEach(key=>{
        const animation=defaultParamAnimation(item,fx,key);
        const title=({color:'色',colorA:'開始色',colorB:'終了色',opacity:'不透明度',scale:'倍率',radius:'半径',speed:'速度',angle:'角度',offsetX:'X位置',offsetY:'Y位置',zoom:'ズーム',spacing:'間隔',margin:'余白',padding:'余白',amplitude:'振幅',frequency:'周波数',phase:'位相',softness:'境界の柔らかさ',clipPercent:'クリップ量',clipAngle:'クリップ角度',targetX:'注目位置X',targetY:'注目位置Y'}[key]||key);
        const paramToggle=document.createElement('label');paramToggle.className='mm-universal-ease-toggle';
        const cb=document.createElement('input');cb.type='checkbox';cb.checked=!!animation.enabled;
        const label=document.createElement('span');label.textContent=title+'を時間変化';
        paramToggle.append(cb,label);grid.append(paramToggle);
        const timeRow=document.createElement('div');timeRow.className='mm-universal-ease-grid';timeRow.hidden=!cb.checked;
        const update=(property,v)=>{
          beginSnapshot();animation[property]=v;animation.enabled=true;cb.checked=true;timeRow.hidden=false;changed();
        };
        if(typeof fx[key]==='number'){
          const magnitude=Math.max(1000,Math.abs(Number(fx[key]))*10+100);
          timeRow.append(
            makeNumber('開始（秒）',animation.startTime,.01,0,durationOf(item),v=>update('startTime',clamp(v,0,durationOf(item)-.001))),
            makeNumber('終了（秒）',animation.endTime,.01,0,durationOf(item),v=>update('endTime',clamp(v,animation.startTime+.001,durationOf(item)))),
            makeNumber('開始値',animation.startValue,Number.isInteger(fx[key])?1:.01,-magnitude,magnitude,v=>update('startValue',v)),
            makeNumber('終了値',animation.endValue,Number.isInteger(fx[key])?1:.01,-magnitude,magnitude,v=>update('endValue',v))
          );
        }else{
          timeRow.append(
            makeNumber('開始（秒）',animation.startTime,.01,0,durationOf(item),v=>update('startTime',clamp(v,0,durationOf(item)-.001))),
            makeNumber('終了（秒）',animation.endTime,.01,0,durationOf(item),v=>update('endTime',clamp(v,animation.startTime+.001,durationOf(item)))),
            makeColor('開始色',animation.startValue,v=>update('startValue',v)),
            makeColor('終了色',animation.endValue,v=>update('endValue',v))
          );
        }
        const ease=document.createElement('select');
        easeNames.forEach(name=>{const option=document.createElement('option');option.value=name;option.textContent=labels[name]||name;ease.append(option)});
        ease.value=animation.ease||'easeInOut';ease.addEventListener('change',()=>update('ease',ease.value));
        const easeField=document.createElement('label');easeField.className='mm-universal-ease-field';const easeName=document.createElement('span');easeName.textContent='イージング';easeField.append(easeName,ease);timeRow.append(easeField);
        cb.addEventListener('change',()=>{beginSnapshot();animation.enabled=cb.checked;timeRow.hidden=!cb.checked;changed()});
        grid.append(timeRow);
      });
      extra.append(grid);host.append(extra);
    }
  }

  function effectTitle(card) {
    return card.querySelector('.fx-title strong,.fx-title,.fx-name,[data-effect-name]')?.textContent?.trim()
      || card.getAttribute('data-effect-name') || '';
  }
  function installEasingUI() {
    const body=$('#propertyBody'),item=typeof selectedItem==='function'?selectedItem():null;
    if(!body||!item)return;
    const pairs=[
      ...(Array.isArray(item.effects)?item.effects.map(fx=>({fx,kind:'video'})):[]),
      ...(Array.isArray(item.audioEffects)?item.audioEffects.map(fx=>({fx,kind:'audio'})):[])
    ];
    if(!pairs.length)return;
    const cards=[...body.querySelectorAll('.fx-card,.mm-effect-card,.effect-card,[data-effect-card]')];
    const unused=new Set(pairs.map(pair=>pair.fx));
    for(const card of cards){
      if(card.closest('.mm-universal-ease,.mm-universal-ease-parameters'))continue;
      const title=effectTitle(card);
      if(!title)continue;
      const pair=pairs.find(entry=>unused.has(entry.fx)&&entry.fx.name===title);
      if(!pair)continue;
      unused.delete(pair.fx);
      addOneEffectEasing(item,pair.fx,pair.kind,card);
    }
    // Some native effect editors do not expose a stable card class. The
    // fallback only lists effects that could not be matched to a native card.
    const remaining=pairs.filter(pair=>unused.has(pair.fx));
    const old=$('#mm-unmatched-effect-easing');
    if(old)old.remove();
    if(remaining.length){
      const section=document.createElement('details');section.id='mm-unmatched-effect-easing';
      section.className='prop-section mm-unmatched-effect-easing';
      const title=document.createElement('summary');title.textContent='エフェクトの時間変化・イージング';section.append(title);
      const content=document.createElement('div');content.className='prop-content';
      remaining.forEach(pair=>{
        const card=document.createElement('div');card.className='mm-unmatched-effect-card';
        const heading=document.createElement('strong');heading.textContent=pair.fx.name;card.append(heading);
        addOneEffectEasing(item,pair.fx,pair.kind,card);content.append(card);
      });
      section.append(content);body.append(section);
    }
  }

  const proxyCache=new WeakMap();
  function proxyItem(item){
    if(!item||(!Array.isArray(item.effects)&&!Array.isArray(item.audioEffects))||typeof Proxy!=='function')return item;
    const source=[...(item.effects||[]),...(item.audioEffects||[])];
    const cached=proxyCache.get(item);
    if(cached&&cached.source.length===source.length&&cached.source.every((fx,index)=>fx===source[index]))return cached.proxy;
    const makeList=originals=>originals.map(fx=>new Proxy(fx,{
      get(target,key,receiver){
        const raw=Reflect.get(target,key,receiver);
        if(typeof key!=='string'||key==='animation'||key==='parameterAnimations'||key==='points')return raw;
        const animation=target.parameterAnimations?.[key];
        if(animation?.enabled)return window.mmGetEffectParameter(item,target,key,state.playhead);
        return raw;
      }
    }));
    const visual=makeList(item.effects||[]),audio=makeList(item.audioEffects||[]);
    const proxy=new Proxy(item,{get(target,key,receiver){
      if(key==='effects')return visual;
      if(key==='audioEffects')return audio;
      return Reflect.get(target,key,receiver);
    }});
    proxyCache.set(item,{source,proxy});
    return proxy;
  }
  const oldApply=applyCanvasEffects;
  applyCanvasEffects=function(ctx,item,...args){return oldApply.call(this,ctx,proxyItem(item),...args)};
  const oldTransform= itemPreviewTransform;
  itemPreviewTransform=function(item,items,time=state.playhead){return oldTransform.call(this,proxyItem(item),items,time)};

  const oldRenderProperties=renderProperties;
  renderProperties=function(...args){
    const result=oldRenderProperties.apply(this,args);
    installEasingUI();
    return result;
  };

  const style=document.createElement('style');style.id='mm-universal-effect-easing-style';
  style.textContent=[
    '.mm-universal-ease{margin-top:7px;padding:6px 8px;border-top:1px solid var(--mm-border-soft,#aaa);font-size:11px}',
    '.mm-universal-ease>summary,.mm-universal-ease-parameters>summary{cursor:pointer;color:var(--mm-text,#333);font-weight:650;padding:4px 0}',
    '.mm-universal-ease-toggle{display:flex;align-items:center;gap:6px;margin:4px 0 7px;color:var(--mm-text,#444);font-size:11px}',
    '.mm-universal-ease-grid{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:6px}',
    '.mm-universal-ease-grid[hidden]{display:none!important}',
    '.mm-universal-ease-field{display:flex;flex-direction:column;gap:3px;min-width:0;color:var(--mm-muted,#777);font-size:10px}',
    '.mm-universal-ease-field input,.mm-universal-ease-field select{width:100%;min-width:0;max-width:100%;height:27px;box-sizing:border-box}',
    '.mm-universal-ease-field input[type=color]{padding:1px}',
    '.mm-universal-ease-select{grid-column:1/-1}',
    '.mm-universal-ease-parameters{margin-top:6px;border-top:1px dashed var(--mm-border,#999);padding-top:4px}',
    '.mm-unmatched-effect-card{padding:7px 0;border-bottom:1px solid var(--mm-border-soft,#aaa)}',
    '.mm-unmatched-effect-card:last-child{border-bottom:0}',
    '.mm-unmatched-effect-card>strong{font-size:11px}'
  ].join('\n');
  document.head.append(style);
})();