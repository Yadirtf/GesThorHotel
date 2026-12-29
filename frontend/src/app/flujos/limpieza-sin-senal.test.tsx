import 'fake-indexeddb/auto';

import axe from 'axe-core';
import { act, cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { exito, fallo } from '@gesthor/dominio';

import { error, type Manejadores, renderizarApp, SIN_SESION } from './app-falsa';
import { ANA } from './datos-equipo';
import { hotelConReparto, MARCAR, MIAS } from './datos-reparto';
import { borrarMarcas, deBea, marcasGuardadas } from './datos-sin-senal';

const SIN_CONTRASTE = { rules: { 'color-contrast': { enabled: false } } };
const espera = () => new Promise((listo) => setTimeout(listo, 420));

/** Un hotel que se queda sin señal y la recupera cuando la prueba lo dice. */
function abrir(mias: readonly string[], extra: Manejadores = {}) {
  const hotel = hotelConReparto({}, ['limpieza.propias']);
  for (const numero of mias) hotel.duenas[numero] = ANA;
  const red = { hay: true };
  const conRed: Manejadores = Object.fromEntries(
    [MIAS, MARCAR].map((clave) => [
      clave,
      (...datos: Parameters<Manejadores[string]>) =>
        red.hay ? (hotel.manejadores[clave]?.(...datos) ?? error(404)) : fallo({ tipo: 'red' }),
    ]),
  );
  const app = renderizarApp('/limpieza', { ...hotel.manejadores, ...conRed, ...extra });
  const volver = () => {
    red.hay = true;
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
  };
  return { ...hotel, ...app, red, volver };
}
async function marcar(numero: string) {
  const boton = await screen.findByRole('button', { name: `La ${numero} ya está limpia` });
  await espera();
  await userEvent.click(boton);
}

describe('Marcar la limpieza sin señal (#104)', () => {
  beforeEach(borrarMarcas);

  it('se marca igual, dice cuántas faltan y al volver la señal se envían', async () => {
    const { red, volver, estados } = abrir(['101', '204']);
    await screen.findByRole('heading', { name: 'Te faltan 2 de 2' });
    red.hay = false;
    await marcar('101');
    expect(await screen.findByText('Por enviar')).toBeInTheDocument();
    expect(await screen.findByText(/Sin señal.*1 por enviar/)).toBeInTheDocument();
    expect(screen.getByText('La 101 quedó limpia. Falta enviarla.')).toBeInTheDocument();
    await marcar('204');
    expect(await screen.findByText(/Terminaste\. Faltan 2 por enviar/)).toBeInTheDocument();
    const { violations } = await axe.run(document.body, SIN_CONTRASTE);
    expect(violations).toEqual([]);
    expect(estados['101']).toBe('sucia');
    volver();
    expect(await screen.findByText('Se enviaron 2 habitaciones')).toBeInTheDocument();
    expect(estados).toMatchObject({ '101': 'limpia', '204': 'limpia' });
    expect(screen.getByRole('button', { name: 'Deshacer la 204' })).toBeInTheDocument();
    expect(screen.queryByText('Por enviar')).not.toBeInTheDocument();
    expect(await marcasGuardadas()).toHaveLength(0);
  });

  it('si mientras tanto alguien la usó, no la deja limpia y lo dice', async () => {
    const { red, volver, estados, cambios } = abrir(['101']);
    await screen.findByRole('heading', { name: 'Te falta 1 de 1' });
    red.hay = false;
    await marcar('101');
    await screen.findByText('Por enviar');
    cambios['101'] = crypto.randomUUID();
    volver();
    expect(await screen.findByText(/La 101 volvió a quedar sucia/)).toBeInTheDocument();
    expect(estados['101']).toBe('sucia');
    await espera();
    await userEvent.click(screen.getByRole('button', { name: 'Entendido' }));
    expect(await screen.findByRole('button', { name: 'La 101 ya está limpia' })).toBeVisible();
    await waitFor(async () => {
      expect(await marcasGuardadas()).toHaveLength(0);
    });
  });

  it('marcar y deshacer sin señal cuenta como una sola habitación', async () => {
    const { red, volver, estados } = abrir(['101', '204']);
    await screen.findByRole('heading', { name: 'Te faltan 2 de 2' });
    red.hay = false;
    await marcar('101');
    await screen.findByText(/1 por enviar/);
    await espera();
    await userEvent.click(screen.getByRole('button', { name: 'Deshacer' }));
    expect(await screen.findByText(/volvió a estar sucia/)).toBeInTheDocument();
    expect(screen.getByText(/Sin señal.*1 por enviar/)).toBeInTheDocument();
    volver();
    expect(await screen.findByText('Se envió la 101')).toBeInTheDocument();
    // Sale primero la marca y detrás la que la deshace.
    await waitFor(() => {
      expect(estados['101']).toBe('sucia');
    });
  });

  it('lo de otro día no se aplica y manda a la lista de hoy', async () => {
    const { red, volver } = abrir(['101'], {
      [MARCAR]: () => (red.hay ? error(409, 'limpieza.tarea_de_otro_dia') : fallo({ tipo: 'red' })),
    });
    await screen.findByRole('heading', { name: 'Te falta 1 de 1' });
    red.hay = false;
    await marcar('101');
    await screen.findByText('Por enviar');
    expect(await marcasGuardadas()).toMatchObject([{ fecha: '2026-12-23', nuevo: 'limpia' }]);
    volver();
    expect(await screen.findByText(/Lo de la 101 era del .*no alcanzó/)).toBeInTheDocument();
  });

  it('si el servicio falla, se puede enviar ahora', async () => {
    let caido = true;
    const hotel = hotelConReparto({}, ['limpieza.propias']);
    hotel.duenas['101'] = ANA;
    renderizarApp('/limpieza', {
      ...hotel.manejadores,
      [MARCAR]: (...datos) =>
        caido ? error(503) : (hotel.manejadores[MARCAR]?.(...datos) ?? exito(undefined)),
    });
    await marcar('101');
    const enviar = await screen.findByRole('button', { name: 'Enviar ahora' });
    expect(screen.getByText(/Aún no se ha podido enviar 1/)).toBeInTheDocument();
    caido = false;
    await userEvent.click(enviar);
    await waitFor(() => {
      expect(hotel.estados['101']).toBe('limpia');
    });
  });

  it('otra persona en el mismo celular ni la ve ni la envía, y al entrar se dice sin nombres', async () => {
    const { red } = abrir(['101']);
    await screen.findByRole('heading', { name: 'Te falta 1 de 1' });
    red.hay = false;
    await marcar('101');
    await screen.findByText('Por enviar');
    cleanup();
    const { de } = renderizarApp('/limpieza', deBea());
    expect(await screen.findByText('Aún no tienes habitaciones hoy')).toBeInTheDocument();
    expect(screen.queryByText(/por enviar/i)).not.toBeInTheDocument();
    expect(de(MARCAR)).toHaveLength(0);
    cleanup();
    renderizarApp('/entrar', SIN_SESION);
    const aviso = await screen.findByText(/Hay 1 habitación por enviar guardada en este celular/);
    expect(aviso).not.toHaveTextContent(/Ana|101/);
  });

  it('al salir avisa que falta enviar y que queda guardada', async () => {
    const pregunta = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const { red } = abrir(['101']);
    await screen.findByRole('heading', { name: 'Te falta 1 de 1' });
    red.hay = false;
    await marcar('101');
    await screen.findByText('Por enviar');
    const [salir] = screen.getAllByRole('button', { name: 'Salir' });
    await userEvent.click(salir as HTMLElement);
    expect(pregunta).toHaveBeenCalledWith(expect.stringContaining('1 habitación por enviar'));
    pregunta.mockRestore();
  });
});
