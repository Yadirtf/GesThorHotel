import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import type { ErrorAnotar, Folio } from '../dominio/folio';
import { textoFalloAnotar } from './textos-anotar';

/** Qué pasó con lo que se mandó: no se sabe, o la API dijo que no. */
export function AvisoIntento({
  que,
  error,
  duda,
  folio,
  accion,
}: {
  readonly que: 'consumo' | 'pago';
  readonly error: ErrorAnotar;
  readonly duda: boolean;
  readonly folio: Folio;
  /** Fuera del diálogo, donde no están sus botones. */
  readonly accion?: { readonly texto: string; readonly alTocar: () => void };
}) {
  const { titulo, detalle } = duda
    ? {
        titulo: `No sabemos si quedó el ${que}`,
        detalle: `${que === 'pago' ? 'No lo cobres otra vez. ' : ''}Reintentar no lo anota dos veces.`,
      }
    : textoFalloAnotar(error, folio);
  return (
    <ZonaEnfocada key={duda ? 'duda' : error}>
      <Aviso tono="advertencia" titulo={titulo}>
        <p>{detalle}</p>
        {accion ? (
          <Boton variante="secundario" className="mt-3" onClick={accion.alTocar}>
            {accion.texto}
          </Boton>
        ) : null}
      </Aviso>
    </ZonaEnfocada>
  );
}
