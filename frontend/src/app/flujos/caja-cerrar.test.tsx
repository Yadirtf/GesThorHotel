import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { afterEach, describe, expect, it } from 'vitest';

import { exito, fallo } from '@gesthor/dominio';

import { error, type Manejadores } from './app-falsa';
import { tocar } from './apoyo-cancelar';
import { abrirApp, CERRAR, cierreDe, DE_LAURA, RUTA_CERRAR, TURNO, turnoDe } from './datos-caja';

afterEach(cleanup);

const CAMPOS = ['Efectivo en el cajón', 'Tarjeta', 'Nequi', 'Transferencia'] as const;
const escribir = async (etiqueta: string, valor: string) => {
  const campo = await screen.findByLabelText(etiqueta);
  await userEvent.clear(campo);
  await userEvent.type(campo, valor);
};
const contarTodo = async (efectivo = '300000') => {
  for (const campo of CAMPOS) await escribir(campo, campo === CAMPOS[0] ? efectivo : '0');
};
const cerrada = (porMedio: Readonly<Record<string, object>> = {}) =>
  exito({ turno: turnoDe({ cierre: cierreDe(porMedio) }), diferencias: [] });
const noCuadra = (...diferencias: readonly [string, string][]) =>
  exito({ turno: null, diferencias: diferencias.map(([medio, valor]) => ({ medio, valor })) });
const abrir = (respuestas: readonly unknown[], cambio: Manejadores = {}) => {
  let veces = 0;
  return abrirApp(RUTA_CERRAR, {
    [CERRAR]: () => respuestas[Math.min(veces++, respuestas.length - 1)] as never,
    ...cambio,
  });
};
const FALTA = { esperado: '305000.00', diferencia: '-5000.00', motivo: 'cambio-mal-dado' };

describe('contar y cerrar la caja (#97)', () => {
  it('pide los cuatro medios sin decir cuánto debería haber, y si cuadra queda cerrada', async () => {
    const { de } = abrir([cerrada()]);
    expect(await screen.findByRole('heading', { name: 'Cuenta tu caja' })).toBeVisible();
    expect(screen.queryByText(/Debería haber/)).toBeNull();
    await tocar('Cerrar caja');
    expect(screen.getByText('Escribe cuánto efectivo hay, o 0 si no hay')).toBeVisible();
    expect(screen.getByText('Escribe cuánto hubo por Nequi, o 0 si no hubo')).toBeVisible();
    expect(de(CERRAR)).toHaveLength(0);
    expect((await axe.run(document.body)).violations).toEqual([]);
    await contarTodo();
    await tocar('Cerrar caja');
    expect(await screen.findByText('Cerraste tu caja y todo cuadró')).toBeVisible();
    expect(screen.getByText(/^Dejaste \$\s300\.000 en efectivo\.$/)).toBeVisible();
    expect(de(CERRAR)[0]?.cuerpo).toEqual({
      contado: { efectivo: '300000.00', tarjeta: '0.00', nequi: '0.00', transferencia: '0.00' },
      diferencias: [],
    });
  });

  it('si falta, dice cuánto y pide por qué antes de cerrar', async () => {
    const { de } = abrir([noCuadra(['efectivo', '-5000.00']), cerrada({ efectivo: FALTA })]);
    await contarTodo();
    await tocar('Cerrar caja');
    expect(await screen.findByRole('heading', { name: 'Tu caja no cuadra' })).toBeVisible();
    const efectivo = within(screen.getByRole('region', { name: /^Efectivo: faltan \$\s5\.000$/ }));
    expect(
      efectivo.getByText(/^Contaste \$\s300\.000\. Debería haber \$\s305\.000\.$/),
    ).toBeVisible();
    expect(efectivo.queryByRole('radio', { name: 'El pago aún no aparece' })).toBeNull();
    expect((await axe.run(document.body)).violations).toEqual([]);
    await tocar('Cerrar así');
    expect(efectivo.getByText('Elige qué pasó')).toBeVisible();
    expect(de(CERRAR)).toHaveLength(1);
    await userEvent.click(efectivo.getByRole('radio', { name: 'Se dio mal un cambio' }));
    await tocar('Cerrar así');
    expect(await screen.findByText('Cerraste tu caja con 1 diferencia')).toBeVisible();
    expect(de(CERRAR)[1]?.cuerpo).toMatchObject({
      diferencias: [{ medio: 'efectivo', valor: '-5000.00', motivo: 'cambio-mal-dado' }],
    });
  });

  it('volver a contar conserva lo escrito', async () => {
    abrir([noCuadra(['efectivo', '-5000.00']), cerrada()]);
    await contarTodo();
    await tocar('Cerrar caja');
    await tocar('Volver a contar');
    expect(await screen.findByLabelText('Efectivo en el cajón')).toHaveValue('300.000');
    await escribir('Efectivo en el cajón', '305000');
    await tocar('Cerrar caja');
    expect(await screen.findByText('Cerraste tu caja y todo cuadró')).toBeVisible();
  });

  it('si entra un pago mientras explica, lo dice y solo conserva el motivo de lo que no cambió', async () => {
    abrir([
      noCuadra(['efectivo', '-5000.00'], ['nequi', '2000.00']),
      noCuadra(['efectivo', '-5000.00'], ['nequi', '1000.00']),
    ]);
    await contarTodo();
    await tocar('Cerrar caja');
    for (const grupo of await screen.findAllByRole('group', { name: '¿Qué pasó?' })) {
      await userEvent.click(within(grupo).getByRole('radio', { name: 'No sé por qué' }));
    }
    await tocar('Cerrar así');
    expect(await screen.findByText('La diferencia cambió')).toBeVisible();
    const marcados = screen.getAllByRole('radio', { name: 'No sé por qué' });
    expect(marcados.map((r) => (r as HTMLInputElement).checked)).toEqual([true, false]);
  });

  it('si un medio tapa a otro, sugiere que fue un solo pago', async () => {
    abrir([noCuadra(['efectivo', '-5000.00'], ['nequi', '5000.00'])]);
    await contarTodo();
    await tocar('Cerrar caja');
    expect(
      await screen.findByText(/Lo que falta en efectivo es lo mismo que sobra en Nequi/),
    ).toBeVisible();
    await tocar('Sí, fue eso');
    for (const motivo of screen.getAllByRole('radio', { name: 'Se anotó con otra forma de pago' }))
      expect(motivo).toBeChecked();
  });

  it('los billetes no pisan lo escrito a mano, Enter no cierra y no se pierden al volver', async () => {
    const { de } = abrir([noCuadra(['efectivo', '-5000.00'])]);
    await contarTodo();
    await userEvent.click(screen.getByText('Contar por billetes'));
    await escribir('De $ 50.000', '4{Enter}');
    expect(de(CERRAR)).toHaveLength(0);
    expect(screen.getByLabelText('Efectivo en el cajón')).toHaveValue('300.000');
    await tocar('Usar esta suma');
    expect(screen.getByLabelText('Efectivo en el cajón')).toHaveValue('200.000');
    await tocar('Cerrar caja');
    await tocar('Volver a contar');
    await escribir('De $ 20.000', '5');
    expect(screen.getByLabelText('Efectivo en el cajón')).toHaveValue('300.000');
  });

  it('cuenta por billetes y admite un medio en contra', async () => {
    const { de } = abrir([cerrada()]);
    for (const campo of CAMPOS.slice(1)) await escribir(campo, '0');
    await userEvent.click(screen.getByText('Contar por billetes'));
    await escribir('De $ 50.000', '4');
    await escribir('Monedas y billetes de $ 1.000', '3500');
    expect(screen.getByLabelText('Efectivo en el cajón')).toHaveValue('203.500');
    await userEvent.click(screen.getByText('¿Devolviste más de lo que recibiste por un medio?'));
    await userEvent.click(screen.getByLabelText('Devolví más por Nequi'));
    await escribir('Nequi: devolviste de más', '20000');
    await tocar('Cerrar caja');
    await screen.findByText(/Cerraste tu caja/);
    expect(de(CERRAR)[0]?.cuerpo).toMatchObject({
      contado: { efectivo: '203500.00', nequi: '-20000.00' },
    });
  });
});

