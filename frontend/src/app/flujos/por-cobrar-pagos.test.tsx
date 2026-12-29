import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { afterEach, describe, expect, it } from 'vitest';

import { exito, fallo } from '@gesthor/dominio';

import { error } from './app-falsa';
import { tocar } from './apoyo-cancelar';
import { elegir, enDialogo } from './apoyo-devolucion';
import { ABRIR } from './datos-caja';
import { abrirEstado, cuentaDe, ESTADO, estadoDe, PAGAR, pagoDe } from './datos-por-cobrar';

afterEach(cleanup);

const cuanto = async (monto: string, etiqueta: string | RegExp = /Cuánto (pagó|retuvo)/) => {
  const campo = (await enDialogo()).getByLabelText(etiqueta);
  await userEvent.clear(campo);
  await userEvent.type(campo, monto);
};
const pagar = async (monto = '300000') => {
  await tocar('Registrar pago');
  await cuanto(monto);
  await elegir('Transferencia');
  await tocar(/^Registrar \$/);
};

describe('lo que paga una empresa (#101)', () => {
  it('se registra, dice cuánto queda debiendo y ofrece anotar lo que retuvo', async () => {
    const { de } = abrirEstado();
    await tocar('Registrar pago');
    const dialogo = await enDialogo();
    expect(dialogo.getByLabelText(/Cuánto pagó/)).toHaveValue('');
    expect(dialogo.getByText(/^Debe \$\s500\.000 en Centro\.$/)).toBeVisible();
    await userEvent.click(dialogo.getByRole('button', { name: 'Registrar pago' }));
    expect(dialogo.getByText('Escribe cuánto pagó')).toBeVisible();
    expect(dialogo.getByText('Elige cómo pagó')).toBeVisible();
    expect(de(PAGAR)).toHaveLength(0);
    expect((await axe.run(document.body)).violations).toEqual([]);
    await cuanto('480000');
    expect(dialogo.getByText(/^Quedaría debiendo \$\s20\.000 en Centro\.$/)).toBeVisible();
    await elegir('Transferencia');
    await tocar(/^Registrar \$\s480\.000$/);
    expect(await screen.findByText(/^Registramos el pago de \$\s480\.000$/)).toBeVisible();
    expect(
      screen.getByText(/debe \$\s20\.000 en Centro\. ¿Te descontó un impuesto\?/),
    ).toBeVisible();
    expect(de(PAGAR)[0]).toMatchObject({
      cuerpo: {
        clase: 'pago',
        medio: 'transferencia',
        monto: '480000.00',
        saldoVisto: '500000.00',
      },
    });

    const [siguiente] = screen.getAllByRole('button', { name: 'Registrar retención' });
    await userEvent.click(siguiente as HTMLElement);
    await cuanto('20000');
    expect((await enDialogo()).getByText('Quedaría sin deber nada en Centro.')).toBeVisible();
    await elegir('ReteICA');
    await tocar(/^Registrar \$\s20\.000$/);
    expect(await screen.findByText(/^Registramos la retención de \$\s20\.000$/)).toBeVisible();
    expect(de(PAGAR)[1]?.cuerpo).toMatchObject({ clase: 'retencion', retencion: 'reteica' });
    expect(screen.getByText('No debe nada')).toBeVisible();
    expect(screen.queryByRole('button', { name: /^Registrar/ })).toBeNull();
  });

  it('con un toque pone todo lo que debe, y no deja escribir más', async () => {
    abrirEstado();
    await tocar('Registrar pago');
    await tocar(/^Pagó todo: \$\s500\.000$/);
    const dialogo = await enDialogo();
    expect(dialogo.getByLabelText(/Cuánto pagó/)).toHaveValue('500.000');
    await cuanto('500001');
    expect(dialogo.getByText(/Escribe ese valor o menos/)).toBeVisible();
  });

  it('sin caja abierta la abre ahí mismo; una retención no la necesita', async () => {
    const { de } = abrirEstado({ cajaCerrada: true });
    await pagar();
    expect(await screen.findByText('Primero abre tu caja')).toBeVisible();
    await userEvent.type(screen.getByLabelText('¿Con cuánto efectivo empiezas?'), '0');
    await tocar(/^Abrir caja y registrar \$\s300\.000$/);
    expect(await screen.findByText(/^Registramos el pago/)).toBeVisible();
    const [primero, segundo] = de(PAGAR).map(({ cuerpo }) => cuerpo);
    expect(segundo).toEqual(primero);
    cleanup();
    const otra = abrirEstado({ cajaCerrada: true });
    await tocar('Registrar retención');
    await cuanto('10000');
    await elegir('Retefuente');
    await tocar(/^Registrar \$/);
    expect(await screen.findByText(/^Registramos la retención/)).toBeVisible();
    expect(otra.de(ABRIR)).toHaveLength(0);
  });

  it('sin respuesta no se sabe: se reintenta el mismo, también desde la página', async () => {
    let caida = true;
    const { de } = abrirEstado(
      {},
      {
        [ESTADO]: () => exito(estadoDe([cuentaDe()])),
        [PAGAR]: () => (caida ? fallo({ tipo: 'red' }) : exito({ saldoEnSede: '200000.00' })),
      },
    );
    await pagar();
    const dialogo = await enDialogo();
    expect(await dialogo.findByText(/^No (sabemos si quedó|quedó registrado)/)).toBeVisible();
    await tocar('Volver');
    await tocar(/^(Revisar y reintentar|Volver a intentarlo)$/);
    expect((await enDialogo()).getByLabelText(/Cuánto pagó/)).toHaveValue('300.000');
    caida = false;
    await tocar(/^(Reintentar|Registrar \$\s300\.000)$/);
    expect(await screen.findByText(/^Registramos el pago/)).toBeVisible();
    const [primero, segundo] = de(PAGAR).map(({ cuerpo }) => cuerpo);
    expect(segundo).toEqual(primero);
  });

  it('se perdió la respuesta pero al releer está: quedó', async () => {
    const renglones = [cuentaDe()];
    abrirEstado(
      {},
      {
        [ESTADO]: () => exito(estadoDe([...renglones])),
        [PAGAR]: (cuerpo) => {
          const { pagoId, monto } = cuerpo as Record<string, string>;
          renglones.unshift(pagoDe({ id: pagoId, monto }));
          return fallo({ tipo: 'red' });
        },
      },
    );
    await pagar();
    expect(await screen.findByText(/^Registramos el pago de \$\s300\.000$/)).toBeVisible();
  });

  it.each([
    [409, 'folio.deuda_cambio', 'Cambió lo que debe la empresa', true],
    [409, 'folio.pago_mayor_a_la_deuda', 'Es más de lo que debe', true],
    [409, 'folio.id_en_uso', 'Un intento anterior sí quedó', false],
    [409, 'folio.sede_inactiva', 'Esta sede está desactivada', false],
    [409, 'folio.otra_cosa', 'No quedó registrado', false],
    [400, undefined, 'No quedó registrado', true],
    [403, undefined, 'No tienes permiso para esto', false],
    [429, undefined, 'Hiciste muchos cambios seguidos', true],
  ])('%i %s: %s', async (estado, codigo, titulo, sigue) => {
    abrirEstado({}, { [PAGAR]: () => error(estado, codigo) });
    await pagar();
    const dialogo = await enDialogo();
    expect(await dialogo.findByText(titulo)).toBeVisible();
    await waitFor(() => {
      expect(dialogo.queryAllByRole('button', { name: /^Registrar/ })).toHaveLength(sigue ? 1 : 0);
    });
  });

  it('una retención demasiado grande dice por qué', async () => {
    abrirEstado({}, { [PAGAR]: () => error(409, 'folio.retencion_excesiva') });
    await tocar('Registrar retención');
    await cuanto('400000');
    await elegir('ReteIVA');
    await tocar(/^Registrar \$/);
    expect(await screen.findByText(/pasaría del 15 %/)).toBeVisible();
  });
});
