import { useState } from 'react';

import type { PedidoDeConsumo, PedidoDePago, RespuestaAnotar } from '../dominio/folio';
import { alEnviar, alFallar, anotadoEn, enDuda, type Intento } from '../dominio/intento';
import type { Cuenta } from './use-cuenta';

/**
 * Mandar un consumo o un pago. Mientras no se sepa si quedó, se guarda el pedido entero: se reintenta el mismo, nunca
 * otro. Si aparece en la cuenta al volver a leerla, quedó.
 */
export function useAnotar<P extends PedidoDeConsumo | PedidoDePago>(
  { lectura, refrescar, anotar }: Cuenta,
  mandar: (pedido: P) => RespuestaAnotar,
) {
  const [abierto, setAbierto] = useState(false);
  const [intento, setIntento] = useState<Intento<P> | null>(null);
  const [visto, setVisto] = useState<string | null>(null);
  const quedo = anotadoEn(lectura?.folio ?? null, intento);
  const duda = !quedo && enDuda(intento, lectura?.leidoEn ?? 0);
  const enviando = intento?.error === null && !quedo;

  const enviar = async (pedido: P) => {
    setIntento((previo) => alEnviar(previo, pedido));
    const r = await mandar(pedido);
    if (r.ok) {
      await anotar(r.valor);
      return;
    }
    // Antes de releer: dentro del cambio de estado, la hora saldría después de la lectura que resuelve la duda.
    const ahora = Date.now();
    setIntento((previo) => previo && alFallar(previo, r.error, ahora));
    void refrescar();
  };

  return {
    abierto: abierto && !quedo,
    intento: quedo ? null : intento,
    enviando,
    /** No se sabe si quedó: no se puede mandar otra cosa. */
    duda,
    /** Lo recién anotado, hasta que se empiece otro. */
    hecho: quedo && intento && visto !== intento.pedido.movimientoId ? intento.pedido : null,
    abrir: () => {
      // Lo que estuvo en duda se retoma con su id: si el primer envío llega tarde, no se cobra dos veces.
      if (quedo || (!enviando && intento?.dudaDesde == null)) setIntento(null);
      setAbierto(true);
    },
    cerrar: () => {
      setAbierto(false);
    },
    olvidarHecho: () => {
      setVisto(intento?.pedido.movimientoId ?? null);
    },
    enviar: (pedido: P) => void enviar(pedido),
  };
}
export type Anotar<P extends PedidoDeConsumo | PedidoDePago> = ReturnType<typeof useAnotar<P>>;
