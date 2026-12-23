import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { describe, expect, it, vi } from 'vitest';

import type * as Catalogo from '@gesthor/catalogo';
import { exito, fallo } from '@gesthor/dominio';

import { CON_SESION, error, type Manejadores, renderizarApp, SIN_SESION } from './app-falsa';
import { BASE, CON_OFERTA, EN_LINEA, FACTURA, FACTURACION, OFERTA } from './datos-oferta';

// El catálogo como quedará al entregar la factura: lo demás sigue en camino.
vi.mock('@gesthor/catalogo', async (importar) => {
  const real = await importar<typeof Catalogo>();
  const modulos = real.CATALOGO_VIGENTE.modulos.map((m) =>
    m.codigo === 'facturacion-electronica' ? { ...m, estado: 'disponible' as const } : m,
  );
  const CATALOGO_VIGENTE = {
    ...real.CATALOGO_VIGENTE,
    modulos,
    buscar: (codigo: string) => modulos.find((m) => m.codigo === codigo),
  };
  return { ...real, CATALOGO_VIGENTE };
});

const RUTA = '/arma-tu-plan';
const SIN_CONTRASTE = { rules: { 'color-contrast': { enabled: false } } };
const abrir = (busqueda = '', manejadores: Manejadores = SIN_SESION) =>
  renderizarApp(`${RUTA}${busqueda}`, { ...CON_OFERTA, ...manejadores });
const resumen = async () => within(await screen.findByRole('region', { name: 'Cuánto pagarías' }));
const mensaje = () => {
  const enlace = screen.getByRole('link', { name: 'Enviar este plan por WhatsApp' });
  return new URL(enlace.getAttribute('href') ?? '').searchParams.get('text');
};

describe('Armar el plan (#77)', () => {
  it('muestra el precio al escribir, con su desglose y el aviso de la DIAN', async () => {
    const { enrutador } = abrir();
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
    expect(plan.getByText(/Hoy no se cobra nada/)).toBeInTheDocument();
    expect(mensaje()).toBe(
      'Hola, armé este plan en GesThorHotel: Esencial. Sede 1: 20 habitaciones, con facturación electrónica. Total: $ 189.210 al mes, con IVA por confirmar.',
    );
    await waitFor(() => {
      expect(enrutador.state.location.search).toEqual({ con: BASE, plan: `20:${FACTURA}` });
    });
    expect(await screen.findByText('Total: $ 189.210 al mes.')).toBeInTheDocument();
    expect((await axe.run(document.body, SIN_CONTRASTE)).violations).toEqual([]);
  });

  it('ir a crear la cuenta y volver no pierde lo elegido', async () => {
    const { enrutador } = abrir();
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
    abrir(`?plan=20:${FACTURA}`);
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
    abrir();
    await userEvent.type(await screen.findByLabelText('Habitaciones'), '5001');
    expect(screen.getByText('Escribe un número entre 1 y 5.000.')).toBeInTheDocument();
    expect((await resumen()).queryByText('Total al mes')).not.toBeInTheDocument();
  });

  it('muchas sedes: el detalle se abre por sede y el mensaje las resume', async () => {
    abrir(`?plan=${Array.from({ length: 200 }, () => '10').join(',')}`);
    expect(await screen.findByText(/^Para más de 200 sedes/)).toBeInTheDocument();
    expect((await resumen()).getByText('Sede 200: $ 99.000')).toBeInTheDocument();
    expect(mensaje()).toContain('Son 200 sedes con 2.000 habitaciones en total.');
  });

  it('con la sesión abierta no ofrece crear otra cuenta', async () => {
    abrir('?plan=20', CON_SESION);
    expect((await resumen()).getByRole('link', { name: 'Ir a Inicio' })).toBeInTheDocument();
    expect(screen.queryByText('Crear mi cuenta gratis')).not.toBeInTheDocument();
  });

  it('cambiar de plan recalcula, no cobra dos veces lo que ya trae y queda en la dirección', async () => {
    const { enrutador } = abrir(`?plan=20:${FACTURA}`);
    const plan = await resumen();
    expect(screen.getByRole('radio', { name: /Esencial/ })).toBeChecked();
    await userEvent.click(screen.getByRole('radio', { name: /Con factura/ }));
    expect(screen.getByText(/Trae además: facturación electrónica/)).toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: 'Facturación electrónica' })).toBeNull();
    expect(plan.getByText('20 habitaciones × $ 7.000')).toBeInTheDocument();
    expect(plan.getByText('$ 166.600')).toBeInTheDocument();
    await waitFor(() => {
      expect(enrutador.state.location.search).toEqual({ con: FACTURACION, plan: '20' });
    });
  });

  it('un plan en camino se ve con su precio, pero no se puede elegir', async () => {
    abrir(`?con=${EN_LINEA}&plan=20`);
    const enLinea = await screen.findByRole('radio', { name: /Vende en línea.*En camino/ });
    expect(enLinea).toBeDisabled();
    expect(screen.getByText('$ 12.000 por habitación')).toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: 'Motor de reservas' })).toBeNull();
    expect(screen.getByText('El plan de ese enlace hoy no se puede elegir')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Esencial/ })).toBeChecked();
  });

  it('sin precios publicados lo dice y deja seguir', async () => {
    abrir('', { ...SIN_SESION, 'GET /api/v1/oferta': () => error(404, 'oferta.sin_publicar') });
    expect(await screen.findByText('Aún no publicamos los precios')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Crear mi cuenta gratis' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Habitaciones')).toBeNull();
    expect((await axe.run(document.body, SIN_CONTRASTE)).violations).toEqual([]);
  });

  it('si no carga, se reintenta sin salir', async () => {
    let conRed = false;
    abrir('?plan=20', {
      ...SIN_SESION,
      'GET /api/v1/oferta': () => (conRed ? exito(OFERTA) : fallo({ tipo: 'red' })),
    });
    expect(await screen.findByText('Revisa tu internet y vuelve a intentarlo.')).toBeVisible();
    conRed = true;
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect((await resumen()).getByText('$ 142.800')).toBeInTheDocument();
  });

  it('una oferta que esta versión no entiende no da un precio incompleto', async () => {
    const rara = { ...OFERTA, sueltos: [{ modulo: 'nuevo', precio: '1000.00' }] };
    abrir('?plan=20', { ...SIN_SESION, 'GET /api/v1/oferta': () => exito(rara) });
    expect(await screen.findByText('No pudimos cargar los precios')).toBeInTheDocument();
  });
});
