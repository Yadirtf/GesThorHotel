import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';

import type { EventosReto } from '@/compartido/dominio/reto-humano';
import { exito } from '@gesthor/dominio';

import { error, PERFIL, renderizarApp, SIN_SESION } from './app-falsa';
import { TOKEN } from './datos-equipo';

const VISTA = {
  empresa: 'Hotel Las Brisas',
  nombre: 'Rosa Díaz',
  usuario: 'rosa.centro',
  venceEn: '2026-12-19T15:00:00.000Z',
  roles: [{ sede: 'Centro', rol: 'ama-de-llaves' }],
};

const API = {
  ...SIN_SESION,
  'POST /api/v1/invitaciones/consultar': () => exito(VISTA),
  'POST /api/v1/invitaciones/aceptar': () => exito({ usuario: 'rosa.centro' }),
  'POST /api/v1/sesion': () =>
    exito({
      estado: 'abierta',
      tokenAcceso: 't',
      venceEn: new Date(Date.now() + 600_000).toISOString(),
    }),
  'GET /api/v1/sesion/yo': () => exito({ ...PERFIL, nombre: 'Rosa Díaz', correo: 'rosa.centro' }),
  'GET /api/v1/mi-acceso': () => exito({ miembroId: null, esDueno: false, sedes: [] }),
};

