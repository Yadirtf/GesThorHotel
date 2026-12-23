import axe from 'axe-core';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { exito, fallo } from '@gesthor/dominio';

import { renderizarApp } from './app-falsa';
import { ANA } from './datos-equipo';
import { idDe } from './datos-limpieza';
import { BEA, GUARDAR, hotelConReparto, REPARTE, REPARTO } from './datos-reparto';

/** jsdom no calcula estilos: el contraste se prueba aparte. */
const SIN_CONTRASTE = { rules: { 'color-contrast': { enabled: false } } };
const lista = () => new Promise((listo) => setTimeout(listo, 420));
const guardar = () => userEvent.click(screen.getByRole('button', { name: 'Guardar reparto' }));
const grupo = (nombre: string) => screen.findByRole('region', { name: new RegExp(`^${nombre}`) });

function abrir(ruta = '/limpieza/repartir', ...hotel: Parameters<typeof hotelConReparto>) {
  const { duenas, estados, manejadores } = hotelConReparto(...hotel);
  return { duenas, estados, ...renderizarApp(ruta, manejadores) };
}
async function pasar(numero: string, a: string) {
  await userEvent.click(await screen.findByRole('button', { name: new RegExp(`^${numero}`) }));
  await lista();
  await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: a }));
}

describe('Repartir las habitaciones (#89)', () => {
  it('llega propuesto, y con un toque queda guardado y se ve en el tablero', async () => {
    const { de, enrutador } = abrir('/limpieza');
    await userEvent.click(await screen.findByRole('link', { name: 'Repartir' }));
    expect(await grupo('Ana Ruiz')).toHaveTextContent('2 habitaciones');
    expect(await grupo('Bea Gil')).toHaveTextContent('2 habitaciones');
    expect(screen.queryByRole('button', { name: /^205/ })).not.toBeInTheDocument();
    expect(screen.getByText('Sin guardar · 4 por limpiar entre 2 personas')).toBeInTheDocument();
    const { violations } = await axe.run(document.body, SIN_CONTRASTE);
    expect(violations).toEqual([]);
    await guardar();
    expect(await screen.findByText('Listo: 4 por limpiar entre 2 personas')).toBeInTheDocument();
    expect(enrutador.state.location.pathname).toBe('/limpieza');
    expect(de(GUARDAR)[0]?.cuerpo).toEqual({
      fecha: '2026-12-23',
      cambios: [
        { habitacionId: idDe('101'), miembroId: ANA, visto: null },
        { habitacionId: idDe('102'), miembroId: ANA, visto: null },
        { habitacionId: idDe('201'), miembroId: BEA, visto: null },
        { habitacionId: idDe('204'), miembroId: BEA, visto: null },
      ],
    });
    expect(await screen.findByRole('link', { name: 'Cambiar reparto' })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: /^204.*Bea Gil/ })).toBeInTheDocument();
  });

  it('tocar una habitación la pasa a otra persona o la deja sin asignar', async () => {
    const { duenas } = abrir();
    await pasar('102', 'Bea Gil');
    expect(await grupo('Bea Gil')).toHaveTextContent('3 habitaciones');
    expect(screen.getByRole('button', { name: /^102/ })).toHaveFocus();
    await pasar('101', 'Dejar sin asignar');
    expect(await grupo('Sin asignar')).toHaveTextContent('1 habitación');
    expect(
      screen.getByText('Sin guardar · 3 por limpiar para 1 persona, 1 sin asignar'),
    ).toBeInTheDocument();
    await guardar();
    await screen.findByText(/^Listo/);
    expect(duenas).toMatchObject({ '102': BEA, '201': BEA, '204': BEA });
    expect(duenas['101'] ?? null).toBeNull();
  });

  it('si alguien no vino, lo suyo pasa a las demás; sin nadie no se guarda', async () => {
    const { de } = abrir();
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Bea Gil' }));
    expect(await grupo('Ana Ruiz')).toHaveTextContent('4 habitaciones');
    await userEvent.click(screen.getByRole('checkbox', { name: 'Ana Ruiz' }));
    expect(screen.getByText('Elige al menos a una persona')).toBeInTheDocument();
    expect(screen.getByText('Elige quiénes limpian')).toBeInTheDocument();
    await guardar();
    expect(de(GUARDAR)).toHaveLength(0);
    expect(screen.getByRole('group', { name: '¿Quiénes limpian hoy?' })).toHaveFocus();
  });

  it('ya repartido, separa lo hecho y dice qué agregó la propuesta', async () => {
    const { manejadores, duenas, estados } = hotelConReparto();
    Object.assign(duenas, { '101': ANA, '102': ANA, '201': BEA });
    estados['201'] = 'limpia';
    renderizarApp('/limpieza/repartir', manejadores);
    expect(await grupo('Bea Gil')).toHaveTextContent('1 habitación, 1 ya limpia');
    // Bea ya terminó: no se le da más sin que alguien la marque.
    expect(screen.getByRole('checkbox', { name: 'Bea Gil' })).not.toBeChecked();
    expect(await grupo('Ana Ruiz')).toHaveTextContent('3 habitaciones');
    expect(
      screen.getByText('Una habitación no la tenía nadie: ya va en la propuesta.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Sin guardar · 2 por limpiar para 1 persona')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /^201/ }));
    expect(screen.getByText('Ahora la tiene Bea Gil.')).toBeInTheDocument();
  });

  it('si otra persona repartió primero, lo dice y muestra cómo quedó', async () => {
    const { duenas } = abrir();
    await grupo('Ana Ruiz');
    duenas['101'] = BEA;
    await guardar();
    expect(await screen.findByText('Otra persona repartió mientras tanto')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Ver cómo quedó' }));
    await waitFor(async () => {
      expect(
        within(await grupo('Bea Gil')).getByRole('button', { name: /^101/ }),
      ).toBeInTheDocument();
    });
    expect(screen.queryByText('Otra persona repartió mientras tanto')).not.toBeInTheDocument();
  });

  it('sin red no se pierde lo decidido, y salir pregunta', async () => {
    const { enrutador } = abrir(undefined, { [GUARDAR]: () => fallo({ tipo: 'red' }) });
    await pasar('102', 'Bea Gil');
    await guardar();
    expect(await screen.findByText('No se guardó el reparto')).toBeInTheDocument();
    expect(await grupo('Bea Gil')).toHaveTextContent('3 habitaciones');
    const confirmar = vi.spyOn(window, 'confirm').mockReturnValue(false);
    await userEvent.click(within(screen.getByRole('main')).getByRole('link', { name: 'Limpieza' }));
    await waitFor(() => {
      expect(confirmar).toHaveBeenCalledOnce();
    });
    expect(enrutador.state.location.pathname).toBe('/limpieza/repartir');
    confirmar.mockRestore();
  });
});

