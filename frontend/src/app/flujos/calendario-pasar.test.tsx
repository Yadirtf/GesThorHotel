import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import type { Manejadores } from './app-falsa';
import { renderizarApp } from './app-falsa';
import { conCuadriculaMedida, llevar, soltar, sombra } from './apoyo-arrastrar';
import { CAMBIAR } from './apoyo-mover';
import { conAncho, conCalendario, dia, estadiaDe, habitacionDe } from './datos-calendario';
import { CAMBIARLA, conCambio } from './datos-cambio';

conCuadriculaMedida();

const alojada = (cambio: object = {}) =>
  estadiaDe({ entrada: dia(-1), salida: dia(3), alojado: true, ...cambio });
const hotelCon = (estadia: object, ...otras: readonly object[]) => [
  habitacionDe('203', [estadia]),
  habitacionDe('204', otras),
];
async function abrir(hotel: readonly object[], extra: Manejadores = {}) {
  const app = renderizarApp('/calendario', { ...conCambio(), ...conCalendario(hotel), ...extra });
  return { ...app, barra: await screen.findByRole('button', { name: /^Luz Marina Pérez, / }) };
}

describe('pasar a otra a quien ya está adentro, desde el calendario (#103)', () => {
  it('se arrastra a otra fila, abre la pantalla con esa elegida y no guarda nada', async () => {
    const { barra, de, enrutador } = await abrir(hotelCon(alojada()));
    // También por el borde izquierdo: el día en que llegó ya no se cambia.
    llevar(barra, { fila: 1, desde: 105 });
    expect(sombra()).toHaveTextContent('204 · desde hoy');
    soltar(barra);
    expect(await screen.findByRole('radio', { name: /^204/ })).toBeChecked();
    expect(enrutador.state.location.pathname).toMatch(/\/habitacion$/);
    expect(enrutador.state.location.searchStr).toBe('');
    expect([...de(CAMBIAR), ...de(CAMBIARLA)]).toEqual([]);
    const principal = within(screen.getByRole('main'));
    expect(principal.getByRole('link', { name: 'Calendario' })).toBeVisible();
  });

  it.each([
    ['en la suya', { fila: 0, dias: 1 }, {}, '203: ya empezó, solo se alarga'],
    ['si se va hoy', { fila: 1 }, { salida: dia(0) }, '204: se va hoy, alárgala'],
    ['sin check-in', { fila: 1 }, { alojado: false }, '204: falta su check-in'],
  ])('%s dice por qué no', async (_que, a, cambio, texto) => {
    const { barra, enrutador } = await abrir(hotelCon(alojada(cambio)));
    llevar(barra, a);
    expect(sombra()).toHaveTextContent(texto);
    soltar(barra);
    await waitFor(() => {
      expect(sombra()).toBeNull();
    });
    expect(enrutador.state.location.pathname).toBe('/calendario');
  });

  it('solo cuentan las noches que faltan', async () => {
    const ayer = estadiaDe({ reservaId: 'r2', huesped: 'Ana Ruiz', entrada: dia(-1) });
    const { barra } = await abrir(hotelCon(alojada(), { ...ayer, salida: dia(0) }));
    llevar(barra, { fila: 1 });
    expect(sombra()?.dataset['sombra']).toBe('libre');
  });

  it('desde su hoja también, y no si se va hoy', async () => {
    const { barra } = await abrir(hotelCon(alojada()));
    await userEvent.click(barra);
    await userEvent.click(await screen.findByRole('link', { name: 'Cambiar de habitación' }));
    expect(await screen.findByRole('radio', { name: /^204/ })).not.toBeChecked();
  });

  it('a quien se va hoy no se le ofrece', async () => {
    const { barra } = await abrir(hotelCon(alojada({ salida: dia(0) })));
    await userEvent.click(barra);
    const hoja = await screen.findByRole('dialog');
    expect(within(hoja).queryByRole('link', { name: 'Cambiar de habitación' })).toBeNull();
  });
});

describe('las noches que durmió en la que dejó (#103)', () => {
  const luz = alojada({ entrada: dia(-2), habitacionDesde: dia(0) });
  const dejada = { reservaId: luz.reservaId, desde: dia(-2), hasta: dia(0) };
  const PASO = [habitacionDe('203', [], { dejadas: [dejada] }), habitacionDe('204', [luz])];

  it('se ven en la anterior, y tocarlas abre su estadía con dónde estuvo', async () => {
    await abrir(PASO);
    await userEvent.click(
      screen.getByRole('button', { name: /^Luz Marina Pérez durmió aquí.*Pasó a la 204$/ }),
    );
    const hoja = await screen.findByRole('dialog', { name: 'Luz Marina Pérez' });
    expect(within(hoja).getByText(/^204, Doble/)).toBeVisible();
    expect(within(hoja).getByText(/^203, hasta el /)).toBeVisible();
  });

  it('en el celular, ese día dice quién durmió aquí', async () => {
    vi.stubGlobal('matchMedia', conAncho(20));
    renderizarApp(`/calendario?desde=${dia(-1)}`, conCalendario(PASO));
    expect(
      await screen.findByRole('button', { name: /Durmió aquí Luz Marina Pérez/ }),
    ).toBeVisible();
    expect(screen.queryByRole('button', { name: /Se queda|Llega/ })).toBeNull();
  });
});
