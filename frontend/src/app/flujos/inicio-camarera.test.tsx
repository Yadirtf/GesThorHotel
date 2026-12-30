import 'fake-indexeddb/auto';

import axe from 'axe-core';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';

import { exito, fallo } from '@gesthor/dominio';

import { error, PERFIL, renderizarApp } from './app-falsa';
import { borrarLista, borrarMarcas } from './datos-sin-senal';
import { ACCESO, conListaGuardada, hotel } from './hotel-sin-senal';

const SIN_CONTRASTE = { rules: { 'color-contrast': { enabled: false } } };
const YO = 'GET /api/v1/sesion/yo';
const densidad = () => document.documentElement.dataset['densidad'];
const suLista = () => screen.findByRole('heading', { name: 'Te faltan 2 de 2' });

describe('Inicio de quien solo limpia lo suyo (#116)', () => {
  beforeEach(async () => {
    await borrarMarcas();
    await borrarLista();
  });

  it('abre directo en su lista, en modo guiado y sin pasar por el saludo', async () => {
    let saludo = false;
    const mirar = new MutationObserver(() => {
      saludo ||= document.body.textContent.includes('Hola,');
    });
    mirar.observe(document.body, { childList: true, subtree: true });
    const { enrutador } = renderizarApp('/', hotel().manejadores);
    await suLista();
    mirar.disconnect();
    expect(saludo).toBe(false);
    expect(enrutador.state.location.pathname).toBe('/limpieza');
    // Reemplaza a Inicio: volver atrás no la devuelve aquí en círculo.
    expect(enrutador.history.length).toBe(1);
    expect(densidad()).toBe('guiada');
    const { violations } = await axe.run(document.body, SIN_CONTRASTE);
    expect(violations).toEqual([]);
  });

  it('su menú no repite la misma pantalla con otro nombre, y puede apagar el modo guiado', async () => {
    renderizarApp('/', hotel().manejadores);
    await suLista();
    const menu = screen.getByRole('navigation', { name: 'Principal' });
    expect(
      within(menu)
        .getAllByRole('link')
        .map((e) => e.textContent),
    ).toEqual(['Limpieza']);
    await userEvent.click(screen.getByRole('button', { name: 'Modo guiado' }));
    expect(densidad()).toBe('estandar');
  });

  it('con PIN en la tableta del hotel también', async () => {
    renderizarApp('/', {
      ...hotel().manejadores,
      [YO]: () => exito({ ...PERFIL, dispositivo: 'Tableta', conPin: true }),
    });
    await suLista();
    expect(densidad()).toBe('guiada');
  });

  it('si no se pudo saber a qué sedes entra, abre la lista guardada', async () => {
    const h = await conListaGuardada();
    const { enrutador } = renderizarApp('/', {
      ...h.manejadores,
      [ACCESO]: () => fallo({ tipo: 'red' }),
    });
    await suLista();
    expect(enrutador.state.location.pathname).toBe('/limpieza');
    expect(densidad()).toBe('guiada');
  });

  it('con la sesión de otra persona no abre la lista guardada, aunque no se sepa a qué sedes entra', async () => {
    const h = await conListaGuardada();
    const deBea = {
      ...h.manejadores,
      [YO]: () => exito({ ...PERFIL, nombre: 'Bea', correo: 'bea@hotel.co' }),
      [ACCESO]: () => error(503),
    };
    renderizarApp('/', deBea);
    expect(await screen.findByRole('heading', { name: 'Hola, Bea' })).toBeInTheDocument();
    cleanup();
    renderizarApp('/limpieza', deBea);
    expect(await screen.findByRole('button', { name: /Reintentar/ })).toBeInTheDocument();
    expect(screen.queryByText('101')).not.toBeInTheDocument();
  });

  it('tocar el logo no reabre la lista: «Deshacer» sigue ahí', async () => {
    const { enrutador } = renderizarApp('/', hotel().manejadores);
    const marcar = await screen.findByRole('button', { name: 'La 101 ya está limpia' });
    // Recién abierta no recibe toques: evita marcar sin querer.
    await new Promise((listo) => setTimeout(listo, 420));
    await userEvent.click(marcar);
    expect(await screen.findByRole('button', { name: /Deshacer/ })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('link', { name: 'GesThorHotel' }));
    expect(screen.getByRole('button', { name: /Deshacer/ })).toBeInTheDocument();
    expect(enrutador.history.length).toBe(1);
  });

  it('sin lista guardada ni acceso, Inicio explica qué pasó', async () => {
    const { enrutador } = renderizarApp('/', {
      ...hotel().manejadores,
      [ACCESO]: () => error(503),
    });
    expect(await screen.findByRole('heading', { name: /^Hola/ })).toBeInTheDocument();
    expect(enrutador.state.location.pathname).toBe('/');
    expect(densidad()).toBe('estandar');
  });

  it('con varias sedes, elige dónde trabaja sin pasar por Inicio y cae en su lista', async () => {
    const h = hotel();
    const r = await h.manejadores[ACCESO]?.(undefined, {}, {});
    const acceso = (r?.ok ? r.valor : {}) as { sedes: readonly object[] };
    const otra = { ...acceso.sedes[0], sedeId: '99999999-9999-4999-8999-999999999999' };
    renderizarApp('/', {
      ...h.manejadores,
      [ACCESO]: () => exito({ ...acceso, sedes: [...acceso.sedes, { ...otra, nombre: 'Playa' }] }),
    });
    await userEvent.click(await screen.findByRole('button', { name: /Playa/ }));
    await suLista();
  });

  it('al salir y entrar otra persona, el modo guiado no se queda', async () => {
    renderizarApp('/', {
      ...hotel().manejadores,
      'POST /api/v1/sesion/cerrar': () => exito(undefined),
    });
    await suLista();
    await userEvent.click(screen.getByRole('button', { name: 'Salir' }));
    await waitFor(() => {
      expect(densidad()).toBe('estandar');
    });
  });
});
