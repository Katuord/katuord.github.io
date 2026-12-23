/* MovieMaker Web: O(items + layers) timeline DOM rebuild. */
(() => {
  if (typeof renderTimeline !== 'function') return;
  renderTimeline = function() {
    const heads=$('#trackHeads'),rows=$('#trackRows'),content=$('#timelineContent');
    if(!heads||!rows||!content)return;
    const layerCount=Math.max(1,Math.min(50,Math.floor(Number(state.layerCount)||8)));
    const pps=Number(state.zoom)||72;
    document.documentElement.style.setProperty('--pps',pps+'px');
    content.style.width=Math.max(1800,Number(state.duration||10)*pps+300)+'px';
    heads.replaceChildren();rows.replaceChildren();
    const headSpacer=document.createElement('div');
    headSpacer.className='track-head-spacer';headSpacer.textContent='レイヤー / アイテム';heads.append(headSpacer);
    const rowh=parseInt(getComputedStyle(document.documentElement).getPropertyValue('--rowh'))||42;
    const buckets=Array.from({length:layerCount},()=>[]);
    const activeScene=state.scene||'メイン';
    // One pass through the project instead of filtering all items once per layer.
    for(const item of state.items||[]){
      const layer=Math.floor(Number(item.layer)||0);
      if(layer<0||layer>=layerCount)continue;
      if(item.scene===activeScene||(!item.scene&&activeScene==='メイン'))buckets[layer].push(item);
    }

    for(let layer=0;layer<layerCount;layer++){
      const head=document.createElement('div');head.className='track-head';
      const number=document.createElement('span');number.className='ln';number.textContent=String(layer).padStart(2,'0');
      const name=document.createElement('span');name.className='lname';name.textContent='レイヤー '+String(layer).padStart(2,'0');
      const visible=document.createElement('button');visible.textContent='◉';visible.title='レイヤー表示切替';
      visible.onclick=()=>{state.items.filter(item=>Number(item.layer)===layer).forEach(item=>item.hidden=!item.hidden);renderAll()};
      const lock=document.createElement('button');lock.textContent='🔒';lock.title='レイヤーをロック';
      lock.onclick=()=>{state.items.filter(item=>Number(item.layer)===layer).forEach(item=>item.locked=!item.locked);renderAll()};
      head.append(number,name,visible,lock);heads.append(head);

      const row=document.createElement('div');row.className='track-row';row.dataset.layer=String(layer);row.style.height=rowh+'px';
      for(const item of buckets[layer]){
        const clip=document.createElement('div');
        clip.className='clip'+(state.selected.includes(item.id)?' selected':'');
        clip.style.left=(Number(item.start||0)*pps)+'px';
        clip.style.width=Math.max(18,Number(item.dur||0)*pps)+'px';
        clip.style.background=item.color||COLORS[item.type]||'#777';
        clip.dataset.id=item.id;
        clip.title=String(item.title||'アイテム')+' | '+fmtTime(Number(item.start)||0)+' | '+Number(item.dur||0).toFixed(2)+'s';
        const leftGrip=document.createElement('div');leftGrip.className='grip';
        const label=document.createElement('div');label.className='clip-label';
        label.textContent=String(item.title||'アイテム')+(item.text?'：'+item.text:'');
        const rightGrip=document.createElement('div');rightGrip.className='grip';
        clip.append(leftGrip,label,rightGrip);

        if(state.wave&&['audio','video'].includes(item.type)){
          const asset=findAsset(item.assetId);
          if(asset?.wave){
            const wave=document.createElement('div');
            wave.style.cssText='position:absolute;left:8px;right:8px;bottom:2px;height:8px;display:flex;align-items:center;gap:1px;opacity:.62;pointer-events:none';
            asset.wave.slice(0,Math.max(4,Math.min(90,Math.floor(Number(item.dur||0)*8)))).forEach(value=>{
              const bar=document.createElement('i');
              bar.style.cssText='height:'+Math.max(2,Number(value||0)*8)+'px;display:block;flex:1;background:#f2f4f8;border-radius:1px';
              wave.append(bar);
            });
            clip.append(wave);
          }
        }
        const points=item.points?.[state.selectedProp]||[];
        points.slice(1,-1).forEach(point=>{
          const mark=document.createElement('div');mark.className='middle-mark';
          mark.style.left=(Number(point.t||0)/Math.max(.001,Number(item.dur||1))*100)+'%';
          mark.title='中間点';
          mark.addEventListener('pointerdown',event=>event.stopPropagation());
          mark.addEventListener('click',event=>{
            event.stopPropagation();state.playhead=Number(item.start||0)+Number(point.t||0);
            state.selected=[item.id];renderAll();
          });
          clip.append(mark);
        });
        clip.addEventListener('pointerdown',event=>clipPointerDown(event,item,clip));
        clip.addEventListener('contextmenu',event=>{
          event.preventDefault();state.selected=state.selected.includes(item.id)?state.selected:[item.id];
          renderAll();showContext(event.clientX,event.clientY,'clip',item.id);
        });
        clip.addEventListener('click',event=>{
          if(event.target.classList.contains('grip'))return;
          if(event.shiftKey||event.ctrlKey||event.metaKey){
            state.selected=state.selected.includes(item.id)?state.selected.filter(id=>id!==item.id):[...state.selected,item.id];
          }else if(!state.selected.includes(item.id))state.selected=[item.id];
          renderProperties();renderTimeline();
        });
        row.append(clip);
      }
      row.addEventListener('pointerdown',event=>{
        if(event.target===row){
          state.selected=[];state.playhead=Math.max(0,event.offsetX/pps);
          renderProperties();updatePlayhead();
        }
      });
      row.addEventListener('contextmenu',event=>{
        if(event.target===row){event.preventDefault();showContext(event.clientX,event.clientY,'empty',null)}
      });
      rows.append(row);
    }

    const ruler=$('#ruler');
    if(ruler){
      ruler.replaceChildren();
      const step=chooseTick(pps);
      for(let time=0;time<=Number(state.duration||0)+1;time+=step){
        const tick=document.createElement('div');tick.className='tick';
        tick.style.left=(time*pps)+'px';tick.textContent=fmtTime(time,false);ruler.append(tick);
      }
      ruler.onpointerdown=rulerPointerDown;
    }
    updatePlayhead();
    const stats=$('#timelineStats');if(stats)stats.textContent=(state.items?.length||0)+' アイテム / '+layerCount+' レイヤー';
    const zoomSlider=$('#zoomSlider');if(zoomSlider)zoomSlider.value=state.zoom;
    const zoomValue=$('#zoomValue');if(zoomValue)zoomValue.textContent=state.zoom+' px/s';
  };
})();