import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { describe, expect, it } from 'vitest';

import { CON_SESION, error, renderizarApp, SIN_SESION } from './app-falsa';
import { conConsola } from './datos-consola';
import { OFERTA } from './datos-oferta';

const LISTA = '/consola/planes';
const SIN_CONTRASTE = { rules: { 'color-contrast': { enabled: false } } };
const accesible = async () => {
  expect((await axe.run(document.body, SIN_CONTRASTE)).violations).toEqual([]);
};
const nombres = () =>
  within(screen.getByRole('list', { name: /^Planes, en el orden/ }))
    .getAllByRole('link', { name: /^Editar / })
    .map((a) => a.getAttribute('aria-label')?.replace('Editar ', ''));
describe('Quién entra a la consola (#219)', () => {
  it('para una cuenta de hotel la página no existe, no se pide nada y no hay enlace', async () => {
    const { llamadas } = renderizarApp(LISTA, CON_SESION);
    expect(await screen.findByRole('heading', { level: 1 })).not.toHaveTextContent('Planes');
    expect(llamadas.some((l) => l.clave.includes('consola'))).toBe(false);
    expect(screen.queryByRole('link', { name: 'Consola' })).not.toBeInTheDocument();
  });

  it('sin sesión lleva a entrar', async () => {
    const { enrutador } = renderizarApp(LISTA, SIN_SESION);
    await waitFor(() => {
      expect(enrutador.state.location.pathname).toBe('/entrar');
    });
  });

  it('si la API ya no lo reconoce, lo dice', async () => {
    renderizarApp(LISTA, {
      ...conConsola().manejadores,
      'GET /api/v1/consola/oferta': () => error(403, 'consola.solo_operador'),
    });
    expect(await screen.findByRole('alert')).toHaveTextContent('ya no administra GesThorHotel');
  });
});

describe('Planes y precios (#219)', () => {
  it('muestra los planes, qué está en camino y que todo está publicado', async () => {
    renderizarApp(LISTA, conConsola().manejadores);
    expect(await screen.findByText('Todo está publicado')).toBeInTheDocument();
    expect(nombres()).toEqual(['Esencial', 'Con factura', 'Vende en línea']);
    expect(screen.getAllByText('En camino')).toHaveLength(2);
    expect(screen.getByRole('link', { name: 'Consola' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Revisar y publicar' })).not.toBeInTheDocument();
    await accesible();
  });

  it('cambia el orden sin perder el foco y cuenta el cambio sin publicar', async () => {
    renderizarApp(LISTA, conConsola().manejadores);
    const usuario = userEvent.setup();
    const subir = await screen.findByRole('button', { name: 'Subir Con factura' });
    await usuario.click(subir);
    await waitFor(() => {
      expect(nombres()).toEqual(['Con factura', 'Esencial', 'Vende en línea']);
    });
    expect(screen.getByText('Con factura quedó en el lugar 1')).toBeInTheDocument();
    expect(await screen.findByText('1 cambio sin publicar')).toBeInTheDocument();
    const enElBorde = screen.getByRole('button', { name: 'Subir Con factura' });
    expect(enElBorde).toHaveFocus();
    expect(enElBorde).toHaveAttribute('aria-disabled', 'true');
  });

  it('sin planes invita a crear uno; con seis no deja crear más', async () => {
    const vacio = conConsola({ publicada: null, borrador: { planes: [], sueltos: [] } });
    renderizarApp(LISTA, vacio.manejadores);
    expect(await screen.findByRole('heading', { name: 'No hay planes' })).toBeInTheDocument();
    expect(screen.getByText('Sin publicar: nadie ve precios todavía')).toBeInTheDocument();
    expect(screen.getByText('Hoy ninguno se vende aparte.')).toBeInTheDocument();
  });

  it('con seis planes no ofrece crear otro', async () => {
    const [uno] = OFERTA.planes;
    const planes = Array.from({ length: 6 }, (_, i) => ({
      ...uno,
      planId: `11111111-1111-4111-8111-11111111111${i}`,
      nombre: `Plan ${i}`,
      recomendado: i === 0,
    })) as typeof OFERTA.planes;
    renderizarApp(LISTA, conConsola({ borrador: { planes, sueltos: [] } }).manejadores);
    expect(await screen.findByText(/Ya tienes 6 planes, el máximo/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Crear un plan' })).not.toBeInTheDocument();
  });
});
