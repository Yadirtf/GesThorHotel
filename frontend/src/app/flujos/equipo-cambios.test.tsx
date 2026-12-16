import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { exito } from '@gesthor/dominio';

import { CON_SESION, error, renderizarApp } from './app-falsa';
import { accesoDueno, enlace, equipo, LUIS, MARTA, SEDE_A } from './datos-equipo';

const API = {
  ...CON_SESION,
  'GET /api/v1/mi-acceso': () => exito(accesoDueno),
  'GET /api/v1/equipo': () => exito(equipo),
  'GET /api/v1/equipo/invitaciones': () => exito({ invitaciones: [] }),
  'PUT /api/v1/equipo/{miembroId}/roles': (cuerpo: unknown) => exito(cuerpo),
  'POST /api/v1/equipo/{miembroId}/desactivar': () => exito(undefined),
  'POST /api/v1/equipo/{miembroId}/reactivar': () =>
    error(422, 'equipo.ultimo_dueno', 'Debe quedar un dueño'),
  'POST /api/v1/equipo/invitaciones': () => exito(enlace),
};

describe('Ficha de una persona', () => {
  it('cambia su rol: Guardar solo se activa si algo cambió y manda el conjunto', async () => {
    const { de } = renderizarApp(`/equipo/${LUIS}`, API);
    const usuario = userEvent.setup();
    expect(await screen.findByRole('heading', { name: /Luis Pérez/ })).toBeInTheDocument();
    const guardar = screen.getByRole('button', { name: 'Guardar cambios' });
    expect(guardar).toBeDisabled();
    await usuario.selectOptions(screen.getByRole('combobox', { name: 'Centro' }), 'mantenimiento');
    expect(screen.getByText('Daños y arreglos de las habitaciones')).toBeInTheDocument();
    await usuario.click(guardar);
    expect(await screen.findByText('Cambios guardados')).toBeInTheDocument();
    expect(de('PUT /api/v1/equipo/{miembroId}/roles')[0]).toMatchObject({
      cuerpo: { roles: [{ sedeId: SEDE_A, rol: 'mantenimiento' }] },
      parametros: { miembroId: LUIS },
    });
  });

  it('quitarle todo advierte, y dar de baja pide confirmación', async () => {
    const { de } = renderizarApp(`/equipo/${LUIS}`, API);
    const usuario = userEvent.setup();
    await usuario.selectOptions(await screen.findByRole('combobox', { name: 'Centro' }), '');
    expect(screen.getByText('No podrá entrar a ninguna de tus sedes')).toBeInTheDocument();
    await usuario.click(screen.getByRole('button', { name: 'Dar de baja' }));
    const dialogo = screen.getByRole('dialog', { name: '¿Dar de baja a Luis Pérez?' });
    await usuario.click(within(dialogo).getByRole('button', { name: 'Dar de baja' }));
    await waitFor(() => {
      expect(de('POST /api/v1/equipo/{miembroId}/desactivar')).toHaveLength(1);
    });
  });

  it('si la API rechaza reactivar, muestra su mensaje', async () => {
    renderizarApp(`/equipo/${MARTA}`, API);
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole('button', { name: 'Reactivar' }));
    const dialogo = screen.getByRole('dialog', { name: '¿Reactivar a Marta Ruiz?' });
    await usuario.click(within(dialogo).getByRole('button', { name: 'Reactivar' }));
    expect(await screen.findByText('Debe quedar un dueño')).toBeInTheDocument();
  });

  it('a alguien que no existe o que no puedes gestionar no le ofrece nada', async () => {
    renderizarApp('/equipo/eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', API);
    expect(
      await screen.findByRole('heading', { name: 'Esa persona no está en tu equipo' }),
    ).toBeInTheDocument();
  });
});

describe('Invitar a alguien', () => {
  it('con una sede ya trae Recepción; pide el nombre y luego da el enlace', async () => {
    const { de } = renderizarApp('/equipo/invitar', API);
    const usuario = userEvent.setup();
    expect(await screen.findByRole('combobox', { name: 'Centro' })).toHaveValue('recepcion');
    await usuario.click(screen.getByRole('button', { name: 'Crear invitación' }));
    expect(screen.getByText('Escribe el nombre y apellido de la persona')).toBeInTheDocument();
    expect(de('POST /api/v1/equipo/invitaciones')).toHaveLength(0);
    await usuario.type(
      screen.getByRole('textbox', { name: /Nombre y apellido/ }),
      '  Rosa   Díaz ',
    );
    await usuario.click(screen.getByRole('button', { name: 'Crear invitación' }));
    expect(
      await screen.findByRole('heading', { name: 'Listo. Ahora envíale el enlace a Rosa Díaz' }),
    ).toBeInTheDocument();
    expect(de('POST /api/v1/equipo/invitaciones')[0]?.cuerpo).toEqual({
      nombre: 'Rosa Díaz',
      roles: [{ sedeId: SEDE_A, rol: 'recepcion' }],
    });
    expect(screen.getByText('rosa.centro')).toBeInTheDocument();
    await usuario.click(screen.getByRole('button', { name: 'Invitar a otra persona' }));
    expect(screen.getByRole('textbox', { name: /Nombre y apellido/ })).toHaveValue('');
  });

  it('sin rol en ninguna sede no se envía', async () => {
    renderizarApp('/equipo/invitar', API);
    const usuario = userEvent.setup();
    await usuario.selectOptions(await screen.findByRole('combobox', { name: 'Centro' }), '');
    await usuario.type(screen.getByRole('textbox', { name: /Nombre y apellido/ }), 'Rosa Díaz');
    await usuario.click(screen.getByRole('button', { name: 'Crear invitación' }));
    expect(screen.getByText('Elige el rol que tendrá en al menos una sede')).toBeInTheDocument();
  });
});
