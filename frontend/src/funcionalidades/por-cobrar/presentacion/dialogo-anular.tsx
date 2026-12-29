import { useState } from 'react';

import { textoDinero } from '@/compartido/ui/dinero-escrito';
import { GrupoOpciones } from '@/compartido/ui/grupo-opciones';
import type { Anotar } from '@/compartido/ui/use-anotar';

import { type LoPagado, type MotivoDePago, MOTIVOS } from '../dominio/estado-de-cuenta';
import type { ErrorAnotar, PedidoDeAnulacion } from '../dominio/pago-de-empresa';
import { MarcoPago } from './marco-pago';
import { enFrase, TEXTO_MOTIVO } from './textos-estado';
import { type DeudaAqui, QUE_ANULA, textoFallo } from './textos-pago';

const PIE = {
  pago: 'Queda a la vista como anulado y no se puede deshacer. No devuelve el dinero. Sale de la caja que lo recibió; si esa caja ya cerró, el cierre no cambia y se ve que se anuló después.',
  retencion: 'Queda a la vista como anulada y no se puede deshacer.',
};

/** Un pago o una retención que se registró mal: se anula entero y, si hace falta, se registra otra vez. */
export function DialogoAnular({
  anotar,
  cual,
  aqui,
  companiaId,
}: {
  readonly anotar: Anotar<PedidoDeAnulacion, ErrorAnotar>;
  readonly cual: LoPagado;
  readonly aqui: DeudaAqui;
  readonly companiaId: string;
}) {
  const { clase, id, monto } = cual;
  const [motivo, setMotivo] = useState<MotivoDePago | null>(anotar.intento?.pedido.motivo ?? null);
  const [revisar, setRevisar] = useState(false);
  const que = QUE_ANULA[clase];
  const lo = clase === 'pago' ? 'lo' : 'la';
  return (
    <MarcoPago
      {...{ que, anotar, aqui }}
      textos={{
        ...{ titulo: `Anular ${clase === 'pago' ? 'pago' : 'retención'}`, pie: PIE[clase] },
        ...{ boton: `Anular ${textoDinero(monto)}`, enviando: 'Anulando…', peligro: true },
      }}
      yaNo={cual.deshecho ? textoFallo(que, 'ya-anulado', aqui) : null}
      listo
      alEnviar={() => {
        if (motivo) anotar.enviar({ movimientoId: id, companiaId, motivo });
        else setRevisar(true);
        return motivo !== null;
      }}
    >
      <p tabIndex={-1} data-foco-inicial={anotar.intento ? undefined : ''} className="outline-none">
        Vas a anular <strong>{enFrase(cual)}</strong>, de {textoDinero(monto)}. {aqui.empresa}{' '}
        vuelve a deber ese valor.
      </p>
      <GrupoOpciones
        titulo={`¿Por qué ${lo} anulas?`}
        enDos
        opciones={MOTIVOS[clase].map((valor) => ({ valor, texto: TEXTO_MOTIVO[clase][valor] }))}
        elegida={motivo}
        alElegir={setMotivo}
        error={revisar && !motivo ? `Elige por qué ${lo} anulas` : undefined}
      />
    </MarcoPago>
  );
}
