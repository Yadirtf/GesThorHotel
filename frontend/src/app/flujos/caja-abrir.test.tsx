import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { afterEach, describe, expect, it } from 'vitest';

import { exito, fallo } from '@gesthor/dominio';

import { error, PERFIL } from './app-falsa';
import { tocar } from './apoyo-cancelar';
import { ABRIR, abrirApp, cajaAbierta, haceHoras, MIA, miCaja, TURNO_ID } from './datos-caja';
import { conReservas } from './datos-reservas';

afterEach(cleanup);

const BASE = '¿Con cuánto efectivo empiezas?';
const escribirBase = async (valor: string) => {
  await userEvent.type(await screen.findByLabelText(BASE), valor);
};

describe('abrir mi caja (#97)', () => {
  it('pide con cuánto empiezo y queda abierta', async () => {
    const { de } = abrirApp('/caja');
    await tocar('Abrir mi caja');
    expect(await screen.findByText(/Escribe con cuánto efectivo empiezas, o 0/)).toBeVisible();
    expect(de(ABRIR)).toHaveLength(0);
    await escribirBase('200000');
    expect((await axe.run(document.body)).violations).toEqual([]);
    await tocar('Abrir mi caja');
    expect(await screen.findByText(/^Tu caja está abierta con \$\s200\.000$/)).toBeVisible();
    expect(screen.getByRole('link', { name: 'Contar y cerrar' })).toBeVisible();
    expect(de(ABRIR)[0]?.cuerpo).toMatchObject({ base: '200000.00' });
  });

  it('se puede empezar sin efectivo', async () => {
    const { de } = abrirApp('/caja');
    await escribirBase('0');
    await tocar('Abrir mi caja');
    expect(await screen.findByText(/Tu caja está abierta con/)).toBeVisible();
    expect(de(ABRIR)[0]?.cuerpo).toMatchObject({ base: '0.00' });
  });

  it('si no se sabe si quedó, reintentar manda el mismo id', async () => {
    let veces = 0;
    const { de } = abrirApp('/caja', {
      [ABRIR]: () =>
        veces++ === 0 ? fallo({ tipo: 'red' }) : exito(miCaja(cajaAbierta({ base: '5000.00' }))),
    });
    await escribirBase('5000');
    await tocar('Abrir mi caja');
    expect(await screen.findByText('No sabemos si quedó abierta')).toBeVisible();
    await tocar('Abrir mi caja');
    await vaciarMicrotareas();
    const ids = de(ABRIR).map(({ cuerpo }) => (cuerpo as { turnoId: string }).turnoId);
    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(1);
  });

  it('queda abierta aunque después no se pueda volver a leer', async () => {
    let veces = 0;
    abrirApp('/caja', { [MIA]: () => (veces++ === 0 ? exito(miCaja(null)) : error(500)) });
    await escribirBase('200000');
    await tocar('Abrir mi caja');
    expect(await screen.findByText(/^Tu caja está abierta con/)).toBeVisible();
  });

  it('si ya la había abierto con otra base, muestra con cuánto quedó', async () => {
    let abierta = false;
    abrirApp('/caja', {
      [MIA]: () => exito(miCaja(abierta ? cajaAbierta() : null)),
      [ABRIR]: () => {
        abierta = true;
        return error(409, 'caja.ya_abierta');
      },
    });
    await escribirBase('250000');
    await tocar('Abrir mi caja');
    expect(await screen.findByText(/^Tu caja está abierta con \$\s200\.000$/)).toBeVisible();
  });

  it('si ese intento ya se cerró, el siguiente abre otra', async () => {
    let veces = 0;
    const { de } = abrirApp('/caja', {
      [ABRIR]: () => (veces++ === 0 ? error(409, 'caja.ya_cerrada') : exito(miCaja(cajaAbierta()))),
      [MIA]: () => exito(miCaja(veces > 1 ? cajaAbierta() : null)),
    });
    await escribirBase('5000');
    await tocar('Abrir mi caja');
    expect(await screen.findByText('Esa caja ya se cerró')).toBeVisible();
    await tocar('Abrir mi caja');
    await screen.findByText(/^Tu caja está abierta con/);
    const ids = de(ABRIR).map(({ cuerpo }) => (cuerpo as { turnoId: string }).turnoId);
    expect(new Set(ids).size).toBe(2);
  });

  it('avisa si otra persona tiene la suya abierta', async () => {
    abrirApp('/caja', {
      [MIA]: () => exito(miCaja(null, [{ nombre: 'Laura Gómez', abiertaEn: haceHoras(1) }])),
    });
    expect(await screen.findByText('Laura Gómez tiene su caja abierta')).toBeVisible();
    expect(screen.getByText(/Cada quien responde por su dinero/)).toBeVisible();
  });

  it('sin permiso para cobrar, dice a quién pedirlo', async () => {
    abrirApp('/caja', conReservas());
    expect(await screen.findByText('La caja la maneja quien cobra')).toBeVisible();
  });

  it('si no se puede leer, deja reintentar', async () => {
    let veces = 0;
    abrirApp('/caja', { [MIA]: () => (veces++ === 0 ? error(500) : exito(miCaja(null))) });
    expect(await screen.findByText('No pudimos cargar esta información')).toBeVisible();
    await tocar('Reintentar');
    expect(await screen.findByLabelText(BASE)).toBeVisible();
  });
});

const vaciarMicrotareas = async () => {
  await screen.findByRole('heading', { name: 'Mi caja' });
};

describe('la caja en Inicio y en el menú (#97)', () => {
  it('dice que está abierta y lleva a ella', async () => {
    abrirApp('/', { [MIA]: () => exito(miCaja(cajaAbierta())) });
    expect(await screen.findByText(/^Tu caja está abierta desde/)).toBeVisible();
    expect(screen.getByRole('link', { name: 'Ir a mi caja' })).toHaveAttribute('href', '/caja');
  });

  it('si quedó de ayer, pide cerrarla', async () => {
    abrirApp('/', { [MIA]: () => exito(miCaja(cajaAbierta({ abiertaEn: haceHoras(20) }))) });
    const aviso = await screen.findByRole('alert');
    expect(aviso).toHaveTextContent('Tu caja sigue abierta');
    expect(within(aviso).getByRole('link', { name: 'Contar y cerrar' })).toHaveAttribute(
      'href',
      `/caja/${TURNO_ID}/cerrar`,
    );
  });

  it('a quien cobra le recuerda que aún no la abre', async () => {
    abrirApp('/');
    expect(await screen.findByText(/^Aún no abres tu caja/)).toBeVisible();
    expect(screen.getByRole('link', { name: 'Abrir mi caja' })).toHaveAttribute('href', '/caja');
  });

  it('a quien supervisa no, porque no siempre cobra', async () => {
    const { de } = abrirApp('/', {}, ['caja.supervisar']);
    await screen.findByText(/¿Qué vas a hacer en/);
    await waitFor(() => {
      expect(de(MIA).length).toBeGreaterThan(0);
    });
    expect(screen.queryByText(/abres tu caja/)).toBeNull();
  });

  it('con PIN ni se pregunta', async () => {
    const { de } = abrirApp('/', {
      'GET /api/v1/sesion/yo': () => exito({ ...PERFIL, conPin: true }),
    });
    expect(await screen.findByRole('heading', { name: 'Hola, Ana Gómez' })).toBeVisible();
    await screen.findByText(/¿Qué vas a hacer en/);
    expect(de(MIA)).toHaveLength(0);
    expect(screen.queryByText(/tu caja/i)).toBeNull();
  });
});
