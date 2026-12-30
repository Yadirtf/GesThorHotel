import axe from 'axe-core';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { fallo } from '@gesthor/dominio';

import { renderizarApp } from './app-falsa';
import { ANA } from './datos-equipo';
import { idDe, TABLERO } from './datos-limpieza';
import { hotelConReparto, MARCAR, REPARTO } from './datos-reparto';

/** jsdom no calcula estilos: el contraste se prueba aparte. */
const SIN_CONTRASTE = { rules: { 'color-contrast': { enabled: false } } };
const lista = () => new Promise((listo) => setTimeout(listo, 420));
const boton = (numero: string) =>
  screen.findByRole('button', { name: `La ${numero} ya está limpia` });

function abrir(mias: readonly string[], extra: Parameters<typeof hotelConReparto>[0] = {}) {
  const { duenas, estados, salieron, manejadores } = hotelConReparto(extra, ['limpieza.propias']);
  for (const numero of mias) duenas[numero] = ANA;
  return { duenas, estados, salieron, ...renderizarApp('/limpieza', manejadores) };
}

describe('Las habitaciones de quien limpia (#89)', () => {
  it('ve solo las suyas, y con un toque queda limpia sin cambiar de lugar', async () => {
    const { de } = abrir(['101', '204', '205']);
    expect(await screen.findByRole('heading', { name: 'Te faltan 2 de 2' })).toBeVisible();
    expect(screen.queryByText('102')).not.toBeInTheDocument();
    expect(screen.getByText('Fuera de servicio')).toBeInTheDocument();
    const { violations } = await axe.run(document.body, SIN_CONTRASTE);
    expect(violations).toEqual([]);
    await lista();
    await userEvent.click(await boton('101'));
    expect(await screen.findByText('La 101 quedó limpia')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Te falta 1 de 2' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Piso 1' })).toBeInTheDocument();
    expect(document.activeElement).toHaveTextContent('101Limpia');
    expect(de(MARCAR)[0]).toMatchObject({
      cuerpo: { estado: 'limpia', sobre: null, fecha: '2026-12-23' },
      parametros: { habitacionId: idDe('101') },
    });
    expect(de(TABLERO)).toHaveLength(0);
    expect(de(REPARTO)).toHaveLength(0);
  });

  it('dice cuándo ya se puede entrar porque el huésped salió (#102)', async () => {
    const { salieron } = abrir(['101']);
    expect(await boton('101')).toBeVisible();
    expect(screen.queryByText(/Ya salió/)).toBeNull();
    salieron.add('101');
    window.dispatchEvent(new Event('visibilitychange'));
    expect(await screen.findByText('Ya salió: se puede entrar')).toBeVisible();
  });

  it('se deshace, y al terminar todas lo dice', async () => {
    abrir(['101']);
    await boton('101');
    await lista();
    await userEvent.click(await boton('101'));
    expect(await screen.findByText('Terminaste por ahora')).toBeInTheDocument();
    expect(screen.getByText('La 101 quedó limpia. Terminaste por ahora.')).toBeInTheDocument();
    await lista();
    await userEvent.click(screen.getByRole('button', { name: 'Deshacer' }));
    expect(await boton('101')).toBeInTheDocument();
    expect(screen.queryByText('Terminaste por ahora')).not.toBeInTheDocument();
  });

  it('sin habitaciones lo explica', async () => {
    abrir([]);
    expect(await screen.findByText('Aún no tienes habitaciones hoy')).toBeInTheDocument();
  });

  it('si se la pasaron a otra persona, lo dice y desaparece', async () => {
    const { duenas } = abrir(['101', '204']);
    await boton('101');
    await lista();
    duenas['101'] = null;
    await userEvent.click(await boton('101'));
    expect(await screen.findByText(/La 101 ya no está en tu lista/)).toBeInTheDocument();
    await waitFor(() => {
      expect(
        screen.queryByRole('button', { name: 'La 101 ya está limpia' }),
      ).not.toBeInTheDocument();
    });
  });

  it('si el celular no deja guardar y no hay señal, lo dice y se puede reintentar', async () => {
    abrir(['101'], { [MARCAR]: () => fallo({ tipo: 'red' }) });
    await boton('101');
    await lista();
    await userEvent.click(await boton('101'));
    expect(await screen.findByText(/La 101 no quedó guardada/)).toBeInTheDocument();
    expect(screen.getByText('Sin guardar')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeInTheDocument();
  });
});
