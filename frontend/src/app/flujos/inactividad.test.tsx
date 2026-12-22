import { act, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { exito } from '@gesthor/dominio';

import { CON_SESION, error, PERFIL, renderizarApp, type Manejadores } from './app-falsa';
import { accesoRecepcion } from './datos-equipo';
import { conTarifas } from './datos-tarifas';

const MINUTO = 60_000;
const YO = 'GET /api/v1/sesion/yo';
const CERRAR = 'POST /api/v1/sesion/cerrar';

const compartido = (nombre: string | null, cambios: Manejadores = {}): Manejadores => ({
  ...CON_SESION,
  [YO]: () => exito({ ...PERFIL, dispositivo: nombre }),
  [CERRAR]: () => exito(undefined),
  'GET /api/v1/mi-acceso': () => exito(accesoRecepcion),
  ...cambios,
});
const pasar = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const usar = () => {
  fireEvent.keyDown(document.body, { key: 'a' });
};
const aviso = () => screen.queryByRole('dialog', { name: '¿Sigues ahí?' });

/** El del aviso: el encabezado, detrás, tiene otro igual. */
const tocarCambiarDePersona = () => {
  const dialogo = screen.getByRole('dialog', { name: '¿Sigues ahí?' });
  fireEvent.click(within(dialogo).getByRole('button', { name: 'Cambiar de persona' }));
};

/** Abre la app y espera su pantalla: las rutas se cargan aparte, y eso no lo adelanta el reloj falso. */
async function abrir(ruta: string, manejadores: Manejadores) {
  const app = renderizarApp(ruta, manejadores);
  for (let i = 0; i < 50 && !screen.queryByRole('heading', { level: 1 }); i++) {
    await act(() => vi.dynamicImportSettled());
    await pasar(10);
  }
  return app;
}

/** El cuadro de precios abierto y con un precio a medio escribir. */
async function conCambiosSinGuardar() {
  const app = await abrir('/tarifas/precios', {
    ...compartido('Recepción'),
    ...conTarifas(),
    [YO]: () => exito({ ...PERFIL, dispositivo: 'Recepción' }),
  });
  await pasar(1000);
  fireEvent.change(screen.getByRole('textbox', { name: 'Familiar' }), {
    target: { value: '99000' },
  });
  return app;
}

describe('Cierre por falta de uso en un dispositivo compartido', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-12-22T12:00:00Z') });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('avisa al minuto 14, cierra al 15 y dice por qué al volver a entrar', async () => {
    const { de, enrutador } = await abrir('/', compartido('Recepción'));
    await pasar(1000);
    await pasar(13 * MINUTO);
    expect(aviso()).toBeNull();
    await pasar(MINUTO + 1000);
    expect(aviso()).not.toBeNull();
    expect(screen.getByRole('timer')).toHaveTextContent(/Quedan \d+ segundos/);
    expect(screen.queryByText('Tienes cambios sin guardar')).toBeNull();
    await pasar(MINUTO);
    expect(aviso()).toBeNull();
    expect(de(CERRAR)).toHaveLength(1);
    await act(() => enrutador.navigate({ to: '/entrar' }));
    await pasar(100);
    expect(screen.getByText('Cerramos la sesión por falta de uso')).toBeInTheDocument();
    expect(screen.queryByText('Lo que no se guardó se perdió.')).toBeNull();
  });

  it('usarlo reinicia la cuenta, pero con el aviso a la vista hay que decir que sí', async () => {
    await abrir('/', compartido('Recepción'));
    await pasar(10 * MINUTO);
    usar();
    await pasar(10 * MINUTO);
    expect(aviso()).toBeNull();
    await pasar(4.5 * MINUTO);
    expect(aviso()).not.toBeNull();
    usar();
    await pasar(1000);
    const dialogo = screen.getByRole('dialog', { name: '¿Sigues ahí?' });
    const seguir = within(dialogo).getByRole('button', { name: 'Seguir trabajando' });
    expect(seguir).toHaveFocus();
    fireEvent.click(seguir);
    expect(aviso()).toBeNull();
    await pasar(13 * MINUTO);
    expect(aviso()).toBeNull();
  });

  it('le cuenta el uso a la API cada minuto, y solo si lo hubo', async () => {
    const { de } = await abrir('/', compartido('Recepción'));
    await pasar(1000);
    const antes = de(YO).length;
    await pasar(6 * MINUTO);
    expect(de(YO)).toHaveLength(antes);
    usar();
    await pasar(1000);
    expect(de(YO)).toHaveLength(antes + 1);
    usar();
    await pasar(MINUTO / 2);
    expect(de(YO)).toHaveLength(antes + 1);
  });

  it('al despertar un equipo suspendido, tocarlo no revive la sesión', async () => {
    const { de } = await abrir('/', compartido('Recepción'));
    await pasar(1000);
    vi.setSystemTime(Date.now() + 40 * MINUTO);
    usar();
    await pasar(0);
    expect(de(CERRAR)).toHaveLength(1);
  });

  it('avisa que hay cambios sin guardar y, si se cierra, no pregunta nada y lo dice al entrar', async () => {
    const confirmar = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const { enrutador } = await conCambiosSinGuardar();
    await pasar(14 * MINUTO + 1000);
    expect(screen.getByText('Tienes cambios sin guardar')).toBeInTheDocument();
    await pasar(MINUTO);
    expect(enrutador.state.location.pathname).toBe('/entrar');
    expect(screen.getByText('Cerramos la sesión por falta de uso')).toBeInTheDocument();
    expect(screen.getByText('Lo que no se guardó se perdió.')).toBeInTheDocument();
    expect(confirmar).not.toHaveBeenCalled();
    confirmar.mockRestore();
  });

  it('«Cambiar de persona» sale sin preguntar', async () => {
    const confirmar = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const { de, enrutador } = await conCambiosSinGuardar();
    await pasar(14 * MINUTO + 1000);
    tocarCambiarDePersona();
    await pasar(1000);
    expect(de(CERRAR)).toHaveLength(1);
    expect(enrutador.state.location.pathname).toBe('/entrar');
    expect(screen.queryByText('Cerramos la sesión por falta de uso')).toBeNull();
    expect(confirmar).not.toHaveBeenCalled();
    confirmar.mockRestore();
  });

  it('si otra pestaña cerró la sesión, esta no deja a la vista lo que tenía', async () => {
    const { de, enrutador } = await abrir('/', compartido('Recepción'));
    // Beto ya entró en la otra y la usa: la hora del último uso es reciente.
    globalThis.localStorage.setItem('gesthor.ultimo-uso', String(Date.now()));
    globalThis.localStorage.setItem('gesthor.sesion-cerrada', 'otro-cierre');
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await act(() => enrutador.navigate({ to: '/entrar' }));
    await pasar(100);
    expect(screen.getByText('Tu sesión terminó')).toBeInTheDocument();
    expect(de(CERRAR)).toHaveLength(0);
  });

  it('si al contar el uso la API responde que es otra persona, olvida la sesión', async () => {
    let correo = PERFIL.correo;
    const { de, enrutador } = await abrir(
      '/',
      compartido('Recepción', {
        [YO]: () => exito({ ...PERFIL, correo, dispositivo: 'Recepción' }),
      }),
    );
    correo = 'beto@hotel.co';
    await pasar(2 * MINUTO);
    usar();
    await pasar(1000);
    await act(() => enrutador.navigate({ to: '/entrar' }));
    await pasar(100);
    expect(screen.getByText('Tu sesión terminó')).toBeInTheDocument();
    expect(de(CERRAR)).toHaveLength(0);
  });

  it('si «Cambiar de persona» falla, nombra ese botón y no lo repite en el aviso siguiente', async () => {
    await abrir('/', compartido('Recepción', { [CERRAR]: () => error(500) }));
    await pasar(14 * MINUTO + 1000);
    tocarCambiarDePersona();
    await pasar(100);
    expect(screen.getByText(/vuelve a tocar «Cambiar de persona»/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Seguir trabajando' }));
    await pasar(14 * MINUTO + 1000);
    expect(aviso()).not.toBeNull();
    expect(screen.queryByText('No pudimos cerrar tu sesión')).toBeNull();
  });

  it('en un dispositivo que no es compartido no se cierra nunca', async () => {
    const { de } = await abrir('/', compartido(null));
    await pasar(40 * MINUTO);
    expect(aviso()).toBeNull();
    expect(de(CERRAR)).toHaveLength(0);
  });
});
