// The floating bar over the canvas: generative fill for the selection, or generate an image; progress while it runs.
(function () {
  const PE = window.PE;
  const { html, useState, useRef, useEffect } = window.OrcUI;

  PE.GenerativeBar = () => {
    PE.useEditor();
    const [prompt, setPrompt] = useState('');
    const input = useRef(null);
    useEffect(() => { PE.focusGenerative = () => { if (input.current) input.current.focus(); }; }, []);
    if (!PE.aiAvailable()) return null;

    if (PE.ai.busy) {
      const seconds = Math.round((Date.now() - PE.ai.started) / 1000);
      return html`<div class="gen-bar busy" role="status"><span class="spinner"></span><span>${PE.ai.label}…</span><span class="hint">${seconds} s · usually 20–90 s</span></div>`;
    }
    if (!PE.doc || !PE.genOpen && !PE.doc.selection) return null;

    const selection = PE.doc.selection;
    const go = () => {
      const text = prompt.trim();
      if (!selection && !text) { PE.notify('Describe the image to generate.'); return; }
      PE.genOpen = false;
      PE.run(() => (selection ? PE.generativeFill(text) : PE.generateImage(text)).then(() => setPrompt('')));
    };
    return html`
      <form class="gen-bar" onSubmit=${(e) => { e.preventDefault(); go(); }} onPointerDown=${(e) => e.stopPropagation()}>
        <span class="gen-label">✦ ${selection ? 'Generative Fill' : 'Generate Image'}</span>
        <input ref=${input} value=${prompt} placeholder=${selection ? 'Describe what to add, or leave empty to remove' : 'Describe the image'}
          onInput=${(e) => setPrompt(e.currentTarget.value)}
          onKeyDown=${(e) => { e.stopPropagation(); if (e.key === 'Escape') { PE.genOpen = false; e.currentTarget.blur(); PE.changed('gen'); } }}/>
        <button type="submit" class="primary small">Generate</button>
        ${!selection ? html`<button type="button" class="small" onClick=${() => { PE.genOpen = false; PE.changed('gen'); }}>Close</button>` : null}
      </form>`;
  };
})();
