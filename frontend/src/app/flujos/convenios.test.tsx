import axe from 'axe-core';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { exito } from '@gesthor/dominio';

import { error, type Manejadores, renderizarApp } from './app-falsa';
import { conCompanias, VIAJES } from './datos-companias';
import { conTarifas, TARIFAS } from './datos-tarifas';

const CONVENIO = '/api/v1/convenios/{companiaId}';
const CORPORATIVO = {
  planId: '50000000-0000-4000-8000-000000000011',
  nombre: 'Corporativo',
  suplemento: null,
  descuento: 10,
  noReembolsable: false,
  convenio: true,
};
const PUBLICO = { ...CORPORATIVO, planId: 'p1', nombre: 'Con desayuno', convenio: false };
const FICHA = `/empresas/${VIAJES.companiaId}`;
/** La empresa y las tarifas de la sede, con una API que recuerda el convenio y los planes creados. */
function api(
  iniciales: readonly object[] = [CORPORATIVO, PUBLICO],
  permisos = ['companias.gestionar', 'tarifas.gestionar'],
): Manejadores {
  const planes = [...iniciales] as { planId: string }[];
  let puesto: object | null = null;
  return {
    ...conTarifas(),
    ...conCompanias([VIAJES], permisos),
    'GET /api/v1/tarifas': () => exito({ ...TARIFAS, planes }),
    'POST /api/v1/planes': (cuerpo) => {
      planes.push(cuerpo as { planId: string });
      return exito(cuerpo);
    },
    [`GET ${CONVENIO}`]: () => exito({ plan: puesto }),
    [`PUT ${CONVENIO}`]: (cuerpo) => {
      const { planId } = cuerpo as { planId: string | null };
      puesto = planes.find((p) => p.planId === planId) ?? null;
      return exito({ plan: puesto });
    },
  };
}
const enlace = (name: string) => screen.findByRole('link', { name });
const opcion = (name: RegExp) => screen.findByRole('radio', { name });
const tocar = async (name: string) => userEvent.click(await screen.findByRole('button', { name }));
const PONER = 'Poner una tarifa de convenio';
const GUARDAR = 'Guardar';
/** jsdom no calcula estilos: el contraste se prueba aparte. */
const SIN_CONTRASTE = { rules: { 'color-contrast': { enabled: false } } };

