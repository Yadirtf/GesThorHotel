import { exito, fallo } from '@gesthor/dominio';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CON_SESION, error, renderizarApp } from './app-falsa';
import { BUSCAR, cliente, conClientes, LISTA, NIT, RUTA, RUTA_FICHA } from './datos-clientes';

const usuario = userEvent.setup();
const buscar = async (nit = NIT) => {
  const campo = await screen.findByLabelText(/^Buscar por NIT/);
  await usuario.clear(campo);
  await usuario.type(campo, nit);
  await usuario.click(screen.getByRole('button', { name: 'Buscar' }));
};
const OTRO = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-23T15:00:00Z'), toFake: ['Date'] });
});
afterEach(() => {
  vi.useRealTimers();
});

describe('Lista de clientes en la consola (#112)', () => {
  it('dice de cada hotel su plan, sus sedes y sus módulos, y abre su ficha', async () => {
    const completo = cliente({
      sedes: { cuantas: 4, nombres: ['Centro', 'Playa', 'Norte'] },
      plan: { nombre: 'Esencial', estado: 'vigente', ultimoDia: '2027-01-05' },
      modulos: [{ modulo: 'lavanderia', sedes: 2 }],
    });
    const { enrutador } = renderizarApp(
      RUTA,
      conClientes({ [LISTA]: () => exito({ clientes: [completo], siguiente: null }) }),
    );
    const lista = await screen.findByRole('list', { name: 'Clientes' });
    expect(lista).toHaveTextContent('Plan Esencial, hasta el 5 de enero de 2027');
    expect(lista).toHaveTextContent('4 sedes: Centro, Playa, Norte y 1 más');
    expect(lista).toHaveTextContent('Módulos: Lavandería en 2 sedes');
    expect(lista).toHaveTextContent('Cliente desde el 20 de diciembre');
    expect(screen.queryByRole('button', { name: 'Ver más' })).not.toBeInTheDocument();
    const sinContraste = { rules: { 'color-contrast': { enabled: false } } };
    expect((await axe.run(document.body, sinContraste)).violations).toEqual([]);
    await usuario.click(screen.getByRole('link', { name: 'Ver Hotel Sol SAS' }));
    expect(await screen.findByRole('heading', { name: 'Hotel Sol SAS' })).toBeInTheDocument();
    expect(enrutador.state.location.pathname).toBe(RUTA_FICHA);
  });

  it('«Ver más» sigue desde el cursor, lleva el foco a lo nuevo y si falla no borra lo visto', async () => {
    let cae = true;
    const { de } = renderizarApp(
      RUTA,
      conClientes({
        [LISTA]: (_c, _p, consulta) => {
          if (!consulta?.['cursor']) return exito({ clientes: [cliente()], siguiente: 'c1' });
          if (cae) return fallo({ tipo: 'red' });
          const nuevo = cliente({ hotelId: OTRO, razonSocial: 'Hotel Luna' });
          return exito({ clientes: [nuevo], siguiente: null });
        },
      }),
    );
    await usuario.click(await screen.findByRole('button', { name: 'Ver más' }));
    expect(await screen.findByText('No pudimos traer más')).toBeInTheDocument();
    expect(screen.getByText('Hotel Sol SAS')).toBeInTheDocument();
    cae = false;
    await usuario.click(screen.getByRole('button', { name: 'Reintentar' }));
    await waitFor(() => {
      expect(screen.getByRole('link', { name: 'Ver Hotel Luna' })).toHaveFocus();
    });
    expect(de(LISTA).at(-1)?.consulta).toEqual({ cursor: 'c1' });
  });

  it('al que se le venció el plan se le nota', async () => {
    const plan = { nombre: 'Esencial', estado: 'vencido', ultimoDia: '2026-12-10' };
    renderizarApp(
      RUTA,
      conClientes({ [LISTA]: () => exito({ clientes: [cliente({ plan })], siguiente: null }) }),
    );
    expect(await screen.findByText('Plan vencido')).toBeInTheDocument();
  });

  it('sin clientes, dice cómo aparecerá el primero', async () => {
    renderizarApp(RUTA, conClientes({ [LISTA]: () => exito({ clientes: [], siguiente: null }) }));
    expect(await screen.findByText('Todavía no hay clientes')).toBeInTheDocument();
  });

  it('si no carga, se puede reintentar', async () => {
    let cae = true;
    renderizarApp(
      RUTA,
      conClientes({
        [LISTA]: () =>
          cae ? fallo({ tipo: 'red' }) : exito({ clientes: [cliente()], siguiente: null }),
      }),
    );
    expect(await screen.findByText('No hay conexión')).toBeInTheDocument();
    cae = false;
    await usuario.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByRole('link', { name: 'Ver Hotel Sol SAS' })).toBeInTheDocument();
  });

  it('el NIT exacto abre la ficha, y no queda en la dirección', async () => {
    const { de, enrutador } = renderizarApp(RUTA, conClientes());
    await buscar('12');
    expect(screen.getByText(/^Revisa el NIT: está incompleto/)).toBeInTheDocument();
    expect(de(BUSCAR)).toHaveLength(0);
    await buscar('900373913');
    expect(await screen.findByRole('alert')).toHaveTextContent('No hay ningún hotel con ese NIT');
    expect(enrutador.state.location.href).toBe(RUTA);
    await usuario.type(screen.getByLabelText(/^Buscar por NIT/), '1');
    expect(screen.queryByText(/No hay ningún hotel/)).not.toBeInTheDocument();
    await buscar();
    await waitFor(() => {
      expect(enrutador.state.location.href).toBe(RUTA_FICHA);
    });
    expect(de(BUSCAR).at(-1)?.cuerpo).toEqual({ nit: NIT });
  });

  it.each([
    [error(403, 'consola.solo_operador'), 'ya no administra GesThorHotel'],
    [error(500), 'Algo salió mal'],
    [fallo({ tipo: 'red' } as const), 'No hay conexión'],
  ])('si buscar falla, lo explica (%#)', async (respuesta, texto) => {
    renderizarApp(RUTA, conClientes({ [BUSCAR]: () => respuesta }));
    await buscar();
    expect(await screen.findByRole('alert')).toHaveTextContent(texto);
  });

  it.each(['/consola', '/consola/pruebas'])('%s lleva a los clientes', async (ruta) => {
    const { enrutador } = renderizarApp(ruta, conClientes());
    expect(await screen.findByRole('heading', { name: 'Clientes' })).toBeInTheDocument();
    expect(enrutador.state.location.pathname).toBe(RUTA);
    const secciones = screen.getByRole('navigation', { name: 'Consola' });
    expect(within(secciones).getByRole('link', { name: 'Clientes' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('para quien no administra GesThorHotel no existe', async () => {
    const { de } = renderizarApp(RUTA, CON_SESION);
    await waitFor(() => {
      expect(de('GET /api/v1/sesion/yo').length).toBeGreaterThan(0);
    });
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByRole('heading', { name: 'Clientes' })).not.toBeInTheDocument();
    expect(de(LISTA)).toHaveLength(0);
  });
});
