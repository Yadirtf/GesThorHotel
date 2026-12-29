import axe from 'axe-core';
import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { exito } from '@gesthor/dominio';

import { error, type Manejadores, renderizarApp } from './app-falsa';
import { CAMBIAR, tocar } from './apoyo-mover';
import { dia } from './datos-calendario';
import {
  conCheckIn,
  habitacionLista,
  OTRA,
  PREPARAR,
  preparada,
  REGISTRAR_LLEGADA,
  RUTA,
} from './datos-check-in';
import { BUSCAR, encontrada, LUZ } from './datos-huespedes';
import { CAMBIAR as MARCAR } from './datos-limpieza';
import { HOY, reservaDe } from './datos-reservas';

const SIN_CONTRASTE = { rules: { 'color-contrast': { enabled: false } } };
const abrir = (
  inicial = preparada(),
  { extra = {}, permisos = [] }: { extra?: Manejadores; permisos?: string[] } = {},
) => renderizarApp(RUTA, { ...conCheckIn(inicial, ...permisos), ...extra });
const boton = (name: string | RegExp) => screen.findByRole('button', { name });
const HACER = 'Hacer check-in en la 201';
const sucia = { habitacion: habitacionLista({ estado: 'sucia', lista: false }) };

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('hacer el check-in (#98)', () => {
  it('con todo en orden es un solo toque, y de ahí a su cuenta', async () => {
    const { de } = abrir(preparada(), { permisos: ['folios.gestionar'] });
    expect(
      await screen.findByRole('heading', { name: 'Luz Marina Pérez', level: 1 }),
    ).toBeVisible();
    expect(screen.getByText('Lista')).toBeVisible();
    const { violations } = await axe.run(document.body, SIN_CONTRASTE);
    expect(violations).toEqual([]);
    await tocar(await boton(HACER));
    expect(await screen.findByText('Luz Marina Pérez ya está en la 201')).toBeVisible();
    expect(de(REGISTRAR_LLEGADA)[0]?.cuerpo).toMatchObject({
      ...{ huespedId: LUZ, versionVista: 3, yaEstaba: false },
    });
    expect(screen.getByText('Alojado')).toBeVisible();
    expect(screen.getByRole('link', { name: /Ver la cuenta/ })).toBeVisible();
  });

  it('sin huésped no sigue hasta decir quién es o que no dio sus datos', async () => {
    const { de } = abrir(preparada({ huesped: null }, { huespedId: null }));
    await tocar(await boton(HACER));
    expect(await screen.findByText('Busca al huésped o sigue sin sus datos.')).toBeVisible();
    expect(de(REGISTRAR_LLEGADA)).toHaveLength(0);
    await userEvent.click(await boton(/sin sus datos/));
    await tocar(await boton(HACER));
    expect(await screen.findByText('La reserva 1042 ya está en la 201')).toBeVisible();
    expect(de(REGISTRAR_LLEGADA)[0]?.cuerpo).toMatchObject({ huespedId: null });
    expect(screen.getByRole('heading', { name: 'Falta registrar al huésped' })).toBeVisible();
  });

  it('quien no dio sus datos al llegar se agrega después', async () => {
    const llegada = { llegadaId: OTRA.habitacionId, registradaEn: new Date().toISOString() };
    const { de } = abrir(preparada({ huesped: null, llegada }, { huespedId: null }), {
      extra: { [BUSCAR]: () => exito({ huespedes: [encontrada], hayMas: false }) },
    });
    await userEvent.click(await boton('Agregar al huésped'));
    await userEvent.type(await screen.findByLabelText('Documento o celular'), '1098764321{Enter}');
    expect(await screen.findByText('Luz Marina Pérez')).toBeVisible();
    await userEvent.click(await boton('Guardar'));
    expect(await screen.findByText('Luz Marina Pérez ya está en la 201')).toBeVisible();
    expect(de(REGISTRAR_LLEGADA)[0]?.cuerpo).toMatchObject({
      ...{ llegadaId: llegada.llegadaId, huespedId: LUZ },
    });
  });

  it('desde el día siguiente pregunta cuándo llegó; si ya estaba, no mira la limpieza', async () => {
    // Antes de las 5:00 todavía es la noche anterior, y no se pregunta.
    vi.useFakeTimers({ now: new Date(`${HOY}T17:00:00Z`), toFake: ['Date'] });
    const { de } = abrir(preparada({ entrada: dia(-1), salida: dia(2) }, sucia));
    await tocar(await boton(HACER));
    expect(await screen.findByText('Elige cuándo llegó.')).toBeVisible();
    await userEvent.click(screen.getByRole('radio', { name: /ya está alojado/ }));
    await tocar(await boton('Anotar que está en la 201'));
    expect(await screen.findByText('Luz Marina Pérez ya está en la 201')).toBeVisible();
    expect(de(REGISTRAR_LLEGADA)[0]?.cuerpo).toMatchObject({ yaEstaba: true });
  });

  it.each([
    [{ entrada: dia(1), salida: dia(2) }, 'Todavía no es su día de entrada'],
    [{ cancelacion: { motivo: 'huesped', penalidad: '0.00' } }, 'Esta reserva ya no está activa'],
    [{ entrada: dia(-10), salida: dia(-8) }, 'Esta reserva terminó hace más de 7 días'],
  ])('la que no se puede recibir dice por qué: %o', async (reserva, texto) => {
    abrir(preparada(reserva));
    expect(await screen.findByText(texto)).toBeVisible();
    expect(screen.queryByRole('button', { name: HACER })).toBeNull();
  });
});

