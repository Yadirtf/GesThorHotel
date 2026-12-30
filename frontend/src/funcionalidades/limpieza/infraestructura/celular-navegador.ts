import type { Celular, ComoInstalar } from '../aplicacion/puertos/celular';

const AHORA_NO = 'gesthor.instalar-ahora-no';
const UN_MES_MS = 30 * 86_400_000;

/** Lo que ofrece Chrome para instalar la app; aún no está en los tipos del navegador. */
interface OfertaInstalar extends Event {
  readonly prompt: () => Promise<unknown>;
}

/** En modo privado o con el almacenamiento lleno, localStorage lanza. */
function intentar<T>(accion: () => T): T | null {
  try {
    return accion();
  } catch {
    return null;
  }
}

/** jsdom y navegadores muy viejos no tienen matchMedia. */
const medio = (consulta: string): boolean =>
  typeof globalThis.matchMedia === 'function' && globalThis.matchMedia(consulta).matches;

const yaInstalada = (): boolean =>
  medio('(display-mode: standalone)') ||
  ('standalone' in navigator && navigator.standalone === true);

/** El navegador ofrece instalar poco después de abrir: se escucha desde el principio y se guarda para cuando sirva. */
export function crearCelularNavegador(conTrabajador = import.meta.env.PROD): Celular {
  let oferta: OfertaInstalar | null = null;
  const dijoQueNo = Number(intentar(() => globalThis.localStorage.getItem(AHORA_NO)) ?? 0);
  let noQuiso = Date.now() - dijoQueNo < UN_MES_MS;
  const oyentes = new Set<() => void>();
  const cambiar = (nueva: OfertaInstalar | null) => {
    oferta = nueva;
    for (const avisar of oyentes) avisar();
  };
  window.addEventListener('beforeinstallprompt', (evento) => {
    // Sin esto Chrome muestra su propio aviso encima de cualquier pantalla.
    evento.preventDefault();
    cambiar(evento as OfertaInstalar);
  });
  window.addEventListener('appinstalled', () => {
    cambiar(null);
  });

  const comoInstalar = (): ComoInstalar | null => {
    if (noQuiso || yaInstalada()) return null;
    if (/iPhone|iPad|iPod/.test(navigator.userAgent)) return 'iphone';
    return oferta && medio('(pointer: coarse)') ? 'boton' : null;
  };

  return {
    prepararSinSenal: () => {
      if (!conTrabajador || !('serviceWorker' in navigator)) return;
      // Sin señal o en modo privado falla: se intenta otra vez al volver a abrir la lista.
      navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).catch(() => undefined);
    },
    comoInstalar,
    suscribir: (alCambiar) => {
      oyentes.add(alCambiar);
      return () => {
        oyentes.delete(alCambiar);
      };
    },
    instalar: async () => {
      const esta = oferta;
      // Solo se puede usar una vez.
      cambiar(null);
      await esta?.prompt().catch(() => undefined);
    },
    ahoraNo: () => {
      noQuiso = true;
      intentar(() => {
        globalThis.localStorage.setItem(AHORA_NO, String(Date.now()));
      });
      cambiar(oferta);
    },
  };
}
