import axe from 'axe-core';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { fallo } from '@gesthor/dominio';

import { error, PERFIL, renderizarApp } from './app-falsa';
import { conGrupos, CREAR_GRUPO, segunPersonas } from './datos-grupos';
import { LUZ } from './datos-huespedes';
import { COTIZAR, DOBLE, FAMILIAR, HOY, MANANA } from './datos-reservas';

/** jsdom no calcula estilos: el contraste se prueba aparte. */
const SIN_CONTRASTE = { rules: { 'color-contrast': { enabled: false } } };
const NUEVO = '/reservas/grupos/nuevo';

const tocar = async (nombre: string | RegExp, veces = 1) => {
  for (let i = 0; i < veces; i++) {
    await userEvent.click(await screen.findByRole('button', { name: nombre }));
  }
};
const sinDatos = () => tocar('Reservar sin sus datos');
const dosDobles = () => tocar('Agregar: Habitaciones, Doble', 2);
const reservar = () => tocar('Reservar el grupo');

describe('Reservar un grupo (#93)', () => {
  it('suma cada tipo con sus personas y reserva todo de una vez', async () => {
    const { de, enrutador } = renderizarApp(NUEVO, conGrupos());
    await dosDobles();
    expect(await screen.findByText(/\$\s360\.000/)).toBeInTheDocument();
    await tocar('Agregar: Habitaciones, Familiar');
    expect(await screen.findByText(/\$\s680\.000/)).toBeInTheDocument();
    expect(screen.getByText('3 habitaciones, con impuestos incluidos.')).toBeInTheDocument();
    // Una pregunta con una persona, que dice qué tipos hay, y otra con dos: no una por habitación.
    expect(new Set(de(COTIZAR).map((l) => l.consulta?.['personas']))).toEqual(new Set([1, 2]));
    await userEvent.type(screen.getByLabelText('Documento o celular'), '1098764321{Enter}');
    expect(await screen.findByText('Luz Marina Pérez')).toBeInTheDocument();
    const { violations } = await axe.run(document.body, SIN_CONTRASTE);
    expect(violations).toEqual([]);
    await reservar();
    expect(
      await screen.findByText('Quedaron 3 habitaciones, reservas 1042 a 1044'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 1, name: 'Grupo de Luz Marina Pérez' }),
    ).toBeVisible();
    expect(screen.getByText('Dale también el número: 1042.')).toBeInTheDocument();
    const [envio] = de(CREAR_GRUPO);
    expect(envio?.cuerpo).toMatchObject({
      ...{ responsableId: LUZ, entrada: HOY, salida: MANANA, planId: null },
      totalVisto: '680000.00',
      habitaciones: [
        { tipoId: DOBLE, personas: 2 },
        { tipoId: DOBLE, personas: 2 },
        { tipoId: FAMILIAR, personas: 2 },
      ],
    });
    const { grupoId } = envio?.cuerpo as { grupoId: string };
    expect(enrutador.state.location.pathname).toBe(`/reservas/grupos/${grupoId}`);
    expect(JSON.stringify(enrutador.state.location)).not.toContain('Luz');
  });

  it('cambiar las personas cambia el precio de cada una', async () => {
    renderizarApp(NUEVO, conGrupos());
    await dosDobles();
    await screen.findByText(/\$\s360\.000/);
    await tocar('Quitar: Personas en cada una, Doble');
    expect(await screen.findByText(/\$\s300\.000/)).toBeInTheDocument();
  });

  it('con una sola explica que para eso está Nueva reserva, y pide el responsable', async () => {
    const { de } = renderizarApp(NUEVO, conGrupos());
    await tocar('Agregar: Habitaciones, Doble');
    await screen.findByText(/^1 habitación, con/);
    await reservar();
    expect(
      screen.getAllByText('Elige al menos dos habitaciones. Para una sola, usa Nueva reserva.'),
    ).toHaveLength(2);
    expect(
      screen.getAllByText('Busca a quien responde por el grupo o sigue sin sus datos.'),
    ).toHaveLength(2);
    expect(screen.getByRole('link', { name: 'Ir a Nueva reserva' })).toBeInTheDocument();
    expect(de(CREAR_GRUPO)).toHaveLength(0);
  });

  it('si se vendieron entretanto, dice cuántas quedan y las ajusta con un toque', async () => {
    let quedan = 5;
    const { de } = renderizarApp(
      NUEVO,
      conGrupos({
        [COTIZAR]: (...pregunta) => segunPersonas(quedan)(...pregunta),
        [CREAR_GRUPO]: () => {
          quedan = 2;
          return error(409, 'grupo.sin_cupo');
        },
      }),
    );
    await tocar('Agregar: Habitaciones, Doble', 3);
    await screen.findByText(/\$\s540\.000/);
    await sinDatos();
    await reservar();
    expect(await screen.findByText('Ya no alcanzan. No se reservó ninguna')).toBeInTheDocument();
    expect(await screen.findByText('Ya no alcanzan: quedan 2 y elegiste 3')).toBeInTheDocument();
    await reservar();
    expect(de(CREAR_GRUPO)).toHaveLength(1);
    // También se pueden quitar una a una.
    expect(screen.getByRole('button', { name: 'Quitar: Habitaciones, Doble' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Quitar: Habitaciones, Doble' })).not.toHaveAttribute(
      'aria-disabled',
    );
    expect(screen.getByText('Doble: quedan 2 y elegiste 3')).toBeInTheDocument();
    expect(screen.getByText('Ajusta las que ya no alcanzan')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ajustar a 2 habitaciones' })).toBeEnabled();
    await tocar('Ajustar a lo que queda');
    expect(await screen.findByText(/\$\s360\.000/)).toBeInTheDocument();
    await reservar();
    await waitFor(() => {
      expect(de(CREAR_GRUPO)).toHaveLength(2);
    });
  });

  it('sin respuesta no deja cambiar nada: solo repetir lo mismo', async () => {
    const bien = conGrupos();
    let intentos = 0;
    const { de, enrutador } = renderizarApp(NUEVO, {
      ...bien,
      [CREAR_GRUPO]: (...pedido) =>
        ++intentos < 3 ? fallo({ tipo: 'red' }) : (bien[CREAR_GRUPO]?.(...pedido) ?? error(404)),
    });
    await dosDobles();
    await screen.findByText(/\$\s360\.000/);
    await sinDatos();
    await reservar();
    expect(await screen.findByText('No sabemos si quedó')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Habitaciones, Doble/ })).not.toBeInTheDocument();
    // Al salir y volver, la duda sigue.
    await enrutador.navigate({ to: '/reservas' });
    await enrutador.navigate({ to: NUEVO });
    await tocar('Reintentar');
    await waitFor(() => {
      expect(de(CREAR_GRUPO)).toHaveLength(2);
    });
    await tocar('Reintentar');
    expect(await screen.findByText(/^Quedaron 2 habitaciones/)).toBeInTheDocument();
    const cuerpos = de(CREAR_GRUPO).map((l) => l.cuerpo);
    expect(cuerpos).toHaveLength(3);
    expect(new Set(cuerpos.map((c) => JSON.stringify(c))).size).toBe(1);
  });

  it('con PIN pide la contraseña antes de mostrar nada', async () => {
    const { de } = renderizarApp(NUEVO, {
      ...conGrupos(),
      'GET /api/v1/sesion/yo': () => ({
        ok: true,
        valor: { ...PERFIL, dispositivo: 'Recepción', conPin: true },
      }),
    });
    expect(await screen.findByLabelText('Contraseña')).toBeInTheDocument();
    expect(de(COTIZAR)).toHaveLength(0);
  });
});
