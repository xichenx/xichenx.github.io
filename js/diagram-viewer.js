(() => {
  'use strict';

  function downloadDiagram(svg, dialog) {
    const copy = svg.cloneNode(true);
    const bounds = svg.viewBox?.baseVal;
    if (bounds?.width > 0 && bounds.height > 0) {
      copy.setAttribute('width', String(bounds.width));
      copy.setAttribute('height', String(bounds.height));
      copy.style.removeProperty('max-width');
    }
    // The pre-rendered flowchart inherits its palette from the article.
    if (svg.classList.contains('morii-flow')) {
      const nodes = svg.querySelectorAll('[fill], [stroke]');
      copy.querySelectorAll('[fill], [stroke]').forEach((node, i) => {
        const style = getComputedStyle(nodes[i]);
        for (const key of ['fill', 'stroke']) {
          if (node.hasAttribute(key)) node.setAttribute(key, style[key]);
        }
      });
      copy.style.fontFamily = getComputedStyle(svg).fontFamily;
    }
    const name = svg.querySelector('title')?.textContent.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-').trim().slice(0, 80);
    const contents = new XMLSerializer().serializeToString(copy);
    const url = URL.createObjectURL(new Blob([contents], { type: 'image/svg+xml;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `${name || 'mermaid-diagram'}.svg`;
    dialog.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }

  window.MoriiDiagramViewer = (figure, image, t, onClose) => {
    const svg = image.querySelector('svg');
    if (!svg) return;
    const original = svg.getBoundingClientRect();
    const ratio = (svg.viewBox?.baseVal.width / svg.viewBox?.baseVal.height) || (original.width / original.height) || 1;
    const dialog = document.createElement('dialog');
    dialog.className = 'diagram-viewer';
    dialog.setAttribute('aria-label', t("图表预览"));
    const toolbar = document.createElement('div');
    toolbar.className = 'diagram-viewer-tools';
    const button = (label, text = label) => {
      const control = document.createElement('button');
      control.type = 'button';
      control.textContent = text;
      if (text !== label) control.setAttribute('aria-label', label);
      toolbar.append(control);
      return control;
    };
    const minus = button(t("缩小（−）"), '−');
    const scale = document.createElement('output');
    toolbar.append(scale);
    const plus = button(t("放大（+）"), '+');
    const reset = button(t("适应窗口"));
    const download = button(t("下载 SVG"));
    const close = button(t("关闭"));
    close.autofocus = true;
    const stage = document.createElement('div');
    stage.className = 'diagram-viewer-stage';
    stage.tabIndex = 0;
    stage.setAttribute('role', 'group');
    stage.setAttribute('aria-label', t("图表预览"));
    const canvas = document.createElement('div');
    canvas.className = 'diagram-viewer-canvas';
    stage.append(canvas);
    dialog.append(toolbar, stage);

    let zoom = 1, x = 0, y = 0;
    let width = 0, height = 0, viewWidth = 0, viewHeight = 0;
    const pointers = new Map();
    const clamp = (value, limit) => Math.max(-limit, Math.min(limit, value));
    function paint() {
      x = clamp(x, Math.max(0, (width * zoom - viewWidth) / 2));
      y = clamp(y, Math.max(0, (height * zoom - viewHeight) / 2));
      canvas.style.transform = `translate(${x}px, ${y}px) scale(${zoom})`;
      stage.dataset.zoomed = String(zoom > 1);
      const percent = `${Math.round(zoom * 100)}%`;
      if (scale.value !== percent) scale.value = percent;
      minus.setAttribute('aria-disabled', String(zoom === 1));
      plus.setAttribute('aria-disabled', String(zoom === 8));
    }
    function fit() {
      viewWidth = stage.clientWidth;
      viewHeight = stage.clientHeight;
      width = Math.max(1, Math.min(viewWidth - 24, (viewHeight - 24) * ratio));
      height = width / ratio;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      paint();
    }
    function setZoom(value, anchorX = 0, anchorY = 0) {
      const next = Math.min(8, Math.max(1, value));
      x = anchorX + (x - anchorX) * next / zoom;
      y = anchorY + (y - anchorY) * next / zoom;
      zoom = next;
    }
    function zoomBy(multiplier) {
      setZoom(zoom * multiplier);
      paint();
    }
    function resetZoom() {
      zoom = 1;
      x = y = 0;
      paint();
    }
    plus.addEventListener('click', () => zoomBy(1.35));
    minus.addEventListener('click', () => zoomBy(1 / 1.35));
    reset.addEventListener('click', resetZoom);
    download.addEventListener('click', () => downloadDiagram(svg, dialog));
    close.addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
    stage.addEventListener('wheel', event => {
      if (!event.deltaY) return;
      event.preventDefault();
      const rect = stage.getBoundingClientRect();
      setZoom(zoom * (event.deltaY < 0 ? 1.15 : 1 / 1.15),
        event.clientX - rect.left - viewWidth / 2, event.clientY - rect.top - viewHeight / 2);
      paint();
    }, { passive: false });
    stage.addEventListener('keydown', event => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const directions = { ArrowLeft: [48, 0], ArrowRight: [-48, 0], ArrowUp: [0, 48], ArrowDown: [0, -48] };
      const offset = directions[event.key];
      if (offset) { x += offset[0]; y += offset[1]; paint(); }
      else if (event.key === '+' || event.key === '=') zoomBy(1.35);
      else if (event.key === '-') zoomBy(1 / 1.35);
      else if (event.key === '0') resetZoom();
      else return;
      event.preventDefault();
    });
    function midpoint() {
      const [a, b] = pointers.values();
      return b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distance: Math.hypot(a.x - b.x, a.y - b.y) } : a;
    }
    stage.addEventListener('pointerdown', event => {
      if (pointers.size >= 2 || (event.pointerType === 'mouse' && event.button !== 0)) return;
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (event.isTrusted) stage.setPointerCapture(event.pointerId);
      stage.dataset.dragging = 'true';
    });
    stage.addEventListener('pointermove', event => {
      if (!pointers.has(event.pointerId)) return;
      const before = midpoint();
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      const after = midpoint();
      if (before.distance) {
        const rect = stage.getBoundingClientRect();
        setZoom(zoom * after.distance / before.distance, before.x - rect.left - viewWidth / 2, before.y - rect.top - viewHeight / 2);
      }
      x += after.x - before.x;
      y += after.y - before.y;
      paint();
    });
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      stage.addEventListener(event, event => {
        pointers.delete(event.pointerId);
        stage.dataset.dragging = String(pointers.size > 0);
      });
    }

    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(fit) : null;
    function restore() {
      if (!dialog.isConnected) return;
      observer?.disconnect();
      window.removeEventListener('beforeprint', print);
      image.append(svg);
      image.style.removeProperty('min-height');
      delete figure.dataset.diagramViewing;
      dialog.remove();
      image.focus({ preventScroll: true });
      onClose();
    }
    function print() {
      dialog.close();
      restore();
    }
    image.style.minHeight = `${image.clientHeight}px`;
    figure.dataset.diagramViewing = 'true';
    canvas.append(svg);
    document.body.append(dialog);
    dialog.addEventListener('close', restore, { once: true });
    window.addEventListener('beforeprint', print, { once: true });
    window.MoriiShowModal(dialog, () => {
      fit();
      // Open wide flowcharts at a readable scale on phones. Fit remains available.
      if (svg.classList.contains('morii-flow') && viewWidth < 600 && svg.viewBox.baseVal.width > width) {
        setZoom(Math.min(3, svg.viewBox.baseVal.width / width), -width / 2, -height / 2);
      }
      observer?.observe(stage);
    });
  };
})();
