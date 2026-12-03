import { describe, it, expect, vi } from 'vitest';
import { recortarCanvas } from './recortar-canvas';

/** Canvas falso: jsdom no implementa getContext sin el paquete `canvas`. */
function crearCanvas(width: number, height: number, pintados: Array<[number, number]>) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (const [x, y] of pintados) data[(y * width + x) * 4 + 3] = 255;
  const drawImage = vi.fn();
  const canvas = {
    width,
    height,
    getContext: () => ({ getImageData: () => ({ data }), drawImage }),
  } as unknown as HTMLCanvasElement;
  return { canvas, drawImage };
}

describe('recortarCanvas', () => {
  it('devuelve el mismo canvas si está vacío', () => {
    const { canvas } = crearCanvas(10, 10, []);
    expect(recortarCanvas(canvas)).toBe(canvas);
  });

  it('recorta a la caja de los píxeles dibujados', () => {
    const { canvas, drawImage } = crearCanvas(20, 10, [
      [3, 2],
      [8, 6],
    ]);
    const ctxDestino = { drawImage: vi.fn() };
    const destino = { width: 0, height: 0, getContext: () => ctxDestino };
    const spy = vi.spyOn(document, 'createElement').mockReturnValue(destino as unknown as HTMLElement);

    const res = recortarCanvas(canvas);

    spy.mockRestore();
    expect(res).toBe(destino);
    expect(destino.width).toBe(6);
    expect(destino.height).toBe(5);
    expect(ctxDestino.drawImage).toHaveBeenCalledWith(canvas, 3, 2, 6, 5, 0, 0, 6, 5);
    expect(drawImage).not.toHaveBeenCalled();
  });
});
