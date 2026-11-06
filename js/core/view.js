// The viewport: zoom and pan, drawing the image over a checkerboard, and the overlays (selection, crop, shapes, brush).
(function () {
  const PE = window.PE;

  const view = {
    canvas: null, ctx: null, host: null,
    zoom: 1, panX: 0, panY: 0,
    pointer: null, // last pointer position in document coordinates
    overlay: null, // {type: 'rect'|'ellipse'|'line'|'crop'|'gradient'|'marquee', x, y, w, h | x1, y1, x2, y2}
    composite: null,
  };
  PE.view = view;

  view.attach = (host, canvas) => {
    view.host = host;
    view.canvas = canvas;
    view.ctx = canvas.getContext('2d');
    new ResizeObserver(() => { view.resize(); }).observe(host);
    view.resize();
    view.fit();
    requestAnimationFrame(loop);
  };

  view.resize = () => {
    if (!view.host) return;
    const r = view.host.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    view.canvas.width = Math.max(1, Math.round(r.width * dpr));
    view.canvas.height = Math.max(1, Math.round(r.height * dpr));
    view.canvas.style.width = r.width + 'px';
    view.canvas.style.height = r.height + 'px';
    PE.needsRender = true;
  };

  view.size = () => {
    const r = view.host ? view.host.getBoundingClientRect() : { width: 800, height: 600 };
    return { w: r.width, h: r.height };
  };

  view.fit = () => {
    if (!PE.doc || !view.host) return;
    const { w, h } = view.size();
    const z = Math.min((w - 48) / PE.doc.width, (h - 48) / PE.doc.height, 1);
    view.setZoom(Math.max(0.01, z));
    view.center();
  };

  view.center = () => {
    const { w, h } = view.size();
    view.panX = (w - PE.doc.width * view.zoom) / 2;
    view.panY = (h - PE.doc.height * view.zoom) / 2;
    PE.needsRender = true;
  };

  view.setZoom = (z, anchor) => {
    z = Math.max(0.02, Math.min(32, z));
    if (anchor) {
      // Keep the document point under the anchor (screen coordinates) still.
      const dx = (anchor.x - view.panX) / view.zoom, dy = (anchor.y - view.panY) / view.zoom;
      view.panX = anchor.x - dx * z;
      view.panY = anchor.y - dy * z;
    }
    view.zoom = z;
    PE.needsRender = true;
    PE.changed('view');
  };

  view.zoomBy = (factor, anchor) => {
    if (!anchor) { const { w, h } = view.size(); anchor = { x: w / 2, y: h / 2 }; }
    view.setZoom(view.zoom * factor, anchor);
  };

  view.actualSize = () => { view.setZoom(1); view.center(); };

  /// Screen point (relative to the viewport) for a client event.
  view.local = (e) => {
    const r = view.canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  view.toDoc = (p) => ({ x: (p.x - view.panX) / view.zoom, y: (p.y - view.panY) / view.zoom });
  view.toScreen = (p) => ({ x: p.x * view.zoom + view.panX, y: p.y * view.zoom + view.panY });

  let checker = null;
  function checkerPattern(ctx) {
    if (!checker) {
      const c = PE.makeCanvas(16, 16), x = c.getContext('2d');
      x.fillStyle = '#ffffff'; x.fillRect(0, 0, 16, 16);
      x.fillStyle = '#d6d6d6'; x.fillRect(0, 0, 8, 8); x.fillRect(8, 8, 8, 8);
      checker = c;
    }
    return ctx.createPattern(checker, 'repeat');
  }

  let antsOffset = 0;
  function loop() {
    requestAnimationFrame(loop);
    const marching = PE.doc && (PE.doc.selection || view.overlay);
    if (marching) { antsOffset = (antsOffset + 0.25) % 8; }
    if (PE.needsRender || marching) { PE.needsRender = false; render(); }
  }

  function render() {
    const ctx = view.ctx;
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, view.canvas.width, view.canvas.height);
    if (!PE.doc) return;
    const d = PE.doc;
    if (!view.composite || view.composite.width !== d.width || view.composite.height !== d.height) {
      view.composite = PE.makeCanvas(d.width, d.height);
      PE.compositeDirty = true;
    }
    if (PE.compositeDirty) {
      PE.compositeDirty = false;
      const cctx = view.composite.getContext('2d');
      cctx.clearRect(0, 0, d.width, d.height);
      PE.composite(cctx);
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const x = view.panX, y = view.panY, w = d.width * view.zoom, h = d.height * view.zoom;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.5)';
    ctx.shadowBlur = 18;
    ctx.fillStyle = checkerPattern(ctx);
    ctx.fillRect(x, y, w, h);
    ctx.restore();
    ctx.imageSmoothingEnabled = view.zoom < 2;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(view.composite, x, y, w, h);
    if (view.zoom >= 8) drawPixelGrid(ctx, x, y, w, h);

    if (d.selection) ants(ctx, d.selection, 'rect');
    const o = view.overlay;
    if (o) {
      if (o.type === 'crop') drawCrop(ctx, o);
      else if (o.type === 'line' || o.type === 'gradient') {
        const a = view.toScreen({ x: o.x1, y: o.y1 }), b = view.toScreen({ x: o.x2, y: o.y2 });
        ctx.strokeStyle = '#000'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.stroke();
      } else ants(ctx, o, o.type === 'ellipse' ? 'ellipse' : 'rect');
    }
    drawBrushCursor(ctx);
  }

  function drawPixelGrid(ctx, x, y, w, h) {
    ctx.save();
    ctx.strokeStyle = 'rgba(128,128,128,0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    const { w: vw, h: vh } = view.size();
    const z = view.zoom;
    for (let px = Math.max(0, Math.floor(-x / z)); px <= PE.doc.width && x + px * z <= vw; px++) { ctx.moveTo(Math.round(x + px * z) + 0.5, Math.max(0, y)); ctx.lineTo(Math.round(x + px * z) + 0.5, Math.min(vh, y + h)); }
    for (let py = Math.max(0, Math.floor(-y / z)); py <= PE.doc.height && y + py * z <= vh; py++) { ctx.moveTo(Math.max(0, x), Math.round(y + py * z) + 0.5); ctx.lineTo(Math.min(vw, x + w), Math.round(y + py * z) + 0.5); }
    ctx.stroke();
    ctx.restore();
  }

  function ants(ctx, r, shape) {
    const a = view.toScreen({ x: Math.min(r.x, r.x + r.w), y: Math.min(r.y, r.y + r.h) });
    const w = Math.abs(r.w) * view.zoom, h = Math.abs(r.h) * view.zoom;
    ctx.save();
    ctx.lineWidth = 1;
    const path = () => {
      ctx.beginPath();
      if (shape === 'ellipse') ctx.ellipse(a.x + w / 2, a.y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
      else ctx.rect(Math.round(a.x) + 0.5, Math.round(a.y) + 0.5, Math.round(w), Math.round(h));
    };
    path();
    ctx.strokeStyle = '#fff'; ctx.setLineDash([]); ctx.stroke();
    ctx.strokeStyle = '#000'; ctx.setLineDash([4, 4]); ctx.lineDashOffset = -antsOffset; ctx.stroke();
    ctx.restore();
  }

  function drawCrop(ctx, o) {
    const a = view.toScreen({ x: Math.min(o.x, o.x + o.w), y: Math.min(o.y, o.y + o.h) });
    const w = Math.abs(o.w) * view.zoom, h = Math.abs(o.h) * view.zoom;
    const { w: vw, h: vh } = view.size();
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.beginPath();
    ctx.rect(0, 0, vw, vh);
    ctx.rect(a.x, a.y, w, h);
    ctx.fill('evenodd');
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.strokeRect(a.x + 0.5, a.y + 0.5, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    for (let i = 1; i < 3; i++) { ctx.moveTo(a.x + (w * i) / 3, a.y); ctx.lineTo(a.x + (w * i) / 3, a.y + h); ctx.moveTo(a.x, a.y + (h * i) / 3); ctx.lineTo(a.x + w, a.y + (h * i) / 3); }
    ctx.stroke();
    ctx.restore();
  }

  function drawBrushCursor(ctx) {
    const tool = PE.state && PE.state.tool;
    if (!view.pointer || (tool !== 'brush' && tool !== 'eraser') || PE.spaceHeld) return;
    const p = view.toScreen(view.pointer);
    const r = Math.max(1, (PE.state.size / 2) * view.zoom);
    ctx.save();
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(0,0,0,0.8)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.restore();
  }
})();
