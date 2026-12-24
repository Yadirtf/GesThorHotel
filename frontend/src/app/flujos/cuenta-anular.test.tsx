import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';

import { exito, fallo } from '@gesthor/dominio';

import { error, type Manejadores, PERFIL } from './app-falsa';
import { tocar } from './apoyo-cancelar';
import {
  abrirCuenta,
  ANULAR_CONSUMO,
  ANULAR_PAGO,
  FOLIO,
  folioDe,
  inversoDe,
  renglon,
} from './datos-folios';
import { conReservas } from './datos-reservas';

afterEach(cleanup);

const GASEOSAS = renglon({ id: '50000000-0000-4000-8000-000000000001' });
const NEQUI = renglon({
  ...{ id: '50000000-0000-4000-8000-000000000002', tipo: 'pago', monto: '60000.00' },
  ...{ concepto: null, medio: 'nequi' },
});
const tarjeta = (nombre: string) => screen.findByRole('region', { name: nombre });
const enDialogo = async () => within(await screen.findByRole('dialog'));
const elegir = async (nombre: string) => {
  await userEvent.click(await screen.findByRole('radio', { name: nombre }));
};
const TODO = conReservas('folios.gestionar', 'folios.anular_pagos');

/** Una API con un consumo y un pago, que anula lo que le piden. */
function abrir(cambio: Manejadores = {}) {
  const movimientos = [GASEOSAS, NEQUI];
  const anular =
    (original: typeof GASEOSAS): Manejadores[string] =>
    (cuerpo) => {
      movimientos.push(inversoDe(original, (cuerpo as { motivo: string }).motivo));
      return exito(folioDe([...movimientos]));
    };
  return abrirCuenta({
    ...TODO,
    [FOLIO]: () => exito(folioDe([...movimientos])),
    [ANULAR_CONSUMO]: anular(GASEOSAS),
    [ANULAR_PAGO]: anular(NEQUI),
    ...cambio,
  });
}

