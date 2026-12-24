import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { afterEach, describe, expect, it } from 'vitest';

import { exito, fallo } from '@gesthor/dominio';

import { error, type Manejadores, PERFIL } from './app-falsa';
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
const pagoDe = (cuenta: number, monto: string) =>
  renglon({ tipo: 'pago', concepto: null, medio: 'nequi', cuenta, monto });
const tarjeta = (nombre: string) => screen.findByRole('region', { name: nombre });
const enDialogo = async () => within(await screen.findByRole('dialog'));
const elegir = async (nombre: string | RegExp) => {
  await userEvent.click((await enDialogo()).getByRole('radio', { name: nombre }));
};
const poner = async (etiqueta: RegExp, opcion: string) => {
  await userEvent.selectOptions((await enDialogo()).getByLabelText(etiqueta), opcion);
};
const HOSPEDAJE_APARTE = [{ consumoId: null, porcentajes: [0, 100] }];

/** Una API con un consumo de $ 12.001 y el hospedaje de $ 180.000, que divide lo que le piden. */
function abrir(
  cambio: Manejadores = {},
  inicial: ReturnType<typeof folioDe> = folioDe([GASEOSAS]),
) {
  let actual = inicial;
  return abrirCuenta({
    [FOLIO]: () => exito(actual),
    [REPARTOS]: (cuerpo) => {
      const { cargos, versionVista } = cuerpo as {
        cargos: { consumoId: string | null; porcentajes: number[] }[];
        versionVista: number;
      };
      actual = folioDividido([GASEOSAS], cargos, versionVista + 1);
      return exito(actual);
    },
    ...cambio,
  });
}

describe('dividir la cuenta (#96)', () => {
  it('el hospedaje aparte: tres toques, y cada cargo dice quién lo paga', async () => {
    const { de } = abrir();
    await tocar('Dividir la cuenta');
    const dialogo = await enDialogo();
    await userEvent.click(dialogo.getByRole('button', { name: 'Dividir la cuenta' }));
    expect(dialogo.getByText('Elige cómo la dividen')).toBeVisible();
    await elegir('Hospedaje aparte');
    expect(dialogo.getByRole('status')).toHaveTextContent(
      /Cuenta 1: falta \$\s12\.001 y Cuenta 2: falta \$\s180\.000/,
    );
    expect((await axe.run(document.body)).violations).toEqual([]);
    await userEvent.click(dialogo.getByRole('button', { name: 'Dividir la cuenta' }));
    expect(await screen.findByText('Guardamos quién paga cada cosa')).toBeVisible();
    expect(de(REPARTOS)[0]?.cuerpo).toEqual({ versionVista: 0, cargos: HOSPEDAJE_APARTE });
    expect(await tarjeta('Saldo')).toHaveTextContent(
      /Falta por pagar \$\s192\.001.*Cuenta 1 Consumosfalta \$\s12\.001Cuenta 2 Hospedajefalta \$\s180\.000/,
    );
    expect(await tarjeta('Cargos')).toHaveTextContent(
      /Hospedaje.*Paga la Cuenta 2.*2 gaseosas.*Paga la Cuenta 1/,
    );
    expect(screen.getByRole('button', { name: 'Cambiar quién paga' })).toBeVisible();
  });

  it('todo por partes iguales entre tres, sin perder un peso', async () => {
    const { de } = abrir();
    await tocar('Dividir la cuenta');
    await elegir('Partes iguales');
    await poner(/En cuántas cuentas/, '3 cuentas');
    await userEvent.click((await enDialogo()).getByRole('button', { name: 'Dividir la cuenta' }));
    await screen.findByText('Guardamos quién paga cada cosa');
    expect(de(REPARTOS)[0]?.cuerpo).toEqual({
      versionVista: 0,
      cargos: [
        { consumoId: null, porcentajes: [34, 33, 33] },
        { consumoId: GASEOSAS.id, porcentajes: [34, 33, 33] },
      ],
    });
  });

  it('cargo por cargo, con el porcentaje escrito: la última paga el resto', async () => {
    const { de } = abrir();
    await tocar('Dividir la cuenta');
    await elegir('Cargo por cargo');
    const dialogo = await enDialogo();
    await userEvent.click(dialogo.getByRole('button', { name: 'Dividir la cuenta' }));
    expect(dialogo.getByRole('alert')).toHaveTextContent(
      'Todo sigue en la Cuenta 1. Pasa al menos un cargo a otra cuenta.',
    );
    await poner(/^Hospedaje, /, 'Por porcentaje');
    const primera = dialogo.getByLabelText(/^Cuenta 1 \(%\)/);
    expect(primera).toHaveValue('50');
    await userEvent.clear(primera);
    await userEvent.type(primera, '300');
    expect(primera).toHaveValue('100');
    await userEvent.clear(primera);
    await userEvent.type(primera, '30');
    expect(dialogo.getByText('La Cuenta 2 paga el resto: 70 %.')).toBeVisible();
    await poner(/^2 gaseosas, /, 'Por mitades');
    expect(
      dialogo.getByText(/Cuenta 1: \$\s6\.001 \(50 %\) y Cuenta 2: \$\s6\.000 \(50 %\)/),
    ).toBeVisible();
    await userEvent.click(dialogo.getByRole('button', { name: 'Dividir la cuenta' }));
    await screen.findByText('Guardamos quién paga cada cosa');
    expect(de(REPARTOS)[0]?.cuerpo).toEqual({
      versionVista: 0,
      cargos: [
        { consumoId: null, porcentajes: [30, 70] },
        { consumoId: GASEOSAS.id, porcentajes: [50, 50] },
      ],
    });
  });

  it('vuelve a una sola cuenta, pero no si la otra ya pagó', async () => {
    const pagada = folioDividido([GASEOSAS, pagoDe(2, '180000.00')], HOSPEDAJE_APARTE);
    const { de } = abrir({}, pagada);
    await tocar('Cambiar quién paga');
    await elegir('Una sola cuenta');
    const dialogo = await enDialogo();
    expect(dialogo.getByText('No se puede: la Cuenta 2 ya tiene pagos')).toBeVisible();
    await userEvent.click(dialogo.getByRole('button', { name: 'Guardar cambios' }));
    expect(de(REPARTOS)).toHaveLength(0);
    cleanup();
    abrir({}, folioDividido([GASEOSAS], HOSPEDAJE_APARTE));
    await tocar('Cambiar quién paga');
    await elegir('Una sola cuenta');
    await tocar('Guardar cambios');
    expect(await screen.findByText('Volvió a ser una sola cuenta')).toBeVisible();
    expect(screen.queryByText(/Cuenta 2/)).not.toBeInTheDocument();
  });

  it('si otra persona la dividió antes, lo dice y no pisa lo suyo', async () => {
    abrir({ [REPARTOS]: () => error(409, 'folio.reparto_cambio') });
    await tocar('Dividir la cuenta');
    await elegir('Hospedaje aparte');
    const dialogo = await enDialogo();
    await userEvent.click(dialogo.getByRole('button', { name: 'Dividir la cuenta' }));
    expect(await dialogo.findByText('Otra persona cambió quién paga')).toBeVisible();
    expect(dialogo.queryByRole('button', { name: 'Dividir la cuenta' })).toBeNull();
  });

  it('sin respuesta no se sabe: si al volver a leer ya está, quedó', async () => {
    let dividida = false;
    abrir({
      [FOLIO]: () =>
        exito(dividida ? folioDividido([GASEOSAS], HOSPEDAJE_APARTE) : folioDe([GASEOSAS])),
      [REPARTOS]: () => {
        dividida = true;
        return fallo({ tipo: 'red' as const, causa: new Error('sin red') });
      },
    });
    await tocar('Dividir la cuenta');
    await elegir('Hospedaje aparte');
    await userEvent.click((await enDialogo()).getByRole('button', { name: 'Dividir la cuenta' }));
    expect(await screen.findByText('Guardamos quién paga cada cosa')).toBeVisible();
  });

  it('con PIN se ve, y dividir pide la contraseña', async () => {
    abrir({ 'GET /api/v1/sesion/yo': () => exito({ ...PERFIL, conPin: true }) });
    await screen.findByText(/dividir la cuenta, entra con tu contraseña/);
    expect(screen.queryByRole('button', { name: 'Dividir la cuenta' })).not.toBeInTheDocument();
  });
});

