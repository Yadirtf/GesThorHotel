import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { describe, expect, it } from 'vitest';

import { exito, fallo } from '@gesthor/dominio';

import { CON_SESION, error } from './app-falsa';
import { abrirApp, abrirBuscador, atajo, conPin, POR_NOMBRE } from './apoyo-buscador';
import { acceso, BUSCAR } from './datos-huespedes';
import { idDe, TABLERO } from './datos-limpieza';
import { POR_NUMERO } from './datos-reservas';

const SIN_CONTRASTE = { rules: { 'color-contrast': { enabled: false } } };
const resultado = (nombre: RegExp) => screen.findByRole('link', { name: nombre });

describe('Buscador de la barra (#84)', () => {
  it('encuentra al huésped por su nombre, abre su ficha y no deja nada escrito', async () => {
    const { de } = abrirApp();
    const dialogo = await abrirBuscador();
    expect(within(dialogo).getByLabelText('Huésped, reserva o habitación')).toHaveFocus();
    await userEvent.keyboard('luz mar');
    const enlace = await resultado(/Luz Marina Pérez.*terminada en 4321/);
    expect(de(POR_NOMBRE)).toHaveLength(1);
    expect(de(POR_NOMBRE)[0]?.cuerpo).toEqual({ nombre: 'luz mar' });
    expect(within(dialogo).getByText('1 resultado')).toBeInTheDocument();
    expect((await axe.run(dialogo, SIN_CONTRASTE)).violations).toEqual([]);
    await userEvent.click(enlace);
    expect(await screen.findByRole('heading', { name: 'Luz Marina Pérez' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await abrirBuscador();
    expect(screen.getByLabelText('Huésped, reserva o habitación')).toHaveValue('');
  });

  it('con el número de una reserva y Enter la muestra en Reservas, sin buscarlo como documento', async () => {
    const { de } = abrirApp();
    await abrirBuscador();
    await userEvent.keyboard('1042{Enter}');
    await resultado(/Reserva 1042 · Luz Marina Pérez/);
    await userEvent.keyboard('{Enter}');
    expect(await screen.findByRole('list', { name: 'Reserva encontrada' })).toBeInTheDocument();
    expect(screen.getByLabelText('Número de reserva')).toHaveValue('1042');
    expect(de(BUSCAR)).toHaveLength(0);
  });

  it('lleva a la habitación sin abrirla, también si ya está en Limpieza', async () => {
    abrirApp({}, '/limpieza');
    await screen.findByRole('button', { name: /^101/ });
    await abrirBuscador();
    await userEvent.keyboard('20');
    await resultado(/Habitación 201/);
    await userEvent.keyboard('{ArrowDown}{ArrowDown}');
    expect(screen.getByRole('link', { name: /Habitación 204/ })).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    await waitFor(() => {
      expect(document.getElementById(`habitacion-${idDe('204')}`)).toHaveFocus();
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('Ctrl+K lo abre; Escape lo cierra y devuelve el foco', async () => {
    abrirApp();
    const boton = await screen.findByRole('button', { name: 'Buscar' });
    boton.focus();
    atajo();
    expect(await screen.findByRole('dialog', { name: 'Buscar' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(boton).toHaveFocus();
  });

  it('si un grupo falla, los demás siguen y se reintenta solo ese', async () => {
    let falla = true;
    const { de } = abrirApp({
      [TABLERO]: () => (falla ? error(500) : exito({ pisos: [], habitaciones: [] })),
    });
    await abrirBuscador();
    await userEvent.keyboard('1042');
    await resultado(/Reserva 1042/);
    expect(await screen.findByText('No pudimos buscar habitaciones')).toBeInTheDocument();
    falla = false;
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    await waitFor(() => {
      expect(screen.queryByText('No pudimos buscar habitaciones')).not.toBeInTheDocument();
    });
    expect(de(POR_NUMERO)).toHaveLength(1);
  });

  it('sin internet lo dice una sola vez y conserva lo escrito', async () => {
    const cortado = () => fallo({ tipo: 'red' as const });
    abrirApp({ [POR_NOMBRE]: cortado, [TABLERO]: cortado });
    await abrirBuscador();
    await userEvent.keyboard('luz');
    expect(
      await screen.findByText('Revisa tu internet. Lo que escribiste sigue aquí.'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Huésped, reserva o habitación')).toHaveValue('luz');
  });

  it('el tope de búsquedas pide esperar, y si no hay nada ofrece registrar con ese número', async () => {
    abrirApp({
      [POR_NOMBRE]: () => error(429, 'solicitud.limite_cuenta'),
      [BUSCAR]: () => exito({ huespedes: [], hayMas: false }),
      [POR_NUMERO]: () => error(404, 'reserva.no_encontrada'),
    });
    await abrirBuscador();
    const campo = screen.getByLabelText('Huésped, reserva o habitación');
    await userEvent.type(campo, 'luz');
    expect(await screen.findByText('Buscaste muchas veces seguidas')).toBeInTheDocument();
    await userEvent.clear(campo);
    await userEvent.type(campo, '1032456789');
    await userEvent.click(await screen.findByRole('link', { name: 'Registrar huésped' }));
    expect(await screen.findByLabelText(/Número de documento/)).toHaveValue('1032456789');
  });

  it('«hab 204» busca solo habitaciones, y seguir escribiendo desde un resultado vuelve al campo', async () => {
    const { de } = abrirApp();
    await abrirBuscador();
    await userEvent.keyboard('hab 20');
    await resultado(/Habitación 201/);
    await userEvent.keyboard('{ArrowDown}4');
    const campo = screen.getByLabelText('Huésped, reserva o habitación');
    expect(campo).toHaveFocus();
    expect(campo).toHaveValue('hab 204');
    await waitFor(() => {
      expect(screen.getAllByRole('link', { name: /Habitación/ })).toHaveLength(1);
    });
    await userEvent.clear(campo);
    await userEvent.type(campo, 'hab 999');
    await screen.findByText('Revisa que el número esté completo.');
    expect(screen.queryByRole('link', { name: 'Registrar huésped' })).not.toBeInTheDocument();
    expect([...de(BUSCAR), ...de(POR_NUMERO)]).toHaveLength(0);
  });

  it('un nombre que no está pasa al registro, sin un número de antes', async () => {
    abrirApp({ [POR_NOMBRE]: () => exito({ huespedes: [], hayMas: false }) });
    await abrirBuscador();
    await userEvent.keyboard('Zoila Rosa');
    await userEvent.click(await screen.findByRole('link', { name: 'Registrar huésped' }));
    expect(await screen.findByLabelText(/^Nombres/)).toHaveValue('Zoila Rosa');
    expect(screen.getByLabelText(/Número de documento/)).toHaveValue('');
  });

  it('una reserva elegida en otra sede no se busca en esta', async () => {
    const { de, enrutador } = abrirApp();
    await screen.findByRole('button', { name: 'Buscar' });
    const buscada = { que: 'reserva', id: '1042', sedeId: 'otra' } as const;
    await enrutador.navigate({ to: '/reservas', state: { buscada } });
    expect(await screen.findByLabelText('Número de reserva')).toHaveValue('');
    expect(de(POR_NUMERO)).toHaveLength(0);
  });

  it('con PIN no pregunta por nombres', async () => {
    const { de } = abrirApp(conPin);
    await abrirBuscador();
    await userEvent.keyboard('luz');
    expect(await screen.findByText(/por su nombre, entra con tu contraseña/)).toBeInTheDocument();
    expect(de(POR_NOMBRE)).toHaveLength(0);
  });

  it('cada quien busca solo lo que su rol ve; sin nada que buscar no hay botón', async () => {
    const { de } = abrirApp({
      ...CON_SESION,
      'GET /api/v1/mi-acceso': () => exito(acceso('estados.gestionar')),
    });
    await abrirBuscador();
    expect(screen.getByLabelText('Habitación')).toHaveFocus();
    await userEvent.keyboard('1042');
    expect(
      await screen.findByText('No encontramos nada con eso', { selector: '.font-semibold' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Registrar huésped' })).not.toBeInTheDocument();
    expect([...de(BUSCAR), ...de(POR_NOMBRE), ...de(POR_NUMERO)]).toHaveLength(0);
  });

  it('sin permisos para buscar no aparece ni con el atajo', async () => {
    abrirApp({ 'GET /api/v1/mi-acceso': () => exito(acceso('tarifas.gestionar')) });
    await screen.findAllByRole('link', { name: /Tarifas/ });
    atajo();
    expect(screen.queryByRole('button', { name: 'Buscar' })).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
