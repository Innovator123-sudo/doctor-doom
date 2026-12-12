/* SNAPSTYLE local try-on compositor.
 * Runs inside a Web Worker with OffscreenCanvas where supported.
 * Receives the source photo, a feathered body mask, and warped SVG garment layers.
 * Blends local luminance through each garment and returns a finished JPEG Blob.
 */

const bitmapCache = new Map();

async function svgToBitmap(svg) {
  const key = svg;
  if (bitmapCache.has(key)) return bitmapCache.get(key);
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const bitmap = await createImageBitmap(blob);
  bitmapCache.set(key, bitmap);
  return bitmap;
}

function clamp255(value) {
  return value < 0 ? 0 : value > 255 ? 255 : value;
}

self.onmessage = async (event) => {
  const message = event.data;
  const { id, width, height, photoPixels, maskPixels, layers } = message;
  try {
    const photoData = new ImageData(new Uint8ClampedArray(photoPixels), width, height);
    const maskData = new Uint8ClampedArray(maskPixels);
    const finalCanvas = new OffscreenCanvas(width, height);
    const finalCtx = finalCanvas.getContext('2d');
    if (!finalCtx) throw new Error('2D context unavailable');
    finalCtx.drawImage(await createImageBitmap(photoData), 0, 0);

    // sample room temperature + key light from the body mask
    let warmth = 0;
    let sampleCount = 0;
    let luminanceTotal = 0;
    for (let i = 0; i < width * height; i += 64) {
      if (maskData[i * 4 + 3] > 100) {
        const p = i * 4;
        warmth += photoData.data[p] - photoData.data[p + 2];
        luminanceTotal +=
          photoData.data[p] * 0.2126 + photoData.data[p + 1] * 0.7152 + photoData.data[p + 2] * 0.0722;
        sampleCount += 1;
      }
    }
    const avgWarmth = sampleCount ? warmth / sampleCount : 0;
    const avgLuminance = sampleCount ? luminanceTotal / sampleCount : 128;
    const lowLight = avgLuminance < 55;

    for (let layerIndex = 0; layerIndex < layers.length; layerIndex += 1) {
      const layer = layers[layerIndex];
      const target = layer.target;
      const bitmap = await svgToBitmap(layer.svg);
      const layerCanvas = new OffscreenCanvas(width, height);
      const layerCtx = layerCanvas.getContext('2d');
      if (!layerCtx) continue;
      layerCtx.imageSmoothingEnabled = true;
      layerCtx.imageSmoothingQuality = 'high';
      layerCtx.translate(target.x + target.width / 2, target.y + target.height / 2);
      layerCtx.rotate(target.angle || 0);
      layerCtx.drawImage(bitmap, -target.width / 2, -target.height / 2, target.width, target.height);

      const pixels = layerCtx.getImageData(0, 0, width, height);
      const data = pixels.data;
      const clip = Boolean(layer.clip);
      const globalOpacity = layer.opacity ?? 0.97;
      const liftBase = lowLight ? 0.58 : 0.65;
      const liftRange = lowLight ? 0.48 : 0.66;

      for (let i = 0; i < width * height; i += 1) {
        const p = i * 4;
        let alpha = data[p + 3] / 255;
        if (alpha <= 0.004) continue;
        if (clip) {
          alpha *= maskData[p + 3] / 255;
        }
        if (alpha <= 0.004) {
          data[p + 3] = 0;
          continue;
        }
        const pr = photoData.data[p];
        const pg = photoData.data[p + 1];
        const pb = photoData.data[p + 2];
        const luminance = (0.2126 * pr + 0.7152 * pg + 0.0722 * pb) / 255;
        const lift = liftBase + luminance * liftRange;
        const highlight = Math.max(0, luminance - 0.7) * 0.36 * 255;
        const shadow = luminance < 0.25 ? (0.25 - luminance) * 0.22 * 255 : 0;
        const warm = avgWarmth > 7 ? 4.5 * luminance : avgWarmth < -7 ? -3 * luminance : 0;
        data[p] = clamp255((data[p] * lift - shadow + highlight + warm) * 0.98);
        data[p + 1] = clamp255((data[p + 1] * lift - shadow * 0.8 + highlight) * 0.98);
        data[p + 2] = clamp255((data[p + 2] * lift - shadow * 0.65 + highlight - warm * 0.8) * 0.98);
        data[p + 3] = clamp255(alpha * globalOpacity * 255);
      }
      layerCtx.putImageData(pixels, 0, 0);

      // A tight, low-opacity shadow only on lighter pieces. Heavy contact
      // shadows around black garments read as grey halos, not depth.
      finalCtx.save();
      if (layer.shadow) {
        finalCtx.shadowColor = 'rgba(7, 5, 10, 0.22)';
        finalCtx.shadowBlur = Math.max(2, width * 0.004);
        finalCtx.shadowOffsetY = Math.max(1, height * 0.002);
        finalCtx.globalAlpha = 0.7;
        finalCtx.drawImage(layerCanvas, 0, 0);
      }
      finalCtx.restore();
      finalCtx.globalAlpha = 1;
      finalCtx.drawImage(layerCanvas, 0, 0);

      self.postMessage({
        id,
        progress: Math.round(((layerIndex + 1) / layers.length) * 82) + 12,
        stage: 'draping',
        index: layerIndex,
      });
    }

    // Subtle warm cinematic finish (keeps the result photographic, not filtered).
    finalCtx.save();
    finalCtx.globalCompositeOperation = 'soft-light';
    const finish = finalCtx.createLinearGradient(0, 0, width, height);
    finish.addColorStop(0, 'rgba(255, 221, 178, 0.16)');
    finish.addColorStop(0.48, 'rgba(255, 255, 255, 0)');
    finish.addColorStop(1, 'rgba(34, 20, 50, 0.22)');
    finalCtx.fillStyle = finish;
    finalCtx.fillRect(0, 0, width, height);
    finalCtx.restore();

    const blob = await finalCanvas.convertToBlob({ type: 'image/jpeg', quality: 0.91 });
    const buffer = await blob.arrayBuffer();
    self.postMessage(
      { id, ok: true, blob: buffer, mime: 'image/jpeg', width, height, lowLight, lowLightValue: Math.round(avgLuminance) },
      [buffer],
    );
  } catch (error) {
    self.postMessage({ id, ok: false, error: error instanceof Error ? error.message : String(error) });
  }
};
