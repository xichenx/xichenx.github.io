(() => {
  const key = 'morii-reading-progress';
  const lifetime = 90 * 86400000;
  const read = () => {
    try {
      const entries = JSON.parse(localStorage.getItem(key) || '[]');
      if (!Array.isArray(entries)) return [];
      return entries.filter(item => item && typeof item.path === 'string' && item.path.startsWith('/') && typeof item.updated === 'string' && Number.isFinite(item.ratio) && item.ratio >= .03 && item.ratio < .97 && Number.isFinite(item.at) && Date.now() - item.at < lifetime && item.at <= Date.now() + 60000).slice(0, 50);
    } catch { return []; }
  };
  if (document.querySelector('[data-reading-list]')) {
    window.MoriiReadingProgress = { key, read };
    return;
  }
  const article = document.querySelector('.article-body');
  if (!article?.dataset.readingUpdated) return;
  const path = new URL(document.querySelector('link[rel="canonical"]')?.href || location.href).pathname.replace(/index\.html$/, '');
  const updated = article.dataset.readingUpdated;
  let timer;
  let interacted = false;
  const write = entries => {
    try { localStorage.setItem(key, JSON.stringify(entries.sort((a, b) => b.at - a.at).slice(0, 50))); }
    catch { /* Reading remains available when browser storage is blocked. */ }
  };
  const geometry = () => ({ start: article.getBoundingClientRect().top + window.scrollY - 130, distance: article.offsetHeight - window.innerHeight + 160 });
  const save = () => {
    clearTimeout(timer);
    if (!interacted || document.documentElement.dataset.printPreview === 'true' || document.querySelector('dialog[open]')) return;
    const { start, distance } = geometry();
    if (distance < 300) return;
    const ratio = Math.max(0, Math.min(1, (window.scrollY - start) / distance));
    if (ratio < .03) return;
    const remaining = read().filter(item => item.path !== path);
    if (ratio >= .97) { write(remaining); return; }
    let anchor;
    for (const heading of article.querySelectorAll('h1[id], h2[id], h3[id], h4[id], h5[id], h6[id]')) {
      if (heading.getBoundingClientRect().top > 150) break;
      anchor = heading;
    }
    write([...remaining, { path, updated, ratio, at: Date.now(), anchor: anchor?.id || '', offset: anchor ? window.scrollY - (anchor.getBoundingClientRect().top + window.scrollY) : 0 }]);
  };
  const saved = read().find(item => item.path === path && item.updated === updated);
  const hint = document.querySelector('.resume-hint');
  const resume = () => {
    if (hint) hint.hidden = true;
    const { start, distance } = geometry();
    const heading = typeof saved.anchor === 'string' ? document.getElementById(saved.anchor) : null;
    const validAnchor = heading && article.contains(heading) && Number.isFinite(saved.offset) && Math.abs(saved.offset) < 10000000;
    const target = validAnchor ? heading.getBoundingClientRect().top + window.scrollY + saved.offset : start + distance * saved.ratio;
    interacted = true;
    window.scrollTo({ top: Math.max(0, target), behavior: 'instant' });
    // Move keyboard focus without changing the restored reading position.
    const focus = validAnchor ? heading : article;
    const tabindex = focus.getAttribute('tabindex');
    focus.setAttribute('tabindex', '-1');
    focus.focus({ preventScroll: true });
    focus.addEventListener('blur', () => { if (tabindex === null) focus.removeAttribute('tabindex'); else focus.setAttribute('tabindex', tabindex); }, { once: true });
  };
  if (location.hash === '#morii-resume') {
    history.replaceState(history.state, '', location.pathname + location.search);
    if (saved && window.scrollY < 200) resume();
  } else if (hint && saved && !location.hash && geometry().distance >= 300) {
    hint.querySelector('b').textContent = Math.round(saved.ratio * 100) + '%';
    hint.querySelector('[data-resume-go]').addEventListener('click', resume);
    hint.querySelector('[data-resume-dismiss]').addEventListener('click', () => { hint.hidden = true; });
    hint.hidden = false;
  }
  const interact = () => { interacted = true; };
  for (const event of ['wheel', 'touchstart', 'pointerdown', 'keydown']) document.addEventListener(event, interact, { passive: true });
  window.addEventListener('scroll', () => { if (!interacted) return; clearTimeout(timer); timer = setTimeout(save, 800); }, { passive: true });
  window.addEventListener('pagehide', save);
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
})();
