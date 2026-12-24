import axe from 'axe-core';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { exito, fallo } from '@gesthor/dominio';

import { error, PERFIL, renderizarApp } from './app-falsa';
import { CALENDARIO, conCalendario, dia, estadiaDe, habitacionDe } from './datos-calendario';
import { conGrupos, G, GRUPO, grupoDe, GRUPOS } from './datos-grupos';
import { ULTIMAS } from './datos-reservas';

const SIN_CONTRASTE = { rules: { 'color-contrast': { enabled: false } } };
const DEL_GRUPO = { grupoId: G, numero: 12, responsable: 'Luz Marina Pérez' };
const conPin = {
  'GET /api/v1/sesion/yo': () => exito({ ...PERFIL, dispositivo: 'Recepción', conPin: true }),
};

describe('Ver los grupos (#93)', () => {
  it('se pasa de las últimas reservas a los grupos, y de ahí a uno', async () => {
    const enLista = {
      ...DEL_GRUPO,
      entrada: dia(0),
      salida: dia(1),
      habitaciones: 2,
      apartadas: 0,
    };
    const { enrutador } = renderizarApp(
      '/reservas',
      conGrupos({
        [ULTIMAS]: () => exito({ reservas: grupoDe().reservas, siguiente: null }),
        [GRUPOS]: () =>
          exito({
            grupos: [enLista, { ...enLista, grupoId: 'g2', responsable: null }],
            hayMas: true,
          }),
      }),
    );
    const ultimas = await screen.findByRole('list', { name: 'Últimas reservas' });
    expect(within(ultimas).getAllByText('Grupo de Luz Marina Pérez')).toHaveLength(2);
    expect(within(ultimas).getAllByRole('link', { name: /^Ver el grupo/ })).toHaveLength(2);
    await userEvent.click(screen.getByRole('radio', { name: 'Grupos' }));
    const lista = await screen.findByRole('list', { name: 'Grupos' });
    expect(enrutador.state.location.search).toEqual({ ver: 'grupos' });
    expect(within(lista).getByText('Grupo 12 · 2 habitaciones')).toBeInTheDocument();
    expect(within(lista).getByText('Grupo 12')).toBeInTheDocument();
    expect(screen.getByText(/Ves los 50 que llegan primero/)).toBeInTheDocument();
    const { violations } = await axe.run(document.body, SIN_CONTRASTE);
    expect(violations).toEqual([]);
    await userEvent.click(
      within(lista).getByRole('link', { name: 'Ver el grupo: Grupo de Luz Marina Pérez' }),
    );
    expect(await screen.findByRole('list', { name: 'Reservas del grupo' })).toHaveTextContent(
      'Reserva 1042',
    );
    expect(screen.getByRole('link', { name: 'Agregar habitaciones' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /^Ver el grupo/ })).not.toBeInTheDocument();
  });

  it('sin grupos invita a reservar uno, y si falla deja reintentar', async () => {
    let falla = true;
    renderizarApp(
      '/reservas?ver=grupos',
      conGrupos({
        [GRUPOS]: () => (falla ? fallo({ tipo: 'red' }) : exito({ grupos: [], hayMas: false })),
      }),
    );
    expect(await screen.findByText('No pudimos cargar los grupos')).toBeInTheDocument();
    falla = false;
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('No hay grupos por llegar')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Reservar el primer grupo' })).toHaveAttribute(
      'href',
      '/reservas/grupos/nuevo',
    );
  });

  it('con PIN no hay lista ni se agrega, pero se ve el grupo', async () => {
    const { de, enrutador } = renderizarApp('/reservas?ver=grupos', conGrupos(conPin));
    await screen.findByText('Aún no hay reservas');
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
    expect(de(GRUPOS)).toHaveLength(0);
    await enrutador.navigate({ to: '/reservas/grupos/$grupoId', params: { grupoId: G } });
    await screen.findByRole('list', { name: 'Reservas del grupo' });
    expect(screen.queryByRole('link', { name: 'Agregar habitaciones' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Grupos' })).not.toBeInTheDocument();
  });

  it('cancelado entero lo dice, y uno que no existe también', async () => {
    const cancelacion = { motivo: 'hotel', penalidad: '0.00' };
    const { enrutador } = renderizarApp(
      `/reservas/grupos/${G}`,
      conGrupos({
        [GRUPO]: (_c, p) =>
          p?.['grupoId'] === G
            ? exito({
                ...grupoDe(),
                total: '0.00',
                reservas: grupoDe().reservas.map((r) => ({ ...r, cancelacion, cancelable: [] })),
              })
            : error(404, 'grupo.no_encontrado'),
      }),
    );
    expect(await screen.findByText('Todas sus reservas están canceladas.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Agregar habitaciones' })).not.toBeInTheDocument();
    await enrutador.navigate({ to: '/reservas/grupos/$grupoId', params: { grupoId: 'otro' } });
    expect(await screen.findByText('No encontramos ese grupo')).toBeInTheDocument();
  });

  it('en el calendario y en llegadas se nombra por su grupo', async () => {
    const estadia = estadiaDe({ huesped: null, grupo: DEL_GRUPO });
    const { enrutador } = renderizarApp('/llegadas', {
      ...conCalendario([habitacionDe('201', [estadia])]),
    });
    expect(await screen.findByText('201 · Grupo de Luz Marina Pérez')).toBeInTheDocument();
    expect(screen.getByText(/Reserva 1042/)).toBeInTheDocument();
    await enrutador.navigate({ to: '/calendario' });
    expect((await screen.findAllByText('Grupo de Luz Marina Pérez')).length).toBeGreaterThan(0);
    expect(CALENDARIO).toContain('calendario');
  });
});
