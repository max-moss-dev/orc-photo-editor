// The menu bar: File, Edit, Image, Layer, Select, Filter, View, plus undo and redo buttons and the document name.
(function () {
  const PE = window.PE;
  const { html, useState, useEffect, useRef } = window.OrcUI;

  PE.MenuBar = () => {
    PE.useEditor();
    const [open, setOpen] = useState(null);
    const bar = useRef(null);

    useEffect(() => {
      if (open === null) return undefined;
      const close = (e) => { if (bar.current && !bar.current.contains(e.target)) setOpen(null); };
      const key = (e) => { if (e.key === 'Escape') setOpen(null); };
      window.addEventListener('pointerdown', close, true);
      window.addEventListener('keydown', key);
      return () => { window.removeEventListener('pointerdown', close, true); window.removeEventListener('keydown', key); };
    }, [open]);

    const choose = (item) => { setOpen(null); PE.runCommand(item); };

    return html`
      <nav class="menubar" ref=${bar}>
        ${PE.MENUS.map(([name, items], index) => html`
          <div class="menu" key=${name}>
            <button type="button" class=${'menu-title' + (open === index ? ' open' : '')}
              onPointerDown=${(e) => { e.preventDefault(); setOpen(open === index ? null : index); }}
              onPointerEnter=${() => { if (open !== null) setOpen(index); }}>${name}</button>
            ${open === index ? html`
              <div class="menu-list" role="menu">
                ${items.map((item, i) => item === '-' ? html`<div class="menu-sep" key=${'s' + i}></div>` : html`
                  <button type="button" role="menuitem" key=${item.id} class="menu-item" disabled=${item.when && !item.when()} onClick=${() => choose(item)}>
                    <span>${item.title}</span><span class="menu-keys">${PE.shortcutLabel(item.keys)}</span>
                  </button>`)}
              </div>` : null}
          </div>`)}
        <div class="menubar-spacer"></div>
        ${PE.doc ? html`<span class="doc-name">${PE.doc.name} · ${PE.doc.width} × ${PE.doc.height} · ${Math.round(PE.view.zoom * 100)}%</span>` : null}
        <button type="button" class="icon-button" title="Undo (⌘Z)" disabled=${!PE.history.undoStack.length} onClick=${() => PE.history.undo()}><${PE.Icon} name="undo"/></button>
        <button type="button" class="icon-button" title="Redo (⇧⌘Z)" disabled=${!PE.history.redoStack.length} onClick=${() => PE.history.redo()}><${PE.Icon} name="redo"/></button>
      </nav>`;
  };
})();
