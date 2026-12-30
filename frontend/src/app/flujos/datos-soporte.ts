// Datos de los flujos de dar soporte a un hotel (#118). Solo para pruebas.
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { exito } from '@gesthor/dominio';

import { PERMISOS_DE } from '../menu/apoyo-permisos';
import type { Manejadores } from './app-falsa';
import { conClientes } from './datos-clientes';
import { SEDE_A, SEDE_B } from './datos-equipo';

export const ENTRAR = 'POST /api/v1/consola/soporte';
export const SALIR = 'POST /api/v1/consola/soporte/cierre';
export const ACCESO = 'GET /api/v1/mi-acceso';
export const ACCESO_ID = '90000000-0000-4000-8000-000000000001';

export const accesoSoporte = (sedes = 1) => ({
  miembroId: ACCESO_ID,
  esDueno: false,
  sedes: [
    { sedeId: SEDE_A, nombre: 'Centro' },
    { sedeId: SEDE_B, nombre: 'Playa' },
  ]
    .slice(0, sedes)
    .map((s) => ({ ...s, rol: 'soporte', permisos: PERMISOS_DE.soporte, modulos: [] })),
});

/** Quien administra GesThorHotel, con el acceso al hotel mientras dure la visita. */
export const conSoporte = (otros: Manejadores = {}): Manejadores =>
  conClientes({
    [ACCESO]: () => exito(accesoSoporte()),
    [ENTRAR]: () =>
      exito({
        accesoId: ACCESO_ID,
        tokenAcceso: 'soporte',
        venceEn: '2026-12-30T12:30:00.000Z',
        hotel: 'Hotel Sol SAS',
      }),
    [SALIR]: () => exito(undefined),
    ...otros,
  });

export const abrirDialogo = async () => {
  await userEvent.click(await screen.findByRole('button', { name: 'Entrar como el hotel' }));
  return screen.findByRole('dialog', { name: '¿Entrar a ver Hotel Sol SAS?' });
};
export const llenar = async (motivo = 'La caja del martes no cuadra') => {
  const dialogo = within(await abrirDialogo());
  await userEvent.type(dialogo.getByLabelText(/¿Por qué entras\?/), motivo);
  await userEvent.type(dialogo.getByLabelText(/Tu contraseña/), 'mi clave segura');
  await userEvent.type(dialogo.getByLabelText(/Código de tu app/), '123456');
  await userEvent.click(dialogo.getByRole('button', { name: 'Entrar a mirar' }));
};
export const franja = () => screen.findByRole('region', { name: 'Acceso de soporte' });
export const salir = async () => {
  await userEvent.click(
    await screen.findByRole('button', { name: 'Salir de Hotel Sol SAS y volver a la consola' }),
  );
};
