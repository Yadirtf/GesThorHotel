import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { exito } from '@gesthor/dominio';

import { type Manejadores, renderizarApp } from './app-falsa';
import { equipo } from './datos-equipo';
import { CENTRO, PISO_1, sedeViva } from './datos-habitaciones';
import { ENVIAR, ID, importacion, LISTA, ULTIMA, VER } from './datos-importar';
import { EQUIPO, hotel, INVENTARIO, OPERANDO, TARIFAS } from './datos-primer-dia';
import { SIN_TARIFAS } from './datos-tarifas';

/** Para que el inventario lo ponga `sedeViva`, que recuerda lo que se agrega. */
const sinInventario = (manejadores: Manejadores): Manejadores =>
  Object.fromEntries(Object.entries(manejadores).filter(([clave]) => clave !== INVENTARIO));

describe('De un paso al siguiente (#91)', () => {
  it('al agregar habitaciones se sigue con los precios', async () => {
    renderizarApp('/habitaciones/agregar', {
      ...sedeViva({ ...CENTRO, habitaciones: [] }),
      ...sinInventario(hotel()),
    });
    await userEvent.selectOptions(await screen.findByRole('combobox', { name: /^Piso/ }), PISO_1);
    await userEvent.clear(screen.getByRole('textbox', { name: /Desde/ }));
    await userEvent.type(screen.getByRole('textbox', { name: /Desde/ }), '101');
    await userEvent.type(screen.getByRole('textbox', { name: /Hasta/ }), '103');
    await userEvent.click(screen.getByRole('button', { name: 'Agregar 3 habitaciones' }));
    expect(await screen.findByRole('link', { name: 'Seguir con los precios' })).toHaveAttribute(
      'href',
      '/tarifas/precios',
    );
  });

  it.each([
    ['falta equipo', {}, 'Invitar a mi equipo', '/equipo/invitar'],
    ['ya está todo', { [EQUIPO]: () => exito(equipo) }, 'Crear una reserva', '/reservas/nueva'],
  ])('al guardar precios, si %s', async (_caso, extra, texto, ruta) => {
    renderizarApp('/tarifas', hotel({ ...OPERANDO, ...extra }), {
      tarifasHecho: 'Guardaste el precio normal',
    });
    expect(await screen.findByRole('link', { name: texto })).toHaveAttribute('href', ruta);
  });

  it.each([{}, { [EQUIPO]: () => exito(equipo) }])(
    'con precios a medias sigue con los que faltan, haya equipo o no',
    async (extra) => {
      renderizarApp(
        '/tarifas',
        hotel({ ...OPERANDO, [TARIFAS]: () => exito(SIN_TARIFAS), ...extra }),
        {
          tarifasHecho: 'Creaste la temporada',
        },
      );
      expect(
        await screen.findByRole('link', { name: 'Poner los precios que faltan' }),
      ).toHaveAttribute('href', '/tarifas/precios');
    },
  );

  it('tras el Excel, «Listo» espera a las habitaciones: el botón no cambia bajo el dedo', async () => {
    let entregar = () => {};
    const llego = new Promise<void>((resolver) => {
      entregar = resolver;
    });
    let lecturas = 0;
    renderizarApp('/', {
      ...hotel(),
      [ENVIAR]: () => exito(importacion()),
      [VER]: () => exito(importacion(LISTA)),
      [ULTIMA]: () => exito({ importacion: null }),
      [INVENTARIO]: async () => {
        lecturas += 1;
        if (lecturas === 1) return exito({ ...CENTRO, habitaciones: [] });
        await llego;
        return exito(CENTRO);
      },
    }).enrutador.history.push(`/habitaciones/importar?importacion=${ID}`);
    await waitFor(() => {
      expect(lecturas).toBeGreaterThan(1);
    });
    expect(screen.queryByText(/^Listo\. Creaste/)).not.toBeInTheDocument();
    entregar();
    expect(await screen.findByText('Listo. Creaste 2 habitaciones')).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Seguir con los precios' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Invitar a mi equipo' })).not.toBeInTheDocument();
  });

  it.each(['/tarifas/precios', '/tarifas/temporadas/nueva'])(
    '%s sin habitaciones lleva a crearlas',
    async (ruta) => {
      renderizarApp(ruta, hotel());
      expect(await screen.findByText('Primero crea tus habitaciones')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Crear mis habitaciones' })).toHaveAttribute(
        'href',
        '/habitaciones/agregar',
      );
    },
  );
});
