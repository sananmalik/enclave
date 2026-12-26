// Alag thread: khano ke liye photo ki chhoti chaukor tasveer, taake scroll na atke (lib/media.ts, smallPhoto).
self.onmessage = async ({ data: { n, blob, side, wide } }) => {
  let out = null;
  try {
    const img = await createImageBitmap(blob, { ...(wide ? { resizeHeight: side } : { resizeWidth: side }), resizeQuality: 'medium' });
    const least = Math.min(img.width, img.height);
    const canvas = new OffscreenCanvas(side, side);
    canvas.getContext('2d', { willReadFrequently: true }).drawImage(img, (img.width - least) / 2, (img.height - least) / 2, least, least, 0, 0, side, side);
    img.close();
    out = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.8 });
  } catch { /* out null: app khud banati hai */ }
  self.postMessage({ n, out });
};
