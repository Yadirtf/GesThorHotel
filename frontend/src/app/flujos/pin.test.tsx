import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { exito } from '@gesthor/dominio';

import {
  CON_SESION,
  error,
  type Manejadores,
  PERFIL,
  renderizarApp,
  SIN_SESION,
} from './app-falsa';
import { accesoRecepcion, LUIS } from './datos-equipo';

const PIN = 'POST /api/v1/sesion/pin';
const PERSONAS = 'GET /api/v1/sesion/pin/personas';
const YO = 'GET /api/v1/sesion/yo';
const MI_PIN = 'GET /api/v1/cuenta/pin';
const LUIS_CON_PIN = {
  ...PERFIL,
  nombre: 'Luis Pérez',
  correo: 'luis.centro',
  dispositivo: 'Recepción',
  conPin: true,
};
const abierta = () =>
  exito({
    estado: 'abierta',
    tokenAcceso: 't',
    venceEn: new Date(Date.now() + 600_000).toISOString(),
  });
const lista: Manejadores[string] = () =>
  exito({
    compartido: {
      dispositivo: 'Recepción',
      sede: 'Centro',
      personas: [{ miembroId: LUIS, nombre: 'Luis Pérez' }],
    },
  });
const TURNO: Manejadores = {
  ...SIN_SESION,
  [PERSONAS]: lista,
  [YO]: () => exito(LUIS_CON_PIN),
  'GET /api/v1/mi-acceso': () => exito(accesoRecepcion),
};

/** El equipo ya fue compartido alguna vez: sin esa huella ni se pregunta por las personas. */
function enCompartido(ruta: string, manejadores: Manejadores) {
  const app = renderizarApp(ruta, manejadores);
  globalThis.localStorage.setItem('gesthor.ultimo-uso', String(Date.now()));
  return app;
}

