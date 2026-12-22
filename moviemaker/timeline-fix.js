/* MovieMaker Web timeline interaction repair.
   Injected inside the editor's main IIFE so it can safely use editor state/functions. */
(() => {
  const scrubFromClientX = (clientX) => {
    const content = $('#timelineContent');
    if (!content) return;
    const rect = content.getBoundingClientRect();
    const fps = Math.max(1, Number(state.fps) || 30);
    const rawTime = (clientX - rect.left) / Math.max(1, Number(state.zoom) || 72);
    const frameTime = Math.round(rawTime * fps) / fps;
    seek(clamp(frameTime, 0, Number(state.duration) || 0));
  };

  const beginScrub = (event, captureElement) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    if (playing) stopPlayback();
    captureElement?.setPointerCapture?.(event.pointerId);
    scrubFromClientX(event.clientX);
    const move = (ev) => {
      if (ev.buttons === 0 && ev.pointerType === 'mouse') return;
      ev.preventDefault?.();
      scrubFromClientX(ev.clientX);
    };
    const finish = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
    };
    window.addEventListener('pointermove', move, { passive: false });
    window.addEventListener('pointerup', finish, { once: true });
    window.addEventListener('pointercancel', finish, { once: true });
  };

  // Clicking and dragging the ruler remains supported, including after horizontal scrolling.
  rulerPointerDown = function (event) {
    beginScrub(event, event.currentTarget);
  };

  // The red playhead itself becomes a proper draggable hit target.
  const playhead = $('#playhead');
  if (playhead && !playhead.dataset.dragEnabled) {
    playhead.dataset.dragEnabled = 'true';
    playhead.tabIndex = 0;
    playhead.setAttribute('role', 'slider');
    playhead.setAttribute('aria-label', '再生位置');
    playhead.setAttribute('aria-valuemin', '0');
    playhead.setAttribute('aria-valuemax', String(state.duration || 0));
    playhead.addEventListener('pointerdown', (event) => beginScrub(event, playhead));
    playhead.addEventListener('keydown', (event) => {
      const frame = 1 / Math.max(1, Number(state.fps) || 30);
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        seek(state.playhead + (event.key === 'ArrowLeft' ? -frame : frame));
      } else if (event.key === 'Home') {
        event.preventDefault(); seek(0);
      } else if (event.key === 'End') {
        event.preventDefault(); seek(state.duration);
      }
    });
  }

  // Correct the empty-track click position when the timeline is horizontally scrolled.
  const trackScroll = $('#trackScroll');
  if (trackScroll && !trackScroll.dataset.emptyTrackScrubEnabled) {
    trackScroll.dataset.emptyTrackScrubEnabled = 'true';
    trackScroll.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || !event.target?.classList?.contains('track-row')) return;
      beginScrub(event, trackScroll);
    }, true);
  }

  // Split at the exact frame under the playhead. If nothing is selected, split clips
  // crossing the playhead on the current scene. Animation point values are sampled
  // before the original clip is shortened, preventing the previous boundary-value bug.
  splitAt = function (time) {
    const fps = Math.max(1, Number(state.fps) || 30);
    const frame = 1 / fps;
    const cutTime = clamp(Math.round(Number(time || 0) * fps) / fps, 0, Number(state.duration) || 0);
    const isCurrentScene = (item) => !item.scene || item.scene === state.scene;
    const selected = selectedItems().filter(isCurrentScene);
    const pool = selected.length
      ? selected
      : state.items.filter(isCurrentScene);
    const targets = pool.filter((item) => {
      if (item.locked) return false;
      const cut = cutTime - Number(item.start || 0);
      return cut >= frame * 0.5 && cut <= Number(item.dur || 0) - frame * 0.5;
    });

    if (!targets.length) {
      toast(selected.length
        ? '選択中のアイテムの途中に再生位置を合わせてください（← / → で1フレーム移動）'
        : '分割するアイテムを選択するか、再生位置をアイテムの上に合わせてください');
      return;
    }

    snapshot();
    const newSelection = [];
    for (const item of targets) {
      const original = JSON.parse(JSON.stringify(item));
      const cutOffset = cutTime - Number(original.start || 0);
      const rightDuration = Number(original.dur || 0) - cutOffset;
      const right = JSON.parse(JSON.stringify(original));
      right.id = uid();
      right.start = cutTime;
      right.dur = rightDuration;
      right.title = original.title || 'アイテム';
      if (['audio', 'voice', 'video'].includes(original.type)) {
        right.inPoint = Number(original.inPoint || 0) + cutOffset * (Number(original.speed) || 1);
      }

      const pointsByProp = original.points || {};
      const leftPoints = {};
      const rightPoints = {};
      for (const [prop, rawPoints] of Object.entries(pointsByProp)) {
        if (!Array.isArray(rawPoints) || rawPoints.length < 2) continue;
        const points = rawPoints.map((point) => ({ ...point })).sort((a, b) => a.t - b.t);
        const boundaryValue = currentValue(original, prop, cutTime);
        const exact = points.find((point) => Math.abs(point.t - cutOffset) < frame * 0.25);
        const previous = [...points].filter((point) => point.t < cutOffset).pop() || points[0];
        const nextStart = exact || previous;
        const left = points.filter((point) => point.t < cutOffset - frame * 0.25);
        left.push({ ...nextStart, t: cutOffset, v: boundaryValue });

        const rightTail = points
          .filter((point) => point.t > cutOffset + frame * 0.25)
          .map((point) => ({ ...point, t: Math.max(0, point.t - cutOffset) }));
        const rightStart = { ...nextStart, t: 0, v: boundaryValue };
        const rightList = [rightStart, ...rightTail];
        const originalEndValue = currentValue(original, prop, Number(original.start || 0) + Number(original.dur || 0));
        if (!rightList.some((point) => Math.abs(point.t - rightDuration) < frame * 0.25)) {
          rightList.push({ ...rightList[rightList.length - 1], t: rightDuration, v: originalEndValue });
        }
        leftPoints[prop] = left;
        rightPoints[prop] = rightList;
      }
      if (Object.keys(leftPoints).length) item.points = leftPoints;
      if (Object.keys(rightPoints).length) right.points = rightPoints;
      item.dur = cutOffset;
      state.items.push(right);
      newSelection.push(item.id, right.id);
    }

    state.selected = newSelection;
    renderAll();
    toast(String(targets.length) + '個のアイテムを再生位置で分割しました');
  };

  // Make the split command visually obvious and improve pointer affordance.
  const style = document.createElement('style');
  style.id = 'mm-timeline-interaction-fix';
  style.textContent = [
    '.playhead {',
    '  width: 16px !important;',
    '  margin-left: -8px !important;',
    '  background: transparent !important;',
    '  pointer-events: auto !important;',
    '  cursor: ew-resize !important;',
    '  touch-action: none;',
    '  z-index: 30 !important;',
    '}',
    '.playhead::after {',
    '  content: "";',
    '  position: absolute;',
    '  top: 0;',
    '  bottom: 0;',
    '  left: 7px;',
    '  width: 2px;',
    '  background: #ff5959;',
    '  box-shadow: 0 0 4px #ff5959aa;',
    '  pointer-events: none;',
    '}',
    '.playhead::before {',
    '  left: 3px !important;',
    '  z-index: 1;',
    '  pointer-events: none;',
    '}',
    '#ruler { cursor: ew-resize !important; }',
    '#splitBtn {',
    '  min-width: 98px;',
    '  padding-inline: 12px !important;',
    '  border-color: #b34d4d !important;',
    '  background: #6b3034 !important;',
    '  color: #fff !important;',
    '  font-weight: 700;',
    '}',
    '#splitBtn:hover { background: #873c42 !important; }',
    '#timelineHint { color: #d2d7df; }'
  ].join('\n');
  document.head.append(style);
  const splitButton = $('#splitBtn');
  if (splitButton) {
    splitButton.title = '選択中のアイテムを再生位置で分割（Ctrl+B）';
    splitButton.setAttribute('aria-label', '再生位置で分割');
  }
})();