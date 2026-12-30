import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { exito, fallo } from '@gesthor/dominio';

import { error, renderizarApp } from './app-falsa';
import {
  abrirInformes,
  cifras,
  conInformes,
  informeDe,
  OCUPACION,
  ponerHora,
} from './datos-informes';

beforeEach(() => {
  ponerHora();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
const con = (informe: object) => ({ [OCUPACION]: () => exito(informe) });
const DICIEMBRE = ['2026-12-01', '2026-12-31'] as const;
const tarjeta = async (titulo: string) =>
  (await screen.findByRole('heading', { name: titulo })).closest('section') as HTMLElement;

describe('ocupación e ingresos (#110)', () => {
  it('desde el menú: lo que pasó y lo vendido por aparte, en palabras y con la sigla', async () => {
    const { de } = renderizarApp('/', conInformes());
    await userEvent.click(await screen.findByRole('link', { name: 'Informes' }));
    const paso = await tarjeta('Lo que ya pasó');
    expect(paso).toHaveTextContent('Del 1 al 29 de diciembre');
    expect(paso).toHaveTextContent(/45,5\s%/);
    expect(paso).toHaveTextContent('Se vendieron 132 de 290 noches disponibles');
    expect(paso).toHaveTextContent(/Ingreso por habitaciones\$\s13\.200\.000/);
    expect(paso).toHaveTextContent(/Precio promedio por noche · ADR\$\s100\.000/);
    expect(paso).toHaveTextContent(/Ingreso por habitación disponible · RevPAR\$\s45\.517/);
    const vendido = await tarjeta('Lo que ya está vendido');
    expect(vendido).toHaveTextContent('Del 30 al 31 de diciembre');
    expect(vendido).toHaveTextContent(/40\s%/);
    expect(vendido).not.toHaveTextContent('RevPAR');
    expect(de(OCUPACION)[0]?.consulta).toEqual({ desde: DICIEMBRE[0], hasta: DICIEMBRE[1] });
    expect(screen.getByText(/^Calculado a las 10:00/)).toBeVisible();
    expect(screen.queryByText(/actualiza sol|te falta/i)).toBeNull();
  });

  it('día por día, con su nota; sin ventas hay una raya y nunca cero pesos', async () => {
    const informe = informeDe(...DICIEMBRE);
    const sinVentas = cifras({ habitaciones: 10, ocupacion: '0.0', revpar: '0.00' });
    const dias = informe.dias.map((d, i) => (i === 2 ? { ...d, ...sinVentas } : d));
    abrirInformes('/informes', con({ ...informe, dias }));
    await userEvent.click(await screen.findByText('Ver día por día'));
    const filas = screen.getAllByRole('listitem').filter((li) => /\(ADR\)/.test(li.textContent));
    expect(filas).toHaveLength(31);
    expect(filas[4]).toHaveTextContent(/Sábado 5 de diciembre80\s%8 de 10 habitaciones/);
    expect(filas[2]).toHaveTextContent('Precio promedio (ADR)—Sin ventas');
    expect(within(filas[30] as HTMLElement).getByText('Por venir')).toBeVisible();
    // Hay cuatro sábados iguales: no se nombra uno.
    expect(screen.queryByText(/más lleno/)).toBeNull();
  });

  it('dice lo que matiza las cifras solo cuando hace falta', async () => {
    const base = informeDe(...DICIEMBRE, {}, '2026-12-14');
    abrirInformes(
      '/informes',
      con({
        ...{ ...base, sinCerrar: 1, cobrosPorCancelar: '320000.00' },
        cumplido: { ...base.cumplido, sinLlegada: 4 },
      }),
    );
    expect(
      await screen.findByText(/^4 noches vendidas son de reservas sin check-in/),
    ).toBeVisible();
    expect(screen.getByText(/^La ocupación de 1 día es un estimado/)).toBeVisible();
    expect(screen.getByText(/^Aparte, \$\s320\.000 por cancelar tarde/)).toBeVisible();
    expect(screen.getByText('No hay datos antes del 14 de diciembre.')).toBeVisible();
    expect(await tarjeta('Lo que ya pasó')).toHaveTextContent('Del 14 al 29 de diciembre');
  });

  it('sin datos ofrece volver a este mes; sin habitaciones lo dice', async () => {
    const { enrutador } = abrirInformes('/informes?periodo=mes-pasado', {
      [OCUPACION]: (_c, _p, consulta) =>
        exito(
          consulta?.desde === '2026-11-01'
            ? informeDe('2026-11-01', '2026-11-30', {}, '2026-12-01')
            : informeDe(...DICIEMBRE, { cumplido: cifras(), porVenir: cifras() }),
        ),
    });
    expect(await screen.findByText('No hay datos en estas fechas')).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'Ver este mes' }));
    expect(await screen.findByText('Aún no hay habitaciones en esta sede')).toBeVisible();
    expect(screen.getByText(/el dueño o el administrador las agreguen/)).toBeVisible();
    expect(enrutador.state.location.search).toEqual({});
    expect(screen.queryByRole('button', { name: 'Ver este mes' })).toBeNull();
  });
});

describe('cuando no se puede leer', () => {
  it.each([
    ['ocupado', error(503), 'El informe se está demorando'],
    [
      'sin respuesta a tiempo',
      fallo({ tipo: 'tiempo-agotado' as const, tiempoLimiteMs: 1 }),
      'demorando',
    ],
    ['sin señal', fallo({ tipo: 'red' as const }), 'Revisa tu internet'],
    ['muy seguido', error(429), 'Espera un minuto'],
  ] as const)('%s: lo explica y deja reintentar', async (_, respuesta, texto) => {
    let veces = 0;
    abrirInformes('/informes', {
      [OCUPACION]: () => (veces++ === 0 ? respuesta : exito(informeDe(...DICIEMBRE))),
    });
    expect(await screen.findByRole('alert')).toHaveTextContent(texto);
    expect(veces).toBe(1);
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await tarjeta('Lo que ya pasó')).toBeVisible();
  });

  it('si falla al actualizar, las cifras siguen y dice de cuándo son', async () => {
    let veces = 0;
    abrirInformes('/informes', {
      [OCUPACION]: () => (veces++ === 0 ? exito(informeDe(...DICIEMBRE)) : fallo({ tipo: 'red' })),
    });
    await userEvent.click(await screen.findByRole('button', { name: 'Actualizar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /Revisa tu internet.*ves lo de las 10:00/,
    );
    expect(await tarjeta('Lo que ya pasó')).toBeVisible();
  });

  it('sin el permiso no se pide nada', async () => {
    const { de } = renderizarApp('/informes', conInformes({}, ['reservas.gestionar']));
    expect(
      await screen.findByText('Los informes son del dueño, el administrador y el contador'),
    ).toBeVisible();
    await waitFor(() => {
      expect(de(OCUPACION)).toHaveLength(0);
    });
    expect(screen.queryByRole('link', { name: 'Informes' })).toBeNull();
  });
});
