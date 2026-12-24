import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { grupoDe } from './datos-grupos';
import { ANDINOS } from './datos-huespedes';

/** Pasos y datos de un grupo por el que responde una empresa (#246). */
export const NUEVO = '/reservas/grupos/nuevo';
export const DE_ANDINOS = { companiaId: ANDINOS.companiaId, responsableId: null };
export const suyo = (archivada = false, reservas = 2) => ({
  ...grupoDe(reservas, 'Transportes Andinos'),
  empresa: { companiaId: ANDINOS.companiaId, nit: '900123456-8', archivada },
});
export const tocar = async (nombre: string | RegExp, veces = 1) => {
  for (let i = 0; i < veces; i++) {
    await userEvent.click(await screen.findByRole('button', { name: nombre }));
  }
};
export const dosDobles = () => tocar('Agregar: Habitaciones, Doble', 2);
export const deEmpresa = async () =>
  userEvent.click(await screen.findByRole('radio', { name: 'Una empresa o agencia' }));
export const andinos = async () => {
  await deEmpresa();
  await tocar('Elegir Transportes Andinos');
};
