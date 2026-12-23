import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';

import { exito, fallo } from '@gesthor/dominio';

import { error, type Manejadores } from './app-falsa';
import { tocar } from './apoyo-cancelar';
import { abrirCuenta, FOLIO, folioDe, PAGO, renglon } from './datos-folios';

afterEach(cleanup);

const sinRed = () => fallo({ tipo: 'red' as const, causa: new Error('sin red') });
const pagar = async () => {
  await tocar('Registrar pago');
  await userEvent.click(await screen.findByRole('radio', { name: 'Efectivo' }));
  await tocar(/^Registrar \$/);
};

describe('cuando un pago no sale a la primera', () => {
  it('sin respuesta no se sabe si quedó: reintenta el mismo y no lo cobra dos veces', async () => {
    let conRed = true;
    const app: { guardado?: string } = {};
    const { de } = abrirCuenta({
      [FOLIO]: () => (conRed ? exito(folioDe()) : sinRed()),
      [PAGO]: (cuerpo) => {
        const { movimientoId } = cuerpo as { movimientoId: string };
        if (app.guardado) {
          conRed = true;
          return exito(
            folioDe([
              renglon({ id: movimientoId, tipo: 'pago', monto: '180000.00', medio: 'efectivo' }),
            ]),
          );
        }
        conRed = false;
        app.guardado = movimientoId;
        return sinRed();
      },
    });
    await pagar();
    expect(await screen.findByText('No sabemos si quedó el pago')).toBeVisible();
    expect(screen.getByRole('radio', { name: 'Efectivo' })).toBeDisabled();
    // Cerrarlo no lo olvida.
    await tocar('Volver');
    expect(await screen.findByText('No sabemos si quedó el pago')).toBeVisible();
    await tocar('Revisar y reintentar');
    await userEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Reintentar' }),
    );
    expect(await screen.findByText('Todo pagado')).toBeVisible();
    const [uno, dos] = de(PAGO);
    expect(dos?.cuerpo).toEqual(uno?.cuerpo);
  });

  it('se resolvió que no quedó: vuelve con lo escrito y el mismo id, por si el primero llega tarde', async () => {
    let caida = true;
    const { de } = abrirCuenta({ [PAGO]: () => (caida ? error(502) : error(429)) });
    await pagar();
    await screen.findByText('No quedó anotado');
    await tocar('Volver');
    caida = false;
    await tocar('Volver a anotarlo');
    expect(await screen.findByRole('radio', { name: 'Efectivo' })).toBeChecked();
    await tocar(/^Registrar \$/);
    await waitFor(() => {
      expect(de(PAGO)).toHaveLength(2);
    });
    const [uno, dos] = de(PAGO);
    expect(dos?.cuerpo).toEqual(uno?.cuerpo);
  });

  it('otro equipo cobró todo con el diálogo abierto: lo dice y no deja cobrar', async () => {
    let movimientos: ReturnType<typeof renglon>[] = [];
    const { de } = abrirCuenta({
      [FOLIO]: () => exito(folioDe(movimientos)),
      [PAGO]: () => {
        movimientos = [renglon({ tipo: 'pago', monto: '180000.00', medio: 'nequi' })];
        return error(409, 'folio.saldo_cambio');
      },
    });
    await pagar();
    expect(await screen.findByText('Ya no falta nada por pagar')).toBeVisible();
    expect(screen.queryByRole('button', { name: /^Registrar/ })).not.toBeInTheDocument();
    expect(de(PAGO)).toHaveLength(1);
  });

  it('si al volver a leer la cuenta aparece, quedó: no hay nada que reintentar', async () => {
    let id = '';
    const { de } = abrirCuenta({
      [FOLIO]: () =>
        exito(
          folioDe(id ? [renglon({ id, tipo: 'pago', monto: '180000.00', medio: 'efectivo' })] : []),
        ),
      [PAGO]: (cuerpo) => {
        id = (cuerpo as { movimientoId: string }).movimientoId;
        return error(502);
      },
    });
    await pagar();
    expect(await screen.findByText(/^Registramos el pago de/)).toBeVisible();
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(de(PAGO)).toHaveLength(1);
  });

  it('si otro equipo agregó algo, muestra lo que falta ahora antes de cobrar', async () => {
    let movimientos: ReturnType<typeof renglon>[] = [];
    const cambios: Manejadores = {
      [FOLIO]: () => exito(folioDe(movimientos)),
      [PAGO]: () => {
        movimientos = [renglon({})];
        return error(409, 'folio.saldo_cambio');
      },
    };
    abrirCuenta(cambios);
    await pagar();
    const dialogo = within(await screen.findByRole('dialog'));
    expect(await dialogo.findByText('Cambió lo que falta por pagar')).toBeVisible();
    expect(await dialogo.findByRole('button', { name: /^Registrar \$\s192\.000$/ })).toBeEnabled();
  });

  it('muy seguido: dice que no se anotó y conserva lo escrito', async () => {
    abrirCuenta({ [PAGO]: () => error(429) });
    await pagar();
    expect(await screen.findByText('Hiciste muchos cambios seguidos')).toBeVisible();
    expect(screen.getByRole('radio', { name: 'Efectivo' })).toBeChecked();
  });
});
