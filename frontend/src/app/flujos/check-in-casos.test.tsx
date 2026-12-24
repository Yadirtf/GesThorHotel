import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';

import { exito } from '@gesthor/dominio';

import { CON_SESION, error, type Manejadores, PERFIL, renderizarApp } from './app-falsa';
import { tocar } from './apoyo-mover';
import {
  conCheckIn,
  DESHACER,
  llegadaDe,
  LLEGADA,
  PREPARAR,
  preparada,
  REGISTRAR_LLEGADA,
  RUTA,
} from './datos-check-in';

const abrir = (
  inicial = preparada(),
  { extra = {}, permisos = [] }: { extra?: Manejadores; permisos?: string[] } = {},
) => renderizarApp(RUTA, { ...conCheckIn(inicial, ...permisos), ...extra });
const boton = (name: string | RegExp) => screen.findByRole('button', { name });
const HACER = 'Hacer check-in en la 201';
const alojada = (haceMin = 0) =>
  preparada({
    llegada: llegadaDe({ registradaEn: new Date(Date.now() - haceMin * 60_000).toISOString() }),
  });

afterEach(cleanup);

describe('deshacer el check-in (#98)', () => {
  it('pide por qué y la reserva vuelve a quedar por llegar', async () => {
    const { de } = abrir(alojada());
    await userEvent.click(await boton('Deshacer check-in'));
    const dialogo = within(await screen.findByRole('dialog'));
    await userEvent.click(dialogo.getByRole('button', { name: 'Deshacer check-in' }));
    expect(await dialogo.findByText('Elige por qué lo deshaces')).toBeVisible();
    await userEvent.click(dialogo.getByRole('radio', { name: 'Era otra reserva' }));
    await userEvent.click(dialogo.getByRole('button', { name: 'Deshacer check-in' }));
    expect(await screen.findByText('Se deshizo el check-in')).toBeVisible();
    expect(de(DESHACER)[0]?.cuerpo).toEqual({ llegadaId: LLEGADA, motivo: 'reserva-equivocada' });
    expect(await boton(HACER)).toBeVisible();
  });

  it('pasada una hora solo lo ofrece a quien tiene el permiso', async () => {
    abrir(alojada(61));
    expect(await screen.findByText(/El administrador o el dueño pueden deshacer/)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Deshacer check-in' })).toBeNull();
    cleanup();
    abrir(alojada(61), { permisos: ['reservas.deshacer_llegada'] });
    expect(await boton('Deshacer check-in')).toBeVisible();
  });

  it('con PIN no se deshace', async () => {
    abrir(alojada(), {
      extra: { ...CON_SESION, 'GET /api/v1/sesion/yo': () => exito({ ...PERFIL, conPin: true }) },
    });
    expect(await screen.findByText(/Entra con tu contraseña para deshacer/)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Deshacer check-in' })).toBeNull();
  });

  it('si no se quedó, avisa que la habitación queda por limpiar', async () => {
    abrir(alojada());
    await userEvent.click(await boton('Deshacer check-in'));
    await userEvent.click(await screen.findByRole('radio', { name: 'Al final no se quedó' }));
    expect(screen.getByText(/La habitación queda por limpiar/)).toBeVisible();
  });
});

describe('check-in: lo que falla (#98)', () => {
  it('sin saber si quedó, reintentar manda el mismo y no lo hace dos veces', async () => {
    let falla = true;
    const base = conCheckIn();
    const { de } = abrir(preparada(), {
      extra: {
        ...base,
        [REGISTRAR_LLEGADA]: (a) => (falla ? error(500) : base[REGISTRAR_LLEGADA](a)),
      },
    });
    await tocar(await boton(HACER));
    expect(await screen.findByText('No sabemos si quedó el check-in')).toBeVisible();
    falla = false;
    await tocar(await boton('Reintentar'));
    expect(await screen.findByText('Luz Marina Pérez ya está en la 201')).toBeVisible();
    const ids = de(REGISTRAR_LLEGADA).map(
      ({ cuerpo }) => (cuerpo as { llegadaId: string }).llegadaId,
    );
    expect(new Set(ids).size).toBe(1);
  });

  it('si el intento en duda sí había quedado, lo dice sin volver a mandarlo', async () => {
    const base = conCheckIn();
    abrir(preparada(), {
      extra: {
        ...base,
        [REGISTRAR_LLEGADA]: (a) => {
          void base[REGISTRAR_LLEGADA](a);
          return error(500);
        },
      },
    });
    await tocar(await boton(HACER));
    expect(await screen.findByText('Luz Marina Pérez ya está en la 201')).toBeVisible();
    expect(screen.queryByText('No sabemos si quedó el check-in')).toBeNull();
  });

  it('si otra persona se adelantó, se ve cómo quedó', async () => {
    let veces = 0;
    abrir(preparada(), {
      extra: {
        [PREPARAR]: () => exito(veces++ === 0 ? preparada() : alojada()),
        [REGISTRAR_LLEGADA]: () => error(409, 'llegada.ya_registrada'),
      },
    });
    await tocar(await boton(HACER));
    expect(await screen.findByText('Otra persona hizo este check-in')).toBeVisible();
    expect(screen.getByText('Alojado')).toBeVisible();
  });

  it('la que no existe lo dice, y sin respuesta se reintenta', async () => {
    abrir(preparada(), { extra: { [PREPARAR]: () => error(404) } });
    expect(await screen.findByText('No encontramos esta reserva')).toBeVisible();
    cleanup();
    let falla = true;
    abrir(preparada(), {
      extra: { [PREPARAR]: () => (falla ? error(500) : exito(preparada())) },
    });
    const reintentar = await boton('Reintentar');
    falla = false;
    await userEvent.click(reintentar);
    expect(await boton(HACER)).toBeVisible();
  });
});
