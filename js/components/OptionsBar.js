// The options bar under the menus: the settings of the current tool.
(function () {
  const PE = window.PE;
  const { html } = window.OrcUI;

  const set = (key) => (value) => PE.setState({ [key]: value });

  function Segmented({ value, options, onChange }) {
    return html`<div class="segmented">${options.map(([v, label]) => html`
      <button type="button" key=${v} class=${value === v ? 'on' : ''} aria-pressed=${value === v} onClick=${() => onChange(v)}>${label}</button>`)}</div>`;
  }

  PE.OptionsBar = () => {
    PE.useEditor();
    const s = PE.state;
    const tool = PE.TOOLS.find((t) => t.id === s.tool);
    const crop = PE.view.overlay && PE.view.overlay.type === 'crop' ? PE.view.overlay : null;
    let options = null;
    switch (s.tool) {
      case 'brush':
      case 'eraser':
        options = html`
          <${PE.Slider} label="Size" value=${s.size} min=${1} max=${500} unit="px" onInput=${set('size')}/>
          <${PE.Slider} label="Hardness" value=${s.hardness} min=${0} max=${100} unit="%" onInput=${set('hardness')}/>
          <${PE.Slider} label="Opacity" value=${s.opacity} min=${1} max=${100} unit="%" onInput=${set('opacity')}/>
          <span class="hint">[ and ] change the size</span>`;
        break;
      case 'fill':
        options = html`
          <${PE.Slider} label="Tolerance" value=${s.tolerance} min=${0} max=${255} onInput=${set('tolerance')}/>
          <${PE.Slider} label="Opacity" value=${s.opacity} min=${1} max=${100} unit="%" onInput=${set('opacity')}/>
          <label class="check"><input type="checkbox" checked=${s.contiguous} onChange=${(e) => PE.setState({ contiguous: e.currentTarget.checked })}/> Contiguous</label>`;
        break;
      case 'gradient':
        options = html`
          <span class="gradient-sample" style=${{ background: `linear-gradient(90deg, ${s.fg}, ${s.bg})` }}></span>
          <${PE.Slider} label="Opacity" value=${s.opacity} min=${1} max=${100} unit="%" onInput=${set('opacity')}/>
          <span class="hint">Drag across the image: foreground to background</span>`;
        break;
      case 'shape':
        options = html`
          <${Segmented} value=${s.shape} options=${[['rect', 'Rectangle'], ['ellipse', 'Ellipse'], ['line', 'Line']]} onChange=${set('shape')}/>
          ${s.shape !== 'line' ? html`<${Segmented} value=${s.shapeMode} options=${[['fill', 'Fill'], ['stroke', 'Stroke']]} onChange=${set('shapeMode')}/>` : null}
          ${s.shape === 'line' || s.shapeMode === 'stroke' ? html`<${PE.Slider} label="Width" value=${s.strokeWidth} min=${1} max=${100} unit="px" onInput=${set('strokeWidth')}/>` : null}
          <span class="hint">Shift keeps it square; each shape gets its own layer</span>`;
        break;
      case 'text':
        options = html`
          <label class="field">Font
            <select value=${s.fontFamily} onChange=${(e) => PE.setState({ fontFamily: e.currentTarget.value })}>
              ${[['-apple-system, Helvetica, sans-serif', 'System'], ['Georgia, serif', 'Georgia'], ['"Helvetica Neue", Arial, sans-serif', 'Helvetica'], ['Menlo, monospace', 'Menlo'], ['"Avenir Next", sans-serif', 'Avenir Next'], ['Futura, sans-serif', 'Futura'], ['"Snell Roundhand", cursive', 'Snell Roundhand']].map(([v, l]) => html`<option value=${v}>${l}</option>`)}
            </select></label>
          <label class="field">Weight
            <select value=${s.fontWeight} onChange=${(e) => PE.setState({ fontWeight: e.currentTarget.value })}>
              ${[['300', 'Light'], ['400', 'Regular'], ['600', 'Semibold'], ['800', 'Heavy']].map(([v, l]) => html`<option value=${v}>${l}</option>`)}
            </select></label>
          <${PE.Slider} label="Size" value=${s.fontSize} min=${6} max=${400} unit="px" onInput=${set('fontSize')}/>
          <span class="hint">Click the image to type</span>`;
        break;
      case 'crop':
        options = crop ? html`
          <span class="hint">${Math.round(Math.abs(crop.w))} × ${Math.round(Math.abs(crop.h))} px</span>
          <button type="button" class="primary small" onClick=${() => PE.run(PE.applyCrop)}>Crop (↩)</button>
          <button type="button" class="small" onClick=${PE.cancelCrop}>Cancel (Esc)</button>` : html`<span class="hint">Drag over the image to choose the area to keep</span>`;
        break;
      case 'marquee':
        options = html`<span class="hint">${PE.doc && PE.doc.selection ? `${PE.doc.selection.w} × ${PE.doc.selection.h} px at ${PE.doc.selection.x}, ${PE.doc.selection.y} · ⌘D deselects${PE.aiAvailable() ? ' · ⇧⌘G generative fill' : ''}` : 'Drag to select; painting, fills, filters and generative fill work inside the selection'}</span>`;
        break;
      case 'move':
        options = html`<span class="hint">Drag to move the selected layer; arrow keys nudge it (Shift: 10 px)</span>`;
        break;
      case 'eyedropper':
        options = html`<span class="hint">Click to pick the foreground colour; Option-click picks the background</span>`;
        break;
      case 'zoom':
        options = html`
          <button type="button" class="small" onClick=${() => PE.view.fit()}>Fit</button>
          <button type="button" class="small" onClick=${() => PE.view.actualSize()}>100%</button>
          <span class="hint">Click to zoom in, Option-click to zoom out; pinch or ⌘-scroll anywhere</span>`;
        break;
      case 'hand':
        options = html`<span class="hint">Drag to pan; hold Space with any tool to pan</span>`;
        break;
      default: break;
    }
    return html`<div class="options"><strong class="tool-name">${tool ? tool.title : ''}</strong>${options}</div>`;
  };
})();
