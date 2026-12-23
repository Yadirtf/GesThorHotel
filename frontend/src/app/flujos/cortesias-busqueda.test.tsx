import { fallo } from '@gesthor/dominio';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { error, renderizarApp } from './app-falsa';
import { BUSCAR, buscarHotel, conCortesias, hotel, modulo, RUTA } from './datos-cortesias';

const usuario = userEvent.setup();
const buscar = (nit?: string) => buscarHotel(usuario, nit);

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-23T15:00:00Z'), toFake: ['Date'] });
});
afterEach(() => {
  vi.useRealTimers();
});

describe('Buscar un hotel desde la consola (#74)', () => {
  it('muestra qué tiene cada sede y hasta cuándo', async () => {
    const encontrado = hotel(
      [
        modulo(),
        modulo({ modulo: 'lavanderia', origen: 'suscripcion', venceEn: null }),
        modulo({ modulo: 'mantenimiento', estado: 'solo-lectura', origen: 'regalo' }),
      ],
      2,
    );
    renderizarApp(RUTA, conCortesias(encontrado));
    await buscar();
    expect(await screen.findByRole('heading', { name: 'Hotel Sol SAS' })).toBeInTheDocument();
    expect(screen.getByText('De prueba hasta el 28 de diciembre')).toBeInTheDocument();
    expect(screen.getByText('Pagado, sin vencimiento')).toBeInTheDocument();
    expect(
      screen.getByText('Estuvo de regalo hasta el 28 de diciembre. Ahora solo lectura'),
    ).toBeInTheDocument();
    expect(screen.getByText('Solo lo que trae todo hotel')).toBeInTheDocument();
    const sinContraste = { rules: { 'color-contrast': { enabled: false } } };
    expect((await axe.run(document.body, sinContraste)).violations).toEqual([]);
  });

  it('un NIT mal escrito no sale; uno sin registrar lo dice y quita el hotel anterior', async () => {
    const { de } = renderizarApp(RUTA, conCortesias());
    await buscar('12');
    expect(screen.getByText(/^Revisa el NIT: está incompleto/)).toBeInTheDocument();
    expect(de(BUSCAR)).toHaveLength(0);
    await buscar();
    await screen.findByRole('heading', { name: 'Hotel Sol SAS' });
    await buscar('900373913');
    expect(await screen.findByRole('alert')).toHaveTextContent('No hay ningún hotel con ese NIT');
    expect(screen.queryByText('Hotel Sol SAS')).not.toBeInTheDocument();
  });

  it.each([
    [error(403, 'consola.solo_operador'), 'ya no administra GesThorHotel'],
    [error(500), 'Algo salió mal'],
    [fallo({ tipo: 'red' } as const), 'No hay conexión'],
  ])('si buscar falla, lo explica (%#)', async (respuesta, texto) => {
    renderizarApp(RUTA, conCortesias(hotel(), { [BUSCAR]: () => respuesta }));
    await buscar();
    expect(await screen.findByRole('alert')).toHaveTextContent(texto);
  });
});
