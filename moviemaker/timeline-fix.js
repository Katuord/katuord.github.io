/* MovieMaker Web timeline + playback repair.
   Loaded inside the editor IIFE after bindUI(), before initial render. */
(() => {
  const frameRate = () => Math.max(1, Number(state.fps) || 30);
  const globalPlaybackRate = () => clamp(Number($('#playSpeed')?.value || 1), 0.1, 4);
  const clipEnd = (item) => Number(item.start || 0) + Math.max(0, Number(item.dur || 0));

  // Integrate animated speed values into media-source time. Sampling at 60 Hz
  // keeps the source offset stable when a clip is split in the middle of a speed curve.
  const sourceSecondsAt = (item, timelineSeconds) => {
    const duration = clamp(Number(timelineSeconds || 0), 0, Number(item.dur || 0));
    if (duration <= 0) return 0;
    const count = Math.max(1, Math.min(12000, Math.ceil(duration * 30)));
    const step = duration / count;
    let total = 0;
    for (let i = 0; i < count; i++) {
      const t0 = Number(item.start || 0) + i * step;
      const t1 = t0 + step;
      const s0 = clamp(Number(currentValue(item, 'speed', t0) || 1), 0.0625, 16);
      const s1 = clamp(Number(currentValue(item, 'speed', t1) || 1), 0.0625, 16);
      total += (s0 + s1) * 0.5 * step;
    }
    return total;
  };

  // Scrubbing is intentionally throttled: the old version called seek() for
  // every raw pointermove (often 100+ times/second), forcing preview/audio/UI work
  // far faster than the screen can display it.
  const timeFromClientX = (clientX) => {
    const content = $('#timelineContent');
    if (!content) return Number(state.playhead || 0);
    const rect = content.getBoundingClientRect();
    const rawTime = (clientX - rect.left) / Math.max(1, Number(state.zoom) || 72);
    return clamp(Math.round(rawTime * frameRate()) / frameRate(), 0, Number(state.duration) || 0);
  };
  const scrubFromClientX = (clientX) => seek(timeFromClientX(clientX));

  const beginScrub = (event, captureElement) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    if (playing) stopPlayback();

    const pointerId = event.pointerId;
    let latestX = event.clientX;
    const playheadRect = captureElement?.classList?.contains('playhead')
      ? captureElement.getBoundingClientRect() : null;
    const pointerOffset = playheadRect ? event.clientX - (playheadRect.left + 8) : 0;
    const scrubLatest = () => scrubFromClientX(latestX - pointerOffset);
    let rafId = 0;
    let lastSeekAt = performance.now();
    let dirty = false;
    let finished = false;
    const MIN_SEEK_INTERVAL = 1000 / 24; // max 24 full preview updates per second

    try { captureElement?.setPointerCapture?.(pointerId); } catch {}
    scrubLatest();

    const flush = (now) => {
      rafId = 0;
      if (finished) return;
      if (!dirty) return;
      if (now - lastSeekAt >= MIN_SEEK_INTERVAL) {
        dirty = false;
        lastSeekAt = now;
        scrubLatest();
      }
      if (dirty) rafId = requestAnimationFrame(flush);
    };
    const move = (ev) => {
      if (ev.pointerId !== pointerId || (ev.buttons === 0 && ev.pointerType === 'mouse')) return;
      ev.preventDefault?.();
      latestX = ev.clientX;
      dirty = true;
      if (!rafId) rafId = requestAnimationFrame(flush);
    };
    const finish = (ev) => {
      if (ev && ev.pointerId !== pointerId) return;
      if (finished) return;
      finished = true;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
      if (rafId) cancelAnimationFrame(rafId);
      rafId = 0;
      dirty = false;
      // Commit the exact release position once, rather than letting the final
      // queued animation frame leave the playhead a few pixels behind the cursor.
      const finalTime = timeFromClientX(latestX - pointerOffset);
      if (Math.abs(finalTime - Number(state.playhead || 0)) > 0.00001) seek(finalTime);
    };
    window.addEventListener('pointermove', move, { passive: false });
    window.addEventListener('pointerup', finish, { once: true });
    window.addEventListener('pointercancel', finish, { once: true });
  };

  rulerPointerDown = function (event) {
    beginScrub(event, event.currentTarget);
  };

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
      const frame = 1 / frameRate();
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

  const trackScroll = $('#trackScroll');
  if (trackScroll && !trackScroll.dataset.emptyTrackScrubEnabled) {
    trackScroll.dataset.emptyTrackScrubEnabled = 'true';
    trackScroll.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || !event.target?.classList?.contains('track-row')) return;
      beginScrub(event, trackScroll);
    }, true);
  }

  // Audio playback must respect each clip's timeline end. The old renderer started
  // HTMLAudioElements but never stopped them at the clip boundary, so a split audio
  // item kept playing its full original file while the new right-hand clip started.
  stopAudioPlayback = function () {
    playSources.forEach((source) => {
      try {
        clearTimeout(source.timer);
        clearTimeout(source.endTimer);
        source.el.pause();
        source.el.removeAttribute('src');
        source.el.load?.();
      } catch (error) {
        console.warn('Audio cleanup failed', error);
      }
    });
    playSources = [];
  };

  // Start media elements directly from the Play-button event. Deferring every
  // audio.play() through setTimeout(0) can lose Chrome's user-activation grant.
  // Future clips are started muted immediately, then seeked/unmuted at their
  // timeline in-point so they do not depend on a later autoplay permission.
  const audioVolumeAt = (item, time) => {
    const current = currentValue(item, 'volume', time);
    const raw = current == null ? item.volume : current;
    const value = Number(raw);
    return clamp((Number.isFinite(value) ? value : 100) / 100, 0, 1);
  };

  syncAudioPlayback = function () {
    stopAudioPlayback();
    const globalRate = globalPlaybackRate();
    const now = Number(state.playhead || 0);
    const eps = 1 / frameRate() * 0.05;
    const clips = state.items.filter((item) =>
      ['audio', 'voice', 'video'].includes(item.type) &&
      item.assetId &&
      !item.muted &&
      clipEnd(item) > now + eps &&
      findAsset(item.assetId)?.data
    );

    let autoplayBlockedNotice = false;
    clips.forEach((item) => {
      const asset = findAsset(item.assetId);
      const audio = new Audio();
      audio.preload = 'auto';
      audio.src = asset.data;

      const itemStart = Number(item.start || 0);
      const itemEnd = clipEnd(item);
      const isActive = now >= itemStart;
      const sourceOffsetAtStart = clamp(now - itemStart, 0, Number(item.dur || 0));
      const sourceStart = Math.max(0, Number(item.inPoint || 0) + sourceSecondsAt(item, sourceOffsetAtStart));
      const firstRate = clamp(Number(currentValue(item, 'speed', Math.max(now, itemStart)) || 1) * globalRate, 0.0625, 16);
      const startVolume = audioVolumeAt(item, Math.max(now, itemStart));
      const source = { el: audio, timer: 0, endTimer: 0, itemId: item.id, item, started: isActive, lastRate: firstRate, lastVolume: startVolume };
      audio.playbackRate = firstRate;
      audio.volume = isActive ? startVolume : 0;
      audio.muted = !isActive;

      // Set a pending seek before playback where the browser allows it. If
      // metadata is not ready yet, retry once it becomes available.
      let seekPending = false;
      try {
        audio.currentTime = sourceStart;
      } catch {
        seekPending = true;
      }
      if (seekPending) {
        audio.addEventListener('loadedmetadata', () => {
          try { audio.currentTime = sourceStart; } catch (error) {
            console.warn('Audio seek failed', asset.name, error);
          }
        }, { once: true });
      }

      // IMPORTANT: this call is synchronous for every clip, including clips
      // whose timeline start is in the future. A future clip is muted until
      // its scheduled start, preserving browser user activation.
      try {
        const initialPlay = audio.play();
        if (initialPlay?.catch) initialPlay.catch((error) => {
          console.warn('Audio playback failed', asset.name, error);
          if (error?.name === 'NotAllowedError' && !autoplayBlockedNotice) {
            autoplayBlockedNotice = true;
            try { toast('ブラウザが音声再生をブロックしました。再生ボタンをもう一度押してください。'); } catch {}
          }
        });
      } catch (error) {
        console.warn('Audio start failed', asset.name, error);
      }

      const delayMs = Math.max(0, itemStart - now) / globalRate * 1000;
      const remainingMs = Math.max(0, itemEnd - now) / globalRate * 1000;

      if (!isActive) {
        source.timer = setTimeout(() => {
          if (!playing || Number(state.playhead || 0) >= itemEnd - 0.25 / frameRate()) return;
          const offsetNow = clamp(Number(state.playhead || 0) - itemStart, 0, Number(item.dur || 0));
          const mediaNow = Math.max(0, Number(item.inPoint || 0) + sourceSecondsAt(item, offsetNow));
          try {
            audio.currentTime = mediaNow;
            audio.playbackRate = clamp(Number(currentValue(item, 'speed', state.playhead) || 1) * globalPlaybackRate(), 0.0625, 16);
            audio.volume = audioVolumeAt(item, state.playhead);
            audio.muted = false;
            source.started = true;
          } catch (error) {
            console.warn('Scheduled audio start failed', asset.name, error);
          }
        }, delayMs);
      }

      // Stop at the end of the timeline clip rather than the end of the source file.
      source.endTimer = setTimeout(() => {
        try { audio.pause(); } catch {}
      }, remainingMs);
      playSources.push(source);
    });
  };

  // Keep animated audio speed / volume controls live during playback without
  // recreating Audio elements every animation frame.
  const basePlayLoop = playLoop;
  let lastAudioControlUpdate = 0;
  playLoop = function (now) {
    basePlayLoop(now);
    if (!playing) return;
    const stamp = Number.isFinite(Number(now)) ? Number(now) : performance.now();
    // Audio envelopes and animated speed need not be recalculated at 60+ Hz.
    // 30 Hz keeps automation smooth while reducing work on larger projects.
    if (stamp - lastAudioControlUpdate < 1000 / 30) return;
    lastAudioControlUpdate = stamp;
    const globalRate = globalPlaybackRate();
    for (const source of playSources) {
      const item = source.item || state.items.find((entry) => entry.id === source.itemId);
      if (!item || !source.started) continue;
      try {
        const rate = clamp(Number(currentValue(item, 'speed', state.playhead) || 1) * globalRate, 0.0625, 16);
        const volume = item.muted ? 0 : audioVolumeAt(item, state.playhead);
        if (Math.abs(rate - Number(source.lastRate ?? -1)) > 0.001) {
          source.el.playbackRate = rate;
          source.lastRate = rate;
        }
        if (Math.abs(volume - Number(source.lastVolume ?? -1)) > 0.002) {
          source.el.volume = volume;
          source.lastVolume = volume;
        }
      } catch {}
    }
  };

  // Stop speech synthesis as well as media elements when playback is stopped.
  const baseStopPlayback = stopPlayback;
  stopPlayback = function () {
    try { window.speechSynthesis?.cancel(); } catch {}
    baseStopPlayback();
  };

  const splitVoiceText = (value, ratio) => {
    const chars = Array.from(String(value || ''));
    if (chars.length < 2) return null;
    const target = clamp(Math.round(chars.length * ratio), 1, chars.length - 1);
    const boundaries = [];
    const isBoundary = (ch) => /[、。，．.!！?？\s\n]/u.test(ch);
    for (let i = 1; i < chars.length; i++) if (isBoundary(chars[i - 1])) boundaries.push(i);
    let index = target;
    if (boundaries.length) {
      const nearest = boundaries.reduce((best, n) => Math.abs(n - target) < Math.abs(best - target) ? n : best, boundaries[0]);
      if (Math.abs(nearest - target) <= Math.max(3, chars.length * 0.18)) index = nearest;
    }
    const left = chars.slice(0, index).join('').trimEnd();
    const right = chars.slice(index).join('').trimStart();
    if (!left || !right) return null;
    return [left, right];
  };

  // Split selected clips at the playhead. Audio source position is calculated from
  // the speed curve, and each resulting segment has a precise independent end time.
  // TTS-only voice clips split their text rather than reading the original sentence twice.
  splitAt = function (time) {
    if (playing) stopPlayback();
    const fps = frameRate();
    const frame = 1 / fps;
    const cutTime = clamp(Math.round(Number(time || 0) * fps) / fps, 0, Number(state.duration) || 0);
    const isCurrentScene = (item) => !item.scene || item.scene === state.scene;
    const selected = selectedItems().filter(isCurrentScene);
    const pool = selected.length ? selected : state.items.filter(isCurrentScene);
    const targets = pool.filter((item) => {
      if (item.locked) return false;
      const offset = cutTime - Number(item.start || 0);
      if (offset < frame * 0.5 || offset > Number(item.dur || 0) - frame * 0.5) return false;
      if (item.type === 'voice' && !item.assetId && !splitVoiceText(item.text, offset / Number(item.dur || 1))) return false;
      return true;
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
      const originalDuration = Number(original.dur || 0);
      const rightDuration = originalDuration - cutOffset;
      const right = JSON.parse(JSON.stringify(original));
      right.id = uid();
      right.start = cutTime;
      right.dur = rightDuration;
      right.title = String(original.title || 'アイテム') + '（後半）';

      if (original.assetId && ['audio', 'voice', 'video'].includes(original.type)) {
        right.inPoint = Number(original.inPoint || 0) + sourceSecondsAt(original, cutOffset);
      }

      if (original.type === 'voice' && !original.assetId) {
        const pieces = splitVoiceText(original.text, cutOffset / Math.max(0.001, originalDuration));
        if (pieces) {
          item.text = pieces[0];
          right.text = pieces[1];
          item.title = String(original.title || 'ボイス') + '（前半）';
        }
      }

      // Split fade envelopes at the same timeline boundary instead of applying
      // the original full fade-in to both halves.
      const fadeIn = Math.max(0, Number(original.fadeIn || 0));
      const fadeOut = Math.max(0, Number(original.fadeOut || 0));
      item.fadeIn = Math.min(fadeIn, cutOffset);
      right.fadeIn = Math.max(0, fadeIn - cutOffset);
      const fadeOutStart = originalDuration - fadeOut;
      item.fadeOut = clamp(cutOffset - fadeOutStart, 0, cutOffset);
      right.fadeOut = Math.min(fadeOut, rightDuration);

      const pointsByProp = original.points || {};
      const leftPoints = {};
      const rightPoints = {};
      for (const [prop, rawPoints] of Object.entries(pointsByProp)) {
        if (!Array.isArray(rawPoints) || rawPoints.length < 2) continue;
        const points = rawPoints.map((point) => ({ ...point })).sort((a, b) => a.t - b.t);
        const boundaryValue = currentValue(original, prop, cutTime);
        const tolerance = frame * 0.25;
        const exact = points.find((point) => Math.abs(point.t - cutOffset) < tolerance);
        const previous = [...points].filter((point) => point.t < cutOffset).pop() || points[0];
        const nextStart = exact || previous;
        const left = points.filter((point) => point.t < cutOffset - tolerance);
        if (!left.some((point) => Math.abs(point.t) < tolerance)) {
          left.unshift({ ...points[0], t: 0 });
        }
        left.push({ ...nextStart, t: cutOffset, v: boundaryValue });

        const rightTail = points
          .filter((point) => point.t > cutOffset + tolerance)
          .map((point) => ({ ...point, t: Math.max(0, point.t - cutOffset) }));
        const rightStart = { ...nextStart, t: 0, v: boundaryValue };
        const rightList = [rightStart, ...rightTail];
        const endValue = currentValue(original, prop, Number(original.start || 0) + originalDuration);
        if (!rightList.some((point) => Math.abs(point.t - rightDuration) < tolerance)) {
          rightList.push({ ...rightList[rightList.length - 1], t: rightDuration, v: endValue });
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
    toast(String(targets.length) + '個のアイテムを分割しました（音声の重なりを防止）');
  };

  const style = document.createElement('style');
  style.id = 'mm-timeline-interaction-fix';
  style.textContent = [
    '.playhead { width:16px !important; margin-left:-8px !important; background:transparent !important; pointer-events:auto !important; cursor:ew-resize !important; touch-action:none; z-index:30 !important; }',
    '.playhead::after { content:""; position:absolute; top:0; bottom:0; left:7px; width:2px; background:#ff5959; box-shadow:0 0 4px #ff5959aa; pointer-events:none; }',
    '.playhead::before { left:3px !important; z-index:1; pointer-events:none; }',
    '#ruler { cursor:ew-resize !important; }',
    '#splitBtn { min-width:98px; padding-inline:12px !important; border-color:#b34d4d !important; background:#6b3034 !important; color:#fff !important; font-weight:700; }',
    '#splitBtn:hover { background:#873c42 !important; }',
    '#timelineHint { color:#d2d7df; }'
  ].join('\n');
  document.head.append(style);
  const splitButton = $('#splitBtn');
  if (splitButton) {
    splitButton.title = '選択中のアイテムを再生位置で分割（Ctrl+B）';
    splitButton.setAttribute('aria-label', '再生位置で分割');
  }
  const hint = $('#timelineHint');
  if (hint) hint.textContent = '赤い再生位置バーをドラッグ / クリップ選択 → 分割・Ctrl+B / 端をドラッグで長さ変更';
})();