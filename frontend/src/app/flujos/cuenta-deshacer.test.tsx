import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';

import { error } from './app-falsa';
import { tocar } from './apoyo-cancelar';
import { abrirConEmpresa, DESHACER, DUENO } from './datos-traslados';

afterEach(cleanup);
const EMPRESA = 'Viajes del Putumayo S.A.S.';
const aCargo = async () =>
  within(await screen.findByRole('region', { name: 'A cargo de la empresa' }));
const elegir = async (motivo: string) =>
  userEvent.click(await screen.findByRole('radio', { name: motivo }));

describe('deshacer lo que se le pasó a una empresa (#101)', () => {
  it('el dueño dice por qué, y vuelve a faltar en la cuenta', async () => {
    const { de, traslados } = abrirConEmpresa({ pasada: true }, DUENO);
    await tocar(/^Deshacer lo que debe Viajes/);
    await tocar(/^Deshacer \$\s180\.000$/);
    expect(await screen.findByText('Elige por qué lo deshaces')).toBeVisible();
    expect(de(DESHACER)).toHaveLength(0);
    await elegir('Era otra empresa');
    await tocar(/^Deshacer \$\s180\.000$/);
    expect(await screen.findByText(/ya no debe esos \$\s180\.000/)).toBeVisible();
    expect(de(DESHACER)[0]).toMatchObject({
      cuerpo: { motivo: 'empresa-equivocada' },
      parametros: { trasladoId: traslados[0]?.id },
    });
    const suyo = await aCargo();
    expect(await suyo.findByText('Deshecho')).toBeVisible();
    expect(suyo.getByText(/Era otra empresa/)).toBeVisible();
    expect(await screen.findByRole('button', { name: 'Registrar pago' })).toBeVisible();
  });

  it('recepción lo ve, pero lo pide', async () => {
    abrirConEmpresa({ pasada: true });
    expect((await aCargo()).getByText(EMPRESA)).toBeVisible();
    expect((await aCargo()).getByText(/pídeselo al dueño o al administrador/)).toBeVisible();
    expect(screen.queryByRole('button', { name: /^Deshacer/ })).toBeNull();
  });

  it('si la empresa ya pagó una parte, dice qué hacer primero', async () => {
    abrirConEmpresa(
      { pasada: true },
      { ...DUENO, [DESHACER]: () => error(409, 'folio.traslado_pagado') },
    );
    await tocar(/^Deshacer lo que debe Viajes/);
    await elegir('La empresa no la va a pagar');
    await tocar(/^Deshacer \$\s180\.000$/);
    expect(await screen.findByText('La empresa ya pagó una parte')).toBeVisible();
  });

  it('si no se sabe si se deshizo y otra persona lo hizo por otro motivo, no se lo atribuye', async () => {
    let cayo = false;
    const { traslados, traslado } = abrirConEmpresa(
      { pasada: true, seCayo: () => cayo },
      {
        ...DUENO,
        [DESHACER]: () => {
          cayo = true;
          return error(503);
        },
      },
    );
    await tocar(/^Deshacer lo que debe Viajes/);
    await elegir('Era otra empresa');
    await tocar(/^Deshacer \$\s180\.000$/);
    expect(await screen.findByText('No sabemos si se deshizo')).toBeVisible();
    const anulaId = traslados[0]?.id ?? '';
    traslados.push(
      traslado({ monto: '-180000.00', anulacion: { anulaId, motivo: 'cambio-la-cuenta' } }),
    );
    cayo = false;
    window.dispatchEvent(new Event('visibilitychange'));
    await waitFor(async () => {
      expect((await aCargo()).getByText(/Hay que corregir la cuenta/)).toBeInTheDocument();
    });
    expect(screen.queryByText(/ya no debe esos/)).toBeNull();
  });
});
