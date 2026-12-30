import { exito } from '@gesthor/dominio';
import { cleanup, screen, within } from '@testing-library/react';
import axe from 'axe-core';
import { afterEach, describe, expect, it } from 'vitest';

import { conPin } from './apoyo-buscador';
import { tocar } from './apoyo-cancelar';
import { abrirCuenta, AFUERA, FOLIO, folioDe, renglon } from './datos-folios';
import { abrirSalida, cierreDe, PAGADA } from './datos-salida';

afterEach(cleanup);
const ID = '90000000-0000-4000-8000-000000000001';
const FINAL = 'en el sistema que ya usa el hotel, no desde aquí.';
const saldo = () => screen.findByRole('region', { name: 'Saldo' });
const conFolio = (cambio: object) =>
  abrirCuenta({ [FOLIO]: () => exito({ ...folioDe(PAGADA), ...cambio }) });
/** Una cuenta por cada `true`: las que llevan factura. */
const cuentas = (...llevan: boolean[]) =>
  llevan.map((lleva, i) => ({ numero: i + 1, saldo: '0.00', factura: lleva ? AFUERA : null }));

describe('la factura de la cuenta (#107)', () => {
  it('sin check-out no se dice nada; después, una sola vez', async () => {
    abrirSalida();
    expect(await saldo()).not.toHaveTextContent('Factura');
    cleanup();
    abrirSalida({ cierre: cierreDe(ID) });
    expect(await saldo()).toHaveTextContent(`Factura: se hace ${FINAL}`);
    expect(screen.getAllByText(/en el sistema que ya usa el hotel/)).toHaveLength(1);
    expect((await axe.run(document.body)).violations).toEqual([]);
  });

  it.each([
    [[true, true], 'Facturas, una por cuenta: se hacen'],
    [[true, false, true], 'Facturas de la Cuenta 1 y la Cuenta 3: se hacen'],
    [[true, false], 'Factura de la Cuenta 1: se hace'],
  ])('dividida %j: dice cuáles', async (llevan, frase) => {
    conFolio({ cuentas: cuentas(...llevan) });
    expect(await saldo()).toHaveTextContent(`${frase} ${FINAL}`);
  });

  it('cancelada: solo cuando el cobro ya se pagó', async () => {
    const cobro = { penalidad: '36000.00' };
    const pago = renglon({ tipo: 'pago', concepto: null, medio: 'nequi', monto: '36000.00' });
    abrirCuenta({ [FOLIO]: () => exito(folioDe([], cobro)) });
    expect(await saldo()).not.toHaveTextContent('Factura');
    cleanup();
    abrirCuenta({ [FOLIO]: () => exito(folioDe([pago], cobro)) });
    expect(await saldo()).toHaveTextContent('Factura: se hace');
    expect(screen.queryByText('Ya salió')).toBeNull();
  });

  it('a cargo de una empresa, también', async () => {
    const aCargo = { aCargo: '180000.00', cierre: cierreDe(ID) };
    abrirCuenta({ [FOLIO]: () => exito(folioDe([], aCargo)) });
    expect(await saldo()).toHaveTextContent('Factura: se hace');
  });

  it('con PIN se ve igual', async () => {
    abrirSalida({ cierre: cierreDe(ID) }, conPin);
    expect(await saldo()).toHaveTextContent('Factura: se hace');
  });

  it('al deshacer el check-out recuerda que eso no la anula, solo si hay una por hacer', async () => {
    const recuerda = /Si ya se hizo la factura, esto no la anula/;
    abrirSalida({ cierre: cierreDe(ID) });
    await tocar('Deshacer check-out');
    const dialogo = within(await screen.findByRole('dialog'));
    expect(dialogo.getByText(recuerda)).toBeVisible();
    cleanup();
    conFolio({ cierre: cierreDe(ID), cuentas: cuentas(false) });
    await tocar('Deshacer check-out');
    expect(await screen.findByRole('dialog')).toBeVisible();
    expect(screen.queryByText(recuerda)).toBeNull();
  });
});
