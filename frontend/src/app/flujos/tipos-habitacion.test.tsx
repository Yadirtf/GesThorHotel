import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { exito } from '@gesthor/dominio';

import { renderizarApp } from './app-falsa';
import { CENTRO, DOBLE, matrimonial, sedeViva, VACIO } from './datos-habitaciones';

const API = sedeViva(CENTRO);

describe('Tipos de habitación', () => {
  const TIPO = '/api/v1/tipos-habitacion/{tipoId}';

  it('edita las camas; la capacidad las sigue hasta que se corrige', async () => {
    const { de } = renderizarApp(`/habitaciones/tipos/${DOBLE}`, {
      ...API,
      [`PATCH ${TIPO}`]: (cuerpo) => exito({ ...matrimonial, ...(cuerpo as object) }),
    });
    const usuario = userEvent.setup();
    expect(await screen.findByText(/Lo usan 2 habitaciones/)).toBeInTheDocument();
    await usuario.click(screen.getByRole('button', { name: 'Agregar: Sencilla' }));
    const personas = screen.getByRole('group', { name: 'Personas' });
    expect(within(personas).getByRole('status')).toHaveTextContent('3');
    await usuario.click(within(personas).getByRole('button', { name: 'Agregar: Personas' }));
    await usuario.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    expect(await screen.findByText('Guardaste el tipo Matrimonial')).toBeInTheDocument();
    expect(de(`PATCH ${TIPO}`)[0]?.cuerpo).toEqual({
      camas: { sencilla: 1, doble: 1 },
      capacidad: 4,
    });
  });

  it('crear sin datos marca todo; un punto de partida no pisa el nombre escrito', async () => {
    const { de } = renderizarApp('/habitaciones/tipos/nuevo', API);
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole('button', { name: 'Crear tipo' }));
    expect(screen.getByText('Agrega al menos una cama.')).toBeInTheDocument();
    expect(de('POST /api/v1/tipos-habitacion')).toHaveLength(0);
    await usuario.type(screen.getByRole('textbox', { name: 'Nombre' }), 'Cabaña');
    await usuario.click(screen.getByRole('button', { name: /Familiar/ }));
    await usuario.click(screen.getByRole('checkbox', { name: 'Balcón' }));
    await usuario.click(screen.getByRole('button', { name: 'Crear tipo' }));
    expect(await screen.findByText('Creaste el tipo Cabaña')).toBeInTheDocument();
    expect(de('POST /api/v1/tipos-habitacion')[0]?.cuerpo).toMatchObject({
      nombre: 'Cabaña',
      capacidad: 4,
      camas: { sencilla: 2, doble: 1 },
      amenidades: ['balcon'],
    });
  });

  it('elimina uno que nadie usa y vuelve a la lista', async () => {
    let tipos = [matrimonial];
    renderizarApp(`/habitaciones/tipos/${DOBLE}`, {
      ...API,
      'GET /api/v1/habitaciones': () => exito({ ...VACIO, tipos }),
      [`DELETE ${TIPO}`]: () => {
        tipos = [];
        return exito(undefined);
      },
    });
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole('button', { name: 'Eliminar tipo' }));
    const dialogo = screen.getByRole('dialog', { name: '¿Eliminar el tipo Matrimonial?' });
    await usuario.click(within(dialogo).getByRole('button', { name: 'Eliminar tipo' }));
    expect(await screen.findByText('Eliminaste el tipo Matrimonial')).toBeInTheDocument();
  });
});
