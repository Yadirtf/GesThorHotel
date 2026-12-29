import { useState } from 'react';

import { textoDinero } from '@/compartido/ui/dinero-escrito';
import { GrupoOpciones } from '@/compartido/ui/grupo-opciones';

import { estaDividida } from '../dominio/cuentas';
import type { Folio } from '../dominio/folio';
import {
  MOTIVOS_DE_TRASLADO,
  type MotivoDeTraslado,
  type PedidoDeDeshacer,
  type Traslado,
} from '../dominio/traslado';
import { DialogoAnotar } from './dialogo-anotar';
import { nombreCuenta } from './textos-cuentas';
import { TEXTO_MOTIVO_TRASLADO } from './textos-empresa';
import { textoFallo } from './textos-intento';
import type { Anotar } from './use-anotar';

const OPCIONES = MOTIVOS_DE_TRASLADO.map((valor) => ({
  valor,
  texto: TEXTO_MOTIVO_TRASLADO[valor],
}));

/** La empresa deja de deberlo y vuelve a faltar en la cuenta de la reserva (#101). */
export function DialogoDeshacer({
  traslado: { id, razonSocial, monto, cuenta, deshecho },
  reservaId,
  ...de
}: {
  readonly traslado: Traslado;
  readonly anotar: Anotar<PedidoDeDeshacer>;
  readonly folio: Folio;
  readonly reservaId: string;
  readonly deQuien: string;
}) {
  const { anotar, folio } = de;
  const [motivo, setMotivo] = useState<MotivoDeTraslado | null>(
    anotar.intento?.pedido.motivo ?? null,
  );
  const [revisar, setRevisar] = useState(false);
  return (
    <DialogoAnotar
      {...de}
      que="deshacer"
      titulo="Deshacer"
      pie="Queda a la vista como deshecho. Después puedes cobrarla aquí o pasarla otra vez."
      boton={`Deshacer ${textoDinero(monto)}`}
      enviando="Deshaciendo…"
      peligro
      yaNo={deshecho ? textoFallo('deshacer', 'ya-anulado', folio) : null}
      alEnviar={() => {
        if (motivo) anotar.enviar({ movimientoId: id, reservaId, motivo });
        else setRevisar(true);
        return motivo !== null;
      }}
    >
      <p tabIndex={-1} data-foco-inicial={anotar.intento ? undefined : ''} className="outline-none">
        <strong className="wrap-break-word">{razonSocial ?? 'La empresa'}</strong> deja de deber{' '}
        {textoDinero(monto)} y ese valor vuelve a faltar en{' '}
        {estaDividida(folio) ? `la ${nombreCuenta(cuenta)}` : 'esta cuenta'}.
      </p>
      <GrupoOpciones
        titulo="¿Por qué lo deshaces?"
        opciones={OPCIONES}
        elegida={motivo}
        alElegir={setMotivo}
        error={revisar && !motivo ? 'Elige por qué lo deshaces' : undefined}
      />
    </DialogoAnotar>
  );
}
