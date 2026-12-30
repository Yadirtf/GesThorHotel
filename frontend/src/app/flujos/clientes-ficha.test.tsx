import { exito } from '@gesthor/dominio';
import { screen } from '@testing-library/react';
import axe from 'axe-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { error, renderizarApp } from './app-falsa';
import { conClientes, ficha, modulo, RUTA_FICHA, VER } from './datos-clientes';
import { SEDE_A } from './datos-equipo';

const VENCE = '2026-12-29T05:00:00.000Z';

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-23T15:00:00Z'), toFake: ['Date'] });
});
afterEach(() => {
  vi.useRealTimers();
});

describe('Ficha de un cliente en la consola (#112)', () => {
  it('muestra qué tiene cada sede, qué se puede retirar y el historial', async () => {
    const historial = [
      {
        sedeId: SEDE_A,
        modulo: 'servicios',
        tipo: 'otorgar',
        origen: 'prueba',
        venceEn: VENCE,
        motivo: 'Quiere probarlo',
        registradoEn: '2026-12-22T15:00:00.000Z',
      },
      {
        sedeId: 'otra',
        modulo: 'mantenimiento',
        tipo: 'revocar',
        origen: 'regalo',
        venceEn: null,
        motivo: null,
        registradoEn: '2026-12-21T15:00:00.000Z',
      },
    ];
    const modulos = [
      modulo(),
      modulo({ modulo: 'lavanderia', origen: 'suscripcion', venceEn: null }),
      modulo({ modulo: 'mantenimiento', estado: 'solo-lectura', origen: 'regalo' }),
    ];
    const plan = { nombre: 'Esencial', estado: 'vencido', ultimoDia: '2026-12-10' };
    renderizarApp(
      RUTA_FICHA,
      conClientes({ [VER]: () => exito(ficha(modulos, 2, { historial, plan })) }),
    );
    expect(await screen.findByRole('heading', { name: 'Hotel Sol SAS' })).toBeInTheDocument();
    expect(screen.getByText(/Plan Esencial, venció el 10 de diciembre/)).toBeInTheDocument();
    expect(screen.getByText('De prueba hasta el 28 de diciembre')).toBeInTheDocument();
    expect(screen.getByText('Pagado, sin vencimiento')).toBeInTheDocument();
    expect(
      screen.getByText('Estuvo de regalo hasta el 28 de diciembre. Ahora solo lectura'),
    ).toBeInTheDocument();
    expect(screen.getByText('Solo lo que trae todo hotel')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^Retirar/ })).toHaveLength(1);
    const cambios = screen.getByRole('region', { name: 'Últimos cambios' });
    expect(cambios).toHaveTextContent('Servicios configurables: prueba hasta el 28 de diciembre');
    expect(cambios).toHaveTextContent('«Quiere probarlo»');
    expect(cambios).toHaveTextContent('regalo retirado');
    expect(cambios).toHaveTextContent('Una sede que ya no está activa');
    const sinContraste = { rules: { 'color-contrast': { enabled: false } } };
    expect((await axe.run(document.body, sinContraste)).violations).toEqual([]);
  });

  it('sin módulos listos lo explica y no ofrece darlos', async () => {
    renderizarApp(RUTA_FICHA, conClientes());
    expect(await screen.findByText(/^Los módulos aparte todavía están/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Dar un módulo' })).not.toBeInTheDocument();
  });

  it.each([
    [error(404, 'consola.hotel_inexistente'), 'Este cliente no existe', 0],
    [error(500), 'Algo salió mal', 1],
  ])('si no se puede ver, lo explica (%#)', async (respuesta, texto, reintentos) => {
    renderizarApp(RUTA_FICHA, conClientes({ [VER]: () => respuesta }));
    expect(await screen.findByRole('alert')).toHaveTextContent(texto);
    expect(screen.queryAllByRole('button', { name: 'Reintentar' })).toHaveLength(reintentos);
    expect(screen.getByRole('link', { name: 'Clientes' })).toBeInTheDocument();
  });
});
