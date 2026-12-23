import { exito, fallo } from '@gesthor/dominio';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { describe, expect, it, vi } from 'vitest';

import { error, type Manejadores, renderizarApp } from './app-falsa';
import { accesoDueno, SEDE_A, SEDE_B } from './datos-equipo';
import {
  COMO_OPERADOR,
  CONFIRMAR,
  duenoDe,
  MI_PLAN,
  orden,
  ORDEN_ID,
  PAGAR,
  RUTA_ORDEN,
  VER,
} from './datos-pago';

const abrir = (ruta: string, extra: Manejadores) =>
  renderizarApp(ruta, { ...COMO_OPERADOR, ...extra });
const titulo = (name: string) => screen.findByRole('heading', { level: 1, name });
const PLAN = {
  nombre: 'Esencial',
  estado: 'vigente',
  desde: '2026-12-23',
  ultimoDia: '2027-01-22',
  total: '189210.00',
  sedes: [
    { sedeId: SEDE_B, habitaciones: 20, modulos: ['facturacion-electronica'] },
    { sedeId: SEDE_A, habitaciones: 1, modulos: [] },
  ],
};
const miPlan = (plan: object | null, enProceso = false) => ({
  [MI_PLAN]: () =>
    exito({ plan, ordenEnProceso: enProceso ? { ordenId: ORDEN_ID } : null, ultimoPago: null }),
});

describe('Mi plan (#82)', () => {
  it('muestra lo contratado, hasta cuándo y en qué sedes', async () => {
    abrir('/mi-plan', {
      ...miPlan(PLAN),
      'GET /api/v1/mi-acceso': () => exito(duenoDe('Playa')),
    });
    expect(await screen.findByRole('heading', { name: 'Plan Esencial' })).toBeVisible();
    expect(screen.getByText('Activo hasta el 22 de enero de 2027')).toBeVisible();
    expect(screen.getByText(/189\.210 por un mes/)).toBeVisible();
    expect(screen.getByText('Playa: 1 habitación')).toBeVisible();
    expect(screen.getByText(/^Una sede que ya no está activa: 20 habitaciones, con/)).toBeVisible();
    expect(screen.queryByRole('link', { name: 'Ver planes y precios' })).toBeNull();
    expect(
      (await axe.run(document.body, { rules: { 'color-contrast': { enabled: false } } }))
        .violations,
    ).toEqual([]);
  });

  it('si terminó, dice qué se puede seguir usando y ofrece otro', async () => {
    abrir('/mi-plan', miPlan({ ...PLAN, estado: 'vencido' }));
    expect(await screen.findByText(/^Terminó el 22 de enero/)).toBeVisible();
    expect(screen.getByText(/se puede ver, pero no cambiar/)).toBeVisible();
    expect(screen.getByRole('link', { name: 'Ver planes y precios' })).toHaveAttribute(
      'href',
      '/arma-tu-plan',
    );
  });

  it('con un pago a medias lleva a él y no invita a empezar otro', async () => {
    abrir('/mi-plan', miPlan(null, true));
    expect(await screen.findByText('Todavía no tienes un plan')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Ver mi pago' })).toHaveAttribute('href', RUTA_ORDEN);
    expect(screen.queryByRole('link', { name: 'Ver planes y precios' })).toBeNull();
  });

  it.each([
    ['rechazado', 'Tu último pago no se aprobó'],
    ['devuelto', 'Tu último pago se devolvió'],
    ['sin-usar', 'Recibimos un pago que no activó nada'],
  ])('un pago %s se ve aunque se haya cerrado la página', async (resultado, texto) => {
    abrir('/mi-plan', {
      [MI_PLAN]: () =>
        exito({ plan: null, ordenEnProceso: null, ultimoPago: { ordenId: ORDEN_ID, resultado } }),
    });
    expect(await screen.findByText(texto)).toBeVisible();
    expect(screen.getByRole('link', { name: 'Ver mi pago' })).toHaveAttribute('href', RUTA_ORDEN);
  });

  it('en Inicio, el dueño ve el pago que dejó a medias', async () => {
    abrir('/', miPlan(null, true));
    expect(await screen.findByRole('link', { name: 'Ver mi pago' })).toBeVisible();
  });

  it('quien no es dueño no la consulta', async () => {
    const app = abrir('/mi-plan', {
      ...miPlan(PLAN),
      'GET /api/v1/mi-acceso': () => exito(accesoDueno),
    });
    await titulo('Esta sección es del dueño del hotel');
    expect(app.de(MI_PLAN)).toHaveLength(0);
  });

  it('sin conexión, se reintenta', async () => {
    let hay = false;
    abrir('/mi-plan', {
      [MI_PLAN]: () =>
        hay
          ? exito({ plan: PLAN, ordenEnProceso: null, ultimoPago: null })
          : fallo({ tipo: 'red' } as never),
    });
    await screen.findByText('Revisa tu internet y vuelve a intentarlo.');
    hay = true;
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByRole('heading', { name: 'Plan Esencial' })).toBeVisible();
  });
});

