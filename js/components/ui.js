// Shared UI pieces: the hook that re-renders on document changes, icons, sliders and the dialog frame.
window.PE = window.PE || {};
(function () {
  const PE = window.PE;
  const { html, useState, useEffect } = window.OrcUI;

  /// Re-renders the component whenever the document or the settings change.
  PE.useEditor = () => {
    const [, setVersion] = useState(0);
    useEffect(() => PE.on(() => setVersion(PE.version)), []);
    return PE;
  };

  const paths = {
    move: 'M12 2v20M2 12h20M12 2 9 5M12 2l3 3M12 22l-3-3M12 22l3-3M2 12l3-3M2 12l3 3M22 12l-3-3M22 12l-3 3',
    marquee: 'M4 4h3M10 4h4M17 4h3v3M20 10v4M20 17v3h-3M14 20h-4M7 20H4v-3M4 14v-4M4 7V4',
    crop: 'M6 2v16h16M2 6h16v16',
    eyedropper: 'M14.5 4.5l5 5M16 3l5 5-2.5 2.5-5-5zM13.5 6.5 5 15v4h4l8.5-8.5',
    brush: 'M18.5 2.5l3 3-9.5 9.5-3-3zM9 12c-2.8 0-4.5 2-4.5 4.5 0 2-1 3-2.5 4 4.5.5 9-1 9.5-5.5',
    eraser: 'M4 16.5 13.5 7l6 6L13 19.5H7zM9 11.5l6 6M8 21h13',
    fill: 'M4.5 11 12 3.5l7.5 7.5L12 18.5zM4.5 11h15M20 15s2 2.8 2 4a2 2 0 0 1-4 0c0-1.2 2-4 2-4',
    gradient: 'M4 4h16v16H4zM9 4v16M14 4v16',
    shape: 'M3 3h10v10H3zM21 16a5 5 0 1 1-10 0 5 5 0 0 1 10 0z',
    text: 'M5 5h14M12 5v15M9 20h6',
    hand: 'M8 13V5.5a1.5 1.5 0 0 1 3 0V12M11 11V4a1.5 1.5 0 0 1 3 0v7M14 11V5.5a1.5 1.5 0 0 1 3 0V12M17 12V9a1.5 1.5 0 0 1 3 0v5.5c0 4-3 7-7 7h-1.2c-2.6 0-4-1-5.6-3.6L3.5 14a1.5 1.5 0 0 1 2.4-1.8L8 15',
    zoom: 'M16 10a6 6 0 1 1-12 0 6 6 0 0 1 12 0zM14.5 14.5 21 21M10 7v6M7 10h6',
    eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
    eyeOff: 'M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3 3.9M6.3 6.3C3.6 8.1 2 12 2 12s3.5 7 10 7c1.9 0 3.5-.6 4.9-1.4M9.9 9.9a3 3 0 0 0 4.2 4.2',
    plus: 'M12 5v14M5 12h14',
    trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6',
    copy: 'M8 8h12v12H8zM4 16V4h12',
    up: 'M12 19V5M6 11l6-6 6 6',
    down: 'M12 5v14M6 13l6 6 6-6',
    merge: 'M7 4v6l5 5 5-5V4M12 15v5',
    swap: 'M7 17 3 13l4-4M3 13h12M17 7l4 4-4 4M21 11H9',
    undo: 'M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3',
    redo: 'M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3',
  };

  PE.Icon = ({ name, size = 18 }) => html`<svg class="icon" width=${size} height=${size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d=${paths[name] || ''}/></svg>`;

  /// A labelled slider with its number, for tool options and adjustments.
  PE.Slider = ({ label, value, min, max, step = 1, unit = '', onInput, onChange }) => html`
    <label class="slider">
      <span class="slider-label">${label}</span>
      <input type="range" min=${min} max=${max} step=${step} value=${value}
        onInput=${(e) => onInput(Number(e.currentTarget.value))}
        onChange=${(e) => onChange && onChange(Number(e.currentTarget.value))}/>
      <span class="slider-value">${value}${unit}</span>
    </label>`;

  /// A modal dialog. `onClose` runs on Escape, the backdrop or Cancel.
  PE.Dialog = ({ title, children, onClose, onSubmit, submitLabel = 'OK' }) => {
    useEffect(() => {
      const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
      window.addEventListener('keydown', key, true);
      return () => window.removeEventListener('keydown', key, true);
    }, [onClose]);
    return html`
      <div class="backdrop" onPointerDown=${(e) => { if (e.target === e.currentTarget) onClose(); }}>
        <form class="dialog" role="dialog" aria-label=${title} onSubmit=${(e) => { e.preventDefault(); onSubmit(); }}>
          <h2>${title}</h2>
          <div class="dialog-body">${children}</div>
          <div class="dialog-actions">
            <button type="button" onClick=${onClose}>Cancel</button>
            <button type="submit" class="primary">${submitLabel}</button>
          </div>
        </form>
      </div>`;
  };

  PE.run = (fn) => { try { const r = fn(); if (r && r.catch) r.catch((e) => PE.notify(e.message || String(e))); } catch (e) { PE.notify(e.message || String(e)); } };
})();
