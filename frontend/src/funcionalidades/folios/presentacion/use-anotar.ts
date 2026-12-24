import { useState } from 'react';

import type { Folio, RespuestaAnotar } from '../dominio/folio';
import { alEnviar, alFallar, anotadoEn, enDuda, type Intento } from '../dominio/intento';
import type { Cuenta } from './use-cuenta';

/** Lo que se manda: su id dice de qué renglón se trata. */
export interface Pedido {
  readonly movimientoId: string;
}

/**
 * Mandar un consumo, un pago o una anulación. Mientras no se sepa si quedó, se guarda el pedido entero: se reintenta el mismo, nunca
 * otro. Si aparece en la cuenta al volver a leerla, quedó.
 */
export function useAnotar<P extends Pedido>(
  { lectura, refrescar, anotar }: Cuenta,
  mandar: (pedido: P) => RespuestaAnotar,
  quedoEn: (folio: Folio, pedido: P) => boolean = anotadoEn,
  yaAbierto = false,
) {
  const [abierto, setAbierto] = useState(yaAbierto);
  const [intento, setIntento] = useState<Intento<P> | null>(null);
  const [visto, setVisto] = useState<string | null>(null);
  const folio = lectura?.folio;
  const quedo =
    intento !== null && (intento.quedo === true || (!!folio && quedoEn(folio, intento.pedido)));
  const duda = !quedo && enDuda(intento, lectura?.leidoEn ?? 0);
  const enviando = intento?.error === null && !quedo;

  const enviar = async (pedido: P) => {
    setIntento((previo) => alEnviar(previo, pedido));
    const r = await mandar(pedido);
    if (r.ok) {
      await anotar(r.valor);
      setIntento((previo) => (previo?.pedido === pedido ? { ...previo, quedo: true } : previo));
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
    hecho: quedo && visto !== intento.pedido.movimientoId ? intento.pedido : null,
    /** `otro`: es de un renglón distinto al del último intento. */
    abrir: (otro = false) => {
      // Lo que estuvo en duda se retoma con su id: si el primer envío llega tarde, no se cobra dos veces.
      if (otro || quedo || (!enviando && intento?.dudaDesde == null)) setIntento(null);
      setAbierto(true);
    },
    cerrar: () => {
      setAbierto(false);
    },
    olvidarHecho: () => {
      // Lo que no se sabe si quedó no se olvida: al reintentarlo hay que decir que sí.
      if (quedo) setVisto(intento.pedido.movimientoId);
    },
    enviar: (pedido: P) => void enviar(pedido),
  };
}
export type Anotar<P extends Pedido> = ReturnType<typeof useAnotar<P>>;
