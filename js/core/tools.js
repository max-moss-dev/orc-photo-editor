// Tool settings and what each tool does with the pointer on the canvas.
(function () {
  const PE = window.PE;
  const KEY = 'photo-editor.settings';

  const defaults = {
    tool: 'brush', fg: '#1e90ff', bg: '#ffffff', size: 24, hardness: 80, opacity: 100,
    tolerance: 32, contiguous: true, shape: 'rect', shapeMode: 'fill', strokeWidth: 6,
    fontSize: 48, fontFamily: '-apple-system, Helvetica, sans-serif', fontWeight: '600',
  };
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { saved = {}; }
  PE.state = { ...defaults, ...saved };

  PE.setState = (changes) => {
    Object.assign(PE.state, changes);
    try { localStorage.setItem(KEY, JSON.stringify(PE.state)); } catch (e) { /* storage is optional */ }
    PE.needsRender = true;
    PE.changed('state');
  };

  PE.TOOLS = [
    { id: 'move', title: 'Move', key: 'V', icon: '✥' },
    { id: 'marquee', title: 'Rectangular Marquee', key: 'M', icon: '⬚' },
    { id: 'crop', title: 'Crop', key: 'C', icon: '⌗' },
    { id: 'eyedropper', title: 'Eyedropper', key: 'I', icon: '⊙' },
    { id: 'brush', title: 'Brush', key: 'B', icon: '✎' },
    { id: 'eraser', title: 'Eraser', key: 'E', icon: '⌫' },
    { id: 'fill', title: 'Paint Bucket', key: 'G', icon: '◩' },
    { id: 'gradient', title: 'Gradient', key: 'J', icon: '▤' },
    { id: 'shape', title: 'Shape', key: 'U', icon: '▭' },
    { id: 'text', title: 'Type', key: 'T', icon: 'T' },
    { id: 'hand', title: 'Hand', key: 'H', icon: '✋' },
    { id: 'zoom', title: 'Zoom', key: 'Z', icon: '⌕' },
  ];

  const pointerListeners = new Set();
  PE.onPointer = (fn) => { pointerListeners.add(fn); return () => pointerListeners.delete(fn); };
  let pointerQueued = false;
  function pointerMoved() {
    if (pointerQueued) return;
    pointerQueued = true;
    requestAnimationFrame(() => { pointerQueued = false; pointerListeners.forEach((fn) => fn()); });
  }

  PE.notify = (text) => { PE.message = text; PE.changed('message'); };

  function editableLayer() {
    const layer = PE.activeLayer();
    if (!layer) { PE.notify('Select a layer first.'); return null; }
    if (!layer.visible) { PE.notify('The layer is hidden. Show it to edit it.'); return null; }
    return layer;
  }

  function rectFrom(a, b, square) {
    let w = b.x - a.x, h = b.y - a.y;
    if (square) { const s = Math.max(Math.abs(w), Math.abs(h)); w = Math.sign(w || 1) * s; h = Math.sign(h || 1) * s; }
    return { x: a.x, y: a.y, w, h };
  }
  const normal = (r) => ({ x: Math.min(r.x, r.x + r.w), y: Math.min(r.y, r.y + r.h), w: Math.abs(r.w), h: Math.abs(r.h) });

  // Brush and eraser paint into a stroke canvas, shown live over the layer and merged into it when the stroke ends.
  function dab(ctx, x, y) {
    const r = Math.max(0.5, PE.state.size / 2);
    const hard = PE.state.hardness / 100;
    const color = PE.stroke.erase ? '#000000' : PE.state.fg;
    if (hard >= 0.99) {
      ctx.fillStyle = color;
    } else {
      const { r: cr, g, b } = PE.rgb(color);
      const grad = ctx.createRadialGradient(x, y, r * hard, x, y, r);
      grad.addColorStop(0, `rgba(${cr},${g},${b},1)`);
      grad.addColorStop(1, `rgba(${cr},${g},${b},0)`);
      ctx.fillStyle = grad;
    }
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  function strokeTo(p) {
    const s = PE.stroke, layer = PE.layer(s.layerId);
    const x = p.x - layer.x, y = p.y - layer.y;
    const step = Math.max(1, PE.state.size * 0.12);
    const dx = x - s.last.x, dy = y - s.last.y, dist = Math.hypot(dx, dy);
    if (s.hard) {
      s.ctx.strokeStyle = s.erase ? '#000' : PE.state.fg;
      s.ctx.lineWidth = PE.state.size;
      s.ctx.lineCap = 'round';
      s.ctx.lineJoin = 'round';
      s.ctx.beginPath();
      s.ctx.moveTo(s.last.x, s.last.y);
      s.ctx.lineTo(x, y);
      s.ctx.stroke();
    } else {
      for (let t = step; t <= dist; t += step) dab(s.ctx, s.last.x + (dx * t) / dist, s.last.y + (dy * t) / dist);
      if (dist < step) return; // wait until the pointer moved far enough for the next dab
    }
    s.last = { x, y };
    PE.pixelsMoved();
  }

  /// Paints a straight stroke from a to b with the current brush (also used by the chat tools).
  PE.paintLine = (points, erase) => {
    const layer = editableLayer();
    if (!layer || !points.length) return;
    beginStroke(layer, points[0], erase);
    for (const p of points.slice(1)) strokeTo(p);
    endStroke();
  };

  function beginStroke(layer, p, erase) {
    const canvas = PE.makeCanvas(layer.canvas.width, layer.canvas.height);
    const ctx = canvas.getContext('2d');
    PE.clipToSelection(ctx, layer);
    const x = p.x - layer.x, y = p.y - layer.y;
    PE.stroke = { layerId: layer.id, canvas, ctx, erase, opacity: PE.state.opacity / 100, last: { x, y }, hard: PE.state.hardness >= 99 };
    dab(ctx, x, y);
    PE.pixelsMoved();
  }

  function endStroke() {
    const s = PE.stroke;
    if (!s) return;
    const layer = PE.layer(s.layerId);
    PE.history.push(s.erase ? 'Eraser' : 'Brush');
    const ctx = PE.writable(layer);
    ctx.globalAlpha = s.opacity;
    ctx.globalCompositeOperation = s.erase ? 'destination-out' : 'source-over';
    ctx.drawImage(s.canvas, 0, 0);
    PE.stroke = null;
    PE.changed('pixels');
  }

  /// Flood fill at a document point on the active layer with the foreground colour.
  PE.floodFill = (p, color = PE.state.fg) => {
    const layer = editableLayer();
    if (!layer) return false;
    const sx = Math.floor(p.x - layer.x), sy = Math.floor(p.y - layer.y);
    const region = PE.regionIn(layer);
    if (!region || sx < region.x || sy < region.y || sx >= region.x + region.w || sy >= region.y + region.h) return false;
    PE.history.push('Paint Bucket');
    const ctx = PE.writable(layer);
    const img = ctx.getImageData(region.x, region.y, region.w, region.h);
    PE.fillImageData(img, sx - region.x, sy - region.y, PE.rgb(color), PE.state.opacity / 100, PE.state.tolerance, PE.state.contiguous);
    ctx.putImageData(img, region.x, region.y);
    PE.changed('pixels');
    return true;
  };

  /// Fills pixels similar to the one at (x, y) in an ImageData. Pure, so it can be tested.
  PE.fillImageData = (img, x, y, color, alpha = 1, tolerance = 32, contiguous = true) => {
    const { width: w, height: h, data: d } = img;
    const i0 = (y * w + x) * 4;
    const t = [d[i0], d[i0 + 1], d[i0 + 2], d[i0 + 3]];
    const near = (i) => Math.max(Math.abs(d[i] - t[0]), Math.abs(d[i + 1] - t[1]), Math.abs(d[i + 2] - t[2]), Math.abs(d[i + 3] - t[3])) <= tolerance;
    const mask = new Uint8Array(w * h);
    if (contiguous) {
      const stack = [x, y];
      while (stack.length) {
        const py = stack.pop(), px = stack.pop();
        let lx = px;
        while (lx >= 0 && !mask[py * w + lx] && near((py * w + lx) * 4)) lx--;
        lx++;
        let up = false, down = false;
        for (let cx = lx; cx < w && !mask[py * w + cx] && near((py * w + cx) * 4); cx++) {
          mask[py * w + cx] = 1;
          if (py > 0) { const ok = !mask[(py - 1) * w + cx] && near(((py - 1) * w + cx) * 4); if (ok && !up) { stack.push(cx, py - 1); up = true; } else if (!ok) up = false; }
          if (py < h - 1) { const ok = !mask[(py + 1) * w + cx] && near(((py + 1) * w + cx) * 4); if (ok && !down) { stack.push(cx, py + 1); down = true; } else if (!ok) down = false; }
        }
      }
    } else {
      for (let i = 0; i < w * h; i++) if (near(i * 4)) mask[i] = 1;
    }
    let count = 0;
    for (let i = 0; i < w * h; i++) {
      if (!mask[i]) continue;
      count++;
      const p = i * 4, a = d[p + 3] / 255, na = alpha + a * (1 - alpha);
      d[p] = (color.r * alpha + d[p] * a * (1 - alpha)) / (na || 1);
      d[p + 1] = (color.g * alpha + d[p + 1] * a * (1 - alpha)) / (na || 1);
      d[p + 2] = (color.b * alpha + d[p + 2] * a * (1 - alpha)) / (na || 1);
      d[p + 3] = na * 255;
    }
    return count;
  };

  /// Draws a shape on a new layer. shape: rect, ellipse or line; rect {x, y, w, h} or {x1, y1, x2, y2} for a line.
  PE.drawShape = ({ shape = 'rect', x, y, w, h, x1, y1, x2, y2, color = PE.state.fg, mode = PE.state.shapeMode, width = PE.state.strokeWidth, name }) => {
    if (!PE.doc) throw new Error('No document is open.');
    const layer = PE.ops.addLayer(name || { rect: 'Rectangle', ellipse: 'Ellipse', line: 'Line' }[shape] || 'Shape');
    PE.history.undoStack[PE.history.undoStack.length - 1].label = 'Shape';
    const ctx = layer.canvas.getContext('2d');
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1, Number(width) || 1);
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (shape === 'line') {
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    } else {
      const r = normal({ x, y, w, h });
      if (shape === 'ellipse') ctx.ellipse(r.x + r.w / 2, r.y + r.h / 2, r.w / 2, r.h / 2, 0, 0, Math.PI * 2);
      else ctx.rect(r.x, r.y, r.w, r.h);
      if (mode === 'stroke') ctx.stroke(); else ctx.fill();
    }
    PE.changed('pixels');
    return layer;
  };

  /// Linear gradient from foreground to background colour across the selection (or the layer) of the active layer.
  PE.drawGradient = (a, b, from = PE.state.fg, to = PE.state.bg) => {
    const layer = editableLayer();
    if (!layer) return;
    PE.history.push('Gradient');
    const ctx = PE.writable(layer);
    ctx.save();
    PE.clipToSelection(ctx, layer);
    const g = ctx.createLinearGradient(a.x - layer.x, a.y - layer.y, b.x - layer.x, b.y - layer.y);
    g.addColorStop(0, from);
    g.addColorStop(1, to);
    ctx.globalAlpha = PE.state.opacity / 100;
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, layer.canvas.width, layer.canvas.height);
    ctx.restore();
    PE.changed('pixels');
  };

  /// Renders text into a new layer. Lines split on newlines; (x, y) is the top left.
  PE.addText = ({ text, x = 0, y = 0, size = PE.state.fontSize, color = PE.state.fg, font = PE.state.fontFamily, weight = PE.state.fontWeight }) => {
    if (!PE.doc) throw new Error('No document is open.');
    text = String(text || '').trim();
    if (!text) return null;
    const layer = PE.ops.addLayer(text.split('\n')[0].slice(0, 40));
    PE.history.undoStack[PE.history.undoStack.length - 1].label = 'Type';
    const ctx = layer.canvas.getContext('2d');
    ctx.font = `${weight} ${size}px ${font}`;
    ctx.fillStyle = color;
    ctx.textBaseline = 'top';
    text.split('\n').forEach((line, i) => ctx.fillText(line, x, y + i * size * 1.2));
    PE.changed('pixels');
    return layer;
  };

  // Pointer handling, called by the viewport.
  let drag = null;

  PE.tool = {
    down(e, screen) {
      if (!PE.doc) return;
      const p = PE.view.toDoc(screen);
      const tool = PE.spaceHeld || e.button === 1 ? 'hand' : PE.state.tool;
      drag = { tool, start: p, startScreen: screen, last: p, shift: e.shiftKey, alt: e.altKey };
      switch (tool) {
        case 'hand': drag.pan = { x: PE.view.panX, y: PE.view.panY }; break;
        case 'zoom': PE.view.zoomBy(e.altKey ? 1 / 1.5 : 1.5, screen); drag = null; break;
        case 'eyedropper': pick(p, e.altKey); break;
        case 'brush':
        case 'eraser': {
          const layer = editableLayer();
          if (!layer) { drag = null; break; }
          beginStroke(layer, p, tool === 'eraser');
          break;
        }
        case 'fill': PE.floodFill(p); drag = null; break;
        case 'move': {
          const layer = editableLayer();
          if (!layer) { drag = null; break; }
          PE.history.push('Move');
          drag.layer = layer;
          drag.origin = { x: layer.x, y: layer.y };
          break;
        }
        case 'text': PE.textEditor && PE.textEditor.open(p, screen); drag = null; break;
        default: break;
      }
    },

    move(e, screen) {
      const p = PE.view.toDoc(screen);
      PE.view.pointer = p;
      PE.needsRender = true;
      pointerMoved();
      if (!drag) return;
      const square = e.shiftKey;
      switch (drag.tool) {
        case 'hand':
          PE.view.panX = drag.pan.x + screen.x - drag.startScreen.x;
          PE.view.panY = drag.pan.y + screen.y - drag.startScreen.y;
          break;
        case 'eyedropper': pick(p, drag.alt); break;
        case 'brush':
        case 'eraser': {
          const events = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
          if (events.length > 1) events.forEach((ev) => strokeTo(PE.view.toDoc(PE.view.local(ev))));
          else strokeTo(p);
          break;
        }
        case 'move':
          drag.layer.x = Math.round(drag.origin.x + p.x - drag.start.x);
          drag.layer.y = Math.round(drag.origin.y + p.y - drag.start.y);
          PE.pixelsMoved();
          break;
        case 'marquee': PE.view.overlay = { type: 'marquee', ...rectFrom(drag.start, p, square) }; break;
        case 'crop': PE.view.overlay = { type: 'crop', ...rectFrom(drag.start, p, square) }; PE.changed('crop'); break;
        case 'shape':
          if (PE.state.shape === 'line') PE.view.overlay = { type: 'line', x1: drag.start.x, y1: drag.start.y, x2: p.x, y2: p.y };
          else PE.view.overlay = { type: PE.state.shape, ...rectFrom(drag.start, p, square) };
          break;
        case 'gradient': PE.view.overlay = { type: 'gradient', x1: drag.start.x, y1: drag.start.y, x2: p.x, y2: p.y }; break;
        default: break;
      }
      drag.last = p;
    },

    up() {
      if (!drag) return;
      const o = PE.view.overlay;
      switch (drag.tool) {
        case 'brush':
        case 'eraser': endStroke(); break;
        case 'move':
          if (drag.layer.x === drag.origin.x && drag.layer.y === drag.origin.y) PE.history.undoStack.pop();
          PE.changed('layers');
          break;
        case 'marquee':
          PE.view.overlay = null;
          PE.ops.select(o && Math.abs(o.w) >= 1 && Math.abs(o.h) >= 1 ? o : null);
          break;
        case 'crop':
          if (!o || Math.abs(o.w) < 2 || Math.abs(o.h) < 2) PE.view.overlay = null;
          PE.changed('crop');
          break;
        case 'shape':
          PE.view.overlay = null;
          if (o && (o.type === 'line' ? Math.hypot(o.x2 - o.x1, o.y2 - o.y1) > 1 : Math.abs(o.w) > 1 && Math.abs(o.h) > 1)) {
            PE.drawShape({ shape: PE.state.shape, ...o });
          }
          break;
        case 'gradient':
          PE.view.overlay = null;
          if (o && Math.hypot(o.x2 - o.x1, o.y2 - o.y1) > 1) PE.drawGradient({ x: o.x1, y: o.y1 }, { x: o.x2, y: o.y2 });
          break;
        default: break;
      }
      drag = null;
      PE.needsRender = true;
    },

    leave() { PE.view.pointer = null; PE.needsRender = true; pointerMoved(); },
    dragging: () => !!drag,
  };

  function pick(p, background) {
    const c = PE.colorAt(p.x, p.y);
    if (c && c.a > 0) PE.setState(background ? { bg: PE.hex(c) } : { fg: PE.hex(c) });
  }

  PE.applyCrop = () => {
    const o = PE.view.overlay;
    if (!o || o.type !== 'crop') return false;
    PE.view.overlay = null;
    PE.ops.crop(normal(o));
    return true;
  };
  PE.cancelCrop = () => { if (PE.view.overlay && PE.view.overlay.type === 'crop') { PE.view.overlay = null; PE.changed('crop'); } };
})();
