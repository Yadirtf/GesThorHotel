import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { describe, expect, it } from 'vitest';

import { exito, fallo } from '@gesthor/dominio';

import { error, renderizarApp } from './app-falsa';
import { accesoRecepcion, SEDE_A, SEDE_B } from './datos-equipo';
import { accesoDosSedes, CENTRO, H101, h101, PISO_1, sedeViva, VACIO } from './datos-habitaciones';

const API = sedeViva(CENTRO);
const HABITACION = '/api/v1/habitaciones/{habitacionId}';
const SIN_CONTRASTE = { rules: { 'color-contrast': { enabled: false } } };
const abrir101 = async (usuario: ReturnType<typeof userEvent.setup>) => {
  await usuario.click(await screen.findByRole('button', { name: /^101/ }));
  return screen.getByRole('dialog', { name: 'Habitación 101' });
};

describe('Habitaciones de la sede', () => {
  it('se llega desde Inicio y se ven por piso, con las inactivas señaladas', async () => {
    renderizarApp('/', API);
    // La primera pantalla del archivo carga toda la app: en una máquina ocupada tarda más de un segundo.
    const enlace = await screen.findByRole('link', { name: 'Ver habitaciones' }, { timeout: 5000 });
    await userEvent.setup().click(enlace);
    const piso = await screen.findByRole('list', { name: 'Habitaciones: Piso 1' });
    expect(within(piso).getByRole('button', { name: /102.*Inactiva/ })).toBeInTheDocument();
    expect(
      screen.getByText('2 habitaciones en 1 piso. 1 está inactiva. Toca una para cambiarla.'),
    ).toBeInTheDocument();
    expect(screen.getByText('2 personas · 1 doble · 2 habitaciones')).toBeInTheDocument();
    const { violations } = await axe.run(document.body, SIN_CONTRASTE);
    expect(violations.map((v) => v.id)).toEqual([]);
  });

  it('cambia el número: guarda solo eso y el foco vuelve a la ficha', async () => {
    const { de } = renderizarApp('/habitaciones', {
      ...API,
      [`PATCH ${HABITACION}`]: (cuerpo) => exito({ ...h101, ...(cuerpo as object) }),
    });
    const usuario = userEvent.setup();
    const dialogo = await abrir101(usuario);
    const { violations } = await axe.run(document.body, SIN_CONTRASTE);
    expect(violations.map((v) => v.id)).toEqual([]);
    const numero = within(dialogo).getByRole('textbox', { name: 'Número' });
    await usuario.clear(numero);
    await usuario.type(numero, '1/1');
    await usuario.click(within(dialogo).getByRole('button', { name: 'Guardar cambios' }));
    expect(numero).toBeInvalid();
    await usuario.clear(numero);
    await usuario.type(numero, '101b');
    await usuario.click(within(dialogo).getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(de(`PATCH ${HABITACION}`)).toMatchObject([
      { cuerpo: { numero: '101B' }, parametros: { habitacionId: H101 } },
    ]);
    expect(screen.getByRole('button', { name: /^101/ })).toHaveFocus();
    expect(screen.getByText('Guardaste la habitación 101B')).toBeInTheDocument();
  });

  it('al pasarla a otro piso lo dice a la vista; cancelar una eliminación no pierde lo editado', async () => {
    renderizarApp('/habitaciones', {
      ...API,
      [`PATCH ${HABITACION}`]: (cuerpo) => exito({ ...h101, ...(cuerpo as object) }),
    });
    const usuario = userEvent.setup();
    const dialogo = await abrir101(usuario);
    await usuario.selectOptions(within(dialogo).getByRole('combobox', { name: 'Piso' }), '');
    await usuario.click(within(dialogo).getByRole('button', { name: 'Eliminar' }));
    await usuario.click(screen.getByRole('button', { name: 'Cancelar' }));
    const otraVez = screen.getByRole('dialog', { name: 'Habitación 101' });
    expect(within(otraVez).getByRole('combobox', { name: 'Piso' })).toHaveValue('');
    await usuario.click(within(otraVez).getByRole('button', { name: 'Guardar cambios' }));
    const aviso = await screen.findByText('La habitación 101 quedó sin piso');
    expect(document.activeElement).toContainElement(aviso);
  });

  it('desactiva con un toque; eliminar pregunta y, si tiene historia, dice qué hacer', async () => {
    const { de } = renderizarApp('/habitaciones', {
      ...API,
      [`POST ${HABITACION}/desactivar`]: () => exito(undefined),
      [`DELETE ${HABITACION}`]: () =>
        error(409, 'habitacion.con_historia', 'Esta habitación ya tiene historia: desactívala'),
    });
    const usuario = userEvent.setup();
    await usuario.click(
      within(await abrir101(usuario)).getByRole('button', { name: 'Desactivar' }),
    );
    expect(await screen.findByText('La habitación 101 quedó inactiva')).toBeInTheDocument();
    expect(de(`POST ${HABITACION}/desactivar`)).toHaveLength(1);
    await usuario.click(within(await abrir101(usuario)).getByRole('button', { name: 'Eliminar' }));
    const confirmar = screen.getByRole('dialog', { name: '¿Eliminar la habitación 101?' });
    expect(de(`DELETE ${HABITACION}`)).toHaveLength(0);
    await usuario.click(within(confirmar).getByRole('button', { name: 'Eliminar habitación' }));
    expect(
      await within(confirmar).findByText('Esta habitación ya tiene historia: desactívala'),
    ).toBeInTheDocument();
  });

  it('un piso con habitaciones explica por qué no se elimina; vacío, se elimina', async () => {
    renderizarApp('/habitaciones', API);
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole('button', { name: 'Editar Piso 1' }));
    expect(screen.getByText(/primero pasa a otro sus habitaciones \(101 y 102\)/)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Eliminar piso' })).not.toBeInTheDocument();
  });

  it('elimina un piso vacío y lo dice', async () => {
    const { de } = renderizarApp('/habitaciones', {
      ...API,
      'GET /api/v1/habitaciones': () => exito({ ...CENTRO, habitaciones: [] }),
      'DELETE /api/v1/pisos/{pisoId}': () => exito(undefined),
    });
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole('button', { name: 'Editar Piso 1' }));
    await usuario.click(screen.getByRole('button', { name: 'Eliminar piso' }));
    expect(await screen.findByText('Eliminaste Piso 1')).toBeInTheDocument();
    expect(de('DELETE /api/v1/pisos/{pisoId}')[0]?.parametros).toEqual({ pisoId: PISO_1 });
  });

  it('con dos sedes pide las de la que se eligió y no muestra las de la otra', async () => {
    globalThis.localStorage.clear();
    const { llamadas } = renderizarApp('/habitaciones', {
      ...API,
      'GET /api/v1/mi-acceso': () => exito(accesoDosSedes),
      'GET /api/v1/habitaciones': () => {
        const sede = llamadas.at(-1)?.sede;
        return exito(sede === SEDE_A ? CENTRO : VACIO);
      },
    });
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole('button', { name: /Playa/ }));
    expect(
      await screen.findByRole('heading', { name: 'Aún no hay habitaciones en Playa' }),
    ).toBeInTheDocument();
    expect(llamadas.find((l) => l.clave === 'GET /api/v1/habitaciones')?.sede).toBe(SEDE_B);
  });

  it('recepción no las gestiona: se le dice a quién pedirle, sin llamar a la API', async () => {
    const { de } = renderizarApp('/habitaciones', {
      ...API,
      'GET /api/v1/mi-acceso': () => exito(accesoRecepcion),
    });
    expect(
      await screen.findByRole('heading', {
        name: 'Las habitaciones las organiza el administrador',
      }),
    ).toBeInTheDocument();
    expect(de('GET /api/v1/habitaciones')).toHaveLength(0);
  });

  it('si no cargan, ofrece reintentar', async () => {
    let caido = true;
    renderizarApp('/habitaciones', {
      ...API,
      'GET /api/v1/habitaciones': () => (caido ? fallo({ tipo: 'red' }) : exito(CENTRO)),
    });
    await screen.findByText('No pudimos cargar las habitaciones');
    caido = false;
    await userEvent.setup().click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByRole('button', { name: /^101/ })).toBeInTheDocument();
  });
});
