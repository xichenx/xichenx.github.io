(() => {
  const t = (...args) => window.MoriiI18n ? window.MoriiI18n.t(...args) : args[0].replace(/\{(\d+)\}/g, (_, i) => String(args[Number(i) + 1] ?? ''));
  const dialog = document.getElementById('navigation-dialog');
  const button = document.getElementById('navigation-open');
  if (!dialog || !button) return;
  const syncControls = () => {
    dialog.querySelectorAll('[data-control]').forEach(control => {
      const target = document.getElementById(control.dataset.control);
      control.disabled = !target || target.disabled;
      if (control.hasAttribute('aria-pressed')) control.setAttribute('aria-pressed', control.dataset.control === 'theme-toggle' ? String(document.documentElement.dataset.theme === 'dark') : target?.getAttribute('aria-pressed') || 'false');
    });
  };
  dialog.querySelectorAll('[data-control]').forEach(control => control.addEventListener('click', () => {
    document.getElementById(control.dataset.control)?.click(); syncControls();
  }));
  const control = dialog.querySelector('[data-control-music]');
  const track = control?.querySelector('[data-control-track]');
  const musicError = dialog.querySelector('.navigation-music-error');
  let releaseMusic, pendingMusic, musicStyle;
  const connectMusic = () => {
    if (releaseMusic) return;
    const music = window.MoriiMusic;
    if (!music || !control) return;
    control.disabled = false;
    const unsubscribe = music.subscribe(state => {
      const loadingList = state.loading && !state.tracks.length;
      const busy = Boolean(loadingList || state.audioPending);
      const error = state.audioFailed ? state.status : state.failed && !state.tracks.length ? state.fetchStatus : '';
      if (error !== musicError.textContent) {
        musicError.textContent = error;
        musicError.hidden = !error;
      }
      const title = state.tracks[state.current]?.title;
      const action = state.playing ? t("暂停音乐") : t("播放音乐");
      const label = loadingList ? t("正在获取歌单…") : busy ? t("正在加载音频…") : error ? t("重试") : title || action;
      const pressed = String(state.playing);
      if (track.textContent === label && control.getAttribute('aria-pressed') === pressed) return;
      control.disabled = busy;
      control.setAttribute('aria-busy', String(busy));
      track.textContent = label;
      control.setAttribute('aria-pressed', pressed);
      control.setAttribute('aria-label', busy || error ? label : title ? action + ' · ' + title : action);
    });
    releaseMusic = typeof unsubscribe === 'function' ? unsubscribe : () => {};
  };
  const loadMusic = () => {
    if (!control) return;
    if (!musicStyle && dialog.dataset.musicStyle) {
      const style = document.createElement('link');
      style.rel = 'stylesheet';
      style.href = dialog.dataset.musicStyle;
      style.onerror = () => { style.remove(); musicStyle = null; };
      musicStyle = style;
      document.head.append(style);
    }
    if (window.MoriiMusic) return connectMusic();
    if (!dialog.dataset.musicScript || pendingMusic) return;
    control.disabled = true;
    track.textContent = t("正在加载播放器…");
    const script = document.createElement('script');
    script.src = dialog.dataset.musicScript;
    const failed = () => {
      clearTimeout(timeout);
      if (pendingMusic !== script) return;
      pendingMusic = null;
      script.remove();
      control.disabled = false;
      track.textContent = t("重试");
    };
    const timeout = setTimeout(failed, 12000);
    script.onload = () => {
      if (pendingMusic !== script || !window.MoriiMusic) return failed();
      clearTimeout(timeout);
      pendingMusic = null;
      connectMusic();
    };
    script.onerror = failed;
    pendingMusic = script;
    document.head.append(script);
  };
  control?.addEventListener('click', () => {
    if (window.MoriiMusic) window.MoriiMusic.toggle({ skipRestricted: true });
    else loadMusic();
  });
  window.addEventListener('pagehide', () => { releaseMusic?.(); releaseMusic = null; });
  window.addEventListener('pageshow', connectMusic);
  connectMusic(); syncControls();
  document.addEventListener('DOMContentLoaded', syncControls, { once: true });
  let opener;
  const open = () => {
    if (document.documentElement.dataset.printPreview === 'true') return;
    if (dialog.open) return;
    if (document.querySelector('dialog[open]')) return;
    syncControls();
    loadMusic();
    opener = document.activeElement;
    document.getElementById('menu-toggle')?.setAttribute('aria-expanded', 'false');
    document.getElementById('menu-toggle')?.setAttribute('aria-label', t("打开菜单"));
    document.querySelector('.site-nav')?.classList.remove('is-open');
    window.MoriiShowModal(dialog, () => {
      button.setAttribute('aria-expanded', 'true');
      document.getElementById('navigation-close')?.focus();
    });
  };
  button.addEventListener('click', open);
  document.getElementById('navigation-close')?.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => {
    button.setAttribute('aria-expanded', 'false');
    if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && dialog.open) { event.preventDefault(); dialog.close(); return; }
    if (event.key !== '?' || event.ctrlKey || event.metaKey || event.altKey || event.repeat || event.isComposing) return;
    const target = event.target instanceof Element ? event.target : document.activeElement;
    if (target?.closest('input, textarea, select, [role="textbox"], [contenteditable]:not([contenteditable="false"])')) return;
    if (document.querySelector('dialog[open]')) return;
    event.preventDefault();
    open();
  });
})();
