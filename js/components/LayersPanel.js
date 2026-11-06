// The Layers panel: blend mode and opacity of the selected layer, the stack (top first) and the layer buttons.
(function () {
  const PE = window.PE;
  const { html, useEffect, useRef, useState } = window.OrcUI;

  function Thumb({ layer }) {
    const ref = useRef(null);
    useEffect(() => {
      const c = ref.current;
      if (!c) return;
      const ctx = c.getContext('2d');
      const s = Math.min(c.width / layer.canvas.width, c.height / layer.canvas.height);
      ctx.clearRect(0, 0, c.width, c.height);
      ctx.drawImage(layer.canvas, (c.width - layer.canvas.width * s) / 2, (c.height - layer.canvas.height * s) / 2, layer.canvas.width * s, layer.canvas.height * s);
    });
    return html`<canvas ref=${ref} class="thumb" width="48" height="36"></canvas>`;
  }

  function LayerRow({ layer, active }) {
    const [editing, setEditing] = useState(false);
    return html`
      <li class=${'layer' + (active ? ' active' : '')} onClick=${() => PE.run(() => PE.ops.setActive(layer.id))}>
        <button type="button" class="icon-button eye" title=${layer.visible ? 'Hide layer' : 'Show layer'} aria-pressed=${layer.visible}
          onClick=${(e) => { e.stopPropagation(); PE.run(() => PE.ops.updateLayer(layer.id, { visible: !layer.visible }, layer.visible ? 'Hide Layer' : 'Show Layer')); }}>
          <${PE.Icon} name=${layer.visible ? 'eye' : 'eyeOff'} size=${15}/>
        </button>
        <${Thumb} layer=${layer}/>
        ${editing ? html`<input class="layer-name-input" value=${layer.name} ref=${(el) => el && el.focus()}
            onKeyDown=${(e) => { e.stopPropagation(); if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') setEditing(false); }}
            onBlur=${(e) => { const name = e.currentTarget.value.trim(); setEditing(false); if (name && name !== layer.name) PE.run(() => PE.ops.updateLayer(layer.id, { name }, 'Rename Layer')); }}/>`
          : html`<span class="layer-name" title="Double-click to rename" onDblClick=${(e) => { e.stopPropagation(); setEditing(true); }}>${layer.name}</span>`}
        ${layer.opacity < 1 ? html`<span class="layer-meta">${Math.round(layer.opacity * 100)}%</span>` : null}
      </li>`;
  }

  PE.LayersPanel = () => {
    PE.useEditor();
    const opacityStart = useRef(false);
    const d = PE.doc;
    if (!d) return html`<section class="panel"><h3>Layers</h3><p class="hint pad">No image open.</p></section>`;
    const active = PE.activeLayer();
    return html`
      <section class="panel layers-panel">
        <h3>Layers</h3>
        ${active ? html`
          <div class="layer-props">
            <select value=${active.blend} title="Blend mode" onChange=${(e) => PE.run(() => PE.ops.updateLayer(active.id, { blend: e.currentTarget.value }, 'Blend Mode'))}>
              ${PE.BLENDS.map(([v, l]) => html`<option value=${v}>${l}</option>`)}
            </select>
            <label class="opacity">Opacity
              <input type="range" min="0" max="100" value=${Math.round(active.opacity * 100)}
                onPointerDown=${() => { opacityStart.current = true; }}
                onInput=${(e) => {
                  PE.ops.updateLayer(active.id, { opacity: Number(e.currentTarget.value) / 100 }, opacityStart.current ? 'Opacity' : null);
                  opacityStart.current = false;
                }}/>
              <span>${Math.round(active.opacity * 100)}%</span>
            </label>
          </div>` : null}
        <ul class="layer-list">
          ${d.layers.slice().reverse().map((layer) => html`<${LayerRow} key=${layer.id} layer=${layer} active=${layer.id === d.activeId}/>`)}
        </ul>
        <div class="panel-buttons">
          <button type="button" class="icon-button" title="New layer (⇧⌘N)" onClick=${() => PE.runCommand(PE.command('newLayer'))}><${PE.Icon} name="plus" size=${16}/></button>
          <button type="button" class="icon-button" title="Duplicate layer (⌘J)" onClick=${() => PE.runCommand(PE.command('duplicateLayer'))}><${PE.Icon} name="copy" size=${16}/></button>
          <button type="button" class="icon-button" title="Bring forward (⌘])" onClick=${() => PE.runCommand(PE.command('layerUp'))}><${PE.Icon} name="up" size=${16}/></button>
          <button type="button" class="icon-button" title="Send backward (⌘[)" onClick=${() => PE.runCommand(PE.command('layerDown'))}><${PE.Icon} name="down" size=${16}/></button>
          <button type="button" class="icon-button" title="Merge down (⌘E)" onClick=${() => PE.runCommand(PE.command('mergeDown'))}><${PE.Icon} name="merge" size=${16}/></button>
          <button type="button" class="icon-button" title="Delete layer" disabled=${d.layers.length < 2} onClick=${() => PE.runCommand(PE.command('deleteLayer'))}><${PE.Icon} name="trash" size=${16}/></button>
        </div>
      </section>`;
  };
})();
