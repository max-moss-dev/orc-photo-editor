// The tool palette on the left and the foreground and background colours under it.
(function () {
  const PE = window.PE;
  const { html } = window.OrcUI;

  PE.Toolbar = () => {
    PE.useEditor();
    const s = PE.state;
    return html`
      <aside class="toolbar" aria-label="Tools">
        ${PE.TOOLS.map((tool) => html`
          <button type="button" key=${tool.id} class=${'tool' + (s.tool === tool.id ? ' active' : '')}
            title=${`${tool.title} (${tool.key})`} aria-pressed=${s.tool === tool.id}
            onClick=${() => PE.setState({ tool: tool.id })}><${PE.Icon} name=${tool.id} size=${20}/></button>`)}
        <div class="colors">
          <label class="swatch fg" title="Foreground colour" style=${{ background: s.fg }}>
            <input type="color" value=${s.fg} onInput=${(e) => PE.setState({ fg: e.currentTarget.value })}/>
          </label>
          <label class="swatch bg" title="Background colour" style=${{ background: s.bg }}>
            <input type="color" value=${s.bg} onInput=${(e) => PE.setState({ bg: e.currentTarget.value })}/>
          </label>
          <button type="button" class="swap" title="Swap colours (X)" onClick=${() => PE.setState({ fg: s.bg, bg: s.fg })}><${PE.Icon} name="swap" size=${12}/></button>
          <button type="button" class="reset" title="Black and white (D)" onClick=${() => PE.setState({ fg: '#000000', bg: '#ffffff' })}></button>
        </div>
      </aside>`;
  };
})();
