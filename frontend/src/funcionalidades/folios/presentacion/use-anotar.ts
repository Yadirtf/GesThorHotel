import { type Anotar as AnotarEn, type Pedido, useAnotarEn } from '@/compartido/ui/use-anotar';
import { useIntento } from '@/funcionalidades/intentos';

import type { ErrorAnotar, Folio, RespuestaAnotar } from '../dominio/folio';
import type { Cuenta } from './use-cuenta';

type Que = 'consumo' | 'pago' | 'devolucion' | 'anular' | 'dividir' | 'salir' | 'antes' | 'reabrir';
export type { Pedido };
export type Anotar<P extends Pedido> = AnotarEn<P, ErrorAnotar>;

/** Mandar algo a la cuenta de la reserva: la respuesta es la cuenta como quedó. */
export const useAnotar = <P extends Pedido>(
  { clave, lectura, refrescar, anotar }: Cuenta,
  que: Que,
  mandar: (pedido: P) => RespuestaAnotar,
  quedoEn: (folio: Folio, pedido: P) => boolean,
  yaAbierto = false,
): Anotar<P> =>
  useAnotarEn(
    { leido: lectura?.folio, leidoEn: lectura?.leidoEn ?? 0, refrescar, anotar },
    useIntento<P, ErrorAnotar>(clave, que),
    mandar,
    quedoEn,
    yaAbierto,
  );
