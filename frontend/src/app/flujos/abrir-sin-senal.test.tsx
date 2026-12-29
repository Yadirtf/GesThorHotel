import 'fake-indexeddb/auto';

import axe from 'axe-core';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { exito } from '@gesthor/dominio';

import { error, renderizarApp } from './app-falsa';
import { borrarLista, borrarMarcas, listaGuardada } from './datos-sin-senal';
import { conListaGuardada, hotel, RENOVAR, volver } from './hotel-sin-senal';

const SIN_CONTRASTE = { rules: { 'color-contrast': { enabled: false } } };

describe('Abrir la app sin señal (#104)', () => {
  beforeEach(async () => {
    await borrarMarcas();
    await borrarLista();
  });

  it('abre su lista de hoy, marca, y al volver la señal se envía sola', async () => {
    const h = await conListaGuardada();
    h.red.hay = false;
    const { enrutador } = renderizarApp('/', h.manejadores);
    await screen.findByRole('heading', { name: 'Te faltan 2 de 2' });
    expect(enrutador.state.location.pathname).toBe('/limpieza');
    expect(screen.getByText(/Sin señal\. Puedes seguir marcando/)).toBeInTheDocument();
    expect(screen.queryByText(/Sale hoy|Ya salió/)).not.toBeInTheDocument();
    await new Promise((listo) => setTimeout(listo, 420));
    await userEvent.click(screen.getByRole('button', { name: 'La 101 ya está limpia' }));
    expect(await screen.findByText(/Sin señal.*1 por enviar/)).toBeInTheDocument();
    const { violations } = await axe.run(document.body, SIN_CONTRASTE);
    expect(violations).toEqual([]);
    h.red.hay = true;
    volver();
    expect(await screen.findByText('Se envió la 101')).toBeInTheDocument();
    expect(h.estados['101']).toBe('limpia');
  });

  it('sin lista guardada dice qué hacer', async () => {
    const h = hotel();
    h.red.hay = false;
    renderizarApp('/limpieza', h.manejadores);
    await screen.findByRole('heading', { name: 'No pudimos abrir Limpieza' });
    h.red.hay = true;
    volver();
    await screen.findByRole('heading', { name: 'Te faltan 2 de 2' });
  });

  it('en /entrar avisa que hace falta señal, y al volver sigue donde iba', async () => {
    const h = await conListaGuardada();
    h.red.hay = false;
    const { enrutador } = renderizarApp('/politicas', h.manejadores);
    expect(await screen.findByText('Para entrar necesitas señal')).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Ver tus habitaciones' })).toBeInTheDocument();
    expect(enrutador.state.location.search).toEqual({ volver: '/politicas' });
    h.red.hay = true;
    volver();
    await waitFor(() => {
      expect(enrutador.state.location.pathname).toBe('/politicas');
    });
  });

  it('si la sesión ya no sirve, borra la lista y lleva a entrar', async () => {
    const h = await conListaGuardada();
    const { enrutador } = renderizarApp('/limpieza', {
      ...h.manejadores,
      [RENOVAR]: () => error(401, 'sesion.invalida'),
    });
    await waitFor(() => {
      expect(enrutador.state.location.pathname).toBe('/entrar');
    });
    await waitFor(async () => {
      expect(await listaGuardada()).toBeUndefined();
    });
    expect(screen.queryByText('Tu sesión terminó')).not.toBeInTheDocument();
    expect(screen.queryByText('Para entrar necesitas señal')).not.toBeInTheDocument();
  });

  it('si el servicio falla, la lista no se borra', async () => {
    const h = await conListaGuardada();
    renderizarApp('/limpieza', { ...h.manejadores, [RENOVAR]: () => error(503) });
    await screen.findByRole('heading', { name: 'Te faltan 2 de 2' });
    expect(await listaGuardada()).toBeDefined();
  });

  it('sin lista, abrir en Inicio sin señal dice qué hace falta y no invita a registrarse', async () => {
    const h = hotel();
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    h.red.hay = false;
    const { enrutador } = renderizarApp('/', h.manejadores);
    await screen.findByText('Para entrar necesitas señal');
    expect(await screen.findByText(/tu lista de hoy se abre donde haya señal/)).toBeInTheDocument();
    expect(enrutador.state.location.pathname).toBe('/entrar');
  });

  it('en un dispositivo compartido no guarda la lista de nadie', async () => {
    const h = hotel();
    renderizarApp('/limpieza', {
      ...h.manejadores,
      'GET /api/v1/sesion/yo': async (...datos) => {
        const r = await h.manejadores['GET /api/v1/sesion/yo']?.(...datos);
        return exito({ ...(r?.ok ? (r.valor as object) : {}), dispositivo: 'Recepción' });
      },
    });
    await screen.findByRole('heading', { name: 'Te faltan 2 de 2' });
    await new Promise((listo) => setTimeout(listo, 50));
    expect(await listaGuardada()).toBeUndefined();
  });

  it('ofrece poner la app en el celular cuando ya marcó alguna y no falta enviar', async () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (iPhone) Safari');
    const h = hotel();
    renderizarApp('/limpieza', h.manejadores);
    await screen.findByRole('heading', { name: 'Te faltan 2 de 2' });
    expect(screen.queryByText('Ten tus habitaciones a la mano')).not.toBeInTheDocument();
    await new Promise((listo) => setTimeout(listo, 420));
    await userEvent.click(screen.getByRole('button', { name: 'La 101 ya está limpia' }));
    await screen.findByRole('heading', { name: 'Ten tus habitaciones a la mano' });
    await userEvent.click(screen.getByRole('button', { name: 'Poner en mi celular' }));
    expect(await screen.findByText('Agregar a inicio')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    await userEvent.click(screen.getByRole('button', { name: 'Ahora no' }));
    expect(screen.queryByText('Ten tus habitaciones a la mano')).not.toBeInTheDocument();
  });
});
