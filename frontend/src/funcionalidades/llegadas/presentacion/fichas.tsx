import type { ReactNode } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { InsigniaEstado } from '@/compartido/ui/insignia-estado';
import { Ficha } from '@/compartido/ui/lista-fichas';
import type { TipoCalendario } from '@/funcionalidades/calendario';
import { quienEs } from '@/funcionalidades/reservas';
import type { Fecha } from '@gesthor/dominio';

import type { Estadia, Habitacion, Llegada, Movimiento, Salida } from '../dominio/turno';
import { ASPECTO, avisoDeSalida, datosDe, textoHasta, tituloDe } from './textos-llegadas';

/** A dónde se va desde una fila. */
export interface EnlacesFila {
  /** «Sin anticipo», si a quien llega le falta. */
  readonly marca: (reservaId: string) => ReactNode;
  /** null: quien mira no atiende las cuentas. */
  readonly enlaceCuenta: ((estadia: Estadia) => ReactNode) | null;
  /** null: quien mira no cambia el estado de las habitaciones. */
  readonly enlaceLimpieza: ((habitacion: Habitacion) => ReactNode) | null;
  readonly enlaceCambiar: (estadia: Estadia) => ReactNode;
}
export interface Comunes extends EnlacesFila {
  readonly tipos: readonly TipoCalendario[];
  readonly hoy: Fecha;
}

export function FichaLlegada({
  llegada,
  tipos,
  hoy,
  marca,
  enlaceCuenta,
  enlaceLimpieza,
  enlaceCambiar,
}: Comunes & { readonly llegada: Llegada }) {
  const { estadia, habitacion, preparacion } = llegada;
  const { texto, tono, icono } = ASPECTO[preparacion];
  // No se arregla limpiando: hay que darle otra.
  const pideOtra = preparacion === 'fuera-de-servicio' || preparacion === 'retirada';
  return (
    <Ficha
      accionDebajo
      titulo={tituloDe(llegada)}
      insignias={
        <>
          <InsigniaEstado tono={tono} icono={icono}>
            {texto}
          </InsigniaEstado>
          {marca(estadia.reservaId)}
        </>
      }
      detalles={[...datosDe(llegada, tipos), textoHasta(estadia, hoy), ...avisoDeSalida(llegada)]}
      accion={
        <>
          {pideOtra ? enlaceCambiar(estadia) : null}
          {preparacion === 'lista' || preparacion === 'retirada'
            ? null
            : enlaceLimpieza?.(habitacion)}
          {enlaceCuenta?.(estadia)}
        </>
      }
    />
  );
}

export function FichaSalida({
  salida,
  tipos,
  enlaceCuenta,
}: Comunes & { readonly salida: Salida }) {
  return (
    <Ficha
      accionDebajo
      titulo={tituloDe(salida)}
      detalles={[
        ...datosDe(salida, tipos),
        ...(salida.llegaOtro ? ['Hoy llega otro huésped a esta habitación.'] : []),
      ]}
      accion={enlaceCuenta?.(salida.estadia)}
    />
  );
}

export function FichaDeAyer({
  movimiento,
  tipos,
  hoy,
  enlaceCuenta,
  alNoLlego,
  buscando,
}: Comunes & {
  readonly movimiento: Movimiento;
  /** null: con PIN no se marca. */
  readonly alNoLlego: ((reservaId: string, habitacion: string) => void) | null;
  readonly buscando: boolean;
}) {
  const { estadia } = movimiento;
  return (
    <Ficha
      titulo={tituloDe(movimiento)}
      detalles={[...datosDe(movimiento, tipos), textoHasta(estadia, hoy)]}
      accion={
        <>
          {alNoLlego ? (
            <Boton
              variante="secundario"
              cargando={buscando}
              aria-label={`No llegó, reserva ${estadia.numero}, ${quienEs(estadia)}`}
              onClick={() => {
                alNoLlego(estadia.reservaId, movimiento.habitacion.numero);
              }}
            >
              No llegó
            </Boton>
          ) : null}
          {enlaceCuenta?.(estadia)}
        </>
      }
    />
  );
}
