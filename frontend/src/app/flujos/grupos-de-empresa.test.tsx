import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { exito } from '@gesthor/dominio';

import { error, renderizarApp } from './app-falsa';
import { AGREGAR, APARTAR, G, GRUPO, loteDe, PLAZO } from './datos-grupos';
import { conEmpresas } from './datos-grupos-empresa';
import { DOBLE } from './datos-reservas';
import { dia } from './datos-calendario';

import { andinos, DE_ANDINOS, dosDobles, NUEVO, suyo, tocar } from './apoyo-grupos-empresa';

/** Lo que se hace con un grupo que ya es de una empresa, y apartar para una (#246). */
describe('Un grupo que ya es de una empresa', () => {
  it('agregar no pregunta quién responde y cobra con su convenio', async () => {
    const { de } = renderizarApp(
      `/reservas/grupos/${G}/agregar`,
      conEmpresas({ [GRUPO]: () => exito(suyo()) }),
    );
    await tocar('Agregar: Habitaciones, Doble');
    expect(await screen.findByRole('radio', { name: /^Corporativo/ })).toBeChecked();
    expect(screen.queryByText('¿Quién responde por el grupo?')).not.toBeInTheDocument();
    await screen.findAllByText(/\$\s162\.000/);
    await tocar('Agregar al grupo');
    await waitFor(() => {
      expect(de(AGREGAR)[0]?.cuerpo).toMatchObject({ planId: 'corporativo' });
    });
    expect(de(AGREGAR)[0]?.cuerpo).not.toHaveProperty('companiaId');
  });

  it('archivada, lo dice en el grupo y al alargar lo apartado', async () => {
    renderizarApp(
      `/reservas/grupos/${G}`,
      conEmpresas({
        [GRUPO]: () => exito({ ...suyo(true, 0), apartadas: [loteDe()] }),
        [PLAZO]: () => error(409, 'grupo.compania_archivada'),
      }),
    );
    expect(
      await screen.findByText('La empresa de este grupo ya no está activa'),
    ).toBeInTheDocument();
    // Lo que la API va a rechazar no se ofrece.
    for (const nombre of [/^Agregar hab/, /^Apartar/, /^Confirmar/]) {
      expect(screen.queryByRole('link', { name: nombre })).not.toBeInTheDocument();
    }
    expect(screen.getByRole('button', { name: /^Liberar ya/ })).toBeInTheDocument();
    await tocar(/^Cambiar hasta cuándo/);
    const dialogo = await screen.findByRole('dialog');
    const campo = within(dialogo).getByLabelText('Apartadas hasta');
    await userEvent.clear(campo);
    await userEvent.type(campo, dia(9));
    await userEvent.click(within(dialogo).getByRole('button', { name: /^Cambiar|^Guardar/ }));
    expect(await within(dialogo).findByText(/La fecha no cambió$/)).toBeInTheDocument();
  });
});

describe('Apartar para una empresa', () => {
  it('se lleva la empresa elegida al reservar y la manda', async () => {
    const { de } = renderizarApp(NUEVO, conEmpresas({ [APARTAR]: () => exito(suyo()) }));
    await dosDobles();
    await andinos();
    await userEvent.click(await screen.findByRole('link', { name: /[Aa]partar/ }));
    expect(await screen.findByRole('radio', { name: 'Una empresa o agencia' })).toBeChecked();
    expect(screen.getByText('Transportes Andinos')).toBeInTheDocument();
    await waitFor(async () => {
      await tocar('Apartar');
      expect(de(APARTAR)).toHaveLength(1);
    });
    expect(de(APARTAR)[0]?.cuerpo).toMatchObject({
      ...DE_ANDINOS,
      habitaciones: [{ tipoId: DOBLE, cuantas: 2 }],
    });
  });
});
