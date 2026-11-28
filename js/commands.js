// Every menu command, with its shortcut. The menu bar, the keyboard and the chat tools all go through these.
(function () {
  const PE = window.PE;
  const needsDoc = () => !!PE.doc;
  const needsSelection = () => !!(PE.doc && PE.doc.selection);

  PE.openDialog = (type, options = {}) => { PE.dialog = { type, ...options }; PE.changed('dialog'); };
  PE.closeDialog = () => { PE.dialog = null; PE.changed('dialog'); };
  PE.openAdjustment = (kind) => { PE.adjustment = { kind, params: PE.filterParams(kind) }; PE.adjustPreview(); PE.changed('adjust'); };

  // Shortcut format: "⌘⇧Z" style for display; `keys` matches events (mod = ⌘).
  PE.MENUS = [
    ['File', [
      { id: 'new', title: 'New…', keys: 'mod+n', run: () => PE.openDialog('new') },
      { id: 'open', title: 'Open…', keys: 'mod+o', run: () => PE.chooseFiles('open') },
      { id: 'place', title: 'Place Image as Layer…', keys: 'mod+shift+p', run: () => PE.chooseFiles('place'), when: needsDoc },
      { id: 'openLibrary', title: 'Open from Library…', keys: null, run: () => PE.openDialog('library', { mode: 'open' }), when: PE.libraryAvailable },
      { id: 'placeLibrary', title: 'Place from Library…', keys: null, run: () => PE.openDialog('library', { mode: 'place' }), when: () => PE.libraryAvailable() && needsDoc() },
      { id: 'saveLibrary', title: 'Save to Library', keys: 'mod+alt+s', run: () => PE.saveToLibrary(), when: () => PE.libraryAvailable() && needsDoc() },
      '-',
      { id: 'export', title: 'Export As…', keys: 'mod+shift+e', run: () => PE.openDialog('export'), when: needsDoc },
      { id: 'quickExport', title: 'Quick Export as PNG', keys: 'mod+s', run: () => PE.exportImage('png'), when: needsDoc },
    ]],
    ['Edit', [
      { id: 'undo', title: 'Undo', keys: 'mod+z', run: () => PE.history.undo(), when: () => PE.history.undoStack.length > 0 },
      { id: 'redo', title: 'Redo', keys: 'mod+shift+z', run: () => PE.history.redo(), when: () => PE.history.redoStack.length > 0 },
      '-',
      { id: 'copy', title: 'Copy', keys: 'mod+c', run: () => PE.copySelection(), when: needsDoc },
      { id: 'paste', title: 'Paste', keys: null, run: () => PE.pasteInternal(), when: () => !!PE.clipboard && needsDoc() },
      '-',
      { id: 'fill', title: 'Fill with Foreground', keys: 'alt+backspace', run: () => PE.ops.fillSelection(PE.state.fg), when: needsDoc },
      { id: 'fillBg', title: 'Fill with Background', keys: 'mod+backspace', run: () => PE.ops.fillSelection(PE.state.bg, 'Fill'), when: needsDoc },
      { id: 'clear', title: 'Clear', keys: 'backspace', run: () => PE.ops.clearSelection(), when: needsDoc },
      '-',
      { id: 'generativeFill', title: 'Generative Fill…', keys: 'mod+shift+g', run: () => PE.focusGenerative && PE.focusGenerative(), when: () => needsSelection() && PE.aiAvailable() && !PE.ai.busy },
      { id: 'generateImage', title: 'Generate Image…', keys: null, run: () => { PE.genOpen = true; PE.changed('gen'); setTimeout(() => PE.focusGenerative && PE.focusGenerative(), 30); }, when: () => PE.aiAvailable() && !PE.ai.busy },
    ]],
    ['Image', [
      { id: 'imageSize', title: 'Image Size…', keys: 'mod+alt+i', run: () => PE.openDialog('imageSize'), when: needsDoc },
      { id: 'canvasSize', title: 'Canvas Size…', keys: 'mod+alt+c', run: () => PE.openDialog('canvasSize'), when: needsDoc },
      { id: 'cropSelection', title: 'Crop to Selection', keys: null, run: () => PE.ops.crop(PE.doc.selection), when: needsSelection },
      '-',
      { id: 'rotateCW', title: 'Rotate 90° Clockwise', keys: null, run: () => PE.ops.transform('rotateCW'), when: needsDoc },
      { id: 'rotateCCW', title: 'Rotate 90° Counter-clockwise', keys: null, run: () => PE.ops.transform('rotateCCW'), when: needsDoc },
      { id: 'rotate180', title: 'Rotate 180°', keys: null, run: () => PE.ops.transform('rotate180'), when: needsDoc },
      { id: 'flipH', title: 'Flip Horizontal', keys: null, run: () => PE.ops.transform('flipH'), when: needsDoc },
      { id: 'flipV', title: 'Flip Vertical', keys: null, run: () => PE.ops.transform('flipV'), when: needsDoc },
      '-',
      { id: 'flatten', title: 'Flatten Image', keys: null, run: () => PE.ops.flatten(), when: () => needsDoc() && PE.doc.layers.length > 1 },
    ]],
    ['Layer', [
      { id: 'newLayer', title: 'New Layer', keys: 'mod+shift+n', run: () => PE.ops.addLayer(), when: needsDoc },
      { id: 'duplicateLayer', title: 'Duplicate Layer', keys: 'mod+j', run: () => PE.ops.duplicateLayer(), when: needsDoc },
      { id: 'deleteLayer', title: 'Delete Layer', keys: null, run: () => PE.ops.deleteLayer(), when: () => needsDoc() && PE.doc.layers.length > 1 },
      '-',
      { id: 'layerUp', title: 'Bring Forward', keys: 'mod+]', run: () => PE.ops.moveLayer(PE.doc.activeId, 1), when: needsDoc },
      { id: 'layerDown', title: 'Send Backward', keys: 'mod+[', run: () => PE.ops.moveLayer(PE.doc.activeId, -1), when: needsDoc },
      { id: 'mergeDown', title: 'Merge Down', keys: 'mod+e', run: () => PE.ops.mergeDown(), when: () => needsDoc() && PE.doc.layers[0].id !== PE.doc.activeId },
    ]],
    ['Select', [
      { id: 'selectAll', title: 'All', keys: 'mod+a', run: () => PE.ops.select({ x: 0, y: 0, w: PE.doc.width, h: PE.doc.height }), when: needsDoc },
      { id: 'deselect', title: 'Deselect', keys: 'mod+d', run: () => PE.ops.select(null), when: needsSelection },
    ]],
    ['Filter', Object.keys(PE.filters).map((kind) => ({
      id: 'filter-' + kind, title: PE.filters[kind].title + (PE.filters[kind].params.length ? '…' : ''), keys: null,
      run: () => (PE.filters[kind].params.length ? PE.openAdjustment(kind) : PE.applyFilter(kind, {})), when: needsDoc,
    }))],
    ['View', [
      { id: 'zoomIn', title: 'Zoom In', keys: 'mod+=', run: () => PE.view.zoomBy(1.25), when: needsDoc },
      { id: 'zoomOut', title: 'Zoom Out', keys: 'mod+-', run: () => PE.view.zoomBy(0.8), when: needsDoc },
      { id: 'fit', title: 'Fit on Screen', keys: 'mod+0', run: () => PE.view.fit(), when: needsDoc },
      { id: 'actual', title: 'Actual Size', keys: 'mod+1', run: () => PE.view.actualSize(), when: needsDoc },
    ]],
  ];

  PE.command = (id) => {
    for (const [, items] of PE.MENUS) for (const item of items) if (item.id === id) return item;
    return null;
  };

  PE.runCommand = (item) => {
    if (!item || (item.when && !item.when())) return false;
    PE.run(item.run);
    return true;
  };

  const SYMBOLS = { mod: '⌘', shift: '⇧', alt: '⌥', backspace: '⌫' };
  PE.shortcutLabel = (keys) => keys ? keys.split('+').map((k) => SYMBOLS[k] || k.toUpperCase()).join('') : '';
})();
