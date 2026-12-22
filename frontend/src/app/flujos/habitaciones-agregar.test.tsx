import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { describe, expect, it } from 'vitest';

import { fallo } from '@gesthor/dominio';

import { error, renderizarApp } from './app-falsa';
import { CENTRO, DOBLE, PISO_1, sedeViva } from './datos-habitaciones';

const AGREGAR = 'POST /api/v1/habitaciones';
interface LoteEnviado {
  tipoId: string;
  piso: { pisoId: string; nombre?: string } | null;
  habitaciones: { habitacionId: string; numero: string }[];
}
const caja = (name: RegExp) => screen.getByRole('textbox', { name });
const numeros = (cuerpo: unknown) => (cuerpo as LoteEnviado).habitaciones.map((h) => h.numero);

describe('Agregar habitaciones', () => {
  it('la primera vez: describe el tipo, agrega el piso 1 y sigue con el 2 ya propuesto', async () => {
    const { de } = renderizarApp('/habitaciones', sedeViva());
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole('link', { name: 'Crear mis habitaciones' }));
    expect(
      await screen.findByRole('heading', { name: '¿Cómo es la habitación?' }),
    ).toBeInTheDocument();
    await usuario.click(screen.getByRole('button', { name: /Matrimonial/ }));
    await usuario.click(screen.getByRole('button', { name: 'Guardar y seguir' }));
    expect(await screen.findByText('Paso 2 de 2')).toBeInTheDocument();
    expect(de('POST /api/v1/tipos-habitacion')[0]?.cuerpo).toMatchObject({
      nombre: 'Matrimonial',
      capacidad: 2,
      camas: { doble: 1 },
      amenidades: [],
    });
    expect(caja(/Nombre del piso/)).toHaveValue('Piso 1');
    expect(caja(/Desde/)).toHaveValue('101');
    await usuario.type(caja(/Hasta/), '105');
    await usuario.click(screen.getByRole('checkbox', { name: '103' }));
    await usuario.click(screen.getByRole('button', { name: 'Agregar 4 habitaciones' }));
    expect(
      await screen.findByRole('heading', { name: 'Listo. Agregaste 4 habitaciones a Piso 1' }),
    ).toBeInTheDocument();
    const primero = de(AGREGAR)[0]?.cuerpo as LoteEnviado;
    expect(primero.piso?.nombre).toBe('Piso 1');
    expect(numeros(primero)).toEqual(['101', '102', '104', '105']);

    await usuario.click(screen.getByRole('button', { name: 'Agregar las del Piso 2' }));
    expect(caja(/Nombre del piso/)).toHaveValue('Piso 2');
    expect(caja(/Desde/)).toHaveValue('201');
    expect(caja(/Hasta/)).toHaveValue('205');
    await usuario.click(screen.getByRole('button', { name: 'Agregar 5 habitaciones' }));
    await usuario.click(await screen.findByRole('link', { name: 'Ver las habitaciones' }));
    const piso2 = await screen.findByRole('list', { name: 'Habitaciones: Piso 2' });
    expect(within(piso2).getAllByRole('listitem')).toHaveLength(5);
  });

  it('en un piso que ya existe sigue la numeración y no toca las que ya están', async () => {
    const { de } = renderizarApp('/habitaciones/agregar', sedeViva(CENTRO));
    const usuario = userEvent.setup();
    await usuario.selectOptions(await screen.findByRole('combobox', { name: /^Piso/ }), PISO_1);
    expect(caja(/Desde/)).toHaveValue('103');
    await usuario.clear(caja(/Desde/));
    await usuario.type(caja(/Desde/), '101');
    await usuario.type(caja(/Hasta/), '104');
    expect(screen.getByRole('checkbox', { name: '101 ya existe' })).toBeDisabled();
    expect(screen.getByText(/2 ya existen y no se tocan/)).toBeInTheDocument();
    await usuario.click(screen.getByRole('button', { name: 'Agregar 2 habitaciones' }));
    await screen.findByRole('heading', { name: 'Listo. Agregaste 2 habitaciones a Piso 1' });
    expect(de(AGREGAR)[0]?.cuerpo).toMatchObject({ tipoId: DOBLE, piso: { pisoId: PISO_1 } });
    expect((de(AGREGAR)[0]?.cuerpo as LoteEnviado).piso).not.toHaveProperty('nombre');
    expect(numeros(de(AGREGAR)[0]?.cuerpo)).toEqual(['103', '104']);
  });

  it('marca lo que falta sin ir a la red y enfoca el primer error', async () => {
    const { de } = renderizarApp('/habitaciones/agregar', sedeViva(CENTRO));
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole('button', { name: 'Agregar habitaciones' }));
    const piso = screen.getByRole('combobox', { name: /^Piso/ });
    expect(piso).toBeInvalid();
    await expect.poll(() => document.activeElement).toBe(piso);
    await usuario.selectOptions(piso, PISO_1);
    await usuario.type(caja(/Hasta/), 'B9');
    await usuario.click(screen.getByRole('button', { name: 'Agregar habitaciones' }));
    expect(caja(/Hasta/)).toBeInvalid();
    expect(de(AGREGAR)).toHaveLength(0);
  });

  it('avisa del rango al salir del campo, sin esperar a enviar', async () => {
    renderizarApp('/habitaciones/agregar', sedeViva(CENTRO));
    const usuario = userEvent.setup();
    await usuario.selectOptions(await screen.findByRole('combobox', { name: /^Piso/ }), PISO_1);
    await usuario.type(caja(/Hasta/), '1');
    expect(caja(/Hasta/)).toBeValid();
    await usuario.tab();
    expect(caja(/Hasta/)).toBeInvalid();
    expect(screen.getByText('Corrige el rango para ver las habitaciones.')).toBeInTheDocument();
  });

  it('crear un tipo a mitad de camino no pierde lo escrito', async () => {
    renderizarApp('/habitaciones/agregar', sedeViva(CENTRO));
    const usuario = userEvent.setup();
    await usuario.selectOptions(await screen.findByRole('combobox', { name: /^Piso/ }), 'nuevo');
    await usuario.clear(caja(/Nombre del piso/));
    await usuario.type(caja(/Nombre del piso/), 'Terraza');
    await usuario.clear(caja(/Desde/));
    await usuario.type(caja(/Desde/), 'T1');
    await usuario.type(caja(/Hasta/), 'T4');
    await usuario.click(screen.getByRole('checkbox', { name: 'T3' }));
    await usuario.click(screen.getByRole('link', { name: 'Son de un tipo nuevo' }));
    await usuario.click(await screen.findByRole('button', { name: /Familiar/ }));
    await usuario.click(screen.getByRole('button', { name: 'Guardar y seguir' }));
    expect(await screen.findByText('Paso 2 de 2')).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Familiar', selected: true })).toBeInTheDocument();
    expect(caja(/Nombre del piso/)).toHaveValue('Terraza');
    expect(caja(/Desde/)).toHaveValue('T1');
    expect(caja(/Hasta/)).toHaveValue('T4');
    expect(screen.getByRole('checkbox', { name: 'T3' })).not.toBeChecked();
  });

  it('sin internet conserva lo escrito y reintenta con los mismos ids', async () => {
    let caido = true;
    const viva = sedeViva(CENTRO);
    const { de } = renderizarApp('/habitaciones/agregar', {
      ...viva,
      'POST /api/v1/habitaciones': (cuerpo, parametros, consulta) =>
        caido
          ? fallo({ tipo: 'red' })
          : (viva[AGREGAR]?.(cuerpo, parametros, consulta) ?? error(500)),
    });
    const usuario = userEvent.setup();
    await usuario.selectOptions(await screen.findByRole('combobox', { name: /^Piso/ }), 'nuevo');
    expect(caja(/Nombre del piso/)).toHaveValue('Piso 2');
    await usuario.click(screen.getByRole('button', { name: 'Agregar 1 habitación' }));
    expect(await screen.findByText('Lo que escribiste sigue aquí.')).toBeInTheDocument();
    caido = false;
    await usuario.click(screen.getByRole('button', { name: 'Agregar 1 habitación' }));
    await screen.findByRole('heading', { name: 'Listo. Agregaste 1 habitación a Piso 2' });
    expect(de(AGREGAR)[1]?.cuerpo).toEqual(de(AGREGAR)[0]?.cuerpo);
  });

  it('dice cuáles números chocaron si otra persona los creó antes', async () => {
    renderizarApp('/habitaciones/agregar', {
      ...sedeViva(CENTRO),
      [AGREGAR]: () =>
        fallo({
          tipo: 'respuesta',
          estado: 409,
          cuerpo: {
            estado: 409,
            codigo: 'habitacion.numero_repetido',
            mensaje: 'Ya hay una habitación con ese número en esta sede',
            campos: {
              'habitaciones.1.numero': 'Ya hay una habitación con ese número en esta sede',
            },
          },
        }),
    });
    const usuario = userEvent.setup();
    await usuario.selectOptions(await screen.findByRole('combobox', { name: /^Piso/ }), PISO_1);
    await usuario.type(caja(/Hasta/), '105');
    await usuario.click(screen.getByRole('button', { name: 'Agregar 3 habitaciones' }));
    expect(
      await screen.findByText('104: Ya hay una habitación con ese número en esta sede.'),
    ).toBeInTheDocument();
  });

  it('sin violaciones de accesibilidad con la vista previa a la vista', async () => {
    renderizarApp('/habitaciones/agregar', sedeViva(CENTRO));
    const usuario = userEvent.setup();
    await usuario.selectOptions(await screen.findByRole('combobox', { name: /^Piso/ }), PISO_1);
    await usuario.type(caja(/Hasta/), '110');
    const { violations } = await axe.run(document.body, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(violations.map((v) => v.id)).toEqual([]);
  });
});
