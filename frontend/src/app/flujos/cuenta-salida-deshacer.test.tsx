import { sumarDias } from '@gesthor/dominio';
import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { afterEach, describe, expect, it } from 'vitest';

import { error } from './app-falsa';
import { conPin } from './apoyo-buscador';
import { tocar } from './apoyo-cancelar';
import { HOY } from './datos-reservas';
import { abrirSalida, cierreDe, REABRIR, SUPERVISA } from './datos-salida';

afterEach(cleanup);
const ID = '90000000-0000-4000-8000-000000000001';
const DOS_DIAS = 2 * 24 * 60;
const dialogo = async () => within(await screen.findByRole('dialog'));
const elegir = async (motivo: string) =>
  userEvent.click(await screen.findByRole('radio', { name: motivo }));
const confirmar = async () =>
  userEvent.click((await dialogo()).getByRole('button', { name: 'Deshacer check-out' }));

describe('deshacer un check-out (#102)', () => {
  it('pregunta por qué, y el huésped vuelve a quedar alojado', async () => {
    const { de } = abrirSalida({ cierre: cierreDe(ID) });
    await tocar('Deshacer check-out');
    expect((await dialogo()).getByText(/vuelve a quedar alojado y la habitación/)).toBeVisible();
    expect((await axe.run(document.body)).violations).toEqual([]);
    await confirmar();
    expect(await screen.findByText('Elige por qué lo deshaces')).toBeVisible();
    expect(de(REABRIR)).toHaveLength(0);
    await elegir('El huésped sigue alojado');
    await confirmar();
    expect(await screen.findByText('Se deshizo el check-out')).toBeVisible();
    expect(de(REABRIR)[0]?.cuerpo).toEqual({ salidaId: ID, motivo: 'sigue-alojado' });
    expect(await screen.findByRole('button', { name: /Hacer el check/ })).toBeVisible();
  });

  it('si faltó un consumo, queda a un toque', async () => {
    abrirSalida({ cierre: cierreDe(ID) });
    await tocar('Deshacer check-out');
    await elegir('Faltó un consumo');
    await confirmar();
    const aviso = await screen.findByText('El huésped vuelve a quedar alojado.');
    await userEvent.click(
      within(aviso.parentElement ?? document.body).getByRole('button', { name: 'Agregar consumo' }),
    );
    expect(await screen.findByRole('dialog')).toBeVisible();
  });

  it('si era otra reserva, lleva a buscar la correcta', async () => {
    const { estado } = abrirSalida({ cierre: cierreDe(ID) });
    await tocar('Deshacer check-out');
    await elegir('Era otra reserva');
    await confirmar();
    expect(await screen.findByText('Haz el check-out en la reserva correcta.')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Ir a Reservas' })).toBeVisible();
    // Otra persona lo vuelve a hacer: el aviso ya no dice que sigue alojado.
    estado.cierre = cierreDe('de-otro');
    window.dispatchEvent(new Event('visibilitychange'));
    expect(await screen.findByText('Ya salió')).toBeVisible();
    expect(screen.queryByText('El huésped vuelve a quedar alojado.')).toBeNull();
  });

  it('cuando ya no se agregan consumos, no se ofrece ese motivo', async () => {
    const reserva = { entrada: sumarDias(HOY, -4), salida: sumarDias(HOY, -2) };
    abrirSalida({ cierre: cierreDe(ID), reserva });
    await tocar('Deshacer check-out');
    expect(await screen.findByRole('radio', { name: 'Era otra reserva' })).toBeVisible();
    expect(screen.queryByRole('radio', { name: 'Faltó un consumo' })).toBeNull();
  });

  it('pasada una hora, recepción sabe a quién pedírselo; quien supervisa sí puede', async () => {
    abrirSalida({ cierre: cierreDe(ID, 61) });
    expect(await screen.findByText(/pueden deshacerlo hasta el/)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Deshacer check-out' })).toBeNull();
    cleanup();
    abrirSalida({ cierre: cierreDe(ID, 61) }, SUPERVISA);
    expect(await screen.findByRole('button', { name: 'Deshacer check-out' })).toBeVisible();
  });

  it('dos días después ya nadie, y no se ofrece', async () => {
    abrirSalida({ cierre: cierreDe(ID, DOS_DIAS) }, SUPERVISA);
    expect(await screen.findByText('Ya salió')).toBeVisible();
    expect(screen.queryByText(/deshacer/i)).toBeNull();
  });

  it('con PIN pide la contraseña', async () => {
    abrirSalida({ cierre: cierreDe(ID) }, conPin);
    expect(await screen.findByText(/Entra con tu contraseña para deshacer/)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Deshacer check-out' })).toBeNull();
  });

  it.each([
    ['salida.plazo_para_deshacer', 'Ya pasó el tiempo para deshacerlo'],
    ['salida.habitacion_ocupada', 'Otra persona ya está en esa habitación'],
  ])('%s: lo dice, y solo queda volver', async (codigo, titulo) => {
    abrirSalida({ cierre: cierreDe(ID) }, { [REABRIR]: () => error(409, codigo) });
    await tocar('Deshacer check-out');
    await elegir('Era otra reserva');
    await confirmar();
    expect(await screen.findByText(titulo)).toBeVisible();
    expect((await dialogo()).queryByRole('button', { name: 'Deshacer check-out' })).toBeNull();
  });
});