describe('cómo quedó el pago (#82)', () => {
  const real = { ...orden('pagada', 'aprobado'), modo: 'real' };
  const vigencia = { desde: '2026-12-23', ultimoDia: '2099-01-22' };

  it('aprobado: el plan ya está activo y el acceso se actualiza solo', async () => {
    const app = abrir(`${RUTA_ORDEN}?id=tx`, {
      [CONFIRMAR]: () => exito({ ...real, vigencia }),
    });
    await titulo('Tu plan ya está activo');
    expect(screen.getByText(/^Recibimos \$\s?189\.210/)).toBeVisible();
    expect(screen.getByRole('link', { name: 'Ver mi plan' })).toHaveAttribute('href', '/mi-plan');
    await vi.waitFor(() => {
      expect(app.de('GET /api/v1/mi-acceso').length).toBeGreaterThan(1);
    });
  });

  it('un enlace viejo no dice que sigue activo', async () => {
    abrir(RUTA_ORDEN, {
      [VER]: () => exito({ ...real, vigencia: { desde: '2020-01-01', ultimoDia: '2020-01-31' } }),
    });
    await titulo('Este plan ya terminó');
  });

  it('pagado sin activar nada: explica y deja reclamar con la referencia', async () => {
    abrir(RUTA_ORDEN, { [VER]: () => exito(real) });
    await titulo('Tu hotel ya tenía un plan activo');
    const enlace = screen.getByRole('link', { name: 'Escríbenos por WhatsApp' });
    expect(new URL(enlace.getAttribute('href') ?? '').searchParams.get('text')).toContain(
      'Referencia: gta-abc.',
    );
  });

  it('devuelto tras usarse: ofrece armar el mismo plan otra vez', async () => {
    abrir(RUTA_ORDEN, { [VER]: () => exito({ ...real, estado: 'anulada', vigencia }) });
    await titulo('Este pago se devolvió');
    expect(screen.getByRole('link', { name: 'Armar mi plan otra vez' })).toHaveAttribute(
      'href',
      expect.stringContaining('/arma-tu-plan?con='),
    );
  });

  it('rechazado: dice por qué', async () => {
    abrir(`${RUTA_ORDEN}?id=tx`, {
      [CONFIRMAR]: () =>
        exito({ ...orden('pendiente', 'rechazado'), motivoRechazo: 'Fondos insuficientes' }),
    });
    await titulo('El pago no se aprobó');
    expect(screen.getByText(/Fondos insuficientes/)).toBeVisible();
  });

  it.each([[409, 'orden.plan_vigente', 'Tu hotel ya tiene un plan activo']])(
    '%i %s: %s',
    async (estado, codigo, texto) => {
      abrir(RUTA_ORDEN, { [VER]: () => exito(orden()), [PAGAR]: () => error(estado, codigo) });
      await userEvent.click(await screen.findByRole('button', { name: /^Pagar/ }));
      expect(await screen.findByRole('heading', { name: texto })).toBeVisible();
    },
  );
});
