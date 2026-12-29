import { useEffect, useEffectEvent, useRef, useState } from 'react';

import type { CamaraCodigos, FalloCamara } from '../../aplicacion/puertos/camara-codigos';
import { type DocumentoLeido, leerDocumentoDe } from '../../dominio/documento-leido';

/** Lo que tarda en acomodar el documento quien ya sabe cómo. */
const ANTES_DE_AYUDAR_MS = 8000;
/** Cuánto se sigue diciendo que ese no era el código, desde la última vez que se vio. */
const OTRO_CODIGO_MS = 4000;

export type EstadoCamara = 'permiso' | 'buscando' | 'ayuda' | 'otro-codigo' | FalloCamara;

/** La cámara prendida mientras se ve; se apaga al leer, al cerrar y al irse a otra aplicación. */
export function useCamaraDocumento(
  camara: CamaraCodigos,
  {
    alLeer,
    alCerrar,
  }: { readonly alLeer: (leido: DocumentoLeido) => void; readonly alCerrar: () => void },
) {
  const refVideo = useRef<HTMLVideoElement>(null);
  const [estado, setEstado] = useState<EstadoCamara>('permiso');
  const [deFrente, setDeFrente] = useState(false);
  const [intento, setIntento] = useState(0);
  const leida = useEffectEvent(alLeer);
  const cerrar = useEffectEvent(alCerrar);

  useEffect(() => {
    if (!refVideo.current) return;
    return prender(camara, refVideo.current, {
      setEstado,
      setDeFrente,
      alLeer: leida,
      alCerrar: cerrar,
    });
  }, [camara, intento]);

  useEffect(() => {
    if (estado !== 'buscando') return;
    const espera = window.setTimeout(() => {
      setEstado('ayuda');
    }, ANTES_DE_AYUDAR_MS);
    return () => {
      window.clearTimeout(espera);
    };
  }, [estado]);

  return {
    refVideo,
    estado,
    deFrente,
    reintentar: () => {
      setEstado('permiso');
      setIntento((n) => n + 1);
    },
  };
}

/** Abre la cámara y devuelve cómo apagarla. */
function prender(
  camara: CamaraCodigos,
  video: HTMLVideoElement,
  avisos: {
    readonly setEstado: (estado: EstadoCamara) => void;
    readonly setDeFrente: (deFrente: boolean) => void;
    readonly alLeer: (leido: DocumentoLeido) => void;
    readonly alCerrar: () => void;
  },
): () => void {
  const { setEstado } = avisos;
  const control = new AbortController();
  const { signal } = control;
  let olvidar: number | undefined;
  const apagar = () => {
    window.clearTimeout(olvidar);
    control.abort();
  };
  const alLeer = (codigo: string) => {
    const leido = leerDocumentoDe(codigo);
    window.clearTimeout(olvidar);
    if (leido) {
      apagar();
      avisos.alLeer(leido);
      return;
    }
    setEstado('otro-codigo');
    olvidar = window.setTimeout(() => {
      setEstado('buscando');
    }, OTRO_CODIGO_MS);
  };
  const alFallar = () => {
    window.clearTimeout(olvidar);
    setEstado('no-abrio');
  };
  void camara.abrir(video, { alLeer, alFallar }, signal).then((r) => {
    if (signal.aborted) return;
    setEstado(r.ok ? 'buscando' : r.error);
    if (r.ok) avisos.setDeFrente(r.valor.deFrente);
  });
  const alOcultar = () => {
    if (document.visibilityState === 'hidden') avisos.alCerrar();
  };
  document.addEventListener('visibilitychange', alOcultar, { signal });
  return apagar;
}
