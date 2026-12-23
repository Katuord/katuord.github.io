/* YMM4-like numeric slider controls: per-slider x1/x2/x4 drag gain,
   Ctrl/Shift wheel increments, and keyboard increments. */
(() => {
  const $=(s,r=document)=>r.querySelector(s);
  const $$=(s,r=document)=>Array.from(r.querySelectorAll(s));
  const root=$('#propertyBody');
  if(!root)return;
  const emit=(input,type)=>input.dispatchEvent(new Event(type,{bubbles:true}));
  const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
  function attach(range){
    if(!range||range.type!=='range'||range.dataset.mmGainReady)return;
    const min=Number(range.min),max=Number(range.max);
    if(!Number.isFinite(min)||!Number.isFinite(max)||max<=min)return;
    range.dataset.mmGainReady='1';
    const parent=range.parentElement;
    const shell=document.createElement('div');shell.className='mm-slider-gain-shell';
    parent.insertBefore(shell,range);shell.append(range);
    const group=document.createElement('span');group.className='mm-slider-gain';
    let gain=1;
    for(const value of [1,2,4]){
      const button=document.createElement('button');button.type='button';button.textContent='×'+value;
      button.className=value===1?'active':'';
      button.setAttribute('aria-pressed',String(value===1));
      button.title='ドラッグ感度 ×'+value;
      button.addEventListener('click',()=>{
        gain=value;group.querySelectorAll('button').forEach(b=>{
          const active=b===button;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));
        });
      });
      group.append(button);
    }
    shell.append(group);
    range.__mmGain=()=>gain;
    const apply=value=>{
      const step=Math.max(.000001,Number(range.step)||1);
      const next=clamp(Math.round(value/step)*step,min,max);
      range.value=String(Number(next.toFixed(6)));
      emit(range,'input');
    };
    let drag=null;
    range.addEventListener('pointerdown',event=>{
      if(event.button!==0)return;
      const rect=range.getBoundingClientRect();
      if(rect.width<=0)return;
      event.preventDefault();event.stopPropagation();
      const current=Number(range.value)||0,span=max-min;
      const ratio=clamp((event.clientX-rect.left)/rect.width,0,1);
      const thumbX=rect.left+((current-min)/span)*rect.width;
      const onThumb=Math.abs(event.clientX-thumbX)<=13;
      const startValue=onThumb?current:min+ratio*span;
      drag={id:event.pointerId,x:event.clientX,value:startValue,width:rect.width,gain:event.shiftKey?10:event.ctrlKey?1:gain};
      try{range.setPointerCapture(event.pointerId)}catch{}
      if(!onThumb)apply(startValue);
      window.addEventListener('pointermove',move,{passive:false});
      window.addEventListener('pointerup',end,{once:true});
      window.addEventListener('pointercancel',end,{once:true});
    },true);
    function move(event){
      if(!drag||event.pointerId!==drag.id)return;
      event.preventDefault();
      apply(drag.value+(event.clientX-drag.x)/drag.width*(max-min)*drag.gain);
    }
    function end(event){
      if(!drag||event&&event.pointerId!==drag.id)return;
      window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',end);window.removeEventListener('pointercancel',end);
      drag=null;emit(range,'change');
    }
    range.addEventListener('keydown',event=>{
      const keys={ArrowRight:1,ArrowUp:1,ArrowLeft:-1,ArrowDown:-1,PageUp:10,PageDown:-10};
      if(!keys[event.key])return;
      event.preventDefault();
      const step=Math.max(.000001,Number(range.step)||1);
      apply(Number(range.value)+keys[event.key]*step*gain*(event.shiftKey?10:1));
      emit(range,'change');
    });
    range.addEventListener('wheel',event=>{
      if(!event.ctrlKey&&!event.shiftKey)return;
      event.preventDefault();
      const step=Math.max(.000001,Number(range.step)||1),direction=event.deltaY<0?1:-1;
      apply(Number(range.value)+direction*step*(event.shiftKey?10:1));
      emit(range,'change');
    },{passive:false});
  }
  function scan(){ $$('#propertyBody input[type="range"]').forEach(attach); }
  const old=renderProperties;
  renderProperties=function(...args){const result=old.apply(this,args);scan();return result};
  scan();
  new MutationObserver(scan).observe(root,{childList:true,subtree:true});
  const style=document.createElement('style');style.id='mm-slider-gain-style';
  style.textContent=[
    '.mm-slider-gain-shell{display:flex;align-items:center;gap:4px;min-width:0;width:100%}',
    '.mm-slider-gain-shell>input[type=range]{flex:1 1 auto!important;min-width:26px!important;width:100%!important}',
    '.mm-slider-gain{display:inline-flex;flex:0 0 auto;gap:2px;align-items:center}',
    '.mm-slider-gain button{min-width:25px!important;height:21px!important;padding:0 3px!important;font-size:9px!important;line-height:1!important;border:1px solid var(--mm-border,#777)!important;background:var(--mm-panel-2,#333)!important;color:var(--mm-muted,#aaa)!important}',
    '.mm-slider-gain button.active{background:var(--mm-accent,#2878c7)!important;border-color:var(--mm-accent,#2878c7)!important;color:#fff!important}',
    '.mm-effect-slider .mm-slider-gain-shell{grid-column:1;grid-row:1}',
    '.mm-transform-controls .mm-slider-gain-shell,.mm-shape-range-controls .mm-slider-gain-shell{flex:1 1 auto}'
  ].join('\n');
  document.head.append(style);
})();
