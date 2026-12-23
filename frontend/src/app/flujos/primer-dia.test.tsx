import axe from 'axe-core';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { exito, fallo } from '@gesthor/dominio';

import { PERFIL, renderizarApp } from './app-falsa';
import { ANA, equipo, SEDE_A } from './datos-equipo';
import { EQUIPO, hotel, INVENTARIO, OPERA, OPERANDO, SEDES, TARIFAS } from './datos-primer-dia';
import { SIN_TARIFAS } from './datos-tarifas';

/** jsdom no calcula estilos: el contraste se prueba aparte. */
const SIN_CONTRASTE = { rules: { 'color-contrast': { enabled: false } } };
const tarjeta = () => screen.findByRole('region', { name: 'Prepara Centro' });
const atajos = () => screen.findByRole('heading', { name: '¿Qué vas a hacer en Centro?' });
const guardada = () => globalThis.localStorage.getItem(`gesthor.primer-dia.${ANA}.${SEDE_A}`);

describe('Prepara tu hotel (#91)', () => {
  it('recién registrado: un paso hecho, uno que toca y los demás en espera', async () => {
    renderizarApp('/', hotel());
    expect(await screen.findByText('1 de 4 pasos listos')).toBeInTheDocument();
    const t = within(await tarjeta());
    expect(t.getByText('Villagarzón')).toBeInTheDocument();
    expect(t.getByRole('link', { name: 'Crear mis habitaciones' })).toHaveAttribute(
      'href',
      '/habitaciones',
    );
    expect(t.getByText('Después de las habitaciones')).toBeInTheDocument();
    expect(t.queryByRole('link', { name: 'Poner mis precios' })).not.toBeInTheDocument();
    expect(t.getByRole('link', { name: 'Invitar a mi equipo' })).toBeInTheDocument();
    const { violations } = await axe.run(document.body, SIN_CONTRASTE);
    expect(violations).toEqual([]);
  });

  it('se deja para después y se retoma donde iba', async () => {
    renderizarApp('/', hotel());
    await userEvent.click(await screen.findByRole('button', { name: 'Lo termino después' }));
    expect(screen.getByText('Te faltan 2 pasos para recibir reservas')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Prepara Centro' })).not.toBeInTheDocument();
    expect(guardada()).toBe('pausado');
    await userEvent.click(screen.getByRole('button', { name: 'Seguir' }));
    expect(await tarjeta()).toBeInTheDocument();
    expect(guardada()).toBeNull();
  });

  it('con lo necesario, el equipo se puede dejar y no vuelve a preguntar', async () => {
    const { de, enrutador } = renderizarApp('/', hotel(OPERANDO));
    expect(await screen.findByText(/^Ya puedes recibir reservas/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'No necesito equipo' }));
    expect(screen.queryByRole('region', { name: 'Prepara Centro' })).not.toBeInTheDocument();
    expect(guardada()).toBe('listo');
    const antes = de(SEDES).length;
    await enrutador.navigate({ to: '/cuenta' });
    await enrutador.navigate({ to: '/' });
    await atajos();
    expect(de(SEDES)).toHaveLength(antes);
  });

  it('un hotel que ya opera con equipo no la ve', async () => {
    renderizarApp('/', hotel({ ...OPERANDO, [EQUIPO]: () => exito(equipo) }));
    await waitFor(() => {
      expect(guardada()).toBe('listo');
    });
    expect(screen.queryByText('Prepara Centro')).not.toBeInTheDocument();
  });

  it('el administrador ve solo lo suyo, sin pedir lo del dueño', async () => {
    const { de } = renderizarApp('/', hotel({}, OPERA));
    expect(await screen.findByText('0 de 2 pasos listos')).toBeInTheDocument();
    expect(de(SEDES)).toHaveLength(0);
    expect(de(EQUIPO)).toHaveLength(0);
  });

  it.each([
    ['recepción', hotel({}, ['reservas.gestionar'])],
    ['con PIN', hotel({ 'GET /api/v1/sesion/yo': () => exito({ ...PERFIL, conPin: true }) })],
  ])('%s no la ve ni consulta nada', async (_quien, manejadores) => {
    const { de } = renderizarApp('/', manejadores);
    await atajos();
    expect(screen.queryByText('Prepara Centro')).not.toBeInTheDocument();
    expect(de(INVENTARIO)).toHaveLength(0);
  });

  it('si algo no se pudo leer no inventa pendientes: lo dice y se reintenta', async () => {
    let hayRed = false;
    renderizarApp(
      '/',
      hotel({ [TARIFAS]: () => (hayRed ? exito(SIN_TARIFAS) : fallo({ tipo: 'red' })) }),
    );
    expect(await screen.findByText('No pudimos revisar qué te falta')).toBeInTheDocument();
    expect(screen.queryByText(/pasos listos/)).not.toBeInTheDocument();
    expect(await atajos()).toBeInTheDocument();
    hayRed = true;
    await userEvent.click(within(await tarjeta()).getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('1 de 4 pasos listos')).toBeInTheDocument();
  });
});
