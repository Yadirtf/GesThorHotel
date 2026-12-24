import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { afterEach, describe, expect, it } from 'vitest';

import { exito } from '@gesthor/dominio';

import { error } from './app-falsa';
import { tocar } from './apoyo-cancelar';
import { elegir, enDialogo } from './apoyo-devolucion';
import { ABRIR, cajaAbierta, miCaja } from './datos-caja';
import { conCuenta, abrirCuenta, PAGO } from './datos-folios';

afterEach(cleanup);

/** Una API que no recibe dinero hasta que se abra la caja. */
function abrir(alAbrir = () => exito(miCaja(cajaAbierta())) as ReturnType<typeof error>) {
  const { manejadores } = conCuenta();
  let abierta = false;
  return abrirCuenta({
    ...manejadores,
    [PAGO]: (cuerpo) => (abierta ? manejadores[PAGO](cuerpo) : error(409, 'folio.caja_cerrada')),
    [ABRIR]: () => {
      const r = alAbrir();
      abierta = r.ok;
      return r;
    },
  });
}
const pagar = async () => {
  await tocar('Registrar pago');
  await elegir('Efectivo');
  await tocar(/^Registrar \$\s180\.000$/);
};

describe('cobrar sin haber abierto la caja (#97)', () => {
  it('se abre ahí mismo y se registra el mismo pago', async () => {
    const { de } = abrir();
    await pagar();
    const dialogo = await enDialogo();
    expect(await dialogo.findByText('Primero abre tu caja')).toBeVisible();
    expect(dialogo.getByLabelText('¿Con cuánto efectivo empiezas?')).toHaveFocus();
    expect((await axe.run(document.body)).violations).toEqual([]);
    await tocar(/^Abrir caja y registrar \$\s180\.000$/);
    expect(dialogo.getByText(/Escribe con cuánto efectivo empiezas/)).toBeVisible();
    expect(de(ABRIR)).toHaveLength(0);
    await userEvent.type(dialogo.getByLabelText('¿Con cuánto efectivo empiezas?'), '50000');
    await tocar(/^Abrir caja y registrar \$\s180\.000$/);
    expect(await screen.findByText(/^Registramos el pago de \$\s180\.000$/)).toBeVisible();
    const [primero, segundo] = de(PAGO).map(({ cuerpo }) => cuerpo);
    expect(segundo).toEqual(primero);
  });

  it('si el pago quedó mal escrito no abre la caja, y señala todo', async () => {
    const { de } = abrir();
    await pagar();
    const dialogo = await enDialogo();
    await dialogo.findByLabelText('¿Con cuánto efectivo empiezas?');
    await userEvent.clear(dialogo.getByLabelText('¿Cuánto paga?'));
    await tocar(/^Abrir caja y registrar/);
    expect(dialogo.getByText('Escribe cuánto paga')).toBeVisible();
    expect(dialogo.getByText(/Escribe con cuánto efectivo empiezas/)).toBeVisible();
    expect(de(ABRIR)).toHaveLength(0);
  });

  it('si la caja no se abre, no se manda el pago', async () => {
    const { de } = abrir(() => error(500));
    await pagar();
    const dialogo = await enDialogo();
    await userEvent.type(await dialogo.findByLabelText('¿Con cuánto efectivo empiezas?'), '0');
    await tocar(/^Abrir caja y registrar/);
    expect(await dialogo.findByText('No sabemos si quedó abierta')).toBeVisible();
    expect(dialogo.getByText('El pago aún no se ha registrado.')).toBeVisible();
    expect(de(PAGO)).toHaveLength(1);
  });
});
