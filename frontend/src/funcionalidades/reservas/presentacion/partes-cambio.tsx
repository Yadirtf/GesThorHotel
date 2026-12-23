import type { Fecha } from '@gesthor/dominio';
import { useEffect, useRef } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import { type CotizacionDeCambio, type ErrorCambio, esDudoso } from '../dominio/cambio';
import { textoFalloCambio, textoTotal } from './textos-cambio';

/** Lo que se le dice al huésped antes de guardar. */
export function TotalDelCambio({
  cotizacion,
  conFechas,
  empezada,
  yaSeDijo,
  hoy,
}: {
  readonly cotizacion: CotizacionDeCambio;
  readonly conFechas: boolean;
  readonly empezada: boolean;
  /** Ya se intentó guardar: el aviso de arriba dice qué hacer. */
  readonly yaSeDijo: boolean;
  readonly hoy: Fecha;
}) {
  const { titulo, detalle } = textoTotal(cotizacion, { conFechas, empezada }, hoy);
  const sigueIgual = cotizacion.total.esIgualA(cotizacion.totalAntes);
  const costara = conFechas && cotizacion.cancelarCuesta;
  // En pantallas bajas el total queda bajo el borde y parecería que elegir no hizo nada.
  const total = useRef<HTMLDivElement>(null);
  useEffect(() => {
    total.current?.scrollIntoView({ block: 'nearest' });
  }, [titulo]);
  return (
    <div ref={total} className="scroll-mb-32">
      <Aviso tono={sigueIgual && !costara ? 'info' : 'advertencia'} titulo={titulo}>
        {detalle ? <p>{detalle}</p> : null}
        {sigueIgual || yaSeDijo ? null : <p>Díselo antes de guardar.</p>}
      </Aviso>
    </div>
  );
}

/** Por qué no se puede, o qué pasó con lo que se mandó. */
export function FalloCambio({
  error,
  empezada,
  alGuardar,
  alReintentar,
}: {
  readonly error: ErrorCambio;
  readonly empezada: boolean;
  /** Falló al guardar, no al mirar si se podía. */
  readonly alGuardar: boolean;
  readonly alReintentar: () => void;
}) {
  const { titulo, detalle } = textoFalloCambio(error, empezada);
  if (!alGuardar) {
    const sePuedeReintentar = esDudoso(error) || error === 'muy-seguido';
    return (
      <Aviso tono="advertencia" titulo={titulo}>
        <p>{detalle}</p>
        {sePuedeReintentar ? (
          <Boton variante="secundario" className="mt-3" onClick={alReintentar}>
            Reintentar
          </Boton>
        ) : null}
      </Aviso>
    );
  }
  return (
    <ZonaEnfocada>
      {esDudoso(error) ? (
        <Aviso tono="advertencia" titulo="No sabemos si quedó el cambio">
          <p>No lo des por hecho todavía. Reintentar no lo hace dos veces.</p>
        </Aviso>
      ) : (
        <Aviso tono="advertencia" titulo={titulo}>
          <p>{detalle}</p>
        </Aviso>
      )}
    </ZonaEnfocada>
  );
}
