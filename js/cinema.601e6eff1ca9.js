(() => {
  const t = (...args) => window.MoriiI18n ? window.MoriiI18n.t(...args) : args[0].replace(/\{(\d+)\}/g, (_, i) => String(args[Number(i) + 1] ?? ''));
  'use strict';
  const root = document.querySelector('[data-cinema]');
  if (!root) return;
  const cards = [...root.querySelectorAll('[data-cinema-card]')];
  const entries = [...root.querySelectorAll('[data-cinema-card], [data-cinema-detail]')];
  const trailer = root.querySelector('[data-cinema-trailer]');
  const video = root.querySelector('[data-cinema-video]');
  const embedTemplate = root.querySelector('[data-cinema-embed]');
  const sourceLink = root.querySelector('[data-cinema-source]');
  const sourceLabel = root.querySelector('[data-cinema-source-label]');
  const sourceActions = root.querySelector('[data-cinema-source-actions]');
  const playStatus = root.querySelector('[data-cinema-play-status]');
  const retry = root.querySelector('[data-cinema-retry]');
  const placeholder = root.querySelector('[data-cinema-placeholder]');
  const title = root.querySelector('[data-cinema-title]');
  const description = root.querySelector('[data-cinema-description]');
  const type = root.querySelector('[data-cinema-type]');
  const noResults = root.querySelector('[data-cinema-no-results]');
  const search = root.querySelector('[data-cinema-search]');
  const resultCount = root.querySelector('[data-cinema-result-count]');
  const reset = root.querySelector('[data-cinema-reset]');
  const searchIndex = new WeakMap();
  const filters = [...root.querySelectorAll('[data-cinema-filter]')];
  const watchFilter = root.querySelector('[data-cinema-filter="watchlist"]');
  const watchCount = root.querySelector('[data-cinema-watch-count]');
  const watchButtons = new Map(entries.map(entry => [entry, entry.querySelector('[data-cinema-watch]')]));
  const historySection = root.querySelector('[data-cinema-recent]');
  const historyList = root.querySelector('[data-cinema-history]');
  const resumeButton = root.querySelector('[data-cinema-resume]');
  const historyEntries = new Map([...watchButtons].map(([entry, button]) => [button.dataset.cinemaWatch, entry]));
  const stage = root.querySelector('[data-cinema-stage]');
  const close = root.querySelector('[data-cinema-close]');
  const episodeAnchor = root.querySelector('[data-cinema-episodes-anchor]');
  const episodeNav = root.querySelector('[data-cinema-episode-nav]');
  const episodeStatus = root.querySelector('[data-cinema-episode-status]');
  const previous = root.querySelector('[data-cinema-prev]');
  const next = root.querySelector('[data-cinema-next]');
  let activeFilter = 'all';
  let episodeList;
  let episodeControls = [];
  let activeEpisode = -1;
  let embed;
  let currentLoad;
  let loadingTimer;
  let selectedButton;
  const selectButtons = [...root.querySelectorAll('[data-cinema-select]')];
  const scrollToStage = () => stage.scrollIntoView({
    behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ? 'instant' : 'smooth',
    block: 'start'
  });
  const watchStorageKey = `morii-cinema-watchlist:${root.dataset.cinema}`;
  const historyKey = `morii-cinema-history:${root.dataset.cinema}`;
  const catalogKey = `morii-cinema-catalog:${root.dataset.cinema}`;
  const historyLimit = 6;
  let history = [];
  const watchlist = new Set();

  function readWatchlist() {
    try {
      const saved = JSON.parse(localStorage.getItem(watchStorageKey));
      watchlist.clear();
      if (Array.isArray(saved)) saved.filter(id => typeof id === 'string').forEach(id => watchlist.add(id));
    } catch { /* The watchlist can still be used while the page is open. */ }
  }
  readWatchlist();

  function updateWatchlist() {
    let count = 0;
    for (const button of watchButtons.values()) {
      const saved = watchlist.has(button.dataset.cinemaWatch);
      button.setAttribute('aria-pressed', String(saved));
      if (saved) count++;
    }
    if (watchCount) watchCount.textContent = count;
  }

  function stop({ keepActions = false } = {}) {
    setPlayStatus('');
    currentLoad = undefined;
    if (sourceActions && !keepActions) sourceActions.hidden = true;
    if (video?.hasAttribute('src')) {
      video.pause();
      video.removeAttribute('src');
      video.load();
      video.hidden = true;
    }
    embed?.remove();
    embed = undefined;
    if (sourceLink) { sourceLink.hidden = true; sourceLink.removeAttribute('href'); }
    if (placeholder) placeholder.hidden = false;
  }

  function setPlayStatus(message, loading = false) {
    clearTimeout(loadingTimer);
    if (!playStatus) return;
    playStatus.textContent = message;
    playStatus.toggleAttribute('data-loading', loading);
  }

  function showVideoLoading(message) {
    setPlayStatus(message, true);
    loadingTimer = setTimeout(() => {
      setPlayStatus(sourceLink.hidden
        ? t("片源响应较慢，可尝试重新加载。")
        : t("片源响应较慢，可重试或使用外部观看入口。"));
    }, 6500);
  }

  function loadSource(episode, position = 0) {
    stop({ keepActions: true });
    const load = { episode, direct: episode.dataset.kind === 'video', position };
    currentLoad = load;
    placeholder.hidden = true;
    sourceActions.hidden = false;
    if (episode.dataset.watchUrl) {
      sourceLink.href = episode.dataset.watchUrl;
      sourceLabel.textContent = load.direct ? t("在来源站观看") : t("去 B 站观看");
      sourceLink.hidden = false;
    }
    if (load.direct) {
      showVideoLoading(t("正在加载视频…"));
      video.src = episode.dataset.url;
      video.hidden = false;
      video.play().catch(error => {
        if (currentLoad !== load || error.name === 'AbortError') return;
        setPlayStatus(error.name === 'NotAllowedError'
          ? t("请点击视频内的播放按钮。")
          : t("视频加载失败，请重试。"));
      });
      return;
    }
    embed = embedTemplate.content.firstElementChild.cloneNode(true);
    embed.src = episode.dataset.url;
    embed.title = episode.dataset.title;
    showVideoLoading(t("正在加载视频…"));
    embed.addEventListener('load', () => {
      if (currentLoad === load) setPlayStatus('');
    }, { once: true });
    embedTemplate.after(embed);
  }

  function updateEpisodeNav() {
    episodeNav.hidden = activeEpisode < 0 || episodeControls.length < 2;
    if (episodeNav.hidden) return;
    previous.setAttribute('aria-disabled', String(activeEpisode === 0));
    next.setAttribute('aria-disabled', String(activeEpisode === episodeControls.length - 1));
    episodeStatus.textContent = t("{0}（{1}/{2}）", episodeControls[activeEpisode].textContent, activeEpisode + 1, episodeControls.length);
  }

  function renderHistory() {
    const valid = history.flatMap(({ film, episode }) => {
      const entry = historyEntries.get(film);
      const match = [...(entry?.querySelectorAll('[data-cinema-episode]') || [])]
        .find(item => item.dataset.cinemaEpisode === episode);
      return match ? [{ entry, episode: match }] : [];
    });
    if (historyList) {
      historyList.replaceChildren(...valid.map(({ entry, episode }) => {
        const item = document.createElement('li');
        const link = document.createElement('a');
        link.href = entry.querySelector('.cinema-card-link').href;
        const name = document.createElement('strong');
        name.textContent = entry.dataset.title;
        const detail = document.createElement('span');
        detail.textContent = episode.dataset.title;
        link.append(name, detail);
        item.append(link);
        return item;
      }));
      historySection.hidden = !valid.length;
    }
    if (resumeButton) {
      resumeButton.hidden = !valid.length;
      resumeButton.textContent = valid.length ? t("继续观看 · {0}", valid[0].episode.dataset.title) : '';
    }
    return valid[0];
  }

  function readHistory() {
    try {
      const saved = JSON.parse(localStorage.getItem(historyKey));
      history = Array.isArray(saved) ? saved.filter(record =>
        typeof record?.film === 'string' && typeof record.episode === 'string').slice(0, historyLimit) : [];
    } catch { /* Continue with the in-memory history. */ }
  }

  function saveHistory(records) {
    history = records;
    try { localStorage.setItem(historyKey, JSON.stringify(history)); } catch { /* Keep the history in memory. */ }
    renderHistory();
  }

  function play(episode, button, card, { keepPosition = false } = {}) {
    if (episode.hasAttribute('data-cinema-episode')) {
      readHistory();
      const film = watchButtons.get(card).dataset.cinemaWatch;
      saveHistory([{ film, episode: episode.dataset.cinemaEpisode }, ...history.filter(item => item.film !== film)].slice(0, historyLimit));
    }
    activeEpisode = episodeControls.indexOf(button);
    episodeControls.forEach(item => item.setAttribute('aria-pressed', String(item === button)));
    updateEpisodeNav();
    loadSource(episode);
    document.getElementById('music-player')?.pause();
    if (!keepPosition) scrollToStage();
  }

  function select(card, opener, { preview, resume } = {}) {
    stop();
    selectedButton = opener;
    selectButtons.forEach(button => button.setAttribute('aria-pressed', String(button === opener)));
    title.textContent = preview ? `${card.dataset.title} · ${preview.dataset.title}` : card.dataset.title;
    description.textContent = card.dataset.description;
    type.textContent = { movie: t("电影"), series: t("电视剧"), anime: t("动漫") }[card.dataset.type] || t("电影");
    episodeList?.remove();
    episodeList = undefined;
    episodeControls = [];
    activeEpisode = -1;
    updateEpisodeNav();
    stage.hidden = false;
    close.focus({ preventScroll: true });
    const episodes = [...card.querySelectorAll('[data-cinema-episode]')];
    stage.classList.toggle('cinema-stage--single', Boolean(preview) || episodes.length === 1);
    if (preview || episodes.length === 1) {
      play(preview || episodes[0], opener, card);
      return;
    }
    episodeList = document.createElement('div');
    episodeList.className = 'cinema-episodes';
    episodeList.setAttribute('role', 'group');
    episodeList.setAttribute('aria-label', t("{0} 选集", card.dataset.title));
    const label = document.createElement('span');
    label.className = 'cinema-episodes-title';
    label.textContent = episodes.length ? t("选择片源 / 选集") : t("片源状态");
    episodeList.append(label);
    if (!episodes.length) {
      const note = document.createElement('p');
      note.textContent = t("这部作品暂时没有可用片源。");
      episodeList.append(note);
    }
    let resumeControl;
    episodeControls = episodes.map(episode => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = episode.dataset.title;
      button.setAttribute('aria-pressed', 'false');
      button.addEventListener('click', () => play(episode, button, card));
      if (episode === resume) resumeControl = button;
      episodeList.append(button);
      return button;
    });
    previous.onclick = () => {
      if (activeEpisode > 0) play(episodes[activeEpisode - 1], episodeControls[activeEpisode - 1], card, { keepPosition: true });
    };
    next.onclick = () => {
      if (activeEpisode >= 0 && activeEpisode < episodes.length - 1) {
        play(episodes[activeEpisode + 1], episodeControls[activeEpisode + 1], card, { keepPosition: true });
      }
    };
    episodeAnchor.append(episodeList);
    if (resumeControl) play(resume, resumeControl, card);
    else scrollToStage();
  }

  function filter() {
    if (!search) return;
    const tokens = search.value.normalize('NFKC').toLowerCase().match(/\S+/g) || [];
    const filtered = activeFilter !== 'all' || tokens.length > 0;
    let visible = 0;
    cards.forEach(card => {
      const matchesFilter = activeFilter === 'watchlist'
        ? watchlist.has(watchButtons.get(card).dataset.cinemaWatch)
        : activeFilter === 'all' || card.dataset.type === activeFilter;
      if (matchesFilter && tokens.length && !searchIndex.has(card)) {
        searchIndex.set(card, `${card.dataset.title} ${card.dataset.year || ''}`.normalize('NFKC').toLowerCase());
      }
      const show = matchesFilter && tokens.every(token => searchIndex.get(card).includes(token));
      card.hidden = !show;
      if (show) visible++;
    });
    const total = filtered ? t("找到 {0} 部作品", visible) : t("{0} 部作品", visible);
    if (resultCount.textContent !== total) resultCount.textContent = total;
    reset.hidden = !filtered;
    if (noResults) {
      noResults.hidden = visible !== 0;
      if (!visible) noResults.textContent = activeFilter === 'watchlist' && watchCount.textContent === '0'
        ? t("想看片单还是空的。返回全部作品，点星标添加。")
        : t("没有找到符合条件的作品，试试别的关键词。");
    }
  }

  function selectFilter(key) {
    activeFilter = key;
    filters.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.cinemaFilter === key)));
    filter();
  }

  function restoreCatalog() {
    if (!search) return;
    try {
      const saved = JSON.parse(sessionStorage.getItem(catalogKey));
      if (!saved) return;
      search.value = typeof saved.query === 'string' ? saved.query : '';
      const validFilter = filters.some(button => button.dataset.cinemaFilter === saved.filter);
      selectFilter(validFilter ? saved.filter : 'all');
    } catch { /* Browsing still works when session storage is unavailable. */ }
  }

  for (const [card, button] of watchButtons) {
    button.addEventListener('click', () => {
      const key = button.dataset.cinemaWatch;
      if (!watchlist.delete(key)) watchlist.add(key);
      try { localStorage.setItem(watchStorageKey, JSON.stringify([...watchlist])); } catch { /* Keep the current list in memory. */ }
      updateWatchlist();
      filter();
      if (card.hidden) watchFilter?.focus();
    });
    button.hidden = false;
  }
  updateWatchlist();
  if (watchFilter) watchFilter.hidden = false;
  const detail = root.querySelector('[data-cinema-detail]');
  selectButtons.forEach(button => {
    button.hidden = false;
    button.addEventListener('click', () => select(detail, button));
  });
  const featurePlay = root.querySelector('[data-cinema-feature-play]');
  const featureEntry = historyEntries.get(featurePlay?.dataset.cinemaFeaturePlay);
  if (featureEntry) {
    featurePlay.hidden = false;
    featurePlay.addEventListener('click', () => select(featureEntry, featurePlay));
  }
  if (trailer) {
    trailer.hidden = false;
    trailer.addEventListener('click', () => select(detail, trailer, { preview: trailer }));
  }
  resumeButton?.addEventListener('click', () => {
    readHistory();
    const recent = renderHistory();
    if (recent) select(recent.entry, resumeButton, { resume: recent.episode });
  });
  root.querySelector('[data-cinema-clear-history]')?.addEventListener('click', () => {
    saveHistory([]);
    search?.focus({ preventScroll: true });
  });
  const refreshHistory = () => {
    readHistory();
    renderHistory();
  };
  refreshHistory();
  restoreCatalog();
  window.addEventListener('pageshow', event => {
    if (!event.persisted) return;
    refreshHistory();
    readWatchlist();
    updateWatchlist();
    restoreCatalog();
  });
  window.addEventListener('storage', event => { if (!event.key || event.key === historyKey) refreshHistory(); });
  close?.addEventListener('click', () => {
    stop();
    stage.hidden = true;
    selectButtons.forEach(button => button.setAttribute('aria-pressed', 'false'));
    selectedButton?.focus();
  });
  retry?.addEventListener('click', () => {
    if (currentLoad) loadSource(currentLoad.episode, currentLoad.direct ? video.currentTime || currentLoad.position : 0);
  });
  function restorePlaybackPosition() {
    if (!currentLoad?.direct || currentLoad.position <= 0 || !Number.isFinite(video.duration)) return;
    const position = Math.min(currentLoad.position, Math.max(0, video.duration - 0.1));
    for (let i = 0; i < video.seekable.length; i++) {
      if (position >= video.seekable.start(i) && position < video.seekable.end(i)) {
        video.currentTime = position;
        currentLoad.position = 0;
        return;
      }
    }
  }
  video?.addEventListener('loadedmetadata', restorePlaybackPosition);
  video?.addEventListener('canplay', restorePlaybackPosition);
  video?.addEventListener('error', () => {
    if (!currentLoad?.direct || !video.error) return;
    setPlayStatus(t("视频加载失败，请重试。"));
  });
  video?.addEventListener('playing', () => {
    if (!currentLoad?.direct) return;
    setPlayStatus('');
  });
  video?.addEventListener('waiting', () => {
    if (currentLoad?.direct && video.currentTime > 0) showVideoLoading(t("正在缓冲…"));
  });
  filters.forEach(button => button.addEventListener('click', () => selectFilter(button.dataset.cinemaFilter)));
  search?.addEventListener('input', event => { if (!event.isComposing) filter(); });
  search?.addEventListener('compositionend', filter);
  reset?.addEventListener('click', () => {
    search.value = '';
    search.focus({ preventScroll: true });
    selectFilter('all');
  });
  window.addEventListener('pagehide', () => {
    stop();
    if (!search) return;
    try {
      sessionStorage.setItem(catalogKey, JSON.stringify({ filter: activeFilter, query: search.value }));
    } catch { /* The current tab can still browse without saving its filters. */ }
  });
})();
