import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { describe, expect, it, vi } from 'vitest';

import { CON_SESION, renderizarApp, SIN_SESION } from './app-falsa';

// Cerrado se prueba en armador-cerrado.test.tsx.
vi.mock('@/app/hoteles/armador', () => ({ ARMADOR_ABIERTO: true, RUTA_ARMADOR: '/arma-tu-plan' }));

const RUTA = '/arma-tu-plan';
const FACTURA = 'facturacion-electronica';
const SIN_CONTRASTE = { rules: { 'color-contrast': { enabled: false } } };
const resumen = async () => within(await screen.findByRole('region', { name: 'Tu plan' }));
const mensaje = () => {
  const enlace = screen.getByRole('link', { name: 'Enviar este plan por WhatsApp' });
  return new URL(enlace.getAttribute('href') ?? '').searchParams.get('text');
};

describe('Armar el plan (#77)', () => {
  it('muestra el precio al escribir, con su desglose y el aviso de la DIAN', async () => {
    const { enrutador } = renderizarApp(RUTA, SIN_SESION);
    const plan = await resumen();
    expect(plan.getByText('Escribe tus habitaciones y verás el total.')).toBeInTheDocument();
    expect(plan.getByRole('link', { name: 'Escríbenos por WhatsApp' })).toBeInTheDocument();
    expect(screen.getByText(/debe estar habilitado ante la DIAN/)).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Habitaciones'), '20');
    expect(plan.getByText('20 habitaciones × $ 6.000')).toBeInTheDocument();
    await userEvent.click(screen.getByLabelText('Facturación electrónica'));
    expect(plan.getByText('$ 159.000')).toBeInTheDocument();
    expect(plan.getByText('IVA 19 % (por confirmar)')).toBeInTheDocument();
    expect(plan.getByText('$ 189.210')).toBeInTheDocument();
    expect(plan.getByText(/^Precio de referencia\./)).toBeInTheDocument();
    expect(mensaje()).toBe(
      'Hola, armé este plan en GesThorHotel. Sede 1: 20 habitaciones, con facturación electrónica (en camino). Total de referencia: $ 189.210 al mes, con IVA por confirmar.',
    );
    await waitFor(() => {
      expect(enrutador.state.location.search).toEqual({ plan: `20:${FACTURA}` });
    });
    expect(await screen.findByText('Total: $ 189.210 al mes.')).toBeInTheDocument();
    expect((await axe.run(document.body, SIN_CONTRASTE)).violations).toEqual([]);
  });

  it('ir a crear la cuenta y volver no pierde lo elegido', async () => {
    const { enrutador } = renderizarApp(RUTA, SIN_SESION);
    await userEvent.type(await screen.findByLabelText('Habitaciones'), '17');
    await userEvent.click(await screen.findByRole('link', { name: 'Crear mi cuenta gratis' }));
    await waitFor(() => {
      expect(enrutador.state.location.pathname).toBe('/registro');
    });
    enrutador.history.back();
    expect(await screen.findByLabelText('Habitaciones')).toHaveValue('17');
    expect((await resumen()).getByText('$ 121.380')).toBeInTheDocument();
  });

  it('con varias sedes: se elige en cuáles, se quita una y se deshace', async () => {
    renderizarApp(`${RUTA}?plan=20:${FACTURA}`, SIN_SESION);
    await userEvent.click(await screen.findByRole('button', { name: 'Agregar otra sede' }));
    const segunda = screen.getByLabelText('Habitaciones de la sede 2');
    expect(segunda).toHaveFocus();
    const plan = await resumen();
    // En el resumen y en la barra del celular.
    expect(screen.getAllByText('Faltan las habitaciones de la sede 2.')).toHaveLength(2);
    await userEvent.type(segunda, '8');
    await userEvent.click(screen.getByLabelText('Sede 2'));
    expect(plan.getByText('8 habitaciones. Se aplica el mínimo por sede.')).toBeInTheDocument();
    expect(plan.getByText('$ 307.020')).toBeInTheDocument();
    expect((await axe.run(document.body, SIN_CONTRASTE)).violations).toEqual([]);
    await userEvent.click(screen.getByRole('button', { name: 'Quitar sede 2' }));
    expect(screen.getByRole('button', { name: 'Agregar otra sede' })).toHaveFocus();
    expect(plan.getByText('$ 189.210')).toBeInTheDocument();
    expect(screen.getByText('Quitaste la sede de 8 habitaciones.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Deshacer' }));
    expect(screen.getByLabelText('Habitaciones de la sede 2')).toHaveFocus();
    expect(plan.getByText('$ 307.020')).toBeInTheDocument();
  });

  it('dice el límite y no da precio con un número que no sirve', async () => {
    renderizarApp(RUTA, SIN_SESION);
    await userEvent.type(await screen.findByLabelText('Habitaciones'), '5001');
    expect(screen.getByText('Escribe un número entre 1 y 5.000.')).toBeInTheDocument();
    expect((await resumen()).queryByText('Total al mes')).not.toBeInTheDocument();
  });

  it('muchas sedes: el detalle se abre por sede y el mensaje las resume', async () => {
    renderizarApp(`${RUTA}?plan=${Array.from({ length: 200 }, () => '10').join(',')}`, SIN_SESION);
    expect(await screen.findByText(/^Para más de 200 sedes/)).toBeInTheDocument();
    expect((await resumen()).getByText('Sede 200: $ 99.000')).toBeInTheDocument();
    expect(mensaje()).toContain('Son 200 sedes con 2.000 habitaciones en total.');
  });

  it('con la sesión abierta no ofrece crear otra cuenta', async () => {
    renderizarApp(`${RUTA}?plan=20`, CON_SESION);
    expect((await resumen()).getByRole('link', { name: 'Ir a Inicio' })).toBeInTheDocument();
    expect(screen.queryByText('Crear mi cuenta gratis')).not.toBeInTheDocument();
  });
});
