import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { exito } from '@gesthor/dominio';

import { error, type Manejadores } from './app-falsa';
import { llegadaDe, PREPARAR, preparada } from './datos-check-in';
import {
  abrirHoja,
  dibujar,
  EN,
  estadoDe,
  firmada,
  FIRMAR,
  HOJA,
  medirRecuadro,
  boton,
  tocar,
  pantalla,
  trazos,
  SIN_RED,
  devolver,
  volverALaPestana,
} from './datos-hoja';
import { acceso } from './datos-huespedes';

const ACCESO = 'GET /api/v1/mi-acceso';
beforeEach(medirRecuadro);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('el equipo en manos del huésped (#98)', () => {
  it('Escape no cierra: pregunta, y seguir deja la firma como estaba', async () => {
    abrirHoja();
    await tocar('Pedir la firma');
    await dibujar();
    const hoja = (await pantalla()) as HTMLDialogElement;
    fireEvent(hoja, new Event('cancel', { cancelable: true }));
    expect(await screen.findByText('La firma sin guardar se borrará.')).toBeVisible();
    await tocar('Seguir con la hoja');
    expect(trazos()).toBe(1);
    // El segundo Escape seguido lo cierra el navegador sin avisar: se vuelve a abrir.
    hoja.close();
    await waitFor(() => {
      expect(hoja.open).toBe(true);
    });
  });

  it('«Atrás» no sale ni pregunta', async () => {
    const confirmar = vi.spyOn(window, 'confirm');
    const { enrutador } = abrirHoja();
    await tocar('Pedir la firma');
    await pantalla();
    const antes = enrutador.state.location.pathname;
    void enrutador.navigate({ to: '/reservas' });
    await new Promise((r) => setTimeout(r, 50));
    expect(enrutador.state.location.pathname).toBe(antes);
    expect(await pantalla()).toBeVisible();
    expect(confirmar).not.toHaveBeenCalled();
  });

  it('mientras firma, volver a la pestaña no cambia nada debajo', async () => {
    const { de } = abrirHoja();
    await tocar('Pedir la firma');
    await dibujar();
    const lecturas = de(PREPARAR).length;
    volverALaPestana();
    await new Promise((r) => setTimeout(r, 50));
    expect(de(PREPARAR)).toHaveLength(lecturas);
    expect(trazos()).toBe(1);
  });

  const conDuda = async (extra: Manejadores) => {
    const app = abrirHoja(undefined, extra);
    await tocar('Pedir la firma');
    await dibujar();
    await tocar('Guardar firma');
    await screen.findByText('No pudimos confirmar que quedó guardada');
    await tocar('Soy de recepción');
    expect(screen.queryByText('La firma sin guardar se borrará.')).toBeNull();
    await tocar('Volver a recepción');
    return app;
  };
  const NO_SABEMOS = 'No sabemos si la firma quedó guardada';

  it('de vuelta en recepción sin saber si quedó, se guarda sin pedirla otra vez', async () => {
    let caida = true;
    const { de } = await conDuda({ [FIRMAR]: () => (caida ? SIN_RED() : exito({ en: EN })) });
    expect(await screen.findByText(NO_SABEMOS)).toBeVisible();
    expect(await screen.findByText(/^No pudimos conectar/)).toBeVisible();
    caida = false;
    await tocar('Guardar ahora');
    await waitFor(() => {
      expect(screen.queryByText(NO_SABEMOS)).toBeNull();
    });
    // En la hoja, sola al volver y al tocar «Guardar ahora».
    expect(de(FIRMAR)).toHaveLength(3);
  });

  it('si había quedado y solo se perdió la respuesta, recepción la ve firmada', async () => {
    let veces = 0;
    await conDuda({
      [FIRMAR]: () => (veces++ === 0 ? SIN_RED() : exito({ en: EN })),
      [HOJA]: () => exito(veces > 0 ? firmada() : estadoDe()),
    });
    expect(await screen.findByText(/^Firmó en pantalla/)).toBeVisible();
    expect(screen.queryByText(NO_SABEMOS)).toBeNull();
  });

  it('descartarla se confirma', async () => {
    await conDuda({ [FIRMAR]: SIN_RED });
    await tocar('Descartarla');
    await tocar('Conservarla');
    expect(screen.getByText(NO_SABEMOS)).toBeVisible();
    await tocar('Descartarla');
    await tocar('Descartar la firma');
    expect(await screen.findByText('Quitamos la firma de esta pantalla.')).toBeVisible();
    expect(await boton('Pedir la firma')).toBeVisible();
  });

  it('una lectura que llega tarde no le cierra la hoja, y después se puede navegar', async () => {
    const lecturas: (() => void)[] = [];
    const { enrutador } = abrirHoja(undefined, {
      [PREPARAR]: () =>
        lecturas.length === 0
          ? (lecturas.push(() => undefined), exito(preparada({ llegada: llegadaDe() })))
          : new Promise((listo) => {
              lecturas.push(() => {
                listo(exito(preparada()));
              });
            }),
    });
    await boton('Pedir la firma');
    // Pedida justo antes de prestar el equipo.
    volverALaPestana();
    await waitFor(() => {
      expect(lecturas).toHaveLength(2);
    });
    await tocar('Pedir la firma');
    await dibujar();
    lecturas[1]?.();
    await new Promise((r) => setTimeout(r, 50));
    expect(trazos()).toBe(1);
    await tocar('Soy de recepción');
    await tocar('Volver a recepción');
    expect(await boton('Hacer check-in en la 201')).toBeVisible();
    await enrutador.navigate({ to: '/reservas' });
    expect(enrutador.state.location.pathname).toBe('/reservas');
  });

  it('si se va la señal al volver a la pestaña, el acceso que tenía sigue', async () => {
    let sinRed = false;
    const { enrutador, de } = abrirHoja(undefined, {
      [ACCESO]: () =>
        sinRed ? SIN_RED() : exito(acceso('reservas.gestionar', 'huespedes.gestionar')),
    });
    await tocar('Pedir la firma');
    await dibujar();
    sinRed = true;
    const antes = de(ACCESO).length;
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 60_000);
    volverALaPestana();
    await waitFor(() => {
      expect(de(ACCESO).length).toBeGreaterThan(antes);
    });
    await new Promise((r) => setTimeout(r, 50));
    expect(trazos()).toBe(1);
    expect(enrutador.state.location.pathname).toContain('check-in');
  });

  it.each([
    ['firma.ya_registrada', 'Esta hoja ya estaba firmada'],
    ['firma.hoja_cambio', 'La reserva cambió mientras firmaba'],
    ['firma.sin_autorizacion', 'Ya no podemos guardar ni mostrar su firma'],
    ['llegada.no_registrada', 'Este check-in se deshizo'],
  ])(
    'si no se pudo (%s), al huésped se le agradece y recepción sabe por qué',
    async (codigo, t) => {
      abrirHoja(undefined, { [FIRMAR]: () => error(409, codigo) });
      await tocar('Pedir la firma');
      await dibujar();
      await tocar('Guardar firma');
      expect(await screen.findByText('No pudimos guardar su firma')).toBeVisible();
      expect(screen.queryByText(t)).toBeNull();
      await devolver();
      expect(await screen.findByText(t)).toBeVisible();
    },
  );
});
