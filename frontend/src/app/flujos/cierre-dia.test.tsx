import { cleanup, screen, within } from '@testing-library/react';
import axe from 'axe-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { exito, fallo } from '@gesthor/dominio';

import { error, PERFIL } from './app-falsa';
import { tocar } from './apoyo-cancelar';
import {
  abrirCierre,
  AL_DIA,
  ANA,
  CERRAR,
  cierreDe,
  confirmar,
  llegada,
  pedirCierre,
  ponerHora,
  salida,
  VER,
} from './datos-cierre';

beforeEach(() => {
  ponerHora();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('cerrar el día (#109)', () => {
  it('sin nada pendiente, se confirma y queda dicho', async () => {
    const { de } = abrirCierre();
    expect(await screen.findByRole('heading', { name: 'Cerrar el día', level: 1 })).toBeVisible();
    expect(await screen.findByText(/^Martes 29 de diciembre\./)).toBeVisible();
    expect(screen.getByText('No quedó nada pendiente')).toBeVisible();
    const dialogo = await pedirCierre();
    expect(within(dialogo).getByText('¿Cerrar el martes 29 de diciembre?')).toBeVisible();
    expect(within(dialogo).getByText(/^El cierre queda a tu nombre/)).toBeVisible();
    expect(de(CERRAR)).toHaveLength(0);
    await confirmar();
    expect(await screen.findByText('Cerraste el martes 29 de diciembre')).toBeVisible();
    expect(de(CERRAR).map((l) => l.cuerpo)).toEqual([
      { desde: '2026-12-29', hasta: '2026-12-29', noLlegaron: [] },
    ]);
    expect(screen.getByText(/^El miércoles 30 de diciembre se puede cerrar/)).toBeVisible();
    expect(screen.getByRole('link', { name: 'Ir a Inicio' })).toBeVisible();
    expect(screen.queryByText('Estás al día')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Cerrar el día' })).toBeNull();
  });

  it('varios días van juntos', async () => {
    const dias = { desde: '2026-12-26', hasta: '2026-12-29' };
    const { de } = abrirCierre(cierreDe({ ultimoCerrado: '2026-12-25', porCerrar: dias }));
    expect(await screen.findByText(/^Del sábado 26 al martes 29 de diciembre\./)).toBeVisible();
    const dialogo = await pedirCierre('Cerrar 4 días');
    expect(within(dialogo).getByText('¿Cerrar 4 días?')).toBeVisible();
    await confirmar('Cerrar 4 días');
    expect(await screen.findByText('Cerraste 4 días')).toBeVisible();
    expect(de(CERRAR)[0]?.cuerpo).toMatchObject(dias);
  });

  it('el primer cierre explica desde dónde empieza', async () => {
    abrirCierre(cierreDe({ ultimoCerrado: null }));
    expect(await screen.findByText('Este es tu primer cierre')).toBeVisible();
    expect(screen.getByText(/^Empieza por el martes 29 de diciembre/)).toBeVisible();
  });

  it('con más de un año atrasado dice que quedan otros, y los ofrece al terminar', async () => {
    const primeros = { desde: '2025-11-01', hasta: '2026-11-01' };
    abrirCierre(cierreDe({ ultimoCerrado: '2025-10-31', porCerrar: primeros }), {
      [CERRAR]: () =>
        exito(
          cierreDe({
            ultimoCerrado: '2026-11-01',
            porCerrar: { desde: '2026-11-02', hasta: '2026-12-29' },
          }),
        ),
    });
    expect(await screen.findByText('Se cierran hasta 366 días a la vez')).toBeVisible();
    await pedirCierre('Cerrar 366 días');
    await confirmar('Cerrar 366 días');
    expect(await screen.findByText(/^Todavía faltan días por cerrar/)).toBeVisible();
    expect(screen.getByRole('button', { name: 'Cerrar 58 días' })).toBeVisible();
  });

  it.each([
    [
      '15:00',
      AL_DIA,
      'El miércoles 30 de diciembre se puede cerrar desde las 5:00 a. m. de mañana.',
    ],
    [
      '02:00',
      { ...AL_DIA, ultimoCerrado: '2026-12-28' },
      'El martes 29 de diciembre se puede cerrar desde las 5:00 a. m. de hoy.',
    ],
  ])('al día a las %s, dice cuándo sigue', async (hora, cierre, texto) => {
    ponerHora(hora);
    abrirCierre(cierre);
    expect(await screen.findByText(texto)).toBeVisible();
  });

  it('muestra salidas y cajas con el enlace que cada quien puede usar', async () => {
    const pendientes = cierreDe({
      llegadas: [ANA, llegada(1007, { conSenales: true, habitacion: '' })],
      hayMasLlegadas: true,
      salidas: [salida(1005)],
      hayMasSalidas: true,
      cajas: [
        { persona: 'Laura Gómez', abiertaEn: '2026-12-29T19:10:00.000Z' },
        { persona: null, abiertaEn: '2026-12-29T20:10:00.000Z' },
      ],
      hayMasCajas: true,
    });
    abrirCierre(pendientes, {}, ['folios.gestionar']);
    expect(await screen.findByText(/^Debía salir el martes 29 de diciembre/)).toBeVisible();
    expect(screen.getByRole('link', { name: /^Ir al check-out de la reserva 1005/ })).toBeVisible();
    expect(screen.getByText('Laura Gómez')).toBeVisible();
    expect(screen.getByText('Alguien que ya no está en el equipo')).toBeVisible();
    expect(screen.getByText('La puede cerrar quien supervisa las cajas.')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Ir a mi caja' })).toBeVisible();
    expect(screen.getByText('Quizá sí llegó')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Ver la cuenta de la reserva 1007' })).toBeVisible();
    expect(screen.getAllByText(/^más de/)).toHaveLength(3);
    expect((await axe.run(document.body)).violations).toEqual([]);

    cleanup();
    abrirCierre(pendientes);
    expect(await screen.findByText(/Pídele a quien atiende las cuentas/)).toBeVisible();
    expect(screen.queryByRole('link', { name: /check-out|a mi caja|ver la cuenta/i })).toBeNull();
  });

  it('si no carga se puede reintentar', async () => {
    let veces = 0;
    abrirCierre(cierreDe(), {
      [VER]: () => (veces++ === 0 ? fallo({ tipo: 'red' }) : exito(cierreDe())),
    });
    expect(await screen.findByText('Revisa tu internet y vuelve a intentarlo.')).toBeVisible();
    await tocar('Reintentar');
    expect(await screen.findByText('No quedó nada pendiente')).toBeVisible();
  });

  it('con PIN pide la contraseña y sin permiso lo explica', async () => {
    const { de } = abrirCierre(cierreDe(), {
      'GET /api/v1/sesion/yo': () => exito({ ...PERFIL, conPin: true }),
    });
    expect(await screen.findByText('Escribe tu contraseña para seguir')).toBeVisible();
    expect(de(VER)).toHaveLength(0);

    cleanup();
    abrirCierre(cierreDe(), {
      [VER]: () => error(403),
    });
    expect(await screen.findByText(/Tu rol ya no puede cerrar el día/)).toBeVisible();
  });
});
