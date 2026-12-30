import 'fake-indexeddb/auto';

import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';

import { exito, fallo } from '@gesthor/dominio';

import { error, PERFIL, renderizarApp } from './app-falsa';
import { MIAS } from './datos-reparto';
import { borrarLista, borrarMarcas, listaGuardada } from './datos-sin-senal';
import { ACCESO, conListaGuardada, RENOVAR, volver } from './hotel-sin-senal';

describe('Al volver la señal con la lista guardada a la vista (#104)', () => {
  beforeEach(async () => {
    await borrarMarcas();
    await borrarLista();
  });

  it('si al volver la señal falla algo, la lista sigue a la vista y no se pierde el lugar', async () => {
    const h = await conListaGuardada();
    h.red.hay = false;
    const caido = { acceso: true, lista: true };
    const { de } = renderizarApp('/limpieza', {
      ...h.manejadores,
      [ACCESO]: (...datos) =>
        caido.acceso ? error(503) : (h.manejadores[ACCESO]?.(...datos) ?? error(404)),
      [MIAS]: (...datos) =>
        caido.lista ? error(503) : (h.manejadores[MIAS]?.(...datos) ?? error(404)),
    });
    await screen.findByRole('heading', { name: 'Te faltan 2 de 2' });
    await new Promise((listo) => setTimeout(listo, 420));
    await userEvent.click(screen.getByRole('button', { name: 'La 204 ya está limpia' }));
    await screen.findByText(/1 por enviar/);
    const fila = document.activeElement?.id;
    expect(fila).toMatch(/204$/);
    h.red.hay = true;
    volver();
    await waitFor(() => {
      expect(de(ACCESO).length).toBeGreaterThan(0);
    });
    expect(screen.getByRole('heading', { name: 'Te falta 1 de 2' })).toBeInTheDocument();
    caido.acceso = false;
    await new Promise((listo) => setTimeout(listo, 20));
    volver();
    await waitFor(() => {
      expect(h.estados['204']).toBe('limpia');
    });
    // Ya llegó, aunque la lista de ahora no se pueda leer: no vuelve a verse sucia.
    expect(await screen.findByText(/Ves lo de/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Te falta 1 de 2' })).toBeInTheDocument();
    expect(document.activeElement?.id).toBe(fila);
  });

  it('si al volver la señal la sesión ya no sirve, lo explica', async () => {
    const h = await conListaGuardada();
    h.red.hay = false;
    const { enrutador } = renderizarApp('/limpieza', {
      ...h.manejadores,
      [RENOVAR]: () => (h.red.hay ? error(401, 'sesion.invalida') : fallo({ tipo: 'red' })),
    });
    await screen.findByRole('heading', { name: 'Te faltan 2 de 2' });
    h.red.hay = true;
    volver();
    expect(await screen.findByText('Tu sesión terminó')).toBeInTheDocument();
    expect(enrutador.state.location.search).toEqual({ volver: '/limpieza' });
  });

  it('si entra otra persona, la lista de antes se borra aunque no se sepa a qué sedes entra', async () => {
    const h = await conListaGuardada();
    h.red.hay = false;
    renderizarApp('/entrar', {
      ...h.manejadores,
      [RENOVAR]: () => fallo({ tipo: 'red' }),
      'GET /api/v1/sesion/yo': () => exito({ ...PERFIL, nombre: 'Bea', correo: 'bea@hotel.co' }),
      'POST /api/v1/sesion': () =>
        exito({
          estado: 'abierta',
          tokenAcceso: 't',
          venceEn: new Date(Date.now() + 6e5).toJSON(),
        }),
      [ACCESO]: () => error(503),
    });
    await screen.findByText('Para entrar necesitas señal');
    await userEvent.type(screen.getByLabelText('Correo o usuario'), 'bea@hotel.co');
    await userEvent.type(screen.getByLabelText('Contraseña'), 'una clave larga de prueba');
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    await waitFor(async () => {
      expect(await listaGuardada()).toBeUndefined();
    });
  });
});
