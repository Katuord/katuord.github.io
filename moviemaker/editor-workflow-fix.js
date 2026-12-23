/* MovieMaker Web workflow update:
   - stable manual dock sizing
   - one shared timeline scroll viewport
   - 50-layer limit and no same-layer clip overlaps
   - lightweight clip dragging
   - per-property start/end animation and inline easing controls
   Project/account contents are never removed. */
(() => {
  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => Array.from(root.querySelectorAll(s));
  const LIMIT = 50;
  const frame = () => 1 / Math.max(1, Number(state.fps) || 30);
  const sceneOf = item => item.scene || 'メイン';
  const clampN = (v, lo, hi) => Math.max(lo, Math.min(hi, Number(v) || 0));
  const near = (a, b) => Math.abs(a - b) < 0.00001;
  const overlap = (start, dur, other) =>
    start < Number(other.start || 0) + Number(other.dur || 0) - 0.0001 &&
    start + dur > Number(other.start || 0) + 0.0001;

  // Ignore old auto-restored panel sizes. New sizes are persisted only after a
  // deliberate user drag; viewport resize does not rewrite the chosen widths.
  const leftDock = $('.dock.left');
  const rightDock = $('.dock.right');
  const workspace = $('.workspace');
  const timeline = $('.timeline');
  const timelineBody = $('.timeline-body');
  const heads = $('#trackHeads');
  const trackScroll = $('#trackScroll');
  const layoutKey = 'mm-ui-layout-v2';
  let layoutPrefs = {};
  try { layoutPrefs = JSON.parse(localStorage.getItem(layoutKey) || '{}') || {}; } catch {}
  if (leftDock) leftDock.style.width = clampN(layoutPrefs.leftWidth || 195, 150, 420) + 'px';
  if (rightDock) rightDock.style.width = clampN(layoutPrefs.rightWidth || 340, 240, 500) + 'px';
  if (timeline && Number(layoutPrefs.timelineHeight) > 210) {
    timeline.style.height = clampN(layoutPrefs.timelineHeight, 210, Math.max(260, innerHeight * 0.75)) + 'px';
    timeline.style.maxHeight = 'none';
  }
  const saveManualLayout = () => {
    try {
      layoutPrefs.leftWidth = leftDock ? Math.round(leftDock.getBoundingClientRect().width) : 195;
      layoutPrefs.rightWidth = rightDock ? Math.round(rightDock.getBoundingClientRect().width) : 340;
      layoutPrefs.timelineHeight = timeline ? Math.round(timeline.getBoundingClientRect().height) : null;
      localStorage.setItem(layoutKey, JSON.stringify(layoutPrefs));
    } catch {}
  };
  ['splitLeft', 'splitRight', 'timelineSplitter'].forEach(id => {
    const handle = $('#' + id);
    if (!handle || handle.dataset.mmStableLayout) return;
    handle.dataset.mmStableLayout = 'true';
    handle.addEventListener('pointerup', saveManualLayout);
    handle.addEventListener('pointercancel', saveManualLayout);
  });

  // One scroll owner for layer labels and clips. The old two-column arrangement
  // used unrelated scroll containers, which caused row drift while scrolling.
  let unified = $('.mm-timeline-unified');
  if (timelineBody && heads && trackScroll && !unified) {
    unified = document.createElement('div');
    unified.className = 'mm-timeline-unified';
    timelineBody.replaceChildren(unified);
    unified.append(heads, trackScroll);
  }
  const style = document.createElement('style');
  style.id = 'mm-workflow-layer-animation-style';
  style.textContent = [
    '.workspace{display:flex!important;grid-template-columns:none!important;grid-template-rows:none!important;min-width:0!important;overflow:hidden!important}',
    '.workspace>.dock.left{flex:0 0 auto!important;min-width:150px!important;max-width:none!important}',
    '.workspace>.dock.right{flex:0 0 auto!important;min-width:240px!important;max-width:none!important}',
    '.workspace>.stage-area{flex:1 1 0!important;min-width:260px!important;min-height:0!important}',
    '.workspace>.splitter.vertical{flex:0 0 6px!important;width:6px!important;min-width:6px!important;cursor:col-resize!important;touch-action:none!important}',
    '.timeline{min-width:0!important;overflow:hidden!important}',
    '.timeline-body{display:block!important;min-height:0!important;overflow:hidden!important;padding:0!important}',
    '.mm-timeline-unified{display:flex!important;flex-direction:row!important;align-items:flex-start!important;justify-content:flex-start!important;width:100%!important;height:100%!important;min-width:0!important;min-height:0!important;overflow:auto!important;position:relative!important;overscroll-behavior:contain!important;scrollbar-gutter:stable}',
    '.mm-timeline-unified>#trackHeads{display:block!important;box-sizing:border-box!important;position:sticky!important;left:0!important;top:auto!important;z-index:20!important;flex:0 0 var(--headw,150px)!important;width:var(--headw,150px)!important;min-width:var(--headw,150px)!important;max-width:var(--headw,150px)!important;height:max-content!important;overflow:visible!important;margin:0!important;padding:0!important;background:var(--mm-panel,#292a2d)!important}',
    '.mm-timeline-unified>#trackScroll{display:block!important;position:relative!important;flex:0 0 auto!important;width:max-content!important;min-width:0!important;height:max-content!important;overflow:visible!important;margin:0!important;padding:0!important}',
    '.mm-timeline-unified .timeline-content{min-width:0!important;height:max-content!important;position:relative!important}',
    '.mm-timeline-unified .track-head-spacer{box-sizing:border-box!important;height:27px!important;min-height:27px!important;position:sticky!important;top:0!important;left:0!important;z-index:22!important;background:var(--mm-panel-2,#303135)!important}',
    '.mm-timeline-unified .ruler{box-sizing:border-box!important;height:27px!important;min-height:27px!important;position:sticky!important;top:0!important;z-index:10!important;margin:0!important}',
    '.mm-timeline-unified .track-head{height:var(--rowh,40px)!important;min-height:var(--rowh,40px)!important;box-sizing:border-box!important;margin:0!important}',
    '.mm-timeline-unified .track-row{height:var(--rowh,40px)!important;min-height:var(--rowh,40px)!important;box-sizing:border-box!important;overflow:visible!important;margin:0!important}',
    '.mm-timeline-unified>#trackScroll .ruler{width:100%!important;min-width:100%!important}',
    '.mm-timeline-zoombar{position:absolute!important;right:9px!important;top:50%!important;transform:translateY(-50%)!important;z-index:30!important;display:flex!important;align-items:center!important;gap:5px!important;padding:3px 6px!important;border:1px solid var(--mm-border,#555)!important;border-radius:6px!important;background:var(--mm-panel-2,#303135)!important;color:var(--mm-text,#222)!important;font-size:11px!important;box-shadow:0 1px 4px #0002!important}',
    '.mm-timeline-zoombar button{width:22px!important;height:22px!important;padding:0!important;line-height:1!important;border:1px solid var(--mm-border,#777)!important;border-radius:4px!important;background:var(--mm-control,#fff)!important;color:var(--mm-control-text,#222)!important}',
    '.mm-timeline-zoombar input[type=range]{width:104px!important;height:18px!important;accent-color:var(--mm-accent,#2878c7)!important;margin:0!important;cursor:ew-resize!important}',
    '.mm-timeline-zoombar output{min-width:36px!important;text-align:right!important;font-variant-numeric:tabular-nums!important}',
    '.mm-timeline-unified .clip{will-change:transform,left,width;touch-action:none}',
    '.mm-timeline-unified .track-heads{scrollbar-width:none}',
    '.mm-animation-toggle{flex:none!important;width:42px!important;height:22px!important;min-width:42px!important;padding:0 4px!important;font-size:10px!important;line-height:1!important;border:1px solid var(--mm-border,#555)!important;background:var(--mm-control,#fff)!important;color:var(--mm-text,#222)!important}',
    '.mm-animation-toggle[aria-expanded="true"]{background:var(--mm-accent,#2878c7)!important;color:white!important;border-color:var(--mm-accent,#2878c7)!important}',
    '.prop-slider-row{grid-template-columns:84px minmax(50px,1fr) 62px 23px 25px!important;gap:5px!important}',
    '.mm-animation-panel{margin:2px 0 8px 84px!important;padding:8px!important;border:1px solid var(--mm-border,#b9bdc3)!important;border-left:3px solid var(--mm-accent,#2878c7)!important;border-radius:4px!important;background:var(--mm-panel-3,#fafafa)!important;color:var(--mm-text,#202124)!important;display:flex!important;flex-direction:column!important;gap:7px!important}',
    '.mm-animation-panel[hidden]{display:none!important}',
    '.mm-animation-values{display:grid!important;grid-template-columns:1fr 1fr!important;gap:8px!important}',
    '.mm-animation-field{display:flex!important;flex-direction:column!important;gap:3px!important;min-width:0!important}',
    '.mm-animation-field label,.mm-animation-ease label{font-size:10px!important;color:var(--mm-muted,#666)!important}',
    '.mm-animation-field input,.mm-animation-ease select{width:100%!important;min-width:0!important;height:26px!important;background:var(--mm-control,#fff)!important;color:var(--mm-control-text,#202124)!important;border:1px solid var(--mm-border,#aaa)!important;border-radius:3px!important;padding:3px 5px!important}',
    '.mm-animation-ease{display:grid!important;grid-template-columns:78px minmax(0,1fr) auto!important;gap:6px!important;align-items:end!important}',
    '.mm-animation-ease button{height:26px!important;padding:2px 7px!important;font-size:10px!important}',
    '.mm-animation-help{font-size:10px!important;color:var(--mm-muted,#666)!important;line-height:1.5!important}',
    '.mm-animation-graph{width:100%!important;height:92px!important;display:block!important;border:1px solid var(--mm-border-soft,#d3d6da)!important;border-radius:3px!important;background:var(--mm-panel-3,#fafafa)!important;touch-action:none!important}',
    '.mm-animation-panel button{color:var(--mm-control-text,#202124)!important}',
    '.mm-ymm-middle{display:none!important}',
    '.mm-ymm-point-row{min-width:0!important}',
    'body.mm-timeline-dragging,body.mm-timeline-dragging *{cursor:grabbing!important;user-select:none!important;-webkit-user-select:none!important}',
    '@media(max-width:900px){.mm-animation-panel{margin-left:0!important}.prop-slider-row{grid-template-columns:72px minmax(40px,1fr) 58px 22px 42px!important}}'
  ].join('\n');
  document.head.append(style);

  // Layer placement helpers.
  function canPlace(item, layer, start, dur, occupied) {
    const eps = 0.0001;
    return !occupied.some(other =>
      other !== item &&
      sceneOf(other) === sceneOf(item) &&
      Number(other.layer) === layer &&
      start < Number(other.start || 0) + Number(other.dur || 0) - eps &&
      start + dur > Number(other.start || 0) + eps
    );
  }
  function findPlacement(item, preferred, occupied, requestedStart = Number(item.start || 0), requestedDur = Math.max(frame(), Number(item.dur || 0))) {
    const wanted = clampN(Math.round(Number(preferred) || 0), 0, LIMIT - 1);
    const layers = Array.from({length: LIMIT}, (_, i) => i).sort((a,b) =>
      Math.abs(a - wanted) - Math.abs(b - wanted) || a - b
    );
    for (const layer of layers) {
      if (canPlace(item, layer, requestedStart, requestedDur, occupied)) {
        return { layer, start: requestedStart, shifted: false };
      }
    }
    // All 50 layers are occupied at this time. Preserve the item by moving it
    // to the earliest free time slot rather than stacking it on another clip.
    let best = null;
    for (const layer of layers) {
      const intervals = occupied
        .filter(other => other !== item && sceneOf(other) === sceneOf(item) && Number(other.layer) === layer)
        .map(other => ({ start: Number(other.start || 0), end: Number(other.start || 0) + Number(other.dur || 0) }))
        .sort((a,b) => a.start - b.start);
      let candidateStart = requestedStart;
      for (const interval of intervals) {
        if (candidateStart + requestedDur <= interval.start + 0.0001) break;
        if (candidateStart < interval.end - 0.0001 && candidateStart + requestedDur > interval.start + 0.0001) {
          candidateStart = interval.end;
        }
      }
      if (!best || candidateStart < best.start) best = { layer, start: candidateStart, shifted: true };
    }
    return best || { layer: wanted, start: requestedStart, shifted: true };
  }
  function normalizeLayerCollisions() {
    if (!Array.isArray(state.items)) return false;
    let changed = false;
    const original = state.items.slice();
    const ordered = original.slice().sort((a,b) =>
      clampN(a.layer,0,LIMIT-1) - clampN(b.layer,0,LIMIT-1) ||
      sceneOf(a).localeCompare(sceneOf(b)) ||
      Number(a.start || 0) - Number(b.start || 0)
    );
    const placed = [];
    for (const item of ordered) {
      const preferred = clampN(Math.round(Number(item.layer) || 0), 0, LIMIT - 1);
      const oldLayer = Number(item.layer) || 0;
      const placement = findPlacement(item, preferred, placed);
      if (!near(oldLayer, placement.layer)) { item.layer = placement.layer; changed = true; }
      if (!near(Number(item.start || 0), placement.start)) { item.start = placement.start; changed = true; }
      placed.push(item);
    }
    const highest = state.items.reduce((max,item) => Math.max(max, clampN(Math.round(Number(item.layer) || 0),0,LIMIT-1)), 0);
    const wantedCount = clampN(Math.max(Number(state.layerCount) || 8, highest + 1), 1, LIMIT);
    if (Number(state.layerCount) !== wantedCount) { state.layerCount = wantedCount; changed = true; }
    return changed;
  }
  function updateLayerButton() {
    const button = $('#addLayer');
    if (!button) return;
    button.textContent = state.layerCount >= LIMIT ? '＋ レイヤー 50/50' : '＋ レイヤー ' + state.layerCount + '/' + LIMIT;
    button.disabled = Number(state.layerCount) >= LIMIT;
    button.title = '最大50レイヤー。追加したレイヤーはタイムラインを縦スクロールして表示できます。';
  }

  // New clips start at the first lane by default. A deliberate timeline drop
  // or an explicit layer passed by the caller still takes priority.
  if (typeof makeItem === 'function') {
    const originalMakeItem = makeItem;
    makeItem = function(type, extra = {}) {
      const item = originalMakeItem(type, extra);
      const hasDropLayer = window.__dropLayer !== undefined && window.__dropLayer !== null &&
        Number.isFinite(Number(window.__dropLayer));
      const hasExplicitLayer = Object.prototype.hasOwnProperty.call(extra || {}, 'layer') &&
        extra.layer !== undefined && extra.layer !== null && Number.isFinite(Number(extra.layer));
      const preferred = hasDropLayer ? Number(window.__dropLayer) : hasExplicitLayer ? Number(extra.layer) : 0;
      const placement = findPlacement(item, preferred, state.items);
      item.layer = placement.layer;
      item.start = placement.start;
      state.layerCount = Math.max(Number(state.layerCount) || 8, item.layer + 1);
      if (placement.shifted) toast('空きレイヤーがなかったため、開始位置を後ろへ移動しました');
      return item;
    };
  }

  // Some media import paths create clips without going through makeItem.
  // Normalize every newly-created media clip to the earliest available lane too.
  if (typeof addAssetToTimeline === 'function') {
    const originalAddAssetToTimeline = addAssetToTimeline;
    addAssetToTimeline = function(asset, ...args) {
      const hadDropLayer = window.__dropLayer !== undefined && window.__dropLayer !== null &&
        Number.isFinite(Number(window.__dropLayer));
      const previousDropLayer = window.__dropLayer;
      if (!hadDropLayer) window.__dropLayer = 0;
      const before = new Set((state.items || []).map(item => item.id));
      let result;
      try {
        result = originalAddAssetToTimeline(asset, ...args);
      } finally {
        window.__dropLayer = previousDropLayer;
      }
      const created = (state.items || []).filter(item => !before.has(item.id));
      if (created.length) {
        const createdIds = new Set(created.map(item => item.id));
        const occupied = (state.items || []).filter(item => !createdIds.has(item.id));
        const preferred = hadDropLayer ? Number(previousDropLayer) : 0;
        for (const item of created) {
          const placement = findPlacement(item, preferred, occupied,
            Number(item.start ?? state.playhead ?? 0), Math.max(frame(), Number(item.dur || frame())));
          item.layer = placement.layer;
          item.start = placement.start;
          occupied.push(item);
        }
        state.layerCount = clampN(Math.max(Number(state.layerCount) || 8,
          ...state.items.map(item => Number(item.layer || 0) + 1)), 1, LIMIT);
        renderTimeline();
        renderPreview();
        updateTransport();
        updateLayerButton();
      }
      return result;
    };
  }
  if (typeof renderAll === 'function') {
    const originalRenderAll = renderAll;
    renderAll = function() {
      normalizeLayerCollisions();
      updateLayerButton();
      return originalRenderAll();
    };
  }
  const addLayerButton = $('#addLayer');
  if (addLayerButton) {
    addLayerButton.onclick = () => {
      if (Number(state.layerCount) >= LIMIT) {
        toast('レイヤーは最大50までです');
        updateLayerButton();
        return;
      }
      snapshot();
      state.layerCount = Math.min(LIMIT, (Number(state.layerCount) || 0) + 1);
      renderTimeline();
      updateLayerButton();
      toast('レイヤー ' + state.layerCount + ' を追加しました');
    };
    updateLayerButton();
  }

  // One scroll position controls both the layer-name column and clip rows.
  if (unified) {
    unified.addEventListener('scroll', () => {
      // Keep sticky left column and ruler in the same scroll frame.
      if (heads) heads.style.transform = 'translateY(0)';
    }, { passive: true });
    trackScroll?.addEventListener('wheel', event => {
      if (event.ctrlKey) return; // preserve timeline zoom shortcut
      if (event.altKey) {
        event.preventDefault();
        event.stopImmediatePropagation();
        unified.scrollTop += event.deltaY;
      } else if (Math.abs(event.deltaX) > 0) {
        event.preventDefault();
        event.stopImmediatePropagation();
        unified.scrollLeft += event.deltaX;
      }
    }, { passive: false });
  }

  // Directly own the horizontal splitter drag. This avoids competing native
  // handlers that could leave the timeline height unchanged on some browsers.
  const timelineSplitHandle = $('#timelineSplitter');
  if (timelineSplitHandle && timeline && !timelineSplitHandle.dataset.mmDirectResize) {
    timelineSplitHandle.dataset.mmDirectResize = 'true';
    timelineSplitHandle.addEventListener('pointerdown', event => {
      if (event.button !== 0) return;
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      const startY = event.clientY;
      const startHeight = timeline.getBoundingClientRect().height;
      const pointerId = event.pointerId;
      try { timelineSplitHandle.setPointerCapture(pointerId); } catch {}
      document.body.classList.add('mm-resizing-vertical');
      const move = ev => {
        if (ev.pointerId !== pointerId) return;
        ev.preventDefault();
        const maxHeight = Math.max(260, innerHeight * 0.78);
        const nextHeight = clampN(startHeight - (ev.clientY - startY), 210, maxHeight);
        timeline.style.height = Math.round(nextHeight) + 'px';
        timeline.style.maxHeight = 'none';
        timeline.style.flex = '0 0 auto';
      };
      const finish = ev => {
        if (ev && ev.pointerId !== undefined && ev.pointerId !== pointerId) return;
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', finish);
        window.removeEventListener('pointercancel', cancel);
        document.body.classList.remove('mm-resizing-vertical');
        saveManualLayout();
      };
      const cancel = () => finish();
      window.addEventListener('pointermove', move, { passive: false });
      window.addEventListener('pointerup', finish, { once: true });
      window.addEventListener('pointercancel', cancel, { once: true });
    }, true);
  }

  // Explicit time-scale control: the ruler width follows this value and can
  // be adjusted by dragging the slider, +/- buttons, or Ctrl+wheel.
  const timelineTop = $('.timeline-top');
  if (timelineTop && !$('.mm-timeline-zoombar', timelineTop)) {
    timelineTop.style.position = 'relative';
    const zoomBar = document.createElement('div');
    zoomBar.className = 'mm-timeline-zoombar';
    zoomBar.innerHTML = '<span>時間幅</span><button type="button" data-mm-zoom="-">−</button><input type="range" min="18" max="240" step="1" aria-label="タイムラインの時間幅"><button type="button" data-mm-zoom="+">＋</button><output></output>';
    const range = zoomBar.querySelector('input');
    const output = zoomBar.querySelector('output');
    const getZoom = () => clampN(state.zoom || 72, 18, 240);
    let zoomFrame = 0;
    const paintZoom = () => {
      range.value = String(getZoom());
      output.value = Math.round(getZoom()) + ' px/s';
      output.textContent = output.value;
    };
    const applyZoom = value => {
      state.zoom = clampN(value, 18, 240);
      paintZoom();
      if (!zoomFrame) zoomFrame = requestAnimationFrame(() => {
        zoomFrame = 0;
        renderTimeline();
      });
    };
    range.addEventListener('input', () => applyZoom(Number(range.value)));
    zoomBar.querySelector('[data-mm-zoom="-"]').addEventListener('click', () => applyZoom(getZoom() - 8));
    zoomBar.querySelector('[data-mm-zoom="+"]').addEventListener('click', () => applyZoom(getZoom() + 8));
    paintZoom();
    timelineTop.append(zoomBar);
  }
  if (unified && !unified.dataset.mmZoomWheel) {
    unified.dataset.mmZoomWheel = 'true';
    unified.addEventListener('wheel', event => {
      if (!event.ctrlKey) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      const current = clampN(state.zoom || 72, 18, 240);
      const next = current * (event.deltaY < 0 ? 1.08 : 0.92);
      state.zoom = clampN(next, 18, 240);
      const range = $('.mm-timeline-zoombar input');
      const output = $('.mm-timeline-zoombar output');
      if (range) range.value = String(state.zoom);
      if (output) { output.value = Math.round(state.zoom) + ' px/s'; output.textContent = output.value; }
      renderTimeline();
    }, { passive: false, capture: true });
  }

  // Fix native file/asset drops after the timeline became one shared scroller.
  // The old handler used trackScroll.scrollTop, which is no longer the scroll owner.
  window.addEventListener('drop', async event => {
    event.preventDefault();
    event.stopImmediatePropagation();
    $('#dropOverlay')?.style && ($('#dropOverlay').style.display = 'none');
    if (!trackScroll || !unified) return;
    const rect = trackScroll.getBoundingClientRect();
    const viewRect = unified.getBoundingClientRect();
    const headWidth = heads?.getBoundingClientRect().width || 0;
    const inTimeline = event.clientX >= rect.left && event.clientX <= viewRect.right &&
      event.clientX >= viewRect.left + headWidth && event.clientY >= viewRect.top && event.clientY <= viewRect.bottom;
    if (inTimeline) {
      const x = Math.max(0, event.clientX - rect.left);
      const y = Math.max(0, event.clientY - rect.top);
      const fps = Math.max(1, Number(state.fps) || 30);
      state.playhead = clampN(Math.round((x / Math.max(1, Number(state.zoom) || 72)) * fps) / fps, 0, Number(state.duration) || 0);
      const rowHeight = Math.max(1, parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--rowh')) || 40);
      const layer = clampN(Math.floor((y - 27) / rowHeight), 0, Math.max(0, Number(state.layerCount) - 1));
      window.__dropStart = state.playhead;
      window.__dropLayer = layer;
    } else {
      window.__dropStart = undefined;
      window.__dropLayer = undefined;
    }
    if (event.dataTransfer?.files?.length) {
      if (typeof readFiles === 'function') {
        $('#fileInput').dataset.target = '';
        await readFiles(event.dataTransfer.files);
      }
    } else {
      const assetId = event.dataTransfer?.getData('text/asset');
      const asset = assetId ? findAsset(assetId) : null;
      if (asset) {
        if (inTimeline) {} // intentional no-op: drop target is checked below
        if (inTimeline) addAssetToTimeline(asset);
      }
    }
    window.__dropLayer = undefined;
    window.__dropStart = undefined;
  }, true);

  // A lightweight timeline drag: move/resize DOM nodes while the pointer moves,
  // then update state and render once on release. The old handler rebuilt every
  // layer and every clip on every pointermove, which caused severe Chromebook lag.
  function getClipNode(id) {
    return document.querySelector('.clip[data-id="' + CSS.escape(String(id)) + '"]');
  }
  function currentItemsForScene(scene) {
    return state.items.filter(item => sceneOf(item) === scene);
  }
  function clipPointerDownFast(event, item, clip) {
    if (event.button !== 0) return;
    if (item.locked) { toast('このアイテムはロックされています'); return; }

    const ctrlHeld = event.ctrlKey;
    const clickedWasSelected = state.selected.includes(item.id);
    const selectionCountBefore = state.selected.length;
    let selectionChanged = false;
    if (ctrlHeld) {
      if (clickedWasSelected) {
        // Ctrl+click toggles an item off; do not start moving a deselected clip.
        state.selected = state.selected.filter(id => id !== item.id);
        event.preventDefault();
        event.stopPropagation();
        renderTimeline();
        renderProperties();
        return;
      }
      state.selected = [...new Set([...state.selected, item.id])];
      selectionChanged = true;
    } else if (!clickedWasSelected) {
      // Plain click always selects only the clicked item.
      state.selected = [item.id];
      selectionChanged = true;
    }

    const grip = event.target?.closest?.('.grip,.clip-grip,.resize-handle');
    const grips = Array.from(clip.querySelectorAll('.grip,.clip-grip,.resize-handle'));
    const isLeftGrip = !!grip && (grip.classList.contains('left') || grip.dataset.edge === 'left' || grip.dataset.side === 'left' || grip === grips[0]);
    const mode = grip ? (isLeftGrip ? 'left' : 'right') : 'move';
    const moving = mode === 'move' ? selectedItems().slice() : [item];
    const records = moving.map(target => ({
      item: target,
      id: target.id,
      start: Number(target.start || 0),
      dur: Math.max(frame(), Number(target.dur || frame())),
      inPoint: Number(target.inPoint || 0),
      layer: clampN(Math.round(Number(target.layer) || 0), 0, LIMIT - 1),
      node: getClipNode(target.id)
    }));
    const startX = event.clientX;
    const startY = event.clientY;
    const pps = Math.max(1, Number(state.zoom) || 72);
    const rowHeight = Math.max(1, parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--rowh')) || 40);
    const fps = Math.max(1, Number(state.fps) || 30);
    let deltaFrames = 0, layerDelta = 0, dirty = false, scheduled = false;
    let didPointerMove = false;
    event.preventDefault();
    event.stopPropagation();
    clip.setPointerCapture?.(event.pointerId);
    document.body.classList.add('mm-timeline-dragging');

    const paint = () => {
      scheduled = false;
      if (!dirty) return;
      dirty = false;
      const delta = deltaFrames / fps;
      if (mode === 'move') {
        records.forEach(record => {
          if (record.node) record.node.style.transform = 'translate(' + (delta * pps) + 'px,' + (layerDelta * rowHeight) + 'px)';
        });
      } else {
        const record = records[0];
        if (!record.node) return;
        if (mode === 'right') {
          const duration = Math.max(frame(), Math.round((record.dur + delta) * fps) / fps);
          record.node.style.width = Math.max(18, duration * pps) + 'px';
        } else {
          const nextStart = clampN(record.start + delta, 0, record.start + record.dur - frame());
          const nextDur = record.dur - (nextStart - record.start);
          record.node.style.left = nextStart * pps + 'px';
          record.node.style.width = Math.max(18, nextDur * pps) + 'px';
        }
      }
    };
    const onMove = ev => {
      if (ev.pointerType === 'mouse' && ev.buttons === 0) return;
      if (Math.hypot(ev.clientX - startX, ev.clientY - startY) >= 3) didPointerMove = true;
      deltaFrames = Math.round(((ev.clientX - startX) / pps) * fps);
      layerDelta = mode === 'move' ? Math.round((ev.clientY - startY) / rowHeight) : 0;
      dirty = true;
      if (!scheduled) {
        scheduled = true;
        requestAnimationFrame(paint);
      }
    };
    const cleanVisuals = () => {
      records.forEach(record => {
        if (record.node) {
          record.node.style.transform = '';
          record.node.style.left = '';
          record.node.style.width = '';
        }
      });
    };
    const finish = cancelled => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      document.body.classList.remove('mm-timeline-dragging');
      if (!deltaFrames && !layerDelta) {
        cleanVisuals();
        if (!cancelled && (selectionChanged || (!ctrlHeld && clickedWasSelected && selectionCountBefore > 1 && !didPointerMove))) {
          if (!ctrlHeld && clickedWasSelected && selectionCountBefore > 1 && !didPointerMove) {
            // Clicking an already-selected clip without Ctrl collapses the group
            // to that one clip; dragging it still moves the whole selected group.
            state.selected = [item.id];
          }
          renderTimeline();
          renderProperties();
        }
        return;
      }
      if (cancelled) { cleanVisuals(); return; }
      snapshot();
      const movingIds = new Set(records.map(record => record.id));
      const occupied = state.items.filter(other => !movingIds.has(other.id));
      let reassigned = false;
      if (mode === 'move') {
        for (const record of records) {
          const requestedStart = Math.max(0, Math.round((record.start + deltaFrames / fps) * fps) / fps);
          const requestedLayer = clampN(record.layer + layerDelta, 0, LIMIT - 1);
          const placement = findPlacement(record.item, requestedLayer, occupied, requestedStart, record.dur);
          record.item.start = placement.start;
          record.item.layer = placement.layer;
          if (placement.layer !== requestedLayer || placement.shifted) reassigned = true;
          occupied.push(record.item);
        }
      } else {
        const record = records[0];
        const otherItems = state.items.filter(other =>
          other !== record.item && sceneOf(other) === sceneOf(record.item) &&
          Number(other.layer) === record.layer
        );
        if (mode === 'right') {
          const requestedDur = Math.max(frame(), Math.round((record.dur + deltaFrames / fps) * fps) / fps);
          const nextStart = otherItems
            .filter(other => Number(other.start) >= record.start)
            .reduce((min, other) => Math.min(min, Number(other.start)), Infinity);
          record.item.dur = Math.max(frame(), Math.min(requestedDur, Number.isFinite(nextStart) ? nextStart - record.start : requestedDur));
        } else {
          const previousEnd = otherItems
            .filter(other => Number(other.start) + Number(other.dur) <= record.start + 0.0001)
            .reduce((max, other) => Math.max(max, Number(other.start) + Number(other.dur)), 0);
          const requestedStart = clampN(record.start + deltaFrames / fps, previousEnd, record.start + record.dur - frame());
          record.item.start = Math.round(requestedStart * fps) / fps;
          record.item.dur = record.start + record.dur - record.item.start;
          if (['audio','video','voice'].includes(record.item.type)) record.item.inPoint = record.inPoint + (record.item.start - record.start);
        }
      }
      state.layerCount = clampN(Math.max(Number(state.layerCount) || 8, ...state.items.map(x => Number(x.layer) + 1)), 1, LIMIT);
      normalizeLayerCollisions();
      state.duration = Math.max(10, ...state.items.map(x => Number(x.start || 0) + Number(x.dur || 0) + 2));
      renderTimeline();
      renderProperties();
      renderPreview();
      updateTransport();
      updateLayerButton();
      if (reassigned) toast('同じレイヤーに重ならないよう、空きレイヤーへ移動しました');
    };
    const onUp = () => finish(false);
    const onCancel = () => finish(true);
    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', onUp, { once: true });
    window.addEventListener('pointercancel', onCancel, { once: true });
  }
  clipPointerDown = clipPointerDownFast;

  // Make the property controls start/end-first. Each animation block sits directly
  // below its own parameter row (YMM4-like), not in a separate bottom-of-panel tab.
  const previousRenderProperties = renderProperties;
  const numericProps = new Set(['x','y','width','height','scale','opacity','rotation','volume','pan','speed']);
  function ensureAnimationPoints(item, prop) {
    item.points = item.points || {};
    let points = item.points[prop];
    const startValue = Number(item[prop] ?? 0);
    if (!Array.isArray(points) || points.length < 2) {
      points = [
        { t: 0, v: startValue, ease: 'linear', c1: [.25,.1], c2: [.25,1] },
        { t: Number(item.dur || 1), v: startValue, ease: 'linear', c1: [.25,.1], c2: [.25,1] }
      ];
      item.points[prop] = points;
    }
    points.sort((a,b) => Number(a.t) - Number(b.t));
    if (Number(points[0].t) > 0.0001) points.unshift({ ...points[0], t: 0, v: startValue });
    if (Number(points[points.length - 1].t) < Number(item.dur || 1) - 0.0001) {
      points.push({ ...points[points.length - 1], t: Number(item.dur || 1), v: Number(item[prop] ?? 0) });
    }
    points[0].t = 0;
    points[points.length - 1].t = Number(item.dur || 1);
    points[0].c1 = points[0].c1 || [.25,.1];
    points[0].c2 = points[0].c2 || [.25,1];
    points[0].ease = points[0].ease || 'linear';
    return points;
  }
  function drawInlineCurve(canvas, point) {
    if (!canvas || !point) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width, h = canvas.height, pad = 12;
    ctx.clearRect(0,0,w,h);
    ctx.fillStyle = getComputedStyle(document.body).getPropertyValue('--mm-panel-3').trim() || '#fafafa';
    ctx.fillRect(0,0,w,h);
    ctx.strokeStyle = getComputedStyle(document.body).getPropertyValue('--mm-border-soft').trim() || '#d3d6da';
    ctx.lineWidth = 1;
    for (let i=0;i<=4;i++) {
      const x=pad+(w-pad*2)*i/4, y=pad+(h-pad*2)*i/4;
      ctx.beginPath();ctx.moveTo(x,pad);ctx.lineTo(x,h-pad);ctx.stroke();
      ctx.beginPath();ctx.moveTo(pad,y);ctx.lineTo(w-pad,y);ctx.stroke();
    }
    const c1=point.c1||[.25,.1],c2=point.c2||[.25,1];
    const X=x=>pad+x*(w-pad*2),Y=y=>h-pad-y*(h-pad*2);
    ctx.strokeStyle=getComputedStyle(document.body).getPropertyValue('--mm-accent').trim()||'#2878c7';
    ctx.lineWidth=2.5;ctx.beginPath();
    for(let i=0;i<=80;i++){
      const x=i/80;
      const y=easeValue(point.ease||'linear',x,c1,c2);
      if(i===0)ctx.moveTo(X(x),Y(y));else ctx.lineTo(X(x),Y(y));
    }
    ctx.stroke();
    if(point.ease==='custom'){
      ctx.strokeStyle='#d49a38';ctx.lineWidth=1.3;ctx.beginPath();
      ctx.moveTo(X(0),Y(0));ctx.lineTo(X(c1[0]),Y(c1[1]));
      ctx.moveTo(X(1),Y(1));ctx.lineTo(X(c2[0]),Y(c2[1]));ctx.stroke();
      [c1,c2].forEach(p=>{ctx.fillStyle='#e3ae4d';ctx.beginPath();ctx.arc(X(p[0]),Y(p[1]),5,0,Math.PI*2);ctx.fill()});
    }
  }
  function addAnimationPanel(row, item, prop) {
    const control = row.querySelector('[data-prop-range],[data-prop-number]');
    const sourceCfg = propRangeConfig(prop) || {};
    const cfg = {
      ...sourceCfg,
      min: prop==='rotation' ? -3600 : Number(sourceCfg.min ?? control?.min ?? -10000),
      max: prop==='rotation' ? 3600 : Number(sourceCfg.max ?? control?.max ?? 10000),
      step: Number(sourceCfg.step ?? control?.step ?? 1),
      unit: sourceCfg.unit || ''
    };
    const points = ensureAnimationPoints(item, prop);
    const first = points[0], last = points[points.length - 1];
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'mm-animation-toggle';
    toggle.textContent = '動き';
    toggle.title = '開始値・終了値・イージングを設定';
    toggle.setAttribute('aria-label', prop + 'のアニメーション設定');
    toggle.setAttribute('aria-expanded', 'false');
    row.append(toggle);

    const panel = document.createElement('div');
    panel.className = 'mm-animation-panel';
    panel.hidden = true;
    const values = document.createElement('div');
    values.className = 'mm-animation-values';
    const makeValueField = (labelText, point) => {
      const wrap = document.createElement('div');
      wrap.className = 'mm-animation-field';
      const label = document.createElement('label');
      label.textContent = labelText + (cfg.unit ? ' (' + cfg.unit + ')' : '');
      const input = document.createElement('input');
      input.type = 'number';
      input.step = cfg.step;
      input.min = cfg.min;
      input.max = cfg.max;
      input.value = Number(point.v ?? item[prop] ?? 0);
      input.addEventListener('change', () => {
        const next = clampN(input.value, cfg.min, cfg.max);
        snapshot();
        point.v = next;
        if (point === first) item[prop] = next;
        input.value = next;
        renderPreview();
        renderTimeline();
        syncPropControls();
        drawInlineCurve(graph, first);
      });
      wrap.append(label,input);
      return wrap;
    };
    values.append(makeValueField('開始', first), makeValueField('終了', last));

    const easeWrap = document.createElement('div');
    easeWrap.className = 'mm-animation-ease';
    const easeLabel = document.createElement('label');
    easeLabel.textContent = '補間移動';
    const easeSelect = document.createElement('select');
    (Array.isArray(EASES) ? EASES : Object.keys(EASE_LABELS || {})).forEach(name => {
      const option = document.createElement('option');
      option.value = name;
      option.textContent = EASE_LABELS?.[name] || name;
      easeSelect.append(option);
    });
    easeSelect.value = first.ease || 'linear';
    const customButton = document.createElement('button');
    customButton.type = 'button';
    customButton.textContent = 'ベジェ';
    customButton.title = 'カスタムベジェ曲線を編集';
    customButton.addEventListener('click', () => {
      snapshot();
      first.ease = 'custom';
      easeSelect.value = 'custom';
      drawInlineCurve(graph, first);
    });
    easeSelect.addEventListener('change', () => {
      snapshot();
      first.ease = easeSelect.value;
      drawInlineCurve(graph, first);
      renderPreview();
    });
    easeWrap.append(easeLabel,easeSelect,customButton);

    const help = document.createElement('div');
    help.className = 'mm-animation-help';
    help.textContent = 'アイテム開始時から終了時まで自動で補間します。中間点を追加しなくても動きます。';

    const graph = document.createElement('canvas');
    graph.className = 'mm-animation-graph';
    graph.width = 320;
    graph.height = 92;
    graph.setAttribute('aria-label','イージングカーブ');
    let dragHandle = null, historyStarted = false;
    const pointFromEvent = e => {
      const rect=graph.getBoundingClientRect();
      const x=(e.clientX-rect.left)/rect.width*graph.width;
      const y=(e.clientY-rect.top)/rect.height*graph.height;
      const pad=12;
      return [clampN((x-pad)/(graph.width-pad*2),0,1), clampN(1-(y-pad)/(graph.height-pad*2),-0.5,1.5)];
    };
    graph.addEventListener('pointerdown', e => {
      if (first.ease !== 'custom') {
        snapshot();
        first.ease='custom';
        first.c1=first.c1||[.25,.1];
        first.c2=first.c2||[.25,1];
        easeSelect.value='custom';
      }
      const [x,y]=pointFromEvent(e);
      const c1=first.c1||[.25,.1],c2=first.c2||[.25,1];
      const dist1=Math.hypot(x-c1[0],y-c1[1]);
      const dist2=Math.hypot(x-c2[0],y-c2[1]);
      dragHandle=dist1<=dist2?'c1':'c2';
      historyStarted=false;
      graph.setPointerCapture?.(e.pointerId);
      e.preventDefault();
    });
    graph.addEventListener('pointermove', e => {
      if(!dragHandle)return;
      if(!historyStarted){snapshot();historyStarted=true}
      const [x,y]=pointFromEvent(e);
      first[dragHandle]=[x,y];
      drawInlineCurve(graph,first);
    });
    const finishGraph=()=>{
      if(dragHandle){dragHandle=null;historyStarted=false;renderPreview()}
    };
    graph.addEventListener('pointerup',finishGraph);
    graph.addEventListener('pointercancel',finishGraph);

    toggle.addEventListener('click', () => {
      const open = panel.hidden;
      panel.hidden = !open;
      toggle.setAttribute('aria-expanded',String(open));
      toggle.classList.toggle('active',open);
      if(open) requestAnimationFrame(()=>drawInlineCurve(graph,first));
    });

    panel.append(values,easeWrap,help,graph);
    row.insertAdjacentElement('afterend',panel);
  }

  renderProperties = function() {
    previousRenderProperties();
    const body = $('#propertyBody');
    if (!body) return;
    body.querySelector('.mm-ymm-middle')?.remove();
    const item = selectedItem();
    if (!item) return;
    body.querySelectorAll('.prop-slider-row').forEach(row => {
      const control = row.querySelector('[data-prop-range],[data-prop-number]');
      const prop = control?.dataset.propRange || control?.dataset.propNumber;
      if (!prop || row.dataset.mmAnimationBound) return;
      const excluded = new Set(['start','dur','layer','sceneIndex','trackIndex','inPoint','outPoint']);
      const numericValue = item[prop];
      const isAnimatable = numericProps.has(prop) ||
        (!excluded.has(prop) && control?.type==='range' && typeof numericValue==='number' && Number.isFinite(numericValue));
      if (!isAnimatable) return;
      numericProps.add(prop);
      if(prop==='rotation'){
        row.querySelectorAll('[data-prop-range="rotation"],[data-prop-number="rotation"]').forEach(input=>{
          input.min='-3600';input.max='3600';input.step='1';
        });
      }
      row.dataset.mmAnimationBound = 'true';
      addAnimationPanel(row,item,prop);
    });
  };

  // Use the current shared timeline scroll origin when dropping local assets.
  // The capture handler above replaces the older split-scroll calculation.
})();

/* Hard timeline collision + universal clip edge resize.
   This runs after the workflow helpers and captures clip pointer events before
   the legacy handler, so every media type uses the same interaction. */
(() => {
  const $ = (selector, root=document) => root.querySelector(selector);
  const $$ = (selector, root=document) => Array.from(root.querySelectorAll(selector));
  const frame = () => 1 / Math.max(1, Number(state.fps) || 30);
  const fps = () => Math.max(1, Number(state.fps) || 30);
  const pps = () => Math.max(1, Number(state.zoom) || 72);
  const rowHeight = () => Math.max(1, parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--rowh')) || 40);
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const endOf = item => Number(item.start || 0) + Number(item.dur || 0);
  const sameScene = (a,b) => (a.scene || 'メイン') === (b.scene || 'メイン');
  const overlaps = (start,dur,other) =>
    start < Number(other.start || 0) + Number(other.dur || 0) - 0.0001 &&
    start + dur > Number(other.start || 0) + 0.0001;

  const css = document.createElement('style');
  css.id = 'mm-hard-collision-resize-style';
  css.textContent = [
    '.mm-clip-resize-edge{position:absolute!important;top:0!important;bottom:0!important;width:10px!important;z-index:80!important;display:block!important;padding:0!important;margin:0!important;border:0!important;background:transparent!important;opacity:1!important;cursor:ew-resize!important;touch-action:none!important;pointer-events:auto!important}',
    '.mm-clip-resize-edge[data-edge="left"]{left:0!important}',
    '.mm-clip-resize-edge[data-edge="right"]{right:0!important}',
    '.mm-clip-resize-edge::after{content:"";position:absolute;top:35%;bottom:35%;left:3px;width:3px;border-radius:3px;background:#fff;opacity:.62;box-shadow:0 0 2px #000}',
    '.mm-clip-resize-edge[data-edge="right"]::after{left:auto;right:3px}',
    '.mm-clip-resize-edge:hover::after{opacity:1;background:#fff}',
    '.mm-timeline-unified .clip{touch-action:none!important}',
    'body.mm-clip-interacting,body.mm-clip-interacting *{user-select:none!important;-webkit-user-select:none!important}'
  ].join('\n');
  document.head.append(css);

  function attachResizeEdges() {
    $$('.mm-timeline-unified .clip[data-id],#trackScroll .clip[data-id]').forEach(clip => {
      if (getComputedStyle(clip).position === 'static') clip.style.position = 'relative';
      if (!clip.querySelector('.mm-clip-resize-edge[data-edge="left"]')) {
        const edge = document.createElement('div');
        edge.className = 'mm-clip-resize-edge';
        edge.dataset.edge = 'left';
        edge.title = '左端をドラッグして開始位置・長さを変更';
        edge.setAttribute('aria-label','左端をドラッグして長さを変更');
        clip.append(edge);
      }
      if (!clip.querySelector('.mm-clip-resize-edge[data-edge="right"]')) {
        const edge = document.createElement('div');
        edge.className = 'mm-clip-resize-edge';
        edge.dataset.edge = 'right';
        edge.title = '右端をドラッグして長さを変更';
        edge.setAttribute('aria-label','右端をドラッグして長さを変更');
        clip.append(edge);
      }
    });
  }

  if (typeof renderTimeline === 'function') {
    const previousRenderTimeline = renderTimeline;
    renderTimeline = function(...args) {
      const result = previousRenderTimeline.apply(this,args);
      attachResizeEdges();
      return result;
    };
  }

  function beginClipInteraction(event, clip, item) {
    if (event.button !== 0 || item.locked) {
      if (item.locked) toast('このアイテムはロックされています');
      return;
    }
    const id = String(item.id);
    const selected = Array.isArray(state.selected) ? state.selected.slice() : [];
    const wasSelected = selected.includes(id);
    const ctrl = !!event.ctrlKey;
    const edge = event.target.closest('.mm-clip-resize-edge')?.dataset.edge || '';
    let selectionChanged = false;

    if (ctrl) {
      if (wasSelected) {
        state.selected = selected.filter(value => value !== id);
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        renderTimeline();
        renderProperties();
        return;
      }
      state.selected = [...new Set([...selected,id])];
      selectionChanged = true;
    } else if (!wasSelected) {
      state.selected = [id];
      selectionChanged = true;
    }

    // Ctrl is reserved for additive selection; edge trimming is a normal drag.
    const mode = ctrl ? 'move' : (edge === 'left' || edge === 'right' ? edge : 'move');
    const scene = item.scene || 'メイン';
    const moving = mode === 'move'
      ? state.items.filter(entry => state.selected.includes(entry.id) && (entry.scene || 'メイン') === scene)
      : [item];
    const records = moving.map(entry => ({
      item: entry,
      id: entry.id,
      start: Number(entry.start || 0),
      dur: Math.max(frame(),Number(entry.dur || frame())),
      inPoint: Number(entry.inPoint || 0),
      layer: clamp(Math.round(Number(entry.layer) || 0),0,49),
      node: document.querySelector('.clip[data-id="' + CSS.escape(String(entry.id)) + '"]')
    }));
    if (!records.length) return;

    const movingIds = new Set(records.map(record => record.id));
    // Index clips once when a drag begins. Re-scanning every project item for
    // every selected clip on every pointer frame made large timelines stutter.
    const laneMap = new Map();
    for (const entry of state.items) {
      const key = String(entry.scene || 'メイン') + '|' + (Number(entry.layer) || 0);
      let lane = laneMap.get(key);
      if (!lane) laneMap.set(key, lane = []);
      lane.push(entry);
    }
    const laneFor = (sceneName, layer) =>
      laneMap.get(String(sceneName || 'メイン') + '|' + (Number(layer) || 0)) || [];
    const earliestStart = Math.min(...records.map(record => record.start));
    const startX = event.clientX;
    const startY = event.clientY;
    const pointerId = event.pointerId;
    let latestX = startX;
    let latestY = startY;
    let didDrag = false;
    let raf = 0;
    let changedByWall = false;
    let lastResolved = {deltaFrames:0,layerDelta:0,start:null,dur:null};

    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    try { clip.setPointerCapture(pointerId); } catch {}
    document.body.classList.add('mm-clip-interacting');

    function resolveMove(rawDeltaFrames, rawLayerDelta) {
      let deltaFrames = rawDeltaFrames;
      let layerDelta = rawLayerDelta;
      deltaFrames = Math.max(deltaFrames,Math.ceil(-earliestStart * fps() - 0.00001));
      const delta = deltaFrames / fps();

      // A vertical lane change is rejected as one unit if any selected clip
      // would land on top of another clip in the destination lane.
      if (layerDelta !== 0) {
        const blocked = records.some(record => {
          const targetLayer = clamp(record.layer + layerDelta,0,49);
          return laneFor(record.item.scene, targetLayer).some(other =>
            !movingIds.has(other.id) &&
            overlaps(record.start + delta,record.dur,other)
          );
        });
        if (blocked) {
          layerDelta = 0;
          changedByWall = true;
        }
      }

      // Same-lane movement stops at the nearest clip edge instead of jumping
      // through it or being silently reassigned to a different layer/time.
      if (layerDelta === 0 && deltaFrames !== 0) {
        if (deltaFrames > 0) {
          let maxFrames = deltaFrames;
          for (const record of records) {
            const next = laneFor(record.item.scene, record.layer).filter(other =>
              !movingIds.has(other.id) &&
              Number(other.start || 0) >= record.start + record.dur - 0.0001
            );
            for (const other of next) {
              const gapFrames = Math.floor((Number(other.start) - (record.start + record.dur)) * fps() + 0.00001);
              maxFrames = Math.min(maxFrames,Math.max(0,gapFrames));
            }
          }
          if (maxFrames < deltaFrames) changedByWall = true;
          deltaFrames = maxFrames;
        } else {
          let minFrames = deltaFrames;
          for (const record of records) {
            const previous = laneFor(record.item.scene, record.layer).filter(other =>
              !movingIds.has(other.id) &&
              endOf(other) <= record.start + 0.0001
            );
            for (const other of previous) {
              const gapFrames = Math.ceil((endOf(other) - record.start) * fps() - 0.00001);
              minFrames = Math.max(minFrames,Math.min(0,gapFrames));
            }
          }
          if (minFrames > deltaFrames) changedByWall = true;
          deltaFrames = minFrames;
        }
      }
      return {deltaFrames,layerDelta};
    }

    function resizeValues(rawDeltaFrames) {
      const record = records[0];
      const lane = laneFor(record.item.scene, record.layer).filter(other => other !== record.item);
      if (mode === 'right') {
        const nextStart = lane
          .filter(other => Number(other.start || 0) >= record.start + 0.0001)
          .reduce((min,other) => Math.min(min,Number(other.start || 0)),Infinity);
        const maxDur = Number.isFinite(nextStart)
          ? Math.max(frame(),nextStart-record.start)
          : Infinity;
        const dur = clamp(record.dur + rawDeltaFrames / fps(),frame(),maxDur);
        return {start:record.start,dur};
      }
      const previousEnd = lane
        .map(endOf)
        .filter(end => end <= record.start + 0.0001)
        .reduce((max,end) => Math.max(max,end),0);
      const originalEnd = record.start + record.dur;
      const minStart = Math.min(previousEnd,originalEnd-frame());
      const start = clamp(record.start + rawDeltaFrames / fps(),minStart,originalEnd-frame());
      return {start,dur:originalEnd-start};
    }

    function resolve() {
      const rawDeltaFrames = Math.round(((latestX-startX) / pps()) * fps());
      const rawLayerDelta = mode === 'move'
        ? Math.round((latestY-startY) / rowHeight())
        : 0;
      if (mode === 'move') {
        const result = resolveMove(rawDeltaFrames,rawLayerDelta);
        lastResolved = {deltaFrames:result.deltaFrames,layerDelta:result.layerDelta,start:null,dur:null};
      } else {
        const result = resizeValues(rawDeltaFrames);
        lastResolved = {deltaFrames:rawDeltaFrames,layerDelta:0,start:result.start,dur:result.dur};
      }
      return lastResolved;
    }

    function paint() {
      raf = 0;
      const result = resolve();
      if (mode === 'move') {
        const dx = result.deltaFrames / fps() * pps();
        const dy = result.layerDelta * rowHeight();
        records.forEach(record => {
          if (record.node) record.node.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
        });
      } else {
        const record = records[0];
        if (!record.node) return;
        const start = result.start;
        const dur = result.dur;
        record.node.style.left = start * pps() + 'px';
        record.node.style.width = Math.max(18,dur * pps()) + 'px';
      }
    }

    function cleanupVisuals() {
      records.forEach(record => {
        if (!record.node) return;
        record.node.style.transform = '';
        record.node.style.left = '';
        record.node.style.width = '';
      });
    }

    const finish = cancelled => {
      window.removeEventListener('pointermove',onMove);
      window.removeEventListener('pointerup',onUp);
      window.removeEventListener('pointercancel',onCancel);
      if (raf) cancelAnimationFrame(raf);
      document.body.classList.remove('mm-clip-interacting');
      if (!didDrag || cancelled) {
        cleanupVisuals();
        const collapse = !ctrl && wasSelected && selected.length > 1 && !didDrag;
        if (!cancelled && (selectionChanged || collapse)) {
          if (collapse) state.selected = [id];
          renderTimeline();
          renderProperties();
        }
        return;
      }

      const result = resolve();
      cleanupVisuals();
      if (mode === 'move') {
        const delta = result.deltaFrames / fps();
        for (const record of records) {
          record.item.start = Math.max(0,Math.round((record.start + delta) * fps()) / fps());
          record.item.layer = clamp(record.layer + result.layerDelta,0,49);
        }
        state.layerCount = clamp(Math.max(Number(state.layerCount) || 8,...state.items.map(entry => Number(entry.layer) + 1)),1,50);
      } else {
        const record = records[0];
        record.item.start = Math.max(0,Math.round(result.start * fps()) / fps());
        record.item.dur = Math.max(frame(),Math.round(result.dur * fps()) / fps());
        if (mode === 'left' && ['audio','video','voice'].includes(record.item.type)) {
          record.item.inPoint = record.inPoint + (record.item.start-record.start);
        }
      }

      state.duration = Math.max(10,...state.items.map(entry => Number(entry.start || 0) + Number(entry.dur || 0) + 2));
      renderTimeline();
      renderProperties();
      renderPreview();
      updateTransport();
      if (typeof updateLayerButton === 'function') updateLayerButton();
      if (changedByWall) toast('隣のクリップに当たったため、そこで止まりました');
    };
    const onMove = ev => {
      if (ev.pointerId !== pointerId || (ev.pointerType === 'mouse' && ev.buttons === 0)) return;
      ev.preventDefault();
      latestX = ev.clientX;
      latestY = ev.clientY;
      if (Math.hypot(latestX-startX,latestY-startY) >= 3) didDrag = true;
      if (!raf) raf = requestAnimationFrame(paint);
    };
    const onUp = ev => {
      if (ev.pointerId !== pointerId) return;
      finish(false);
    };
    const onCancel = ev => {
      if (ev.pointerId !== pointerId) return;
      finish(true);
    };
    window.addEventListener('pointermove',onMove,{passive:false});
    window.addEventListener('pointerup',onUp,{once:true});
    window.addEventListener('pointercancel',onCancel,{once:true});
  }

  // Capture first so the old drag routine cannot override wall constraints.
  document.addEventListener('pointerdown',event => {
    const clip = event.target.closest?.('.clip[data-id]');
    if (!clip) return;
    const item = state.items.find(entry => String(entry.id) === String(clip.dataset.id));
    if (!item) return;
    beginClipInteraction(event,clip,item);
  },true);

  // Keep a callable handler for integrations that invoke the legacy hook directly.
  try { clipPointerDown = function(event,item,clip){ if(event&&clip&&item) beginClipInteraction(event,clip,item); }; } catch {}
  attachResizeEdges();
  requestAnimationFrame(attachResizeEdges);
})();
