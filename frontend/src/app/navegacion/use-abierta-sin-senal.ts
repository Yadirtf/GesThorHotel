import { useEffect, useRef, useState } from 'react';

import { useAcceso } from '@/funcionalidades/acceso';
import type { ListaGuardada } from '@/funcionalidades/limpieza';
import { useSesion } from '@/funcionalidades/sesion';

import { useListaPropia } from './use-lista-propia';
import { useSinSesionAun } from './use-sin-sesion-aun';

const REINTENTO_MS = 30_000;
type Motivo = NonNullable<ReturnType<typeof useSinSesionAun>>;

export interface AbiertaSinSenal {
  /** Por qué se muestra lo guardado; null si ya se puede abrir la pantalla de verdad. */
  readonly motivo: Motivo | null;
  readonly lista: ListaGuardada | null | undefined;
  /** Se abrió con lo guardado; y si ya había sesión la última vez que se miró. */
  readonly seguia: 'sin-sesion' | 'con-sesion' | null;
}

/** Limpieza sin señal (#104): lo guardado sigue a la vista hasta saber quién es y a qué sedes entra. */
export function useAbiertaSinSenal(): AbiertaSinSenal {
  const { sesion } = useSesion();
  const acceso = useAcceso();
  const sinSesion = useSinSesionAun();
  const lista = useListaPropia();
  const [seguia, setSeguia] = useState<AbiertaSinSenal['seguia']>(null);
  const conSesion = sesion.estado === 'activa';

  let motivo: Motivo | null = sinSesion;
  if (conSesion && lista && acceso.estado === 'error') {
    motivo = acceso.error.tipo === 'sin-conexion' ? 'sin-senal' : 'servicio';
  } else if (conSesion && lista && acceso.estado === 'cargando' && seguia) motivo = 'sin-senal';

  const ahora = conSesion ? 'con-sesion' : 'sin-sesion';
  const debe = seguia === 'sin-sesion' || (seguia === null && motivo) ? ahora : seguia;
  if (debe !== seguia) setSeguia(debe);

  const reintentar = conSesion && acceso.estado === 'error' ? acceso.reintentar : null;
  useReintento(reintentar);
  return { motivo, lista, seguia };
}

/** Al volver la señal y cada tanto, mientras haya algo que reintentar. */
function useReintento(reintentar: (() => void) | null): void {
  const actual = useRef(reintentar);
  useEffect(() => {
    actual.current = reintentar;
  });
  const falta = reintentar !== null;
  useEffect(() => {
    if (!falta) return;
    const intentar = () => actual.current?.();
    const reloj = setInterval(intentar, REINTENTO_MS);
    window.addEventListener('online', intentar);
    return () => {
      clearInterval(reloj);
      window.removeEventListener('online', intentar);
    };
  }, [falta]);
}