describe('Cuando no hay qué repartir (#89)', () => {
  const con = (cambios: object) => ({
    [REPARTO]: () =>
      exito({ fecha: '2026-12-23', pisos: [], personas: [], habitaciones: [], ...cambios }),
  });

  it('sin camareras lo explica, e invita solo quien puede', async () => {
    abrir(undefined, con({}), [...REPARTE, 'equipo.gestionar']);
    expect(await screen.findByText('Aún no hay camareras en Centro')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Invitar a alguien' })).toBeInTheDocument();
  });

  it('sin nada sucio lo dice, y el tablero no ofrece repartir', async () => {
    const personas = [{ miembroId: ANA, nombre: 'Ana Ruiz', camarera: true }];
    const { enrutador } = abrir(undefined, con({ personas }));
    expect(await screen.findByText('No hay nada que repartir')).toBeInTheDocument();
    await enrutador.navigate({ to: '/limpieza' });
    expect(await screen.findByRole('button', { name: '204, Sucia' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Repartir' })).not.toBeInTheDocument();
  });

  it('recepción no reparte ni pregunta por el reparto', async () => {
    const { de } = abrir(undefined, {}, ['estados.gestionar', 'estados.limpiar']);
    expect(
      await screen.findByText('Repartir las habitaciones es del ama de llaves'),
    ).toBeInTheDocument();
    expect(de(REPARTO)).toHaveLength(0);
  });
});
