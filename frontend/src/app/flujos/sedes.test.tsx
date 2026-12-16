import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { exito } from '@gesthor/dominio';

import { CON_SESION, error, renderizarApp } from './app-falsa';
import { ANA, SEDE_A, SEDE_B } from './datos-equipo';

const duenoConSedes = {
  miembroId: ANA,
  esDueno: true,
  sedes: [
    {
      sedeId: SEDE_A,
      nombre: 'Centro',
      rol: 'dueno',
      permisos: ['equipo.ver', 'equipo.gestionar', 'sedes.gestionar'],
    },
  ],
};
const centro = {
  sedeId: SEDE_A,
  nombre: 'Centro',
  municipio: { codigo: '47001', nombre: 'Santa Marta, Magdalena' },
  rnt: '12345',
  estado: 'activa',
};
const playa = { sedeId: SEDE_B, nombre: 'Playa', municipio: null, rnt: null, estado: 'activa' };

const API = {
  ...CON_SESION,
  'GET /api/v1/mi-acceso': () => exito(duenoConSedes),
  'GET /api/v1/sedes': () => exito({ sedes: [centro, playa] }),
  'POST /api/v1/sedes': (cuerpo: unknown) =>
    exito({
      ...(cuerpo as object),
      municipio: { codigo: '05001', nombre: 'Medellín, Antioquia' },
      estado: 'activa',
    }),
  'PATCH /api/v1/sedes/{sedeId}': (cuerpo: unknown) =>
    exito({
      ...playa,
      ...(cuerpo as object),
      municipio: { codigo: '05001', nombre: 'Medellín, Antioquia' },
    }),
  'POST /api/v1/sedes/{sedeId}/desactivar': () => exito(undefined),
};

describe('Tus sedes', () => {
  it('lista las sedes con lo que les falta y lleva a su ficha', async () => {
    renderizarApp('/sedes', API);
    const lista = await screen.findByRole('list', { name: 'Sedes del hotel' });
    expect(within(lista).getByText('Aquí trabajas')).toBeInTheDocument();
    expect(within(lista).getByText('Falta el municipio')).toBeInTheDocument();
    expect(within(lista).getByText('RNT: aún no registrado')).toBeInTheDocument();
    expect(within(lista).getByRole('link', { name: 'Completar datos de Playa' })).toHaveAttribute(
      'href',
      `/sedes/${SEDE_B}`,
    );
  });

  it('a quien no es dueño no le ofrece la tarjeta en Inicio', async () => {
    const administrador = {
      miembroId: ANA,
      esDueno: false,
      sedes: [
        {
          sedeId: SEDE_A,
          nombre: 'Centro',
          rol: 'administrador',
          permisos: ['equipo.ver', 'equipo.gestionar'],
        },
      ],
    };
    renderizarApp('/', { ...API, 'GET /api/v1/mi-acceso': () => exito(administrador) });
    expect(await screen.findByRole('heading', { name: 'Tu equipo' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Tus sedes' })).not.toBeInTheDocument();
  });
});

describe('Agregar una sede', () => {
  it('valida sin ir a la red, elige el municipio y no repite la sede al reintentar', async () => {
    const { de } = renderizarApp('/sedes/nueva', API);
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole('button', { name: 'Agregar sede' }));
    expect(screen.getByText('Elige el departamento y el municipio.')).toBeInTheDocument();
    expect(de('POST /api/v1/sedes')).toHaveLength(0);
    await usuario.type(screen.getByRole('textbox', { name: /Nombre de la sede/ }), ' Andes ');
    await usuario.selectOptions(screen.getByRole('combobox', { name: /Departamento/ }), '05');
    await usuario.selectOptions(
      screen.getByRole('combobox', { name: /Ciudad o municipio/ }),
      '05001',
    );
    await usuario.type(screen.getByRole('textbox', { name: /RNT/ }), '98765');
    await usuario.click(screen.getByRole('button', { name: 'Agregar sede' }));
    expect(
      await screen.findByRole('heading', { name: 'Listo. Andes ya es parte de tu hotel' }),
    ).toBeInTheDocument();
    const { sedeId, ...cuerpo } = de('POST /api/v1/sedes')[0]?.cuerpo as { sedeId: string };
    expect(sedeId).toMatch(/^[0-9a-f-]{36}$/);
    expect(cuerpo).toEqual({
      nombre: 'Andes',
      municipioCodigo: '05001',
      rnt: '98765',
    });
    await usuario.click(screen.getByRole('button', { name: 'Agregar otra sede' }));
    expect(screen.getByRole('textbox', { name: /Nombre de la sede/ })).toHaveValue('');
  });

  it('marca el campo que la API rechaza', async () => {
    renderizarApp('/sedes/nueva', {
      ...API,
      'POST /api/v1/sedes': () => ({
        ok: false,
        error: {
          tipo: 'respuesta',
          estado: 409,
          cuerpo: {
            estado: 409,
            codigo: 'sede.nombre_repetido',
            mensaje: 'Ya tienes una sede con ese nombre',
            campos: { nombre: 'Ya tienes una sede con ese nombre' },
          },
        },
      }),
    });
    const usuario = userEvent.setup();
    await usuario.type(await screen.findByRole('textbox', { name: /Nombre de la sede/ }), 'Centro');
    await usuario.selectOptions(screen.getByRole('combobox', { name: /Departamento/ }), '11');
    // Bogotá es el único municipio de su departamento: se elige solo.
    expect(screen.getByRole('combobox', { name: /Ciudad o municipio/ })).toHaveValue('11001');
    await usuario.click(screen.getByRole('button', { name: 'Agregar sede' }));
    expect(await screen.findByText('Ya tienes una sede con ese nombre')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: /Nombre de la sede/ })).toHaveAttribute(
      'aria-invalid',
      'true',
    );
  });
});

