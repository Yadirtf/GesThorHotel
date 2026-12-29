import type { Dinero } from '@gesthor/dominio';

import { Aviso } from '@/compartido/ui/aviso';
import { AvisoSaldoCambio } from '@/compartido/ui/aviso-saldo-cambio';
import { textoDinero } from '@/compartido/ui/dinero-escrito';

import { DialogoAnotar } from './dialogo-anotar';
import { ParaCual } from './para-cual-empresa';
import { QueCuenta } from './que-cuenta';
import { textoFalloAnotar } from './textos-anotar';
import { DE_EMPRESA } from './textos-empresa';
import { type LoQueSePasa, usePasar } from './use-pasar';

const CUAL = {
  pregunta: '¿Cuál cuenta pasas?',
  saldo: (saldo: Dinero) => `Falta ${textoDinero(saldo)}`,
  unica: 'Pasa la',
};

/** Lo que falta pasa entero a deberlo la empresa: al huésped no se le cobra (#101). */
export function DialogoPasar({ deQuien, ...de }: LoQueSePasa & { readonly deQuien: string }) {
  const { anotar, folio, traslados } = de;
  const pasa = usePasar(de);
  const { cuenta, monto, visto, consumos } = pasa;
  return (
    <DialogoAnotar
      que="pasar"
      titulo="Pasar la cuenta a una empresa"
      deQuien={deQuien}
      pie="La empresa queda debiendo lo que falta y al huésped no se le cobra. Solo el dueño o el administrador puede deshacerlo."
      boton={monto && pasa.paga ? `Pasar ${textoDinero(monto)}` : 'Pasar la cuenta'}
      enviando="Pasando…"
      anotar={anotar}
      folio={pasa.folio}
      yaNo={pasa.posibles.length > 0 ? null : DE_EMPRESA['nada-por-pasar']}
      alEnviar={pasa.confirmar}
    >
      <AvisoSaldoCambio saldo={visto} {...textoFalloAnotar('saldo-cambio', pasa.folio)} />
      <QueCuenta
        {...{ cuenta, folio, textos: CUAL }}
        posibles={pasa.posibles}
        alElegir={pasa.elegirCuenta}
        error={pasa.errorCuenta}
      />
      {cuenta === null ? null : (
        <ParaCual
          {...{ cuenta, traslados }}
          paga={pasa.paga}
          alElegir={pasa.elegirEmpresa}
          error={pasa.errorEmpresa}
        />
      )}
      {monto && pasa.paga ? (
        <p>
          Pasa <strong className="tabular-nums">{textoDinero(monto)}</strong>, todo lo que falta.
        </p>
      ) : null}
      {consumos && pasa.paga ? (
        <Aviso tono="info" titulo={`Incluye ${textoDinero(consumos)} en consumos`}>
          <p>Si los paga el huésped, vuelve y divide la cuenta primero.</p>
        </Aviso>
      ) : null}
    </DialogoAnotar>
  );
}
