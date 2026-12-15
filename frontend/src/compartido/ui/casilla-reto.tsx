import { useEffect, useId, useRef, useState } from 'react';

import type { AccionReto, RetoHumano } from '../dominio/reto-humano';
import { Aviso } from './aviso';
import { Boton } from './boton';

export interface PropiedadesCasillaReto {
  readonly reto: RetoHumano;
  readonly accion: AccionReto;
  /** Recibe el token al resolverse y null si vence o falla. Debe ser estable (un setter de estado). */
  readonly alCambiar: (token: string | null) => void;
  /** Aviso bajo la casilla, p. ej. si intentó enviar sin resolverla. */
  readonly error?: string | undefined;
}

type Estado = 'verificando' | 'lista' | 'vencida' | 'fallo';

const TEXTO_ESTADO: Record<Exclude<Estado, 'fallo'>, string> = {
  verificando: 'Comprobando que no eres un robot. Sigue las instrucciones si aparecen.',
  lista: 'Verificación lista.',
  vencida: 'La verificación venció. Se está repitiendo sola.',
};

const temaDeLaApp = (): 'claro' | 'oscuro' =>
  document.documentElement.dataset.tema === 'oscuro' ? 'oscuro' : 'claro';

/**
 * Verificación de seguridad (Turnstile, #153). Cloudflare la pinta en su propio iframe, en español y con el
 * tema de la app. Si no carga (red mala, un bloqueador), lo dice y ofrece reintentar en vez de dejar una caja
 * vacía. Para pedir un token nuevo, el padre la vuelve a montar con otra `key` (son de un solo uso).
 */
export function CasillaReto({ reto, accion, alCambiar, error }: PropiedadesCasillaReto) {
  const id = useId();
  const contenedor = useRef<HTMLDivElement>(null);
  const [estado, setEstado] = useState<Estado>('verificando');
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    const elemento = contenedor.current;
    if (!elemento) return undefined;
    return reto.montar(
      elemento,
      { accion, tema: temaDeLaApp() },
      {
        alResolver: (token) => {
          setEstado('lista');
          alCambiar(token);
        },
        alPerder: () => {
          setEstado('vencida');
          alCambiar(null);
        },
        alFallar: () => {
          setEstado('fallo');
          alCambiar(null);
        },
      },
    );
  }, [reto, accion, alCambiar, intento]);

  const reintentar = () => {
    setEstado('verificando');
    setIntento((previo) => previo + 1);
  };

  return (
    <div
      role="group"
      aria-labelledby={`${id}-etiqueta`}
      aria-describedby={error ? `${id}-error` : undefined}
      className="space-y-2"
    >
      <p id={`${id}-etiqueta`} className="text-(length:--texto-control) font-semibold text-texto">
        Verificación de seguridad
      </p>
      {/* Alto reservado: la casilla carga después y no debe empujar el botón de enviar. */}
      <div key={intento} ref={contenedor} data-reto-humano className="min-h-16 w-full" />
      <p aria-live="polite" className="text-sm text-texto-suave">
        {estado === 'fallo' ? '' : TEXTO_ESTADO[estado]}
      </p>
      {estado === 'fallo' ? <AvisoRetoFallido alReintentar={reintentar} /> : null}
      {error ? (
        <p id={`${id}-error`} className="text-sm font-medium text-peligro-texto">
          <span aria-hidden="true">■ </span>
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** Si el reto no cargó (red mala, un bloqueador): lo dice y deja reintentar sin perder lo escrito. */
function AvisoRetoFallido({ alReintentar }: { readonly alReintentar: () => void }) {
  return (
    <Aviso tono="advertencia" titulo="No pudimos cargar la verificación">
      <p>Revisa tu conexión a internet. Lo que escribiste sigue aquí.</p>
      <Boton variante="secundario" className="mt-2" onClick={alReintentar}>
        Reintentar la verificación
      </Boton>
    </Aviso>
  );
}
