import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';

import { exito } from '@gesthor/dominio';

import { error } from './app-falsa';
import { tocar } from './apoyo-cancelar';
import { abrirCuenta, FOLIO, folioDe, PAGO, renglon } from './datos-folios';

afterEach(cleanup);

describe('el saldo cambia mientras se cobra', () => {
  it('no manda un valor que nadie vio: primero lo muestra', async () => {
    const movimientos: ReturnType<typeof renglon>[] = [];
    const { de } = abrirCuenta({
      [FOLIO]: () => exito(folioDe([...movimientos])),
      [PAGO]: () => error(429),
    });
    await tocar('Registrar pago');
    await userEvent.click(await screen.findByRole('radio', { name: 'Efectivo' }));
    movimientos.push(renglon({}));
    window.dispatchEvent(new Event('visibilitychange'));
    const dialogo = within(await screen.findByRole('dialog'));
    expect(await dialogo.findByText('Cambió lo que falta por pagar')).toBeVisible();
    await tocar(/^Registrar \$\s192\.000$/);
    expect(de(PAGO)).toHaveLength(0);
    await tocar(/^Registrar \$\s192\.000$/);
    await waitFor(() => {
      expect(de(PAGO)[0]).toMatchObject({
        cuerpo: { monto: '192000.00', saldoVisto: '192000.00' },
      });
    });
  });
});
