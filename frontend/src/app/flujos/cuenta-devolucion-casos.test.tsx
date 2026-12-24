import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';

import { exito, fallo } from '@gesthor/dominio';

import { error } from './app-falsa';
import { tocar } from './apoyo-cancelar';
import { abrir, DE_MAS, devolver, elegir, enDialogo, pago, tarjeta } from './apoyo-devolucion';
import { DEVOLUCION, FOLIO, folioDe, folioDividido } from './datos-folios';
import { conReservas } from './datos-reservas';

afterEach(cleanup);

describe('cuando la devolución no sale a la primera (#236)', () => {
  it('sin respuesta avisa que no se entregue otra vez, y reintenta la misma', async () => {
    const sinRed = () => fallo({ tipo: 'red' as const, causa: new Error('sin red') });
    let conRed = true;
    const { de } = abrir({
      [FOLIO]: () => (conRed ? exito(folioDe([DE_MAS])) : sinRed()),
      [DEVOLUCION]: () => {
        conRed = false;
        return sinRed();
      },
    });
    await devolver();
    expect(await screen.findByText('No sabemos si quedó la devolución')).toBeVisible();
    expect(screen.getByText(/No entregues el dinero otra vez/)).toBeVisible();
    await userEvent.click((await enDialogo()).getByRole('button', { name: 'Reintentar' }));
    const [una, dos] = de(DEVOLUCION);
    expect(dos?.cuerpo).toEqual(una?.cuerpo);
  });

  it('otro equipo ya la registró: lo dice y no deja otra', async () => {
    let movimientos = [DE_MAS];
    const { de } = abrir({
      [FOLIO]: () => exito(folioDe(movimientos)),
      [DEVOLUCION]: () => {
        movimientos = [DE_MAS, pago('-60000.00')];
        return error(409, 'folio.a_favor_cambio');
      },
    });
    await devolver();
    expect(await screen.findByText('Ya no hay nada por devolver')).toBeVisible();
    expect((await enDialogo()).queryByRole('button', { name: /^Registrar/ })).toBeNull();
    expect(de(DEVOLUCION)).toHaveLength(1);
  });

  it('si otra persona ya devolvió lo de esa cuenta, lo dice aunque la otra siga a favor', async () => {
    const mitades = [{ consumoId: null, porcentajes: [50, 50] }];
    const pagos = [pago('100000.00'), pago('110000.00', 2)];
    let folio = folioDividido(pagos, mitades);
    abrir({
      [FOLIO]: () => exito(folio),
      [DEVOLUCION]: () => {
        folio = folioDividido([...pagos, pago('-20000.00', 2)], mitades);
        return error(409, 'folio.a_favor_cambio');
      },
    });
    await tocar('Registrar devolución');
    await elegir(/^Cuenta 2/);
    await elegir('Efectivo');
    await tocar(/^Registrar \$/);
    expect(await screen.findByText('Ya no hay nada por devolver')).toBeVisible();
    expect((await enDialogo()).queryByRole('button', { name: /^Registrar/ })).toBeNull();
  });

  it.each([
    ['folio.devolver_pide_autorizacion', 403, /la registra el dueño o el administrador$/],
    ['folio.a_favor_cambio', 409, 'Cambió lo que hay a favor'],
    ['folio.devolucion_mayor_a_favor', 409, 'Es más de lo que tiene a favor'],
    ['cuenta.requiere_contrasena', 403, 'Las devoluciones se registran con contraseña'],
  ])('%s se explica', async (codigo, estado, titulo) => {
    abrir({ [DEVOLUCION]: () => error(estado, codigo) });
    await devolver();
    expect(await screen.findByText(titulo)).toBeVisible();
  });
});

describe('anular una devolución (#236)', () => {
  it('avisa que no recupera el dinero, vuelve a quedar a favor y se anota bien', async () => {
    abrir();
    await devolver();
    await tocar(/^Anular la devolución en efectivo, \$\s60\.000$/);
    const dialogo = await enDialogo();
    expect(dialogo.getByText(/Anularla no recupera el dinero/)).toBeVisible();
    await elegir('Se devolvió de otra forma');
    await tocar(/^Anular \$\s60\.000$/);
    expect(await screen.findByText(/^Anulamos la devolución de \$\s60\.000$/)).toBeVisible();
    expect(await tarjeta('Pagos')).toHaveTextContent(/Anulada.*Se devolvió de otra forma/);
    expect(await tarjeta('Saldo')).toHaveTextContent(/A favor del huésped \$\s60\.000/);
    await tocar('Anotarla bien');
    const otra = await enDialogo();
    expect(otra.getByLabelText(/Cuánto se le devolvió/)).toHaveValue('60.000');
    expect(otra.getByRole('radio', { name: 'Efectivo' })).not.toBeChecked();
  });

  it('recepción no la anula: dice a quién pedirlo', async () => {
    abrir({
      ...conReservas('folios.gestionar'),
      [FOLIO]: () => exito(folioDe([DE_MAS, pago('-60000.00')])),
    });
    expect(await screen.findByText(/Si un pago o una devolución quedó mal/)).toBeVisible();
    expect(screen.queryByRole('button', { name: /^Anular la devolución/ })).toBeNull();
  });
});
