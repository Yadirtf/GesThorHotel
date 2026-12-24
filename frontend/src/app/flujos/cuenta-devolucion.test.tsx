import { cleanup, screen } from '@testing-library/react';
import axe from 'axe-core';
import { afterEach, describe, expect, it } from 'vitest';

import { exito, sumarDias } from '@gesthor/dominio';

import { PERFIL } from './app-falsa';
import { tocar } from './apoyo-cancelar';
import { abrir, DE_MAS, elegir, enDialogo, escribir, pago, tarjeta } from './apoyo-devolucion';
import { abrirCuenta, DEVOLUCION, FOLIO, folioDe, folioDividido } from './datos-folios';
import { conReservas, HOY } from './datos-reservas';

afterEach(cleanup);

describe('registrar una devolución (#236)', () => {
  it('propone todo lo que hay a favor, y la cuenta queda en cero', async () => {
    const { de } = abrir();
    await tocar('Registrar devolución');
    const dialogo = await enDialogo();
    expect(dialogo.getByLabelText(/Cuánto se le devolvió/)).toHaveValue('60.000');
    expect(dialogo.getByText(/la app no envía dinero/)).toBeVisible();
    expect((await axe.run(document.body)).violations).toEqual([]);
    await tocar(/^Registrar \$\s60\.000$/);
    expect(dialogo.getByText('Elige cómo se le devolvió')).toBeVisible();
    expect(de(DEVOLUCION)).toHaveLength(0);
    await elegir('Efectivo');
    await tocar(/^Registrar \$\s60\.000$/);
    expect(await screen.findByText(/^Registramos la devolución de \$\s60\.000$/)).toBeVisible();
    expect(de(DEVOLUCION)[0]?.cuerpo).toMatchObject({
      ...{ monto: '60000.00', aFavorVisto: '60000.00', medio: 'efectivo', cuenta: 1 },
    });
    const saldo = await tarjeta('Saldo');
    expect(saldo).toHaveTextContent(/Cuenta en cero/);
    expect(saldo).toHaveTextContent(/Pagos \$\s240\.000 · Devuelto \$\s60\.000/);
    expect(await tarjeta('Pagos')).toHaveTextContent(/Devolución, efectivo.*menos.*\$\s60\.000/);
    expect(screen.queryByRole('button', { name: 'Registrar devolución' })).not.toBeInTheDocument();
  });

  it('una parte: dice cuánto queda, y de más no deja', async () => {
    const { de } = abrir();
    await tocar('Registrar devolución');
    await escribir('70000');
    const dialogo = await enDialogo();
    expect(
      dialogo.getByText(/Es más de lo que tiene a favor\. Escribe \$\s60\.000 o menos/),
    ).toBeVisible();
    await escribir('20000');
    expect(dialogo.getByText(/Quedarán \$\s40\.000 a favor/)).toBeVisible();
    await elegir('Transferencia');
    await tocar(/^Registrar \$\s20\.000$/);
    expect(await tarjeta('Saldo')).toHaveTextContent(/A favor del huésped \$\s40\.000/);
    expect(de(DEVOLUCION)).toHaveLength(1);
  });

  it('en una reserva cancelada también se puede', async () => {
    abrir({ [FOLIO]: () => exito(folioDe([DE_MAS], { penalidad: '36000.00' })) });
    expect(await screen.findByRole('button', { name: 'Registrar devolución' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Agregar consumo' })).not.toBeInTheDocument();
  });

  it('con PIN se ve lo que hay a favor, y devolverlo pide la contraseña', async () => {
    abrir({ 'GET /api/v1/sesion/yo': () => exito({ ...PERFIL, conPin: true }) });
    expect(
      await screen.findByText('Para registrar una devolución te pediremos tu contraseña.'),
    ).toBeVisible();
    await tocar('Registrar devolución');
    expect(screen.queryByLabelText(/Cuánto se le devolvió/)).not.toBeInTheDocument();
  });
});

describe('quién puede devolver (#236)', () => {
  const RECEPCION = conReservas('folios.gestionar');
  const NOTA = 'La devolución la registra el dueño o el administrador.';

  it('desde el día de entrada, recepción no: dice quién', async () => {
    abrir(RECEPCION);
    expect(await screen.findByText(NOTA)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Registrar devolución' })).toBeNull();
  });

  it('antes de la entrada, recepción sí', async () => {
    abrirCuenta(
      { ...RECEPCION, [FOLIO]: () => exito(folioDe([DE_MAS], { penalidad: '36000.00' })) },
      { entrada: sumarDias(HOY, 3), salida: sumarDias(HOY, 4) },
    );
    expect(await screen.findByRole('button', { name: 'Registrar devolución' })).toBeVisible();
    expect(screen.queryByText(NOTA)).toBeNull();
  });
});

describe('devolver en una cuenta dividida (#236)', () => {
  const MITADES = [{ consumoId: null, porcentajes: [50, 50] }];

  it('si las dos tienen a favor, pregunta a cuál', async () => {
    const folio = folioDividido([pago('100000.00'), pago('110000.00', 2)], MITADES);
    const { de } = abrir({ [FOLIO]: () => exito(folio), [DEVOLUCION]: () => exito(folio) });
    await tocar('Registrar devolución');
    const dialogo = await enDialogo();
    expect(dialogo.getByLabelText(/Cuánto se le devolvió/)).toHaveValue('');
    expect(dialogo.getByText('Primero elige a qué cuenta.')).toBeVisible();
    await elegir(/^Cuenta 2.*Tiene \$\s20\.000 a favor$/);
    expect(dialogo.getByLabelText(/Cuánto se le devolvió/)).toHaveValue('20.000');
    await elegir('Nequi');
    await tocar(/^Registrar \$\s20\.000$/);
    expect(de(DEVOLUCION)[0]?.cuerpo).toMatchObject({ cuenta: 2, aFavorVisto: '20000.00' });
  });

  it('si una debe y la otra tiene a favor, se puede cobrar y devolver', async () => {
    abrir({ [FOLIO]: () => exito(folioDividido([pago('100000.00')], MITADES)) });
    expect(await screen.findByRole('button', { name: 'Registrar otro pago' })).toBeVisible();
    await tocar('Registrar devolución');
    expect((await enDialogo()).getByText(/Se le devuelve a la/)).toHaveTextContent(
      'Se le devuelve a la Cuenta 1.',
    );
  });
});
