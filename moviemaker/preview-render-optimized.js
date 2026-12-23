/* MovieMaker Web: precompute active group transforms once per preview frame. */
(() => {
  if (typeof renderPreview !== 'function' || typeof itemPreviewTransform !== 'function') return;
  const baseTransform = itemPreviewTransform;

  itemPreviewTransform = function(item,items,time=state.playhead) {
    const cache=window.__mmPreviewGroupCache;
    if(!cache)return baseTransform.call(this,item,items,time);
    const group=cache.get(Number(item.layer))||{x:0,y:0,scale:1,rotation:0,opacity:1};
    const width=Number(currentValue(item,'width',time)??item.width??0);
    const height=Number(currentValue(item,'height',time)??item.height??0);
    const scale=Number(currentValue(item,'scale',time)||0)/100*group.scale;
    const rotation=(Number(currentValue(item,'rotation',time)||0)+group.rotation)*Math.PI/180;
    return {
      x:canvas.width/2+Number(currentValue(item,'x',time)||0)+group.x,
      y:canvas.height/2+Number(currentValue(item,'y',time)||0)+group.y,
      scale,rotation,baseW:width,baseH:height,
      effectiveW:width*scale,effectiveH:height*scale
    };
  };

  renderPreview = function() {
    const w=canvas.width,h=canvas.height;
    pctx.clearRect(0,0,w,h);
    pctx.fillStyle=state.projectColor||'#1c1c1c';
    pctx.fillRect(0,0,w,h);
    const items=state.items
      .filter(it=>!it.hidden&&(it.scene||'メイン')===(state.scene||'メイン')&&
        state.playhead>=Number(it.start||0)&&state.playhead<=Number(it.start||0)+Number(it.dur||0))
      .sort((a,b)=>Number(a.layer||0)-Number(b.layer||0));

    const layerSet=new Set(items.filter(it=>it.type!=='group').map(it=>Number(it.layer)||0));
    const groupCache=new Map();
    for(const layer of layerSet)groupCache.set(layer,{x:0,y:0,scale:1,rotation:0,opacity:1});
    for(const group of items){
      if(group.type!=='group')continue;
      const groupLayer=Number(group.layer)||0;
      const range=Math.max(0,Number(group.groupRange)||1);
      const gx=Number(currentValue(group,'x',state.playhead)||0);
      const gy=Number(currentValue(group,'y',state.playhead)||0);
      const gs=Number(currentValue(group,'scale',state.playhead)||0)/100;
      const gr=Number(currentValue(group,'rotation',state.playhead)||0);
      const go=Number(currentValue(group,'opacity',state.playhead)||0)/100;
      for(const [layer,data] of groupCache){
        const delta=groupLayer-layer;
        if(delta>0&&delta<=range){
          data.x+=gx;data.y+=gy;data.scale*=gs;data.rotation+=gr;data.opacity*=go;
        }
      }
    }
    window.__mmPreviewGroupCache=groupCache;
    try {
      for(const item of items){
        if(item.type==='group'||item.type==='audio')continue;
        const local=Number(state.playhead)-Number(item.start||0);
        let alpha=Math.max(0,Math.min(1,Number(currentValue(item,'opacity',state.playhead)||0)/100));
        if(Number(item.fadeIn)>0)alpha*=Math.max(0,Math.min(1,local/Number(item.fadeIn)));
        if(Number(item.fadeOut)>0)alpha*=Math.max(0,Math.min(1,(Number(item.dur)-local)/Number(item.fadeOut)));
        pctx.save();
        const tr=itemPreviewTransform(item,items,state.playhead);
        const group=groupCache.get(Number(item.layer)||0);
        pctx.globalAlpha=alpha*Math.max(0,Math.min(1,Number(group?.opacity??1)));
        pctx.translate(tr.x,tr.y);
        pctx.rotate(tr.rotation);
        pctx.scale(tr.scale*(item.flipX?-1:1),tr.scale);
        applyCanvasEffects(pctx,item);
        const hideSource=window.__mmBackgroundOnlyIds instanceof Set&&window.__mmBackgroundOnlyIds.has(item.id);
        if(!hideSource){
        const asset=typeof findAsset==='function'?findAsset(item.assetId):null;
        const bw=tr.baseW,bh=tr.baseH;
        if(item.type==='text'||item.type==='voice'){
          drawTextObject(pctx,item,bw,bh);
        }else if(item.type==='shape'){
          pctx.fillStyle=item.fill||'#3e9a85';
          pctx.strokeStyle=item.stroke||'#fff';
          pctx.lineWidth=item.strokeWidth||5;
          pctx.beginPath();
          pctx.roundRect(-bw/2,-bh/2,bw,bh,item.radius||12);
          pctx.fill();
          if(item.strokeWidth)pctx.stroke();
        }else if(asset&&asset.kind==='image'){
          const image=getMediaImage(asset);
          if(image&&image.complete&&image.naturalWidth>0)pctx.drawImage(image,-bw/2,-bh/2,bw,bh);
        }else if(asset&&asset.kind==='video'){
          const video=getMediaVideo(asset);
          if(video){
            try{
              const target=(Number(item.inPoint)||0)+local*(Number(currentValue(item,'speed',state.playhead)||1));
              video.currentTime=target;
              if(video.readyState>=2&&video.videoWidth>0)pctx.drawImage(video,-bw/2,-bh/2,bw,bh);
            }catch{}
          }
        }else if(item.type==='transition'){
          pctx.fillStyle='#fff';pctx.font='40px sans-serif';pctx.textAlign='center';pctx.fillText('SCENE TRANSITION',0,0);
        }
        }
        pctx.restore();
      }
      if(!items.length){
        pctx.save();pctx.textAlign='center';pctx.fillStyle='#e8edf655';pctx.font='700 42px sans-serif';
        pctx.fillText('編集を始めよう',w/2,h/2-60);
        pctx.fillStyle='#d5d9e077';pctx.font='24px sans-serif';
        pctx.fillText('上の「ボイス・テキスト・素材」から追加できます',w/2,h/2-10);
        pctx.font='21px sans-serif';
        pctx.fillText('タイムラインで選択 → 右側で数値やスライダーを調整',w/2,h/2+34);
        pctx.fillStyle='#91bfffaa';pctx.font='18px sans-serif';
        pctx.fillText('プレビュー上でドラッグ移動・四隅でサイズ変更',w/2,h/2+76);
        pctx.restore();
      }
      drawPreviewSelection(items);
    } finally {
      window.__mmPreviewGroupCache=null;
    }
  };
})();