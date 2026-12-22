/* MovieMaker Web: restore genuine split-panel resizing, keep preview inside bounds,
   and make image/video loading repaint reliably. Only mm-ui-layout-v1 is stored. */
(() => {
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const workspace = $('.workspace');
  const timeline = $('.timeline');
  const leftDock = $('.dock.left');
  const rightDock = $('.dock.right');
  const stageArea = $('.stage-area');
  const stageWrap = $('.stage-wrap');
  const canvasEl = $('#previewCanvas');
  if (!workspace || !timeline || workspace.dataset.mmUxFix === 'true') return;
  workspace.dataset.mmUxFix = 'true';

  const storageKey = 'mm-ui-layout-v1';
  const defaults = { leftWidth: 195, rightWidth: 340, timelineHeight: null };
  let prefs = {};
  try { prefs = JSON.parse(localStorage.getItem(storageKey) || '{}') || {}; } catch {}
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const valid = (v, min, max) => Number.isFinite(Number(v)) ? clamp(Number(v), min, max) : null;

  // The previous grid override prevented the editor's own splitLeft/splitRight
  // handlers from changing dock widths. Restore its native flex + splitter layout.
  const style = document.createElement('style');
  style.id = 'mm-editor-ux-stable-layout';
  style.textContent = [
    '.workspace{display:flex!important;grid-template-columns:none!important;grid-template-rows:none!important;flex:1 1 0!important;min-width:0!important;min-height:180px!important;width:100%!important;height:auto!important;overflow:hidden!important;align-items:stretch!important}',
    '.workspace>.dock.left{flex:0 0 auto!important;min-width:140px!important;max-width:42vw!important;width:195px}',
    '.workspace>.dock.right{flex:0 0 auto!important;min-width:230px!important;max-width:44vw!important;width:340px}',
    '.workspace>.stage-area{flex:1 1 0!important;min-width:250px!important;min-height:0!important;width:auto!important;max-width:none!important;overflow:hidden!important;display:flex!important;flex-direction:column!important}',
    '.workspace>.splitter.vertical{display:block!important;position:relative!important;flex:0 0 8px!important;width:8px!important;min-width:8px!important;height:auto!important;align-self:stretch!important;cursor:col-resize!important;touch-action:none!important;background:var(--mm-panel-2,#e5e5e5)!important;z-index:10!important}',
    '.workspace>.splitter.vertical:after{content:"";position:absolute;top:0;bottom:0;left:3px;width:2px;border-radius:2px;background:var(--mm-border,#aeb4be);opacity:.55}',
    '.workspace>.splitter.vertical:hover:after,.workspace>.splitter.vertical:focus-visible:after{left:2px;width:4px;background:var(--mm-accent,#2878c7);opacity:1}',
    '.workspace>.splitter.vertical:focus-visible{outline:2px solid var(--mm-accent,#2878c7);outline-offset:-2px}',
    '.stage-area>.stage-head{flex:0 0 auto!important;min-width:0!important;overflow:hidden!important}',
    '.stage-area>.stage-wrap{position:relative!important;display:flex!important;flex:1 1 0!important;min-width:0!important;min-height:80px!important;width:100%!important;height:auto!important;max-width:none!important;max-height:none!important;align-items:center!important;justify-content:center!important;overflow:hidden!important;padding:10px!important}',
    '#previewCanvas{display:block!important;flex:none!important;width:auto!important;height:auto!important;max-width:100%!important;max-height:100%!important;aspect-ratio:16/9!important;object-fit:contain!important;min-width:0!important;min-height:0!important}',
    '.stage-area>.transport{flex:0 0 39px!important;min-width:0!important;max-width:100%!important;overflow:hidden!important;gap:4px!important}',
    '.stage-area>.transport .timecode{flex:0 0 auto!important;min-width:92px!important}',
    '.stage-area>.transport #seekBar{min-width:35px!important;max-width:none!important;flex:1 1 80px!important}',
    '#timelineSplitter.splitter.horizontal{display:block!important;flex:0 0 8px!important;height:8px!important;min-height:8px!important;width:100%!important;cursor:row-resize!important;touch-action:none!important;position:relative!important;background:var(--mm-panel-2,#e5e5e5)!important;z-index:12!important}',
    '#timelineSplitter.splitter.horizontal:after{content:"";position:absolute;left:calc(50% - 25px);top:3px;width:50px;height:2px;border-radius:2px;background:var(--mm-muted,#777);opacity:.6}',
    '#timelineSplitter.splitter.horizontal:hover:after,#timelineSplitter.splitter.horizontal:focus-visible:after{background:var(--mm-accent,#2878c7);opacity:1;height:3px;top:2px}',
    '.timeline{flex:0 0 auto!important;min-width:0!important;min-height:210px!important;max-height:none!important;overflow:hidden!important}',
    '.timeline-top,.timeline-body,.timeline-foot{min-width:0!important}',
    '.timeline-body{min-height:0!important;overflow:hidden!important}',
    '.track-heads{flex:0 0 var(--headw,150px)!important;min-width:95px!important}',
    '.track-scroll{min-width:0!important;overscroll-behavior:contain}',
    '.asset-list,.asset,.asset-name,.dock-body{min-width:0!important}',
    '.asset{cursor:grab!important;touch-action:pan-y}',
    '.asset:active{cursor:grabbing!important}',
    '.asset-thumb{position:relative!important;flex:0 0 40px!important}',
    '.asset-thumb img{display:block!important;width:100%!important;height:100%!important;max-width:100%!important;max-height:100%!important;object-fit:contain!important}',
    '.asset-thumb .mm-image-error{font-size:9px;line-height:1.2;text-align:center;color:var(--mm-muted,#777);padding:2px}',
    '.asset.dragging{opacity:.55}',
    'button:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible{outline:2px solid var(--mm-accent,#2878c7)!important;outline-offset:1px}',
    'button:disabled{opacity:.45;cursor:not-allowed!important}',
    '@media(max-width:1050px){.workspace>.dock.left{min-width:125px!important;max-width:30vw!important}.workspace>.dock.right{min-width:210px!important;max-width:34vw!important}.workspace>.stage-area{min-width:210px!important}.workspace>.splitter.vertical{flex-basis:7px!important;width:7px!important;min-width:7px!important}}',
    'body.mm-resizing-horizontal,body.mm-resizing-horizontal *{cursor:col-resize!important;user-select:none!important;-webkit-user-select:none!important}',
    'body.mm-resizing-vertical,body.mm-resizing-vertical *{cursor:row-resize!important;user-select:none!important;-webkit-user-select:none!important}'
  ].join('\n');
  document.head.append(style);

  // Restore previously chosen dock widths without changing any project content.
  const initialLeft = valid(prefs.leftWidth, 140, 520);
  const initialRight = valid(prefs.rightWidth, 230, 560);
  const initialTimeline = valid(prefs.timelineHeight, 210, Math.max(260, innerHeight * .75));
  if (leftDock && initialLeft !== null) leftDock.style.width = initialLeft + 'px';
  if (rightDock && initialRight !== null) rightDock.style.width = initialRight + 'px';
  if (initialTimeline !== null) {
    timeline.style.height = initialTimeline + 'px';
    timeline.style.maxHeight = 'none';
  }

  const saveLayout = () => {
    try {
      prefs.leftWidth = leftDock ? Math.round(leftDock.getBoundingClientRect().width) : defaults.leftWidth;
      prefs.rightWidth = rightDock ? Math.round(rightDock.getBoundingClientRect().width) : defaults.rightWidth;
      prefs.timelineHeight = Math.round(timeline.getBoundingClientRect().height);
      localStorage.setItem(storageKey, JSON.stringify(prefs));
    } catch {}
  };

  // The native splitters remain the actual hit targets, so there is only one
  // drag handler and no invisible overlay blocking clips or preview interaction.
  const leftSplitter = $('#splitLeft');
  const rightSplitter = $('#splitRight');
  const timelineSplitter = $('#timelineSplitter');
  const setupVerticalSplitter = (el, side) => {
    if (!el) return;
    el.tabIndex = 0;
    el.setAttribute('role', 'separator');
    el.setAttribute('aria-orientation', 'vertical');
    el.setAttribute('aria-label', side === 'left' ? '素材パネルの幅を変更' : 'アイテム設定パネルの幅を変更');
    el.title = 'ドラッグで幅を変更。ダブルクリックで初期幅に戻す。矢印キーでも調整できます。';
    el.addEventListener('pointerdown', () => document.body.classList.add('mm-resizing-horizontal'));
    const finish = () => {
      document.body.classList.remove('mm-resizing-horizontal');
      saveLayout();
    };
    el.addEventListener('pointerup', finish);
    el.addEventListener('pointercancel', finish);
    el.addEventListener('dblclick', (event) => {
      event.preventDefault();
      if (side === 'left' && leftDock) leftDock.style.width = defaults.leftWidth + 'px';
      if (side === 'right' && rightDock) rightDock.style.width = defaults.rightWidth + 'px';
      saveLayout();
    });
    el.addEventListener('keydown', (event) => {
      if (!['ArrowLeft','ArrowRight'].includes(event.key)) return;
      event.preventDefault();
      const amount = event.shiftKey ? 32 : 12;
      const delta = event.key === 'ArrowRight' ? amount : -amount;
      if (side === 'left' && leftDock) {
        leftDock.style.width = clamp(leftDock.getBoundingClientRect().width + delta, 140, 520) + 'px';
      } else if (side === 'right' && rightDock) {
        rightDock.style.width = clamp(rightDock.getBoundingClientRect().width - delta, 230, 560) + 'px';
      }
      saveLayout();
    });
  };
  setupVerticalSplitter(leftSplitter, 'left');
  setupVerticalSplitter(rightSplitter, 'right');

  if (timelineSplitter) {
    timelineSplitter.tabIndex = 0;
    timelineSplitter.setAttribute('role', 'separator');
    timelineSplitter.setAttribute('aria-orientation', 'horizontal');
    timelineSplitter.setAttribute('aria-label', 'プレビューとタイムラインの高さを変更');
    timelineSplitter.title = 'ドラッグでプレビュー／タイムラインの高さを変更。上下キーでも調整できます。';
    timelineSplitter.addEventListener('pointerdown', () => document.body.classList.add('mm-resizing-vertical'));
    const finish = () => {
      document.body.classList.remove('mm-resizing-vertical');
      saveLayout();
    };
    timelineSplitter.addEventListener('pointerup', finish);
    timelineSplitter.addEventListener('pointercancel', finish);
    timelineSplitter.addEventListener('keydown', (event) => {
      if (!['ArrowUp','ArrowDown'].includes(event.key)) return;
      event.preventDefault();
      const amount = event.shiftKey ? 32 : 12;
      const delta = event.key === 'ArrowUp' ? amount : -amount;
      timeline.style.height = clamp(timeline.getBoundingClientRect().height - delta, 210, Math.max(260, innerHeight * .75)) + 'px';
      timeline.style.maxHeight = 'none';
      saveLayout();
    });
    timelineSplitter.addEventListener('dblclick', () => {
      timeline.style.removeProperty('height');
      timeline.style.removeProperty('max-height');
      delete prefs.timelineHeight;
      saveLayout();
    });
  }

  // Correct preview sizing from the real available inner box, retaining the
  // canvas's project resolution and aspect ratio. This prevents cropped edges.
  const fitCanvas = () => {
    if (!canvasEl || !stageWrap) return;
    const rect = stageWrap.getBoundingClientRect();
    const css = getComputedStyle(stageWrap);
    const innerWidth = rect.width - parseFloat(css.paddingLeft || 0) - parseFloat(css.paddingRight || 0);
    const innerHeight = rect.height - parseFloat(css.paddingTop || 0) - parseFloat(css.paddingBottom || 0);
    if (innerWidth < 20 || innerHeight < 20 || !canvasEl.width || !canvasEl.height) return;
    const ratio = canvasEl.width / canvasEl.height;
    const width = Math.max(1, Math.floor(Math.min(innerWidth, innerHeight * ratio)));
    const height = Math.max(1, Math.floor(width / ratio));
    canvasEl.style.width = width + 'px';
    canvasEl.style.height = height + 'px';
  };
  fitCanvas();
  if (typeof ResizeObserver !== 'undefined') {
    const previewObserver = new ResizeObserver(fitCanvas);
    if (stageWrap) previewObserver.observe(stageWrap);
    if (stageArea) previewObserver.observe(stageArea);
  }
  window.addEventListener('resize', fitCanvas, { passive: true });
  $('#fitPreview')?.addEventListener('click', () => requestAnimationFrame(fitCanvas));

  // Images used to be cached before loading, but no load event asked the editor
  // to repaint. The preview could stay blank until another edit or playback.
  const repaintWhenReady = () => {
    try { renderPreview(); } catch (error) { console.warn('Preview repaint failed', error); }
  };
  if (typeof getMediaImage === 'function') {
    const originalGetMediaImage = getMediaImage;
    getMediaImage = function(asset) {
      const image = originalGetMediaImage(asset);
      if (image && !image.__mmLoadHooks) {
        image.__mmLoadHooks = true;
        image.decoding = 'async';
        image.addEventListener('load', repaintWhenReady, { once: true });
        image.addEventListener('error', () => {
          console.warn('Image could not be decoded:', asset?.name || asset?.id);
          const thumb = document.querySelector('.asset[data-asset="' + CSS.escape(String(asset?.id || '')) + '"] .asset-thumb');
          if (thumb) {
            const note = document.createElement('span');
            note.className = 'mm-image-error';
            note.textContent = '画像を表示できません';
            thumb.replaceChildren(note);
          }
        }, { once: true });
        if (image.complete && image.naturalWidth > 0) requestAnimationFrame(repaintWhenReady);
      }
      return image;
    };
  }
  if (typeof getMediaVideo === 'function') {
    const originalGetMediaVideo = getMediaVideo;
    getMediaVideo = function(asset) {
      const video = originalGetMediaVideo(asset);
      if (video && !video.__mmLoadHooks) {
        video.__mmLoadHooks = true;
        video.addEventListener('loadeddata', repaintWhenReady);
        video.addEventListener('seeked', repaintWhenReady);
        video.addEventListener('error', () => console.warn('Video could not be decoded:', asset?.name || asset?.id));
      }
      return video;
    };
  }

  // Guard CanvasRenderingContext2D against broken/unsupported media elements.
  try {
    const originalDrawImage = pctx.drawImage.bind(pctx);
    pctx.drawImage = function(source, ...args) {
      if (typeof HTMLImageElement !== 'undefined' && source instanceof HTMLImageElement &&
          (!source.complete || source.naturalWidth < 1 || source.naturalHeight < 1)) return;
      if (typeof HTMLVideoElement !== 'undefined' && source instanceof HTMLVideoElement &&
          (source.readyState < 2 || source.videoWidth < 1 || source.videoHeight < 1)) return;
      try { return originalDrawImage(source, ...args); }
      catch (error) { console.warn('Skipped invalid preview media frame', error); }
    };
  } catch (error) {
    console.warn('Preview media guard unavailable', error);
  }

  // Make image files with missing/generic MIME types importable by extension.
  const mimeByExtension = {
    jpg:'image/jpeg', jpeg:'image/jpeg', png:'image/png', gif:'image/gif',
    webp:'image/webp', bmp:'image/bmp', svg:'image/svg+xml', avif:'image/avif',
    mp4:'video/mp4', m4v:'video/mp4', webm:'video/webm', mov:'video/quicktime',
    mp3:'audio/mpeg', wav:'audio/wav', ogg:'audio/ogg', m4a:'audio/mp4',
    aac:'audio/aac', flac:'audio/flac', srt:'text/plain', vtt:'text/vtt', txt:'text/plain'
  };
  const inferredMime = (file) => {
    const ext = String(file?.name || '').split('.').pop().toLowerCase();
    const fromName = mimeByExtension[ext] || '';
    const existing = String(file?.type || '');
    if (!existing || existing === 'application/octet-stream') return fromName || existing;
    return existing;
  };
  const typedFile = (file) => {
    const type = inferredMime(file);
    if (!type || type === file.type || typeof File === 'undefined') return file;
    try { return new File([file], file.name, { type, lastModified: file.lastModified }); }
    catch { return file; }
  };
  if (typeof readFiles === 'function') {
    readFiles = async function(files) {
      const input = $('#fileInput');
      const target = input?.dataset.target || '';
      const dropStart = window.__dropStart;
      const dropLayer = window.__dropLayer;
      window.__dropStart = undefined;
      window.__dropLayer = undefined;
      if (input) input.dataset.target = '';
      const list = Array.from(files || []);
      let imported = 0;
      const failures = [];
      for (const original of list) {
        const file = typedFile(original);
        const type = inferredMime(file);
        const kind = type.startsWith('image/') ? 'image' :
          type.startsWith('video/') ? 'video' :
          type.startsWith('audio/') ? 'audio' :
          /\.(srt|vtt|txt)$/i.test(file.name) ? 'text' : null;
        if (!kind) {
          failures.push(file.name + '（未対応形式）');
          continue;
        }
        try {
          if (kind === 'text') {
            const text = await file.text();
            importSubtitle(text, file.name);
            imported++;
            continue;
          }
          const data = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = () => reject(reader.error || new Error('ファイルを読み込めません'));
            reader.onabort = () => reject(new Error('読み込みがキャンセルされました'));
            reader.readAsDataURL(file);
          });
          if (typeof data !== 'string' || !data.startsWith('data:')) throw new Error('画像・音声データを読み取れませんでした');
          const asset = {
            id: uid(), name: file.name, kind, mime: type,
            data, duration: 10, size: Number(file.size) || 0
          };
          state.assets.push(asset);
          updateAssetDuration(asset);
          imported++;
          if (target === kind || dropStart !== undefined) {
            if (dropStart !== undefined) {
              state.playhead = dropStart;
              window.__dropLayer = dropLayer ?? currentLayer();
            }
            addAssetToTimeline(asset);
            window.__dropLayer = undefined;
          }
        } catch (error) {
          console.error('Media import failed:', file.name, error);
          failures.push(file.name + '（読み込み失敗）');
        }
      }
      renderAssets();
      repaintWhenReady();
      const summary = imported + ' 個のファイルを読み込みました';
      toast(failures.length ? summary + '。失敗: ' + failures.join('、') : summary);
    };
  }

  // Thumbnails show a useful message on decode failure instead of a blank box.
  const originalRenderAssets = renderAssets;
  renderAssets = function() {
    originalRenderAssets();
    $$('#assetList .asset-thumb img').forEach((img) => {
      img.alt = img.closest('.asset')?.querySelector('.asset-name')?.textContent || '素材画像';
      img.addEventListener('error', () => {
        const thumb = img.parentElement;
        if (!thumb) return;
        const note = document.createElement('span');
        note.className = 'mm-image-error';
        note.textContent = '画像を表示できません';
        thumb.replaceChildren(note);
      }, { once: true });
      if (img.complete && img.naturalWidth < 1) {
        const note = document.createElement('span');
        note.className = 'mm-image-error';
        note.textContent = '画像を表示できません';
        img.parentElement?.replaceChildren(note);
      }
    });
  };

  // Ensure the drop zone and native controls remain responsive after panel drags.
  $$('.splitter').forEach(el => {
    el.addEventListener('pointerup', () => requestAnimationFrame(() => {
      fitCanvas();
      if (typeof renderPreview === 'function') repaintWhenReady();
    }));
  });
  window.addEventListener('resize', () => {
    requestAnimationFrame(() => {
      fitCanvas();
      saveLayout();
    });
  }, { passive: true });
})();