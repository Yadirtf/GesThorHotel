import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import type { ErrorAnotar } from '../dominio/pago-de-empresa';
import { type DeudaAqui, type Que, textoDuda, textoFallo } from './textos-pago';

/** Qué pasó con lo que se mandó: no se sabe, o la API dijo que no. */
export function AvisoIntento({
  que,
  error,
  duda,
  aqui,
  accion,
}: {
  readonly que: Que;
  readonly error: ErrorAnotar;
  readonly duda: boolean;
  readonly aqui: DeudaAqui;
  /** Fuera del diálogo, donde no están sus botones. */
  readonly accion?: { readonly texto: string; readonly alTocar: () => void };
}) {
  const { titulo, detalle } = duda ? textoDuda(que) : textoFallo(que, error, aqui);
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
