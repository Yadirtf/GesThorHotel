import { type ReactNode, useState } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import type { AccesoListo } from '@/funcionalidades/acceso';
import {
  hoyEnElHotel,
  type PasoDeCheckIn,
  pasoDeCheckIn,
  type Reserva,
  useReservaPorId,
} from '@/funcionalidades/reservas';

import type { ErrorVer } from '../dominio/folio';
import { CuentaAbierta } from './cuenta-abierta';
import { TEXTO_VER } from './textos-anotar';
import { useCuenta } from './use-cuenta';
import { useTraslados } from './use-traslados';

export interface PropiedadesPaginaCuenta {
  readonly sede: AccesoListo['sede'];
  readonly reservaId: string;
  /** Entró con PIN: para cobrar se le pide la contraseña. null si ya entró con ella. */
  readonly alPedirContrasena: (() => void) | null;
  /** Se llegó a registrar un pago: el diálogo se abre solo, y se avisa para que sea una vez. null: solo a verla. */
  readonly alAbrirPago: (() => void) | null;
  readonly enlaceVolver: ReactNode;
  /** A hacer su check-in, o a anotar el que se olvidó. */
  readonly enlaceCheckIn: (reserva: Reserva, paso: PasoDeCheckIn) => ReactNode;
  readonly enlaceReservas: ReactNode;
}

/** La cuenta de una reserva: cuánto falta por pagar y por qué (#86). */
export function PaginaCuenta({
  sede,
  reservaId,
  alPedirContrasena,
  alAbrirPago,
  enlaceVolver,
  enlaceCheckIn,
  enlaceReservas,
}: PropiedadesPaginaCuenta) {
  const cuenta = useCuenta(sede.sedeId, reservaId);
  const reserva = useReservaPorId(sede.sedeId, reservaId, cuenta.lectura?.leidoEn);
  const folio = cuenta.lectura?.folio;
  const vista = useUltimaBuena(reserva.data);
  const error: ErrorVer | null =
    (folio ? null : cuenta.lectura?.error) ??
    (reserva.data?.ok === false ? reserva.data.error : null);
  const puede = sede.permisos.includes('folios.gestionar');
  const vePagador = puede && !alPedirContrasena && folio != null;
  const deEmpresa = useTraslados(sede.sedeId, reservaId, cuenta, vePagador);
  return (
    <>
      {enlaceVolver}
      {!puede ? (
        <NoAbre error="sin-permiso" accion={enlaceReservas} />
      ) : folio && vista ? (
        <CuentaAbierta
          {...{ cuenta, deEmpresa, folio, alPedirContrasena, alAbrirPago, enlaceReservas }}
          reserva={vista}
          supervisaSalidas={sede.permisos.includes('reservas.deshacer_llegada')}
          enlaceCheckIn={elQueFalta(vista, alPedirContrasena !== null, enlaceCheckIn)}
          puedeAnularPagos={sede.permisos.includes('folios.anular_pagos')}
        />
      ) : error ? (
        <NoAbre
          error={error}
          accion={
            error === 'no-encontrada' || error === 'sin-permiso' ? (
              enlaceReservas
            ) : (
              <Boton
                cargando={cuenta.cargando || reserva.isFetching}
                onClick={() => {
                  void cuenta.refrescar();
                  void reserva.refetch();
                }}
              >
                Reintentar
              </Boton>
            )
          }
        />
      ) : (
        <CargandoFichas etiqueta="Cargando la cuenta…" />
      )}
    </>
  );
}

/** Con PIN no se anota el que se olvidó. */
function elQueFalta(
  reserva: Reserva,
  conPin: boolean,
  enlace: PropiedadesPaginaCuenta['enlaceCheckIn'],
): ReactNode {
  const paso = pasoDeCheckIn(reserva, hoyEnElHotel());
  return paso === 'hacer' || (paso === 'olvidada' && !conPin) ? enlace(reserva, paso) : null;
}

/** Si falla al volver a leerla, la cuenta sigue abierta con la que había: cerrarla borraría lo que se acaba de anotar. */
function useUltimaBuena(leida: ReturnType<typeof useReservaPorId>['data']): Reserva | null {
  const [ultima, setUltima] = useState<Reserva | null>(null);
  const seFue =
    leida?.ok === false && (leida.error === 'no-encontrada' || leida.error === 'sin-permiso');
  const vale = seFue ? null : leida?.ok ? leida.valor : ultima;
  if (vale !== ultima) setUltima(vale);
  return vale;
}

function NoAbre({ error, accion }: { readonly error: ErrorVer; readonly accion: ReactNode }) {
  const { titulo, detalle } = TEXTO_VER[error];
  return (
    <EstadoVacio nivel={1} icono="campana" titulo={titulo} descripcion={detalle} accion={accion} />
  );
}
