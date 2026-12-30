import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { exito, fallo } from '@gesthor/dominio';

import { error, type Manejadores } from './app-falsa';
import { tocar } from './apoyo-cancelar';
import {
  abrirCierre,
  AL_DIA,
  ANA,
  CERRAR,
  cierreDe,
  confirmar,
  llegada,
  marcar,
  pedirCierre,
  ponerHora,
  VER,
} from './datos-cierre';

beforeEach(() => {
  ponerHora();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});
const DE_ANA = /^No llegó.*Ana Gil$/;
const pagina = () => within(screen.getByRole('main'));
const irYVolver = async () => {
  await userEvent.click(pagina().getAllByRole('link', { name: /^Sí llegó/ })[0] as HTMLElement);
  await waitFor(() => {
    expect(screen.queryByRole('checkbox')).toBeNull();
  });
  await userEvent.click(await pagina().findByRole('link', { name: 'Cierre del día' }));
};
const conDos = (cambio: Manejadores) =>
  abrirCierre(cierreDe({ llegadas: [ANA, llegada(1007)] }), cambio);

describe('lo mandado no se olvida al cambiar de pantalla (#109)', () => {
  it('en duda: al volver sigue bloqueado y solo se reintenta lo mismo', async () => {
    let veces = 0;
    const { de } = conDos({
      [CERRAR]: () => (veces++ === 0 ? fallo({ tipo: 'red' }) : exito(AL_DIA)),
    });
    await marcar(DE_ANA);
    await pedirCierre();
    await confirmar();
    await tocar('Volver');
    await irYVolver();
    expect(await screen.findByRole('checkbox', { name: DE_ANA })).toBeDisabled();
    expect(screen.getByRole('checkbox', { name: DE_ANA })).toBeChecked();
    expect(screen.queryByText(/^Tus marcas siguen aquí/)).toBeNull();
    expect(screen.getAllByText('No sabemos si se cerró').length).toBeGreaterThan(0);
    await tocar('Reintentar');
    await confirmar('Reintentar');
    expect(await screen.findByText('Cerraste el martes 29 de diciembre')).toBeVisible();
    const [uno, dos] = de(CERRAR).map((l) => l.cuerpo);
    expect(dos).toEqual(uno);
  });

  it('una marca que dejó de valer no revive si el cobro vuelve a ser el de antes', async () => {
    const con = (cambio: object) => cierreDe({ llegadas: [{ ...ANA, ...cambio }] });
    const otro = { noLlego: { penalidad: '60000.00', hastaCuando: '2027-01-05' } };
    const lecturas = [con({}), con(otro), con({})];
    let vez = 0;
    abrirCierre(cierreDe(), {
      [VER]: () => exito(lecturas[Math.min(vez++, 2)] as object),
      [CERRAR]: () => error(409, 'cierre.cambio'),
    });
    await marcar(DE_ANA);
    await pedirCierre();
    await confirmar();
    await screen.findByText(/^Reserva 1006: ahora corresponde cobrar/);
    await irYVolver();
    await waitFor(() => {
      expect(screen.getByRole('checkbox', { name: /48\.000.*Ana Gil$/ })).not.toBeChecked();
    });
  });

  it('si ya no tiene permiso, lo que veía se quita', async () => {
    let veces = 0;
    abrirCierre(cierreDe(), {
      [VER]: () => (veces++ === 0 ? exito(cierreDe({ llegadas: [ANA] })) : error(403)),
      [CERRAR]: () => error(409, 'cierre.cambio'),
    });
    await screen.findByText('205 · Ana Gil');
    await pedirCierre();
    await confirmar();
    expect(await screen.findByText(/Tu rol ya no puede cerrar el día/)).toBeVisible();
    expect(screen.queryByText('205 · Ana Gil')).toBeNull();
  });
});
