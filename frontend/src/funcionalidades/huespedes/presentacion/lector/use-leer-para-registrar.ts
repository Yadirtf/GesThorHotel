import { useEffect, useRef, useState } from 'react';

import type { DocumentoLeido } from '../../dominio/documento-leido';
import type { Encontrado } from '../../dominio/huespedes';
import { type HuespedEscrito, noEsDe } from '../../dominio/validar-huesped';
import { useCasosHuespedes } from '../contexto-huespedes';

export type Lectura = { readonly vez: number; readonly leido: DocumentoLeido } & (
  | { readonly tipo: 'lleno' | 'no-coincide' }
  | { readonly tipo: 'registrado'; readonly huesped: Encontrado }
);

export type PonerLeido = (leido: DocumentoLeido, como: { readonly desdeCero: boolean }) => void;

/** Busca a quien se leyó y llena sus datos, salvo que ya esté registrado o que lo escrito sea de otra persona. */
export function useLeerParaRegistrar(escrito: HuespedEscrito, alPoner: PonerLeido) {
  const casos = useCasosHuespedes();
  const [lectura, setLectura] = useState<Lectura | null>(null);
  const [buscando, setBuscando] = useState(false);
  // Mientras se busca se puede seguir escribiendo: se compara con lo que haya al terminar.
  const ahora = useRef<HuespedEscrito | null>(null);
  useEffect(() => {
    ahora.current = escrito;
  }, [escrito]);
  useEffect(
    () => () => {
      ahora.current = null;
    },
    [],
  );
  const poner = (leido: DocumentoLeido, desdeCero: boolean) => {
    alPoner(leido, { desdeCero });
    setLectura((previa) => ({ vez: (previa?.vez ?? 0) + 1, leido, tipo: 'lleno' }));
  };
  const leer = async (leido: DocumentoLeido) => {
    setLectura(null);
    setBuscando(true);
    const r = await casos.buscar(leido.numero);
    setBuscando(false);
    // Ya se tomó otro camino.
    if (!ahora.current) return;
    const huesped = r.ok
      ? r.valor.huespedes.find(({ documento }) => documento?.tipo === leido.tipo)
      : undefined;
    if (huesped) setLectura({ vez: 0, leido, tipo: 'registrado', huesped });
    else if (noEsDe(ahora.current, leido)) setLectura({ vez: 0, leido, tipo: 'no-coincide' });
    // Si no se pudo buscar, al guardar la API dirá si ya estaba.
    else poner(leido, false);
  };
  return {
    lectura,
    buscando,
    leer: (leido: DocumentoLeido) => void leer(leido),
    empezarCon: (leido: DocumentoLeido) => {
      poner(leido, true);
    },
  };
}
