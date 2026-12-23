/* MovieMaker Web: project background and inline visual-effect controls. */
(() => {
  const $ = (s, r=document) => r.querySelector(s);
  const hex = (v, fallback) => /^#[0-9a-f]{6}$/i.test(String(v||'')) ? String(v) : fallback;
  const safeRender = () => {
    try { if (typeof renderPreview === 'function') renderPreview(); } catch (e) { console.warn('Background preview update failed', e); }
  };
  const saveAfterEdit = () => {
    try { if (typeof renderProperties === 'function') renderProperties(); } catch {}
    try { if (typeof renderTimeline === 'function') renderTimeline(); } catch {}
  };

  function syncProjectBackground() {
    if (typeof state === 'undefined') return;
    const color = hex(state.projectColor, '#1f1f1f');
    const stage = $('.stage-wrap');
    const canvas = $('#previewCanvas');
    if (stage) stage.style.backgroundColor = color;
    if (canvas) canvas.style.backgroundColor = color;
    const input = $('#mmProjectBackgroundColor');
    if (input && input.value.toLowerCase() !== color.toLowerCase()) input.value = color;
  }

  function addProjectBackgroundControl() {
    if ($('#mmProjectBackgroundControl')) return;
    const host = $('.stage-head') || $('.stage-wrap');
    if (!host) return;
    const wrap = document.createElement('div');
    wrap.id = 'mmProjectBackgroundControl';
    wrap.className = 'mm-project-background-control';
    wrap.title = 'プロジェクト全体のキャンバス背景色';
    const text = document.createElement('span');
    text.textContent = '背景色';
    const input = document.createElement('input');
    input.type = 'color';
    input.id = 'mmProjectBackgroundColor';
    input.value = hex(state?.projectColor, '#1f1f1f');
    input.setAttribute('aria-label', 'キャンバス背景色');
    let started = false;
    const begin = () => { if (!started) { started = true; try { snapshot(); } catch {} } };
    input.addEventListener('pointerdown', begin);
    input.addEventListener('focus', begin);
    input.addEventListener('input', () => {
      begin();
      state.projectColor = input.value;
      syncProjectBackground();
      safeRender();
    });
    input.addEventListener('change', () => {
      state.projectColor = input.value;
      started = false;
      syncProjectBackground();
      safeRender();
      saveAfterEdit();
    });
    const reset = document.createElement('button');
    reset.type = 'button';
    reset.textContent = '戻す';
    reset.title = '標準の背景色に戻す';
    reset.addEventListener('click', () => {
      try { snapshot(); } catch {}
      state.projectColor = '#1f1f1f';
      input.value = '#1f1f1f';
      syncProjectBackground();
      safeRender();
      saveAfterEdit();
    });
    wrap.append(text, input, reset);
    host.append(wrap);
    syncProjectBackground();
  }

  function field(labelText, control) {
    const label = document.createElement('div');
    label.className = 'mm-background-effect-field';
    const name = document.createElement('span');
    name.textContent = labelText;
    label.append(name, control);
    return label;
  }
  function colorControl(fx, key, labelText, fallback, owner) {
    const input = document.createElement('input');
    input.type = 'color';
    input.value = hex(fx[key] || (key === 'color' ? owner?.backgroundFill : ''), fallback);
    input.setAttribute('aria-label', labelText);
    let started = false;
    const begin = () => { if (!started) { started = true; try { snapshot(); } catch {} } };
    input.addEventListener('pointerdown', begin);
    input.addEventListener('focus', begin);
    input.addEventListener('input', () => {
      begin();
      fx[key] = input.value;
      if (key === 'color' && fx.name === '背景塗りつぶし') owner.backgroundFill = input.value;
      safeRender();
    });
    input.addEventListener('change', () => {
      fx[key] = input.value;
      if (key === 'color' && fx.name === '背景塗りつぶし') owner.backgroundFill = input.value;
      started = false;
      safeRender();
      saveAfterEdit();
    });
    return field(labelText, input);
  }
  function assetControl(fx, labelText) {
    const select = document.createElement('select');
    const none = document.createElement('option');
    none.value = '';
    none.textContent = '素材を選択…';
    select.append(none);
    const assets = Array.isArray(state?.assets) ? state.assets : [];
    assets.filter(asset => {
      const kind = String(asset.kind || asset.type || '').toLowerCase();
      return kind !== 'audio' && kind !== 'sound' && kind !== 'music';
    }).forEach(asset => {
      const option = document.createElement('option');
      option.value = String(asset.id);
      option.textContent = String(asset.name || asset.filename || asset.fileName || asset.title || asset.id || '素材');
      select.append(option);
    });
    select.value = String(fx.assetId || '');
    select.addEventListener('change', () => {
      try { snapshot(); } catch {}
      fx.assetId = select.value || '';
      safeRender();
      saveAfterEdit();
    });
    return field(labelText, select);
  }
  function numberControl(fx, key, labelText, fallback, min, max, step) {
    const input = document.createElement('input');
    input.type = 'number';
    input.min = String(min); input.max = String(max); input.step = String(step);
    input.value = String(fx[key] ?? fallback);
    input.addEventListener('change', () => {
      const value = Number(input.value);
      if (!Number.isFinite(value)) return;
      try { snapshot(); } catch {}
      fx[key] = Math.max(min, Math.min(max, value));
      input.value = String(fx[key]);
      safeRender();
      saveAfterEdit();
    });
    return field(labelText, input);
  }

  function selectControl(fx,key,labelText,choices,fallback) {
    const select=document.createElement('select');
    choices.forEach(([value,label])=>{
      const option=document.createElement('option');option.value=value;option.textContent=label;select.append(option);
    });
    select.value=String(fx[key]??fallback??choices[0]?.[0]??'');
    select.addEventListener('change',()=>{
      try{snapshot()}catch{}
      fx[key]=select.value;
      safeRender();saveAfterEdit();
    });
    return field(labelText,select);
  }
  function addNumbers(controls,fx,definitions) {
    definitions.forEach(([key,label,fallback,min,max,step])=>{
      controls.append(numberControl(fx,key,label,fallback,min,max,step));
    });
  }

  function addInlineEffectControls(body, owner) {
    if (!body || !owner) return;
    const queues = new Map();
    [...(owner.effects || []), ...(owner.audioEffects || [])].forEach(fx => {
      const key = String(fx.name || '');
      if (!queues.has(key)) queues.set(key, []);
      queues.get(key).push(fx);
    });
    body.querySelectorAll('.mm-effect-card').forEach(card => {
      if (card.querySelector('.mm-background-effect-controls')) return;
      const title = card.querySelector('.fx-title strong')?.textContent?.trim();
      if (!title) return;
      const fx = queues.get(title)?.shift();
      if (!fx) return;
      const controls = document.createElement('div');
      controls.className = 'mm-background-effect-controls';
      const addColor = (key,label,fallback) => controls.append(colorControl(fx,key,label,fallback,owner));
      const addNumbersForEffect = definitions => addNumbers(controls,fx,definitions);
      const directions=[['left','左'],['right','右'],['top','上'],['bottom','下']];

      if (title === '背景塗りつぶし') {
        addColor('color','塗りつぶし色','#202124');
        addColor('color2','模様の背景色','#30343b');
        addNumbersForEffect([
          ['opacity','不透明度',100,0,100,1],
          ['padding','余白（負の値で縮小）',0,-2000,2000,1],
          ['patternSpacing','模様の間隔',24,4,256,1],
          ['patternSize','模様の太さ・大きさ',3,1,128,1],
          ['patternAngle','模様の角度',0,-180,180,1]
        ]);
        controls.append(selectControl(fx,'pattern','塗りパターン',[
          ['solid','単色'],['linear','線形グラデーション'],['radial','円形グラデーション'],
          ['stripes','縞模様'],['dots','水玉模様'],['grid','グリッド線'],['image','画像']
        ],'solid'));
        controls.append(selectControl(fx,'blendMode','合成モード',[
          ['source-over','通常'],['multiply','乗算'],['screen','スクリーン'],['overlay','オーバーレイ'],
          ['darken','比較（暗）'],['lighten','比較（明）'],['color-dodge','覆い焼き'],['color-burn','焼き込み'],
          ['hard-light','ハードライト'],['soft-light','ソフトライト'],['difference','差分'],['exclusion','除外'],
          ['lighter','加算'],['hue','色相'],['saturation','彩度'],['color','カラー'],['luminosity','輝度']
        ],'source-over'));
        const bgOnly=document.createElement('label');
        bgOnly.className='mm-background-only-toggle';
        const bgOnlyInput=document.createElement('input');
        bgOnlyInput.type='checkbox';bgOnlyInput.checked=!!fx.backgroundOnly;
        bgOnlyInput.addEventListener('change',()=>{
          try{snapshot()}catch{}
          fx.backgroundOnly=bgOnlyInput.checked;
          safeRender();saveAfterEdit();
        });
        const bgOnlyText=document.createElement('span');bgOnlyText.textContent='背景のみ表示（元の文字・画像を隠す）';
        bgOnly.append(bgOnlyInput,bgOnlyText);controls.append(bgOnly);
        controls.append(assetControl(fx,'模様に使う画像（画像パターン時）'));
        addNumbersForEffect([['patternScale','画像パターン倍率',1,.05,20,.05]]);
      } else if (title === '前景塗りつぶし') {
        addColor('color','前景色','#ffffff');
      } else if (title === 'グラデーション') {
        addColor('colorA','開始色','#ff4b6e');
        addColor('colorB','終了色','#3b8cff');
      } else if (['網点','漫画（スクリーントーン）','網点影','網点影（内側）','網点縁取り'].includes(title)) {
        addColor('color','ドット色','#111111');
      } else if (['パーティクル','粒子化','粒子化しながら登場退場','放射光','ハロ','グロー'].includes(title)) {
        addColor('color','色','#ffffff');
      }

      if (['背景画像','画像の貼り付け','敷き詰め','複製して反転'].includes(title)) {
        controls.append(assetControl(fx,'使用する素材'));
        if(title==='背景画像')addColor('color','素材がない場合の背景色','#202124');
        if(title==='画像の貼り付け'||title==='敷き詰め'){
          addNumbersForEffect([['scale','サイズ倍率',1,.05,10,.05]]);
        }
        if(title==='画像の貼り付け'||title==='複製して反転'){
          addNumbersForEffect([['offsetX','X位置',0,-4000,4000,1],['offsetY','Y位置',0,-4000,4000,1]]);
        }
        if(title==='敷き詰め'){
          addNumbersForEffect([['spacing','間隔',0,0,200,1]]);
        }
      } else if(title==='注目カメラ') {
        addNumbersForEffect([['zoom','ズーム倍率',1.5,.1,8,.05],['targetX','注目位置X',0,-4000,4000,1],['targetY','注目位置Y',0,-4000,4000,1]]);
      } else if(title==='中心位置') {
        addNumbersForEffect([['targetX','中心位置X',0,-4000,4000,1],['targetY','中心位置Y',0,-4000,4000,1]]);
      } else if(title==='円形配置') {
        addNumbersForEffect([['radius','半径',180,0,3000,1],['angle','開始角度',0,-3600,3600,1],['speed','回転速度',0,-360,360,.1]]);
      } else if(title==='描画位置') {
        addNumbersForEffect([['offsetX','X位置',0,-4000,4000,1],['offsetY','Y位置',0,-4000,4000,1]]);
      } else if(['描画位置（極座標）','極座標変換（描画位置）'].includes(title)) {
        addNumbersForEffect([['angle','角度',0,-3600,3600,1],['radius','半径',180,0,3000,1]]);
      } else if(title==='極座標変換') {
        addNumbersForEffect([['angle','変換角度',0,-3600,3600,1],['strength','変換強度',50,0,100,1]]);
      } else if(['クリッピング','斜めクリッピング','場面切り替え（ルール画像）'].includes(title)) {
        addNumbersForEffect([
          [title==='場面切り替え（ルール画像）'?'transitionProgress':'clipPercent','表示量（%）',100,0,100,1],
          ['softness','境界の柔らかさ',0,0,100,1]
        ]);
        controls.append(selectControl(fx,'direction','方向',title==='斜めクリッピング'?[['left','左'],['right','右']]:directions,'left'));
        if(title==='斜めクリッピング')addNumbersForEffect([['clipAngle','斜め角度',35,-89,89,1]]);
      } else if(title==='画面内に収まるように拡大縮小') {
        addNumbersForEffect([['margin','余白',24,0,500,1]]);
      } else if(title==='余白追加') {
        addNumbersForEffect([['padding','余白',40,0,1000,1]]);
      } else if(['メッシュ変形','ディスプレイスメントマップ'].includes(title)) {
        addNumbersForEffect([['amplitude','変形の強さ',20,0,300,1],['frequency','細かさ',4,.1,24,.1],['phase','位相',0,-3600,3600,1]]);
      } else if(title==='モーショントラッキング') {
        addNumbersForEffect([['targetX','追従位置X',0,-4000,4000,1],['targetY','追従位置Y',0,-4000,4000,1]]);
      } else if(title==='ランダム配置') {
        addNumbersForEffect([['radius','移動範囲',120,0,2000,1],['seed','乱数シード',1,0,999999,1]]);
      } else if(title==='シャープ化') {
        addNumbersForEffect([['amount','シャープ強度',50,0,100,1]]);
      }
      if(controls.childElementCount)card.append(controls);
    });
  }

  const oldRenderProperties = renderProperties;
  renderProperties = function(...args) {
    const result = oldRenderProperties.apply(this, args);
    const body = $('#propertyBody');
    const item = typeof selectedItem === 'function' ? selectedItem() : null;
    if (body && item) addInlineEffectControls(body, item);
    syncProjectBackground();
    return result;
  };

  const oldRenderPreview = renderPreview;
  renderPreview = function(...args) {
    syncProjectBackground();
    const result = oldRenderPreview.apply(this, args);
    syncProjectBackground();
    return result;
  };

  const style = document.createElement('style');
  style.id = 'mm-background-controls-style';
  style.textContent = [
    '.mm-project-background-control{display:inline-flex!important;align-items:center!important;gap:6px!important;flex:0 0 auto!important;margin-left:auto!important;padding:3px 7px!important;border:1px solid var(--mm-border,#aaa)!important;border-radius:6px!important;background:var(--mm-panel-2,#e8e8e8)!important;color:var(--mm-text,#222)!important;font-size:11px!important;white-space:nowrap!important}',
    '.mm-project-background-control input[type=color],.mm-background-effect-field input[type=color]{width:30px!important;height:25px!important;min-width:30px!important;padding:1px!important;border:1px solid var(--mm-border,#888)!important;border-radius:4px!important;background:transparent!important;cursor:pointer!important}',
    '.mm-project-background-control button{height:25px!important;min-width:35px!important;padding:2px 6px!important;font-size:10px!important}',
    '.mm-background-effect-controls{display:flex!important;align-items:center!important;gap:9px!important;flex-wrap:wrap!important;margin-top:8px!important;padding:7px!important;border-top:1px solid var(--mm-border-soft,#555)!important}',
    '.mm-background-effect-field{display:inline-flex!important;align-items:center!important;gap:6px!important;font-size:11px!important;color:var(--mm-text,#ddd)!important}',
    '.mm-background-only-toggle{display:inline-flex!important;align-items:center!important;gap:6px!important;font-size:11px!important;color:var(--mm-text,#ddd)!important;cursor:pointer!important}',
    '.mm-background-effect-field input[type=number],.mm-background-effect-field select{height:27px!important;max-width:155px!important;min-width:75px!important;padding:3px 6px!important;box-sizing:border-box!important}',
    '@media(max-width:650px){.mm-project-background-control{margin-left:0!important}.mm-background-effect-controls{gap:6px!important}}'
  ].join('\n');
  document.head.append(style);
  addProjectBackgroundControl();
  syncProjectBackground();
})();