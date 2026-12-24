import { beforeEach, describe, expect, it, vi } from 'vitest';

import { crearCamaraNavegador } from './camara-navegador';
import { crearLectorAparte } from './lector-aparte';
import { tomarFranja } from './recorte';

vi.mock('./lector-aparte');
vi.mock('./recorte');

const IMAGEN = { puntos: new Uint8ClampedArray(1), ancho: 1, alto: 1 };
const pista = { stop: vi.fn(), getSettings: () => ({ facingMode: 'environment' }) };
const flujo = { getTracks: () => [pista], getVideoTracks: () => [pista] } as unknown as MediaStream;
const getUserMedia = vi.fn<MediaDevices['getUserMedia']>();
const lector = {
  listo: Promise.resolve(),
  leer: vi.fn<(imagen: unknown) => Promise<string | null>>(),
  cerrar: vi.fn(),
};
const navegador = { mediaDevices: { getUserMedia } } as unknown as Navigator;

function preparar() {
  const video = { srcObject: null, play: vi.fn(() => Promise.resolve()) };
  const control = new AbortController();
  const alLeer = vi.fn<(codigo: string) => void>();
  const alFallar = vi.fn<() => void>();
  const camara = crearCamaraNavegador(navegador);
  const abrir = () =>
    camara?.abrir(video as unknown as HTMLVideoElement, { alLeer, alFallar }, control.signal);
  return { video, control, alLeer, alFallar, abrir };
}

beforeEach(() => {
  pista.stop.mockClear();
  getUserMedia.mockReset().mockResolvedValue(flujo);
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    {} as unknown as CanvasRenderingContext2D &
      ImageBitmapRenderingContext &
      WebGL2RenderingContext,
  );
  vi.mocked(tomarFranja).mockReturnValue(IMAGEN);
  lector.cerrar.mockClear();
  lector.leer.mockReset().mockResolvedValue(null);
  vi.mocked(crearLectorAparte).mockReturnValue(lector);
});

describe('la cámara del navegador', () => {
  it('sin cámara que usar, o sin HTTPS, no hay', () => {
    expect(crearCamaraNavegador({} as Navigator)).toBeNull();
  });

  it('avisa de cada código hasta que se cancela, y ahí se apaga', async () => {
    const { video, control, alLeer, abrir } = preparar();
    lector.leer.mockResolvedValueOnce(null).mockResolvedValue('código');
    await expect(abrir()).resolves.toEqual({ ok: true, valor: { deFrente: false } });
    expect(video.srcObject).toBe(flujo);
    await vi.waitFor(() => {
      expect(alLeer).toHaveBeenCalledWith('código');
    });
    control.abort();
    expect(pista.stop).toHaveBeenCalledOnce();
    expect(lector.cerrar).toHaveBeenCalledOnce();
    expect(video.srcObject).toBeNull();
    alLeer.mockClear();
    await new Promise((listo) => setTimeout(listo, 300));
    expect(alLeer).not.toHaveBeenCalled();
  });

  it('si se cierra antes de dar el permiso, se apaga apenas lo dan', async () => {
    const { video, control, abrir } = preparar();
    let dar: (f: MediaStream) => void = () => undefined;
    getUserMedia.mockReturnValue(
      new Promise((listo) => {
        dar = listo;
      }),
    );
    const abriendo = abrir();
    control.abort();
    dar(flujo);
    await abriendo;
    expect(pista.stop).toHaveBeenCalled();
    expect(video.play).not.toHaveBeenCalled();
  });

  it('cerrar un intento viejo no apaga el que está en pantalla', async () => {
    const { video, control, abrir } = preparar();
    await abrir();
    const otro = {} as MediaStream;
    Object.assign(video, { srcObject: otro });
    control.abort();
    expect(video.srcObject).toBe(otro);
  });

  it.each([
    ['NotAllowedError', 'bloqueada'],
    ['NotFoundError', 'sin-camara'],
    ['NotReadableError', 'no-abrio'],
  ])('%s: %s', async (nombre, motivo) => {
    getUserMedia.mockRejectedValue(new DOMException('x', nombre));
    await expect(preparar().abrir()).resolves.toEqual({ ok: false, error: motivo });
  });

  it('si el video no arranca, la apaga y lo dice', async () => {
    const { video, abrir } = preparar();
    video.play.mockRejectedValue(new Error('x'));
    await expect(abrir()).resolves.toEqual({ ok: false, error: 'no-abrio' });
    expect(pista.stop).toHaveBeenCalled();
  });

  it('si el lector no baja, o deja de responder, se apaga y lo dice', async () => {
    vi.mocked(crearLectorAparte).mockReturnValue({ ...lector, listo: Promise.reject(new Error()) });
    await expect(preparar().abrir()).resolves.toEqual({ ok: false, error: 'no-abrio' });
    vi.mocked(crearLectorAparte).mockReturnValue(lector);
    lector.leer.mockRejectedValue(new Error('x'));
    const { alFallar, abrir } = preparar();
    pista.stop.mockClear();
    await abrir();
    await vi.waitFor(() => {
      expect(alFallar).toHaveBeenCalledOnce();
    });
    expect(pista.stop).toHaveBeenCalled();
  });
});
