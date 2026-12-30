import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { exito, fallo } from '@gesthor/dominio';

import { error } from './app-falsa';
import { costo, tocar } from './apoyo-cancelar';
import {
  abrirCierre,
  AL_DIA,
  ANA,
  CERRAR,
  cierreDe,
  confirmar,
  llegada,
  marcar,
  pedirCierre,
  ponerHora,
  VER,
} from './datos-cierre';
import { CANCELAR, COSTO, reservaDe } from './datos-reservas';

beforeEach(() => {
  ponerHora();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});
const OTRA = llegada(1007, { conSenales: true, habitacion: '206' });
const DOS = cierreDe({ llegadas: [ANA, OTRA] });
const DE_ANA = /^No llegó\. Corresponde cobrar \$\s48\.000, reserva 1006, Ana Gil$/;
const marcaDe = (l: typeof ANA, penalidadVista = '48000.00') => ({
  ...{ reservaId: l.reservaId, penalidadVista, senalesVistas: l.conSenales },
});
/** Lo que se lee cada vez; la última se repite. */
const enOrden = (...cierres: object[]) => {
  let vez = 0;
  return () => exito(cierres[Math.min(vez++, cierres.length - 1)]);
};

describe('marcar a quien no llegó al cerrar el día (#109)', () => {
  it('nada viene marcado, y lo que no se marca queda pendiente', async () => {
    const { de } = abrirCierre(DOS);
    for (const casilla of await screen.findAllByRole('checkbox')) expect(casilla).not.toBeChecked();
    expect(screen.getByText('2 llegadas quedan pendientes')).toBeVisible();
    const dialogo = await pedirCierre();
    expect(within(dialogo).getByText(/Quedan 2 llegadas pendientes/)).toBeVisible();
    await confirmar();
    await screen.findByText('Cerraste el martes 29 de diciembre');
    expect(de(CERRAR)[0]?.cuerpo).toMatchObject({ noLlegaron: [] });
  });

  it('dice cuánto se cobra y a quién antes de confirmar, y manda lo que se vio', async () => {
    const { de } = abrirCierre(DOS);
    await marcar(DE_ANA);
    expect(screen.getByText('1 marcada · 1 queda pendiente')).toBeVisible();
    await marcar(/reserva 1007$/);
    const dialogo = within(await pedirCierre());
    expect(dialogo.queryByText(/llegadas? queda/)).toBeNull();
    expect(dialogo.getByText(/Corresponde cobrar \$\s96\.000 en total/)).toBeVisible();
    const [primera] = dialogo.getAllByRole('listitem');
    expect(primera).toHaveTextContent(/^206 · Reserva 1007: \$\s48\.000\. Quizá sí llegó$/);
    expect(dialogo.getByText(/No se puede deshacer/)).toBeVisible();
    await confirmar();
    expect(await screen.findByText(/^2 reservas quedaron como que no llegaron/)).toBeVisible();
    expect(de(CERRAR)[0]?.cuerpo).toEqual({
      ...{ desde: '2026-12-29', hasta: '2026-12-29' },
      noLlegaron: [marcaDe(ANA), marcaDe(OTRA)],
    });
  });

  it('con el plazo vencido no se marca, pero sí se anota que llegó', async () => {
    abrirCierre(cierreDe({ llegadas: [{ ...ANA, noLlego: null }] }));
    expect(await screen.findByText('Plazo vencido')).toBeVisible();
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(screen.getByRole('link', { name: 'Sí llegó, reserva 1006, Ana Gil' })).toBeVisible();
  });

  it('ir a otra pantalla y volver conserva las marcas; la resuelta se quita', async () => {
    abrirCierre(DOS, { [VER]: enOrden(DOS, cierreDe({ llegadas: [ANA] })) });
    await marcar(DE_ANA);
    await marcar(/reserva 1007$/);
    await userEvent.click(screen.getByRole('link', { name: 'Sí llegó, reserva 1007' }));
    await waitFor(() => {
      expect(screen.queryByRole('checkbox')).toBeNull();
    });
    const pagina = within(screen.getByRole('main'));
    await userEvent.click(await pagina.findByRole('link', { name: 'Cierre del día' }));
    expect(await screen.findByText(/^Tus marcas siguen aquí/)).toBeVisible();
    expect(await screen.findByText('Reserva 1007: ya no está pendiente.')).toBeVisible();
    expect(screen.getByRole('checkbox', { name: DE_ANA })).toBeChecked();
    await tocar('Entendido');
    expect(screen.queryByText(/^Reserva 1007:/)).toBeNull();
  });

  it('al día, cada una se marca con su propia pregunta', async () => {
    const cancelable = ['no-show', 'hotel'];
    const { de } = abrirCierre(
      { ...AL_DIA, llegadas: [ANA] },
      {
        [VER]: enOrden({ ...AL_DIA, llegadas: [ANA] }, AL_DIA),
        'GET /api/v1/reservas/{reservaId}': () => exito(reservaDe({ ...ANA, cancelable })),
        [COSTO]: costo('0.00', { opciones: [{ motivo: 'no-show', penalidad: '48000.00' }] }),
        [CANCELAR]: () =>
          exito(
            reservaDe({
              ...{ ...ANA, cancelable: [] },
              cancelacion: { motivo: 'no-show', penalidad: '48000.00' },
            }),
          ),
      },
    );
    await tocar('No llegó, reserva 1006, Ana Gil');
    await tocar('Marcar que no llegó');
    expect(await screen.findByText('Reserva 1006: no llegó')).toBeVisible();
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /^No llegó, reserva/ })).toBeNull();
    });
    expect(de(CERRAR)).toHaveLength(0);
  });
});

