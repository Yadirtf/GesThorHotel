import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { describe, expect, it } from 'vitest';

import { exito, fallo } from '@gesthor/dominio';

import { error, renderizarApp } from './app-falsa';
import { accesoRecepcion, SEDE_A, SEDE_B } from './datos-equipo';
import {
  accesoDosSedes,
  CENTRO,
  DOBLE,
  H101,
  h101,
  matrimonial,
  PISO_1,
  sedeViva,
  VACIO,
} from './datos-habitaciones';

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
