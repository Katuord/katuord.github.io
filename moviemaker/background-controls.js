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
    if (!window.state) return;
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
    const wrap = document.createElement('label');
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
      if (window.state) state.projectColor = input.value;
      syncProjectBackground();
      safeRender();
    });
    input.addEventListener('change', () => {
      if (window.state) state.projectColor = input.value;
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
      if (window.state) state.projectColor = '#1f1f1f';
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
    const label = document.createElement('label');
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
      const queue = queues.get(title);
      const fx = queue?.shift();
      if (!fx) return;
      const controls = document.createElement('div');
      controls.className = 'mm-background-effect-controls';
      let added = false;

      if (title === '背景塗りつぶし') {
        controls.append(colorControl(fx, 'color', '塗りつぶし色', '#202124', owner));
        added = true;
      } else if (title === '前景塗りつぶし') {
        controls.append(colorControl(fx, 'color', '前景色', '#ffffff', owner));
        added = true;
      } else if (title === 'グラデーション') {
        controls.append(
          colorControl(fx, 'colorA', '開始色', '#ff4b6e', owner),
          colorControl(fx, 'colorB', '終了色', '#3b8cff', owner)
        );
        added = true;
      } else if (['網点','漫画（スクリーントーン）','網点影','網点影（内側）','網点縁取り'].includes(title)) {
        controls.append(colorControl(fx, 'color', 'ドット色', '#111111', owner));
        added = true;
      } else if (['パーティクル','粒子化','粒子化しながら登場退場','放射光','ハロ','グロー'].includes(title)) {
        controls.append(colorControl(fx, 'color', '色', '#ffffff', owner));
        added = true;
      } else if (['背景画像','画像の貼り付け','敷き詰め','複製して反転'].includes(title)) {
        controls.append(assetControl(fx, '使用する素材'));
        if (title === '背景画像') controls.append(colorControl(fx, 'color', '素材がない場合の背景色', '#202124', owner));
        if (title === '背景画像' || title === '画像の貼り付け' || title === '敷き詰め') {
          controls.append(numberControl(fx, 'opacity', '不透明度（%）', 100, 0, 100, 1));
        }
        if (title === '画像の貼り付け' || title === '敷き詰め') {
          controls.append(numberControl(fx, 'scale', 'サイズ倍率', 1, .05, 10, .05));
        }
        if (title === '敷き詰め') controls.append(numberControl(fx, 'spacing', '間隔', 0, 0, 200, 1));
        added = true;
      }
      if (added) card.append(controls);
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
    '.mm-background-effect-field input[type=number],.mm-background-effect-field select{height:27px!important;max-width:155px!important;min-width:75px!important;padding:3px 6px!important;box-sizing:border-box!important}',
    '@media(max-width:650px){.mm-project-background-control{margin-left:0!important}.mm-background-effect-controls{gap:6px!important}}'
  ].join('\n');
  document.head.append(style);
  addProjectBackgroundControl();
  syncProjectBackground();
})();