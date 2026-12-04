(async () => {
  const script = document.currentScript;
  const article = document.querySelector('.article-body');
  if (!article || !script) return;
  const t = (...args) => window.MoriiI18n ? window.MoriiI18n.t(...args) : args[0];
  const scriptLoad = url => new Promise((resolve, reject) => {
    const node = document.createElement('script'); node.src = url; node.async = true;
    const timer = setTimeout(() => { node.remove(); reject(new Error('Timeout')); }, 15000);
    node.onload = () => { clearTimeout(timer); resolve(); }; node.onerror = () => { clearTimeout(timer); node.remove(); reject(new Error('Unavailable')); };
    document.head.append(node);
  });
  let viewerLoad;
  function loadDiagramViewer() {
    if (!viewerLoad) {
      const css = document.createElement('link');
      css.rel = 'stylesheet';
      css.href = script.dataset.diagramViewerCss;
      const styles = new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Timeout')), 15000);
        css.onload = () => { clearTimeout(timer); resolve(); };
        css.onerror = () => { clearTimeout(timer); reject(new Error('Unavailable')); };
      });
      document.head.append(css);
      viewerLoad = Promise.all([styles, window.MoriiDiagramViewer ? undefined : scriptLoad(script.dataset.diagramViewer)])
        .catch(error => { css.remove(); viewerLoad = undefined; throw error; });
    }
    return viewerLoad;
  }
  const error = (element, retry) => {
    let button = element.nextElementSibling?.matches('.enhancement-retry') ? element.nextElementSibling : null;
    if (button) return;
    button = document.createElement('button'); button.className = 'enhancement-retry'; button.type = 'button'; button.textContent = t("渲染失败，点击重试");
    button.addEventListener('click', () => { button.remove(); retry(); }); element.after(button);
  };
  let mermaid;
  let diagramTheme;
  let diagramSerial = 0;
  let diagramPending = false;
  let redraw = false;
  const diagrams = [];
  const observedDiagrams = new WeakMap();
  const visibility = typeof IntersectionObserver === 'function' ? new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      observedDiagrams.get(entry.target).ready = true;
      visibility.unobserve(entry.target);
    }
    renderDiagrams();
  }, { rootMargin: '240px 0px' }) : null;
  const theme = () => document.documentElement.dataset.theme === 'dark' ? 'dark' : 'default';
  const renderDiagrams = async () => {
    if (diagramPending) { redraw = true; return; }
    for (const node of article.querySelectorAll('.morii-diagram-source, figure.highlight.mermaid .code pre, pre code.language-mermaid')) {
      if (node.dataset.diagramQueued) continue;
      node.dataset.diagramQueued = 'true';
      const root = node.closest('.code-shell') || node.closest('figure.highlight') || (node.matches('code') ? node.parentElement : node);
      let source = node;
      if (node.querySelector('br')) {
        source = node.cloneNode(true);
        source.querySelectorAll('br').forEach(br => br.replaceWith('\n'));
      }
      const item = { root, code: source.textContent, theme: null, ready: !visibility };
      diagrams.push(item);
      if (visibility) {
        observedDiagrams.set(root, item);
        visibility.observe(root);
      }
    }
    const selectedTheme = theme();
    const active = diagrams.filter(item => item.ready && item.root.isConnected && !item.root.dataset.diagramViewing && item.theme !== selectedTheme);
    if (!active.length) return;
    diagramPending = true;
    try {
      mermaid = window.mermaid || mermaid || (await import(script.dataset.mermaid)).default;
      if (diagramTheme !== selectedTheme) {
        mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', suppressErrorRendering: true, theme: selectedTheme });
        diagramTheme = selectedTheme;
      }
      for (const item of active) {
        try {
          const { svg } = await mermaid.render(`morii-diagram-${++diagramSerial}`, item.code);
          if (!item.root.isConnected || item.root.dataset.diagramViewing) continue;
          const figure = document.createElement('figure'); figure.className = 'article-diagram';
          const image = document.createElement('div'); image.className = 'article-diagram-image'; image.innerHTML = svg;
          const source = document.createElement('details'); source.open = item.root.querySelector('details')?.open || false;
          const summary = document.createElement('summary'); summary.textContent = t("查看图表源码");
          const pre = document.createElement('pre'); pre.textContent = item.code;
          source.append(summary, pre); figure.append(image, source);
          if (script.dataset.diagramViewer && typeof window.HTMLDialogElement?.prototype.showModal === 'function') {
            const trigger = document.createElement('button');
            trigger.type = 'button';
            trigger.className = 'article-diagram-open';
            trigger.textContent = t("放大查看");
            trigger.setAttribute('aria-haspopup', 'dialog');
            trigger.addEventListener('click', async () => {
              if (trigger.disabled || document.querySelector('dialog[open]') || document.documentElement.dataset.printPreview === 'true') return;
              trigger.disabled = true;
              try {
                await loadDiagramViewer();
                trigger.disabled = false;
                trigger.textContent = t("放大查看");
                if (figure.isConnected && !document.querySelector('dialog[open]') && document.documentElement.dataset.printPreview !== 'true') {
                  window.MoriiDiagramViewer(figure, image, trigger, t, renderDiagrams);
                }
              } catch {
                trigger.textContent = t("渲染失败，点击重试");
              } finally {
                trigger.disabled = false;
              }
            });
            image.classList.add('article-diagram-image--zoomable');
            image.addEventListener('click', () => trigger.click());
            image.after(trigger);
          }
          if (item.root.nextElementSibling?.matches('.enhancement-retry')) item.root.nextElementSibling.remove();
          item.root.replaceWith(figure); item.root = figure; item.theme = selectedTheme;
        } catch { error(item.root, renderDiagrams); }
      }
    } catch { active.forEach(item => error(item.root, renderDiagrams)); }
    finally { diagramPending = false; if (redraw) { redraw = false; renderDiagrams(); } }
  };
  let mathLoad;
  const loadMath = () => {
    if (window.katex?.render) return;
    if (!mathLoad) {
      if (!document.querySelector('[data-morii-math-style]')) {
        const css = document.createElement('link');
        css.rel = 'stylesheet';
        css.href = script.dataset.mathCss;
        css.dataset.moriiMathStyle = '';
        document.head.append(css);
      }
      mathLoad = scriptLoad(script.dataset.math).finally(() => { mathLoad = undefined; });
    }
    return mathLoad;
  };
  const addMathCopy = (element, latex) => {
    const actions = document.createElement('div');
    actions.className = 'math-copy-actions';
    const button = document.createElement('button');
    button.className = 'button service-button';
    button.type = 'button';
    button.textContent = t("复制 LaTeX");
    button.setAttribute('aria-label', button.textContent);
    const status = document.createElement('span');
    status.className = 'sr-only';
    status.setAttribute('role', 'status');
    actions.append(button, status);
    element.after(actions);
    let source;
    button.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(latex);
        if (source) source.hidden = true;
        status.className = 'sr-only';
        status.textContent = button.textContent = t("已复制");
      } catch {
        if (!source) {
          source = document.createElement('textarea');
          source.readOnly = true;
          source.spellcheck = false;
          source.value = latex;
          source.setAttribute('aria-label', t("LaTeX 源码"));
          actions.append(source);
        }
        source.hidden = false;
        source.focus();
        source.select();
        status.className = '';
        status.textContent = t("自动复制不可用，已选中内容，请长按或按 Ctrl/Cmd + C 复制。");
      }
    });
    button.addEventListener('blur', () => { button.textContent = t("复制 LaTeX"); });
  };
  const renderMath = async () => {
    const formulas = [...article.querySelectorAll('.morii-math:not([data-rendered])')];
    if (!formulas.length) return;
    try {
      await loadMath();
      for (const element of formulas) {
        if (!element.isConnected || element.dataset.rendered) continue;
        try {
          const latex = element.textContent;
          const displayMode = element.dataset.display !== 'false';
          window.katex.render(latex, element, { displayMode, throwOnError: true, trust: false, maxExpand: 1000 });
          element.dataset.rendered = 'true';
          if (element.nextElementSibling?.matches('.enhancement-retry')) element.nextElementSibling.remove();
          if (displayMode) addMathCopy(element, latex);
        }
        catch { error(element, renderMath); }
      }
    } catch { formulas.filter(element => element.isConnected).forEach(element => error(element, renderMath)); }
  };
  const render = () => { if (script.dataset.mermaid) renderDiagrams(); if (script.dataset.math) renderMath(); };
  render();
  window.addEventListener('hexo-blog-decrypt', render);
  if (script.dataset.mermaid) {
    const observer = new MutationObserver(() => renderDiagrams());
    const observe = () => observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    observe();
    window.addEventListener('pagehide', () => { observer.disconnect(); visibility?.disconnect(); });
    window.addEventListener('pageshow', () => {
      observe();
      if (visibility) diagrams.filter(item => !item.ready && item.root.isConnected).forEach(item => visibility.observe(item.root));
      renderDiagrams();
    });
  }
})();
