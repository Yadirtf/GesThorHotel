import { act, cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { exito } from '@gesthor/dominio';

import { type Manejadores, renderizarApp } from './app-falsa';
import { FRANJA_CEDULA, FRANJA_PASAPORTE } from './datos-cedula';
import { BUSCAR, conHuespedes, encontrada } from './datos-huespedes';

type Abrir = (video: unknown, avisos: { readonly alLeer: (codigo: string) => void }) => unknown;
const abrir = vi.hoisted(() => vi.fn<Abrir>());
vi.mock('@/funcionalidades/huespedes/infraestructura/camara/camara-navegador', () => ({
  crearCamaraNavegador: () => ({ abrir }),
}));
beforeEach(() => {
  abrir.mockResolvedValue(exito({ deFrente: false }));
});
afterEach(cleanup);

async function leer(franja: string) {
  await userEvent.click(
    await screen.findByRole('button', { name: 'Leer documento con la cámara' }),
  );
  await screen.findByText('Buscando el documento…');
  act(() => {
    abrir.mock.lastCall?.[1].alLeer(franja);
  });
}
async function registrarLeyendo(franja: string, extra: Manejadores = {}) {
  const app = renderizarApp('/huespedes/nuevo', { ...conHuespedes(), ...extra });
  await leer(franja);
  return app;
}
const nadie = () => exito({ huespedes: [], hayMas: false });

describe('leer la franja del documento al registrar (#98)', () => {
  it('la cédula digital llena los datos y pide revisar tildes y eñes', async () => {
    const { de } = await registrarLeyendo(FRANJA_CEDULA, { [BUSCAR]: nadie });
    expect(await screen.findByText(/no trae tildes ni eñes/)).toBeVisible();
    expect(de(BUSCAR)[0]?.cuerpo).toEqual({ texto: '52876345' });
    expect(screen.getByLabelText('Tipo de documento')).toHaveValue('cc');
    expect(screen.getByLabelText('Nombres')).toHaveValue('Maria de los');
    expect(screen.getByLabelText('Apellidos (opcional)')).toHaveValue('Penaranda Gomez');
  });

  it('no pisa el nombre completo y con tildes que ya se había escrito', async () => {
    renderizarApp('/huespedes/nuevo', { ...conHuespedes(), [BUSCAR]: nadie });
    await userEvent.type(await screen.findByLabelText('Número de documento'), '52876345');
    await userEvent.type(screen.getByLabelText('Nombres'), 'María de los Ángeles');
    await leer(FRANJA_CEDULA);
    expect(await screen.findByText('Leímos el documento')).toBeVisible();
    expect(screen.getByLabelText('Nombres')).toHaveValue('María de los Ángeles');
    expect(screen.getByLabelText('Apellidos (opcional)')).toHaveValue('Penaranda Gomez');
  });

  it('el pasaporte queda como pasaporte', async () => {
    await registrarLeyendo(FRANJA_PASAPORTE, { [BUSCAR]: nadie });
    expect(await screen.findByText('Leímos el documento')).toBeVisible();
    expect(screen.getByLabelText('Tipo de documento')).toHaveValue('pasaporte');
    expect(screen.getByLabelText('Número de documento')).toHaveValue('L898902C3');
    expect(screen.getByLabelText('Nombres')).toHaveValue('Anna Maria');
  });

  it('quien ya estaba con ese número y ese tipo no se registra dos veces', async () => {
    await registrarLeyendo(FRANJA_CEDULA, {
      [BUSCAR]: () => exito({ huespedes: [encontrada], hayMas: false }),
    });
    expect(await screen.findByText('Ya está registrado')).toBeVisible();
    expect(screen.getByLabelText('Nombres')).toHaveValue('');
  });
});
