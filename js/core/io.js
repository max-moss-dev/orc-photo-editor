// Opening, placing, pasting and exporting images.
(function () {
  const PE = window.PE;

  async function decode(file) {
    if (!file || !/^image\//.test(file.type || '') && !/\.(png|jpe?g|webp|gif|bmp|svg|heic|tiff?)$/i.test(file.name || '')) {
      throw new Error(`${file && file.name ? file.name : 'That file'} is not an image.`);
    }
    try { return await createImageBitmap(file); } catch (e) {
      // SVG and a few other types only decode through an <img>.
      const url = URL.createObjectURL(file);
      try {
        const img = new Image();
        img.src = url;
        await img.decode();
        return img;
      } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
    }
  }
  PE.decodeImage = decode;

  const baseName = (name) => String(name || 'Untitled').replace(/\.[^.]+$/, '') || 'Untitled';

  /// Opens the first image as a new document; any further images become layers in it.
  PE.openFiles = async (files) => {
    const list = Array.from(files || []);
    if (!list.length) return;
    try {
      const first = await decode(list[0]);
      const scale = Math.min(1, PE.MAX_SIDE / first.width, PE.MAX_SIDE / first.height);
      PE.newDocument({ width: first.width * scale, height: first.height * scale, background: 'transparent', name: baseName(list[0].name) });
      const bg = PE.activeLayer();
      bg.name = baseName(list[0].name);
      bg.canvas.getContext('2d').drawImage(first, 0, 0, PE.doc.width, PE.doc.height);
      for (const file of list.slice(1)) PE.ops.placeImage(await decode(file), baseName(file.name));
      PE.history.reset();
      PE.changed('doc');
      PE.notify(`Opened ${list[0].name} (${PE.doc.width} × ${PE.doc.height}).`);
    } catch (e) { PE.notify(e.message || String(e)); }
  };

  /// Adds images as layers to the open document, or opens them when there is none.
  PE.placeFiles = async (files) => {
    const list = Array.from(files || []);
    if (!list.length) return;
    if (!PE.doc) return PE.openFiles(list);
    try {
      for (const file of list) PE.ops.placeImage(await decode(file), baseName(file.name));
      PE.notify(list.length === 1 ? `Placed ${list[0].name}.` : `Placed ${list.length} images.`);
    } catch (e) { PE.notify(e.message || String(e)); }
  };

  /// Opens the system file panel. `mode`: open or place.
  PE.chooseFiles = (mode) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.multiple = true;
    input.style.display = 'none';
    input.addEventListener('change', () => {
      const files = Array.from(input.files || []);
      input.remove();
      if (mode === 'place') PE.placeFiles(files); else PE.openFiles(files);
    });
    document.body.appendChild(input);
    input.click();
  };

  PE.FORMATS = { png: ['image/png', 'png'], jpeg: ['image/jpeg', 'jpg'], webp: ['image/webp', 'webp'] };

  /// The flattened image as a Blob. JPEG gets a white background (it has no transparency).
  PE.exportBlob = (format = 'png', quality = 0.92) => new Promise((resolve, reject) => {
    if (!PE.doc) return reject(new Error('No document is open.'));
    const [type] = PE.FORMATS[format] || PE.FORMATS.png;
    const canvas = PE.flatten(type === 'image/jpeg' ? '#ffffff' : null);
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not encode the image.'))), type, quality);
  });

  /// Saves the image through the system Save panel (a download).
  PE.exportImage = async (format = 'png', quality = 0.92) => {
    const blob = await PE.exportBlob(format, quality);
    const ext = (PE.FORMATS[format] || PE.FORMATS.png)[1];
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${PE.doc.name}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    PE.notify(`Exported ${a.download} (${Math.round(blob.size / 1024)} KB).`);
    return { name: a.download, bytes: blob.size };
  };

  // Shared media library (window.orc.media, needs the media permission): survives reinstalling this app.
  PE.libraryAvailable = () => !!(window.orc && window.orc.media);
  const blobToDataURL = (blob) => new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(new Error('Could not read the image.'));
    r.readAsDataURL(blob);
  });

  PE.saveToLibrary = async (options = {}) => {
    if (!PE.libraryAvailable()) throw new Error('The media library needs the media permission.');
    const format = options.format || 'png';
    const blob = await PE.exportBlob(format, 0.92);
    const ext = (PE.FORMATS[format] || PE.FORMATS.png)[1];
    const item = await window.orc.media.put(await blobToDataURL(blob), {
      name: `${options.name || PE.doc.name}.${ext}`, mime: blob.type, tags: ['photo-editor'].concat(options.tags || []),
    });
    PE.notify(`Saved ${item.name} to the media library.`);
    return item;
  };

  /// Opens a library image as a document (mode open) or as a layer (mode place).
  PE.openFromLibrary = async (id, mode = 'open') => {
    if (!PE.libraryAvailable()) throw new Error('The media library needs the media permission.');
    const { item, dataURL } = await window.orc.media.get(id);
    const blob = await fetch(dataURL).then((r) => r.blob());
    const file = new File([blob], item.name, { type: item.mime });
    if (mode === 'place' && PE.doc) await PE.placeFiles([file]); else await PE.openFiles([file]);
    return item;
  };

  // Copy and paste: the selection of the active layer, kept inside the app; images on the system clipboard paste as layers.
  PE.clipboard = null;
  PE.copySelection = () => {
    const layer = PE.activeLayer();
    const region = layer && PE.regionIn(layer);
    if (!region) return false;
    const c = PE.makeCanvas(region.w, region.h);
    c.getContext('2d').drawImage(layer.canvas, region.x, region.y, region.w, region.h, 0, 0, region.w, region.h);
    PE.clipboard = { canvas: c, x: region.x + layer.x, y: region.y + layer.y };
    PE.notify('Copied.');
    return true;
  };
  PE.pasteInternal = () => {
    if (!PE.clipboard || !PE.doc) return false;
    const layer = PE.ops.addLayer('Pasted');
    PE.history.undoStack[PE.history.undoStack.length - 1].label = 'Paste';
    layer.canvas.getContext('2d').drawImage(PE.clipboard.canvas, PE.clipboard.x, PE.clipboard.y);
    PE.changed('pixels');
    return true;
  };

  document.addEventListener('paste', (e) => {
    if (e.target && /input|textarea/i.test(e.target.tagName)) return;
    const files = Array.from(e.clipboardData ? e.clipboardData.files : []).filter((f) => /^image\//.test(f.type));
    e.preventDefault();
    if (files.length) PE.placeFiles(files);
    else PE.pasteInternal();
  });
})();
