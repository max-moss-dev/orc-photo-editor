// Generative fill and image generation through Orc (window.orc.ai.generateImage). Results land on new layers.
(function () {
  const PE = window.PE;
  PE.ai = { busy: false, started: 0, label: '' };

  PE.aiAvailable = () => !!(window.orc && window.orc.ai && window.orc.ai.generateImage);

  function crop(source, box) {
    const c = PE.makeCanvas(box.w, box.h);
    c.getContext('2d').drawImage(source, box.x, box.y, box.w, box.h, 0, 0, box.w, box.h);
    return c;
  }

  /// A mask of the rectangle with soft edges `feather` pixels wide, on a canvas of the box size.
  function featheredMask(w, h, rect, feather) {
    const c = PE.makeCanvas(w, h);
    const ctx = c.getContext('2d');
    if (feather < 1) { ctx.fillRect(rect.x, rect.y, rect.w, rect.h); return c; }
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = `rgba(0,0,0,${1 / feather})`;
    for (let i = 0; i < feather; i++) {
      const inset = i - feather / 2;
      ctx.fillRect(rect.x + inset, rect.y + inset, rect.w - inset * 2, rect.h - inset * 2);
    }
    // The additive steps can stop just short of full opacity; the inside is always solid.
    ctx.fillStyle = '#000';
    ctx.fillRect(rect.x + feather / 2, rect.y + feather / 2, rect.w - feather, rect.h - feather);
    return c;
  }

  async function run(label, request) {
    if (!PE.aiAvailable()) throw new Error('Generative features need Orc with the imageGeneration permission.');
    if (PE.ai.busy) throw new Error('A generation is already running.');
    PE.ai = { busy: true, started: Date.now(), label };
    PE.changed('ai');
    const tick = setInterval(() => PE.changed('ai'), 1000);
    try {
      const result = await window.orc.ai.generateImage(request);
      const blob = await fetch(result.dataURL).then((r) => r.blob());
      return await PE.decodeImage(new File([blob], 'generated.png', { type: blob.type || 'image/png' }));
    } finally {
      clearInterval(tick);
      PE.ai = { busy: false, started: 0, label: '' };
      PE.changed('ai');
    }
  }

  /// Fills the selection with what `prompt` describes (or with the surroundings when it is empty), on a new layer.
  /// `rect` overrides the selection (image pixels).
  PE.generativeFill = async (prompt = '', rect) => {
    const d = PE.doc;
    if (!d) throw new Error('No image is open.');
    const sel = rect ? { x: Math.round(rect.x), y: Math.round(rect.y), w: Math.round(rect.w), h: Math.round(rect.h) } : d.selection;
    if (!sel || sel.w < 2 || sel.h < 2) return PE.generateImage(prompt);
    prompt = String(prompt || '').trim();

    // Send the selection with context around it, so the model can match light, perspective and texture.
    const pad = Math.round(Math.max(64, Math.max(sel.w, sel.h) * 0.6));
    const x = Math.max(0, sel.x - pad), y = Math.max(0, sel.y - pad);
    const box = { x, y, w: Math.min(d.width, sel.x + sel.w + pad) - x, h: Math.min(d.height, sel.y + sel.h + pad) - y };
    const inner = { x: sel.x - box.x, y: sel.y - box.y, w: sel.w, h: sel.h };
    const original = crop(PE.flatten(), box);
    const marked = PE.cloneCanvas(original);
    const mctx = marked.getContext('2d');
    mctx.fillStyle = '#ff00ff';
    mctx.fillRect(inner.x, inner.y, inner.w, inner.h);

    const what = prompt || 'whatever naturally belongs there given the surroundings, as if the original content of that area was removed (content-aware fill)';
    const request = {
      prompt: `Image 1 is a crop of a picture in which a solid magenta (#FF00FF) rectangle marks the area to change. Image 2 is the same crop without the mark. `
        + `Make one new image with exactly the same framing, perspective, lighting and style as image 2, ${box.w} by ${box.h} pixels in proportion, in which the marked area shows: ${what}. `
        + `Blend it seamlessly into its surroundings. Everything outside the marked area must stay as in image 2. The result must not contain any magenta.`,
      images: [marked.toDataURL('image/png'), original.toDataURL('image/png')],
    };
    const image = await run(prompt ? `Generating “${prompt}”` : 'Filling from the surroundings', request);

    const result = PE.makeCanvas(box.w, box.h);
    const rctx = result.getContext('2d');
    rctx.imageSmoothingQuality = 'high';
    rctx.drawImage(image, 0, 0, box.w, box.h);
    rctx.globalCompositeOperation = 'destination-in';
    rctx.drawImage(featheredMask(box.w, box.h, inner, Math.max(0, Math.min(18, Math.floor(Math.min(sel.w, sel.h) / 6)))), 0, 0);

    const layer = PE.ops.addLayer(prompt ? prompt.slice(0, 40) : 'Generative Fill');
    PE.history.undoStack[PE.history.undoStack.length - 1].label = 'Generative Fill';
    layer.canvas.getContext('2d').drawImage(result, box.x, box.y);
    PE.changed('pixels');
    PE.notify('Generative fill done. It is on its own layer: hide or delete it to undo, or run it again for another take.');
    return layer;
  };

  /// A new image from a prompt, on a new layer covering the canvas (or centred and contained when transparent).
  PE.generateImage = async (prompt, { transparent = false } = {}) => {
    prompt = String(prompt || '').trim();
    if (!prompt) throw new Error('Describe the image to generate.');
    if (!PE.doc) PE.newDocument({ width: 1536, height: 1024, name: prompt.slice(0, 40) });
    const d = PE.doc;
    const image = await run(`Generating “${prompt}”`, {
      prompt: `${prompt}. Aspect ratio ${d.width}:${d.height}.`,
      transparent,
    });
    const layer = PE.ops.addLayer(prompt.slice(0, 40));
    PE.history.undoStack[PE.history.undoStack.length - 1].label = 'Generate Image';
    const ctx = layer.canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    const s = transparent ? Math.min(d.width / image.width, d.height / image.height) : Math.max(d.width / image.width, d.height / image.height);
    const w = image.width * s, h = image.height * s;
    ctx.drawImage(image, (d.width - w) / 2, (d.height - h) / 2, w, h);
    PE.changed('pixels');
    PE.notify('Generated image added as a layer.');
    return layer;
  };
})();