describe('Aceptar una invitación', () => {
  beforeEach(() => {
    globalThis.location.hash = `#${TOKEN}`;
  });

  it('saluda, muestra el usuario, crea la cuenta y entra de una vez', async () => {
    const { de } = renderizarApp('/invitacion', API);
    const usuario = userEvent.setup();
    expect(
      await screen.findByRole('heading', { name: 'Rosa, te esperan en Hotel Las Brisas' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Centro · Ama de llaves')).toBeInTheDocument();
    expect(screen.getByText('rosa.centro')).toBeInTheDocument();
    // El token sale de la barra de direcciones en cuanto se lee.
    expect(globalThis.location.hash).toBe('');
    expect(de('POST /api/v1/invitaciones/consultar')[0]?.cuerpo).toEqual({ token: TOKEN });

    await usuario.type(screen.getByLabelText(/Crea tu contraseña/), 'corta');
    await usuario.click(screen.getByRole('button', { name: 'Crear mi cuenta y entrar' }));
    expect(screen.getByText('Usa al menos 10 caracteres')).toBeInTheDocument();
    expect(de('POST /api/v1/invitaciones/aceptar')).toHaveLength(0);

    await usuario.type(screen.getByLabelText(/Crea tu contraseña/), ' y más larga');
    await usuario.click(screen.getByRole('button', { name: 'Crear mi cuenta y entrar' }));
    expect(await screen.findByRole('heading', { name: 'Hola, Rosa Díaz' })).toBeInTheDocument();
    expect(de('POST /api/v1/invitaciones/aceptar')[0]?.cuerpo).toEqual({
      tipo: 'nueva',
      token: TOKEN,
      nombre: 'Rosa Díaz',
      contrasena: 'corta y más larga',
    });
    expect(de('POST /api/v1/sesion')[0]?.cuerpo).toMatchObject({ identificador: 'rosa.centro' });
  });

  it('si la API rechaza la contraseña, lo dice junto al campo', async () => {
    renderizarApp('/invitacion', {
      ...API,
      'POST /api/v1/invitaciones/aceptar': () =>
        error(422, 'contrasena.comun', 'Esa contraseña es muy común: elige otra'),
    });
    const usuario = userEvent.setup();
    await usuario.type(await screen.findByLabelText(/Crea tu contraseña/), 'contrasena123');
    await usuario.click(screen.getByRole('button', { name: 'Crear mi cuenta y entrar' }));
    expect(await screen.findByText('Esa contraseña es muy común: elige otra')).toBeInTheDocument();
  });

  it('un enlace vencido o usado lo dice y dice qué hacer', async () => {
    renderizarApp('/invitacion', {
      ...API,
      'POST /api/v1/invitaciones/consultar': () => error(410, 'invitacion.invalida'),
    });
    expect(
      await screen.findByRole('heading', { name: 'Este enlace ya no sirve' }),
    ).toBeInTheDocument();
  });

  it('con una cuenta que ya tiene: pide los datos, avisa si no coinciden y al unirse entra', async () => {
    let intentos = 0;
    const { de } = renderizarApp('/invitacion', {
      ...API,
      'POST /api/v1/invitaciones/aceptar': () =>
        ++intentos === 1 ? error(401, 'sesion.credenciales_invalidas') : exito({ usuario: null }),
    });
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole('button', { name: 'Únete con tu cuenta' }));
    expect(screen.queryByText('rosa.centro')).not.toBeInTheDocument();
    await usuario.click(screen.getByRole('button', { name: 'Unirme a Hotel Las Brisas' }));
    expect(screen.getByText('Escribe tu correo o tu usuario')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByRole('textbox', { name: /Correo o usuario/ })).toHaveFocus();
    });
    await usuario.type(screen.getByRole('textbox', { name: /Correo o usuario/ }), 'rosa@correo.co');
    await usuario.type(screen.getByLabelText(/^Contraseña/), 'mala');
    await usuario.click(screen.getByRole('button', { name: 'Unirme a Hotel Las Brisas' }));
    expect(await screen.findByText('El usuario o la contraseña no coinciden')).toBeInTheDocument();
    expect(screen.getByLabelText(/^Contraseña/)).toHaveValue('');
    await usuario.type(screen.getByLabelText(/^Contraseña/), 'la buena');
    await usuario.click(screen.getByRole('button', { name: 'Unirme a Hotel Las Brisas' }));
    expect(await screen.findByRole('heading', { name: 'Hola, Rosa Díaz' })).toBeInTheDocument();
    expect(de('POST /api/v1/sesion')[0]?.cuerpo).toMatchObject({ identificador: 'rosa@correo.co' });
  });

  it('con muchos intentos en esa cuenta pide el reto y se une sola al resolverlo', async () => {
    const montajes: EventosReto[] = [];
    const reto = {
      montar: (_c: HTMLElement, opciones: { accion: string }, eventos: EventosReto) => {
        expect(opciones.accion).toBe('sesion');
        montajes.push(eventos);
        return () => undefined;
      },
    };
    let intentos = 0;
    const { de } = renderizarApp(
      '/invitacion',
      {
        ...API,
        'POST /api/v1/invitaciones/aceptar': () =>
          ++intentos === 1 ? error(428, 'sesion.verificacion_requerida') : exito({ usuario: null }),
      },
      undefined,
      reto,
    );
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole('button', { name: 'Únete con tu cuenta' }));
    await usuario.type(screen.getByRole('textbox', { name: /Correo o usuario/ }), 'rosa@correo.co');
    await usuario.type(screen.getByLabelText(/^Contraseña/), 'la buena');
    await usuario.click(screen.getByRole('button', { name: 'Unirme a Hotel Las Brisas' }));
    expect(await screen.findByText('Confirma que no eres un robot')).toBeInTheDocument();
    expect(montajes).toHaveLength(1);
    act(() => {
      montajes.at(-1)?.alResolver('token-1');
    });
    expect(await screen.findByRole('heading', { name: 'Hola, Rosa Díaz' })).toBeInTheDocument();
    expect(de('POST /api/v1/invitaciones/aceptar')[1]?.cuerpo).toMatchObject({
      identificador: 'rosa@correo.co',
      verificacionHumana: 'token-1',
    });
  });

  it('si no puede entrar sola tras crear la cuenta, lleva a entrar con su usuario escrito', async () => {
    renderizarApp('/invitacion', {
      ...API,
      'POST /api/v1/sesion': () => error(503, 'sesion.no_configurada'),
    });
    const usuario = userEvent.setup();
    await usuario.type(await screen.findByLabelText(/Crea tu contraseña/), 'una frase bien larga');
    await usuario.click(screen.getByRole('button', { name: 'Crear mi cuenta y entrar' }));
    expect(await screen.findByRole('heading', { name: 'Entra a tu hotel' })).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByRole('textbox', { name: /Correo o usuario/ })).toHaveValue('rosa.centro');
    });
  });
});
