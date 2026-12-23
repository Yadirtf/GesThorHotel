import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { describe, expect, it, vi } from 'vitest';

import { fallo } from '@gesthor/dominio';

import { renderizarApp } from './app-falsa';
import { conConsola, GUARDAR, PLANES } from './datos-consola';
import { FACTURA, OFERTA } from './datos-oferta';

const LISTA = '/consola/planes';
const ESENCIAL = `${LISTA}/${PLANES.esencial}`;
const campo = (name: string | RegExp) => screen.findByRole('textbox', { name });
const guardar = () => screen.getByRole('button', { name: 'Guardar en el borrador' });
const casilla = (name: string | RegExp) => screen.getByRole('checkbox', { name });

describe('Crear y editar planes (#219)', () => {
  it('crea un plan: avisa lo que falta, muestra el ejemplo y lo deja de último en el borrador', async () => {
    const { manejadores, api } = conConsola();
    const { de, enrutador } = renderizarApp(`${LISTA}/nuevo`, manejadores);
    const usuario = userEvent.setup();
    const nombre = await campo('Nombre');
    await usuario.click(guardar());
    expect(nombre).toHaveAccessibleDescription(/Escribe el nombre del plan/);
    expect(de(GUARDAR)).toHaveLength(0);
    await usuario.type(nombre, 'Hostal');
    await usuario.type(await campo('Frase'), 'Para hostales pequeños');
    await usuario.type(await campo('Precio por habitación al mes'), '5000');
    await usuario.type(await campo('Mínimo por sede al mes'), '60000');
    // 20 × 5.000 + IVA del 19 %.
    expect(screen.getByText(/20 habitaciones pagaría \$\s119\.000 al mes/)).toBeInTheDocument();
    const { violations } = await axe.run(document.body, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(violations).toEqual([]);
    await usuario.click(guardar());
    expect(await screen.findByText('Guardaste Hostal en el borrador')).toBeInTheDocument();
    expect(enrutador.state.location.pathname).toBe(LISTA);
    expect(api.borrador.planes).toHaveLength(4);
    expect(api.borrador.planes[3]).toMatchObject({
      nombre: 'Hostal',
      precioHabitacion: '5000.00',
      minimoSede: '60000.00',
      recomendado: false,
    });
  });

  it('edita el precio de un plan sin tocar los demás ni lo publicado', async () => {
    const { manejadores, api } = conConsola();
    renderizarApp(ESENCIAL, manejadores);
    const usuario = userEvent.setup();
    const precio = await campo('Precio por habitación al mes');
    expect(precio).toHaveValue('6.000');
    await usuario.clear(precio);
    await usuario.type(precio, '6500');
    await usuario.click(guardar());
    expect(await screen.findByText('1 cambio sin publicar')).toBeInTheDocument();
    const [esencial, ...otros] = OFERTA.planes;
    expect(api.borrador.planes).toEqual([{ ...esencial, precioHabitacion: '6500.00' }, ...otros]);
    expect(api.publicada?.planes).toEqual(OFERTA.planes);
  });

  it('un módulo arrastra lo que necesita y avisa que está en camino', async () => {
    const { manejadores } = conConsola();
    renderizarApp(ESENCIAL, manejadores);
    const usuario = userEvent.setup();
    await campo('Nombre');
    await usuario.click(casilla(/^Lavandería/));
    expect(
      screen.getByText('Lavandería necesita Servicios configurables: también quedó marcado.'),
    ).toBeInTheDocument();
    expect(casilla(/^Servicios configurables/)).toBeChecked();
    expect(screen.getByText(/no podrán elegirlo hasta que estén listos/)).toBeInTheDocument();
    expect(screen.getByText(/así no podrás publicar/)).toBeInTheDocument();
    await usuario.click(casilla(/^Servicios configurables/));
    expect(screen.getByText(/no funciona Lavandería: también se quitó/)).toBeInTheDocument();
    expect(casilla(/^Lavandería/)).not.toBeChecked();
  });

  it('quitar un plan pide confirmar', async () => {
    const { manejadores, api } = conConsola();
    renderizarApp(`${LISTA}/${PLANES.conFactura}`, manejadores);
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole('button', { name: 'Quitar plan' }));
    const dialogo = within(screen.getByRole('dialog'));
    await usuario.click(dialogo.getByRole('button', { name: 'Quitar plan' }));
    expect(await screen.findByText('Quitaste Con factura del borrador')).toBeInTheDocument();
    expect(api.borrador.planes.map((p) => p.nombre)).toEqual(['Esencial', 'Vende en línea']);
  });

  it('un plan que ya no está lo dice, y salir con cambios pregunta', async () => {
    const { manejadores } = conConsola();
    renderizarApp(`${LISTA}/99999999-9999-4999-8999-999999999999`, manejadores);
    expect(await screen.findByText('Ese plan ya no está en el borrador')).toBeInTheDocument();
    const usuario = userEvent.setup();
    await usuario.click(screen.getByRole('link', { name: 'Planes y precios' }));
    await usuario.click(await screen.findByRole('link', { name: 'Editar Esencial' }));
    await usuario.type(await campo('Frase'), ' y más');
    const preguntar = vi.spyOn(window, 'confirm').mockReturnValue(false);
    await usuario.click(screen.getByRole('link', { name: 'Planes y precios' }));
    await waitFor(() => {
      expect(preguntar).toHaveBeenCalledOnce();
    });
    expect(await campo('Frase')).toHaveValue('Frase de Esencial y más');
  });

  it('sin internet no pierde lo escrito', async () => {
    renderizarApp(ESENCIAL, {
      ...conConsola().manejadores,
      [GUARDAR]: () => fallo({ tipo: 'red' as const, causa: new Error('sin red') }),
    });
    const usuario = userEvent.setup();
    const frase = await campo('Frase');
    await usuario.clear(frase);
    await usuario.type(frase, 'Nueva');
    await usuario.click(guardar());
    expect(await screen.findByRole('alert')).toHaveTextContent('No hay conexión');
    expect(frase).toHaveValue('Nueva');
  });
});

describe('Módulos aparte (#219)', () => {
  it('cambia un precio y vaciar otro deja de venderlo aparte', async () => {
    const { manejadores, api } = conConsola();
    renderizarApp(`${LISTA}/aparte`, manejadores);
    const usuario = userEvent.setup();
    const factura = await campo(/^Factura/);
    expect(factura).toHaveValue('39.000');
    await usuario.clear(factura);
    await usuario.type(factura, '45000');
    const motor = screen
      .getAllByRole('textbox')
      .find((c) => (c as HTMLInputElement).value === '49.000') as HTMLElement;
    await usuario.clear(motor);
    await usuario.click(guardar());
    expect(await screen.findByText('2 cambios sin publicar')).toBeInTheDocument();
    await waitFor(() => {
      expect(api.borrador.sueltos).toEqual([{ modulo: FACTURA, precio: '45000.00' }]);
    });
  });
});
