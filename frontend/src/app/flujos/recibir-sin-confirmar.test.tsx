import { act, cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { error } from './app-falsa';
import { boton, enOrden, HACER, llenar, sinSenal } from './apoyo-recibir';
import { conRecibir, RECIBIR, RECIBIR_YA } from './datos-recibir';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('un check-in sin confirmar no se pierde (#103)', () => {
  const LLEGADAS = { name: 'Ver Llegadas' };

  it('sigue ahí al volver, aunque pase una hora, y se reintenta con los mismos datos', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { usuario, de, enrutador } = await llenar(enOrden(sinSenal), true);
    await usuario.click(await boton(HACER));
    await usuario.click(await screen.findByRole('link', LLEGADAS));
    expect(enrutador.state.location.pathname).toBe('/llegadas');
    await act(() => vi.advanceTimersByTimeAsync(3_600_000));
    await act(() => enrutador.navigate({ to: '/reservas/recibir' }));
    await usuario.click(await boton('Reintentar'));
    expect(await screen.findByText(/ya está en la/)).toBeVisible();
    const [primero, segundo] = de(RECIBIR_YA);
    expect(segundo?.cuerpo).toEqual(primero?.cuerpo);
  });

  it('la respuesta que llega después de salir también cuenta', async () => {
    let responder: (r: ReturnType<typeof error>) => void = () => undefined;
    const normal = conRecibir()[RECIBIR_YA];
    let pedido: unknown = null;
    const { usuario, enrutador } = await llenar({
      [RECIBIR_YA]: (cuerpo) => {
        pedido = cuerpo;
        return new Promise((listo) => {
          responder = listo;
        });
      },
    });
    await usuario.click(await boton(HACER));
    await act(() => enrutador.navigate({ to: '/llegadas' }));
    await act(async () => {
      const r = await normal?.(pedido, undefined, undefined);
      if (r) responder(r);
    });
    await act(() => enrutador.navigate({ to: '/reservas/recibir' }));
    expect(await screen.findByRole('radio', { name: /^203/ })).not.toBeChecked();
    expect(screen.queryByText('No sabemos si quedó el check-in')).toBeNull();
    expect(enrutador.state.location.pathname).toBe(RECIBIR);
  });

  it('si quedó y alguien lo cambió, no deja listo otro check-in', async () => {
    const { usuario, de } = await llenar(enOrden(sinSenal, () => error(409, 'reserva.id_en_uso')));
    await usuario.click(await boton(HACER));
    await usuario.click(await boton('Reintentar'));
    expect(await screen.findByText(/sí quedó, y alguien lo cambió/)).toBeVisible();
    expect(screen.getByRole('link', LLEGADAS)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull();
    await usuario.click(await boton('Recibir a otro huésped'));
    expect(await screen.findByRole('radio', { name: /^203/ })).not.toBeChecked();
    expect(de(RECIBIR_YA)).toHaveLength(2);
  });

  it('si se insiste y no se aclara, dice por qué y deja empezar otro', async () => {
    const { usuario } = await llenar(enOrden(sinSenal, sinSenal));
    await usuario.click(await boton(HACER));
    await usuario.click(await boton('Reintentar'));
    expect(await screen.findByText('Sigue sin responder. Revisa tu internet.')).toBeVisible();
    await usuario.click(await boton(/Ya lo busqué en Llegadas/));
    expect(await screen.findByRole('radio', { name: /^203/ })).not.toBeChecked();
  });

  it('salir de la sesión lo pregunta antes', async () => {
    const confirmar = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const { usuario } = await llenar(enOrden(sinSenal));
    await usuario.click(await boton(HACER));
    await usuario.click(await screen.findByRole('link', LLEGADAS));
    await usuario.click(
      (await screen.findAllByRole('button', { name: 'Salir' }))[0] as HTMLElement,
    );
    expect(confirmar).toHaveBeenCalledWith(expect.stringContaining('check-in sin confirmar'));
    confirmar.mockRestore();
  });
});
