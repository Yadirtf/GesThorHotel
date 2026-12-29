import axe from 'axe-core';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { exito, fallo } from '@gesthor/dominio';

import { error, type Manejadores, renderizarApp } from './app-falsa';
import { CEDULA_DE_PEDRO, CODIGO_CEDULA } from './datos-cedula';
import { conCheckIn, preparada, RUTA } from './datos-check-in';
import { BUSCAR, conHuespedes, encontrada } from './datos-huespedes';

interface Avisos {
  readonly alLeer: (codigo: string) => void;
  readonly alFallar: () => void;
}
type Abrir = (video: unknown, avisos: Avisos, senal: AbortSignal) => unknown;
/** La cámara de mentira: la prueba decide qué ve. */
const camara = vi.hoisted(() => ({ hay: true, abrir: vi.fn<Abrir>() }));
vi.mock('@/funcionalidades/huespedes/infraestructura/camara/camara-navegador', () => ({
  crearCamaraNavegador: () => (camara.hay ? { abrir: camara.abrir } : null),
}));

const { abrir } = camara;
beforeEach(() => {
  camara.hay = true;
  abrir.mockResolvedValue(exito({ deFrente: false }));
});
afterEach(cleanup);

const LEER = 'Leer documento con la cámara';
const boton = (name: string | RegExp) => screen.findByRole('button', { name });
const buscar = () =>
  userEvent.click(within(screen.getByRole('main')).getByRole('button', { name: 'Buscar' }));
const hoja = () => screen.getByRole('dialog', { name: 'Leer el documento' });
/** La cámara ve un código. */
const ver = (codigo: string) => {
  act(() => {
    abrir.mock.lastCall?.[1].alLeer(codigo);
  });
};
const senal = () => abrir.mock.lastCall?.[2];
const nadie = () => exito({ huespedes: [], hayMas: false });
const enCheckIn = (extra: Manejadores = {}) =>
  renderizarApp(RUTA, {
    ...conCheckIn(preparada({ huesped: null }, { huespedId: null }), 'huespedes.gestionar'),
    [BUSCAR]: nadie,
    ...extra,
  });
const enRegistro = (extra: Manejadores = {}) =>
  renderizarApp('/huespedes/nuevo', { ...conHuespedes(), ...extra });

async function leer(codigo = CODIGO_CEDULA) {
  await userEvent.click(await boton(LEER));
  await within(hoja()).findByText('Buscando el documento…');
  ver(codigo);
}

