import { useCallback, useEffect, useRef, useState } from 'react';

import type { AccionReto, RetoHumano } from '../dominio/reto-humano';

export interface PropiedadesCasillaReto {
  readonly reto: RetoHumano;
  readonly accion: AccionReto;
  /** Recibe el token al resolverse y null si vence o falla. Debe ser estable (un setter de estado). */
  readonly alCambiar: (token: string | null) => void;
  /** Aviso bajo la casilla, p. ej. si intentó enviar sin resolverla. */
  readonly error?: string | undefined;
}

/**
 * Casilla de verificación humana (Turnstile, #153). Cloudflare la pinta en su propio iframe, en español y
 * accesible con teclado y lector de pantalla. Para pedir un token nuevo, el padre la vuelve a montar con
 * otra `key` (los tokens son de un solo uso).
 */
export function CasillaReto({ reto, accion, alCambiar, error }: PropiedadesCasillaReto) {
  const contenedor = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const elemento = contenedor.current;
    if (!elemento) return undefined;
    return reto.montar(elemento, accion, {
      alResolver: (token) => {
        alCambiar(token);
      },
      alPerder: () => {
        alCambiar(null);
      },
    });
  }, [reto, accion, alCambiar]);
  return (
    <div className="space-y-2">
      {/* Alto reservado: la casilla carga después y no debe empujar el botón de enviar. */}
      <div ref={contenedor} data-reto-humano className="min-h-[65px]" />
      {error ? (
        <p role="alert" className="text-sm font-medium text-peligro-texto">
          <span aria-hidden="true">■ </span>
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** Estado del reto en un formulario: el token vigente y cómo pedir uno nuevo tras cada envío fallido. */
export function useReto(reto: RetoHumano | null) {
  const [token, setToken] = useState<string | null>(null);
  const [vuelta, setVuelta] = useState(0);
  const reiniciar = useCallback(() => {
    setToken(null);
    setVuelta((previa) => previa + 1);
  }, []);
  return {
    reto,
    token,
    /** Sin reto configurado (desarrollo) no hay nada que esperar. */
    listo: reto === null || token !== null,
    alCambiar: setToken,
    reiniciar,
    /** `key` de la casilla: cambia en cada reinicio. */
    clave: vuelta,
  };
}

export type EstadoReto = ReturnType<typeof useReto>;
