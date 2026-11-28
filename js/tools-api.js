// Chat tools: the same operations the menus and tools use, so the chat can edit the open image.
(function () {
  const PE = window.PE;
  const tools = window.orc && window.orc.tools;
  if (!tools || !tools.register) return;

  function summary() {
    const d = PE.doc;
    if (!d) return { open: false, hint: 'No image is open. Call newDocument, or ask the user to open an image.' };
    return {
      open: true, name: d.name, width: d.width, height: d.height, activeLayerId: d.activeId, selection: d.selection,
      layers: d.layers.slice().reverse().map((l) => ({ id: l.id, name: l.name, visible: l.visible, opacity: l.opacity, blend: l.blend, x: l.x, y: l.y })),
      foreground: PE.state.fg, background: PE.state.bg, tool: PE.state.tool, zoom: Math.round(PE.view.zoom * 100) / 100,
      undoSteps: PE.history.undoStack.map((s) => s.label).slice(-10),
    };
  }
  const need = () => { if (!PE.doc) throw new Error('No image is open.'); };
  const withLayer = (layerId) => { need(); if (layerId !== undefined && layerId !== null) PE.ops.setActive(layerId); };

  const handlers = {
    getDocument: () => summary(),
    generativeFill: async (a) => {
      need();
      const rect = a.width ? { x: a.x, y: a.y, w: a.width, h: a.height } : null;
      const layer = await PE.generativeFill(a.prompt || '', rect);
      return { layerId: layer.id, ...summary() };
    },
    generateImage: async (a) => { const layer = await PE.generateImage(a.prompt, { transparent: !!a.transparent }); return { layerId: layer.id, ...summary() }; },
    openImage: async (a) => {
      const src = a.src || a.url || a.dataURL;
      if (!src) throw new Error('Pass src: a data: or https: URL, or "file://<path>" from the chat.');
      const blob = await fetch(src).then((r) => { if (!r.ok) throw new Error('Could not load the image (' + r.status + ').'); return r.blob(); });
      const file = new File([blob], (a.name || 'Image') + '.' + ((blob.type.split('/')[1] || 'png').replace('jpeg', 'jpg')), { type: blob.type || 'image/png' });
      if (a.asLayer && PE.doc) await PE.placeFiles([file]); else await PE.openFiles([file]);
      if (a.name && PE.doc && !a.asLayer) PE.doc.name = String(a.name);
      return summary();
    },
    saveToLibrary: async (a) => { need(); return { item: await PE.saveToLibrary(a) }; },
    listLibrary: async (a) => window.orc.media.list({ kind: 'image', query: a.query, tag: a.tag, limit: a.limit || 30 }),
    openFromLibrary: async (a) => { await PE.openFromLibrary(a.id, a.asLayer ? 'place' : 'open'); return summary(); },
    newDocument: (a) => { PE.newDocument({ width: a.width, height: a.height, background: a.background, name: a.name }); return summary(); },
    addLayer: (a) => { need(); const l = PE.ops.addLayer(a.name, { fill: a.fill }); return { id: l.id }; },
    updateLayer: (a) => { need(); const l = PE.ops.updateLayer(a.id, a); if (a.active) PE.ops.setActive(l.id); return summary(); },
    deleteLayer: (a) => { PE.ops.deleteLayer(a.id); return summary(); },
    duplicateLayer: (a) => ({ id: PE.ops.duplicateLayer(a.id).id }),
    moveLayer: (a) => { PE.ops.moveLayer(a.id, a.direction === 'down' ? -1 : 1); return summary(); },
    mergeDown: (a) => { PE.ops.mergeDown(a.id); return summary(); },
    flatten: () => { PE.ops.flatten(); return summary(); },
    select: (a) => { need(); return { selection: a && a.width ? PE.ops.select({ x: a.x, y: a.y, w: a.width, h: a.height }) : PE.ops.select(null) }; },
    fill: (a) => { withLayer(a.layerId); PE.ops.fillSelection(a.color || PE.state.fg); return { ok: true }; },
    clear: (a) => { withLayer(a.layerId); PE.ops.clearSelection(); return { ok: true }; },
    adjust: (a) => {
      withLayer(a.layerId);
      if (!PE.filters[a.kind]) throw new Error('kind must be one of ' + Object.keys(PE.filters).join(', '));
      PE.applyFilter(a.kind, a.params || {});
      return { applied: PE.filters[a.kind].title, params: PE.filterParams(a.kind, a.params || {}) };
    },
    drawShape: (a) => {
      need();
      const l = PE.drawShape({ shape: a.shape, x: a.x, y: a.y, w: a.width, h: a.height, x1: a.x1, y1: a.y1, x2: a.x2, y2: a.y2, color: a.color, mode: a.mode, width: a.strokeWidth, name: a.name });
      return { id: l.id };
    },
    paint: (a) => {
      withLayer(a.layerId);
      const prev = { fg: PE.state.fg, size: PE.state.size, hardness: PE.state.hardness, opacity: PE.state.opacity };
      Object.assign(PE.state, { fg: a.color || prev.fg, size: a.size || prev.size, hardness: a.hardness ?? prev.hardness, opacity: a.opacity ?? prev.opacity });
      try { PE.paintLine((a.points || []).map(([x, y]) => ({ x, y })), !!a.erase); } finally { Object.assign(PE.state, prev); }
      return { ok: true };
    },
    floodFill: (a) => { withLayer(a.layerId); return { filled: PE.floodFill({ x: a.x, y: a.y }, a.color || PE.state.fg) }; },
    gradient: (a) => { withLayer(a.layerId); PE.drawGradient({ x: a.x1, y: a.y1 }, { x: a.x2, y: a.y2 }, a.from || PE.state.fg, a.to || PE.state.bg); return { ok: true }; },
    addText: (a) => { need(); const l = PE.addText(a); return { id: l && l.id }; },
    crop: (a) => { need(); PE.ops.crop({ x: a.x, y: a.y, w: a.width, h: a.height }); return summary(); },
    resizeImage: (a) => {
      need();
      const w = a.width || Math.round((a.height / PE.doc.height) * PE.doc.width), h = a.height || Math.round((a.width / PE.doc.width) * PE.doc.height);
      if (a.canvasOnly) PE.ops.resizeCanvas(w, h); else PE.ops.resizeImage(w, h);
      return summary();
    },
    transform: (a) => { PE.ops.transform(a.op); return summary(); },
    getPixel: (a) => { need(); const c = PE.colorAt(a.x, a.y); return c ? { ...c, hex: PE.hex(c) } : null; },
    setColors: (a) => { PE.setState({ ...(a.foreground ? { fg: a.foreground } : {}), ...(a.background ? { bg: a.background } : {}) }); return { foreground: PE.state.fg, background: PE.state.bg }; },
    setTool: (a) => { if (!PE.TOOLS.some((t) => t.id === a.tool)) throw new Error('Unknown tool'); PE.setState({ tool: a.tool }); return { tool: a.tool }; },
    undo: (a) => { let n = 0; for (let i = 0; i < (a.steps || 1); i++) if (PE.history.undo()) n++; return { undone: n }; },
    redo: (a) => { let n = 0; for (let i = 0; i < (a.steps || 1); i++) if (PE.history.redo()) n++; return { redone: n }; },
    exportImage: async (a) => { need(); return PE.exportImage(a.format || 'png', (a.quality || 92) / 100); },
    preview: async (a) => {
      need();
      const max = Math.min(512, a.size || 256), s = Math.min(1, max / Math.max(PE.doc.width, PE.doc.height));
      const c = PE.makeCanvas(PE.doc.width * s, PE.doc.height * s);
      c.getContext('2d').drawImage(PE.flatten(), 0, 0, c.width, c.height);
      return { width: c.width, height: c.height, dataURL: c.toDataURL('image/jpeg', 0.7) };
    },
  };

  for (const [name, fn] of Object.entries(handlers)) {
    tools.register(name, async (args) => {
      const result = await fn(args || {});
      PE.changed('tool');
      return result;
    });
  }
})();
