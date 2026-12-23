/* YMM4-like per-character text effects, reveal/hide timing, and scroll retention. */
(() => {
  if (typeof drawTextObject !== 'function' || typeof applyCanvasEffects !== 'function') return;
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,Number(v)||0));
  const baseDrawText=drawTextObject;
  const baseApplyEffects=applyCanvasEffects;
  let measureCanvas=document.createElement('canvas');
  let measure=measureCanvas.getContext('2d');
  let layouts=new WeakMap();
  const frameDuration=()=>1/Math.max(1,Number(state?.fps)||30);
  const isTextItem=item=>item&&(item.type==='text'||item.type==='voice');

  function graphemes(text){
    if(typeof Intl!=='undefined'&&Intl.Segmenter){
      const segmenter=new Intl.Segmenter(undefined,{granularity:'grapheme'});
      return Array.from(segmenter.segment(text),x=>x.segment);
    }
    return Array.from(text);
  }
  function hashSeed(value){
    let h=2166136261;
    for(const ch of String(value||'')){h^=ch.codePointAt(0);h=Math.imul(h,16777619)}
    return h>>>0;
  }
  function randomOrder(indices,seed){
    const out=indices.slice();
    let x=seed||1;
    for(let i=out.length-1;i>0;i--){
      x^=x<<13;x^=x>>>17;x^=x<<5;
      const j=(x>>>0)%(i+1);[out[i],out[j]]=[out[j],out[i]];
    }
    return out;
  }
  function orderFor(direction,count,seed){
    const all=Array.from({length:count},(_,i)=>i);
    if(direction==='last')return all.reverse();
    if(direction==='random')return randomOrder(all,seed);
    return all;
  }
  function buildLayout(item,boxW,boxH){
    const text=String(item.text??item.title??'');
    const family=String(item.fontFamily||'Noto Sans JP');
    const safeFamily=/^(serif|sans-serif|monospace|cursive|fantasy|system-ui)$/i.test(family)
      ?family:'"'+family.replace(/"/g,'')+'"';
    const size=Math.max(1,Number(item.fontSize)||72);
    const weight=String(item.fontWeight||((/Great Vibes|Allura|Dancing Script|Pacifico|Caveat|Sacramento|Parisienne|Satisfy|Marck Script|Courgette|Playball|Kaushan Script|Yellowtail|Tangerine|Yuji Syuku|Yuji Mai|Yomogi|Klee One/.test(family))?'400':'700'));
    const style=item.fontStyle==='italic'?'italic':'normal';
    const font=style+' '+weight+' '+size+'px '+safeFamily+', sans-serif';
    const fontSpec=font;
    const lineHeight=size*clamp(item.lineHeight??1.22,.8,2.5);
    const letterSpacing=Number(item.letterSpacing)||0;
    const align=['left','center','right'].includes(item.textAlign)?item.textAlign:'center';
    const key=[text,font,boxW,boxH,lineHeight,letterSpacing,align].join('|');
    const cached=layouts.get(item);
    if(cached?.key===key)return cached;
    measure.font=font;
    const rows=[];
    let current=[],currentWidth=0;
    const pushLine=()=>{rows.push({glyphs:current,width:currentWidth});current=[];currentWidth=0};
    for(const sourceLine of text.split('\n')){
      for(const glyph of graphemes(sourceLine)){
        const width=measure.measureText(glyph).width;
        const advance=width+(current.length?letterSpacing:0);
        if(current.length&&currentWidth+advance>Math.max(1,boxW))pushLine();
        const actualAdvance=width+(current.length?letterSpacing:0);
        current.push({text:glyph,width});
        currentWidth+=actualAdvance;
      }
      pushLine();
    }
    if(!rows.length)rows.push({glyphs:[],width:0});
    const maxLines=Math.max(1,Math.floor(boxH/lineHeight));
    const visibleRows=rows.slice(0,maxLines);
    const totalHeight=visibleRows.length*lineHeight;
    const startY=-(visibleRows.length-1)*lineHeight/2;
    const glyphs=[];
    let logicalIndex=0;
    visibleRows.forEach((row,rowIndex)=>{
      let x=align==='left'?-boxW/2:align==='right'?boxW/2-row.width:-row.width/2;
      row.glyphs.forEach((glyph,glyphIndex)=>{
        const center=x+glyph.width/2;
        glyphs.push({
          text:glyph.text,width:glyph.width,x:center,
          y:startY+rowIndex*lineHeight,index:logicalIndex++
        });
        x+=glyph.width+((glyphIndex<row.glyphs.length-1)?letterSpacing:0);
      });
    });
    const result={key,glyphs,count:glyphs.length,fontSize:size,lineHeight,letterSpacing,font:fontSpec};
    layouts.set(item,result);
    return result;
  }

  function prepareCharacterTiming(item,layout){
    const count=layout.count,duration=Math.max(frameDuration(),Number(item.dur)||frameDuration());
    const displayStep=Math.max(0,Number(item.displayInterval)||0)/1000;
    const hideStep=Math.max(0,Number(item.hideInterval)||0)/1000;
    const seed=hashSeed(String(item.id)+'|'+String(item.text||''));
    const displayOrder=orderFor(item.displayDirection||'first',count,seed^0x45d9f3b);
    const hideOrder=orderFor(item.hideDirection||'first',count,seed^0x119de1f3);
    const displayAt=new Array(count).fill(0),hideAt=new Array(count).fill(duration);
    displayOrder.forEach((index,order)=>{displayAt[index]=order*displayStep});
    if(hideStep>0){
      const hideStart=Math.max(0,duration-count*hideStep);
      hideOrder.forEach((index,order)=>{hideAt[index]=Math.min(duration,hideStart+order*hideStep)});
    }
    return {displayAt,hideAt,duration};
  }

  function drawCharacter(ctx,item,glyph,boxW,layout,perCharacter){
    const displayAt=glyph.displayAt,hideAt=glyph.hideAt;
    const now=Math.max(0,Number(state.playhead)-Number(item.start||0));
    if(now+1e-7<displayAt||now>=hideAt)return;
    const charItem=Object.assign({},item,{
      text:glyph.text,
      textAlign:'center',
      splitCharacters:false,
      displayInterval:0,
      hideInterval:0,
      start:Number(item.start||0)+(perCharacter?displayAt:0),
      dur:Math.max(frameDuration(),hideAt-(perCharacter?displayAt:0)),
      id:perCharacter?String(item.id)+'::glyph::'+glyph.index:item.id,
      __mmCharacterUnit:true
    });
    ctx.save();
    try{
      ctx.translate(glyph.x,glyph.y);
      if(perCharacter){
        baseApplyEffects.call(this,ctx,charItem);
      }
      const backgroundOnly=(charItem.effects||[]).some(fx=>fx.enabled!==false&&fx.name==='背景塗りつぶし'&&fx.backgroundOnly);
      if(!backgroundOnly){
        ctx.font=layout.font;ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';
        if(Number(charItem.outline)>0){
          ctx.strokeStyle=charItem.outlineColor||'#222';
          ctx.lineWidth=Math.max(0,Number(charItem.outline)||0)*2;
          ctx.strokeText(glyph.text,0,0);
        }
        ctx.fillStyle=charItem.textColor||'#fff';
        ctx.fillText(glyph.text,0,0);
      }
    }catch(error){console.warn('Character renderer skipped a glyph',error)}
    finally{ctx.restore()}
  }

  drawTextObject=function(ctx,item,boxW,boxH){
    if(!isTextItem(item))return baseDrawText.apply(this,arguments);
    const split=!!item.splitCharacters;
    const display=Number(item.displayInterval)||0;
    const hide=Number(item.hideInterval)||0;
    if(!split&&display<=0&&hide<=0)return baseDrawText.apply(this,arguments);
    const layout=buildLayout(item,Math.max(1,Number(boxW)||1),Math.max(1,Number(boxH)||1));
    if(!layout.count)return;
    const timing=prepareCharacterTiming(item,layout);
    for(const glyph of layout.glyphs){
      drawCharacter.call(this,ctx,item,{
        ...glyph,
        displayAt:timing.displayAt[glyph.index]||0,
        hideAt:timing.hideAt[glyph.index]??timing.duration
      },boxW,layout,split);
    }
  };

  // In split mode, do not apply the whole-stack transform once to the full line.
  // The same effect stack is evaluated independently for every grapheme below.
  applyCanvasEffects=function(ctx,item,...args){
    if(isTextItem(item)&&item.splitCharacters&&!item.__mmCharacterUnit)return undefined;
    return baseApplyEffects.apply(this,[ctx,item,...args]);
  };

  if(document.fonts?.addEventListener){
    document.fonts.addEventListener('loadingdone',()=>{layouts=new WeakMap();requestAnimationFrame(()=>{try{renderPreview()}catch{}})});
  }

  const $=(selector,root=document)=>root.querySelector(selector);
  const style=document.createElement('style');
  style.id='mm-character-text-scroll-style';
  style.textContent=[
    '.mm-char-section{margin:9px 0;border:1px solid var(--mm-border,#45474d);border-radius:6px;background:var(--mm-panel-2,#303135);overflow:hidden}',
    '.mm-char-section>summary{padding:8px 10px;cursor:pointer;font-weight:600;list-style:none}',
    '.mm-char-section>summary::-webkit-details-marker{display:none}',
    '.mm-char-settings{padding:9px;display:flex;flex-direction:column;gap:9px}',
    '.mm-char-row{display:grid;grid-template-columns:minmax(100px,1fr) minmax(90px,1fr);align-items:center;gap:8px;font-size:11px;color:var(--mm-text,#ddd)}',
    '.mm-char-row input[type=number],.mm-char-row select{width:100%;min-width:0;height:29px;box-sizing:border-box}',
    '.mm-char-check{display:flex;align-items:center;gap:8px;font-size:12px;cursor:pointer}',
    '.mm-char-note{font-size:10px;line-height:1.55;color:var(--mm-muted,#aaa)}'
  ].join('\n');
  document.head.append(style);

  function addCharacterSettings(item,body){
    if(!isTextItem(item)||!body||body.querySelector('.mm-char-section'))return;
    if(item.splitCharacters===undefined)item.splitCharacters=false;
    if(item.displayInterval===undefined)item.displayInterval=0;
    if(item.displayDirection===undefined)item.displayDirection='first';
    if(item.hideInterval===undefined)item.hideInterval=0;
    if(item.hideDirection===undefined)item.hideDirection='first';

    const section=document.createElement('details');
    section.className='mm-char-section';
    section.open=true;
    const summary=document.createElement('summary');
    summary.textContent='テキスト / テキストアニメーション';
    section.append(summary);
    const content=document.createElement('div');content.className='mm-char-settings';

    let historyStarted=false;
    const begin=()=>{if(!historyStarted){try{snapshot()}catch{}historyStarted=true}};
    const finish=()=>{historyStarted=false;try{window.mmQueueAutoSave?.()}catch{}};
    const update=(key,value)=>{
      begin();item[key]=value;
      layouts.delete(item);
      requestPreview();
    };
    const checkRow=document.createElement('label');checkRow.className='mm-char-check';
    const split=document.createElement('input');split.type='checkbox';split.className='mm-char-setting';split.checked=!!item.splitCharacters;
    split.addEventListener('pointerdown',begin);split.addEventListener('change',()=>{
      update('splitCharacters',split.checked);finish();
    });
    const splitText=document.createElement('span');splitText.textContent='文字ごとに分割';
    checkRow.append(split,splitText);content.append(checkRow);

    function numberRow(label,key,min,max,step){
      const row=document.createElement('label');row.className='mm-char-row';
      const text=document.createElement('span');text.textContent=label;
      const input=document.createElement('input');input.type='number';input.className='mm-char-setting';
      input.min=String(min);input.max=String(max);input.step=String(step);input.value=String(item[key]??0);
      input.addEventListener('focus',begin);input.addEventListener('pointerdown',begin);
      input.addEventListener('input',()=>{
        const value=Number(input.value);if(!Number.isFinite(value))return;
        update(key,clamp(value,min,max));
      });
      input.addEventListener('change',()=>{
        const value=Number(input.value);if(Number.isFinite(value)){item[key]=clamp(value,min,max);input.value=String(item[key]);layouts.delete(item);requestPreview()}
        finish();
      });
      row.append(text,input);return row;
    }
    function selectRow(label,key,choices){
      const row=document.createElement('label');row.className='mm-char-row';
      const text=document.createElement('span');text.textContent=label;
      const select=document.createElement('select');select.className='mm-char-setting';
      choices.forEach(([value,title])=>{const option=document.createElement('option');option.value=value;option.textContent=title;select.append(option)});
      select.value=item[key]||'first';
      select.addEventListener('focus',begin);select.addEventListener('pointerdown',begin);
      select.addEventListener('change',()=>{update(key,select.value);finish()});
      row.append(text,select);return row;
    }
    content.append(
      numberRow('表示間隔（ms）','displayInterval',0,10000,1),
      selectRow('表示方向','displayDirection',[['first','先頭から'],['last','末尾から'],['random','ランダム']]),
      numberRow('非表示間隔（ms）','hideInterval',0,10000,1),
      selectRow('非表示方向','hideDirection',[['first','先頭から'],['last','末尾から'],['random','ランダム']])
    );
    const note=document.createElement('div');note.className='mm-char-note';
    note.textContent='「文字ごとに分割」をONにすると、映像エフェクトの変形・回転・不透明度などを文字単位で適用します。表示間隔・非表示間隔はミリ秒単位です。';
    content.append(note);
    section.append(content);body.append(section);
  }

  function requestPreview(){
    if(window.__mmCharacterPreviewPending)return;
    window.__mmCharacterPreviewPending=true;
    requestAnimationFrame(()=>{window.__mmCharacterPreviewPending=false;try{renderPreview()}catch(error){console.warn(error)}});
  }

  function captureScroll(){
    const selectors=[
      '#propertyBody','#trackScroll','#trackHeads','.dock.left .dock-body',
      '.dock.right .dock-body','#assetList','.asset-list','#mmCommunityBody',
      '.dialog-body'
    ];
    const saved=[];
    for(const selector of selectors){
      const el=$(selector);
      if(el)saved.push({el,top:el.scrollTop,left:el.scrollLeft});
    }
    return saved;
  }
  function restoreScroll(saved){
    if(!saved?.length)return;
    const apply=()=>saved.forEach(s=>{
      if(!s.el?.isConnected)return;
      if(Math.abs(s.el.scrollTop-s.top)>1)s.el.scrollTop=s.top;
      if(Math.abs(s.el.scrollLeft-s.left)>1)s.el.scrollLeft=s.left;
    });
    apply();requestAnimationFrame(apply);
  }

  if(typeof renderProperties==='function'){
    const previousRenderProperties=renderProperties;
    renderProperties=function(...args){
      const scroll=captureScroll();
      const result=previousRenderProperties.apply(this,args);
      const item=typeof selectedItem==='function'?selectedItem():null;
      addCharacterSettings(item,$('#propertyBody'));
      restoreScroll(scroll);
      return result;
    };
  }
  if(typeof renderTimeline==='function'){
    const previousRenderTimeline=renderTimeline;
    renderTimeline=function(...args){
      const scroll=captureScroll(),result=previousRenderTimeline.apply(this,args);
      restoreScroll(scroll);return result;
    };
  }
  if(typeof renderAssets==='function'){
    const previousRenderAssets=renderAssets;
    renderAssets=function(...args){
      const scroll=captureScroll(),result=previousRenderAssets.apply(this,args);
      restoreScroll(scroll);return result;
    };
  }

  window.mmCharacterTextRuntime={
    graphemeSegmentation:'Intl.Segmenter',
    perCharacterEffects:true,
    revealHideIntervals:true,
    directions:['first','last','random']
  };
})();