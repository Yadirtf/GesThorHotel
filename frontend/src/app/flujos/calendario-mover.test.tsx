import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { exito } from '@gesthor/dominio';

import { CON_SESION, error, PERFIL, renderizarApp } from './app-falsa';
import {
  CALENDARIO,
  calendarioDe,
  conAncho,
  conCalendario,
  dia,
  estadiaDe,
  H202,
  habitacionDe,
} from './datos-calendario';
import { reservaDe } from './datos-reservas';

import {
  abrir,
  CAMBIAR,
  COTIZAR_CAMBIO,
  cotizado,
  elegir,
  guardar,
  salirEl,
  tocar,
} from './apoyo-mover';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('cambiar de habitación', () => {
  it('se elige, el total sigue igual, queda y se puede deshacer', async () => {
    const { de, dialogo } = await abrir();
    expect(within(dialogo).queryByRole('button', { name: 'Guardar el cambio' })).toBeNull();
    const { violations } = await axe.run(dialogo, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(violations).toEqual([]);
    await elegir(H202);
    await tocar(await guardar());
    expect(de(COTIZAR_CAMBIO)[0]?.consulta).toMatchObject({ habitacionId: H202, entrada: dia(1) });
    expect(de(CAMBIAR)[0]?.cuerpo).toEqual({
      ...{ habitacionId: H202, entrada: dia(1), salida: dia(3) },
      ...{ versionVista: 4, totalVisto: null },
    });
    expect(await screen.findByText('Luz Marina Pérez pasó de la 201 a la 202')).toBeVisible();
    await waitFor(() => {
      expect(de(CALENDARIO).length).toBeGreaterThan(1);
    });
    await userEvent.click(screen.getByRole('button', { name: 'Deshacer' }));
    expect(await screen.findByText('Listo: Luz Marina Pérez vuelve a la 201')).toBeVisible();
    expect(de(CAMBIAR)[1]?.cuerpo).toMatchObject({ versionVista: 5, totalVisto: null });
    expect(screen.queryByRole('button', { name: 'Deshacer' })).toBeNull();
  });

  it('si deshacer no se puede, lo dice y no lo da por hecho', async () => {
    let vez = 0;
    await abrir({
      [CAMBIAR]: () =>
        (vez += 1) === 1 ? exito(reservaDe()) : error(409, 'reserva.habitacion_ocupada'),
    });
    await elegir(H202);
    await tocar(await guardar());
    await userEvent.click(await screen.findByRole('button', { name: 'Deshacer' }));
    expect(await screen.findByText('La 201 ya está ocupada')).toBeVisible();
  });
});

describe('cambiar las fechas', () => {
  const subio = cotizado({ total: '540000.00', agregadas: 1 });

  it('dice el total de antes y el de ahora, manda el que se vio y no ofrece deshacer', async () => {
    const { de } = await abrir({
      [COTIZAR_CAMBIO]: () => exito(subio),
      [CAMBIAR]: () => exito(reservaDe({ total: '540000.00' })),
    });
    salirEl(4);
    expect(await screen.findByText(/El total pasa de \$\s360\.000 a \$\s540\.000/)).toBeVisible();
    await tocar(await guardar());
    expect(await screen.findByText(/^Luz Marina Pérez queda del /)).toBeVisible();
    expect(de(CAMBIAR)[0]?.cuerpo).toMatchObject({ salida: dia(4), totalVisto: '540000.00' });
    expect(screen.queryByRole('button', { name: 'Deshacer' })).toBeNull();
  });

  it('ocupada esas noches: no deja guardar y se cambia de habitación ahí mismo', async () => {
    await abrir({
      [COTIZAR_CAMBIO]: (_c, _p, consulta) =>
        consulta?.['habitacionId'] === H202
          ? exito(subio)
          : error(409, 'reserva.habitacion_ocupada'),
    });
    salirEl(4);
    expect(await screen.findByText('Está ocupada en esas noches')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Guardar el cambio' })).toBeNull();
    await elegir(H202);
    expect(await guardar()).toBeVisible();
    expect(screen.queryByText('Está ocupada en esas noches')).toBeNull();
  });

  it('si el precio cambia al guardar, muestra el nuevo y vuelve a preguntar', async () => {
    let total = '540000.00';
    const { de } = await abrir({
      [COTIZAR_CAMBIO]: () => exito(cotizado({ total, agregadas: 1 })),
      [CAMBIAR]: (cuerpo) => {
        if ((cuerpo as { totalVisto: string }).totalVisto === '600000.00') {
          return exito(reservaDe({ total }));
        }
        total = '600000.00';
        return error(409, 'reserva.precio_cambio');
      },
    });
    salirEl(4);
    await tocar(await guardar());
    expect(await screen.findByText('El precio cambió mientras hablaban')).toBeVisible();
    expect(await screen.findByText(/a \$\s600\.000/)).toBeVisible();
    await tocar(await guardar());
    expect(de(CAMBIAR)).toHaveLength(2);
    expect(await screen.findByText(/^Luz Marina Pérez queda del /)).toBeVisible();
  });

  it('sin respuesta no se da por hecho, y reintentar manda lo mismo', async () => {
    let vez = 0;
    const { de } = await abrir({
      [CAMBIAR]: () => ((vez += 1) === 1 ? error(503) : exito(reservaDe())),
    });
    await elegir(H202);
    await tocar(await guardar());
    expect(await screen.findByText('No sabemos si quedó el cambio')).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('Luz Marina Pérez pasó de la 201 a la 202')).toBeVisible();
    expect(de(CAMBIAR)[1]?.cuerpo).toEqual(de(CAMBIAR)[0]?.cuerpo);
  });

  it('si alguien la cambió, solo queda cerrar', async () => {
    await abrir({ [CAMBIAR]: () => error(409, 'reserva.cambio_entretanto') });
    await elegir(H202);
    await tocar(await guardar());
    expect(await screen.findByText('Alguien cambió esta reserva hace un momento')).toBeVisible();
    expect(screen.queryByLabelText('Habitación')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Guardar el cambio' })).toBeNull();
  });
});

describe('según la reserva y quién mira', () => {
  it('la que ya empezó solo se alarga', async () => {
    const enCurso = estadiaDe({ entrada: dia(-1), salida: dia(1) });
    await abrir({}, [habitacionDe('201', [enCurso])], 'Alargar la estadía');
    expect(screen.queryByLabelText('Habitación')).toBeNull();
    expect(screen.queryByLabelText('Entrada')).toBeNull();
    salirEl(0);
    fireEvent.blur(screen.getByLabelText('Salida'));
    expect(
      await screen.findByText(
        'Ya empezó: aquí solo se puede quedar más noches. Si se va hoy, abre su cuenta y toca «Se va hoy».',
      ),
    ).toBeVisible();
  });

  it('la que ya terminó no se cambia', async () => {
    vi.stubGlobal('matchMedia', conAncho(90));
    const ida = estadiaDe({ entrada: dia(-3), salida: dia(-1) });
    renderizarApp('/calendario', {
      ...conCalendario([]),
      [CALENDARIO]: calendarioDe([habitacionDe('201', [ida])]),
    });
    await userEvent.click(await screen.findByRole('button', { name: /^Luz Marina Pérez/ }));
    expect(screen.queryByRole('button', { name: 'Cambiar habitación o fechas' })).toBeNull();
  });

  it('con PIN, bajar el total pide la contraseña', async () => {
    await abrir({
      ...CON_SESION,
      'GET /api/v1/sesion/yo': () => exito({ ...PERFIL, conPin: true }),
      [COTIZAR_CAMBIO]: () => exito(cotizado({ total: '180000.00', quitadas: 1 })),
    });
    salirEl(2);
    expect(await screen.findByText('Bajar el total se hace con contraseña')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Guardar el cambio' })).toBeNull();
  });
});
