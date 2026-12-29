import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';

import { exito } from '@gesthor/dominio';

import { error } from './app-falsa';
import { tocar } from './apoyo-cancelar';
import { BUSCAR, conCompanias, idDe, VIAJES } from './datos-companias';
import { abrirConEmpresa, DESHACER, DUENO, LA_QUE_PAGA, PASAR, TRASLADOS } from './datos-traslados';

afterEach(cleanup);
const EMPRESA = 'Viajes del Putumayo S.A.S.';
const PASAR_180 = /^Pasar \$\s180\.000$/;
const DUDA = 'No sabemos si la cuenta pasó a la empresa';
const aCargo = () => screen.findByRole('region', { name: 'A cargo de la empresa' });
const volverAMirar = () => window.dispatchEvent(new Event('visibilitychange'));

describe('lo que se pasó a la empresa, cuando no se sabe (#101)', () => {
  it('si no se pudo leer a cuál se le pasó, lo dice y deja reintentar', async () => {
    let cayo = true;
    abrirConEmpresa({ pasada: true, seCayo: () => cayo }, DUENO);
    const region = within(await aCargo());
    expect(await region.findByText('No pudimos ver a cuál empresa se le pasó.')).toBeVisible();
    cayo = false;
    await userEvent.click(region.getByRole('button', { name: 'Reintentar' }));
    expect(await within(await aCargo()).findByText(EMPRESA)).toBeVisible();
  });

  it('con una lectura que no coincide con la cuenta no se pasa ni se deshace', async () => {
    abrirConEmpresa(
      {},
      {
        ...DUENO,
        [TRASLADOS]: () => exito({ empresa: LA_QUE_PAGA, desde: null, traslados: [VIEJO] }),
      },
    );
    expect(await within(await aCargo()).findByText(EMPRESA)).toBeVisible();
    expect(screen.queryByRole('button', { name: /^Deshacer/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Pasar la cuenta/ })).toBeNull();
    // Puede deshacerlo: no se le manda a pedirlo.
    expect(screen.queryByText(/pídeselo al dueño/)).toBeNull();
  });

  it('si quedó y otra persona ya lo deshizo, no lo celebra', async () => {
    let cayo = false;
    const { traslados, traslado, de } = abrirConEmpresa(
      { seCayo: () => cayo },
      {
        [PASAR]: () => {
          cayo = true;
          return error(503);
        },
      },
    );
    await tocar('Pasar la cuenta a la empresa');
    await tocar(PASAR_180);
    expect(await screen.findByText(DUDA)).toBeVisible();
    const { trasladoId: id } = de(PASAR)[0]?.cuerpo as { trasladoId: string };
    traslados.push(
      traslado({ id }),
      traslado({ monto: '-180000.00', anulacion: { anulaId: id, motivo: 'cambio-la-cuenta' } }),
    );
    cayo = false;
    volverAMirar();
    expect(
      await screen.findByText(`La cuenta pasó a ${EMPRESA} y después lo deshicieron`),
    ).toBeVisible();
    expect(screen.queryByText(/Pasaste la cuenta/)).toBeNull();
  });

  it('si al volver a la página no se lee, el aviso sigue y vuelve a consultar', async () => {
    let cayo = false;
    const { enrutador } = abrirConEmpresa(
      { seCayo: () => cayo },
      {
        [PASAR]: () => {
          cayo = true;
          return error(503);
        },
      },
    );
    await tocar('Pasar la cuenta a la empresa');
    await tocar(PASAR_180);
    expect(await screen.findByText(DUDA)).toBeVisible();
    await enrutador.navigate({ to: '/' });
    await waitFor(() => {
      expect(screen.queryByText(DUDA)).toBeNull();
    });
    enrutador.history.back();
    expect(await screen.findByText(DUDA)).toBeVisible();
    await tocar('Volver a consultar');
    expect(screen.queryByRole('dialog')).toBeNull();
    cayo = false;
    await tocar('Volver a consultar');
    await tocar('Pasar la cuenta a la empresa');
    expect(await screen.findByRole('dialog')).toHaveTextContent(EMPRESA);
  });

  it('si otra persona ya lo deshizo, deja de avisar que no se pudo', async () => {
    const { traslados, traslado } = abrirConEmpresa(
      { pasada: true },
      { ...DUENO, [DESHACER]: () => error(503) },
    );
    await tocar(/^Deshacer lo que debe Viajes/);
    await userEvent.click(await screen.findByRole('radio', { name: 'Era otra empresa' }));
    await tocar(/^Deshacer \$\s180\.000$/);
    await waitFor(() => {
      expect(screen.getByRole('dialog')).toHaveTextContent(/No se deshizo|No pudimos|No sabemos/);
    });
    await userEvent.keyboard('{Escape}');
    const anulaId = traslados[0]?.id ?? '';
    traslados.push(
      traslado({ monto: '-180000.00', anulacion: { anulaId, motivo: 'cambio-la-cuenta' } }),
    );
    volverAMirar();
    expect(await within(await aCargo()).findByText('Deshecho')).toBeVisible();
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /Revisar y|Volver a/ })).toBeNull();
    });
  });
});

describe('elegir a cuál empresa se le pasa', () => {
  const conMuchas = () => {
    const varias = Array.from({ length: 12 }, (_, i) =>
      i === 0 ? VIAJES : { ...VIAJES, companiaId: idDe(i + 1), razonSocial: `Empresa ${i}` },
    );
    const { [BUSCAR]: buscar } = conCompanias(varias);
    return abrirConEmpresa({ empresa: null }, { ...DUENO, ...(buscar && { [BUSCAR]: buscar }) });
  };

  it('Enter en la búsqueda no pasa la cuenta', async () => {
    conMuchas();
    await tocar('Pasar la cuenta a una empresa');
    await userEvent.type(await screen.findByRole('searchbox'), 'Viajes{Enter}');
    expect(screen.queryByText('Elige a cuál empresa')).toBeNull();
  });

  it('al cambiarla, el foco vuelve a la lista', async () => {
    conMuchas();
    await tocar('Pasar la cuenta a una empresa');
    await tocar(`Elegir ${EMPRESA}`);
    await tocar('Cambiar');
    expect((await screen.findByText('¿A cuál empresa?')).parentElement).toHaveFocus();
  });
});

const VIEJO = {
  id: '018f0000-0000-7000-8000-0000000000aa',
  cuenta: 1,
  companiaId: LA_QUE_PAGA.companiaId,
  razonSocial: LA_QUE_PAGA.razonSocial,
  monto: '180000.00',
  registradoEn: new Date().toISOString(),
  anulacion: null,
};
