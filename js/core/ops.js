// Document operations: layers, selection, crop, resize, rotate, flip. Each one is a single undo step.
(function () {
  const PE = window.PE;

  function requireDoc() { if (!PE.doc) throw new Error('No document is open.'); return PE.doc; }

  PE.ops = {
    addLayer(name, { fill } = {}) {
      const d = requireDoc();
      PE.history.push('New Layer');
      const layer = PE.createLayer(name || `Layer ${d.layers.length}`);
      if (fill) {
        const ctx = layer.canvas.getContext('2d');
        ctx.fillStyle = fill;
        ctx.fillRect(0, 0, layer.canvas.width, layer.canvas.height);
      }
      const index = d.layers.findIndex((l) => l.id === d.activeId);
      d.layers.splice(index + 1, 0, layer);
      d.activeId = layer.id;
      PE.changed('layers');
      return layer;
    },

    /// Adds a layer holding an image (a bitmap, image or canvas), scaled down to fit and centred.
    placeImage(source, name) {
      const d = requireDoc();
      const w = source.width, h = source.height;
      const scale = Math.min(1, d.width / w, d.height / h);
      const layer = PE.ops.addLayer(name || 'Image');
      PE.history.undoStack[PE.history.undoStack.length - 1].label = 'Place Image';
      const ctx = layer.canvas.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      const dw = Math.round(w * scale), dh = Math.round(h * scale);
      ctx.drawImage(source, Math.round((d.width - dw) / 2), Math.round((d.height - dh) / 2), dw, dh);
      PE.changed('layers');
      return layer;
    },

    deleteLayer(id = PE.doc && PE.doc.activeId) {
      const d = requireDoc();
      if (d.layers.length <= 1) throw new Error('An image needs at least one layer.');
      const index = d.layers.findIndex((l) => l.id === Number(id));
      if (index < 0) throw new Error('No such layer.');
      PE.history.push('Delete Layer');
      d.layers.splice(index, 1);
      if (d.activeId === Number(id)) d.activeId = d.layers[Math.max(0, index - 1)].id;
      PE.changed('layers');
    },

    duplicateLayer(id = PE.doc && PE.doc.activeId) {
      const d = requireDoc();
      const source = PE.layer(id);
      if (!source) throw new Error('No such layer.');
      PE.history.push('Duplicate Layer');
      const copy = { ...source, id: PE.createLayer('x', 1, 1).id, name: source.name + ' copy', canvas: PE.cloneCanvas(source.canvas) };
      d.layers.splice(d.layers.indexOf(source) + 1, 0, copy);
      d.activeId = copy.id;
      PE.changed('layers');
      return copy;
    },

    /// Changes layer settings: name, visible, opacity (0-1), blend, x, y. `label` groups slider drags into one step.
    updateLayer(id, changes, label = 'Layer Properties') {
      const layer = PE.layer(id);
      if (!layer) throw new Error('No such layer.');
      if (label) PE.history.push(label);
      if (changes.name !== undefined) layer.name = String(changes.name).slice(0, 80) || layer.name;
      if (changes.visible !== undefined) layer.visible = !!changes.visible;
      if (changes.opacity !== undefined) layer.opacity = Math.max(0, Math.min(1, Number(changes.opacity)));
      if (changes.blend !== undefined && PE.BLENDS.some(([v]) => v === changes.blend)) layer.blend = changes.blend;
      if (changes.x !== undefined) layer.x = Math.round(Number(changes.x) || 0);
      if (changes.y !== undefined) layer.y = Math.round(Number(changes.y) || 0);
      PE.changed('layers');
      return layer;
    },

    setActive(id) {
      if (!PE.layer(id)) throw new Error('No such layer.');
      PE.doc.activeId = Number(id);
      PE.preview = null;
      if (PE.adjustment && PE.adjustPreview) PE.adjustPreview();
      PE.changed('layers');
    },

    /// Moves a layer up (+1) or down (-1) in the stack.
    moveLayer(id, step) {
      const d = requireDoc();
      const i = d.layers.findIndex((l) => l.id === Number(id));
      const j = i + step;
      if (i < 0 || j < 0 || j >= d.layers.length) return;
      PE.history.push(step > 0 ? 'Move Layer Up' : 'Move Layer Down');
      const [layer] = d.layers.splice(i, 1);
      d.layers.splice(j, 0, layer);
      PE.changed('layers');
    },

    mergeDown(id = PE.doc && PE.doc.activeId) {
      const d = requireDoc();
      const i = d.layers.findIndex((l) => l.id === Number(id));
      if (i <= 0) throw new Error('There is no layer below to merge into.');
      PE.history.push('Merge Down');
      const top = d.layers[i], below = d.layers[i - 1];
      const ctx = PE.writable(below);
      if (top.visible) {
        ctx.globalAlpha = top.opacity;
        ctx.globalCompositeOperation = top.blend;
        ctx.drawImage(top.canvas, top.x - below.x, top.y - below.y);
      }
      d.layers.splice(i, 1);
      d.activeId = below.id;
      PE.changed('layers');
    },

    flatten() {
      const d = requireDoc();
      PE.history.push('Flatten Image');
      const layer = PE.createLayer('Background');
      layer.canvas = PE.flatten();
      d.layers = [layer];
      d.activeId = layer.id;
      PE.changed('layers');
    },

    select(rect) {
      const d = requireDoc();
      if (!rect) { d.selection = null; PE.changed('selection'); return null; }
      const x = Math.max(0, Math.round(Math.min(rect.x, rect.x + rect.w)));
      const y = Math.max(0, Math.round(Math.min(rect.y, rect.y + rect.h)));
      const r = Math.min(d.width, Math.round(Math.max(rect.x, rect.x + rect.w)));
      const b = Math.min(d.height, Math.round(Math.max(rect.y, rect.y + rect.h)));
      d.selection = r - x >= 1 && b - y >= 1 ? { x, y, w: r - x, h: b - y } : null;
      PE.changed('selection');
      return d.selection;
    },

    /// Fills the selection (or the layer) of the active layer with a colour.
    fillSelection(color, label = 'Fill') {
      const layer = PE.activeLayer();
      if (!layer) throw new Error('No layer is selected.');
      PE.history.push(label);
      const ctx = PE.writable(layer);
      const s = PE.doc.selection;
      ctx.fillStyle = color;
      if (s) ctx.fillRect(s.x - layer.x, s.y - layer.y, s.w, s.h);
      else ctx.fillRect(0, 0, layer.canvas.width, layer.canvas.height);
      PE.changed('pixels');
    },

    clearSelection() {
      const layer = PE.activeLayer();
      if (!layer) return;
      PE.history.push('Clear');
      const ctx = PE.writable(layer);
      const s = PE.doc.selection;
      if (s) ctx.clearRect(s.x - layer.x, s.y - layer.y, s.w, s.h);
      else ctx.clearRect(0, 0, layer.canvas.width, layer.canvas.height);
      PE.changed('pixels');
    },

    /// Rebuilds every layer at a new document size; `place` draws the old layer canvas into the new one.
    rebuild(label, width, height, place) {
      const d = requireDoc();
      PE.history.push(label);
      d.layers = d.layers.map((layer) => {
        const canvas = PE.makeCanvas(width, height);
        const ctx = canvas.getContext('2d');
        ctx.imageSmoothingQuality = 'high';
        place(ctx, layer);
        return { ...layer, canvas, x: 0, y: 0 };
      });
      d.width = Math.round(width);
      d.height = Math.round(height);
      d.selection = null;
      PE.preview = null;
      if (PE.view) PE.view.fit();
      PE.changed('doc');
    },

    crop(rect) {
      const d = requireDoc();
      const x = Math.round(rect.x), y = Math.round(rect.y);
      const w = PE.clampInt(rect.w, 1, PE.MAX_SIDE), h = PE.clampInt(rect.h, 1, PE.MAX_SIDE);
      PE.ops.rebuild('Crop', w, h, (ctx, l) => ctx.drawImage(l.canvas, l.x - x, l.y - y));
      void d;
    },

    resizeImage(width, height) {
      const d = requireDoc();
      const w = PE.clampInt(width, 1, PE.MAX_SIDE), h = PE.clampInt(height, 1, PE.MAX_SIDE);
      const sx = w / d.width, sy = h / d.height;
      PE.ops.rebuild('Image Size', w, h, (ctx, l) => ctx.drawImage(l.canvas, l.x * sx, l.y * sy, l.canvas.width * sx, l.canvas.height * sy));
    },

    /// Canvas size with the image anchored in the middle.
    resizeCanvas(width, height) {
      const d = requireDoc();
      const w = PE.clampInt(width, 1, PE.MAX_SIDE), h = PE.clampInt(height, 1, PE.MAX_SIDE);
      const dx = Math.round((w - d.width) / 2), dy = Math.round((h - d.height) / 2);
      PE.ops.rebuild('Canvas Size', w, h, (ctx, l) => ctx.drawImage(l.canvas, l.x + dx, l.y + dy));
    },

    /// rotateCW, rotateCCW, rotate180, flipH or flipV, for the whole image.
    transform(op) {
      const d = requireDoc();
      const W = d.width, H = d.height;
      const steps = {
        rotateCW: ['Rotate 90° CW', H, W, (ctx, l) => { ctx.translate(H - l.y, l.x); ctx.rotate(Math.PI / 2); ctx.drawImage(l.canvas, 0, 0); }],
        rotateCCW: ['Rotate 90° CCW', H, W, (ctx, l) => { ctx.translate(l.y, W - l.x); ctx.rotate(-Math.PI / 2); ctx.drawImage(l.canvas, 0, 0); }],
        rotate180: ['Rotate 180°', W, H, (ctx, l) => { ctx.translate(W - l.x, H - l.y); ctx.rotate(Math.PI); ctx.drawImage(l.canvas, 0, 0); }],
        flipH: ['Flip Horizontal', W, H, (ctx, l) => { ctx.translate(W - l.x, l.y); ctx.scale(-1, 1); ctx.drawImage(l.canvas, 0, 0); }],
        flipV: ['Flip Vertical', W, H, (ctx, l) => { ctx.translate(l.x, H - l.y); ctx.scale(1, -1); ctx.drawImage(l.canvas, 0, 0); }],
      }[op];
      if (!steps) throw new Error('Unknown transform ' + op);
      PE.ops.rebuild(steps[0], steps[1], steps[2], steps[3]);
    },
  };
})();
