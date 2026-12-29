import type { Resultado } from '@gesthor/dominio';
import { useEffect, useRef, useState } from 'react';

import { alEnviar, alFallar, enDuda, type Intento } from '../dominio/intento';

/** Lo que se manda: su id dice de qué renglón se trata, y repetirlo no lo anota dos veces. */
export interface Pedido {
  readonly movimientoId: string;
}

/** Dónde queda lo que se anota: `L` es lo que se lee y `R`, lo que responde la API al anotar. */
export interface DondeSeAnota<L, R> {
  /** Lo último que se pudo leer. */
  readonly leido: L | null | undefined;
  readonly leidoEn: number;
  readonly refrescar: () => Promise<unknown>;
  /** Cómo quedó, sin volver a preguntar. */
  readonly anotar: (respuesta: R) => Promise<void>;
}

/** El último intento, donde no se pierda al salir de la página. */
export interface IntentoGuardado<P extends Pedido, E extends string> {
  readonly intento: Intento<P, E> | null;
  readonly guardar: (intento: Intento<P, E> | null) => void;
  /** Lo que responde la API solo cambia su propio intento, y no lo revive si ya se cerró la sesión. */
  readonly resolver: (pedido: P, cambio: (intento: Intento<P, E>) => Intento<P, E>) => void;
}

/**
 * Mandar algo que no se edita: un consumo, un pago, una anulación. Mientras no se sepa si quedó, se guarda el pedido entero: se
 * reintenta el mismo, nunca otro. Si aparece al volver a leer, quedó.
 */
export function useAnotarEn<P extends Pedido, L, R, E extends string>(
  { leido, leidoEn, refrescar, anotar }: DondeSeAnota<L, R>,
  { intento, guardar, resolver }: IntentoGuardado<P, E>,
  mandar: (pedido: P) => Promise<Resultado<R, E>>,
  quedoEn: (leido: L, pedido: P) => boolean,
  yaAbierto = false,
) {
  const [abierto, setAbierto] = useState(yaAbierto);
  const [visto, setVisto] = useState<string | null>(null);
  const quedo =
    intento !== null &&
    (intento.quedo === true || (leido != null && quedoEn(leido, intento.pedido)));
  const duda = !quedo && enDuda(intento, leidoEn);
  const enviando = intento?.error === null && !quedo;

  // Lo que quedó ya se dijo: al volver a la página no es noticia.
  const alIrse = useRef<() => void>(() => undefined);
  useEffect(() => {
    alIrse.current = () => {
      if (quedo) guardar(null);
    };
  });
  useEffect(
    () => () => {
      alIrse.current();
    },
    [],
  );

  const enviar = async (pedido: P) => {
    guardar(alEnviar(intento, pedido));
    const r = await mandar(pedido);
    if (r.ok) {
      await anotar(r.valor);
      resolver(pedido, (previo) => ({ ...previo, quedo: true }));
      return;
    }
    const ahora = Date.now();
    resolver(pedido, (previo) => alFallar(previo, r.error, ahora));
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
      if (quedo || (!enviando && !duda && (otro || intento?.dudaDesde == null))) guardar(null);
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

export interface Anotar<P extends Pedido, E extends string = string> {
  readonly abierto: boolean;
  readonly intento: Intento<P, E> | null;
  readonly enviando: boolean;
  readonly duda: boolean;
  readonly hecho: P | null;
  readonly abrir: (otro?: boolean) => void;
  readonly cerrar: () => void;
  readonly olvidarHecho: () => void;
  readonly enviar: (pedido: P) => void;
}
