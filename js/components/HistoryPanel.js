// The History panel: every step since the image was opened; click one to go back (or forward) to it.
(function () {
  const PE = window.PE;
  const { html, useEffect, useRef } = window.OrcUI;

  PE.HistoryPanel = () => {
    PE.useEditor();
    const list = useRef(null);
    const h = PE.history;
    const done = h.undoStack.map((s) => s.label);
    const undone = h.redoStack.map((s) => s.label).reverse();
    useEffect(() => { const el = list.current && list.current.querySelector('.current'); if (el) el.scrollIntoView({ block: 'nearest' }); });
    if (!PE.doc) return null;
    return html`
      <section class="panel history-panel">
        <h3>History</h3>
        <ol class="history-list" ref=${list}>
          <li class=${done.length === 0 ? 'current' : ''} onClick=${() => h.goTo(0)}>Open</li>
          ${done.map((label, i) => html`<li key=${'d' + i} class=${i === done.length - 1 ? 'current' : ''} onClick=${() => h.goTo(i + 1)}>${label}</li>`)}
          ${undone.map((label, i) => html`<li key=${'u' + i} class="undone" onClick=${() => h.goTo(done.length + i + 1)}>${label}</li>`)}
        </ol>
      </section>`;
  };
})();
