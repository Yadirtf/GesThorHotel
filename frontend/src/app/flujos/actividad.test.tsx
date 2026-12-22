import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { exito } from '@gesthor/dominio';

import { CON_SESION, error, type Manejadores, renderizarApp } from './app-falsa';
import { ANA, equipo, LUIS, SEDE_A, SEDE_B } from './datos-equipo';

/** Registro de actividad (#67): el dueño ve quién hizo qué. */
const LEER = 'GET /api/v1/auditoria';
const NADA = {
  referencia: null,
  variante: null,
  huespedId: null,
  roles: [],
  campos: [],
  cambios: [],
};
const movimiento = (id: string, tipo: string, detalle: object = {}) => ({
  id,
  ocurridoEn: new Date().toISOString(),
  tipo,
  autor: { miembroId: LUIS, nombre: 'Luis Pérez' },
  sede: 'Centro',
  dispositivo: 'celular',
  detalle: { ...NADA, ...detalle },
});
const PRECIO = movimiento('m1', 'tarifas.base-cambiada', {
  cambios: [{ campo: 'precio', de: 'Suite', antes: '180000.00', despues: '200000.00' }],
});
const con = (
  leer: Manejadores[string],
  { permisos = ['equipo.ver', 'auditoria.ver'], sedes = 1 } = {},
): Manejadores => ({
  ...CON_SESION,
  'GET /api/v1/mi-acceso': () =>
    exito({
      miembroId: ANA,
      esDueno: true,
      sedes: [
        { sedeId: SEDE_A, nombre: 'Centro', rol: 'dueno', permisos },
        { sedeId: SEDE_B, nombre: 'Playa', rol: 'dueno', permisos },
      ].slice(0, sedes),
    }),
  'GET /api/v1/equipo': () => exito(equipo),
  [LEER]: leer,
});
const pagina = (movimientos: object[], siguiente: string | null = null) =>
  exito({ movimientos, siguiente });
/** Los filtros del computador: jsdom no aplica las clases que esconden los del celular. */
const filtro = (nombre: string) => screen.getByLabelText(new RegExp(`^${nombre}`));

describe('Actividad', () => {
  it('desde el menú, dice quién cambió qué, de cuánto a cuánto y desde dónde', async () => {
    renderizarApp(
      '/',
      con(() => pagina([PRECIO])),
    );
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole('link', { name: 'Actividad' }));
    const dia = await screen.findByRole('region', { name: /^Hoy, / });
    const [fila] = within(dia).getAllByRole('listitem');
    expect(fila).toHaveTextContent('Luis Pérez cambió el precio normal de Suite');
    expect(fila).toHaveTextContent(/De \$\s180\.000 a \$\s200\.000/);
    expect(fila).toHaveTextContent('desde un celular');
    expect(fila).not.toHaveTextContent('Centro');
    expect(screen.getByText('No hay más actividad en estas fechas.')).toBeInTheDocument();
  });

  it('con varias sedes dice en cuál, solo en lo que es de una sede', async () => {
    const invitar = movimiento('m2', 'empresas.invitacion-creada', { referencia: 'Rosa' });
    renderizarApp(
      '/actividad',
      con(() => pagina([PRECIO, invitar]), { sedes: 2 }),
    );
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole('button', { name: /Centro/ }));
    expect((await screen.findByText(/cambió el precio normal/)).closest('li')).toHaveTextContent(
      'Centro',
    );
    expect(screen.getByText(/invitó a Rosa/).closest('li')).not.toHaveTextContent('Centro');
  });

  it('filtra por tipo y persona, lo guarda en la dirección y lo quita', async () => {
    const { de, enrutador } = renderizarApp(
      '/actividad',
      con((_c, _p, consulta) => pagina(consulta?.grupo ? [] : [PRECIO])),
    );
    const usuario = userEvent.setup();
    await screen.findByText(/cambió el precio normal/);
    await usuario.selectOptions(filtro('Persona'), 'Marta Ruiz (sin acceso)');
    await usuario.selectOptions(filtro('Tipo'), 'Huéspedes');
    expect(await screen.findByText('Nada en estas fechas')).toBeInTheDocument();
    expect(de(LEER).at(-1)?.consulta).toMatchObject({
      grupo: 'huespedes',
      miembroId: equipo.miembros[0]?.miembroId,
    });
    expect(enrutador.state.location.search).toMatchObject({ tipo: 'huespedes' });
    await usuario.click(screen.getByRole('button', { name: 'Quitar filtros' }));
    expect(await screen.findByText(/cambió el precio normal/)).toBeInTheDocument();
    expect(enrutador.state.location.search).toEqual({});
  });

  it('unas fechas al revés se avisan sin llamar a la API', async () => {
    const { de } = renderizarApp(
      '/actividad?periodo=elegir&desde=2026-12-10&hasta=2026-12-01',
      con(() => pagina([PRECIO])),
    );
    expect(await screen.findByText(/debe ser igual o posterior/)).toBeInTheDocument();
    expect(de(LEER)).toHaveLength(0);
  });

  it('«Ver más» sigue desde el cursor, lleva el foco a lo nuevo y si falla no borra lo visto', async () => {
    let falla = true;
    const { de } = renderizarApp(
      '/actividad',
      con((_c, _p, consulta) => {
        if (!consulta?.cursor) return pagina([PRECIO], 'c1');
        return falla
          ? error(500)
          : pagina([movimiento('m2', 'habitaciones.eliminada', { referencia: '204' })]);
      }),
    );
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole('button', { name: 'Ver más' }));
    expect(await screen.findByText('No pudimos traer más')).toBeInTheDocument();
    expect(screen.getByText(/cambió el precio normal/)).toBeInTheDocument();
    falla = false;
    await usuario.click(screen.getByRole('button', { name: 'Ver más' }));
    const nueva = (await screen.findByText(/eliminó la habitación 204/)).closest('li');
    await waitFor(() => {
      expect(nueva).toHaveFocus();
    });
    expect(screen.getByText('Agregamos 1 más a la lista')).toBeInTheDocument();
    expect(screen.queryByText('No pudimos traer más')).not.toBeInTheDocument();
    expect(de(LEER).at(-1)?.consulta).toMatchObject({ cursor: 'c1' });
  });

  it('del huésped solo muestra el enlace a su ficha', async () => {
    const huespedId = '99999999-9999-4999-8999-999999999999';
    renderizarApp(
      '/actividad',
      con(() => pagina([movimiento('m1', 'huespedes.documento-revelado', { huespedId })])),
    );
    expect(await screen.findByText(/consultó el documento de un huésped/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver ficha' })).toHaveAttribute(
      'href',
      `/huespedes/${huespedId}`,
    );
  });

  it('si no carga, se puede reintentar', async () => {
    let falla = true;
    renderizarApp(
      '/actividad',
      con(() => (falla ? error(500) : pagina([PRECIO]))),
    );
    const usuario = userEvent.setup();
    expect(await screen.findByText('No pudimos cargar la actividad')).toBeInTheDocument();
    falla = false;
    await usuario.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText(/cambió el precio normal/)).toBeInTheDocument();
  });

  it('quien no es dueño no la ve ni la pide', async () => {
    const { de } = renderizarApp(
      '/actividad',
      con(() => pagina([PRECIO]), { permisos: ['equipo.ver'] }),
    );
    expect(await screen.findByText('Esta sección es del dueño del hotel')).toBeInTheDocument();
    expect(de(LEER)).toHaveLength(0);
  });
});
