import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { afterEach, describe, expect, it } from 'vitest';

import { exito } from '@gesthor/dominio';

import { error, type Manejadores, renderizarApp } from './app-falsa';
import { tocar } from './apoyo-cancelar';
import { idDe, UNA, VIAJES } from './datos-companias';
import { conDeuda, DEUDORAS, ESTADO } from './datos-por-cobrar';

afterEach(cleanup);

const deben = (hayMas = false): Manejadores => ({
  [DEUDORAS]: () =>
    exito({
      empresas: [
        { companiaId: VIAJES.companiaId, razonSocial: VIAJES.razonSocial, saldo: '500000.00' },
        { companiaId: idDe(9), razonSocial: 'Petróleos Sur', saldo: '0.00' },
      ],
      hayMas,
    }),
});
const CONTADOR = { permisos: ['cartera.ver'] };

describe('las empresas que le deben al hotel (#101)', () => {
  it('en la lista de empresas se ve cuánto debe cada una, y se filtran', async () => {
    renderizarApp('/empresas', conDeuda({}, deben()));
    expect(await screen.findByText(/^Debe \$\s500\.000$/)).toBeVisible();
    expect(
      screen.getByRole('link', { name: `Estado de cuenta de ${VIAJES.razonSocial}` }),
    ).toHaveAttribute('href', `/empresas/${VIAJES.companiaId}/cuenta`);
    expect(screen.queryByRole('radio', { name: 'Archivadas' })).toBeNull();
    await userEvent.click(await screen.findByRole('radio', { name: 'Te deben' }));
    expect(await screen.findByText(/^Te deben en total \$\s500\.000$/)).toBeVisible();
    const lista = within(screen.getByRole('list', { name: 'Lo que debe cada empresa' }));
    expect(lista.getAllByRole('listitem')[1]).toHaveTextContent('Petróleos SurNo debe nada');
    expect((await axe.run(document.body)).violations).toEqual([]);
  });

  it('si no se sabe cuánto deben, lo dice en vez de callar', async () => {
    let veces = 0;
    renderizarApp(
      '/empresas',
      conDeuda(
        {},
        { [DEUDORAS]: () => (++veces === 1 ? error(502) : exito({ empresas: [], hayMas: false })) },
      ),
    );
    expect(await screen.findByText('No pudimos traer lo que te deben')).toBeVisible();
    expect(await screen.findByText(VIAJES.razonSocial)).toBeVisible();
    await tocar('Reintentar');
    await userEvent.click(await screen.findByRole('radio', { name: 'Te deben' }));
    expect(await screen.findByText('Ninguna empresa te debe')).toBeVisible();
  });

  it('si no se pudo volver a leer, lo dice y sigue mostrando lo de antes', async () => {
    let cae = false;
    const { [DEUDORAS]: bien } = deben(true);
    renderizarApp(
      '/empresas',
      conDeuda({}, { [DEUDORAS]: (...de) => (cae ? error(502) : bien?.(...de)) } as Manejadores),
    );
    await userEvent.click(await screen.findByRole('radio', { name: 'Te deben' }));
    expect(await screen.findByText(/Las demás búscalas en Activas\.$/)).toBeVisible();
    cae = true;
    window.dispatchEvent(new Event('visibilitychange'));
    expect(await screen.findByText('No pudimos actualizar lo que te deben')).toBeVisible();
    expect(screen.getByText(/^Debe \$\s500\.000$/)).toBeVisible();
  });

  it('quien no ve las cuentas no las pide ni ve el filtro', async () => {
    const { de } = renderizarApp('/empresas', conDeuda({ permisos: ['companias.gestionar'] }));
    expect(await screen.findByText(VIAJES.razonSocial)).toBeVisible();
    expect(de(DEUDORAS)).toHaveLength(0);
    expect(screen.queryByRole('radio', { name: 'Te deben' })).toBeNull();
  });

  it('el contador solo ve lo que deben, y entra a cada cuenta', async () => {
    const { de } = renderizarApp('/empresas', conDeuda(CONTADOR, deben(true)));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Lo que te deben las empresas' }),
    ).toBeVisible();
    expect(await screen.findByText('Estas son las 100 que más te deben.')).toBeVisible();
    expect(screen.queryByText(/en total/)).toBeNull();
    expect(screen.queryByRole('link', { name: /Editar|Registrar/ })).toBeNull();
    expect(de('POST /api/v1/companias/busquedas')).toHaveLength(0);
    screen.getByRole('link', { name: `Estado de cuenta de ${VIAJES.razonSocial}` }).click();
    expect(await screen.findByRole('region', { name: 'Lo que debe' })).toBeVisible();
    expect(de(ESTADO)).toHaveLength(1);
  });

  it('en la ficha de la empresa está cuánto debe, y no se archiva si debe', async () => {
    renderizarApp(
      `/empresas/${VIAJES.companiaId}`,
      conDeuda({}, { [`POST ${UNA}/archivar`]: () => error(409, 'compania.con_saldo') }),
    );
    const tarjeta = await screen.findByRole('region', { name: 'Estado de cuenta' });
    expect(await within(tarjeta).findByText(/^Debe \$\s500\.000$/)).toBeVisible();
    expect(within(tarjeta).getByRole('link', { name: 'Ver estado de cuenta' })).toBeVisible();
    await tocar('Archivar empresa');
    expect(await screen.findByText('Todavía te debe')).toBeVisible();
    expect(screen.getByText('No se puede archivar hasta que quede en cero.')).toBeVisible();
  });
});
