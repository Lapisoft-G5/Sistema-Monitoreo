/**
 * Recorta un canvas a la caja que contiene los píxeles no transparentes.
 *
 * Reemplaza a `SignatureCanvas.getTrimmedCanvas()`, que depende de `trim-canvas`
 * y falla en Vite (interop CJS/ESM: `default is not a function`).
 * Devuelve el mismo canvas si está vacío (nada que recortar).
 */
export function recortarCanvas(canvas: HTMLCanvasElement): HTMLCanvasElement {
  const ctx = canvas.getContext('2d');
  const { width, height } = canvas;
  if (!ctx || width === 0 || height === 0) return canvas;

  const { data } = ctx.getImageData(0, 0, width, height);
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] > 0) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < 0) return canvas;

  const w = maxX - minX + 1;
  const h = maxY - minY + 1;
  const recortado = document.createElement('canvas');
  recortado.width = w;
  recortado.height = h;
  recortado.getContext('2d')?.drawImage(canvas, minX, minY, w, h, 0, 0, w, h);
  return recortado;
}
