import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';

import { exito } from '@gesthor/dominio';

import { error, PERFIL } from './app-falsa';
import { tocar } from './apoyo-cancelar';
import { abrirCuenta, CONSUMO, FOLIO, folioDe, PAGO, POR_ID, renglon } from './datos-folios';

afterEach(cleanup);

const texto = (t: RegExp) => screen.findByText(t);
const tarjeta = (nombre: string) => screen.findByRole('region', { name: nombre });

describe('la cuenta de una reserva', () => {
  it('dice primero cuánto falta, y debajo por qué', async () => {
    abrirCuenta({
      [FOLIO]: () =>
        exito(folioDe([renglon({}), renglon({ tipo: 'pago', monto: '60000.00', medio: 'nequi' })])),
    });
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Cuenta de Luz Marina Pérez' }),
    ).toBeVisible();
    expect(await tarjeta('Saldo')).toHaveTextContent(/Falta por pagar \$\s132\.000/);
    expect(await tarjeta('Cargos')).toHaveTextContent(/Hospedaje.*1 noche a.*2 gaseosas/);
    expect(await tarjeta('Pagos')).toHaveTextContent(/Pago, Nequi/);
  });

  it('un consumo se agrega con qué fue y cuánto vale, y la cuenta queda al día', async () => {
    const { de } = abrirCuenta();
    await tocar('Agregar consumo');
    const dialogo = within(await screen.findByRole('dialog'));
    await userEvent.click(dialogo.getByRole('button', { name: 'Agregar' }));
    expect(dialogo.getByText('Escribe qué consumió')).toBeVisible();
    expect(de(CONSUMO)).toHaveLength(0);
    await userEvent.type(dialogo.getByLabelText(/Qué consumió/), '2 gaseosas');
    await userEvent.type(dialogo.getByLabelText(/Valor total/), '12000');
    await userEvent.click(dialogo.getByRole('button', { name: /^Agregar \$\s12\.000$/ }));
    expect(await texto(/^Agregamos 2 gaseosas$/)).toBeVisible();
    expect(await tarjeta('Saldo')).toHaveTextContent(/\$\s192\.000/);
    expect(de(CONSUMO)[0]?.cuerpo).toMatchObject({ concepto: '2 gaseosas', monto: '12000.00' });
  });

  it('el pago viene lleno con lo que falta y pide elegir el medio', async () => {
    const { de } = abrirCuenta();
    await tocar('Registrar pago');
    const dialogo = within(await screen.findByRole('dialog'));
    const registrar = dialogo.getByRole('button', { name: /^Registrar \$\s180\.000$/ });
    await userEvent.click(registrar);
    expect(dialogo.getByText('Elige cómo paga')).toBeVisible();
    await userEvent.click(dialogo.getByRole('radio', { name: 'Efectivo' }));
    await userEvent.click(registrar);
    expect(await texto(/^Registramos el pago de \$\s180\.000$/)).toBeVisible();
    expect(await tarjeta('Saldo')).toHaveTextContent('Todo pagado');
    expect(screen.queryByRole('button', { name: 'Registrar pago' })).not.toBeInTheDocument();
    expect(de(PAGO)[0]?.cuerpo).toMatchObject({
      medio: 'efectivo',
      monto: '180000.00',
      saldoVisto: '180000.00',
    });
  });

  it('un abono dice cuánto queda, y de más no deja', async () => {
    const { de } = abrirCuenta();
    await tocar('Registrar pago');
    const dialogo = within(await screen.findByRole('dialog'));
    const cuanto = dialogo.getByLabelText(/Cuánto paga/);
    await userEvent.clear(cuanto);
    await userEvent.type(cuanto, '80000');
    expect(dialogo.getByText(/Quedan por pagar \$\s100\.000/)).toBeVisible();
    await userEvent.type(cuanto, '0');
    expect(dialogo.getByText(/Escribe ese valor o menos/)).toBeVisible();
    await userEvent.click(dialogo.getByRole('radio', { name: 'Nequi' }));
    await userEvent.click(dialogo.getByRole('button', { name: 'Registrar pago' }));
    expect(de(PAGO)).toHaveLength(0);
  });

  it('con PIN se agregan consumos, y el pago pide la contraseña', async () => {
    abrirCuenta({ 'GET /api/v1/sesion/yo': () => exito({ ...PERFIL, conPin: true }) });
    expect(await screen.findByRole('button', { name: 'Agregar consumo' })).toBeVisible();
    await tocar('Registrar pago');
    expect(await texto(/^Escribe tu contraseña para seguir$/)).toBeVisible();
  });

  it('cancelada sin cobro no tiene nada que cobrar; con cobro, dice por qué', async () => {
    const cancelada = { cancelacion: { motivo: 'huesped', penalidad: '0.00' }, cancelable: [] };
    abrirCuenta({ [FOLIO]: () => exito(folioDe([], { penalidad: '0.00' })) }, cancelada);
    expect(await texto(/^No hay nada por cobrar$/)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Agregar consumo' })).not.toBeInTheDocument();
    cleanup();
    abrirCuenta({ [FOLIO]: () => exito(folioDe([], { penalidad: '36000.00' })) }, cancelada);
    expect(await tarjeta('Cargos')).toHaveTextContent(/Cobro por cancelar.*\$\s36\.000/);
  });

  it('pagó antes de cancelar: queda a su favor', async () => {
    abrirCuenta(
      {
        [FOLIO]: () =>
          exito(
            folioDe([renglon({ tipo: 'pago', monto: '180000.00', medio: 'tarjeta' })], {
              penalidad: '36000.00',
            }),
          ),
      },
      { cancelacion: { motivo: 'no-show', penalidad: '36000.00' }, cancelable: [] },
    );
    expect(await tarjeta('Saldo')).toHaveTextContent(/A favor del huésped \$\s144\.000/);
    expect(await tarjeta('Cargos')).toHaveTextContent('Cobro porque no llegó');
  });

  it('si no se encuentra, manda a buscarla; sin el permiso, dice quién la atiende', async () => {
    abrirCuenta({ [FOLIO]: () => error(404), [POR_ID]: () => error(404) });
    expect(await texto(/^No encontramos esta cuenta$/)).toBeVisible();
    expect(screen.getByRole('link', { name: 'Ir a Reservas' })).toBeVisible();
    cleanup();
    abrirCuenta({ [FOLIO]: () => error(403) });
    expect(await texto(/^Las cuentas las atiende recepción$/)).toBeVisible();
  });
});
