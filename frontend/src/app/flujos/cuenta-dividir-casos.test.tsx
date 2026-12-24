import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';

import { exito } from '@gesthor/dominio';

import { error } from './app-falsa';
import { tocar } from './apoyo-cancelar';
import {
  abrirCuenta,
  FOLIO,
  folioDe,
  folioDividido,
  PAGO,
  renglon,
  REPARTOS,
} from './datos-folios';

afterEach(cleanup);

const GASEOSAS = renglon({ id: '50000000-0000-4000-8000-000000000001', monto: '12001.00' });
const anticipo = (monto: string) =>
  renglon({ tipo: 'pago', concepto: null, medio: 'nequi', cuenta: 1, monto });
const abrir = (folio: ReturnType<typeof folioDe>, otra: object = {}) =>
  abrirCuenta({ [FOLIO]: () => exito(folio), [REPARTOS]: () => exito(folio), ...otra });
const enDialogo = async () => within(await screen.findByRole('dialog'));
const elegir = async (nombre: string | RegExp) => {
  await userEvent.click((await enDialogo()).getByRole('radio', { name: nombre }));
};
const poner = async (etiqueta: RegExp, opcion: string) => {
  await userEvent.selectOptions((await enDialogo()).getByLabelText(etiqueta), opcion);
};

describe('dividir sin sorpresas (#96)', () => {
  it('con anticipo, el hospedaje se queda en la 1 y los consumos pasan a la 2', async () => {
    const { de } = abrir(folioDe([GASEOSAS, anticipo('90000.00')]));
    await tocar('Dividir la cuenta');
    await elegir('Hospedaje aparte');
    const dialogo = await enDialogo();
    expect(dialogo.getByText(/porque ya tiene pagos/)).toBeVisible();
    await userEvent.click(dialogo.getByRole('button', { name: 'Dividir la cuenta' }));
    expect(de(REPARTOS)[0]?.cuerpo).toEqual({
      versionVista: 0,
      cargos: [{ consumoId: GASEOSAS.id, porcentajes: [0, 100] }],
    });
  });

  it('teclear sobre el porcentaje lo reemplaza', async () => {
    abrir(folioDe([GASEOSAS]));
    await tocar('Dividir la cuenta');
    await elegir('Cargo por cargo');
    await poner(/^Hospedaje, /, 'Por porcentaje');
    const primera = (await enDialogo()).getByLabelText(/^Cuenta 1 \(%\)/);
    await userEvent.tab();
    primera.focus();
    await userEvent.keyboard('70');
    expect(primera).toHaveValue('70');
  });

  it('de tres a dos, los tercios quedan en mitades; lo que era de la 3 vuelve a la 1 y se dice', async () => {
    const tercios = [34, 33, 33];
    const cargos = [
      { consumoId: null, porcentajes: tercios },
      { consumoId: GASEOSAS.id, porcentajes: [0, 0, 100] },
    ];
    const { de } = abrir(folioDividido([GASEOSAS], cargos));
    await tocar('Cambiar quién paga');
    await poner(/En cuántas cuentas/, '2 cuentas');
    const dialogo = await enDialogo();
    expect(dialogo.getByText(/pasó a la Cuenta 1\. Revísalo/)).toBeVisible();
    await userEvent.click(dialogo.getByRole('button', { name: 'Guardar cambios' }));
    expect(de(REPARTOS)[0]?.cuerpo).toMatchObject({
      cargos: [{ porcentajes: [50, 50] }, { porcentajes: [100] }],
    });
  });

  it('«Cargo por cargo» parte de lo que se veía, y no pierde lo elegido al mirar otro modo', async () => {
    abrir(folioDe([GASEOSAS]));
    await tocar('Dividir la cuenta');
    await elegir('Hospedaje aparte');
    await elegir('Cargo por cargo');
    const dialogo = await enDialogo();
    expect(dialogo.getByLabelText(/^Hospedaje, /)).toHaveValue('2');
    await poner(/^2 gaseosas, /, 'Cuenta 2');
    await elegir('Partes iguales');
    await elegir('Cargo por cargo');
    expect(dialogo.getByLabelText(/^2 gaseosas, /)).toHaveValue('2');
  });

  it('si ya no admite más cambios, lo dice y no deja insistir', async () => {
    abrir(folioDe([GASEOSAS]), { [REPARTOS]: () => error(409, 'folio.reparto_tope') });
    await tocar('Dividir la cuenta');
    await elegir('Hospedaje aparte');
    const dialogo = await enDialogo();
    await userEvent.click(dialogo.getByRole('button', { name: 'Dividir la cuenta' }));
    expect(await dialogo.findByText(/ya no admite más cambios/)).toBeVisible();
    expect(dialogo.queryByRole('button', { name: 'Dividir la cuenta' })).toBeNull();
  });
});

describe('cobrar sin perder lo escrito (#96)', () => {
  it('elegir quién paga no cambia el valor, y antes no se propone ninguno', async () => {
    const dividida = folioDividido([GASEOSAS], [{ consumoId: null, porcentajes: [0, 100] }]);
    const { de } = abrir(dividida, { [PAGO]: () => exito(dividida) });
    await tocar('Registrar pago');
    const dialogo = await enDialogo();
    const valor = dialogo.getByLabelText(/Cuánto paga/);
    expect(valor).toHaveValue('');
    expect(dialogo.getByText('Primero elige quién paga.')).toBeVisible();
    await userEvent.type(valor, '10000');
    await elegir(/^Cuenta 1/);
    expect(valor).toHaveValue('10.000');
    await elegir('Nequi');
    await userEvent.click(dialogo.getByRole('button', { name: /^Registrar \$\s10\.000$/ }));
    expect(de(PAGO)[0]?.cuerpo).toMatchObject({ monto: '10000.00', saldoVisto: '12001.00' });
  });
});
