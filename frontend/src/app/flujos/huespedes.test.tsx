import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { exito } from '@gesthor/dominio';

import { error, renderizarApp } from './app-falsa';
import {
  acceso,
  BUSCAR,
  conHuespedes,
  CONTACTO,
  encontrada,
  LUZ,
  REGISTRAR,
  AUTORIZACION,
  ABIERTA,
  SIN_CONTACTO,
} from './datos-huespedes';

const buscar = async (texto: string) => {
  const usuario = userEvent.setup();
  await usuario.type(await screen.findByLabelText('Documento o celular'), `${texto}{Enter}`);
  return usuario;
};

describe('Buscar huéspedes', () => {
  it('desde Inicio, un documento que es de una sola persona abre su ficha', async () => {
    const { de, enrutador } = renderizarApp('/', {
      ...conHuespedes(),
      [BUSCAR]: () => exito({ huespedes: [encontrada], hayMas: false }),
    });
    await userEvent.click(await screen.findByRole('link', { name: 'Buscar o registrar huésped' }));
    await buscar('1.098.764.321');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Luz Marina Pérez' }),
    ).toBeInTheDocument();
    expect(de(BUSCAR).map((l) => l.cuerpo)).toEqual([{ texto: '1.098.764.321' }]);
    expect(enrutador.state.location.href).toBe(`/huespedes/${LUZ}`);
  });

  it('un celular puede ser de varias personas: muestra a quién corresponde y deja registrar a otra', async () => {
    const { enrutador } = renderizarApp('/huespedes', {
      ...conHuespedes(),
      [BUSCAR]: () => exito({ huespedes: [encontrada], hayMas: false }),
    });
    const usuario = await buscar('300 123 4567');
    expect(await screen.findByText('Encontramos 1 huésped')).toBeInTheDocument();
    expect(screen.getByText('Cédula de ciudadanía terminada en 4321')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Abrir la ficha de Luz Marina/ })).toBeInTheDocument();
    await usuario.click(screen.getByRole('link', { name: 'No es ninguno: registrar otro' }));
    expect(await screen.findByLabelText('Celular')).toHaveValue('300 123 4567');
    expect(enrutador.state.location.href).toBe('/huespedes/nuevo');
  });

  it('si no está, registrar empieza con el número y nada personal queda en la dirección', async () => {
    const { enrutador } = renderizarApp('/huespedes', conHuespedes());
    const usuario = await buscar('AB12345');
    await usuario.click(await screen.findByRole('link', { name: 'Registrar huésped' }));
    expect(await screen.findByLabelText('Número de documento')).toHaveValue('AB12345');
    expect(screen.getByLabelText('Tipo de documento')).toHaveValue('pasaporte');
    expect(JSON.stringify(enrutador.state.location)).not.toContain('AB12345');
  });

  it('al volver de una ficha que no era, el número sigue escrito', async () => {
    renderizarApp('/huespedes', {
      ...conHuespedes(),
      [BUSCAR]: () => exito({ huespedes: [encontrada], hayMas: false }),
    });
    const usuario = await buscar('300 123 4567');
    await usuario.click(await screen.findByRole('link', { name: /Abrir la ficha/ }));
    await usuario.click(
      await within(screen.getByRole('main')).findByRole('link', { name: 'Huéspedes' }),
    );
    expect(await screen.findByLabelText('Documento o celular')).toHaveValue('300 123 4567');
  });

  it('un número incompleto no llega a la API', async () => {
    const { de } = renderizarApp('/huespedes', conHuespedes());
    await buscar('12');
    expect(await screen.findByText(/Escribe el número completo/)).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByLabelText('Documento o celular')).toHaveFocus();
    });
    expect(de(BUSCAR)).toHaveLength(0);
  });
});

describe('Antes de registrar', () => {
  it('sin permiso no se ve nada de huéspedes', async () => {
    const { de } = renderizarApp('/huespedes', {
      ...conHuespedes(),
      'GET /api/v1/mi-acceso': () => exito(acceso('equipo.ver')),
    });
    expect(await screen.findByText('Los huéspedes los atiende recepción')).toBeInTheDocument();
    expect(de(AUTORIZACION)).toHaveLength(0);
  });

  it('mientras el registro está cerrado no hay formulario', async () => {
    renderizarApp('/huespedes/nuevo', {
      ...conHuespedes(),
      [AUTORIZACION]: () => exito({ ...ABIERTA, abierta: false }),
    });
    expect(await screen.findByText('El registro de huéspedes abre pronto')).toBeInTheDocument();
    expect(screen.queryByLabelText('Nombres')).not.toBeInTheDocument();
  });

  it('sin contacto, recepción sabe a quién pedírselo', async () => {
    renderizarApp('/huespedes/nuevo', {
      ...conHuespedes(),
      [AUTORIZACION]: () => exito(SIN_CONTACTO),
    });
    expect(await screen.findByText(/El dueño debe poner el contacto/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Poner contacto' })).not.toBeInTheDocument();
  });

  it('el dueño pone el contacto y corrige lo que la API marque', async () => {
    let autorizacion: object = SIN_CONTACTO;
    let intentos = 0;
    const { de } = renderizarApp('/huespedes/nuevo', {
      ...conHuespedes('huespedes.configurar'),
      [AUTORIZACION]: () => exito(autorizacion),
      [CONTACTO]: () => {
        intentos += 1;
        if (intentos === 1) return errorDeCampo('correo', 'Revisa el correo.');
        autorizacion = ABIERTA;
        return exito(ABIERTA);
      },
    });
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole('link', { name: 'Poner contacto' }));
    await usuario.type(await screen.findByLabelText('Correo'), 'datos@hotel.c');
    await usuario.type(screen.getByLabelText('Teléfono'), '3009998877');
    await usuario.click(screen.getByRole('button', { name: 'Guardar contacto' }));
    expect(await screen.findByText('Revisa el correo.')).toBeInTheDocument();
    await usuario.type(screen.getByLabelText('Correo'), 'o');
    await usuario.click(screen.getByRole('button', { name: 'Guardar contacto' }));
    // Vino de registrar a alguien: vuelve ahí.
    expect(await screen.findByLabelText('Nombres')).toBeInTheDocument();
    expect(de(CONTACTO).at(-1)?.cuerpo).toEqual({
      correo: 'datos@hotel.co',
      telefono: '3009998877',
    });
    expect(de(REGISTRAR)).toHaveLength(0);
  });
});

function errorDeCampo(campo: string, mensaje: string) {
  const r = error(400);
  if (r.ok || r.error.tipo !== 'respuesta') return r;
  return {
    ...r,
    error: { ...r.error, cuerpo: { estado: 400, mensaje: 'x', campos: { [campo]: mensaje } } },
  };
}