describe('leer la cédula al buscar a quien se aloja (#98)', () => {
  it('si no está registrado, abre su registro lleno y sin autorizar por él', async () => {
    const { de } = enCheckIn();
    await leer();
    expect(await screen.findByText('Leímos el documento')).toBeVisible();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(senal()?.aborted).toBe(true);
    expect(de(BUSCAR)[0]?.cuerpo).toEqual({ texto: '52876345' });
    expect(screen.getByLabelText('Tipo de documento')).toHaveValue('cc');
    expect(screen.getByLabelText('Número de documento')).toHaveValue('52876345');
    expect(screen.getByLabelText('Nombres')).toHaveValue('María de los Ángeles');
    expect(screen.getByLabelText('Apellidos (opcional)')).toHaveValue('Peñaranda Gómez');
    expect(screen.queryByRole('checkbox', { checked: true })).not.toBeInTheDocument();
    expect(screen.queryByRole('radio', { checked: true })).not.toBeInTheDocument();
  });

  it('si ya está, lo muestra y espera a que se confirme', async () => {
    enCheckIn({ [BUSCAR]: () => exito({ huespedes: [encontrada], hayMas: false }) });
    await leer();
    await userEvent.click(await boton('Es esta persona: Luz Marina Pérez'));
    expect(await boton('Cambiar')).toBeVisible();
  });

  it('sin señal, «Buscar» reintenta con lo leído; con otro número escrito, ya no', async () => {
    let conSenal = false;
    enCheckIn({
      [BUSCAR]: () => (conSenal ? nadie() : error(503)),
    });
    await leer();
    const campo = await screen.findByLabelText('Documento o celular');
    await waitFor(() => {
      expect(campo).toHaveValue('52876345');
    });
    conSenal = true;
    await buscar();
    expect(await screen.findByLabelText('Nombres')).toHaveValue('María de los Ángeles');
    await userEvent.click(await boton('Buscar otro huésped'));
    await userEvent.type(await screen.findByLabelText('Documento o celular'), '1');
    await buscar();
    expect(await screen.findByText('No está registrado')).toBeVisible();
  });

  it('buscado por celular, también se lee al registrar ahí mismo', async () => {
    enCheckIn();
    await userEvent.type(await screen.findByLabelText('Documento o celular'), '3001234567');
    await buscar();
    await userEvent.click(await boton('Registrar huésped'));
    expect(await screen.findByLabelText('Celular')).toHaveValue('3001234567');
    expect(screen.queryByLabelText('Número de documento')).not.toBeInTheDocument();
    await leer();
    expect(await screen.findByLabelText('Número de documento')).toHaveValue('52876345');
    expect(screen.getByLabelText('Celular')).toHaveValue('3001234567');
  });

  it('otro código no cierra la cámara, y se dice cuál es', async () => {
    enCheckIn();
    await leer('FACTURA 123');
    expect(within(hoja()).getByRole('status')).toHaveTextContent(
      'Este documento no lo podemos leer.',
    );
    const { violations } = await axe.run(document.body, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(violations).toEqual([]);
  });

  it('escribirlo a mano apaga la cámara y lleva al campo', async () => {
    enCheckIn();
    await userEvent.click(await boton(LEER));
    await userEvent.click(within(hoja()).getByRole('button', { name: 'Escribirlo a mano' }));
    await waitFor(() => {
      expect(screen.getByLabelText('Documento o celular')).toHaveFocus();
    });
    expect(senal()?.aborted).toBe(true);
  });

  it('al irse a otra aplicación se apaga', async () => {
    enCheckIn();
    await userEvent.click(await boton(LEER));
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    fireEvent(document, new Event('visibilitychange'));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(senal()?.aborted).toBe(true);
  });

  it('bloqueada se puede reintentar; sin cámara, solo escribir', async () => {
    abrir.mockResolvedValue(fallo('bloqueada'));
    enCheckIn();
    await userEvent.click(await boton(LEER));
    expect(await screen.findByText('La cámara está bloqueada')).toBeVisible();
    abrir.mockResolvedValue(fallo('sin-camara'));
    await userEvent.click(await boton('Reintentar'));
    expect(await screen.findByText('Este equipo no tiene cámara')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Reintentar' })).not.toBeInTheDocument();
  });

  it('donde no hay cómo usar la cámara no se ofrece', async () => {
    camara.hay = false;
    enCheckIn();
    expect(await screen.findByLabelText('Documento o celular')).toBeVisible();
    expect(screen.queryByRole('button', { name: LEER })).not.toBeInTheDocument();
  });
});

describe('leer la cédula al registrar', () => {
  it('llena lo que falta aunque no se haya podido buscar', async () => {
    enRegistro({ [BUSCAR]: () => error(500) });
    await userEvent.type(await screen.findByLabelText('Número de documento'), '52.876.345');
    await userEvent.type(screen.getByLabelText('Celular'), '3001234567');
    await leer();
    expect(await screen.findByText('Leímos el documento')).toBeVisible();
    expect(screen.getByLabelText('Tipo de documento')).toHaveValue('cc');
    expect(screen.getByLabelText('Nombres')).toHaveValue('María de los Ángeles');
    expect(screen.getByLabelText('Celular')).toHaveValue('3001234567');
  });

  it('dos cédulas seguidas no mezclan personas ni heredan la autorización', async () => {
    enRegistro();
    await leer();
    await userEvent.click(await screen.findByRole('radio', { name: 'En persona' }));
    await userEvent.click(screen.getByRole('checkbox'));
    await userEvent.clear(screen.getByLabelText('Número de documento'));
    await leer(CEDULA_DE_PEDRO);
    expect(await screen.findByText('Lo que escribiste no es igual a este documento')).toBeVisible();
    expect(screen.getByLabelText('Número de documento')).toHaveValue('');
    await userEvent.click(await boton('Empezar con este documento'));
    expect(screen.getByLabelText('Número de documento')).toHaveValue('41234567');
    expect(screen.getByLabelText('Nombres')).toHaveValue('Pedro');
    expect(screen.getByLabelText('Apellidos (opcional)')).toHaveValue('Rojas');
    expect(screen.queryByRole('radio', { checked: true })).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { checked: true })).not.toBeInTheDocument();
  });

  it('lo que se escribe mientras se busca también cuenta', async () => {
    let responder: () => void = () => undefined;
    const lenta = new Promise<ReturnType<typeof nadie>>((listo) => {
      responder = () => {
        listo(nadie());
      };
    });
    enRegistro({ [BUSCAR]: () => lenta });
    await leer();
    expect(await boton('Buscando si ya está…')).toBeVisible();
    await userEvent.type(screen.getByLabelText('Número de documento'), '1098764321');
    act(responder);
    expect(await screen.findByText('Lo que escribiste no es igual a este documento')).toBeVisible();
    expect(screen.getByLabelText('Nombres')).toHaveValue('');
  });

  it('si ya está registrado lleva a su ficha y no llena nada', async () => {
    enRegistro({ [BUSCAR]: () => exito({ huespedes: [encontrada], hayMas: false }) });
    await leer();
    expect(await screen.findByText('Ya está registrado')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Ver su ficha' })).toBeVisible();
    expect(screen.getByLabelText('Nombres')).toHaveValue('');
  });
});
