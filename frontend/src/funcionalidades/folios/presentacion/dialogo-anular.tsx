import { useState } from 'react';

import { textoDinero } from '@/compartido/ui/dinero-escrito';
import { GrupoOpciones } from '@/compartido/ui/grupo-opciones';

import { estaDividida, quedanAFavor, saldosSin } from '../dominio/cuentas';
import {
  devueltoDe,
  type Folio,
  type MotivoAnulacion,
  MOTIVOS,
  type Movimiento,
  type PedidoDeAnulacion,
  pideAutorizacion,
} from '../dominio/folio';
import { DialogoAnotar } from './dialogo-anotar';
import { nombreCuenta } from './textos-cuentas';
import { nombreDe, TEXTO_MOTIVO } from './textos-folio';
import { QUE_ANULA, textoFallo } from './textos-intento';
import type { Anotar } from './use-anotar';

interface PropiedadesDialogoAnular {
  readonly anotar: Anotar<PedidoDeAnulacion>;
  readonly movimiento: Movimiento;
  readonly folio: Folio;
  readonly reservaId: string;
  readonly deQuien: string;
  /** También puede anular pagos. */
  readonly autoriza: boolean;
}

/** Lo que pasa después de anular, antes de confirmarlo. */
function consecuencias(movimiento: Movimiento, folio: Folio): string {
  const { tipo } = movimiento;
  const sobra = quedanAFavor(folio, saldosSin(folio, movimiento));
  return [
    `Queda en la cuenta como ${tipo === 'devolucion' ? 'anulada' : 'anulado'}. No se puede deshacer.`,
    ...(tipo === 'pago' ? ['Anularlo no devuelve el dinero.'] : []),
    ...(tipo === 'pago' && !devueltoDe(folio).esCero()
      ? ['Lo que ya se le devolvió al huésped sigue contando.']
      : []),
    ...(tipo === 'devolucion' ? ['Anularla no recupera el dinero.'] : []),
    ...(tipo === 'consumo' && !folio.admiteConsumos
      ? ['Ya no podrás anotarlo otra vez en esta cuenta.']
      : []),
    ...(tipo !== 'pago'
      ? sobra.map(
          ({ numero, saldo }) =>
            `Quedarán ${textoDinero(saldo.negar())} a favor ${estaDividida(folio) ? `de la ${nombreCuenta(numero)}` : 'del huésped'}.`,
        )
      : []),
  ].join(' ');
}

/** Un consumo o un pago que se anotó mal (#87): se anula entero, y si hace falta se anota otra vez. */
export function DialogoAnular({
  movimiento,
  reservaId,
  autoriza,
  ...de
}: PropiedadesDialogoAnular) {
  const { anotar, folio } = de;
  const { id, tipo, monto } = movimiento;
  const que = QUE_ANULA[tipo];
  const [motivo, setMotivo] = useState<MotivoAnulacion | null>(
    anotar.intento?.pedido.motivo ?? null,
  );
  const [revisar, setRevisar] = useState(false);
  const opciones = MOTIVOS.filter((m) => tipo !== 'consumo' || m !== 'medio-equivocado').map(
    (valor) => ({ valor, texto: TEXTO_MOTIVO[tipo][valor] }),
  );
  const porQueNo = movimiento.anulado
    ? 'ya-anulado'
    : !autoriza && pideAutorizacion(folio, movimiento)
      ? 'pide-autorizacion'
      : null;
  return (
    <DialogoAnotar
      {...de}
      que={que}
      titulo={`Anular ${tipo === 'devolucion' ? 'devolución' : tipo}`}
      pie={consecuencias(movimiento, folio)}
      boton={`Anular ${textoDinero(monto)}`}
      enviando="Anulando…"
      peligro
      yaNo={porQueNo && textoFallo(que, porQueNo, folio)}
      alEnviar={() => {
        if (motivo) anotar.enviar({ movimientoId: id, reservaId, tipo, motivo });
        else setRevisar(true);
        return motivo !== null;
      }}
    >
      <p tabIndex={-1} data-foco-inicial className="outline-none">
        Vas a anular <strong className="wrap-break-word">{nombreDe(movimiento)}</strong>, de{' '}
        {textoDinero(monto)}.
      </p>
      <GrupoOpciones
        titulo={tipo === 'devolucion' ? '¿Por qué la anulas?' : '¿Por qué lo anulas?'}
        enDos
        opciones={opciones}
        elegida={motivo}
        alElegir={setMotivo}
        error={
          revisar && !motivo
            ? `Elige por qué ${tipo === 'devolucion' ? 'la' : 'lo'} anulas`
            : undefined
        }
      />
    </DialogoAnotar>
  );
}
