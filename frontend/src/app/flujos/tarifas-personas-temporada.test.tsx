import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { exito } from '@gesthor/dominio';

import { renderizarApp } from './app-falsa';
import { CENTRO, matrimonial } from './datos-habitaciones';
import { conTarifas, FAMILIAR, FIN_DE_ANO, finDeAno, TARIFAS } from './datos-tarifas';

const GUARDAR = 'PATCH /api/v1/tarifas';
const campo = (nombre: string) => screen.findByRole('textbox', { name: nombre });
const casilla = (tipo: string) =>
  screen.findByRole('checkbox', { name: `Cambia según las personas, ${tipo}` });
const guardar = () => screen.getByRole('button', { name: 'Guardar precios' });
const filas = (nombre: string) =>
  within(screen.getByRole('list', { name: nombre }))
    .getAllByRole('listitem')
    .map((li) => li.textContent.replace(/\s/g, ' '));

const TEMPORADA = `/tarifas/temporadas/${FIN_DE_ANO}`;
const EDITAR = 'PATCH /api/v1/temporadas/{temporadaId}';
const guardarTemporada = () => screen.getByRole('button', { name: 'Guardar cambios' });
const variable = {
  tipoId: FAMILIAR,
  precio: '210000.00',
  porPersonas: { una: '150000.00', adicional: { incluidas: 2, precio: '40000.00' } },
};
const suya = {
  ...variable,
  precio: '300000.00',
  porPersonas: { una: '220000.00', adicional: null },
};
const [baseDoble] = TARIFAS.base;
const conVariable = { ...TARIFAS, base: [baseDoble, variable] };
const app = (tarifas: object = TARIFAS) => ({
  ...conTarifas(tarifas),
  'GET /api/v1/habitaciones': () =>
    exito({
      ...CENTRO,
      tipos: [matrimonial, { ...matrimonial, tipoId: FAMILIAR, nombre: 'Familiar', capacidad: 4 }],
    }),
  [GUARDAR]: () => exito({ base: [] }),
});

describe('Precio según las personas: lo que no se pierde callado', () => {
  it('subir solo el principal en una temporada no quita lo que se cobra por persona', async () => {
    const { de } = renderizarApp(TEMPORADA, {
      ...app(conVariable),
      [EDITAR]: () => exito(finDeAno),
    });
    const usuario = userEvent.setup();
    await usuario.type(await campo('Familiar, para 2 personas'), '300000');
    await usuario.click(guardarTemporada());
    const una = await campo('Si entra una sola persona');
    const adicional = await campo('Por cada persona adicional');
    expect(una).toHaveAccessibleDescription(/o \$\s300\.000 si paga lo mismo\.$/);
    expect(adicional).toHaveAccessibleDescription(/cobras \$\s40\.000.* o 0 si no se cobra\.$/);
    expect(de(EDITAR)).toHaveLength(0);
    await usuario.type(una, '220000');
    await usuario.type(adicional, '0');
    await usuario.click(guardarTemporada());
    await waitFor(() => {
      expect(de(EDITAR)[0]?.cuerpo).toEqual({ precios: [suya] });
    });
  });

  it('una temporada guardada que cobra distinto al normal se abre sin errores ni cambios', async () => {
    const { de } = renderizarApp(TEMPORADA, {
      ...app({ ...conVariable, temporadas: [{ ...finDeAno, precios: [suya] }] }),
      [EDITAR]: () => exito(finDeAno),
    });
    expect(await campo('Por cada persona adicional')).toHaveValue('0');
    await userEvent.type(await campo('Nombre'), ' 2');
    await userEvent.click(guardarTemporada());
    await waitFor(() => {
      expect(de(EDITAR)[0]?.cuerpo).toEqual({ nombre: 'Fin de año 2' });
    });
  });

  it('marcar la casilla y no decir cuánto cambia no se guarda como si nada', async () => {
    const { de } = renderizarApp('/tarifas/precios', app());
    const usuario = userEvent.setup();
    await usuario.click(await casilla('Familiar'));
    await usuario.click(guardar());
    const falta = /Escribe cuánto cambia, o desmarca/;
    expect(await campo('Si entra una sola persona')).toHaveAccessibleDescription(falta);
    await usuario.click(
      screen.getByRole('button', { name: 'Quitar: Personas que cubre el precio' }),
    );
    await usuario.click(guardar());
    expect(await campo('Por cada persona adicional')).toHaveAccessibleDescription(falta);
    expect(de(GUARDAR)).toHaveLength(0);
  });

  it('en un tipo grande resume los del medio', async () => {
    const grande = { ...matrimonial, tipoId: FAMILIAR, nombre: 'Familiar', capacidad: 12 };
    renderizarApp('/tarifas/precios', {
      ...app(conVariable),
      'GET /api/v1/habitaciones': () => exito({ ...CENTRO, tipos: [grande] }),
    });
    await casilla('Familiar');
    expect(filas('Así se cobra: Familiar').slice(-2)).toEqual([
      'De 6 a 11 personas+ $ 40.000 por cada una',
      '12 personas$ 610.000',
    ]);
  });
});
