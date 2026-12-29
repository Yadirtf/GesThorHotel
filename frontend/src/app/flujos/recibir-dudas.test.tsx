import { act, cleanup, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { exito, sumarDias } from '@gesthor/dominio';

import { error } from './app-falsa';
import { boton, enOrden, HACER, llenar, sinSenal } from './apoyo-recibir';
import { HOTEL, paraHoy, PARA_HOY, RECIBIR_YA } from './datos-recibir';
import { cotiza, COTIZAR, HOY, tipoDe } from './datos-reservas';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('no se sabe si quedó (#103)', () => {
  it('quita el formulario, pide no entregar la llave y repite el mismo pedido', async () => {
    const { de, usuario } = await llenar(enOrden(sinSenal));
    await usuario.click(await boton(HACER));
    expect(await screen.findByText('No sabemos si quedó el check-in')).toBeVisible();
    expect(screen.getByText(/No entregues la llave todavía/)).toBeVisible();
    expect(screen.queryByRole('radio')).toBeNull();
    await usuario.click(await boton('Reintentar'));
    expect(await screen.findByText(/ya está en la/)).toBeVisible();
    const [primero, segundo] = de(RECIBIR_YA);
    expect(segundo?.cuerpo).toEqual(primero?.cuerpo);
  });

  it('reintenta solo cuando vuelve el internet', async () => {
    const { usuario } = await llenar(enOrden(sinSenal));
    await usuario.click(await boton(HACER));
    await screen.findByText('No sabemos si quedó el check-in');
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    expect(await screen.findByText(/ya está en la/)).toBeVisible();
  });

  it('un «muy seguido» después de la duda no la aclara', async () => {
    const { usuario, de } = await llenar(
      enOrden(
        () => error(500),
        () => error(429),
      ),
    );
    await usuario.click(await boton(HACER));
    await usuario.click(await boton('Reintentar'));
    await waitFor(() => {
      expect(de(RECIBIR_YA)).toHaveLength(2);
    });
    expect(await boton('Reintentar')).toBeVisible();
    expect(screen.queryByRole('radio')).toBeNull();
  });
});

describe('la API no lo dejó (#103)', () => {
  it('si la tomaron se quita, lo demás sigue y se puede elegir otra', async () => {
    let habitaciones = HOTEL;
    const { usuario } = await llenar({
      [PARA_HOY]: () => exito({ habitaciones }),
      [RECIBIR_YA]: () => {
        habitaciones = [paraHoy('204')];
        return error(409, 'reserva.habitacion_ocupada');
      },
    });
    await usuario.click(await boton(HACER));
    expect(await screen.findByText('La 203 ya no está libre')).toBeVisible();
    await waitFor(() => {
      expect(screen.queryByRole('radio', { name: /^203/ })).toBeNull();
    });
    expect(await screen.findByRole('radio', { name: /^204/ })).not.toBeChecked();
    expect(screen.queryByRole('button', { name: 'Seguir sin sus datos' })).toBeNull();
  });

  it('si se había deshecho, el siguiente intento es otro check-in', async () => {
    const { usuario, de } = await llenar(enOrden(() => error(409, 'llegada.deshecha')));
    await usuario.click(await boton(HACER));
    expect(await screen.findByText('Este check-in se deshizo')).toBeVisible();
    await usuario.click(await boton(HACER));
    expect(await screen.findByText(/ya está en la/)).toBeVisible();
    const ids = de(RECIBIR_YA).map(({ cuerpo }) => (cuerpo as { llegadaId: string }).llegadaId);
    expect(new Set(ids).size).toBe(2);
  });
});

describe('lo que cambia mientras se habla (#103)', () => {
  it('dos toques seguidos lo reciben una sola vez', async () => {
    const { usuario, de } = await llenar();
    await usuario.dblClick(await boton(HACER));
    expect(await screen.findByText(/ya está en la/)).toBeVisible();
    expect(de(RECIBIR_YA)).toHaveLength(1);
  });

  it('un precio nuevo se dice antes de entregar la llave', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let total = '180000.00';
    const { usuario, de } = await llenar(
      { [COTIZAR]: (...datos) => cotiza([tipoDe({ total })])(...datos) },
      true,
    );
    total = '200000.00';
    await act(() => vi.advanceTimersByTimeAsync(61_000));
    expect(await screen.findByText(/antes de entregar la llave/)).toBeVisible();
    await usuario.click(await boton(HACER));
    expect(de(RECIBIR_YA)).toHaveLength(0);
    await usuario.click(await boton('Ya se lo dije'));
    await usuario.click(await boton(HACER));
    await waitFor(() => {
      expect(de(RECIBIR_YA)[0]?.cuerpo).toMatchObject({ totalVisto: total });
    });
  });

  it('de madrugada cobra la noche que corre, y a las cinco avisa que ya es otra', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, now: new Date(`${HOY}T04:59:00-05:00`) });
    const { de } = await llenar({}, true);
    expect(screen.getByText(/^Se cobra la noche del .*: sale hoy, /)).toBeVisible();
    expect(de(PARA_HOY)[0]?.consulta).toMatchObject({ entrada: sumarDias(HOY, -1), salida: HOY });
    await act(() => vi.advanceTimersByTimeAsync(90_000));
    expect(await screen.findByText(/^Ya amaneció/)).toBeVisible();
    await waitFor(() => {
      expect(de(PARA_HOY).at(-1)?.consulta).toMatchObject({ entrada: HOY });
    });
    // Lo que ya se había dicho sigue.
    expect(screen.queryByRole('button', { name: 'Seguir sin sus datos' })).toBeNull();
  });
});
