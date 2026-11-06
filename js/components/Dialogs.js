// Dialogs: New image, Image size, Canvas size, Export.
(function () {
  const PE = window.PE;
  const { html, useState, useEffect } = window.OrcUI;

  const PRESETS = [['1920 × 1080', 1920, 1080], ['1080 × 1080', 1080, 1080], ['1080 × 1920', 1080, 1920], ['1200 × 800', 1200, 800], ['A4 at 150 ppi', 1240, 1754]];

  function NumberField({ label, value, onInput }) {
    return html`<label class="field">${label}<input type="number" min="1" max=${PE.MAX_SIDE} value=${value} onInput=${(e) => onInput(e.currentTarget.value)}/><span class="unit">px</span></label>`;
  }

  function NewDialog() {
    const [w, setW] = useState(1920), [h, setH] = useState(1080), [bg, setBg] = useState('white'), [name, setName] = useState('Untitled');
    const submit = () => {
      PE.closeDialog();
      PE.run(() => PE.newDocument({ width: w, height: h, name, background: bg === 'white' ? '#ffffff' : bg === 'foreground' ? PE.state.fg : bg === 'background' ? PE.state.bg : 'transparent' }));
    };
    return html`<${PE.Dialog} title="New Image" submitLabel="Create" onClose=${PE.closeDialog} onSubmit=${submit}>
      <label class="field">Name<input value=${name} onInput=${(e) => setName(e.currentTarget.value)}/></label>
      <div class="presets">${PRESETS.map(([l, pw, ph]) => html`<button type="button" class=${'small' + (pw === Number(w) && ph === Number(h) ? ' on' : '')} onClick=${() => { setW(pw); setH(ph); }}>${l}</button>`)}</div>
      <div class="field-row"><${NumberField} label="Width" value=${w} onInput=${setW}/><${NumberField} label="Height" value=${h} onInput=${setH}/></div>
      <label class="field">Background
        <select value=${bg} onChange=${(e) => setBg(e.currentTarget.value)}>
          <option value="white">White</option><option value="transparent">Transparent</option>
          <option value="foreground">Foreground colour</option><option value="background">Background colour</option>
        </select></label>
    <//>`;
  }

  function SizeDialog({ canvasMode }) {
    const d = PE.doc;
    const [w, setW] = useState(d.width), [h, setH] = useState(d.height), [lock, setLock] = useState(!canvasMode);
    const ratio = d.width / d.height;
    const submit = () => {
      PE.closeDialog();
      PE.run(() => (canvasMode ? PE.ops.resizeCanvas(w, h) : PE.ops.resizeImage(w, h)));
    };
    return html`<${PE.Dialog} title=${canvasMode ? 'Canvas Size' : 'Image Size'} submitLabel=${canvasMode ? 'Resize Canvas' : 'Resize'} onClose=${PE.closeDialog} onSubmit=${submit}>
      <p class="hint">Now ${d.width} × ${d.height} px.${canvasMode ? ' The image stays centred; new space is transparent.' : ''}</p>
      <div class="field-row">
        <${NumberField} label="Width" value=${w} onInput=${(v) => { setW(v); if (lock) setH(Math.max(1, Math.round(v / ratio))); }}/>
        <${NumberField} label="Height" value=${h} onInput=${(v) => { setH(v); if (lock) setW(Math.max(1, Math.round(v * ratio))); }}/>
      </div>
      <label class="check"><input type="checkbox" checked=${lock} onChange=${(e) => setLock(e.currentTarget.checked)}/> Keep proportions</label>
    <//>`;
  }

  function ExportDialog() {
    const [format, setFormat] = useState('png'), [quality, setQuality] = useState(90), [size, setSize] = useState(null), [measured, setMeasured] = useState(90);
    useEffect(() => {
      let live = true;
      PE.exportBlob(format, measured / 100).then((b) => { if (live) setSize(b.size); }).catch(() => {});
      return () => { live = false; };
    }, [format, measured]);
    const submit = () => { PE.closeDialog(); PE.run(() => PE.exportImage(format, quality / 100)); };
    return html`<${PE.Dialog} title="Export As" submitLabel="Export…" onClose=${PE.closeDialog} onSubmit=${submit}>
      <label class="field">Format
        <select value=${format} onChange=${(e) => { setFormat(e.currentTarget.value); setSize(null); }}>
          <option value="png">PNG (lossless, transparency)</option><option value="jpeg">JPEG (photos, no transparency)</option><option value="webp">WebP (small, transparency)</option>
        </select></label>
      ${format !== 'png' ? html`<${PE.Slider} label="Quality" value=${quality} min=${1} max=${100} unit="%" onInput=${setQuality} onChange=${(v) => { setSize(null); setMeasured(v); }}/>` : null}
      <p class="hint">${PE.doc.width} × ${PE.doc.height} px${size ? ` · about ${size > 1048576 ? (size / 1048576).toFixed(1) + ' MB' : Math.round(size / 1024) + ' KB'}` : ''}. A Save panel asks where to put it.</p>
    <//>`;
  }

  PE.Dialogs = () => {
    PE.useEditor();
    const dlg = PE.dialog;
    if (!dlg) return null;
    if (dlg.type === 'new') return html`<${NewDialog}/>`;
    if (!PE.doc) return null;
    if (dlg.type === 'imageSize') return html`<${SizeDialog} canvasMode=${false}/>`;
    if (dlg.type === 'canvasSize') return html`<${SizeDialog} canvasMode=${true}/>`;
    if (dlg.type === 'export') return html`<${ExportDialog}/>`;
    return null;
  };
})();