describe('cuando algo cambió o no se sabe', () => {
  it.each([
    [
      'otro cobro',
      { noLlego: { penalidad: '60000.00', hastaCuando: '2027-01-05' } },
      /^Reserva 1006: ahora corresponde cobrar \$\s60\.000/,
    ],
    [
      'señales nuevas',
      { conSenales: true },
      'Reserva 1006: quizá sí llegó. Revísala antes de marcarla.',
    ],
    ['plazo vencido', { noLlego: null }, 'Reserva 1006: ya no se puede marcar que no llegó.'],
  ])('%s: no se cerró, se quita la marca y se dice por qué', async (_, cambio, texto) => {
    const antes = cierreDe({ llegadas: [ANA] });
    abrirCierre(antes, {
      [VER]: enOrden(antes, cierreDe({ llegadas: [{ ...ANA, ...cambio }] })),
      [CERRAR]: () => error(409, 'cierre.cambio'),
    });
    await marcar(DE_ANA);
    await pedirCierre();
    await confirmar();
    expect(await screen.findByText('Algo cambió y no se cerró nada')).toBeVisible();
    expect(await screen.findByText(texto)).toBeVisible();
    for (const casilla of screen.queryAllByRole('checkbox')) expect(casilla).not.toBeChecked();
  });

  it.each([
    ['cierre.ya_cerrado', 'Otra persona ya cerró'],
    ['cierre.nada_por_cerrar', 'Ese día todavía no termina'],
  ])('%s se explica y se vuelve a leer', async (codigo, titulo) => {
    const { de } = abrirCierre(cierreDe(), { [CERRAR]: () => error(409, codigo) });
    await pedirCierre();
    await confirmar();
    expect(await screen.findByText(titulo)).toBeVisible();
    await waitFor(() => {
      expect(de(VER).length).toBeGreaterThan(1);
    });
  });

  it('sin respuesta queda en duda: las casillas se bloquean y reintentar manda lo mismo', async () => {
    let veces = 0;
    const { de } = abrirCierre(cierreDe({ llegadas: [ANA] }), {
      [CERRAR]: () => (veces++ === 0 ? fallo({ tipo: 'red' }) : exito(AL_DIA)),
    });
    await marcar(DE_ANA);
    await pedirCierre();
    await confirmar();
    expect(await screen.findByText(/^No lo des por hecho todavía/)).toBeVisible();
    await tocar('Volver');
    expect(screen.getByRole('checkbox', { name: DE_ANA })).toBeDisabled();
    await tocar('Reintentar');
    await confirmar('Reintentar');
    expect(await screen.findByText('Cerraste el martes 29 de diciembre')).toBeVisible();
    const [uno, dos] = de(CERRAR).map((l) => l.cuerpo);
    expect(dos).toEqual(uno);
  });

  it('un toque que ya iba en camino no cierra nada', async () => {
    const { de } = abrirCierre();
    const dialogo = await pedirCierre();
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Cerrar el día' }));
    expect(de(CERRAR)).toHaveLength(0);
  });
});
