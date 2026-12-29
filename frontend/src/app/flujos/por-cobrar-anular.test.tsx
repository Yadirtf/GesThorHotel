import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { afterEach, describe, expect, it } from 'vitest';

import { exito, fallo } from '@gesthor/dominio';

import { error } from './app-falsa';
import { tocar } from './apoyo-cancelar';
import { elegir, enDialogo } from './apoyo-devolucion';
import {
  abrirEstado,
  ANULAR,
  cuentaDe,
  DESHECHO,
  ESTADO,
  estadoDe,
  pagoDe,
  retencionDe,
} from './datos-por-cobrar';

afterEach(cleanup);

const PAGO = pagoDe({ id: 'p1' });
const RETENCION = retencionDe({ id: 't1' });
const renglones = [RETENCION, PAGO, cuentaDe()];
const anular = async (motivo: string, cual: RegExp = /^Anular el pago por transferencia/) => {
  await tocar(cual);
  await elegir(motivo);
  await tocar(/^Anular \$/);
};

describe('anular lo que se registró mal de una empresa (#101)', () => {
  it('pide el motivo, vuelve a deberse y ofrece registrarlo bien', async () => {
    const { de } = abrirEstado({ renglones });
    await tocar(/^Anular el pago por transferencia, \$\s100\.000$/);
    const dialogo = await enDialogo();
    expect(dialogo.getByText(/^Vas a anular/)).toHaveFocus();
    expect(dialogo.getByText(/No devuelve el dinero/)).toBeVisible();
    expect((await axe.run(document.body)).violations).toEqual([]);
    await userEvent.click(dialogo.getByRole('button', { name: /^Anular \$/ }));
    expect(dialogo.getByText('Elige por qué lo anulas')).toBeVisible();
    await elegir('La forma de pago está mal');
    await tocar(/^Anular \$\s100\.000$/);
    expect(await screen.findByText(/^Anulamos el pago de \$\s100\.000$/)).toBeVisible();
    expect(screen.getByText(/debe \$\s480\.000 en Centro\.$/)).toBeVisible();
    expect(de(ANULAR)[0]).toMatchObject({
      cuerpo: { motivo: 'medio-equivocado' },
      parametros: { pagoId: 'p1' },
    });
    await tocar('Registrarlo bien');
    const otra = await enDialogo();
    expect(otra.getByLabelText(/Cuánto pagó/)).toHaveValue('100.000');
    expect(otra.getByRole('radio', { name: 'Transferencia' })).not.toBeChecked();
    await userEvent.click(otra.getByRole('button', { name: 'Volver' }));
    expect(await screen.findByRole('button', { name: 'Registrarlo bien' })).toBeVisible();
  });

  it('una retención con el valor mal conserva el impuesto', async () => {
    abrirEstado({ renglones });
    await anular('El valor está mal', /^Anular la retención de ReteICA/);
    expect(await screen.findByText(/^Anulamos la retención/)).toBeVisible();
    await tocar('Registrarla bien');
    const dialogo = await enDialogo();
    expect(dialogo.getByLabelText(/Cuánto retuvo/)).toHaveValue('');
    expect(dialogo.getByRole('radio', { name: 'ReteICA' })).toBeChecked();
  });

  it('si era de otra empresa, manda a registrarlo en ella', async () => {
    abrirEstado({ renglones });
    await anular('Es de otra empresa');
    expect(await screen.findByText(/Regístralo en la empresa correcta/)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Registrarlo bien' })).toBeNull();
  });

  it('si otra persona lo anuló antes por otro motivo, lo dice', async () => {
    let anulado = false;
    abrirEstado(
      {},
      {
        [ESTADO]: () =>
          exito(estadoDe([anulado ? { ...PAGO, deshecho: DESHECHO } : PAGO, cuentaDe()])),
        [ANULAR]: () => {
          anulado = true;
          return error(409, 'folio.ya_anulado');
        },
      },
    );
    await anular('No se recibió');
    expect(await screen.findByText('Ya estaba anulado')).toBeVisible();
    expect((await enDialogo()).queryByRole('button', { name: /^Anular/ })).toBeNull();
  });

  it.each([
    ['folio.anular_propio', 'Este pago lo registraste tú'],
    ['folio.pago_de_archivada', 'Esa empresa está archivada'],
  ])('%s: %s', async (codigo, titulo) => {
    abrirEstado({ renglones }, { [ANULAR]: () => error(409, codigo) });
    await anular('Está repetido');
    expect(await screen.findByText(titulo)).toBeVisible();
    expect((await enDialogo()).queryByRole('button', { name: /^Anular/ })).toBeNull();
  });

  it('sin respuesta no se sabe, y desde la página se retoma', async () => {
    abrirEstado({ renglones }, { [ANULAR]: () => fallo({ tipo: 'red' }) });
    await anular('Está repetido');
    expect(await screen.findByText(/^No (sabemos si quedó|quedó) anulado$/)).toBeVisible();
    await tocar('Volver');
    await tocar(/^(Revisar y reintentar|Volver a intentarlo)$/);
    expect((await enDialogo()).getByRole('radio', { name: 'Está repetido' })).toBeChecked();
  });
});
