// The canvas area: pointer and wheel input, dropping files, the inline text box, and the start screen.
(function () {
  const PE = window.PE;
  const { html, useEffect, useRef, useState } = window.OrcUI;

  const CURSORS = { move: 'move', hand: 'grab', marquee: 'crosshair', crop: 'crosshair', eyedropper: 'crosshair', brush: 'crosshair', eraser: 'crosshair', fill: 'crosshair', gradient: 'crosshair', shape: 'crosshair', text: 'crosshair', zoom: 'crosshair' };

  let committed = null;

  function TextBox() {
    PE.useEditor();
    const ref = useRef(null);
    const t = PE.textEditor.state;
    useEffect(() => { if (t && ref.current) ref.current.focus(); }, [t && t.id]);
    if (!t) return null;
    const s = PE.state;
    const size = Math.max(10, s.fontSize * PE.view.zoom);
    const commit = () => {
      if (committed === t.id) return;
      committed = t.id;
      const text = ref.current ? ref.current.value : '';
      PE.textEditor.close();
      if (text.trim()) PE.run(() => PE.addText({ text, x: t.at.x, y: t.at.y }));
    };
    return html`<textarea ref=${ref} class="text-box" rows="1" placeholder="Type, then ↩"
      style=${{ left: t.screen.x + 'px', top: t.screen.y + 'px', font: `${s.fontWeight} ${size}px ${s.fontFamily}`, color: s.fg }}
      onKeyDown=${(e) => {
        e.stopPropagation();
        if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); commit(); }
        if (e.key === 'Escape') { e.preventDefault(); PE.textEditor.close(); }
      }}
      onInput=${(e) => { e.currentTarget.style.height = 'auto'; e.currentTarget.style.height = e.currentTarget.scrollHeight + 'px'; }}
      onBlur=${commit}></textarea>`;
  }

  PE.textEditor = {
    state: null,
    open(at, screen) { this.state = { id: Date.now(), at, screen }; PE.changed('text'); },
    close() { this.state = null; PE.changed('text'); },
  };

  function Welcome() {
    return html`
      <div class="welcome">
        <h1>Photo Editor</h1>
        <p>Open a photo or drop images here. Layers, brushes, selections, adjustments and filters, all on this Mac.</p>
        <div class="welcome-actions">
          <button type="button" class="primary" onClick=${() => PE.chooseFiles('open')}>Open Image…</button>
          <button type="button" onClick=${() => PE.openDialog('new')}>New Image…</button>
          ${PE.aiAvailable() ? html`<button type="button" onClick=${() => { PE.genOpen = true; PE.newDocument({ width: 1536, height: 1024 }); setTimeout(() => PE.focusGenerative && PE.focusGenerative(), 30); }}>✦ Generate…</button>` : null}
        </div>
        <p class="hint">⌘O open · ⌘N new · ⌘V pastes an image from the clipboard</p>
      </div>`;
  }

  PE.Viewport = () => {
    PE.useEditor();
    const host = useRef(null);
    const canvas = useRef(null);
    const [dropping, setDropping] = useState(false);
    const [grabbing, setGrabbing] = useState(false);

    useEffect(() => { PE.view.attach(host.current, canvas.current); }, []);

    useEffect(() => {
      const el = canvas.current;
      const wheel = (e) => {
        if (!PE.doc) return;
        e.preventDefault();
        const p = PE.view.local(e);
        if (e.ctrlKey || e.metaKey) PE.view.zoomBy(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.002)), p);
        else { PE.view.panX -= e.deltaX; PE.view.panY -= e.deltaY; PE.needsRender = true; }
      };
      el.addEventListener('wheel', wheel, { passive: false });
      return () => el.removeEventListener('wheel', wheel);
    }, []);

    const tool = PE.spaceHeld ? 'hand' : PE.state.tool;
    const cursor = tool === 'hand' && grabbing ? 'grabbing' : CURSORS[tool] || 'default';

    return html`
      <section class=${'viewport' + (dropping ? ' dropping' : '')} ref=${host}
        onDragOver=${(e) => { if (Array.from(e.dataTransfer.types || []).includes('Files')) { e.preventDefault(); setDropping(true); } }}
        onDragLeave=${(e) => { if (e.target === host.current || !host.current.contains(e.relatedTarget)) setDropping(false); }}
        onDrop=${(e) => { e.preventDefault(); setDropping(false); PE.placeFiles(e.dataTransfer.files); }}>
        <canvas ref=${canvas} class="stage" data-cursor=${cursor} style=${{ cursor }}
          onPointerDown=${(e) => {
            if (e.button === 2) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            if (tool === 'hand') setGrabbing(true);
            PE.tool.down(e, PE.view.local(e));
          }}
          onPointerMove=${(e) => PE.tool.move(e, PE.view.local(e))}
          onPointerUp=${() => { setGrabbing(false); PE.tool.up(); }}
          onPointerCancel=${() => { setGrabbing(false); PE.tool.up(); }}
          onPointerLeave=${() => { if (!PE.tool.dragging()) PE.tool.leave(); }}
          onDblClick=${() => { if (PE.state.tool === 'crop') PE.run(PE.applyCrop); if (PE.state.tool === 'hand') PE.view.fit(); if (PE.state.tool === 'zoom') PE.view.actualSize(); }}></canvas>
        <${TextBox}/>
        <${PE.GenerativeBar}/>
        ${PE.doc ? null : html`<${Welcome}/>`}
        ${dropping ? html`<div class="drop-hint">${PE.doc ? 'Drop to add as layers' : 'Drop to open'}</div>` : null}
      </section>`;
  };
})();
