import { cleanup, screen, within } from '@testing-library/react';
import axe from 'axe-core';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { exito } from '@gesthor/dominio';

import { error } from './app-falsa';
import { tocar } from './apoyo-cancelar';
import {
  abrirEstado,
  cuentaDe,
  DESHECHO,
  DUENO,
  ESTADO,
  estadoDe,
  pagoDe,
  retencionDe,
} from './datos-por-cobrar';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const enEscritorio = () => {
  vi.stubGlobal('matchMedia', () => ({
    ...{ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() },
  }));
};
const deuda = () => screen.findByRole('region', { name: 'Lo que debe' });
const MOVIDA = [
  retencionDe(),
  pagoDe({ deshecho: DESHECHO }),
  pagoDe(),
  cuentaDe({ id: 'c2', reservaId: 'r2', numero: 1210, cuenta: 2, sedeId: 's2', porQuien: null }),
  cuentaDe(),
];

describe('estado de cuenta de una empresa (#101)', () => {
  it('dice cuánto debe, cuánto se le puede fiar y de dónde sale', async () => {
    abrirEstado({ renglones: MOVIDA, sedes: ['Centro', 'Norte'] });
    await tocar(/Centro/);
    const debe = await deuda();
    expect(debe).toHaveTextContent(/Debe en total \$\s880\.000/);
    expect(debe).toHaveTextContent(/En Centro: \$\s380\.000/);
    expect(debe).toHaveTextContent('Plazo de 30 días desde la factura.');
    expect(debe).toHaveTextContent(/Tope \$\s1\.000\.000\. Le quedan \$\s120\.000\./);
    const lista = within(screen.getByRole('region', { name: 'Cuentas y pagos' }));
    const [retencion, anulado, pago, deNorte, deCentro] = lista.getAllByRole('listitem');
    expect(retencion).toHaveTextContent(/Retención, ReteICA.*menos − \$\s20\.000/);
    expect(anulado).toHaveTextContent(/Anulado.*por Ana Gómez · Está repetido.*No cuenta: \$/);
    expect(within(anulado as HTMLElement).queryByRole('button')).toBeNull();
    expect(pago).toHaveTextContent(/Pago, transferencia.*Centro · Laura Gómez/);
    expect(deNorte).toHaveTextContent(/Reserva 1210.*Cuenta 2.*Norte · No se sabe quién/);
    // Una reserva solo se abre en su sede.
    expect(within(deNorte as HTMLElement).queryByRole('link')).toBeNull();
    expect(within(deCentro as HTMLElement).getByRole('link')).toHaveAttribute(
      'href',
      '/reservas/r1/cuenta',
    );
    expect(screen.getByText(/No se reparten entre reservas/)).toBeVisible();
    expect((await axe.run(document.body)).violations).toEqual([]);
  });

  it('en el computador es una tabla, y los botones van con el saldo', async () => {
    enEscritorio();
    abrirEstado({ renglones: MOVIDA, sedes: ['Centro', 'Norte'] });
    await tocar(/Centro/);
    const tabla = await screen.findByRole('table', { name: 'Cuentas y pagos' });
    expect(within(tabla).getByRole('columnheader', { name: 'Sede' })).toBeVisible();
    expect(within(await deuda()).getByRole('button', { name: 'Registrar pago' })).toBeVisible();
    expect((await axe.run(document.body)).violations).toEqual([]);
  });

  it.each([
    [{ credito: null }, 'Paga al salir: no se le pasan más cuentas.'],
    [{ credito: { plazoDias: 1, cupo: null } }, 'Plazo de 1 día desde la factura.'],
    [{ credito: { plazoDias: 30, cupo: null } }, 'Sin tope.'],
    [{ credito: { plazoDias: 30, cupo: '500000.00' } }, /Llegó a su tope de \$\s500\.000/],
    [{ credito: { plazoDias: 30, cupo: '400000.00' } }, /Pasó su tope de .* por \$\s100\.000/],
    [{ enOtrasSedes: '70000.00' }, /En sedes que no ves: \$\s70\.000/],
  ])('su crédito: %o', async (estado, esperado) => {
    abrirEstado({ estado });
    expect(await screen.findByText(esperado)).toBeVisible();
  });

  it('el contador mira y no toca', async () => {
    abrirEstado({ renglones: MOVIDA, permisos: ['cartera.ver'] });
    expect(await screen.findByText(/Los pagos los registra el dueño/)).toBeVisible();
    expect(screen.queryByRole('button', { name: /Registrar|Anular/ })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Reserva 1203' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Lo que te deben las empresas' })).toBeVisible();
  });

  it('recepción no la ve, y no se pide', async () => {
    const { de } = abrirEstado({ permisos: ['reservas.gestionar', 'folios.gestionar'] });
    expect(await screen.findByText(/Esto lo ve el dueño, el administrador/)).toBeVisible();
    expect(de(ESTADO)).toHaveLength(0);
  });

  it('si aquí no debe pero en otra sede sí, dice a dónde ir', async () => {
    abrirEstado({ renglones: [cuentaDe({ sedeId: 's2' })], sedes: ['Centro', 'Norte'] });
    await tocar(/Centro/);
    expect(await screen.findByText(/En Centro no debe nada\. Para registrar/)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Registrar pago' })).toBeNull();
  });

  it('lo que recibió en su propia caja lo anula otro; el dueño sí puede', async () => {
    const renglones = [pagoDe({ enTuCaja: true }), cuentaDe()];
    abrirEstado({ renglones });
    expect(await screen.findByText(/Lo registraste tú/)).toBeVisible();
    expect(screen.queryByRole('button', { name: /^Anular/ })).toBeNull();
    cleanup();
    abrirEstado({ renglones, permisos: DUENO });
    expect(await screen.findByRole('button', { name: /^Anular el pago/ })).toBeVisible();
  });

  it('archivada: lo dice, y no se anula nada', async () => {
    abrirEstado({
      renglones: [pagoDe({ monto: '500000.00' }), cuentaDe()],
      estado: { archivada: true },
    });
    expect(await screen.findByText(/primero vuelve a usarla/)).toBeVisible();
    expect(await deuda()).toHaveTextContent('No debe nada');
    expect(screen.queryByRole('button', { name: /^(Anular|Registrar)/ })).toBeNull();
  });

  it('trae lo más antiguo de a poco, y si falla se puede reintentar', async () => {
    let falla = true;
    abrirEstado(
      {},
      {
        [ESTADO]: (_c, _p, consulta) => {
          if (!consulta?.cursor) return exito(estadoDe([pagoDe()], { siguiente: 'mas' }));
          if (falla) return error(502);
          return exito(estadoDe([cuentaDe()]));
        },
      },
    );
    await tocar('Ver más');
    expect(await screen.findByText('No pudimos traer más.')).toBeVisible();
    falla = false;
    await tocar('Reintentar');
    expect(await screen.findByText('Reserva 1203')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Ver más' })).toBeNull();
  });

  it('sin cuentas todavía lo explica, y si no existe manda a la lista', async () => {
    abrirEstado({ renglones: [] });
    expect(await screen.findByText('Aún no hay cuentas de esta empresa')).toBeVisible();
    cleanup();
    abrirEstado({}, { [ESTADO]: () => error(404) });
    expect(await screen.findByText('No encontramos esa empresa')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull();
    cleanup();
    let veces = 0;
    abrirEstado({}, { [ESTADO]: () => (++veces === 1 ? error(502) : exito(estadoDe([]))) });
    await tocar('Reintentar');
    expect(await screen.findByText('Aún no hay cuentas de esta empresa')).toBeVisible();
  });
});
