/* Persistent light/dark theme for MovieMaker Web.
   Only the dedicated mm-ui-theme-v1 preference is stored; project/account data is untouched. */
(() => {
  const storageKey = 'mm-ui-theme-v1';
  const validTheme = (value) => value === 'dark' ? 'dark' : 'light';
  let saved = 'light';
  try { saved = validTheme(localStorage.getItem(storageKey) || 'light'); } catch {}
  const style = document.createElement('style');
  style.id = 'mm-theme-mode-style';
  style.textContent = [
    ':root{color-scheme:light;--mm-app-bg:#d6d6d6;--mm-panel:#f2f2f2;--mm-panel-2:#e5e5e5;--mm-panel-3:#fafafa;--mm-track:#fff;--mm-track-alt:#f7f7f7;--mm-text:#202124;--mm-muted:#666b73;--mm-border:#b9bdc3;--mm-border-soft:#d3d6da;--mm-control:#fff;--mm-control-hover:#e5eef8;--mm-control-text:#202124;--mm-accent:#2878c7;--mm-shadow:0 3px 14px #0002}',
    'body[data-mm-theme="dark"]{color-scheme:dark;--mm-app-bg:#202226;--mm-panel:#292c32;--mm-panel-2:#333740;--mm-panel-3:#24272c;--mm-track:#22252a;--mm-track-alt:#282c32;--mm-text:#e6e8ec;--mm-muted:#aeb4be;--mm-border:#484e58;--mm-border-soft:#383e47;--mm-control:#202329;--mm-control-hover:#3b424d;--mm-control-text:#e7eaf0;--mm-accent:#69aaf0;--mm-shadow:0 4px 18px #0008}',
    'body,body[data-mm-theme]{background:var(--mm-app-bg)!important;color:var(--mm-text)!important}',
    '.workspace,.dock,.stage-area,.timeline,.topbar,.toolbar,.toolbar-row,.transport,.transport-bar,.timeline-top,.timeline-foot,.dock-title,.stage-head,.dock-body,.track-heads,.track-head,.track-head-spacer,.ruler,.tick,.prop-section,.prop-section>summary,.prop-content,.mm-ymm-menubar,.mm-ymm-menu-popup,.timeline-controls,.statusbar{background-color:var(--mm-panel)!important;color:var(--mm-text)!important;border-color:var(--mm-border)!important}',
    '.topbar,.toolbar,.transport,.timeline-top,.timeline-foot,.dock-title,.stage-head,.track-heads,.track-head,.track-head-spacer,.ruler,.prop-section>summary,.mm-ymm-menubar{background-color:var(--mm-panel-2)!important}',
    '.dock-body,.dock.right .dock-body,.prop-section,.prop-content{background-color:var(--mm-panel)!important;color:var(--mm-text)!important}',
    '.track-scroll{background:var(--mm-track)!important;color:var(--mm-text)!important}',
    '.track-row{background-color:var(--mm-track)!important;border-color:var(--mm-border-soft)!important}',
    '.track-row:nth-child(even){background-color:var(--mm-track-alt)!important}',
    '.tick,.ruler{color:var(--mm-muted)!important;border-color:var(--mm-border)!important}',
    '.prop-row label,.prop-slider-row label,.dock-title,.stage-head,.timeline,.timeline-top,.timeline-foot,.track-head,.track-head-spacer,.prop-section>summary{color:var(--mm-text)!important}',
    '.muted,.tiny,.hint,.subtle,.mm-ymm-point-row small{color:var(--mm-muted)!important}',
    '.prop-row input,.prop-row select,.prop-slider-row input[type="number"],.mm-ymm-middle input,.mm-ymm-middle select,input:not([type="range"]):not([type="checkbox"]):not([type="radio"]),select,textarea{background:var(--mm-control)!important;color:var(--mm-control-text)!important;border-color:var(--mm-border)!important}',
    '.dock button,.timeline button,.transport button,.topbar button,.toolbar button,.stage-area button,.mm-ymm-menu-group>button{color:var(--mm-text)!important;border-color:var(--mm-border)!important}',
    '.topbar button:not(.primary):not(.danger):not(.active),.toolbar button:not(.primary):not(.danger):not(.active),.dock button:not(.primary):not(.danger):not(.active),.transport button:not(.primary):not(.danger):not(.active),.stage-area button:not(.primary):not(.danger):not(.active){background:var(--mm-control)!important;color:var(--mm-control-text)!important}',
    '.topbar button:not(.primary):not(.danger):not(.active):hover,.toolbar button:not(.primary):not(.danger):not(.active):hover,.dock button:not(.primary):not(.danger):not(.active):hover,.transport button:not(.primary):not(.danger):not(.active):hover{background:var(--mm-control-hover)!important}',
    '#propertyBody,#assetList,.asset-list,.asset-browser,.asset-panel,.asset-row,.asset-item{background-color:var(--mm-panel)!important;color:var(--mm-text)!important;border-color:var(--mm-border-soft)!important}',
    '.mm-ymm-menu-popup{background:var(--mm-panel)!important;border-color:var(--mm-border)!important;box-shadow:var(--mm-shadow)!important}',
    '.mm-ymm-menu-popup button{background:transparent!important;color:var(--mm-text)!important}',
    '.mm-ymm-menu-popup button:hover,.mm-ymm-menu-group>button:hover{background:var(--mm-control-hover)!important}',
    '.mm-ymm-point-row{border-color:var(--mm-border-soft)!important}',
    '.mm-theme-switch{margin-left:auto;display:flex;align-items:center;gap:6px;padding:0 8px;color:var(--mm-text);font-size:12px;white-space:nowrap}',
    '.mm-theme-switch label{color:var(--mm-muted);font-size:11px}',
    '.mm-theme-switch select{height:21px;min-width:112px;padding:1px 22px 1px 7px;border:1px solid var(--mm-border);border-radius:3px;background:var(--mm-control);color:var(--mm-control-text);font:inherit}',
    '.mm-theme-switch select:focus-visible{outline:2px solid var(--mm-accent);outline-offset:1px}',
    'body[data-mm-theme="dark"] .prop-section{box-shadow:none!important}',
    'body[data-mm-theme="dark"] .mm-ymm-point{border-color:#9b8544;background:#e0bd57}',
    '@media(max-width:650px){.mm-theme-switch{padding:0 3px;gap:3px}.mm-theme-switch label{display:none}.mm-theme-switch select{min-width:95px}}'
  ].join('\n');
  document.head.append(style);

  const applyTheme = (theme, persist = true) => {
    const next = validTheme(theme);
    document.body.dataset.mmTheme = next;
    document.documentElement.style.colorScheme = next;
    if (persist) {
      try { localStorage.setItem(storageKey, next); } catch {}
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = next === 'dark' ? '#202226' : '#e5e5e5';
    const selector = document.querySelector('#mmThemeSelect');
    if (selector) selector.value = next;
    const button = document.querySelector('#mmThemeSelect');
    if (button) button.title = next === 'dark' ? 'ダークモード（暗い配色）' : 'ライトモード（明るい配色）';
  };
  applyTheme(saved, false);

  const menubar = document.querySelector('.mm-ymm-menubar');
  if (menubar && !document.querySelector('.mm-theme-switch')) {
    const wrap = document.createElement('div');
    wrap.className = 'mm-theme-switch';
    const label = document.createElement('label');
    label.htmlFor = 'mmThemeSelect';
    label.textContent = 'テーマ';
    const select = document.createElement('select');
    select.id = 'mmThemeSelect';
    select.setAttribute('aria-label', '画面テーマ');
    select.title = 'ライトモード／ダークモード';
    select.innerHTML = '<option value="light">☀ ライトモード</option><option value="dark">🌙 ダークモード</option>';
    select.value = saved;
    select.addEventListener('change', () => applyTheme(select.value));
    wrap.append(label, select);
    menubar.append(wrap);
  }
})();