describe('anular lo que quedó mal en la cuenta', () => {
  it('un consumo: pide el motivo, sigue a la vista tachado y ofrece anotarlo bien', async () => {
    const { de } = abrir();
    await tocar(/^Anular 2 gaseosas, \$\s12\.000$/);
    const dialogo = await enDialogo();
    expect(dialogo.getByText(/^Vas a anular/)).toHaveFocus();
    expect(dialogo.queryByRole('radio', { name: 'La forma de pago está mal' })).toBeNull();
    await userEvent.click(dialogo.getByRole('button', { name: /^Anular \$\s12\.000$/ }));
    expect(dialogo.getByText('Elige por qué lo anulas')).toBeVisible();
    expect(de(ANULAR_CONSUMO)).toHaveLength(0);
    await elegir('El valor está mal');
    await userEvent.click(dialogo.getByRole('button', { name: /^Anular \$\s12\.000$/ }));
    expect(await screen.findByText('Anulamos 2 gaseosas')).toBeVisible();
    expect(de(ANULAR_CONSUMO)[0]).toMatchObject({
      cuerpo: { motivo: 'valor-equivocado' },
      parametros: { movimientoId: GASEOSAS.id },
    });
    const cargos = await tarjeta('Cargos');
    expect(cargos).toHaveTextContent(
      /2 gaseosas.*Anulado.*El valor está mal.*No suma: \$\s12\.000/,
    );
    expect(within(cargos).queryByRole('button', { name: /^Anular/ })).not.toBeInTheDocument();
    expect(await tarjeta('Saldo')).toHaveTextContent(/Falta por pagar \$\s120\.000/);

    await tocar('Anotarlo bien');
    expect((await enDialogo()).getByLabelText(/Qué consumió/)).toHaveValue('2 gaseosas');
  });

  it('un pago: avisa que no devuelve el dinero, y vuelve a deberse', async () => {
    const { de } = abrir();
    await tocar(/^Anular el pago por Nequi, \$\s60\.000$/);
    expect((await enDialogo()).getByText(/Anularlo no devuelve el dinero/)).toBeVisible();
    await elegir('La forma de pago está mal');
    await tocar(/^Anular \$\s60\.000$/);
    expect(await screen.findByText(/^Anulamos el pago de \$\s60\.000$/)).toBeVisible();
    expect(de(ANULAR_PAGO)[0]?.cuerpo).toEqual({ motivo: 'medio-equivocado' });
    await tocar('Anotarlo bien');
    const otra = await enDialogo();
    expect(otra.getByLabelText(/Cuánto paga/)).toHaveValue('60.000');
    expect(otra.getByRole('radio', { name: 'Nequi' })).not.toBeChecked();
    // Volver no pierde el atajo.
    await userEvent.click(otra.getByRole('button', { name: 'Volver' }));
    expect(await screen.findByRole('button', { name: 'Anotarlo bien' })).toBeVisible();
  });

  it('un pago con el valor mal: conserva el medio y no propone otro valor', async () => {
    abrir();
    await tocar(/^Anular el pago/);
    await elegir('El valor está mal');
    await tocar(/^Anular \$/);
    await tocar('Anotarlo bien');
    const dialogo = await enDialogo();
    expect(dialogo.getByLabelText(/Cuánto paga/)).toHaveValue('');
    expect(dialogo.getByRole('radio', { name: 'Nequi' })).toBeChecked();
  });

  it('recepción no quita un consumo ya pagado: dice quién puede', async () => {
    const pagado = { ...NEQUI, monto: '192000.00' };
    abrir({
      ...conReservas('folios.gestionar'),
      [FOLIO]: () => exito(folioDe([GASEOSAS, pagado])),
    });
    await tocar(/^Anular 2 gaseosas/);
    expect(await screen.findByText('Esto lo anula el dueño o el administrador')).toBeVisible();
    expect((await enDialogo()).queryByRole('button', { name: /^Anular/ })).not.toBeInTheDocument();
  });

  it('si la cuenta ya no admite consumos, avisa que no se podrá anotar otra vez', async () => {
    abrir({ [FOLIO]: () => exito(folioDe([GASEOSAS], { admiteConsumos: false })) });
    await tocar(/^Anular 2 gaseosas/);
    expect(await screen.findByText(/Ya no podrás anotarlo otra vez/)).toBeVisible();
  });

  it('si era de otra reserva, manda a buscarla', async () => {
    abrir();
    await tocar(/^Anular 2 gaseosas/);
    await elegir('Es de otra reserva');
    await tocar(/^Anular \$/);
    expect(await screen.findByText('Anótalo en la reserva correcta.')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Ir a Reservas' })).toBeVisible();
  });

  it('avisa si va a quedar saldo a favor', async () => {
    const pagado = { ...NEQUI, monto: '192000.00' };
    abrir({ [FOLIO]: () => exito(folioDe([GASEOSAS, pagado])) });
    await tocar(/^Anular 2 gaseosas/);
    const dialogo = await enDialogo();
    expect(dialogo.getByText(/Quedarán \$\s12\.000 a favor del huésped/)).toBeVisible();
  });

  it('recepción anula consumos, y para un pago sabe a quién pedírselo', async () => {
    abrir(conReservas('folios.gestionar'));
    expect(await screen.findByRole('button', { name: /^Anular 2 gaseosas/ })).toBeVisible();
    const pagos = await tarjeta('Pagos');
    expect(within(pagos).queryByRole('button')).not.toBeInTheDocument();
    expect(pagos).toHaveTextContent('pídele al dueño o al administrador');
  });

  it('con PIN pide la contraseña', async () => {
    abrir({ 'GET /api/v1/sesion/yo': () => exito({ ...PERFIL, conPin: true }) });
    await screen.findByText(/Para anular algo o dividir la cuenta, entra con tu contraseña/);
    expect(screen.queryByRole('button', { name: /^Anular/ })).not.toBeInTheDocument();
    await tocar('Entrar con contraseña');
    expect(await screen.findByText('Escribe tu contraseña para seguir')).toBeVisible();
  });
});

describe('cuando anular no sale a la primera', () => {
  it('sin respuesta no se sabe: reintenta lo mismo, y no lo anula dos veces', async () => {
    let conRed = false;
    const sinRed = () => fallo({ tipo: 'red' as const, causa: new Error('sin red') });
    const movimientos = [GASEOSAS];
    let mandado = false;
    const { de } = abrir({
      [FOLIO]: () => (mandado && !conRed ? sinRed() : exito(folioDe([...movimientos]))),
      [ANULAR_CONSUMO]: () => {
        if (!mandado) {
          mandado = true;
          return sinRed();
        }
        conRed = true;
        movimientos.push(inversoDe(GASEOSAS, 'repetido'));
        return exito(folioDe([...movimientos]));
      },
    });
    await tocar(/^Anular 2 gaseosas/);
    await elegir('Está repetido');
    await tocar(/^Anular \$/);
    expect(await screen.findByText('No sabemos si quedó anulado')).toBeVisible();
    await tocar('Volver');
    await tocar('Revisar y reintentar');
    await userEvent.click((await enDialogo()).getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('Anulamos 2 gaseosas')).toBeVisible();
    const [uno, dos] = de(ANULAR_CONSUMO);
    expect(dos).toMatchObject({ cuerpo: uno?.cuerpo, parametros: uno?.parametros });
  });

  it('si otra persona lo anuló por otro motivo, lo dice y no ofrece seguir', async () => {
    const movimientos = [GASEOSAS];
    abrir({
      [FOLIO]: () => exito(folioDe([...movimientos])),
      [ANULAR_CONSUMO]: () => {
        movimientos.push(inversoDe(GASEOSAS, 'no-recibido'));
        return error(409, 'folio.ya_anulado');
      },
    });
    await tocar(/^Anular 2 gaseosas/);
    await elegir('Está repetido');
    await tocar(/^Anular \$/);
    expect(await screen.findByText('Ya estaba anulado')).toBeVisible();
    expect((await enDialogo()).queryByRole('button', { name: /^Anular/ })).not.toBeInTheDocument();
  });

  it.each([
    [403, undefined, 'No puedes anular pagos'],
    [429, undefined, 'Hiciste muchos cambios seguidos'],
    [502, undefined, 'No quedó anulado'],
  ])('con %i dice qué pasó', async (estado, codigo, titulo) => {
    abrir({ [ANULAR_PAGO]: () => error(estado, codigo) });
    await tocar(/^Anular el pago/);
    await elegir('Está repetido');
    await tocar(/^Anular \$/);
    expect(await screen.findByText(titulo)).toBeVisible();
  });
});
