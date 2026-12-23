import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { describe, expect, it } from 'vitest';

import { exito, fallo } from '@gesthor/dominio';

import {
  CON_SESION,
  error,
  type Manejadores,
  PERFIL,
  renderizarApp,
  SIN_SESION,
} from './app-falsa';
import { CON_OFERTA } from './datos-oferta';

const SUMAR = 'POST /api/v1/conversion/pasos';
const VER = 'GET /api/v1/consola/conversion';
const OPERADOR: Manejadores = {
  ...CON_SESION,
  'GET /api/v1/sesion/yo': () => exito({ ...PERFIL, operador: true }),
};
const numeros = (
  abierto: number,
  vieronTotal: number,
  cuenta: number,
  creada: number,
  whatsapp = 0,
) =>
  exito({
    'armador-abierto': abierto,
    'armador-precio': vieronTotal,
    'armador-cuenta': cuenta,
    'armador-whatsapp': whatsapp,
    'cuenta-creada': creada,
  });
const pasos = (app: ReturnType<typeof renderizarApp>) =>
  app.de(SUMAR).map((l) => (l.cuerpo as { paso: string }).paso);
const consola = (ver: Manejadores[string]) =>
  renderizarApp('/consola/interes', { ...OPERADOR, [VER]: ver });

describe('contar los pasos del armador (#83)', () => {
  it('ver los precios, escribir y seguir al registro suma un paso cada uno, sin el plan', async () => {
    const app = renderizarApp('/arma-tu-plan', { ...CON_OFERTA, ...SIN_SESION });
    const habitaciones = await screen.findByLabelText('Habitaciones');
    await waitFor(() => {
      expect(pasos(app)).toEqual(['armador-abierto']);
    });
    await userEvent.type(habitaciones, '20');
    await userEvent.click(screen.getByRole('link', { name: 'Crear mi cuenta gratis' }));
    expect(pasos(app)).toEqual(['armador-abierto', 'armador-precio', 'armador-cuenta']);
    for (const { cuerpo } of app.de(SUMAR)) expect(Object.keys(cuerpo as object)).toEqual(['paso']);
  });

  it('crear la cuenta viniendo del armador suma el último paso', async () => {
    const app = renderizarApp('/arma-tu-plan?plan=20', {
      ...CON_OFERTA,
      ...SIN_SESION,
      'POST /api/v1/empresas/registro': () => exito({ empresaId: 'e', sedeId: 's' }),
    });
    await userEvent.click(await screen.findByRole('link', { name: 'Crear mi cuenta gratis' }));
    const escribir = async (nombre: RegExp, texto: string) => {
      await userEvent.type(await screen.findByLabelText(nombre), texto);
    };
    await escribir(/^NIT de la empresa/, '800197268');
    await escribir(/^Razón social/, 'Hotel Prueba S.A.S.');
    await escribir(/^Nombre del hotel/, 'Hotel Prueba');
    await userEvent.selectOptions(screen.getByLabelText(/^Departamento/), 'Putumayo');
    await userEvent.selectOptions(screen.getByLabelText(/^Ciudad o municipio/), 'Villagarzón');
    await escribir(/^Tu nombre/, 'Ana Gómez');
    await escribir(/^Correo/, 'ana@hotel.co');
    await escribir(/^Contraseña/, 'una frase larga y mía');
    expect(pasos(app)).not.toContain('cuenta-creada');
    await userEvent.click(screen.getByRole('button', { name: 'Registrar mi hotel' }));
    await screen.findByRole('link', { name: 'Entrar a mi hotel' });
    expect(pasos(app)).toEqual([
      'armador-abierto',
      'armador-precio',
      'armador-cuenta',
      'cuenta-creada',
    ]);
  }, 20_000);

  it('un enlace con el plan armado cuenta los dos primeros, y WhatsApp aparte', async () => {
    const app = renderizarApp('/arma-tu-plan?plan=20', { ...CON_OFERTA, ...SIN_SESION });
    const enlace = await screen.findByRole('link', { name: 'Enviar este plan por WhatsApp' });
    enlace.addEventListener('click', (e) => {
      e.preventDefault();
    });
    await userEvent.click(enlace);
    await userEvent.click(enlace);
    expect(pasos(app)).toEqual(['armador-abierto', 'armador-precio', 'armador-whatsapp']);
  });

  it('un hotel que ya entró no cuenta', async () => {
    const app = renderizarApp('/arma-tu-plan?plan=20', { ...CON_OFERTA, ...CON_SESION });
    await screen.findByRole('link', { name: 'Ir a Inicio' });
    expect(pasos(app)).toEqual([]);
  });
});