describe('Entrar con PIN en un dispositivo compartido (#66)', () => {
  it('toca su nombre, escribe seis cifras y entra sin pulsar nada más', async () => {
    const { de, enrutador } = enCompartido('/entrar', { ...TURNO, [PIN]: abierta });
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole('button', { name: 'Luis Pérez' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Luis Pérez' })).toBeInTheDocument();
    await usuario.type(screen.getByLabelText(/^PIN/), '482 915');
    await waitFor(() => {
      expect(enrutador.state.location.pathname).toBe('/');
    });
    expect(de(PIN).map((l) => l.cuerpo)).toEqual([{ miembroId: LUIS, pin: '482915' }]);
    expect(await screen.findByRole('button', { name: 'Cambiar de persona' })).toBeInTheDocument();
  });

  it('un PIN equivocado se borra y recibe el foco; si se bloquea, solo queda la contraseña', async () => {
    let intentos = 0;
    enCompartido('/entrar', {
      ...TURNO,
      [PIN]: () =>
        ++intentos === 1
          ? error(401, 'pin.incorrecto')
          : error(403, 'pin.bloqueado', 'Fueron muchos intentos'),
    });
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole('button', { name: 'Luis Pérez' }));
    const campo = screen.getByLabelText(/^PIN/);
    await usuario.type(campo, '111222');
    expect(await screen.findByText('El PIN no coincide')).toBeInTheDocument();
    expect(campo).toHaveValue('');
    expect(campo).toHaveFocus();
    await usuario.type(campo, '111223');
    expect(await screen.findByText('Fueron muchos intentos')).toBeInTheDocument();
    expect(screen.queryByLabelText(/^PIN/)).toBeNull();
    await usuario.click(screen.getByRole('button', { name: 'Entrar con contraseña' }));
    expect(screen.getByRole('textbox', { name: /Correo o usuario/ })).toBeInTheDocument();
    await usuario.click(screen.getByRole('button', { name: 'Entrar con PIN' }));
    expect(screen.getByRole('heading', { name: '¿Quién eres?' })).toBeInTheDocument();
  });

  it('en un equipo cualquiera no pregunta por las personas', async () => {
    const { de } = renderizarApp('/entrar', TURNO);
    expect(await screen.findByRole('textbox', { name: /Correo o usuario/ })).toBeInTheDocument();
    expect(de(PERSONAS)).toHaveLength(0);
  });

  it('sin internet lo dice y deja reintentar; la contraseña sigue a la mano y nada cambia solo', async () => {
    let falla = true;
    const { de } = enCompartido('/entrar', {
      ...TURNO,
      [PERSONAS]: (...a) => (falla ? error(500) : lista(...a)),
    });
    const usuario = userEvent.setup();
    expect(await screen.findByText('No pudimos cargar la lista del turno')).toBeInTheDocument();
    await usuario.click(screen.getByRole('button', { name: 'Entrar con contraseña' }));
    await usuario.type(screen.getByRole('textbox', { name: /Correo o usuario/ }), 'luis');
    window.dispatchEvent(new Event('focus'));
    expect(screen.getByRole('textbox', { name: /Correo o usuario/ })).toHaveValue('luis');
    expect(de(PERSONAS)).toHaveLength(1);
    await usuario.click(screen.getByRole('button', { name: 'Entrar con PIN' }));
    falla = false;
    await usuario.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByRole('button', { name: 'Luis Pérez' })).toBeInTheDocument();
  });

  it('si nadie tiene PIN aún, cuenta cómo crearlo en lugar de ofrecer registrar un hotel', async () => {
    enCompartido('/entrar', {
      ...TURNO,
      [PERSONAS]: () =>
        exito({ compartido: { dispositivo: 'Recepción', sede: 'Centro', personas: [] } }),
    });
    expect(await screen.findByText(/crea tu PIN en Tu cuenta/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Entrar con PIN' })).toBeNull();
  });
});

describe('Lo que pide contraseña tras entrar con PIN (#66)', () => {
  it('la pide sin preguntar quién es, en el mismo hotel, y abre la pantalla', async () => {
    let conPin = true;
    const { de, enrutador } = renderizarApp('/cuenta', {
      ...TURNO,
      ...CON_SESION,
      [YO]: () => exito({ ...LUIS_CON_PIN, conPin }),
      [MI_PIN]: () => exito({ activo: true, disponible: true }),
      'GET /api/v1/cuenta/segundo-factor': () => error(409, 'cuenta.sin_verificacion'),
      'POST /api/v1/sesion': (cuerpo) => {
        if ((cuerpo as { contrasena: string }).contrasena === 'otra')
          return error(401, 'sesion.credenciales_invalidas');
        conPin = false;
        return abierta();
      },
    });
    const usuario = userEvent.setup();
    await screen.findByRole('heading', { name: 'Escribe tu contraseña para seguir' });
    expect(de(MI_PIN)).toHaveLength(0);
    expect(screen.queryByRole('textbox', { name: /Correo o usuario/ })).toBeNull();
    const campo = screen.getByLabelText(/^Contraseña/);
    await usuario.type(campo, 'otra{Enter}');
    expect(await screen.findByText('La contraseña no coincide')).toBeInTheDocument();
    await usuario.type(campo, 'una frase segura{Enter}');
    expect(await screen.findByRole('heading', { name: 'Tu PIN' })).toBeInTheDocument();
    expect(enrutador.state.location.pathname).toBe('/cuenta');
    expect(de('POST /api/v1/sesion')[1]?.cuerpo).toEqual({
      identificador: 'luis.centro',
      contrasena: 'una frase segura',
      empresaId: 'e1',
    });
  });

  it('si ahora su rol entra con código, lo dice antes de cerrar la sesión', async () => {
    const { de, enrutador } = renderizarApp('/cuenta', {
      ...TURNO,
      ...CON_SESION,
      [YO]: () => exito(LUIS_CON_PIN),
      'POST /api/v1/sesion': () => exito({ estado: 'segundo-factor', desafio: 'D'.repeat(43) }),
      'POST /api/v1/sesion/cerrar': () => exito(undefined),
    });
    const usuario = userEvent.setup();
    await usuario.type(await screen.findByLabelText(/^Contraseña/), 'una frase segura{Enter}');
    expect(await screen.findByText(/entra con un código de tu celular/)).toBeInTheDocument();
    expect(de('POST /api/v1/sesion/cerrar')).toHaveLength(0);
    await usuario.click(screen.getByRole('button', { name: 'Entrar de nuevo' }));
    await waitFor(() => {
      expect(enrutador.state.location.pathname).toBe('/entrar');
    });
  });
});