describe('cuando algo falla al cerrar (#97)', () => {
  it('sin conexión no se sabe si quedó, y se puede reintentar', async () => {
    abrir([fallo({ tipo: 'red' }), cerrada()]);
    await contarTodo();
    await tocar('Cerrar caja');
    expect(await screen.findByText('No sabemos si quedó cerrada')).toBeVisible();
    await tocar('Cerrar caja');
    expect(await screen.findByText('Cerraste tu caja y todo cuadró')).toBeVisible();
  });

  it('si otra persona ya la cerró, muestra cómo quedó', async () => {
    let cierre: object | null = null;
    abrir([], {
      [CERRAR]: () => {
        cierre = cierreDe({ efectivo: FALTA }, { cerradaPor: { nombre: 'Pedro Ruiz' } });
        return error(409, 'caja.ya_cerrada');
      },
      [TURNO]: () => exito(turnoDe({ cierre })),
    });
    await contarTodo();
    await tocar('Cerrar caja');
    expect(await screen.findByText('Esta caja ya está cerrada')).toBeVisible();
    expect(await screen.findByText(/La cerró Pedro Ruiz/)).toBeVisible();
    expect(screen.getByText(/^Faltaron \$\s5\.000$/)).toBeVisible();
    // Lo contado ya no se pierde: sale sin preguntar.
    await userEvent.click(screen.getByRole('link', { name: 'Volver a Caja' }));
    expect(await screen.findByRole('heading', { name: 'Caja' })).toBeVisible();
  });

  it('una que no es de esta sede no se abre', async () => {
    abrir([], { [TURNO]: () => error(404, 'caja.no_encontrada') });
    expect(await screen.findByText('No encontramos esta caja')).toBeVisible();
  });

  it('la de otra persona dice de quién es', async () => {
    abrir([], { [TURNO]: () => exito(turnoDe(DE_LAURA)) });
    expect(
      await screen.findByRole('heading', { name: 'Cuenta la caja de Laura Gómez' }),
    ).toBeVisible();
  });
});
