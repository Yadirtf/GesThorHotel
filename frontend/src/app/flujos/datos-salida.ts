import { exito, sumarDias } from '@gesthor/dominio';

import type { Manejadores } from './app-falsa';
import { llegadaDe } from './datos-check-in';
import { abrirCuenta, FOLIO, folioDe, renglon } from './datos-folios';
import { conReservas, HOY } from './datos-reservas';

// Datos de ejemplo de los flujos del check-out (solo pruebas).
export const SALIR = 'PUT /api/v1/reservas/{reservaId}/salida';
export const REABRIR = 'POST /api/v1/reservas/{reservaId}/salida/deshacer';
export const AYER = sumarDias(HOY, -1);
export const SUPERVISA = conReservas(
  ...['folios.gestionar', 'folios.anular_pagos', 'reservas.deshacer_llegada'],
);
export const cierreDe = (salidaId: string, haceMinutos = 0) => ({
  salidaId,
  registradaEn: new Date(Date.now() - haceMinutos * 60_000).toISOString(),
});
export const PAGADA = [
  renglon({ tipo: 'pago', concepto: null, medio: 'efectivo', monto: '180000.00' }),
];

/** Una cuenta en cero de quien sale hoy, y una API que recuerda si ya salió. */
export function abrirSalida(
  {
    cierre = null,
    movimientos = PAGADA,
    reserva = {},
  }: {
    readonly cierre?: ReturnType<typeof cierreDe> | null;
    readonly movimientos?: readonly ReturnType<typeof renglon>[];
    readonly reserva?: object;
  } = {},
  cambio: Manejadores = {},
) {
  const estado = { cierre };
  const folio = () =>
    folioDe(movimientos, { cierre: estado.cierre, admiteConsumos: estado.cierre === null });
  const app = abrirCuenta(
    {
      [FOLIO]: () => exito(folio()),
      [SALIR]: (cuerpo) => {
        estado.cierre = cierreDe((cuerpo as Record<'salidaId', string>).salidaId);
        return exito(folio());
      },
      [REABRIR]: () => {
        estado.cierre = null;
        return exito(folio());
      },
      ...cambio,
    },
    { entrada: AYER, salida: HOY, llegada: llegadaDe(), ...reserva },
  );
  return { ...app, estado, folio };
}
