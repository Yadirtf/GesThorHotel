import { useEffect, useRef, useState } from 'react';

import type { CedulaLeida } from '../../dominio/cedula-leida';
import type { Encontrado } from '../../dominio/huespedes';
import { type HuespedEscrito, noEsDe } from '../../dominio/validar-huesped';
import { useCasosHuespedes } from '../contexto-huespedes';

export type Lectura = { readonly vez: number; readonly cedula: CedulaLeida } & (
  | { readonly tipo: 'lleno' | 'no-coincide' }
  | { readonly tipo: 'registrado'; readonly huesped: Encontrado }
);

export type PonerCedula = (cedula: CedulaLeida, como: { readonly desdeCero: boolean }) => void;

/** Busca a quien se leyó y llena sus datos, salvo que ya esté registrado o que lo escrito sea de otra persona. */
export function useLeerParaRegistrar(escrito: HuespedEscrito, alPoner: PonerCedula) {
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
  const poner = (cedula: CedulaLeida, desdeCero: boolean) => {
    alPoner(cedula, { desdeCero });
    setLectura((previa) => ({ vez: (previa?.vez ?? 0) + 1, cedula, tipo: 'lleno' }));
  };
  const leer = async (cedula: CedulaLeida) => {
    setLectura(null);
    setBuscando(true);
    const r = await casos.buscar(cedula.numero);
    setBuscando(false);
    // Ya se tomó otro camino.
    if (!ahora.current) return;
    const huesped = r.ok
      ? r.valor.huespedes.find(({ documento }) => documento?.tipo === 'cc')
      : undefined;
    if (huesped) setLectura({ vez: 0, cedula, tipo: 'registrado', huesped });
    else if (noEsDe(ahora.current, cedula)) setLectura({ vez: 0, cedula, tipo: 'no-coincide' });
    // Si no se pudo buscar, al guardar la API dirá si ya estaba.
    else poner(cedula, false);
  };
  return {
    lectura,
    buscando,
    leer: (cedula: CedulaLeida) => void leer(cedula),
    empezarCon: (cedula: CedulaLeida) => {
      poner(cedula, true);
    },
  };
}
