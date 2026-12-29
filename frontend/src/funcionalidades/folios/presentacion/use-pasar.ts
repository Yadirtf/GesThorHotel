import { Dinero } from '@gesthor/dominio';
import { useState } from 'react';

import { useSaldoVisto } from '@/compartido/ui/use-saldo-visto';

import { cargosPorRepartir, partesDe, soloDe } from '../dominio/cuentas';
import type { Folio } from '../dominio/folio';
import {
  type EmpresaQuePaga,
  type PedidoDeTraslado,
  quienPaga,
  type Traslados,
  vigenteDe,
} from '../dominio/traslado';
import { lasQuePasan } from './pasar-a-empresa';
import { useQueCuenta } from './que-cuenta';
import type { Anotar } from './use-anotar';

export interface LoQueSePasa {
  readonly anotar: Anotar<PedidoDeTraslado>;
  readonly folio: Folio;
  readonly traslados: Traslados;
  readonly reservaId: string;
  readonly elige: boolean;
}

/** Lo que consumió, si va junto con el hospedaje: a veces la empresa solo paga la habitación. */
function consumosDe(folio: Folio, cuenta: number): Dinero | null {
  const parte = (deConsumos: boolean) =>
    cargosPorRepartir(folio)
      .filter(({ consumoId }) => (consumoId !== null) === deConsumos)
      .reduce(
        (suma, c) => suma.sumar(partesDe(c.monto, c.porcentajes)[cuenta - 1] ?? Dinero.cero()),
        Dinero.cero(),
      );
  const consumos = parte(true);
  return consumos.esCero() || parte(false).esCero() ? null : consumos;
}

export function usePasar({ anotar, folio, traslados, reservaId, elige }: LoQueSePasa) {
  const previo = anotar.intento?.pedido;
  const posibles = lasQuePasan(folio, traslados, elige);
  // Lo que no se sabe si quedó se manda igual: la misma cuenta, a la misma empresa.
  const enviada = anotar.duda || anotar.enviando ? previo : undefined;
  const cual = useQueCuenta({ enviada: enviada?.cuenta ?? null, posibles, deAntes: null });
  const cuenta = enviada?.cuenta ?? cual.cuenta;
  const [movimientoId] = useState(() => previo?.movimientoId ?? crypto.randomUUID());
  const [elegida, setEmpresa] = useState<EmpresaQuePaga | null>(null);
  const [revisar, setRevisar] = useState(false);
  const suya = cuenta === null ? folio : soloDe(folio, cuenta);
  const { saldo } = suya;
  const paga = (enviada && { ...enviada, nit: null }) ?? quienPaga(traslados, cuenta) ?? elegida;
  const visto = useSaldoVisto(saldo, {
    ...{ de: cuenta, alRetomar: previo?.saldoVisto },
    yaSeDice: anotar.enviando || anotar.intento?.error === 'saldo-cambio',
  });
  const falta = cuenta === null || saldo.esCero() || saldo.esNegativo() ? null : saldo;
  const monto = falta ?? enviada?.saldoVisto ?? null;
  const consumos =
    cuenta === null || vigenteDe(traslados, cuenta) ? null : consumosDe(folio, cuenta);
  return {
    ...{ posibles, cuenta, paga, visto, monto, folio: suya },
    elegirCuenta: cual.setElegida,
    elegirEmpresa: setEmpresa,
    /** null también si ya se pagó una parte: no se sabe de cuál. */
    consumos: monto && consumos && !consumos.esMayorQue(monto) ? consumos : null,
    errorCuenta: revisar && cuenta === null ? 'Elige cuál cuenta pasas' : undefined,
    errorEmpresa: revisar && !paga ? 'Elige a cuál empresa' : undefined,
    confirmar: (): boolean => {
      if (!visto.reconocer()) return false;
      if (cuenta !== null && monto && paga) {
        const { companiaId, razonSocial } = paga;
        anotar.enviar({
          ...{ movimientoId, reservaId, cuenta, companiaId, razonSocial, saldoVisto: monto },
        });
        return true;
      }
      setRevisar(true);
      return false;
    },
  };
}
