import { type Dispatch, type SetStateAction, useEffect } from 'react';

import type { CasosSesion } from '../aplicacion/casos-sesion';
import { terminaLaSesion } from '../dominio/sesion';
import type { Sesion } from './contexto-sesion';

const REINTENTO_MS = 30_000;

/**
 * Recupera la sesión con la cookie al abrir la app. Si no hay señal o el servicio no responde, no se sabe si sigue
 * viva: lo dice y lo intenta otra vez al volver la señal, al volver a la app y cada tanto (#104).
 */
export function useRecuperacion(
  casos: CasosSesion,
  sesion: Sesion,
  setSesion: Dispatch<SetStateAction<Sesion>>,
  programar: (venceEn: Date | null) => void,
): void {
  const falta =
    sesion.estado === 'comprobando' ||
    (sesion.estado === 'anonima' && sesion.sinComprobar !== undefined);

  useEffect(() => {
    if (!falta) return;
    let vigente = true;
    let intentando = false;
    const intentar = async () => {
      if (intentando) return;
      intentando = true;
      const r = await casos.recuperar();
      intentando = false;
      if (!vigente) return;
      if (r.ok) {
        setSesion({ estado: 'activa', perfil: r.valor.perfil });
        programar(r.valor.venceEn);
        return;
      }
      const sinComprobar = r.error.tipo === 'sin-conexion' ? 'sin-senal' : 'servicio';
      setSesion((previa) => {
        if (terminaLaSesion(r.error)) return { estado: 'anonima', terminada: false };
        // La misma respuesta no cambia nada en la pantalla.
        return previa.estado === 'anonima' && previa.sinComprobar === sinComprobar
          ? previa
          : { estado: 'anonima', terminada: false, sinComprobar };
      });
    };
    void intentar();
    const alVolver = () => {
      if (document.visibilityState === 'visible') void intentar();
    };
    window.addEventListener('online', alVolver);
    document.addEventListener('visibilitychange', alVolver);
    const reloj = setInterval(alVolver, REINTENTO_MS);
    return () => {
      vigente = false;
      window.removeEventListener('online', alVolver);
      document.removeEventListener('visibilitychange', alVolver);
      clearInterval(reloj);
    };
  }, [falta, casos, setSesion, programar]);
}