describe('cobrarle a cada cuenta (#96)', () => {
  it('pregunta quién paga, y propone lo que le falta a esa', async () => {
    const dividida = folioDividido([GASEOSAS], HOSPEDAJE_APARTE);
    const { de } = abrir({ [PAGO]: () => exito(dividida) }, dividida);
    await tocar('Registrar pago');
    const dialogo = await enDialogo();
    await elegir('Nequi');
    await userEvent.click(dialogo.getByRole('button', { name: /^Registrar/ }));
    expect(dialogo.getByText('Elige quién paga')).toBeVisible();
    await elegir(/^Cuenta 2 · Hospedaje\. Falta/);
    expect(dialogo.getByLabelText(/Cuánto paga/)).toHaveValue('180.000');
    await elegir(/^Cuenta 1 · Consumos\. Falta/);
    expect(dialogo.getByLabelText(/Cuánto paga/)).toHaveValue('12.001');
    await elegir(/^Cuenta 2 · Hospedaje\. Falta/);
    await userEvent.click(dialogo.getByRole('button', { name: /^Registrar \$\s180\.000$/ }));
    await waitFor(() => {
      expect(de(PAGO)[0]?.cuerpo).toMatchObject({
        ...{ cuenta: 2, monto: '180000.00', saldoVisto: '180000.00' },
      });
    });
  });

  it('si solo una debe, no pregunta; la que tiene a favor no baja lo que falta', async () => {
    abrir({}, folioDividido([GASEOSAS, pagoDe(2, '200000.00')], HOSPEDAJE_APARTE));
    expect(await tarjeta('Saldo')).toHaveTextContent(
      /Falta por pagar \$\s12\.001.*Cuenta 2 Hospedaje\$\s20\.000 a favor/,
    );
    expect(await tarjeta('Pagos')).toHaveTextContent(/Cuenta 2/);
    await tocar('Registrar otro pago');
    const dialogo = await enDialogo();
    expect(dialogo.getByText(/^Paga la/)).toHaveTextContent('Paga la Cuenta 1.');
    expect(dialogo.queryByRole('radio', { name: /^Cuenta/ })).not.toBeInTheDocument();
    expect(dialogo.getByLabelText(/Cuánto paga/)).toHaveValue('12.001');
  });
});
