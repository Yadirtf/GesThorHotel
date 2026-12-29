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
  readonly enlaceCuenta: ((estadia: Estadia, alCheckOut?: boolean) => ReactNode) | null;
  /** null: quien mira no cambia el estado de las habitaciones. */
  readonly enlaceLimpieza: ((habitacion: Habitacion) => ReactNode) | null;
  /** Hacer su check-in, o ver el que ya tiene. */
  readonly enlaceCheckIn: (estadia: Estadia, principal: boolean) => ReactNode;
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
  enlaceCheckIn,
}: Comunes & { readonly llegada: Llegada }) {
  const { estadia, habitacion, preparacion } = llegada;
  if (estadia.alojado) {
    return (
      <Ficha
        accionDebajo
        titulo={tituloDe(llegada)}
        insignias={
          <InsigniaEstado tono="exito" icono="cama">
            Alojado
          </InsigniaEstado>
        }
        detalles={[...datosDe(llegada, tipos), textoHasta(estadia, hoy)]}
        accion={
          <>
            {enlaceCuenta?.(estadia)}
            {enlaceCheckIn(estadia, false)}
          </>
        }
      />
    );
  }
  const { texto, tono, icono } = ASPECTO[preparacion];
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
          {enlaceCheckIn(estadia, preparacion === 'lista')}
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
  enlaceCheckIn,
}: Comunes & { readonly salida: Salida }) {
  const { estadia } = salida;
  const { alojado, yaSalio } = estadia;
  return (
    <Ficha
      accionDebajo
      titulo={tituloDe(salida)}
      atenuada={yaSalio}
      insignias={
        yaSalio ? (
          <InsigniaEstado tono="neutro" icono="check">
            Ya salió
          </InsigniaEstado>
        ) : null
      }
      detalles={[
        ...datosDe(salida, tipos),
        ...(salida.llegaOtro ? ['Hoy llega otro huésped a esta habitación.'] : []),
      ]}
      accion={
        <>
          {alojado ? null : enlaceCheckIn(estadia, false)}
          {enlaceCuenta?.(estadia, alojado && !yaSalio)}
        </>
      }
    />
  );
}

export function FichaDeAyer({
  movimiento,
  tipos,
  hoy,
  enlaceCuenta,
  enlaceCheckIn,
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
          {enlaceCheckIn(estadia, false)}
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
