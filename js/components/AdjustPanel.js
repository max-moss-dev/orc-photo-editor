// The Adjustments panel: pick an adjustment, move its sliders with a live preview, then apply or cancel.
(function () {
  const PE = window.PE;
  const { html } = window.OrcUI;

  let pending = false;
  /// Recomputes the preview of the open adjustment on the active layer, at most once a frame.
  PE.adjustPreview = () => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      const a = PE.adjustment, layer = PE.activeLayer();
      if (!a || !layer) { PE.preview = null; return; }
      PE.preview = { layerId: layer.id, canvas: PE.filteredCanvas(layer, a.kind, a.params) };
      PE.pixelsMoved();
    });
  };

  const close = () => { PE.adjustment = null; PE.preview = null; PE.changed('adjust'); };
  const apply = () => {
    const a = PE.adjustment;
    if (!a) return;
    PE.run(() => PE.applyFilter(a.kind, a.params));
    close();
  };

  PE.AdjustPanel = () => {
    PE.useEditor();
    const a = PE.adjustment;
    const quick = ['brightnessContrast', 'hueSaturation', 'exposure', 'colorBalance', 'blur', 'sharpen'];
    return html`
      <section class="panel adjust-panel">
        <h3>Adjustments</h3>
        ${a ? html`
          <div class="adjust-body">
            <div class="adjust-title">${PE.filters[a.kind].title}${PE.doc && PE.doc.selection ? html` <span class="hint">· selection</span>` : null}</div>
            ${PE.filters[a.kind].params.map((p) => html`
              <${PE.Slider} key=${p.id} label=${p.label} value=${a.params[p.id]} min=${p.min} max=${p.max}
                onInput=${(v) => { a.params[p.id] = v; PE.adjustPreview(); PE.changed('adjust'); }}/>`)}
            <div class="row-buttons">
              <button type="button" class="small" onClick=${close}>Cancel</button>
              <button type="button" class="small" onClick=${() => { a.params = PE.filterParams(a.kind); PE.adjustPreview(); PE.changed('adjust'); }}>Reset</button>
              <button type="button" class="primary small" onClick=${apply}>Apply</button>
            </div>
          </div>` : html`
          <div class="adjust-grid">
            ${quick.map((kind) => html`<button type="button" key=${kind} class="small" disabled=${!PE.doc} onClick=${() => PE.openAdjustment(kind)}>${PE.filters[kind].title}</button>`)}
            ${['blackWhite', 'invert'].map((kind) => html`<button type="button" key=${kind} class="small" disabled=${!PE.doc} onClick=${() => PE.run(() => PE.applyFilter(kind, {}))}>${PE.filters[kind].title}</button>`)}
          </div>
          <p class="hint pad">More in the Filter menu. Adjustments change the selected layer, inside the selection when there is one.</p>`}
      </section>`;
  };
})();
