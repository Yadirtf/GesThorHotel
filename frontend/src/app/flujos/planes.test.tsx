import axe from 'axe-core';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { exito } from '@gesthor/dominio';

import { error, renderizarApp } from './app-falsa';
import { conTarifas, TARIFAS } from './datos-tarifas';

const PLAN = '/api/v1/planes/{planId}';
const CREAR = 'POST /api/v1/planes';
const ARCHIVAR = `POST ${PLAN}/archivar` as const;
const DESAYUNO = '50000000-0000-4000-8000-000000000001';
const desayuno = {
  planId: DESAYUNO,
  nombre: 'Con desayuno',
  suplemento: '20000.00' as string | null,
  descuento: null as number | null,
  noReembolsable: false,
  convenio: false,
};
const conPlanes = (...planes: object[]) => conTarifas({ ...TARIFAS, planes });
const suma = () => screen.findByLabelText('Suma por persona y noche');
const descuento = () => screen.getByLabelText('Descuento sobre la noche, en %');
const boton = (name: string) => screen.getByRole('button', { name });

/** jsdom no calcula estilos: el contraste se prueba aparte. */
const SIN_CONTRASTE = { rules: { 'color-contrast': { enabled: false } } };

describe('Planes de precio (#79)', () => {
  it('sin planes explica para qué sirven; con ellos dice la regla de cada uno', async () => {
    renderizarApp('/tarifas', conPlanes());
    expect(await screen.findByText('Aún no hay planes')).toBeInTheDocument();
    cleanup();
    renderizarApp(
      '/tarifas',
      conPlanes(desayuno, {
        ...desayuno,
        planId: '50000000-0000-4000-8000-000000000002',
        nombre: 'Económico',
        descuento: 10,
        noReembolsable: true,
      }),
    );
    const lista = await screen.findByRole('list', { name: 'Planes' });
    expect(within(lista).getByText(/^\$\s20\.000 más por persona y noche$/)).toBeInTheDocument();
    expect(
      within(lista).getByText(/^10\s% menos por noche · \$\s20\.000 más por persona y noche$/),
    ).toBeInTheDocument();
    expect(within(lista).getByText(/^No reembolsable: quien cancela paga/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Editar el plan Con desayuno' })).toHaveAttribute(
      'href',
      `/tarifas/planes/${DESAYUNO}`,
    );
  });

  it('llenos los de todos y los de convenio no deja crear otro, ni entrando por la dirección', async () => {
    const treinta = Array.from({ length: 30 }, (_, i) => ({
      ...desayuno,
      planId: `50000000-0000-4000-8000-0000000000${10 + i}`,
      nombre: `Plan ${i}`,
      convenio: i >= 10,
    }));
    renderizarApp('/tarifas', conPlanes(...treinta));
    expect(
      await screen.findByText(/^Ya tienes 10 planes para todos, el máximo\./),
    ).toBeInTheDocument();
    expect(screen.getByText(/^Ya tienes 20 planes de convenio, el máximo\./)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Crear un plan' })).not.toBeInTheDocument();
    cleanup();
    renderizarApp('/tarifas/planes/nuevo', conPlanes(...treinta));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Ya tienes 30 planes, el máximo' }),
    ).toBeInTheDocument();
  });

  it('marca lo que falta, enseña la cuenta de una noche y lo crea', async () => {
    const { de } = renderizarApp('/tarifas/planes/nuevo', {
      ...conPlanes(desayuno),
      [CREAR]: (cuerpo) => exito(cuerpo),
    });
    await suma();
    await userEvent.click(boton('Crear plan'));
    expect(screen.getByText('Escribe el nombre, por ejemplo Con desayuno.')).toBeInTheDocument();
    expect(screen.getByText('Escribe cuánto suma o cuánto descuenta.')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Nombre'), 'con  desayuno');
    await userEvent.type(await suma(), '20');
    await userEvent.type(descuento(), '60');
    expect(
      screen.getByText('Con los valores completos, aquí verás un ejemplo.'),
    ).toBeInTheDocument();
    await userEvent.click(boton('Crear plan'));
    expect(screen.getByText('Ya tienes un plan con ese nombre.')).toBeInTheDocument();
    expect(screen.getByText('Escribe un número entre 1 y 50.')).toBeInTheDocument();
    expect(screen.getByText(/^Escribe el valor completo, con los miles/)).toBeInTheDocument();
    expect(de(CREAR)).toHaveLength(0);
    await userEvent.clear(screen.getByLabelText('Nombre'));
    await userEvent.type(screen.getByLabelText('Nombre'), 'Económico');
    await userEvent.type(await suma(), '000');
    await userEvent.clear(descuento());
    await userEvent.type(descuento(), '10');
    // Hoy rige Fin de año: 180.000 − 18.000 + 2 × 20.000.
    const cuenta = screen.getByRole('list', { name: /^Así se cobra: Matrimonial, 2 personas/ });
    expect(cuenta).toHaveTextContent(/Precio de esta noche\$\s180\.000/);
    expect(cuenta).toHaveTextContent(/Descuento del 10\s%−\s\$\s18\.000/);
    expect(cuenta).toHaveTextContent(/2 personas × \$\s20\.000\+\s\$\s40\.000/);
    expect(cuenta).toHaveTextContent(/Total de la noche\$\s202\.000/);
    // El nombre no puede decir lo contrario de la condición.
    await userEvent.type(screen.getByLabelText('Nombre'), ' no reembolsable');
    await userEvent.click(boton('Crear plan'));
    expect(screen.getByText(/^El nombre dice «No reembolsable»/)).toBeInTheDocument();
    expect(de(CREAR)).toHaveLength(0);
    await userEvent.click(screen.getByRole('radio', { name: 'No reembolsable' }));
    expect(screen.queryByText(/^El nombre dice/)).not.toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText('Nombre'));
    await userEvent.type(screen.getByLabelText('Nombre'), 'Económico');
    expect(screen.getByText(/es lo máximo que permite la ley/)).toBeInTheDocument();
    const { violations } = await axe.run(document.body, SIN_CONTRASTE);
    expect(violations).toEqual([]);
    await userEvent.click(boton('Crear plan'));
    expect(await screen.findByText('Creaste el plan Económico')).toBeInTheDocument();
    expect(de(CREAR)[0]?.cuerpo).toEqual({
      planId: expect.any(String) as string,
      nombre: 'Económico',
      suplemento: '20000.00',
      descuento: 10,
      noReembolsable: true,
      convenio: false,
    });
  });

  it('al editar solo cambia el precio; «0» lo quita', async () => {
    const { de } = renderizarApp(`/tarifas/planes/${DESAYUNO}`, {
      ...conPlanes(desayuno),
      [`PATCH ${PLAN}`]: () => exito({ ...desayuno, suplemento: null, descuento: 5 }),
    });
    expect(await suma()).toHaveValue('20.000');
    expect(screen.queryByLabelText('Nombre')).not.toBeInTheDocument();
    await userEvent.clear(await suma());
    await userEvent.type(await suma(), '0');
    await userEvent.click(boton('Guardar cambios'));
    expect(screen.getByText('Escribe cuánto suma o cuánto descuenta.')).toBeInTheDocument();
    await userEvent.type(descuento(), '5');
    await userEvent.click(boton('Guardar cambios'));
    expect(await screen.findByText('Guardaste el plan Con desayuno')).toBeInTheDocument();
    expect(de(`PATCH ${PLAN}`)[0]?.cuerpo).toEqual({ suplemento: null, descuento: 5 });
  });

  it('se archiva tras confirmar, y dice si alguien se adelantó', async () => {
    const { de } = renderizarApp(`/tarifas/planes/${DESAYUNO}`, {
      ...conPlanes(desayuno),
      [ARCHIVAR]: () => exito(undefined),
    });
    const archivar = async () => {
      await userEvent.click(await screen.findByRole('button', { name: 'Archivar plan' }));
      const dialogo = await screen.findByRole('dialog');
      expect(within(dialogo).getByText('¿Archivar el plan Con desayuno?')).toBeInTheDocument();
      await userEvent.click(within(dialogo).getByRole('button', { name: 'Archivar plan' }));
    };
    await archivar();
    expect(await screen.findByText('Archivaste el plan Con desayuno')).toBeInTheDocument();
    expect(de(ARCHIVAR)).toHaveLength(1);
    cleanup();
    renderizarApp(`/tarifas/planes/${DESAYUNO}`, {
      ...conPlanes(desayuno),
      [ARCHIVAR]: () => error(404, 'plan.no_encontrado'),
    });
    await archivar();
    expect(await screen.findByText('Ese plan ya no está activo')).toBeInTheDocument();
  });

  it('uno que no está activo no se puede editar', async () => {
    renderizarApp(`/tarifas/planes/${DESAYUNO}`, conPlanes());
    await waitFor(() => {
      expect(screen.getByText('Ese plan no está activo en esta sede')).toBeInTheDocument();
    });
  });
});