describe('La tarifa de convenio de una empresa (#92)', () => {
  it('se pone desde su ficha, solo entre las de convenio, y se quita', async () => {
    const { de } = renderizarApp(FICHA, api());
    expect(await screen.findByText('No tiene: se le cobra como a todos.')).toBeInTheDocument();
    await userEvent.click(await enlace(PONER));
    expect(await opcion(/^Sin convenio/)).toBeChecked();
    expect(screen.queryByRole('radio', { name: /Con desayuno/ })).not.toBeInTheDocument();
    expect(await screen.findByText('Viajes del Putumayo S.A.S.')).toBeInTheDocument();
    await userEvent.click(await opcion(/^Corporativo.*10\s% menos por noche/));
    expect((await axe.run(document.body, SIN_CONTRASTE)).violations).toEqual([]);
    await tocar(GUARDAR);
    expect(await screen.findByText('Guardaste su tarifa de convenio')).toBeInTheDocument();
    expect(await screen.findByText('Corporativo')).toBeInTheDocument();
    await userEvent.click(await enlace('Cambiar convenio'));
    expect(await opcion(/^Corporativo/)).toBeChecked();
    await userEvent.click(await opcion(/^Sin convenio/));
    await tocar(GUARDAR);
    expect(await screen.findByText('Le quitaste la tarifa de convenio')).toBeInTheDocument();
    expect(await screen.findByText('No tiene: se le cobra como a todos.')).toBeInTheDocument();
    expect(de(`PUT ${CONVENIO}`).map((p) => p.cuerpo)).toEqual([
      { planId: CORPORATIVO.planId },
      { planId: null },
    ]);
  });

  it('sin planes de convenio se crea uno y se vuelve con él elegido, a falta de guardar', async () => {
    const { de } = renderizarApp(`${FICHA}/convenio`, api([PUBLICO]));
    await userEvent.click(await enlace('Crear un plan de convenio'));
    expect(await opcion(/^Solo a empresas con convenio/)).toBeChecked();
    await userEvent.type(screen.getByLabelText('Nombre'), 'Agencias');
    await userEvent.type(screen.getByLabelText('Descuento sobre la noche, en %'), '15');
    await tocar('Crear plan');
    expect(await screen.findByText('Creaste Agencias')).toBeInTheDocument();
    expect(await opcion(/^Agencias/)).toBeChecked();
    expect(de('POST /api/v1/planes')[0]?.cuerpo).toMatchObject({ convenio: true });
    expect(de(`PUT ${CONVENIO}`)).toHaveLength(0);
    // Salir sin guardarlo lo perdería: se pregunta.
    const preguntar = vi.spyOn(window, 'confirm').mockReturnValue(false);
    await userEvent.click(await enlace('Volver a la empresa'));
    expect(preguntar).toHaveBeenCalledOnce();
  });

  it('desde el plan nuevo se vuelve al convenio de la empresa', async () => {
    renderizarApp(`${FICHA}/convenio`, api([PUBLICO]));
    await userEvent.click(await enlace('Crear un plan de convenio'));
    await userEvent.click(await enlace('Volver a su convenio'));
    expect(await screen.findByText('Aún no hay planes de convenio')).toBeInTheDocument();
  });

  it('con 20 de convenio lo dice antes de llenar nada', async () => {
    const llenos = Array.from({ length: 20 }, (_, i) => ({
      ...CORPORATIVO,
      planId: `50000000-0000-4000-8000-0000000001${String(i).padStart(2, '0')}`,
      nombre: `Convenio ${i}`,
    }));
    renderizarApp(`${FICHA}/convenio`, api(llenos));
    expect(await screen.findByText(/^Ya tienes 20 planes de convenio/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Crear un plan de convenio' })).toBeNull();
  });

  it('al crear uno para una empresa con los 20 llenos, el máximo se ve de entrada', async () => {
    const llenos = Array.from({ length: 20 }, (_, i) => ({ ...CORPORATIVO, planId: `c${i}` }));
    renderizarApp(`/tarifas/planes/nuevo?paraEmpresa=${VIAJES.companiaId}`, api(llenos));
    expect(await screen.findByText(/^Ya tienes 20 de estos/)).toBeInTheDocument();
    await userEvent.click(await opcion(/^A todos/));
    expect(screen.queryByText(/^Ya tienes 20 de estos/)).not.toBeInTheDocument();
  });

  it('quien no define precios no la ve en la ficha', async () => {
    const { de } = renderizarApp(FICHA, api([], ['companias.gestionar']));
    await screen.findByLabelText('Razón social');
    expect(screen.queryByText(/^Tarifa de convenio/)).not.toBeInTheDocument();
    expect(de(`GET ${CONVENIO}`)).toHaveLength(0);
  });

  it('si algo falla lo dice, sin mostrar que no tiene', async () => {
    let caida = true;
    const base = api();
    renderizarApp(FICHA, {
      ...base,
      [`GET ${CONVENIO}`]: () => (caida ? error(500) : exito({ plan: CORPORATIVO })),
      [`PUT ${CONVENIO}`]: () => error(409, 'convenio.plan_no_disponible'),
    });
    const tarjeta = await screen.findByRole('region', { name: 'Tarifa de convenio en Centro' });
    const reintentar = await within(tarjeta).findByRole('button', { name: 'Reintentar' });
    expect(screen.queryByText(/^No tiene/)).not.toBeInTheDocument();
    caida = false;
    await userEvent.click(reintentar);
    await userEvent.click(await enlace('Cambiar convenio'));
    await userEvent.click(await opcion(/^Sin convenio/));
    await tocar(GUARDAR);
    expect(await screen.findByText('No se pudo hacer ese cambio')).toBeInTheDocument();
  });

  it('en Tarifas se distingue, y archivarlo avisa que las empresas lo pierden', async () => {
    renderizarApp('/tarifas', api());
    const planes = await screen.findByRole('list', { name: 'Planes' });
    const [primero, segundo] = within(planes).getAllByRole('listitem');
    expect(primero).toHaveTextContent('Con desayuno');
    expect(segundo).toHaveTextContent('Solo para empresas con convenio');
    await userEvent.click(await enlace('Editar el plan Corporativo'));
    expect(
      await screen.findByText(/Las empresas que lo tienen quedan sin tarifa de convenio/),
    ).toBeInTheDocument();
  });
});
