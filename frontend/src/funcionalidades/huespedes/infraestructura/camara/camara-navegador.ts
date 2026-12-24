import { exito, fallo } from '@gesthor/dominio';

import type { CamaraCodigos, FalloCamara } from '../../aplicacion/puertos/camara-codigos';
import { crearLectorAparte, type LectorAparte } from './lector-aparte';
import { tomarFranja } from './recorte';

/** Entre intento e intento el equipo respira: el video no se traba y el botón responde. */
const PAUSA_MS = 120;
/** Nadie la pone perfectamente derecha: el lector solo tolera unos pocos grados. */
const GIROS = [0, 4, 0, -4] as const;

const PEDIDO: MediaStreamConstraints = {
  audio: false,
  // Con el celular vertical el código ocupa el lado corto, y en Full HD sus barras quedan de dos puntos.
  video: { facingMode: 'environment', width: { ideal: 3840 }, height: { ideal: 2160 } },
};

const apagar = (flujo: MediaStream) => {
  flujo.getTracks().forEach((pista) => {
    pista.stop();
  });
};

function porQueFallo(causa: unknown): FalloCamara {
  const nombre = causa instanceof DOMException ? causa.name : '';
  if (nombre === 'NotAllowedError' || nombre === 'SecurityError') return 'bloqueada';
  return nombre === 'NotFoundError' ? 'sin-camara' : 'no-abrio';
}

const pausa = () =>
  new Promise((listo) => {
    window.setTimeout(listo, PAUSA_MS);
  });

/** Mira la cámara una y otra vez hasta que se cancele. */
async function buscar(
  video: HTMLVideoElement,
  lienzo: CanvasRenderingContext2D,
  lector: LectorAparte,
  alLeer: (codigo: string) => void,
  senal: AbortSignal,
): Promise<void> {
  for (let vuelta = 0; !senal.aborted; vuelta += 1) {
    const imagen = tomarFranja(video, lienzo, GIROS[vuelta % GIROS.length] ?? 0);
    const codigo = imagen && (await lector.leer(imagen));
    if (codigo && !estaCancelada(senal)) alLeer(codigo);
    await pausa();
  }
}

// Aparte: el compilador no sabe que cambia mientras se espera.
const estaCancelada = (senal: AbortSignal) => senal.aborted;

/** La cámara del navegador; null donde no se puede usar (navegador viejo o página sin HTTPS). */
export function crearCamaraNavegador(navegador: Navigator): CamaraCodigos | null {
  if (!('mediaDevices' in navegador) || !('getUserMedia' in navegador.mediaDevices)) return null;
  const { mediaDevices } = navegador;
  return {
    async abrir(video, { alLeer, alFallar }, senal) {
      const lienzo = document
        .createElement('canvas')
        .getContext('2d', { willReadFrequently: true });
      if (!lienzo) return fallo('no-abrio');
      // El lector pesa: se baja solo al abrir la cámara, mientras la persona da el permiso.
      const lector = crearLectorAparte();
      let flujo: MediaStream | null = null;
      const soltar = () => {
        lector.cerrar();
        if (flujo) apagar(flujo);
        // Si ya se volvió a abrir, lo que muestra el video es de otro intento.
        if (video.srcObject === flujo) video.srcObject = null;
      };
      senal.addEventListener('abort', soltar, { once: true });
      try {
        flujo = await mediaDevices.getUserMedia(PEDIDO);
        if (senal.aborted) soltar();
        senal.throwIfAborted();
        video.srcObject = flujo;
        await video.play();
        await lector.listo;
      } catch (causa) {
        soltar();
        return fallo(porQueFallo(causa));
      }
      buscar(video, lienzo, lector, alLeer, senal).catch(() => {
        soltar();
        alFallar();
      });
      const modo = flujo.getVideoTracks()[0]?.getSettings().facingMode;
      return exito({ deFrente: modo !== 'environment' });
    },
  };
}
