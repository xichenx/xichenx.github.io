(() => {
  const t = (...args) => window.MoriiI18n ? window.MoriiI18n.t(...args) : args[0].replace(/\{(\d+)\}/g, (_, i) => String(args[Number(i) + 1] ?? ''));
  const root = document.documentElement;
  const chrome = document.querySelector('meta[name="theme-color"]');
  const dialog = document.getElementById('search-dialog');
  const siteHeader = document.querySelector('.site-header');
  const mobileLayout = typeof matchMedia === 'function' ? matchMedia('(max-width: 800px), (pointer: coarse)') : null;
  const homeChrome = root.hasAttribute('data-home-chrome');
  const articleChrome = root.hasAttribute('data-article-cover');
  let activeModal;
  const syncChrome = () => {
    if (!chrome || document.body.classList.contains('music-shell-active')) return;
    const inverse = !siteHeader?.hasAttribute('data-header-past-backdrop') && chrome.dataset.inverse;
    root.toggleAttribute('data-chrome-inverse', Boolean(inverse));
    const dark = root.dataset.theme === 'dark';
    const homeScrolled = homeChrome && mobileLayout?.matches && siteHeader && !siteHeader.hasAttribute('data-header-top');
    const articleScrolled = articleChrome && siteHeader?.hasAttribute('data-header-past-backdrop');
    const color = inverse || (homeScrolled || articleScrolled
      ? (dark ? chrome.dataset.scrolledDark : chrome.dataset.scrolledLight)
      : chrome.dataset[root.dataset.theme]);
    // Safari paints outside the dialog backdrop. Use the same tint for the top edge and sticky header.
    let tint = color;
    const overlay = activeModal && mobileLayout?.matches
      ? getComputedStyle(activeModal).getPropertyValue('--modal-overlay').trim() : '';
    const masked = /^#[0-9a-f]{8}$/i.test(overlay) && /^#[0-9a-f]{6}$/i.test(color);
    root.toggleAttribute('data-modal-tint', masked);
    if (masked) {
      const alpha = parseInt(overlay.slice(7), 16) / 255;
      const rgb = hex => hex.slice(1, 7).match(/../g).map(part => parseInt(part, 16));
      const mask = rgb(overlay);
      tint = '#' + rgb(color).map((v, i) =>
        Math.round(v * (1 - alpha) + mask[i] * alpha).toString(16).padStart(2, '0')
      ).join('');
      root.style.setProperty('--modal-chrome', tint);
      root.style.setProperty('--modal-transmission', 1 - alpha);
    } else {
      root.style.removeProperty('--modal-chrome');
      root.style.removeProperty('--modal-transmission');
    }
    if (tint && chrome.content !== tint) chrome.content = tint;
  };
  const setModal = panel => {
    activeModal = panel;
    root.toggleAttribute('data-modal-open', Boolean(panel));
    syncChrome();
  };
  // Keep single-finger vertical gestures inside the dialog, including at list boundaries.
  const guardModalScroll = panel => {
    let touch;
    panel.addEventListener('touchstart', event => {
      touch = event.touches.length === 1 ? event.touches[0] : null;
    }, { passive: true });
    panel.addEventListener('touchmove', event => {
      if (!touch || event.touches.length !== 1) return;
      const next = event.touches[0];
      const dy = next.clientY - touch.clientY;
      const dx = next.clientX - touch.clientX;
      touch = next;
      if (!event.cancelable || Math.abs(dx) > Math.abs(dy)) return;
      for (let el = event.target; el; el = el.parentElement) {
        const range = el.scrollHeight - el.clientHeight;
        if (range > 0 && (dy > 0 ? el.scrollTop > 0 : el.scrollTop < range - 1)
          && /^(auto|scroll|overlay)$/.test(getComputedStyle(el).overflowY)) return;
        if (el === panel) break;
      }
      event.preventDefault();
    }, { passive: false });
  };
  const guardedPanels = new WeakSet();
  window.MoriiShowModal = (panel, onOpen) => {
    if (panel.open || activeModal?.hasAttribute('data-opening')) return;
    const previous = activeModal?.open ? activeModal : null;
    if (!guardedPanels.has(panel)) {
      guardModalScroll(panel);
      guardedPanels.add(panel);
    }
    panel.setAttribute('data-opening', '');
    setModal(panel);
    const release = () => {
      if (activeModal !== panel || panel.open) return;
      setModal(previous?.open ? previous : null);
    };
    const show = () => {
      panel.removeAttribute('data-opening');
      if (!panel.isConnected) return release();
      panel.showModal();
      panel.addEventListener('close', release, { once: true });
      onOpen?.();
    };
    // Give Safari one paint before the document becomes inert.
    if (mobileLayout?.matches && window.CSS?.supports('-webkit-touch-callout', 'none')) {
      requestAnimationFrame(() => requestAnimationFrame(show));
    } else show();
  };
  // Hidden dialogs, motion and the inactive music capsule do not block first paint.
  document.querySelectorAll('link[data-deferred-style]').forEach(link => { link.media = 'all'; });
  const themeButton = document.getElementById('theme-toggle');
  const navigationThemeButton = document.querySelector('[data-control="theme-toggle"]');
  const autoButtons = document.querySelectorAll('[data-theme-auto]');
  const readPreference = () => {
    try {
      const stored = localStorage.getItem('morii-theme') || localStorage.getItem('mingzhi-theme');
      return stored === 'dark' || stored === 'light' ? stored : null;
    } catch { return null; }
  };
  let manualTheme = readPreference();
  let themeClock;
  const syncThemeButton = () => {
    syncChrome();
    if (!themeButton) return;
    const dark = root.dataset.theme === 'dark';
    navigationThemeButton?.setAttribute('aria-pressed', String(dark));
    themeButton.setAttribute('aria-pressed', String(dark));
    themeButton.setAttribute('aria-label', dark ? t("切换浅色模式") : t("切换深色模式"));
    themeButton.title = dark ? t("切换浅色模式") : t("切换深色模式");
  };
  syncThemeButton();
  const brandLogo = document.querySelector('.brand__mark--image img');
  const restoreBrandMark = () => {
    const mark = brandLogo?.parentElement;
    if (!mark) return;
    mark.classList.remove('brand__mark--image');
    mark.textContent = '✦';
  };
  brandLogo?.addEventListener('error', restoreBrandMark, { once: true });
  if (brandLogo?.complete && brandLogo.naturalWidth === 0) restoreBrandMark();
  document.querySelectorAll('[data-cover-frame] > img').forEach(image => {
    const frame = image.parentElement;
    const ready = () => { frame.dataset.imageState = image.naturalWidth > 0 ? 'ready' : 'error'; };
    image.addEventListener('load', ready);
    image.addEventListener('error', () => { frame.dataset.imageState = 'error'; });
    if (image.complete) ready(); else frame.dataset.imageState = 'loading';
  });
  const reducedThemeMotion = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  let themeTransition;
  const applyTheme = next => {
    clearTimeout(themeClock);
    manualTheme = next;
    root.dataset.theme = next;
    syncThemeButton();
    autoButtons.forEach(button => button.setAttribute('aria-pressed', 'false'));
    try { localStorage.setItem('morii-theme', next); } catch { /* Keep the in-memory preference. */ }
  };
  const finishTransition = () => {
    themeTransition = undefined;
    delete root.dataset.themeReveal;
    themeButton?.removeAttribute('aria-busy');
  };
  themeButton?.addEventListener('click', event => {
    if (themeTransition) return;
    const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    if (mobileLayout?.matches || root.dataset.themeTransition !== 'on' || root.dataset.motion === 'off' || reducedThemeMotion?.matches || navigator.connection?.saveData || typeof document.startViewTransition !== 'function' || typeof root.animate !== 'function') { applyTheme(next); return; }
    const rect = themeButton.getBoundingClientRect();
    const x = event.detail ? event.clientX : rect.left + rect.width / 2;
    const y = event.detail ? event.clientY : rect.top + rect.height / 2;
    const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    let applied = false;
    const update = () => { applied = true; applyTheme(next); };
    root.dataset.themeReveal = 'on'; themeButton.setAttribute('aria-busy', 'true');
    try {
      themeTransition = document.startViewTransition(update);
      themeTransition.ready.then(() => {
        if (root.dataset.motion === 'off' || reducedThemeMotion?.matches) { themeTransition?.skipTransition(); return; }
        const animation = root.animate({ clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] }, { duration: 480, easing: 'cubic-bezier(.22,1,.36,1)', pseudoElement: '::view-transition-new(root)' });
        animation.finished.catch(() => {});
      }).catch(() => { themeTransition?.skipTransition(); });
      themeTransition.finished.catch(() => { if (!applied) update(); }).finally(finishTransition);
    } catch { if (!applied) update(); finishTransition(); }
  });
  const skipThemeTransition = () => themeTransition?.skipTransition();
  reducedThemeMotion?.addEventListener('change', skipThemeTransition);
  window.addEventListener('pagehide', skipThemeTransition);
  window.addEventListener('beforeprint', skipThemeTransition);

  const systemTheme = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;
  const scheduledTheme = window.MoriiScheduledTheme;
  const syncPreference = () => {
    clearTimeout(themeClock);
    const next = manualTheme || scheduledTheme?.() || (systemTheme?.matches ? 'dark' : 'light');
    if (root.dataset.theme !== next) {
      root.dataset.theme = next;
      syncThemeButton();
    }
    autoButtons.forEach(button => button.setAttribute('aria-pressed', String(!manualTheme)));
    if (scheduledTheme && !manualTheme && !document.hidden) {
      // Recheck on the local minute boundary, including after a clock change.
      themeClock = setTimeout(syncPreference, 60000 - Date.now() % 60000);
    }
  };
  systemTheme?.addEventListener('change', syncPreference);
  window.addEventListener('storage', event => {
    if (event.key !== null && !['morii-theme', 'mingzhi-theme'].includes(event.key)) return;
    manualTheme = readPreference();
    syncPreference();
  });
  if (scheduledTheme) {
    autoButtons.forEach(button => {
      button.hidden = false;
      button.addEventListener('click', () => {
        manualTheme = null;
        try { localStorage.removeItem('mingzhi-theme'); localStorage.removeItem('morii-theme'); } catch { /* Use the in-memory preference. */ }
        syncPreference();
      });
    });
    document.addEventListener('visibilitychange', syncPreference);
    window.addEventListener('pageshow', syncPreference);
    window.addEventListener('pagehide', () => clearTimeout(themeClock));
    syncPreference();
  }

  const menu = document.querySelector('.site-nav');
  if (siteHeader) {
    const backdrop = document.querySelector('main [data-header-backdrop="inverse"], main [data-header-backdrop="article"]');
    let headerFrame;
    const updateHeader = () => {
      headerFrame = undefined;
      const atTop = window.scrollY <= 8;
      const topChanged = siteHeader.hasAttribute('data-header-top') !== atTop;
      siteHeader.toggleAttribute('data-header-top', atTop);
      const pastBackdrop = backdrop && backdrop.getBoundingClientRect().bottom <= siteHeader.offsetHeight;
      const backdropChanged = siteHeader.hasAttribute('data-header-past-backdrop') !== Boolean(pastBackdrop);
      if (backdropChanged) siteHeader.toggleAttribute('data-header-past-backdrop', pastBackdrop);
      if (backdropChanged || (homeChrome && topChanged)) syncChrome();
    };
    const scheduleHeader = () => { headerFrame ??= requestAnimationFrame(updateHeader); };
    window.addEventListener('scroll', scheduleHeader, { passive: true });
    window.addEventListener('resize', scheduleHeader);
    window.addEventListener('pageshow', scheduleHeader);
    mobileLayout?.addEventListener('change', syncChrome);
    window.addEventListener('morii:music-view', () => { updateHeader(); syncChrome(); });
    if (backdrop && typeof ResizeObserver === 'function') new ResizeObserver(scheduleHeader).observe(backdrop);
    updateHeader();
  }
  const menuToggle = document.getElementById('menu-toggle');
  const closeMenu = (restoreFocus = false) => {
    const wasOpen = menu?.classList.contains('is-open');
    menu?.classList.remove('is-open');
    menuToggle?.setAttribute('aria-expanded', 'false');
    menuToggle?.setAttribute('aria-label', t("打开菜单"));
    if (restoreFocus && wasOpen) menuToggle?.focus();
  };
  menuToggle?.addEventListener('click', () => {
    const open = menu?.classList.toggle('is-open');
    menuToggle.setAttribute('aria-expanded', String(Boolean(open)));
    menuToggle.setAttribute('aria-label', open ? t("关闭菜单") : t("打开菜单"));
  });
  document.addEventListener('click', event => {
    if (!menu?.contains(event.target) && !menuToggle?.contains(event.target)) closeMenu();
  });

  const input = document.getElementById('search-input');
  let searchScript;
  let searchReady = false;
  const loadSearch = () => {
    if (!dialog?.dataset.searchScript || searchReady) return Promise.resolve();
    if (searchScript) return searchScript;
    searchScript = new Promise((resolve, reject) => {
      const node = document.createElement('script'); node.src = dialog.dataset.searchScript;
      const timer = setTimeout(() => { node.remove(); reject(new Error('Search timeout')); }, 10000);
      node.onload = () => { clearTimeout(timer); searchReady = true; resolve(); };
      node.onerror = () => { clearTimeout(timer); node.remove(); reject(new Error('Search unavailable')); };
      document.head.append(node);
    }).then(() => { if (dialog.open) dialog.dispatchEvent(new Event('morii:search-open')); }).catch(() => {
      searchScript = null;
      const status = document.getElementById('search-service-status'); if (status) status.textContent = t("搜索加载失败，请重试。");
      const retry = document.getElementById('search-retry'); if (retry) retry.hidden = false;
    });
    return searchScript;
  };
  document.getElementById('search-retry')?.addEventListener('click', () => { if (!searchReady) loadSearch(); });
  // Let Safari pan to the input. Rewinding every scroll fights the software keyboard.
  const viewport = window.visualViewport;
  let searchOffset, viewportFrame;
  const resetSearchViewport = () => {
    dialog.removeAttribute('data-keyboard');
    dialog.style.removeProperty('--search-height');
    dialog.style.removeProperty('--search-top');
  };
  const fitSearch = () => {
    viewportFrame = undefined;
    if (!dialog.open) return;
    const height = Math.round(viewport.height);
    const gap = window.innerHeight - height;
    if (viewport.scale !== 1 || gap < 100) {
      if (dialog.hasAttribute('data-keyboard')) resetSearchViewport();
      return;
    }
    const top = Math.max(0, Math.min(gap, Math.round(viewport.offsetTop)));
    dialog.toggleAttribute('data-keyboard', true);
    dialog.style.setProperty('--search-height', height + 'px');
    dialog.style.setProperty('--search-top', top + 'px');
  };
  const queueSearchFit = () => { viewportFrame ??= requestAnimationFrame(fitSearch); };
  dialog?.addEventListener('close', () => {
    if (dialog.open) return;
    viewport?.removeEventListener('resize', queueSearchFit);
    viewport?.removeEventListener('scroll', queueSearchFit);
    if (viewportFrame !== undefined) cancelAnimationFrame(viewportFrame);
    viewportFrame = undefined;
    resetSearchViewport();
    root.removeAttribute('data-search-active');
    if (searchOffset !== undefined && window.scrollY !== searchOffset) {
      window.scrollTo({ top: searchOffset, behavior: 'instant' });
    }
    searchOffset = undefined;
  });
  const showSearch = () => {
    if (viewport && mobileLayout?.matches) {
      viewport.addEventListener('resize', queueSearchFit);
      viewport.addEventListener('scroll', queueSearchFit);
      queueSearchFit();
    }
    input?.focus({ preventScroll: true });
    if (searchReady || !dialog.dataset.searchScript) dialog.dispatchEvent(new Event('morii:search-open'));
    else loadSearch();
  };
  const openSearch = () => {
    if (root.dataset.printPreview === 'true') return;
    if (!dialog || dialog.open || activeModal?.hasAttribute('data-opening') || root.hasAttribute('data-search-active')) return;
    const navigation = document.getElementById('navigation-dialog');
    if (navigation?.open) navigation.close();
    closeMenu();
    searchOffset = window.scrollY;
    root.setAttribute('data-search-active', '');
    window.MoriiShowModal(dialog, showSearch);
  };
  document.querySelectorAll('#search-open, [data-open-search]').forEach(button => button.addEventListener('click', openSearch));
  document.getElementById('search-close')?.addEventListener('click', () => dialog?.close());
  dialog?.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  document.addEventListener('keydown', event => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      dialog?.open ? dialog.close() : openSearch();
    }
    if (event.key === 'Escape' && menu?.classList.contains('is-open')) {
      event.preventDefault();
      closeMenu(true);
    }
  });
  window.addEventListener('resize', () => {
    if (window.innerWidth > 800) closeMenu();
  });

  const fallbackImage = image => {
    if (!(image instanceof HTMLImageElement) || !image.closest('.post-card__media, .selected-card__media')) return;
    image.hidden = true;
    if (image.parentElement.querySelector('.post-card__placeholder')) return;
    const placeholder = document.createElement('span');
    placeholder.className = 'post-card__placeholder';
    placeholder.textContent = '✦';
    placeholder.setAttribute('aria-hidden', 'true');
    image.parentElement.append(placeholder);
  };
  document.addEventListener('error', event => fallbackImage(event.target), true);
  document.querySelectorAll('.post-card__media img, .selected-card__media img').forEach(image => {
    if (image.complete && image.naturalWidth === 0) fallbackImage(image);
  });

  const backToTop = document.getElementById('back-to-top');
  if (backToTop) {
    const showPercent = backToTop.hasAttribute('data-back-top-percent');
    const updateBackToTop = () => {
      const offset = window.scrollY;
      const hidden = offset < 500;
      if (backToTop.hidden !== hidden) backToTop.hidden = hidden;
      if (!showPercent || hidden) return;
      const scroller = document.scrollingElement || root;
      const distance = Math.max(1, scroller.scrollHeight - scroller.clientHeight);
      const text = Math.round(Math.min(offset / distance, 1) * 100) + '%';
      if (backToTop.textContent !== text) backToTop.textContent = text;
    };
    window.addEventListener('scroll', updateBackToTop, { passive: true });
    if (showPercent) {
      window.addEventListener('resize', updateBackToTop);
      if (typeof ResizeObserver === 'function') new ResizeObserver(updateBackToTop).observe(document.body);
    }
    updateBackToTop();
    backToTop.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    });
  }

  // Warm a same-origin page only when a visitor shows intent to open it.
  // This is especially useful when the HTML response has a variable network delay.
  const prefetched = new Set();
  let pendingPrefetch;
  const prefetch = link => {
    if (!link || prefetched.size >= 4 || navigator.connection?.saveData || /(^|-)2g$/.test(navigator.connection?.effectiveType || '')) return;
    if (link.hasAttribute('download') || link.target && link.target !== '_self') return;
    let url;
    try { url = new URL(link.href, location.href); } catch { return; }
    if (url.origin !== location.origin || !/^https?:$/.test(url.protocol) || !/\/$|\.html?$/.test(url.pathname)) return;
    if (url.pathname === location.pathname && url.search === location.search) return;
    url.hash = '';
    if (prefetched.has(url.href)) return;
    prefetched.add(url.href);
    const hint = document.createElement('link');
    hint.rel = 'prefetch'; hint.as = 'document'; hint.href = url.href;
    document.head.append(hint);
  };
  document.addEventListener('pointerover', event => {
    const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
    if (!link || link.contains(event.relatedTarget)) return;
    clearTimeout(pendingPrefetch);
    pendingPrefetch = setTimeout(() => prefetch(link), 90);
  }, { passive: true });
  document.addEventListener('pointerout', event => {
    const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
    if (link && !link.contains(event.relatedTarget)) clearTimeout(pendingPrefetch);
  }, { passive: true });
  document.addEventListener('focusin', event => {
    if (!(event.target instanceof Element)) return;
    prefetch(event.target.closest('a[href]'));
    const category = event.target.closest('.category-nav a');
    // Native focus may expose only a sliver of a link in a horizontal scroller.
    category?.scrollIntoView?.({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
  });
  window.addEventListener('pagehide', () => clearTimeout(pendingPrefetch));
})();
