import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { renderizarApp } from './app-falsa';
import { conConsola, PLANES } from './datos-consola';
import { FACTURA, OFERTA } from './datos-oferta';

const LISTA = '/consola/planes';
const ESENCIAL = `${LISTA}/${PLANES.esencial}`;
const campo = (name: string | RegExp) => screen.findByRole('textbox', { name });
const guardar = () => screen.getByRole('button', { name: 'Guardar en el borrador' });

describe('Dos pestañas a la vez (#219)', () => {
  it('si otra pestaña lo cambió, no pisa nada: conserva lo escrito y deja guardar encima', async () => {
    const { manejadores, api } = conConsola();
    renderizarApp(ESENCIAL, manejadores);
    const usuario = userEvent.setup();
    const precio = await campo('Precio por habitación al mes');
    await usuario.clear(precio);
    await usuario.type(precio, '6500');
    api.revision += 1;
    api.borrador = { ...api.borrador, sueltos: [] };
    await usuario.click(guardar());
    const aviso = await screen.findByRole('alert');
    expect(aviso).toHaveTextContent('Lo que escribiste sigue aquí.');
    expect(precio).toHaveValue('6.500');
    await usuario.click(within(aviso).getByRole('button', { name: 'Guardar lo que escribí aquí' }));
    expect(await screen.findByText('Guardaste Esencial en el borrador')).toBeInTheDocument();
    // Lo de la otra pestaña también queda.
    expect(api.borrador.sueltos).toEqual([]);
    expect(api.borrador.planes[0]?.precioHabitacion).toBe('6500.00');
  });

  it('guardar encima no revierte lo que cambió en la otra pestaña ni revive un plan quitado', async () => {
    const { manejadores, api } = conConsola();
    renderizarApp(ESENCIAL, manejadores);
    const usuario = userEvent.setup();
    const frase = await campo('Frase');
    await usuario.clear(frase);
    await usuario.type(frase, 'Otra frase');
    const [esencial, ...otros] = OFERTA.planes;
    const cambiar = (planes: object[]) => {
      api.revision += 1;
      api.borrador = { ...api.borrador, planes: planes as typeof OFERTA.planes };
    };
    cambiar(otros);
    const encima = { name: 'Guardar lo que escribí aquí' };
    await usuario.click(guardar());
    await usuario.click(await screen.findByRole('button', encima));
    expect(await screen.findByText(/Este plan se quitó en otra pestaña/)).toBeInTheDocument();
    expect(api.borrador.planes).toEqual(otros);
    cambiar([{ ...esencial, precioHabitacion: '7000.00' }, ...otros]);
    await usuario.click(guardar());
    await usuario.click(await screen.findByRole('button', encima));
    expect(await screen.findByText('Guardaste Esencial en el borrador')).toBeInTheDocument();
    expect(api.borrador.planes[0]).toMatchObject({
      frase: 'Otra frase',
      precioHabitacion: '7000.00',
    });
  });

  it('si ya hay seis planes por la otra pestaña, lo dice', async () => {
    const { manejadores, api } = conConsola();
    renderizarApp(`${LISTA}/nuevo`, manejadores);
    const usuario = userEvent.setup();
    await usuario.type(await campo('Nombre'), 'Hostal');
    await usuario.type(await campo('Frase'), 'Para hostales');
    await usuario.type(await campo('Precio por habitación al mes'), '5000');
    await usuario.type(await campo('Mínimo por sede al mes'), '60000');
    const [uno] = OFERTA.planes;
    api.revision += 1;
    api.borrador = {
      ...api.borrador,
      planes: Array.from({ length: 6 }, (_, i) => ({
        ...uno,
        planId: `11111111-1111-4111-8111-11111111111${i}`,
        nombre: `Plan ${i}`,
        recomendado: i === 0,
      })) as typeof OFERTA.planes,
    };
    await usuario.click(guardar());
    await usuario.click(await screen.findByRole('button', { name: 'Guardar lo que escribí aquí' }));
    expect(await screen.findByText(/Caben hasta 6 planes/)).toBeInTheDocument();
  });

  it('quitar tras un cambio en otra pestaña ofrece hacerlo sobre lo último', async () => {
    const { manejadores, api } = conConsola();
    renderizarApp(`${LISTA}/${PLANES.conFactura}`, manejadores);
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole('button', { name: 'Quitar plan' }));
    api.revision += 1;
    api.borrador = { ...api.borrador, sueltos: [] };
    const dialogo = within(screen.getByRole('dialog'));
    await usuario.click(dialogo.getByRole('button', { name: 'Quitar plan' }));
    await usuario.click(await screen.findByRole('button', { name: 'Quitarlo de todos modos' }));
    expect(await screen.findByText('Quitaste Con factura del borrador')).toBeInTheDocument();
    expect(api.borrador.planes).toHaveLength(2);
    expect(api.borrador.sueltos).toEqual([]);
  });

  it('guardar encima respeta los precios que cambió la otra pestaña', async () => {
    const { manejadores, api } = conConsola();
    renderizarApp(`${LISTA}/aparte`, manejadores);
    const usuario = userEvent.setup();
    const factura = await campo(/^Factura/);
    await usuario.clear(factura);
    await usuario.type(factura, '45000');
    api.revision += 1;
    api.borrador = {
      ...api.borrador,
      sueltos: [
        { modulo: FACTURA, precio: '39000.00' },
        { modulo: 'eventos', precio: '30000.00' },
      ],
    };
    await usuario.click(guardar());
    await usuario.click(await screen.findByRole('button', { name: 'Guardar lo que escribí aquí' }));
    expect(await screen.findByText(/^Guardaste los módulos/)).toBeInTheDocument();
    expect(new Map(api.borrador.sueltos.map((s) => [s.modulo, s.precio]))).toEqual(
      new Map([
        [FACTURA, '45000.00'],
        ['eventos', '30000.00'],
      ]),
    );
  });
});
