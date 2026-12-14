// Lossless WebP for the upload page, off the main thread: a graphic takes a
// few seconds. The encoder is libwebp (the one build_designs.py uses through
// Pillow), as WebAssembly, with the script's settings.
import encode from '@jsquash/webp/encode.js';

self.onmessage = async ({ data: { id, pixels, width, height } }) => {
  try {
    const bytes = await encode({ data: new Uint8ClampedArray(pixels), width, height }, { lossless: 1, quality: 100, method: 6 });
    self.postMessage({ id, bytes }, [bytes]);
  } catch (err) {
    self.postMessage({ id, error: String(err?.message ?? err) });
  }
};
