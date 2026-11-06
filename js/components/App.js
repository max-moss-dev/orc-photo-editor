// The window layout: menu bar, options bar, tools, canvas, panels and the status line.
(function () {
  const PE = window.PE;
  const { html, useState, useEffect } = window.OrcUI;

  function StatusBar() {
    PE.useEditor();
    const [, setTick] = useState(0);
    useEffect(() => PE.onPointer(() => setTick((t) => t + 1)), []);
    const p = PE.view.pointer;
    const c = p && PE.doc ? PE.colorAt(p.x, p.y) : null;
    return html`
      <footer class="statusbar">
        <span>${p && PE.doc ? `${Math.floor(p.x)}, ${Math.floor(p.y)}` : ''}</span>
        ${c ? html`<span class="status-color"><i style=${{ background: `rgba(${c.r},${c.g},${c.b},${c.a / 255})` }}></i>${PE.hex(c)}${c.a < 255 ? ` · ${Math.round((c.a / 255) * 100)}%` : ''}</span>` : null}
        <span class="status-message" aria-live="polite">${PE.message || ''}</span>
      </footer>`;
  }

  PE.App = () => html`
    <div class="app">
      <${PE.MenuBar}/>
      <${PE.OptionsBar}/>
      <div class="workspace">
        <${PE.Toolbar}/>
        <${PE.Viewport}/>
        <div class="sidebar">
          <${PE.AdjustPanel}/>
          <${PE.LayersPanel}/>
          <${PE.HistoryPanel}/>
        </div>
      </div>
      <${StatusBar}/>
      <${PE.Dialogs}/>
    </div>`;
})();
