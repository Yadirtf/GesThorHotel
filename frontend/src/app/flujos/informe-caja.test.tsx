import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { exito, fallo } from '@gesthor/dominio';

import { error } from './app-falsa';
import {
  abrirInformeCaja,
  cajaDe,
  CAJAS,
  LAURA,
  LUIS,
  mediosDe,
  RESUMEN,
  resumenDe,
} from './datos-informe-caja';
import { fechas, ponerHora } from './datos-informes';

beforeEach(() => {
  ponerHora();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
const seccion = (nombre: string) => screen.findByRole('region', { name: nombre });
const con = (cambio: object) => ({ [RESUMEN]: () => exito(resumenDe(cambio)) });

describe('informe de caja (#110)', () => {
  it('desde Ocupación: qué quedó en cada forma de pago y por qué, sin sumarlas', async () => {
    const { de } = abrirInformeCaja({}, '/informes');
    const secciones = async () =>
      within(await screen.findByRole('navigation', { name: 'Informes' }));
    await userEvent.click((await secciones()).getByRole('link', { name: 'Caja' }));
    const medios = await seccion('Lo que quedó por forma de pago');
    const [efectivo, tarjeta] = within(medios).getAllByRole('listitem');
    expect(efectivo).toHaveTextContent(/^Efectivo\$\s970\.000De huéspedes\$\s900\.000/);
    expect(efectivo).toHaveTextContent(/De empresas\$\s200\.000Devuelto-\$\s50\.000/);
    expect(efectivo).toHaveTextContent(/Pagos anulados-\$\s80\.000/);
    // Lo que faltó y lo que sobró, sin restarlos.
    expect(efectivo).toHaveTextContent(/Faltó al contar\$\s5\.000Sobró al contar\$\s2\.000/);
    expect(tarjeta).toHaveTextContent(/^Tarjeta\$\s0Sin movimientos$/);
    expect(screen.queryByText(/total/i)).toBeNull();
    expect(de(RESUMEN)[0]?.consulta).toEqual({ desde: '2026-12-01', hasta: '2026-12-30' });
    const enCaja = await secciones();
    expect(enCaja.getByRole('link', { name: 'Caja' })).toHaveAttribute('aria-current', 'page');
    expect(enCaja.getByRole('link', { name: 'Ocupación' })).not.toHaveAttribute('aria-current');
  });

  it('por persona solo si son varias, en el orden que llegan', async () => {
    abrirInformeCaja();
    const personas = await seccion('Por persona');
    const titulos = within(personas).getAllByRole('heading', { level: 3 });
    expect(titulos.map((t) => t.textContent)).toEqual(['Laura Gómez', 'Luis Pérez']);
    cleanup();
    abrirInformeCaja(con({ personas: [{ persona: null, turnos: 1, medios: mediosDe() }] }));
    await seccion('Cajas cerradas');
    expect(screen.queryByRole('region', { name: 'Por persona' })).toBeNull();
  });

  it('dice cuántas siguen abiertas, sin cuánto tienen, y lo anulado de otros días', async () => {
    abrirInformeCaja(
      con({
        abiertas: { cuantas: 2, desde: '2026-12-28T12:00:00.000Z' },
        anuladoDeAntes: [
          { persona: LUIS, cuantas: 2 },
          { persona: null, cuantas: 1 },
        ],
      }),
    );
    expect(await screen.findByText('Hay 2 cajas abiertas')).toBeVisible();
    expect(screen.getByText(/^La primera se abrió el 28 de diciembre a las 7:00/)).toBeVisible();
    expect(
      screen.getByText(
        /anularon 3 pagos.*Lo hicieron Luis Pérez \(2\) y alguien que no sabemos \(1\)\. Cambian/,
      ),
    ).toBeVisible();
  });

  it('las retenciones por empresa, con su NIT y quién las anotó', async () => {
    const empresa = { companiaId: 'c1', nit: '900123456-8', razonSocial: 'Viajes del Sur SAS' };
    const retencion = { empresa, retencion: 'reteica', persona: LAURA, cuantas: 2 };
    abrirInformeCaja(
      con({
        retenciones: [{ ...retencion, vigente: '12000.00', anulado: '3000.00' }],
        hayMasRetenciones: true,
      }),
    );
    const lista = await seccion('Retenciones de empresas');
    expect(within(lista).getByRole('listitem')).toHaveTextContent(
      /ReteICA: \$\s12\.000Viajes del Sur SASNIT 900\.123\.456-8Anotada 2 veces por Laura GómezAdemás se anularon \$\s3\.000/,
    );
    expect(within(lista).getByText(/^Hay más/)).toBeVisible();
  });

  it('sin cajas cerradas lo dice y no pide la lista', async () => {
    const { de } = abrirInformeCaja(con({ personas: [], medios: mediosDe() }));
    expect(await screen.findByText('No hay cajas cerradas de estas fechas')).toBeVisible();
    expect(de(CAJAS)).toHaveLength(0);
  });

  it('ofrece sus propias fechas: hoy sí, el año no', async () => {
    const { de } = abrirInformeCaja({}, '/informes/caja?periodo=anio');
    const campo = await fechas();
    expect(campo).toHaveValue('mes');
    expect(within(campo).queryByRole('option', { name: 'Este año' })).toBeNull();
    await userEvent.selectOptions(campo, 'Ayer');
    await waitFor(() => {
      expect(de(RESUMEN).at(-1)?.consulta).toEqual({ desde: '2026-12-29', hasta: '2026-12-29' });
    });
  });
});

describe('las cajas cerradas', () => {
  it('dicen si cuadraron y lo que conviene mirar, y siguen con «Ver más»', async () => {
    const otra = cajaDe({}, { id: '70000000-0000-4000-8000-000000000002', persona: null });
    let veces = 0;
    const { de } = abrirInformeCaja({
      [CAJAS]: (_c, _p, consulta) => {
        if (consulta?.cursor === undefined) {
          const primera = cajaDe({ devolucionesDeQuienCobro: 1, anulaciones: 2 });
          return exito({ turnos: [primera], siguiente: 'c2' });
        }
        return veces++ === 0 ? fallo({ tipo: 'red' }) : exito({ turnos: [otra], siguiente: null });
      },
    });
    const lista = await seccion('Cajas cerradas');
    const ficha = await within(lista).findByRole('listitem');
    expect(ficha).toHaveTextContent(/^Laura GómezCuadróAbierta ayer a las 7:00/);
    expect(ficha).toHaveTextContent('1 devolución de una reserva en la que también cobró');
    expect(ficha).toHaveTextContent('2 anulaciones');
    await userEvent.click(within(lista).getByRole('button', { name: 'Ver más' }));
    await userEvent.click(await within(lista).findByRole('button', { name: 'Reintentar' }));
    expect(await within(lista).findByText('Alguien que ya no está en el equipo')).toBeVisible();
    expect(within(lista).queryByRole('button', { name: 'Ver más' })).toBeNull();
    expect(de(CAJAS).at(-1)?.consulta).toMatchObject({ cursor: 'c2', desde: '2026-12-01' });
  });

  it('si la lista falla, las cifras siguen; «Actualizar» vuelve a pedir las dos', async () => {
    let veces = 0;
    const { de } = abrirInformeCaja({
      [CAJAS]: () => (veces++ === 0 ? error(503) : exito({ turnos: [cajaDe()], siguiente: null })),
    });
    expect(await screen.findByText('El informe se está demorando')).toBeVisible();
    expect(await seccion('Lo que quedó por forma de pago')).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'Actualizar' }));
    expect(await screen.findByRole('link', { name: /^Ver caja de Laura Gómez/ })).toBeVisible();
    expect(de(RESUMEN)).toHaveLength(2);
  });

  it('«Actualizar» deja solo la primera página, y sin permiso no queda ninguna', async () => {
    let sinPermiso = false;
    const { de } = abrirInformeCaja({
      [CAJAS]: (_c, _p, consulta) =>
        sinPermiso
          ? error(403)
          : exito({
              turnos: [cajaDe({}, { id: consulta?.cursor === undefined ? 'u1' : 'u2' })],
              siguiente: consulta?.cursor === undefined ? 'c2' : null,
            }),
    });
    const fichas = () => screen.findAllByRole('link', { name: /^Ver caja de/ });
    await userEvent.click(await screen.findByRole('button', { name: 'Ver más' }));
    await waitFor(async () => {
      expect(await fichas()).toHaveLength(2);
    });
    await userEvent.click(screen.getByRole('button', { name: 'Actualizar' }));
    await waitFor(() => {
      expect(de(CAJAS)).toHaveLength(3);
    });
    expect(await fichas()).toHaveLength(1);
    sinPermiso = true;
    await userEvent.click(await screen.findByRole('button', { name: 'Ver más' }));
    expect(await screen.findByText('Ya no puedes ver este informe')).toBeVisible();
    expect(screen.queryByRole('link', { name: /^Ver caja de/ })).toBeNull();
  });

  it('al irse a mitad de una relectura no se piden las demás páginas', async () => {
    let soltar: (() => void) | undefined;
    let retener = false;
    const { de, enrutador } = abrirInformeCaja({
      [CAJAS]: async (_c, _p, consulta) => {
        const primera = consulta?.cursor === undefined;
        if (retener) await new Promise<void>((listo) => (soltar = listo));
        return exito({
          turnos: [cajaDe({}, { id: primera ? 'u1' : 'u2' })],
          siguiente: primera ? 'c2' : null,
        });
      },
    });
    await userEvent.click(await screen.findByRole('button', { name: 'Ver más' }));
    await waitFor(() => {
      expect(screen.getAllByRole('link', { name: /^Ver caja de/ })).toHaveLength(2);
    });
    await enrutador.navigate({ to: '/informes' });
    retener = true;
    await enrutador.navigate({ to: '/informes/caja' });
    await waitFor(() => {
      expect(de(CAJAS)).toHaveLength(3);
    });
    await enrutador.navigate({ to: '/informes' });
    await screen.findByText('Lo que ya pasó');
    soltar?.();
    await new Promise((listo) => setTimeout(listo, 50));
    expect(de(CAJAS)).toHaveLength(3);
  });

  it('sin el permiso no se pide nada', async () => {
    const { de } = abrirInformeCaja({}, '/informes/caja', ['folios.gestionar']);
    expect(await screen.findByText(/^Los informes son del dueño/)).toBeVisible();
    expect(de(RESUMEN)).toHaveLength(0);
  });
});