describe('Interés en los planes (#83)', () => {
  it('dice primero dónde se van, y muestra cada paso', async () => {
    consola(() => numeros(120, 48, 12, 9, 5));
    expect(
      await screen.findByRole('heading', { name: 'Donde más se van: antes de ver su total' }),
    ).toBeVisible();
    const lista = screen
      .getAllByRole('listitem')
      .filter((li) => within(li).queryByRole('link') === null)
      .map((li) => li.textContent);
    expect(lista).toEqual([
      'Vieron los precios120',
      'Vieron su total4872 de 120 no llegaron aquí (60 %)Aquí se va la mayor cantidad',
      'Tocaron «Crear mi cuenta gratis»1236 de 48 no llegaron aquí (75 %)',
      'Crearon la cuenta93 de 12 no llegaron aquí (25 %)',
    ]);
    expect(screen.getByRole('region', { name: 'Prefirieron WhatsApp' })).toHaveTextContent('5');
    expect(
      (await axe.run(document.body, { rules: { 'color-contrast': { enabled: false } } }))
        .violations,
    ).toEqual([]);
  });

  it('cambia de periodo sin dejar las cifras viejas', async () => {
    let soltar = () => {};
    const app = consola((_c, _p, consulta) =>
      consulta?.dias === (7 as unknown as string)
        ? (new Promise((listo) => {
            soltar = () => {
              listo(numeros(1, 1, 1, 1));
            };
          }) as never)
        : numeros(120, 48, 12, 9),
    );
    await screen.findByText('Aquí se va la mayor cantidad');
    await userEvent.click(screen.getByRole('radio', { name: '7 días' }));
    expect(screen.queryByText('Aquí se va la mayor cantidad')).toBeNull();
    expect(screen.getByRole('radio', { name: '7 días' })).toHaveFocus();
    soltar();
    expect(await screen.findByText('Todavía son pocas visitas')).toBeVisible();
    expect(app.de(VER).map((l) => l.consulta?.dias)).toEqual([30, 7]);
  });

  it('sin visitas lo dice y explica cuándo habrá', async () => {
    consola(() => numeros(0, 0, 0, 0));
    expect(await screen.findByText('Nadie ha visto los precios en estos 30 días')).toBeVisible();
    expect(screen.getByRole('radio', { name: '90 días' })).toBeVisible();
  });

  it.each([
    ['sin internet', () => fallo({ tipo: 'red' as const }), 'No pudimos traer los números'],
    ['si terminó la sesión', () => error(401), 'Tu sesión terminó'],
  ])('%s, dice qué pasó y deja reintentar', async (_caso, falla, titulo) => {
    let mal = true;
    consola(() => (mal ? falla() : numeros(40, 40, 40, 40)));
    expect(await screen.findByText(titulo)).toBeVisible();
    mal = false;
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('Todos siguieron hasta el final')).toBeVisible();
  });

  it('si ya no administra, lo dice sin ofrecer un reintento que no sirve', async () => {
    consola(() => error(403));
    expect(await screen.findByText('Esta cuenta ya no administra GesThorHotel')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull();
  });

  it('el dueño de un hotel no la encuentra', async () => {
    const app = renderizarApp('/consola/interes', CON_SESION);
    await waitFor(() => {
      expect(app.de('GET /api/v1/sesion/yo')).not.toHaveLength(0);
    });
    expect(screen.queryByText('Interés en los planes')).toBeNull();
    expect(app.de(VER)).toEqual([]);
  });
});
