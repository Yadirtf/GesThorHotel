import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { exito } from '@gesthor/dominio';

import { CON_SESION, error, PERFIL, renderizarApp, type Manejadores } from './app-falsa';
import { accesoDueno, accesoRecepcion, equipo, SEDE_A } from './datos-equipo';

const RUTA = '/equipo/dispositivos';
const dueno = {
  ...accesoDueno,
  sedes: accesoDueno.sedes.map((s) => ({
    ...s,
    permisos: [...s.permisos, 'dispositivos.gestionar'],
  })),
};
const fila = (id: string, nombre: string, esEste: boolean) => ({
  id,
  nombre,
  creadoEn: '2026-12-22T12:00:00.000Z',
  venceEn: '2027-03-22T12:00:00.000Z',
  esEste,
});

/** Una API que recuerda lo marcado, como la real. */
function api(cambios: Manejadores = {}): Manejadores {
  let filas = [fila('d1', 'Bar', false)];
  return {
    ...CON_SESION,
    'GET /api/v1/mi-acceso': () => exito(dueno),
    'GET /api/v1/equipo': () => exito(equipo),
    'GET /api/v1/equipo/invitaciones': () => exito({ invitaciones: [] }),
    'GET /api/v1/dispositivos': () => exito({ dispositivos: filas }),
    'GET /api/v1/sesion/yo': () =>
      exito({ ...PERFIL, dispositivo: filas.find((f) => f.esEste)?.nombre ?? null }),
    'POST /api/v1/dispositivos': (cuerpo) => {
      filas = [...filas, fila('d2', (cuerpo as { nombre: string }).nombre, true)];
      return exito({ id: 'd2', venceEn: '2027-03-22T12:00:00.000Z' });
    },
    'POST /api/v1/dispositivos/{dispositivoId}/revocar': (_c, parametros) => {
      filas = filas.filter((f) => f.id !== parametros?.['dispositivoId']);
      return exito(undefined);
    },
    ...cambios,
  };
}

async function marcar(nombre: string) {
  const usuario = userEvent.setup();
  await usuario.click(await screen.findByRole('button', { name: 'Marcar como compartido' }));
  const dialogo = await screen.findByRole('dialog', { name: /compartido\?/ });
  if (nombre) await usuario.type(within(dialogo).getByLabelText(/Nombre/), nombre);
  await usuario.click(within(dialogo).getByRole('button', { name: 'Marcar como compartido' }));
  return { usuario, dialogo };
}

describe('Dispositivos compartidos', () => {
  it('desde Tu equipo se marca este dispositivo y queda en la lista de la sede', async () => {
    const { de } = renderizarApp('/equipo', api());
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole('link', { name: 'Dispositivos compartidos' }));
    const { dialogo } = await marcar(' Recepción ');
    expect(within(dialogo).getByText(/Quedará para Centro durante 90 días/)).toBeInTheDocument();
    expect(await screen.findByText('Este dispositivo ya es compartido')).toBeInTheDocument();
    expect(await screen.findByText('Marcados en esta sede (2)')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Marcar como compartido' })).toBeNull();
    const [envio] = de('POST /api/v1/dispositivos');
    expect(envio).toMatchObject({ cuerpo: { nombre: 'Recepción' }, sede: SEDE_A });
  });

  it('pide un nombre sin llamar a la API y deja en el campo lo que ella rechaza', async () => {
    const mensaje = 'Ya hay un dispositivo con ese nombre en esta sede';
    const { de } = renderizarApp(
      RUTA,
      api({
        'POST /api/v1/dispositivos': () => error(409, 'dispositivo.nombre_repetido', mensaje),
      }),
    );
    const { usuario, dialogo } = await marcar('');
    const campo = within(dialogo).getByLabelText(/Nombre/);
    await waitFor(() => {
      expect(campo).toHaveFocus();
    });
    expect(await within(dialogo).findByText('Escribe un nombre para reconocerlo')).toBeVisible();
    expect(de('POST /api/v1/dispositivos')).toHaveLength(0);
    await usuario.type(campo, 'Bar{Enter}');
    expect(await within(dialogo).findByText(mensaje)).toBeVisible();
    await waitFor(() => {
      expect(campo).toHaveFocus();
    });
  });

  it('el tope de la sede se explica en el diálogo', async () => {
    const mensaje = 'Esta sede ya tiene 20 dispositivos compartidos';
    renderizarApp(
      RUTA,
      api({ 'POST /api/v1/dispositivos': () => error(409, 'dispositivo.tope', mensaje) }),
    );
    const { dialogo } = await marcar('Bodega');
    expect(await within(dialogo).findByText(mensaje)).toBeVisible();
  });

  it('quitar el último lo confirma aunque la lista desaparezca', async () => {
    const { de } = renderizarApp(RUTA, api());
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole('button', { name: 'Quitar Bar' }));
    const dialogo = await screen.findByRole('dialog', { name: '¿Quitar Bar?' });
    expect(within(dialogo).getByText(/Se cerrará la sesión que esté abierta/)).toBeInTheDocument();
    await usuario.click(within(dialogo).getByRole('button', { name: 'Quitar' }));
    expect(await screen.findByText('Bar ya no es compartido')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByText(/Marcados en esta sede/)).toBeNull();
    });
    expect(de('POST /api/v1/dispositivos/{dispositivoId}/revocar')[0]?.parametros).toEqual({
      dispositivoId: 'd1',
    });
  });

  it('si la lista no carga se puede reintentar', async () => {
    let falla = true;
    renderizarApp(
      RUTA,
      api({
        'GET /api/v1/dispositivos': () =>
          falla ? error(500) : exito({ dispositivos: [fila('d1', 'Bar', false)] }),
      }),
    );
    expect(await screen.findByText('No pudimos cargar los dispositivos')).toBeInTheDocument();
    falla = false;
    await userEvent.setup().click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('Bar')).toBeInTheDocument();
  });

  it('quien no los gestiona no ve el enlace, y la API le dice que no', async () => {
    renderizarApp(
      RUTA,
      api({
        'GET /api/v1/mi-acceso': () => exito(accesoRecepcion),
        'GET /api/v1/dispositivos': () => error(403),
      }),
    );
    expect(
      await screen.findByText('No puedes gestionar los dispositivos de esta sede'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Marcar como compartido' })).toBeNull();
  });
});
