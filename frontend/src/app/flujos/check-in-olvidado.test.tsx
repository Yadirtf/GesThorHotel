import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { afterEach, describe, expect, it } from 'vitest';

import { sumarDias } from '@gesthor/dominio';

import { renderizarApp } from './app-falsa';
import { conCheckIn, llegadaDe, preparada, REGISTRAR_LLEGADA, RUTA } from './datos-check-in';
import { HOY } from './datos-reservas';
import { cierreDe } from './datos-salida';

afterEach(cleanup);
/** Terminó hace esos días. */
const abrir = (haceDias: number, reserva: object = {}) =>
  renderizarApp(
    RUTA,
    conCheckIn(
      preparada({
        ...{ entrada: sumarDias(HOY, -haceDias - 2), salida: sumarDias(HOY, -haceDias) },
        ...reserva,
      }),
      'folios.gestionar',
    ),
  );
const boton = (name: string | RegExp) => screen.findByRole('button', { name });

describe('anotar un check-in que se olvidó (#102)', () => {
  it('no pregunta cuándo llegó ni mira la habitación, y sigue el check-out', async () => {
    const { de } = abrir(1);
    expect(await screen.findByText('Esta reserva terminó sin check-in')).toBeVisible();
    expect(screen.queryByText('¿Cuándo llegó?')).toBeNull();
    expect((await axe.run(document.body)).violations).toEqual([]);
    await new Promise((listo) => setTimeout(listo, 520));
    await userEvent.click(await boton('Anotar que se alojó en la 201'));
    expect(
      await screen.findByText('Anotamos que Luz Marina Pérez se alojó en la 201'),
    ).toBeVisible();
    expect(de(REGISTRAR_LLEGADA)[0]?.cuerpo).toMatchObject({ yaEstaba: true });
    expect(screen.getByRole('link', { name: /^Ir al check-out/ })).toBeVisible();
    // Recién anotado, un error todavía se corrige.
    expect(await boton('Deshacer check-in')).toBeVisible();
  });

  it('pasados siete días ya no se puede', async () => {
    abrir(8);
    expect(await screen.findByText('Esta reserva terminó hace más de 7 días')).toBeVisible();
    expect(screen.queryByRole('button', { name: /Anotar/ })).toBeNull();
  });

  it('con el check-out hecho dice que ya salió y no se deshace el check-in', async () => {
    abrir(0, { llegada: llegadaDe(), cierre: cierreDe('s1') });
    expect(await screen.findByText('Ya salió')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Deshacer check-in' })).toBeNull();
    expect(screen.getByRole('link', { name: /^Ver la cuenta/ })).toBeVisible();
  });
});
