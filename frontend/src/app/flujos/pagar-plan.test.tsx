import { exito } from '@gesthor/dominio';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { CON_SESION, error, type Manejadores, renderizarApp } from './app-falsa';
import { SEDE_A } from './datos-equipo';
import { BASE, CON_OFERTA, OFERTA } from './datos-oferta';
import { COMO_OPERADOR, CONFIRMAR, CREAR, orden, PAGAR, RUTA_ORDEN, VER } from './datos-pago';

const abrir = (ruta: string, extra: Manejadores) =>
  renderizarApp(ruta, { ...COMO_OPERADOR, ...CON_OFERTA, ...extra });
const titulo = (name: string) => screen.findByRole('heading', { level: 1, name });
const enlace = (a: string) => () => exito({ enlace: a, venceEn: '2026-12-23T12:30:00.000Z' });

afterEach(() => {
  vi.restoreAllMocks();
});

describe('del armador al pago', () => {
  it('quien administra guarda el plan que armó, sin precios, y llega a su orden', async () => {
    const app = abrir(`/arma-tu-plan?con=${BASE}`, {
      [CREAR]: () => exito(orden()),
      [VER]: () => exito(orden()),
    });
    await userEvent.type(await screen.findByLabelText(/habitaciones/i), '20');
    await userEvent.click(await screen.findByRole('button', { name: 'Probar el pago' }));
    await titulo('Revisa y paga');
    const [creada] = app.de(CREAR);
    expect(creada?.cuerpo).toEqual({
      ordenId: expect.stringMatching(/^[\da-f-]{36}$/) as string,
      oferta: 1,
      planId: BASE,
      sedes: [{ sedeId: SEDE_A, habitaciones: 20, modulos: [] }],
    });
    expect(screen.getByText('20 habitaciones, con facturación electrónica')).toBeVisible();
  });

  it('reintentar el mismo plan usa la misma orden; cambiarlo, una nueva', async () => {
    const app = abrir(`/arma-tu-plan?con=${BASE}`, { [CREAR]: () => error(500) });
    const campo = await screen.findByLabelText(/habitaciones/i);
    await userEvent.type(campo, '20');
    const probar = await screen.findByRole('button', { name: 'Probar el pago' });
    await userEvent.click(probar);
    await screen.findByText('Algo salió mal de nuestro lado');
    await userEvent.click(probar);
    await userEvent.type(campo, '0');
    await userEvent.click(probar);
    await waitFor(() => {
      expect(app.de(CREAR)).toHaveLength(3);
    });
    const ids = app.de(CREAR).map((l) => (l.cuerpo as { ordenId: string }).ordenId);
    expect(ids[1]).toBe(ids[0]);
    expect(ids[2]).not.toBe(ids[0]);
  });

  it('si los precios cambiaron, los trae y conserva el plan', async () => {
    let numero = 1;
    const app = abrir(`/arma-tu-plan?con=${BASE}`, {
      'GET /api/v1/oferta': () => exito({ ...OFERTA, numero }),
      [CREAR]: () => (numero === 1 ? error(409, 'orden.oferta_cambio') : exito(orden())),
      [VER]: () => exito(orden()),
    });
    await userEvent.type(await screen.findByLabelText(/habitaciones/i), '20');
    await userEvent.click(await screen.findByRole('button', { name: 'Probar el pago' }));
    await screen.findByText('Los precios cambiaron');
    numero = 2;
    await userEvent.click(screen.getByRole('button', { name: 'Ver los precios de hoy' }));
    await waitFor(() => {
      expect(screen.queryByText('Los precios cambiaron')).toBeNull();
    });
    await waitFor(() => {
      expect(app.de('GET /api/v1/oferta')).toHaveLength(2);
    });
    expect(screen.getByLabelText(/habitaciones/i)).toHaveValue('20');
    await userEvent.click(screen.getByRole('button', { name: 'Probar el pago' }));
    await titulo('Revisa y paga');
    expect(app.de(CREAR)[1]?.cuerpo).toMatchObject({ oferta: 2 });
  });

  it('los demás hoteles no ven el botón mientras el pago sea de prueba', async () => {
    renderizarApp(`/arma-tu-plan?con=${BASE}`, { ...CON_SESION, ...CON_OFERTA });
    await userEvent.type(await screen.findByLabelText(/habitaciones/i), '20');
    expect(await screen.findByRole('link', { name: 'Ir a Inicio' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Probar el pago' })).toBeNull();
  });
});

describe('pagar la orden', () => {
  it('mientras carga Wompi no deja tocar otra vez, y al volver atrás sí', async () => {
    vi.spyOn(window, 'open').mockReturnValue(null);
    abrir(RUTA_ORDEN, {
      [VER]: () => exito(orden()),
      [PAGAR]: enlace('https://checkout.wompi.co/p/'),
    });
    await userEvent.click(await screen.findByRole('button', { name: /^Pagar/ }));
    expect(await screen.findByRole('button', { name: 'Abriendo Wompi…' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    act(() => {
      globalThis.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    });
    expect(await screen.findByRole('button', { name: /^Pagar/ })).not.toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('sale a Wompi con la vuelta a esta misma orden', async () => {
    const salir = vi.spyOn(window, 'open').mockReturnValue(null);
    abrir(RUTA_ORDEN, {
      [VER]: () => exito(orden()),
      [PAGAR]: enlace('https://checkout.wompi.co/p/?reference=gta-abc'),
    });
    await titulo('Revisa y paga');
    expect(screen.getByText('Pago de prueba: no mueve dinero real')).toBeVisible();
    expect(
      (await axe.run(document.body, { rules: { 'color-contrast': { enabled: false } } }))
        .violations,
    ).toEqual([]);
    await userEvent.click(screen.getByRole('button', { name: /Pagar \$\s?189\.210/ }));
    await waitFor(() => {
      expect(salir).toHaveBeenCalledOnce();
    });
    const [a, donde] = salir.mock.calls[0] ?? [];
    expect(donde).toBe('_self');
    const url = new URL(String(a));
    expect(url.searchParams.get('reference')).toBe('gta-abc');
    expect(url.searchParams.get('redirect-url')).toBe(`${location.origin}${RUTA_ORDEN}`);
  });

  it.each(['https://checkout.wompi.co.malo.com/p/', 'javascript:alert(1)', 'nada'])(
    'no sale a un sitio que no sea Wompi: %s',
    async (malo) => {
      const salir = vi.spyOn(window, 'open').mockReturnValue(null);
      abrir(RUTA_ORDEN, { [VER]: () => exito(orden()), [PAGAR]: enlace(malo) });
      await userEvent.click(await screen.findByRole('button', { name: /^Pagar/ }));
      expect(await screen.findByText('Algo salió mal de nuestro lado')).toBeVisible();
      expect(salir).not.toHaveBeenCalled();
    },
  );

  it('si los precios cambiaron, lo dice y manda a armar el plan otra vez', async () => {
    abrir(RUTA_ORDEN, {
      [VER]: () => exito(orden()),
      [PAGAR]: () => error(409, 'orden.oferta_cambio'),
    });
    await userEvent.click(await screen.findByRole('button', { name: /^Pagar/ }));
    expect(await screen.findByText('Los precios cambiaron')).toBeVisible();
    expect(screen.queryByRole('button', { name: /^Pagar/ })).toBeNull();
    expect(screen.getByRole('link', { name: 'Cambiar mi plan' })).toHaveAttribute(
      'href',
      `/arma-tu-plan?con=${BASE}&plan=${encodeURIComponent('20:facturacion-electronica')}`,
    );
  });

  it('si otra pestaña ya está pagando, muestra cómo va', async () => {
    let estado: ReturnType<typeof orden> = orden();
    abrir(RUTA_ORDEN, {
      [VER]: () => exito(estado),
      [CONFIRMAR]: () => exito(estado),
      [PAGAR]: () => {
        estado = orden('pendiente', 'pendiente');
        return error(409, 'pago.en_proceso');
      },
    });
    await userEvent.click(await screen.findByRole('button', { name: /^Pagar/ }));
    await titulo('Estamos confirmando tu pago');
  });
});
