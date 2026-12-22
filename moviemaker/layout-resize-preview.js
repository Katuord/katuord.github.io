/* Responsive workspace, real dock splitters and preview fit.
   Stores only MovieMaker UI sizing preferences; never touches project/account data. */
(() => {
  const $ = (selector, root = document) => root.querySelector(selector);
  const storageKey = 'mm-ui-layout-v1';
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const workspace = $('.workspace');
  const timeline = $('.timeline');
  if (!workspace || workspace.dataset.mmLayoutResizeReady) return;
  workspace.dataset.mmLayoutResizeReady = 'true';

  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(storageKey) || '{}') || {}; } catch {}
  let assetsWidth = Number.isFinite(Number(saved.assetsWidth)) ? Number(saved.assetsWidth) : 185;
  let inspectorWidth = Number.isFinite(Number(saved.inspectorWidth)) ? Number(saved.inspectorWidth) : 320;
  const save = () => {
    try {
      localStorage.setItem(storageKey, JSON.stringify({
        assetsWidth, inspectorWidth,
        previewHeight: Number.isFinite(saved.previewHeight) ? saved.previewHeight : null
      }));
    } catch {}
  };

  const style = document.createElement('style');
  style.id = 'mm-live-layout-resize-style';
  style.textContent = [
    '.workspace{position:relative!important;display:grid!important;grid-template-columns:minmax(130px,var(--mm-assets-width,185px)) 8px minmax(280px,1fr) 8px minmax(230px,var(--mm-inspector-width,320px))!important;align-items:stretch!important;min-width:0!important;min-height:280px!important;overflow:visible!important}',
    '.workspace>.dock,.workspace>.stage-area{min-width:0!important;min-height:0!important;max-width:none!important}',
    '.workspace>.dock:not(.right){width:auto!important;min-width:0!important}',
    '.workspace>.dock.right{width:auto!important;min-width:0!important}',
    '.workspace>.stage-area{width:auto!important;min-width:0!important;min-height:0!important;display:flex!important;flex-direction:column!important;overflow:hidden!important}',
    '.stage-area>.stage-head{flex:0 0 auto!important;min-width:0!important}',
    '.stage-area>.stage-wrap{flex:1 1 0!important;min-width:0!important;min-height:0!important;width:100%!important;height:auto!important;max-width:100%!important;max-height:100%!important;aspect-ratio:auto!important;display:flex!important;align-items:center!important;justify-content:center!important;overflow:hidden!important;position:relative!important}',
    '.stage-wrap canvas,.stage-wrap video,.stage-wrap img,.stage-wrap svg,.stage-area canvas,.stage-area video,.stage-area img{max-width:100%!important;max-height:100%!important;object-fit:contain!important;flex:0 1 auto!important}',
    '.dock.left,.dock.right,.dock:not(.right){overflow:hidden!important}',
    '.dock-body,.dock.right .dock-body{min-width:0!important;min-height:0!important;overflow:auto!important}',
    '.mm-layout-resizer{position:absolute!important;top:0!important;bottom:0!important;width:8px!important;min-width:8px!important;height:auto!important;margin:0!important;padding:0!important;border:0!important;border-radius:0!important;background:transparent!important;z-index:500!important;cursor:col-resize!important;touch-action:none!important;opacity:1!important}',
    '.mm-layout-resizer:before{content:"";position:absolute;top:0;bottom:0;left:3px;width:2px;background:var(--mm-border,#aeb4be);opacity:.5;border-radius:2px}',
    '.mm-layout-resizer:hover:before,.mm-layout-resizer:focus-visible:before,.mm-layout-resizer.is-dragging:before{left:2px;width:4px;background:var(--mm-accent,#2878c7);opacity:1}',
    '.mm-layout-resizer--left{left:var(--mm-assets-width,185px)!important}',
    '.mm-layout-resizer--right{right:var(--mm-inspector-width,320px)!important}',
    '.mm-layout-resizer:focus-visible{outline:2px solid var(--mm-accent,#2878c7)!important;outline-offset:-2px}',
    '.mm-preview-vertical-resizer{position:relative;display:block;width:100%;height:7px;min-height:7px;flex:none;margin:0;padding:0;border:0;border-radius:0;background:var(--mm-panel-2,#e5e5e5);cursor:row-resize;touch-action:none;z-index:50}',
    '.mm-preview-vertical-resizer:after{content:"";position:absolute;left:calc(50% - 24px);top:2px;width:48px;height:3px;border-radius:3px;background:var(--mm-muted,#777);opacity:.55}',
    '.mm-preview-vertical-resizer:hover:after,.mm-preview-vertical-resizer.is-dragging:after{background:var(--mm-accent,#2878c7);opacity:1}',
    '.timeline{position:relative!important;min-width:0!important}',
    '.timeline button:not(.primary):not(.danger):not(.active):not(#splitBtn){background:var(--mm-control,#fff)!important;color:var(--mm-control-text,#202124)!important;border-color:var(--mm-border,#b9bdc3)!important}',
    '.timeline button.active,.timeline button[aria-pressed="true"]{background:var(--mm-accent,#2878c7)!important;color:#fff!important}',
    '.timeline button:hover:not(.primary):not(.danger):not(.active){filter:brightness(.96)}',
    '.timeline input,.timeline select{max-width:100%;background:var(--mm-control,#fff)!important;color:var(--mm-control-text,#202124)!important;border-color:var(--mm-border,#b9bdc3)!important}',
    '@media(max-width:950px){.workspace{grid-template-columns:minmax(115px,var(--mm-assets-width,160px)) 7px minmax(210px,1fr) 7px minmax(205px,var(--mm-inspector-width,250px))!important}.mm-layout-resizer{width:7px!important;min-width:7px!important}}',
    '@media(max-width:680px){.workspace{grid-template-columns:minmax(105px,var(--mm-assets-width,135px)) 6px minmax(170px,1fr) 6px minmax(185px,var(--mm-inspector-width,220px))!important}}',
    'body.mm-resizing-layout,body.mm-resizing-layout *{cursor:col-resize!important;user-select:none!important;-webkit-user-select:none!important}',
    'body.mm-resizing-preview,body.mm-resizing-preview *{cursor:row-resize!important;user-select:none!important;-webkit-user-select:none!important}'
  ].join('\n');
  document.head.append(style);

  assetsWidth = clamp(assetsWidth, 130, 420);
  inspectorWidth = clamp(inspectorWidth, 230, 520);
  const applyWidths = () => {
    const width = workspace.clientWidth || innerWidth;
    const maxAssets = Math.max(130, width - inspectorWidth - 300);
    assetsWidth = clamp(assetsWidth, 130, Math.min(420, maxAssets));
    const maxInspector = Math.max(230, width - assetsWidth - 300);
    inspectorWidth = clamp(inspectorWidth, 230, Math.min(520, maxInspector));
    workspace.style.setProperty('--mm-assets-width', assetsWidth + 'px');
    workspace.style.setProperty('--mm-inspector-width', inspectorWidth + 'px');
  };
  applyWidths();

  const makeSplitter = (side) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'mm-layout-resizer mm-layout-resizer--' + side;
    button.setAttribute('role', 'separator');
    button.setAttribute('aria-orientation', 'vertical');
    button.setAttribute('aria-label', side === 'left' ? '素材パネルの幅を変更' : 'アイテム設定パネルの幅を変更');
    button.setAttribute('aria-valuemin', side === 'left' ? '130' : '230');
    button.setAttribute('aria-valuemax', side === 'left' ? '420' : '520');
    button.tabIndex = 0;
    button.title = 'ドラッグしてパネル幅を変更。ダブルクリックで初期幅に戻す';
    workspace.append(button);
    let startX = 0, startWidth = 0;
    const widthFor = () => side === 'left' ? assetsWidth : inspectorWidth;
    const setWidth = (value) => {
      if (side === 'left') assetsWidth = value;
      else inspectorWidth = value;
      applyWidths();
      button.setAttribute('aria-valuenow', String(Math.round(widthFor())));
    };
    button.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      event.stopPropagation();
      startX = event.clientX;
      startWidth = widthFor();
      button.classList.add('is-dragging');
      document.body.classList.add('mm-resizing-layout');
      button.setPointerCapture?.(event.pointerId);
      const move = (next) => {
        if (side === 'left') setWidth(clamp(startWidth + next.clientX - startX, 130, Math.min(420, workspace.clientWidth - inspectorWidth - 300)));
        else setWidth(clamp(startWidth - (next.clientX - startX), 230, Math.min(520, workspace.clientWidth - assetsWidth - 300)));
      };
      const finish = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', finish);
        window.removeEventListener('pointercancel', finish);
        button.classList.remove('is-dragging');
        document.body.classList.remove('mm-resizing-layout');
        save();
      };
      const onMove = (next) => { next.preventDefault(); move(next); };
      window.addEventListener('pointermove', onMove, { passive: false });
      window.addEventListener('pointerup', finish, { once: true });
      window.addEventListener('pointercancel', finish, { once: true });
    });
    button.addEventListener('dblclick', (event) => {
      event.preventDefault();
      if (side === 'left') assetsWidth = 185; else inspectorWidth = 320;
      applyWidths(); save();
    });
    button.addEventListener('keydown', (event) => {
      if (!['ArrowLeft','ArrowRight'].includes(event.key)) return;
      event.preventDefault();
      const delta = event.key === 'ArrowRight' ? 12 : -12;
      if (side === 'left') setWidth(clamp(assetsWidth + delta, 130, 420));
      else setWidth(clamp(inspectorWidth - delta, 230, 520));
      save();
    });
    button.setAttribute('aria-valuenow', String(Math.round(widthFor())));
  };
  makeSplitter('left');
  makeSplitter('right');

  if (timeline && saved.previewHeight && Number.isFinite(Number(saved.previewHeight))) {
    workspace.style.setProperty('height', clamp(Number(saved.previewHeight), 260, Math.max(300, innerHeight * .72)) + 'px', 'important');
  }
  if (timeline && !$('.mm-preview-vertical-resizer', timeline)) {
    const handle = document.createElement('button');
    handle.type = 'button';
    handle.className = 'mm-preview-vertical-resizer';
    handle.title = 'ドラッグしてプレビュー領域とタイムラインの高さを調整';
    handle.setAttribute('aria-label', 'プレビュー領域とタイムラインの高さを変更');
    handle.setAttribute('aria-orientation', 'horizontal');
    handle.setAttribute('role', 'separator');
    timeline.insertBefore(handle, timeline.firstChild);
    handle.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      const startY = event.clientY;
      const startHeight = workspace.getBoundingClientRect().height;
      handle.classList.add('is-dragging');
      document.body.classList.add('mm-resizing-preview');
      const move = (next) => {
        const maxHeight = Math.max(300, Math.min(innerHeight * .78, innerHeight - 170));
        const nextHeight = clamp(startHeight + next.clientY - startY, 260, maxHeight);
        workspace.style.setProperty('height', nextHeight + 'px', 'important');
      };
      const finish = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', finish);
        window.removeEventListener('pointercancel', finish);
        handle.classList.remove('is-dragging');
        document.body.classList.remove('mm-resizing-preview');
        saved.previewHeight = workspace.getBoundingClientRect().height;
        save();
      };
      const onMove = (next) => { next.preventDefault(); move(next); };
      window.addEventListener('pointermove', onMove, { passive: false });
      window.addEventListener('pointerup', finish, { once: true });
      window.addEventListener('pointercancel', finish, { once: true });
    });
    handle.addEventListener('dblclick', () => {
      workspace.style.removeProperty('height');
      saved.previewHeight = null;
      save();
    });
  }

  const fitPreview = () => {
    const wrap = $('.stage-area .stage-wrap');
    if (!wrap) return;
    wrap.style.minHeight = '0';
    const media = wrap.querySelectorAll('canvas,video,img,svg');
    media.forEach((node) => {
      node.style.maxWidth = '100%';
      node.style.maxHeight = '100%';
      node.style.objectFit = 'contain';
    });
  };
  fitPreview();
  if (typeof ResizeObserver !== 'undefined') {
    const observer = new ResizeObserver(() => fitPreview());
    observer.observe(workspace);
    const wrap = $('.stage-area .stage-wrap');
    if (wrap) observer.observe(wrap);
  }
  window.addEventListener('resize', applyWidths, { passive: true });
  window.addEventListener('resize', fitPreview, { passive: true });
  window.addEventListener('beforeunload', save);
})();