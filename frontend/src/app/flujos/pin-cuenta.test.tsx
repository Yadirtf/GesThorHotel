import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { describe, expect, it } from 'vitest';

import { exito } from '@gesthor/dominio';

import { CON_SESION, error, type Manejadores, renderizarApp } from './app-falsa';

const MI_PIN = 'GET /api/v1/cuenta/pin';

describe('Tu PIN en Tu cuenta (#66)', () => {
  const cuenta = (cambios: Manejadores): Manejadores => ({
    ...CON_SESION,
    'GET /api/v1/cuenta/segundo-factor': () => error(409, 'cuenta.sin_verificacion'),
    ...cambios,
  });

  it('lo crea con su contraseña; lo obvio ni se envía y lo que rechaza la API va en su campo', async () => {
    let activo = false;
    const { de } = renderizarApp(
      '/cuenta',
      cuenta({
        [MI_PIN]: () => exito({ activo, disponible: true }),
        'PUT /api/v1/cuenta/pin': (cuerpo) => {
          if ((cuerpo as { contrasena: string }).contrasena === 'otra')
            return error(403, 'pin.contrasena_invalida', 'La contraseña no coincide');
          activo = true;
          return exito(undefined);
        },
      }),
    );
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole('button', { name: 'Crear PIN' }));
    const dialogo = within(screen.getByRole('dialog', { name: 'Crear tu PIN' }));
    const [nuevo, repetido, contrasena] = [/PIN nuevo/, /Repite el PIN/, /Tu contraseña/].map((n) =>
      dialogo.getByLabelText(n),
    ) as [HTMLElement, HTMLElement, HTMLElement];
    const guardar = dialogo.getByRole('button', { name: 'Guardar PIN' });
    await waitFor(() => {
      expect(nuevo).toHaveFocus();
    });
    await usuario.type(nuevo, '123456');
    await usuario.type(repetido, '123456');
    await usuario.type(contrasena, 'otra');
    await usuario.click(guardar);
    expect(await dialogo.findByText(/Es muy fácil de adivinar/)).toBeInTheDocument();
    expect(de('PUT /api/v1/cuenta/pin')).toHaveLength(0);
    await usuario.clear(nuevo);
    await usuario.type(nuevo, '482915');
    expect(dialogo.queryByText(/Es muy fácil de adivinar/)).toBeNull();
    await usuario.clear(repetido);
    await usuario.type(repetido, '482915');
    await usuario.click(guardar);
    expect(await dialogo.findByText('La contraseña no coincide')).toBeInTheDocument();
    await waitFor(() => {
      expect(contrasena).toHaveFocus();
    });
    await usuario.clear(contrasena);
    await usuario.type(contrasena, 'una frase segura');
    await usuario.click(guardar);
    expect(await screen.findByText('Tu PIN quedó guardado')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Cambiar PIN' })).toBeInTheDocument();
    expect(de('PUT /api/v1/cuenta/pin')[1]?.cuerpo).toEqual({
      pin: '482915',
      contrasena: 'una frase segura',
    });
    expect((await axe.run(document.body)).violations).toEqual([]);
  });

  it('lo quita tras confirmar', async () => {
    let activo = true;
    renderizarApp(
      '/cuenta',
      cuenta({
        [MI_PIN]: () => exito({ activo, disponible: true }),
        'DELETE /api/v1/cuenta/pin': () => {
          activo = false;
          return exito(undefined);
        },
      }),
    );
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole('button', { name: 'Quitar PIN' }));
    const dialogo = within(screen.getByRole('dialog', { name: '¿Quitar tu PIN?' }));
    await usuario.click(dialogo.getByRole('button', { name: 'Quitar PIN' }));
    expect(await screen.findByText('Ya no tienes PIN')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Crear PIN' })).toBeInTheDocument();
  });

  it('a quien entra con código no se le ofrece', async () => {
    const { de } = renderizarApp(
      '/cuenta',
      cuenta({ [MI_PIN]: () => exito({ activo: false, disponible: false }) }),
    );
    await screen.findByText('No la usas');
    await waitFor(() => {
      expect(de(MI_PIN)).toHaveLength(1);
    });
    expect(screen.queryByRole('heading', { name: 'Tu PIN' })).toBeNull();
  });
});
