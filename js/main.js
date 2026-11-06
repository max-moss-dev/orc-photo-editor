// Keyboard shortcuts and mounting the app. Loaded last.
(function () {
  const PE = window.PE;
  const { html, render } = window.OrcUI;

  function keyName(e) {
    const parts = [];
    if (e.metaKey || e.ctrlKey) parts.push('mod');
    if (e.shiftKey) parts.push('shift');
    if (e.altKey) parts.push('alt');
    let key = e.key.toLowerCase();
    if (key === 'delete') key = 'backspace';
    if (key === '+') key = '=';
    if (e.code && /^Key[A-Z]$/.test(e.code)) key = e.code.slice(3).toLowerCase(); // ⌥ changes e.key on a Mac
    if (e.code === 'BracketLeft') key = '[';
    if (e.code === 'BracketRight') key = ']';
    parts.push(key);
    return parts.join('+');
  }

  const byKeys = new Map();
  for (const [, items] of PE.MENUS) for (const item of items) if (item && item.keys) byKeys.set(item.keys, item);

  window.addEventListener('keydown', (e) => {
    const t = e.target;
    if (t && (/^(input|textarea|select)$/i.test(t.tagName) || t.isContentEditable)) return;
    if (PE.dialog) return;
    const name = keyName(e);

    if (e.key === ' ' && !e.repeat) { PE.spaceHeld = true; PE.changed('state'); e.preventDefault(); return; }
    if (e.key === 'Escape') {
      if (PE.view.overlay && PE.view.overlay.type === 'crop') PE.cancelCrop();
      else if (PE.adjustment) { PE.adjustment = null; PE.preview = null; PE.changed('adjust'); }
      else if (PE.doc && PE.doc.selection) PE.ops.select(null);
      return;
    }
    if (e.key === 'Enter' && PE.state.tool === 'crop') { e.preventDefault(); PE.run(PE.applyCrop); return; }

    const command = byKeys.get(name);
    if (command) { e.preventDefault(); PE.runCommand(command); return; }

    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const tool = PE.TOOLS.find((x) => x.key.toLowerCase() === e.key.toLowerCase());
    if (tool) { PE.setState({ tool: tool.id }); return; }
    switch (e.key) {
      case 'x': case 'X': PE.setState({ fg: PE.state.bg, bg: PE.state.fg }); break;
      case 'd': case 'D': PE.setState({ fg: '#000000', bg: '#ffffff' }); break;
      case '[': PE.setState({ size: Math.max(1, Math.round(PE.state.size / 1.2)) }); break;
      case ']': PE.setState({ size: Math.min(500, Math.round(PE.state.size * 1.2) + 1) }); break;
      case 'ArrowLeft': case 'ArrowRight': case 'ArrowUp': case 'ArrowDown': {
        const layer = PE.activeLayer();
        if (PE.state.tool !== 'move' || !layer) return;
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        PE.ops.updateLayer(layer.id, { x: layer.x + dx, y: layer.y + dy }, e.repeat ? null : 'Nudge');
        break;
      }
      default: break;
    }
  });

  window.addEventListener('keyup', (e) => { if (e.key === ' ') { PE.spaceHeld = false; PE.changed('state'); } });
  window.addEventListener('blur', () => { if (PE.spaceHeld) { PE.spaceHeld = false; PE.changed('state'); } });
  // Keep the page from opening dropped files itself when they miss the canvas.
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('drop', (e) => e.preventDefault());

  render(html`<${PE.App}/>`, document.getElementById('app'));
})();