describe('Ficha de una sede', () => {
  it('pide el municipio que falta y guarda solo lo que cambió', async () => {
    const { de } = renderizarApp(`/sedes/${SEDE_B}`, API);
    const usuario = userEvent.setup();
    expect(await screen.findByText('Falta el municipio de esta sede')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Guardar cambios' })).toBeDisabled();
    await usuario.selectOptions(screen.getByRole('combobox', { name: /Departamento/ }), '05');
    await usuario.selectOptions(
      screen.getByRole('combobox', { name: /Ciudad o municipio/ }),
      '05001',
    );
    await usuario.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    expect(await screen.findByText('Cambios guardados')).toBeInTheDocument();
    expect(de('PATCH /api/v1/sedes/{sedeId}')[0]).toMatchObject({
      cuerpo: { municipioCodigo: '05001' },
      parametros: { sedeId: SEDE_B },
    });
  });

  it('desactivar pide confirmación y vuelve a la lista con el resultado', async () => {
    const { de } = renderizarApp(`/sedes/${SEDE_B}`, API);
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole('button', { name: 'Desactivar sede' }));
    const dialogo = screen.getByRole('dialog', { name: '¿Desactivar Playa?' });
    await usuario.click(within(dialogo).getByRole('button', { name: 'Desactivar sede' }));
    expect(await screen.findByText('Playa quedó inactiva')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Tus sedes' })).toBeInTheDocument();
    await waitFor(() => {
      expect(de('POST /api/v1/sedes/{sedeId}/desactivar')).toHaveLength(1);
    });
  });

  it('la única sede activa no ofrece desactivarse', async () => {
    renderizarApp(`/sedes/${SEDE_A}`, {
      ...API,
      'GET /api/v1/sedes': () => exito({ sedes: [centro, { ...playa, estado: 'inactiva' }] }),
    });
    expect(
      await screen.findByText('Es tu única sede activa: tu hotel necesita al menos una.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Desactivar sede' })).not.toBeInTheDocument();
  });

  it('si la API dice que no es dueño, lo explica', async () => {
    renderizarApp('/sedes', { ...API, 'GET /api/v1/sedes': () => error(403, 'acceso.denegado') });
    expect(
      await screen.findByText('Las sedes las gestiona un dueño del hotel'),
    ).toBeInTheDocument();
  });
});
