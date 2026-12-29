import type { ReactNode } from 'react';

import { textoNoches } from '@/compartido/dominio/textos-cantidad';
import { textoDinero } from '@/compartido/ui/dinero-escrito';
import { hoyEnElHotel } from '@/funcionalidades/reservas';

import { cargosPorRepartir, estaDividida } from '../dominio/cuentas';
import type { Folio } from '../dominio/folio';
import { type LoQueSeQuita, type PedidoDeSalirAntes, siSeFueraHoy } from '../dominio/salir-antes';
import { DialogoAnotar } from './dialogo-anotar';
import { textoSaldos } from './textos-cuentas';
import { DE_SALIDA } from './textos-salida';
import type { Anotar } from './use-anotar';

/** Se va antes de lo reservado: se le dice cuánto queda antes de quitar nada (#102). */
export function DialogoSalirAntes({
  reservaId,
  devuelve,
  ...de
}: {
  readonly reservaId: string;
  /** Quien mira puede registrar la devolución de lo que quede a favor. */
  readonly devuelve: boolean;
  readonly anotar: Anotar<PedidoDeSalirAntes>;
  readonly folio: Folio;
  readonly deQuien: string;
}) {
  const { anotar, folio } = de;
  const queda = siSeFueraHoy(folio);
  // Lo que no se sabe si quedó se repite igual.
  const enDuda = anotar.duda ? (anotar.intento?.pedido ?? null) : null;
  const quita = enDuda?.quita ?? queda?.quita ?? 0;
  return (
    <DialogoAnotar
      {...de}
      que="antes"
      titulo="¿Se va hoy?"
      pie="Los consumos no cambian. Esto no se deshace: si al final se queda, alarga la estadía en el calendario, si la habitación sigue libre y al precio de ese día."
      peligro
      boton={`Quitar ${textoNoches(quita)}`}
      enviando="Quitando noches…"
      yaNo={queda || enDuda ? null : DE_SALIDA['salida-nada-por-quitar']}
      alEnviar={() => {
        if (enDuda) {
          anotar.enviar(enDuda);
          return true;
        }
        if (!queda) return false;
        const { salida, total: totalVisto } = queda;
        const visto = { salida, totalVisto, versionVista: folio.version, quita: queda.quita };
        anotar.enviar({ movimientoId: crypto.randomUUID(), reservaId, ...visto });
        return true;
      }}
    >
      {queda ? <ComoQueda {...{ folio, queda, devuelve }} /> : null}
    </DialogoAnotar>
  );
}

function ComoQueda({
  folio,
  queda,
  devuelve,
}: {
  readonly folio: Folio;
  readonly queda: LoQueSeQuita;
  readonly devuelve: boolean;
}) {
  const { quita, quedan, total, salida } = queda;
  return (
    <>
      <div role="status" className="rounded-control bg-superficie-alterna p-4">
        <p className="text-detalle text-texto-suave">Así queda la cuenta</p>
        <p className="font-semibold tabular-nums">
          {estaDividida(folio)
            ? textoSaldos(queda.cuentas, cargosPorRepartir(folio), false)
            : textoQueda(queda)}
        </p>
        {!devuelve && queda.cuentas.some(({ saldo }) => saldo.esNegativo()) ? (
          <p className="mt-2">
            La devolución la registra el dueño o el administrador. Avísale antes de seguir: sin ella
            no se puede hacer el check-out.
          </p>
        ) : null}
      </div>
      <dl className="space-y-2">
        <Dato que="Se quitan">{textoNoches(quita)}</Dato>
        <Dato que="Paga">{textoNoches(quedan)}</Dato>
        <Dato que="Hospedaje">
          Pasa de {textoDinero(folio.alojamiento)} a <strong>{textoDinero(total)}</strong>
        </Dato>
      </dl>
      {salida > hoyEnElHotel() ? (
        <p>Llegó hoy: paga esta noche. La habitación queda libre desde mañana.</p>
      ) : null}
    </>
  );
}

function textoQueda({ saldo }: LoQueSeQuita): string {
  if (saldo.esCero()) return 'Todo pagado.';
  return saldo.esNegativo()
    ? `A favor del huésped: ${textoDinero(saldo.negar())}.`
    : `Falta por pagar ${textoDinero(saldo)}.`;
}

const Dato = ({ que, children }: { readonly que: string; readonly children: ReactNode }) => (
  <div className="flex flex-wrap justify-between gap-x-4">
    <dt className="text-texto-suave">{que}</dt>
    <dd className="tabular-nums">{children}</dd>
  </div>
);
