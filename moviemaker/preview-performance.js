/* MovieMaker Web: synchronized low-cost video preview playback. */
(() => {
  if (typeof getMediaVideo !== 'function' || typeof renderPreview !== 'function') return;
  const currentTimeDescriptor = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'currentTime');
  const originalGetMediaVideo = getMediaVideo;
  const activeVideoIds = new Set();
  let lastActiveSignature = '';

  function installVideoClock(video) {
    if (!video || video.__mmPreviewClock || !currentTimeDescriptor?.get || !currentTimeDescriptor?.set) return video;
    try {
      Object.defineProperty(video, 'currentTime', {
        configurable: true,
        enumerable: currentTimeDescriptor.enumerable,
        get() { return currentTimeDescriptor.get.call(this); },
        set(value) {
          const next = Number(value);
          if (!Number.isFinite(next) || next < 0) return;
          const current = currentTimeDescriptor.get.call(this);
          const tolerance = typeof playing !== 'undefined' && playing ? 0.14 : 0.002;
          const lastRequest = Number(this.__mmLastRequestedTime);
          if (Math.abs(next - current) <= tolerance) return;
          // The renderer assigns the same target repeatedly while a seek is
          // pending. Do not restart that decode request on every frame.
          const duplicateTolerance = typeof playing !== 'undefined' && playing ? 0.09 : 0.002;
          if (Number.isFinite(lastRequest) && Math.abs(next - lastRequest) < duplicateTolerance) return;
          currentTimeDescriptor.set.call(this, next);
          this.__mmLastRequestedTime = next;
        }
      });
      Object.defineProperty(video, '__mmPreviewClock', {value:true,configurable:true});
    } catch (error) {
      console.warn('Video preview clock could not be installed', error);
    }
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    return video;
  }

  getMediaVideo = function(asset, ...args) {
    return installVideoClock(originalGetMediaVideo.call(this, asset, ...args));
  };

  function syncPreviewVideos() {
    if (typeof state === 'undefined' || !Array.isArray(state.items)) return;
    const isPlaying = typeof playing !== 'undefined' && playing;
    const time = Number(state.playhead || 0);
    const speed = Math.max(.1,Math.min(4,Number(document.querySelector('#playSpeed')?.value || 1)));
    const active = state.items.filter(item =>
      item.type === 'video' && !item.hidden &&
      (item.scene || 'メイン') === (state.scene || 'メイン') &&
      time >= Number(item.start || 0) &&
      time <= Number(item.start || 0) + Number(item.dur || 0) &&
      item.assetId
    );
    const signature = active.map(item => String(item.assetId)+':'+String(item.id)).sort().join('|');
    if (signature !== lastActiveSignature) {
      const nextIds = new Set(active.map(item => String(item.assetId)));
      for (const asset of (state.assets || [])) {
        if (nextIds.has(String(asset.id))) continue;
        const cached = mediaCache?.get?.(asset.id);
        if (cached && typeof HTMLVideoElement !== 'undefined' && cached instanceof HTMLVideoElement && !cached.paused) {
          try { cached.pause(); } catch {}
        }
      }
      lastActiveSignature = signature;
    }
    active.forEach(item => {
      const asset = typeof findAsset === 'function' ? findAsset(item.assetId) : null;
      if (!asset || asset.kind !== 'video') return;
      const video = getMediaVideo(asset);
      if (!video) return;
      const local = Math.max(0,time-Number(item.start||0));
      const itemSpeed = Math.max(.0625,Math.min(16,Number(currentValue(item,'speed',time)||1)));
      const rate = Math.max(.0625,Math.min(16,itemSpeed*speed));
      if (Math.abs(Number(video.playbackRate||1)-rate)>.01) video.playbackRate=rate;
      const rawTarget = Number(item.inPoint||0)+local*itemSpeed;
      const maxTime = Number.isFinite(video.duration)&&video.duration>0 ? Math.max(0,video.duration-.04) : rawTarget;
      const target = Math.max(0,Math.min(maxTime,rawTarget));
      if (!isPlaying) {
        if (!video.paused) video.pause();
        if (Math.abs(Number(video.currentTime||0)-target)>.002) {
          try { video.currentTime=target; } catch {}
        }
      } else if (video.paused && video.readyState>=2) {
        video.play().catch(()=>{});
      }
    });
  }

  const originalRenderPreview = renderPreview;
  renderPreview = function(...args) {
    try { syncPreviewVideos(); } catch (error) { console.warn('Video preview sync skipped', error); }
    return originalRenderPreview.apply(this,args);
  };

  const originalStopPlayback = stopPlayback;
  stopPlayback = function(...args) {
    for (const asset of (state.assets || [])) {
      const video = mediaCache?.get?.(asset.id);
      if (typeof HTMLVideoElement !== 'undefined' && video instanceof HTMLVideoElement) {
        try { video.pause(); } catch {}
      }
    }
    activeVideoIds.clear();
    lastActiveSignature='';
    return originalStopPlayback.apply(this,args);
  };

  window.addEventListener('pagehide',()=>{
    for (const asset of (state.assets || [])) {
      const video = mediaCache?.get?.(asset.id);
      if (typeof HTMLVideoElement !== 'undefined' && video instanceof HTMLVideoElement) {
        try { video.pause(); } catch {}
      }
    }
  },{once:true});
})();