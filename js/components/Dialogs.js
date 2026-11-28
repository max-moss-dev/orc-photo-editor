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

  const PAGE = 24;
  const MAX_THUMB_BYTES = 8 * 1048576;

  /// Pick an image from the shared media library. Thumbnails load one at a time, as the content comes as a data URL.
  function LibraryDialog({ mode }) {
    const [items, setItems] = useState(null), [total, setTotal] = useState(0), [query, setQuery] = useState(''), [thumbs, setThumbs] = useState({}), [error, setError] = useState('');
    const load = (offset, q) => window.orc.media.list({ kind: 'image', query: q, limit: PAGE, offset })
      .then((r) => { setItems((cur) => (offset ? (cur || []).concat(r.items) : r.items)); setTotal(r.total); })
      .catch((e) => setError(e.message || String(e)));
    useEffect(() => { const t = setTimeout(() => load(0, query), 200); return () => clearTimeout(t); }, [query]);
    useEffect(() => {
      let live = true;
      (async () => {
        for (const item of items || []) {
          if (!live) return;
          if (thumbs[item.id] !== undefined) continue;
          let url = null;
          if (item.bytes <= MAX_THUMB_BYTES) { try { url = (await window.orc.media.get(item.id)).dataURL; } catch (e) { url = null; } }
          if (live) setThumbs((cur) => ({ ...cur, [item.id]: url }));
        }
      })();
      return () => { live = false; };
    }, [items]);
    const pick = (item) => { PE.closeDialog(); PE.run(() => PE.openFromLibrary(item.id, mode)); };
    return html`<${PE.Dialog} title=${mode === 'place' ? 'Place from Library' : 'Open from Library'} submitLabel="Close" onClose=${PE.closeDialog} onSubmit=${PE.closeDialog}>
      <input type="search" placeholder="Search by name or tag" value=${query} onInput=${(e) => setQuery(e.currentTarget.value)}/>
      ${error ? html`<p class="hint">${error}</p>` : null}
      ${items && !items.length && !error ? html`<p class="hint">No images in the library yet. Use File → Save to Library.</p>` : null}
      <div class="library-grid">
        ${(items || []).map((item) => html`<button type="button" class="library-item" title=${item.name} onClick=${() => pick(item)}>
          ${thumbs[item.id] ? html`<img src=${thumbs[item.id]} alt=${item.name}/>` : html`<span class="library-wait">${thumbs[item.id] === null ? 'No preview' : '…'}</span>`}
          <span class="library-name">${item.name}</span>
        </button>`)}
      </div>
      ${items && items.length < total ? html`<button type="button" onClick=${() => load(items.length, query)}>Show more (${total - items.length})</button>` : null}
    <//>`;
  }

  PE.Dialogs = () => {
    PE.useEditor();
    const dlg = PE.dialog;
    if (!dlg) return null;
    if (dlg.type === 'new') return html`<${NewDialog}/>`;
    if (dlg.type === 'library' && PE.libraryAvailable()) return html`<${LibraryDialog} mode=${dlg.mode}/>`;
    if (!PE.doc) return null;
    if (dlg.type === 'imageSize') return html`<${SizeDialog} canvasMode=${false}/>`;
    if (dlg.type === 'canvasSize') return html`<${SizeDialog} canvasMode=${true}/>`;
    if (dlg.type === 'export') return html`<${ExportDialog}/>`;
    return null;
  };
})();
