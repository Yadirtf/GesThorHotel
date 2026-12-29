import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';

import { exito } from '@gesthor/dominio';

import { error } from './app-falsa';
import { tocar } from './apoyo-cancelar';
import { BUSCAR, conCompanias, idDe, VIAJES } from './datos-companias';
import { FOLIO, folioDe, folioDividido, renglon } from './datos-folios';
import { abrirConEmpresa, DUENO, LA_QUE_PAGA, OCULTA, PASAR, TRASLADOS } from './datos-traslados';

afterEach(cleanup);
const EMPRESA = 'Viajes del Putumayo S.A.S.';
const PASAR_180 = /^Pasar \$\s180\.000$/;
const saldo = () => screen.findByRole('region', { name: 'Saldo' });
const dialogo = async () => within(await screen.findByRole('dialog'));

describe('pasar la cuenta a la empresa (#101)', () => {
  it('pasa todo lo que falta, y al huésped no se le cobra', async () => {
    const { de } = abrirConEmpresa();
    await screen.findByText(`Viene por ${EMPRESA}, que paga después.`);
    await tocar('Pasar la cuenta a la empresa');
    expect((await dialogo()).getByText('NIT 900.373.913-4')).toBeVisible();
    await tocar(PASAR_180);
    expect(await screen.findByText(`Pasaste la cuenta a ${EMPRESA}`)).toBeVisible();
    expect(de(PASAR)[0]?.cuerpo).toMatchObject({
      ...{ cuenta: 1, companiaId: LA_QUE_PAGA.companiaId, saldoVisto: '180000.00' },
    });
    expect(await saldo()).toHaveTextContent('Nada por cobrar aquí');
    expect(await screen.findByRole('region', { name: 'A cargo de la empresa' })).toHaveTextContent(
      EMPRESA,
    );
    expect(screen.queryByRole('button', { name: /Pasar la cuenta/ })).toBeNull();
  });

  it('si no se puede decir cuál es, la pasa sin nombrarla', async () => {
    const { de } = abrirConEmpresa({ empresa: OCULTA });
    await screen.findByText('Viene por una empresa, que paga después.');
    await tocar('Pasar la cuenta a la empresa');
    expect((await dialogo()).getByText(/el huésped no dio permiso/)).toBeVisible();
    await tocar(PASAR_180);
    expect(await screen.findByText('Pasaste la cuenta a la empresa')).toBeVisible();
    expect(de(PASAR)[0]?.cuerpo).toMatchObject({ companiaId: null });
  });

  it.each([
    [{ desde: '2030-01-05' }, /Podrás pasarle la cuenta cuando hagas el check-in, o desde el/],
    [{ empresa: { ...LA_QUE_PAGA, conCredito: false } }, /que paga al salir\./],
    [{ empresa: { ...LA_QUE_PAGA, archivada: true } }, /que está archivada/],
  ])('dice por qué todavía no se puede', async (caso, texto) => {
    abrirConEmpresa(caso);
    expect(await screen.findByText(texto)).toBeVisible();
    expect(screen.queryByRole('button', { name: /Pasar la cuenta/ })).toBeNull();
  });

  it('avisa si van consumos, porque a veces los paga el huésped', async () => {
    abrirConEmpresa({ movimientos: [renglon({})] });
    await tocar('Pasar la cuenta a la empresa');
    expect((await dialogo()).getByText(/Incluye \$\s12\.000 en consumos/)).toBeVisible();
  });

  it('si no se sabe si pasó, lo dice y reintenta la misma', async () => {
    let cayo = false;
    const { de } = abrirConEmpresa(
      { seCayo: () => cayo },
      {
        [PASAR]: () => {
          cayo = !cayo;
          return cayo ? error(503) : exito(folioDe([], { aCargo: '180000.00' }));
        },
      },
    );
    await tocar('Pasar la cuenta a la empresa');
    await tocar(PASAR_180);
    expect(await screen.findByText('No sabemos si la cuenta pasó a la empresa')).toBeVisible();
    expect((await dialogo()).getByText(EMPRESA)).toBeVisible();
    expect(screen.queryByText('¿A cuál empresa?')).toBeNull();
    await tocar(/Reintentar/);
    await waitFor(() => {
      expect(de(PASAR)).toHaveLength(2);
    });
    const [una, otra] = de(PASAR).map(({ cuerpo }) => cuerpo);
    expect(otra).toEqual(una);
  });

  it('si pasaría el tope, no pasa nada y dice qué hacer', async () => {
    abrirConEmpresa({}, { [PASAR]: () => error(409, 'folio.cupo_excedido') });
    await tocar('Pasar la cuenta a la empresa');
    await tocar(PASAR_180);
    expect(await screen.findByText('La empresa pasaría su tope')).toBeVisible();
  });

  it('si no se pudo ver quién paga, lo dice en vez de callarlo', async () => {
    let falla = true;
    abrirConEmpresa(
      {},
      {
        [TRASLADOS]: () =>
          falla ? error(503) : exito({ empresa: LA_QUE_PAGA, desde: null, traslados: [] }),
      },
    );
    expect(await screen.findByText('No pudimos ver si la paga una empresa.')).toBeVisible();
    falla = false;
    await tocar('Reintentar');
    expect(await screen.findByText(/que paga después/)).toBeVisible();
  });
});

describe('una reserva que no viene por una empresa', () => {
  it('recepción no elige a cuál se le pasa', async () => {
    abrirConEmpresa({ empresa: null });
    await saldo();
    await screen.findByRole('button', { name: 'Registrar pago' });
    expect(screen.queryByRole('button', { name: /Pasar la cuenta/ })).toBeNull();
  });

  it('el dueño la elige entre las que pagan después', async () => {
    const alSalir = { ...VIAJES, companiaId: idDe(2), razonSocial: 'Paga al Salir', credito: null };
    const { [BUSCAR]: buscar } = conCompanias([VIAJES, alSalir]);
    const { de } = abrirConEmpresa(
      { empresa: null },
      { ...DUENO, ...(buscar && { [BUSCAR]: buscar }) },
    );
    await tocar('Pasar la cuenta a una empresa');
    await tocar('Pasar la cuenta');
    expect(await screen.findByText('Elige a cuál empresa')).toBeVisible();
    expect(de(PASAR)).toHaveLength(0);
    expect(screen.queryByText('Paga al Salir')).toBeNull();
    await tocar(`Elegir ${EMPRESA}`);
    await tocar(PASAR_180);
    await waitFor(() => {
      expect(de(PASAR)[0]?.cuerpo).toMatchObject({ companiaId: VIAJES.companiaId });
    });
  });
});

describe('una cuenta dividida', () => {
  it('pregunta cuál se pasa, y pasa solo esa', async () => {
    const dividido = folioDividido([], [{ consumoId: null, porcentajes: [50, 50] }]);
    const { de } = abrirConEmpresa({}, { [FOLIO]: () => exito(dividido) });
    await tocar('Pasar la cuenta a la empresa');
    await userEvent.click((await dialogo()).getByRole('radio', { name: /Cuenta 2/ }));
    await tocar(/^Pasar \$\s90\.000$/);
    await waitFor(() => {
      expect(de(PASAR)[0]?.cuerpo).toMatchObject({ cuenta: 2, saldoVisto: '90000.00' });
    });
  });
});
