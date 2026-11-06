// Adjustments and filters. Each works on an ImageData in place, so they are easy to test and to run on a region.
(function () {
  const PE = window.PE;
  const clamp = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);

  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    let h = 0, s = 0;
    const l = (max + min) / 2;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h /= 6;
    }
    return [h, s, l];
  }
  function hue2rgb(p, q, t) {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  }
  function hslToRgb(h, s, l) {
    if (s === 0) return [l * 255, l * 255, l * 255];
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    return [hue2rgb(p, q, h + 1 / 3) * 255, hue2rgb(p, q, h) * 255, hue2rgb(p, q, h - 1 / 3) * 255];
  }

  function boxBlurPass(src, dst, w, h, r, horizontal) {
    const size = r * 2 + 1;
    const outer = horizontal ? h : w, inner = horizontal ? w : h;
    for (let o = 0; o < outer; o++) {
      const idx = (i) => (horizontal ? (o * w + i) : (i * w + o)) * 4;
      let sr = 0, sg = 0, sb = 0, sa = 0;
      for (let k = -r; k <= r; k++) {
        const p = idx(Math.min(inner - 1, Math.max(0, k)));
        const a = src[p + 3];
        sr += src[p] * a; sg += src[p + 1] * a; sb += src[p + 2] * a; sa += a;
      }
      for (let i = 0; i < inner; i++) {
        const p = idx(i);
        dst[p + 3] = sa / size;
        dst[p] = sa ? sr / sa : 0; dst[p + 1] = sa ? sg / sa : 0; dst[p + 2] = sa ? sb / sa : 0;
        const add = idx(Math.min(inner - 1, i + r + 1)), rem = idx(Math.max(0, i - r));
        const aa = src[add + 3], ar = src[rem + 3];
        sr += src[add] * aa - src[rem] * ar; sg += src[add + 1] * aa - src[rem + 1] * ar;
        sb += src[add + 2] * aa - src[rem + 2] * ar; sa += aa - ar;
      }
    }
  }

  /// kind: {title, params: [{id, label, min, max, value}], run(data, params)}
  PE.filters = {
    brightnessContrast: {
      title: 'Brightness/Contrast',
      params: [{ id: 'brightness', label: 'Brightness', min: -100, max: 100, value: 0 }, { id: 'contrast', label: 'Contrast', min: -100, max: 100, value: 0 }],
      run(img, { brightness = 0, contrast = 0 }) {
        const d = img.data, b = brightness * 2.55, c = Math.max(-99.9, contrast) * 2.55;
        const f = (259 * (c + 255)) / (255 * (259 - c));
        for (let i = 0; i < d.length; i += 4) {
          d[i] = clamp(f * (d[i] + b - 128) + 128);
          d[i + 1] = clamp(f * (d[i + 1] + b - 128) + 128);
          d[i + 2] = clamp(f * (d[i + 2] + b - 128) + 128);
        }
      },
    },
    hueSaturation: {
      title: 'Hue/Saturation',
      params: [{ id: 'hue', label: 'Hue', min: -180, max: 180, value: 0 }, { id: 'saturation', label: 'Saturation', min: -100, max: 100, value: 0 }, { id: 'lightness', label: 'Lightness', min: -100, max: 100, value: 0 }],
      run(img, { hue = 0, saturation = 0, lightness = 0 }) {
        const d = img.data, dh = hue / 360, ds = saturation / 100, dl = lightness / 100;
        for (let i = 0; i < d.length; i += 4) {
          let [h, s, l] = rgbToHsl(d[i], d[i + 1], d[i + 2]);
          h = (h + dh + 1) % 1;
          s = ds >= 0 ? s + (1 - s) * ds * s : s * (1 + ds);
          l = dl >= 0 ? l + (1 - l) * dl : l * (1 + dl);
          const [r, g, b] = hslToRgb(h, Math.max(0, Math.min(1, s)), Math.max(0, Math.min(1, l)));
          d[i] = r; d[i + 1] = g; d[i + 2] = b;
        }
      },
    },
    exposure: {
      title: 'Exposure',
      params: [{ id: 'exposure', label: 'Exposure (stops ×10)', min: -30, max: 30, value: 0 }, { id: 'gamma', label: 'Gamma ×100', min: 20, max: 300, value: 100 }],
      run(img, { exposure = 0, gamma = 100 }) {
        const d = img.data, m = Math.pow(2, exposure / 10), g = 100 / Math.max(1, gamma);
        const lut = new Uint8ClampedArray(256);
        for (let v = 0; v < 256; v++) lut[v] = 255 * Math.pow(Math.min(1, (v / 255) * m), g);
        for (let i = 0; i < d.length; i += 4) { d[i] = lut[d[i]]; d[i + 1] = lut[d[i + 1]]; d[i + 2] = lut[d[i + 2]]; }
      },
    },
    colorBalance: {
      title: 'Color Balance',
      params: [{ id: 'red', label: 'Cyan – Red', min: -100, max: 100, value: 0 }, { id: 'green', label: 'Magenta – Green', min: -100, max: 100, value: 0 }, { id: 'blue', label: 'Yellow – Blue', min: -100, max: 100, value: 0 }],
      run(img, { red = 0, green = 0, blue = 0 }) {
        const d = img.data;
        for (let i = 0; i < d.length; i += 4) { d[i] = clamp(d[i] + red); d[i + 1] = clamp(d[i + 1] + green); d[i + 2] = clamp(d[i + 2] + blue); }
      },
    },
    blackWhite: {
      title: 'Black & White',
      params: [],
      run(img) {
        const d = img.data;
        for (let i = 0; i < d.length; i += 4) { const v = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; d[i] = d[i + 1] = d[i + 2] = v; }
      },
    },
    sepia: {
      title: 'Sepia',
      params: [{ id: 'amount', label: 'Amount', min: 0, max: 100, value: 80 }],
      run(img, { amount = 80 }) {
        const d = img.data, a = amount / 100;
        for (let i = 0; i < d.length; i += 4) {
          const r = d[i], g = d[i + 1], b = d[i + 2];
          d[i] = clamp(r + a * (0.393 * r + 0.769 * g + 0.189 * b - r));
          d[i + 1] = clamp(g + a * (0.349 * r + 0.686 * g + 0.168 * b - g));
          d[i + 2] = clamp(b + a * (0.272 * r + 0.534 * g + 0.131 * b - b));
        }
      },
    },
    invert: {
      title: 'Invert',
      params: [],
      run(img) { const d = img.data; for (let i = 0; i < d.length; i += 4) { d[i] = 255 - d[i]; d[i + 1] = 255 - d[i + 1]; d[i + 2] = 255 - d[i + 2]; } },
    },
    threshold: {
      title: 'Threshold',
      params: [{ id: 'level', label: 'Level', min: 1, max: 255, value: 128 }],
      run(img, { level = 128 }) {
        const d = img.data;
        for (let i = 0; i < d.length; i += 4) { const v = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2] >= level ? 255 : 0; d[i] = d[i + 1] = d[i + 2] = v; }
      },
    },
    posterize: {
      title: 'Posterize',
      params: [{ id: 'levels', label: 'Levels', min: 2, max: 32, value: 6 }],
      run(img, { levels = 6 }) {
        const d = img.data, n = Math.max(2, Math.round(levels)) - 1;
        for (let i = 0; i < d.length; i += 4) for (let c = 0; c < 3; c++) d[i + c] = Math.round((d[i + c] / 255) * n) * (255 / n);
      },
    },
    blur: {
      title: 'Gaussian Blur',
      params: [{ id: 'radius', label: 'Radius (px)', min: 1, max: 60, value: 4 }],
      run(img, { radius = 4 }) {
        const { width: w, height: h, data } = img;
        const r = Math.max(1, Math.round(radius / 1.7));
        const tmp = new Uint8ClampedArray(data.length);
        for (let pass = 0; pass < 3; pass++) { boxBlurPass(data, tmp, w, h, r, true); boxBlurPass(tmp, data, w, h, r, false); }
      },
    },
    sharpen: {
      title: 'Sharpen',
      params: [{ id: 'amount', label: 'Amount (%)', min: 0, max: 300, value: 80 }],
      run(img, { amount = 80 }) {
        const { width: w, height: h, data } = img;
        const blurred = new ImageData(new Uint8ClampedArray(data), w, h);
        PE.filters.blur.run(blurred, { radius: 2 });
        const b = blurred.data, a = amount / 100;
        for (let i = 0; i < data.length; i += 4) for (let c = 0; c < 3; c++) data[i + c] = clamp(data[i + c] + (data[i + c] - b[i + c]) * a);
      },
    },
    noise: {
      title: 'Add Noise',
      params: [{ id: 'amount', label: 'Amount', min: 0, max: 100, value: 15 }],
      run(img, { amount = 15 }) {
        const d = img.data, a = amount * 1.28;
        for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - 0.5) * a; d[i] = clamp(d[i] + n); d[i + 1] = clamp(d[i + 1] + n); d[i + 2] = clamp(d[i + 2] + n); }
      },
    },
  };

  /// Defaults for a filter's params, overridden by `params`.
  PE.filterParams = (kind, params = {}) => {
    const filter = PE.filters[kind];
    if (!filter) throw new Error('Unknown adjustment ' + kind);
    const out = {};
    for (const p of filter.params) out[p.id] = params[p.id] !== undefined ? Math.max(p.min, Math.min(p.max, Number(params[p.id]))) : p.value;
    return out;
  };

  /// A copy of the layer's canvas with the filter applied to the selection (or the whole layer).
  PE.filteredCanvas = (layer, kind, params) => {
    const canvas = PE.cloneCanvas(layer.canvas);
    const region = PE.regionIn(layer);
    if (!region) return canvas;
    const ctx = canvas.getContext('2d');
    const img = ctx.getImageData(region.x, region.y, region.w, region.h);
    PE.filters[kind].run(img, PE.filterParams(kind, params));
    ctx.putImageData(img, region.x, region.y);
    return canvas;
  };

  PE.applyFilter = (kind, params, layerId) => {
    const layer = layerId ? PE.layer(layerId) : PE.activeLayer();
    if (!layer) throw new Error('No layer is selected.');
    const canvas = PE.filteredCanvas(layer, kind, params);
    PE.history.push(PE.filters[kind].title);
    layer.canvas = canvas;
    PE.preview = null;
    PE.changed('pixels');
  };
})();
