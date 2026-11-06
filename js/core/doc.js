// The document: size, layers (each its own canvas), the active layer, the selection, and change notifications.
// Pixels are copy-on-write: an edit replaces layer.canvas with an edited copy, so history snapshots stay valid.
window.PE = window.PE || {};
(function () {
  const PE = window.PE;
  PE.MAX_SIDE = 8000;
  PE.BLENDS = [
    ['source-over', 'Normal'], ['multiply', 'Multiply'], ['screen', 'Screen'], ['overlay', 'Overlay'],
    ['darken', 'Darken'], ['lighten', 'Lighten'], ['color-dodge', 'Color Dodge'], ['color-burn', 'Color Burn'],
    ['hard-light', 'Hard Light'], ['soft-light', 'Soft Light'], ['difference', 'Difference'], ['exclusion', 'Exclusion'],
    ['hue', 'Hue'], ['saturation', 'Saturation'], ['color', 'Color'], ['luminosity', 'Luminosity'],
  ];

  const listeners = new Set();
  PE.version = 0;
  PE.on = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
  /// Something changed: panels re-render and the view redraws.
  PE.changed = (what) => {
    PE.version++;
    PE.needsRender = true;
    PE.compositeDirty = true;
    listeners.forEach((fn) => { try { fn(what); } catch (e) { console.error(e); } });
  };

  /// Pixels changed during a drag: redraw without telling the panels.
  PE.pixelsMoved = () => { PE.compositeDirty = true; PE.needsRender = true; };

  PE.clampInt = (value, min, max) => Math.max(min, Math.min(max, Math.round(Number(value) || 0)));
  PE.makeCanvas = (w, h) => {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  };
  PE.cloneCanvas = (source) => {
    const c = PE.makeCanvas(source.width, source.height);
    c.getContext('2d').drawImage(source, 0, 0);
    return c;
  };

  PE.doc = null;
  let nextId = 1;

  PE.createLayer = (name, w, h) => ({
    id: nextId++, name, canvas: PE.makeCanvas(w || PE.doc.width, h || PE.doc.height),
    x: 0, y: 0, opacity: 1, blend: 'source-over', visible: true,
  });

  PE.newDocument = ({ width = 1200, height = 800, background = '#ffffff', name = 'Untitled' } = {}) => {
    width = PE.clampInt(width, 1, PE.MAX_SIDE);
    height = PE.clampInt(height, 1, PE.MAX_SIDE);
    PE.doc = { name: String(name || 'Untitled'), width, height, layers: [], activeId: null, selection: null };
    const bg = PE.createLayer('Background');
    if (background && background !== 'transparent') {
      const ctx = bg.canvas.getContext('2d');
      ctx.fillStyle = background;
      ctx.fillRect(0, 0, width, height);
    }
    PE.doc.layers.push(bg);
    PE.doc.activeId = bg.id;
    PE.history.reset();
    PE.preview = null;
    PE.stroke = null;
    if (PE.view) PE.view.fit();
    PE.changed('doc');
    return PE.doc;
  };

  PE.layer = (id) => PE.doc && PE.doc.layers.find((l) => l.id === Number(id));
  PE.activeLayer = () => PE.doc && PE.layer(PE.doc.activeId);

  /// A fresh copy of the layer's pixels to draw on; the old canvas stays with the history.
  PE.writable = (layer) => {
    layer.canvas = PE.cloneCanvas(layer.canvas);
    return layer.canvas.getContext('2d');
  };

  PE.clipToSelection = (ctx, layer) => {
    const s = PE.doc.selection;
    if (!s) return;
    ctx.beginPath();
    ctx.rect(s.x - layer.x, s.y - layer.y, s.w, s.h);
    ctx.clip();
  };

  /// The selection in the layer's own pixel coordinates, or the whole layer, clipped to the layer.
  PE.regionIn = (layer) => {
    const s = PE.doc.selection || { x: layer.x, y: layer.y, w: layer.canvas.width, h: layer.canvas.height };
    const x = Math.max(0, Math.floor(s.x - layer.x));
    const y = Math.max(0, Math.floor(s.y - layer.y));
    const r = Math.min(layer.canvas.width, Math.ceil(s.x - layer.x + s.w));
    const b = Math.min(layer.canvas.height, Math.ceil(s.y - layer.y + s.h));
    return r > x && b > y ? { x, y, w: r - x, h: b - y } : null;
  };

  const scratch = { canvas: null };
  function scratchFor(w, h) {
    if (!scratch.canvas || scratch.canvas.width !== w || scratch.canvas.height !== h) scratch.canvas = PE.makeCanvas(w, h);
    const ctx = scratch.canvas.getContext('2d');
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, w, h);
    return ctx;
  }

  /// What a layer shows right now: its pixels, or the pixels with the stroke in progress or the adjustment preview.
  PE.layerSource = (layer) => {
    if (PE.preview && PE.preview.layerId === layer.id) return PE.preview.canvas;
    const stroke = PE.stroke;
    if (!stroke || stroke.layerId !== layer.id) return layer.canvas;
    const ctx = scratchFor(layer.canvas.width, layer.canvas.height);
    ctx.drawImage(layer.canvas, 0, 0);
    ctx.globalAlpha = stroke.opacity;
    ctx.globalCompositeOperation = stroke.erase ? 'destination-out' : 'source-over';
    ctx.drawImage(stroke.canvas, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    return scratch.canvas;
  };

  /// Draws every visible layer, bottom first, with its opacity and blend mode.
  PE.composite = (ctx) => {
    if (!PE.doc) return;
    for (const layer of PE.doc.layers) {
      if (!layer.visible || layer.opacity <= 0) continue;
      ctx.globalAlpha = layer.opacity;
      ctx.globalCompositeOperation = layer.blend;
      ctx.drawImage(PE.layerSource(layer), layer.x, layer.y);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  };

  /// The whole image as one canvas, the way it exports.
  PE.flatten = (background) => {
    const c = PE.makeCanvas(PE.doc.width, PE.doc.height);
    const ctx = c.getContext('2d');
    if (background) { ctx.fillStyle = background; ctx.fillRect(0, 0, c.width, c.height); }
    PE.composite(ctx);
    return c;
  };

  /// The composite colour at one document pixel, as {r, g, b, a} (0-255).
  PE.colorAt = (x, y) => {
    if (!PE.doc || x < 0 || y < 0 || x >= PE.doc.width || y >= PE.doc.height) return null;
    const c = PE.makeCanvas(1, 1);
    const ctx = c.getContext('2d');
    ctx.translate(-Math.floor(x), -Math.floor(y));
    PE.composite(ctx);
    const d = ctx.getImageData(0, 0, 1, 1).data;
    return { r: d[0], g: d[1], b: d[2], a: d[3] };
  };

  PE.hex = ({ r, g, b }) => '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
  PE.rgb = (hex) => {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
    const n = m ? parseInt(m[1], 16) : 0;
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  };
})();
