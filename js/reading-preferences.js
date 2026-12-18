(() => {
  const focus = document.getElementById('reading-focus-toggle');
  if (!focus) return;
  focus.hidden = false;
  const key = 'morii-reading-preferences';
  let saved;
  try { saved = JSON.parse(localStorage.getItem(key) || '{}'); } catch { saved = {}; }
  const state = { focus: saved?.focus === true };
  const render = () => {
    document.documentElement.classList.toggle('reading-focus', state.focus);
    focus.setAttribute('aria-pressed', String(state.focus));
    // The reading progress and active heading depend on the new layout.
    window.dispatchEvent(new Event('resize'));
  };
  focus.addEventListener('click', () => {
    state.focus = !state.focus;
    render();
    try { localStorage.setItem(key, JSON.stringify(state)); }
    catch { /* Focus mode still works until navigation. */ }
  });
  render();
})();