describe('check-in: la habitación no está lista (#98)', () => {
  it('marcarla limpia desde aquí deja seguir', async () => {
    let lista = false;
    const { de } = abrir(preparada(), {
      permisos: ['estados.limpiar'],
      extra: {
        [PREPARAR]: () => exito(preparada({}, lista ? {} : sucia)),
        [MARCAR]: () => {
          lista = true;
          return exito(null);
        },
      },
    });
    expect(await screen.findByText('Falta limpiarla')).toBeVisible();
    await tocar(await boton(HACER));
    expect(await screen.findByText('Falta tener lista la habitación.')).toBeVisible();
    expect(de(REGISTRAR_LLEGADA)).toHaveLength(0);
    await userEvent.click(await boton('Ya está limpia la 201'));
    expect(await screen.findByText('Lista')).toBeVisible();
  });

  it('se le da otra de las que están listas', async () => {
    let dada = false;
    const { de } = abrir(preparada(), {
      extra: {
        [PREPARAR]: () =>
          exito(preparada({}, dada ? { habitacion: habitacionLista(OTRA), version: 4 } : sucia)),
        [CAMBIAR]: () => {
          dada = true;
          return exito(reservaDe());
        },
      },
    });
    await userEvent.click(await boton('Dar otra habitación'));
    const hoja = within(await screen.findByRole('dialog', { name: 'Dar otra habitación' }));
    await userEvent.click(hoja.getByRole('button', { name: '202 · Doble' }));
    expect(await boton('Hacer check-in en la 202')).toBeVisible();
    expect(de(CAMBIAR)[0]?.cuerpo).toMatchObject({
      ...{ habitacionId: OTRA.habitacionId, versionVista: 3 },
    });
  });

  it('si otra persona la ensució entretanto, lo dice y deja de estar lista', async () => {
    let veces = 0;
    abrir(preparada(), {
      extra: {
        [PREPARAR]: () => exito(preparada({}, veces++ === 0 ? {} : sucia)),
        [REGISTRAR_LLEGADA]: () => error(409, 'llegada.habitacion_no_lista'),
      },
    });
    await tocar(await boton(HACER));
    expect(await screen.findByText('La habitación ya no está lista')).toBeVisible();
    expect(screen.getByText('Falta limpiarla')).toBeVisible();
  });
});
