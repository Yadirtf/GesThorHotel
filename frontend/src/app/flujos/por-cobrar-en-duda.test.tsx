import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';

import { exito, fallo } from '@gesthor/dominio';

import { tocar } from './apoyo-cancelar';
import { elegir, enDialogo } from './apoyo-devolucion';
import { VIAJES } from './datos-companias';
import {
  abrirEstado,
  ANULAR,
  cuentaDe,
  ESTADO,
  estadoDe,
  PAGAR,
  pagoDe,
  retencionDe,
} from './datos-por-cobrar';

afterEach(cleanup);

const alVolverAMirar = () => {
  window.dispatchEvent(new Event('visibilitychange'));
};
const llenarPago = async () => {
  await tocar('Registrar pago');
  const campo = (await enDialogo()).getByLabelText(/Cuánto pagó/);
  await userEvent.clear(campo);
  await userEvent.type(campo, '300000');
  await elegir('Transferencia');
};
const irYVolver = async () => {
  (await screen.findByRole('link', { name: 'Empresas y agencias' })).click();
  const vuelta = await screen.findByRole('link', {
    name: `Estado de cuenta de ${VIAJES.razonSocial}`,
  });
  vuelta.click();
  await screen.findByRole('region', { name: 'Lo que debe' });
};

describe('lo que la persona no alcanzó a ver, o no se sabe si quedó (#101)', () => {
  it('si la deuda cambia con el diálogo abierto, el primer toque la muestra y no manda nada', async () => {
    const renglones = [cuentaDe()];
    const { de } = abrirEstado(
      {},
      {
        [ESTADO]: () => exito(estadoDe([...renglones])),
        [PAGAR]: () => fallo({ tipo: 'red' }),
      },
    );
    await llenarPago();
    renglones.unshift(cuentaDe({ id: 'c2', monto: '200000.00' }));
    alVolverAMirar();
    const dialogo = await enDialogo();
    expect(await dialogo.findByText('Cambió lo que debe la empresa')).toBeVisible();
    await tocar(/^Registrar \$\s300\.000$/);
    await waitFor(() => {
      expect(
        dialogo.getByText('Cambió lo que debe la empresa').closest('[tabindex]'),
      ).toHaveFocus();
    });
    expect(de(PAGAR)).toHaveLength(0);
    await tocar(/^Registrar \$\s300\.000$/);
    await waitFor(() => {
      expect(de(PAGAR)[0]).toMatchObject({ cuerpo: { saldoVisto: '700000.00' } });
    });
  });

  it('también si cambió después de un intento que no quedó', async () => {
    const renglones = [cuentaDe()];
    const { de } = abrirEstado(
      {},
      {
        [ESTADO]: () => exito(estadoDe([...renglones])),
        [PAGAR]: () => fallo({ tipo: 'red' }),
      },
    );
    await llenarPago();
    await tocar(/^Registrar \$\s300\.000$/);
    const dialogo = await enDialogo();
    expect(await dialogo.findByText('No quedó registrado')).toBeVisible();
    renglones.unshift(cuentaDe({ id: 'c2', monto: '200000.00' }));
    alVolverAMirar();
    expect(await dialogo.findByText('Cambió lo que debe la empresa')).toBeVisible();
    await tocar(/^Registrar \$\s300\.000$/);
    expect(de(PAGAR)).toHaveLength(1);
  });

  it('salir de la página no lo olvida: al volver se retoma con el mismo id', async () => {
    let caida = true;
    const { de } = abrirEstado(
      {},
      {
        [ESTADO]: () => exito(estadoDe([cuentaDe()])),
        [PAGAR]: () => (caida ? fallo({ tipo: 'red' }) : exito({ saldoEnSede: '200000.00' })),
      },
    );
    await llenarPago();
    await tocar(/^Registrar \$\s300\.000$/);
    await (await enDialogo()).findByText(/^No (sabemos si quedó|quedó registrado)/);
    await tocar('Volver');
    await irYVolver();
    await tocar(/^(Revisar y reintentar|Volver a intentarlo)$/);
    caida = false;
    await tocar(/^(Reintentar|Registrar \$\s300\.000)$/);
    expect(await screen.findByText(/^Registramos el pago/)).toBeVisible();
    const [primero, segundo] = de(PAGAR).map(({ cuerpo }) => cuerpo);
    expect(segundo).toEqual(primero);
    // Lo que ya quedó no vuelve a ser noticia.
    await irYVolver();
    expect(screen.queryByText(/^Registramos el pago/)).toBeNull();
  });

  it('una anulación sin saberse también se retoma al volver', async () => {
    const { de } = abrirEstado(
      { renglones: [pagoDe({ id: 'p1' }), cuentaDe()] },
      { [ANULAR]: () => fallo({ tipo: 'red' }) },
    );
    await tocar(/^Anular el pago/);
    await elegir('Está repetido');
    await tocar(/^Anular \$/);
    await screen.findByText(/^No (sabemos si quedó|quedó) anulado$/);
    await tocar('Volver');
    await irYVolver();
    await tocar(/^(Revisar y reintentar|Volver a intentarlo)$/);
    expect((await enDialogo()).getByRole('radio', { name: 'Está repetido' })).toBeChecked();
    expect(de(ANULAR)).toHaveLength(1);
  });

  it('hasta saber si quedó una anulación no se empieza otra', async () => {
    let cae = false;
    const renglones = [retencionDe({ id: 't1' }), pagoDe({ id: 'p1' }), cuentaDe()];
    abrirEstado(
      {},
      {
        [ESTADO]: () => (cae ? fallo({ tipo: 'red' }) : exito(estadoDe(renglones))),
        [ANULAR]: () => {
          cae = true;
          return fallo({ tipo: 'red' });
        },
      },
    );
    await tocar(/^Anular el pago/);
    await elegir('Está repetido');
    await tocar(/^Anular \$/);
    expect(await screen.findByText('No sabemos si quedó anulado')).toBeVisible();
    await tocar('Volver');
    await tocar(/^Anular la retención/);
    expect((await enDialogo()).getByText(/^Vas a anular/)).toHaveTextContent(/el pago por/);
  });

  it('el mismo id con otro valor no es lo que se mandó', async () => {
    const renglones = [cuentaDe()];
    abrirEstado(
      {},
      {
        [ESTADO]: () => exito(estadoDe([...renglones])),
        [PAGAR]: (cuerpo) => {
          const { pagoId } = cuerpo as Record<string, string>;
          renglones.unshift(pagoDe({ id: pagoId, monto: '100000.00' }));
          return fallo({ tipo: 'red' });
        },
      },
    );
    await llenarPago();
    await tocar(/^Registrar \$\s300\.000$/);
    expect(await screen.findByText('No quedó registrado')).toBeVisible();
    expect(screen.queryByText(/^Registramos/)).toBeNull();
  });

  it('si también debe en otra sede, dice cómo registrar una sola transferencia', async () => {
    abrirEstado({
      renglones: [cuentaDe(), cuentaDe({ id: 'c2', sedeId: 's2', monto: '80000.00' })],
      sedes: ['Centro', 'Norte'],
    });
    await tocar(/Centro/);
    await tocar('Registrar pago');
    const dialogo = await enDialogo();
    expect(dialogo.getByLabelText(/Cuánto pagó/)).toHaveFocus();
    expect(dialogo.getByText(/En otras sedes debe \$\s80\.000\. Si pagó todo junto/)).toBeVisible();
    await tocar(/^Pagó todo lo de Centro: \$\s500\.000$/);
    expect(dialogo.getByLabelText(/Cuánto pagó/)).toHaveFocus();
  });
});
