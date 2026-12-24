import axe from 'axe-core';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { exito } from '@gesthor/dominio';

import {
  abrirHoja,
  apoyar,
  dibujar,
  EN,
  FIRMAR,
  HUELLA,
  medirRecuadro,
  mover,
  recuadro,
  soltar,
  TRAZO,
  tocar,
  pantalla,
  trazos,
  SIN_RED,
  devolver,
} from './datos-hoja';

beforeEach(medirRecuadro);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('el huésped firma su hoja de llegada (#98)', () => {
  it('lee su hoja, firma, y recepción ve cuándo firmó', async () => {
    const { de } = abrirHoja();
    await tocar('Pedir la firma');
    const hoja = await pantalla();
    expect(within(hoja).getByText('Hotel Centro')).toBeVisible();
    expect(within(hoja).getByText('Confirmo que llegué. Firmar es voluntario.')).toBeVisible();
    const { violations } = await axe.run(hoja, { rules: { 'color-contrast': { enabled: false } } });
    expect(violations).toEqual([]);
    await dibujar();
    await tocar('Guardar firma');
    expect(await screen.findByText('Gracias. Su firma quedó guardada.')).toBeVisible();
    expect(de(FIRMAR)[0]?.cuerpo).toMatchObject({
      ...{ huella: HUELLA, firma: { tipo: 'trazo', trazos: [TRAZO] } },
    });
    // Ni un segundo toque apurado ni Escape le abren la app al huésped.
    expect(within(await pantalla()).getAllByText('Volver a recepción')[0]).toHaveClass('invisible');
    fireEvent(await pantalla(), new Event('cancel', { cancelable: true }));
    expect(await pantalla()).toBeVisible();
    await devolver();
    expect(await screen.findByText(/^Firmó en pantalla el martes 22 de diciembre/)).toBeVisible();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toHaveTextContent(/^Firmó en pantalla/);
  });

  it('sin firmar no guarda: dice qué falta, y un toque suelto no cuenta', async () => {
    const { de } = abrirHoja();
    await tocar('Pedir la firma');
    const donde = await recuadro();
    apoyar(donde, 10, 10);
    soltar(donde);
    await tocar('Guardar firma');
    expect(await screen.findByText('Firme en el recuadro o escriba su nombre.')).toBeVisible();
    await waitFor(() => {
      expect(screen.getByRole('group', { name: 'Su firma' })).toHaveFocus();
    });
    await dibujar();
    expect(screen.queryByText('Firme en el recuadro o escriba su nombre.')).toBeNull();
    expect(de(FIRMAR)).toHaveLength(0);
  });

  it('la palma u otro dedo no dibuja, y si el sistema corta el gesto lo hecho sigue', async () => {
    abrirHoja();
    await tocar('Pedir la firma');
    const donde = await recuadro();
    apoyar(donde, 100, 100);
    apoyar(donde, 800, 400, 2);
    mover(donde, 900, 400, 2);
    expect(trazos()).toBe(1);
    mover(donde, 200, 100);
    fireEvent.pointerCancel(donde, { pointerId: 1 });
    expect(trazos()).toBe(1);
    apoyar(donde, 300, 300);
    expect(trazos()).toBe(2);
    await tocar('Borrar');
    expect(trazos()).toBe(0);
  });

  it('sin poder dibujar, escribe su nombre con el teclado', async () => {
    const { de } = abrirHoja();
    await tocar('Pedir la firma');
    await tocar('Escribir mi nombre');
    await userEvent.keyboard('{Enter}');
    expect(await screen.findByText('Escriba su nombre completo.')).toBeVisible();
    await userEvent.type(screen.getByLabelText('Su nombre completo'), 'Luz Pérez{Enter}');
    expect(await screen.findByText('Gracias. Su firma quedó guardada.')).toBeVisible();
    expect(de(FIRMAR)[0]?.cuerpo).toMatchObject({ firma: { tipo: 'nombre', nombre: 'Luz Pérez' } });
  });

  it('si se cae la red, reintenta la misma firma', async () => {
    let caida = true;
    const { de } = abrirHoja(undefined, {
      [FIRMAR]: () => (caida ? SIN_RED() : exito({ en: EN })),
    });
    await tocar('Pedir la firma');
    await dibujar();
    await tocar('Guardar firma');
    expect(await screen.findByText('No pudimos confirmar que quedó guardada')).toBeVisible();
    // No se cambia: podría haber quedado la primera.
    expect(screen.queryByRole('button', { name: 'Borrar' })).toBeNull();
    apoyar(await recuadro(), 500, 400);
    caida = false;
    await tocar('Reintentar');
    expect(await screen.findByText('Gracias. Su firma quedó guardada.')).toBeVisible();
    expect(de(FIRMAR)[1]?.cuerpo).toEqual(de(FIRMAR)[0]?.cuerpo);
  });
});
