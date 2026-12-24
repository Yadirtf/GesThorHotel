import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { exito } from '@gesthor/dominio';

import type { Manejadores } from './app-falsa';
import { tocar } from './apoyo-cancelar';
import {
  abrirCuenta,
  ANULAR_PAGO,
  DEVOLUCION,
  FOLIO,
  folioDe,
  inversoDe,
  renglon,
} from './datos-folios';
import { conReservas } from './datos-reservas';

// Apoyo de los flujos de devolver dinero (solo pruebas).
export const pago = (monto: string, cuenta = 1) =>
  renglon({ tipo: 'pago', concepto: null, medio: 'nequi', monto, cuenta });
/** Pagó $ 240.000 por una noche de $ 180.000: tiene $ 60.000 a favor. */
export const DE_MAS = pago('240000.00');
export const tarjeta = (nombre: string) => screen.findByRole('region', { name: nombre });
export const enDialogo = async () => within(await screen.findByRole('dialog'));
export const elegir = async (nombre: string | RegExp) => {
  await userEvent.click((await enDialogo()).getByRole('radio', { name: nombre }));
};
export const escribir = async (valor: string) => {
  const campo = (await enDialogo()).getByLabelText(/Cuánto se le devolvió/);
  await userEvent.clear(campo);
  await userEvent.type(campo, valor);
};

/** Una API que guarda la devolución como un pago en contra, y la anula. */
export function abrir(cambio: Manejadores = {}) {
  const movimientos = [DE_MAS];
  return abrirCuenta({
    ...conReservas('folios.gestionar', 'folios.anular_pagos'),
    [FOLIO]: () => exito(folioDe([...movimientos])),
    [DEVOLUCION]: (cuerpo) => {
      const { movimientoId, monto, medio } = cuerpo as Record<string, string>;
      movimientos.push({ ...pago(`-${monto ?? ''}`), id: movimientoId ?? '', medio: medio ?? '' });
      return exito(folioDe([...movimientos]));
    },
    [ANULAR_PAGO]: (cuerpo) => {
      const original = movimientos.at(-1) ?? DE_MAS;
      const inverso = inversoDe(original, (cuerpo as { motivo: string }).motivo);
      movimientos.push({ ...inverso, monto: original.monto.replace('-', '') });
      return exito(folioDe([...movimientos]));
    },
    ...cambio,
  });
}
export const devolver = async () => {
  await tocar('Registrar devolución');
  await elegir('Efectivo');
  await tocar(/^Registrar \$/);
};
