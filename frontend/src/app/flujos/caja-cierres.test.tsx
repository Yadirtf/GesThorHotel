import { cleanup, screen, within } from '@testing-library/react';
import axe from 'axe-core';
import { afterEach, describe, expect, it } from 'vitest';

import { exito } from '@gesthor/dominio';

import { error } from './app-falsa';
import { tocar } from './apoyo-cancelar';
import { abrirApp, cierreDe, DE_LAURA, haceHoras, TURNOS, turnoDe } from './datos-caja';

afterEach(cleanup);

const FALTA = { diferencia: '-5000.00', esperado: '305000.00', motivo: 'cambio-mal-dado' };
const cerrado = (id: string, porMedio = {}, cambio: object = {}) =>
  turnoDe({ id, cierre: cierreDe(porMedio), ...cambio });
const segun =
  (abiertas: readonly object[], cerradas: readonly object[]) =>
  (_c: unknown, _p: unknown, consulta?: Readonly<Record<string, string>>) =>
    exito({
      turnos: consulta?.['estado'] === 'abiertas' ? abiertas : cerradas,
      siguiente: null,
    });

describe('los cierres de caja (#97)', () => {
  it('quien cobra ve los suyos, con lo que faltó y por qué', async () => {
    const { de } = abrirApp('/caja', {
      [TURNOS]: segun(
        [],
        [
          cerrado('a'),
          cerrado('b', { efectivo: { ...FALTA, anuladoDespues: '-10000.00' } }),
          cerrado('c', { efectivo: FALTA, nequi: { diferencia: '5000.00' } }),
        ],
      ),
    });
    const lista = within(await screen.findByRole('list', { name: 'Mis cierres de caja' }));
    expect(lista.getByText('Cuadró')).toBeVisible();
    expect(lista.getByText('2 diferencias')).toBeVisible();
    expect(lista.getByText(/^Faltaron \$\s5\.000 en efectivo$/)).toBeVisible();
    // Las abiertas de los demás son para quien supervisa.
    expect(de(TURNOS).every(({ consulta }) => consulta?.['estado'] === 'cerradas')).toBe(true);
    const [, conFalta] = lista.getAllByRole('button', { name: /^Ver cierre de Ana Gómez/ });
    conFalta?.click();
    const dialogo = within(await screen.findByRole('dialog', { name: 'Caja de Ana Gómez' }));
    expect(dialogo.getByText(/Se dio mal un cambio\./)).toBeVisible();
    expect(dialogo.getByText(/se anularon pagos por \$\s10\.000/)).toBeVisible();
    expect((await axe.run(document.body)).violations).toEqual([]);
  });

  it('sin cierres lo dice, y si no se puede leer deja reintentar', async () => {
    let veces = 0;
    abrirApp('/caja', {
      [TURNOS]: () => (veces++ === 0 ? error(500) : exito({ turnos: [], siguiente: null })),
    });
    await tocar('Reintentar');
    expect(await screen.findByText('Aún no hay cierres')).toBeVisible();
  });

  it('trae más cuando hay', async () => {
    abrirApp('/caja', {
      [TURNOS]: (_c, _p, consulta) =>
        consulta?.['cursor']
          ? exito({ turnos: [cerrado('b', { efectivo: FALTA })], siguiente: null })
          : exito({ turnos: [cerrado('a')], siguiente: 'mas' }),
    });
    await tocar('Ver más');
    expect(await screen.findByText(/^Faltaron/)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Ver más' })).toBeNull();
  });
});

describe('quien supervisa la caja (#97)', () => {
  it('ve las abiertas de los demás y puede cerrar una olvidada', async () => {
    const olvidada = turnoDe({ ...DE_LAURA, abiertaEn: haceHoras(20) });
    abrirApp('/caja', { [TURNOS]: segun([olvidada, turnoDe({ id: 'mia' })], [cerrado('a')]) }, [
      'caja.supervisar',
    ]);
    const abiertas = within(
      await screen.findByRole('list', { name: 'Cajas abiertas de otras personas' }),
    );
    expect(abiertas.getAllByRole('listitem')).toHaveLength(1);
    expect(abiertas.getByText('Laura Gómez')).toBeVisible();
    expect(abiertas.getByText('Más de 16 horas')).toBeVisible();
    expect(abiertas.getByRole('link', { name: 'Contar y cerrar' })).toBeVisible();
    expect(await screen.findByRole('heading', { name: 'Cierres' })).toBeVisible();
  });
});
