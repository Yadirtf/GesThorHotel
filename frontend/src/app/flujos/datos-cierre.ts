import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';

import { exito } from '@gesthor/dominio';

import { type Manejadores, renderizarApp } from './app-falsa';
import { tocar } from './apoyo-cancelar';
import { conReservas } from './datos-reservas';

// Datos de ejemplo de los flujos de cerrar el día (solo pruebas). En el hotel es miércoles 30 de diciembre de 2026.
export const VER = 'GET /api/v1/cierre-dia';
export const CERRAR = 'POST /api/v1/cierre-dia';
export const ponerHora = (hora = '10:00') => {
  vi.useFakeTimers({ now: new Date(`2026-12-30T${hora}:00-05:00`), toFake: ['Date'] });
};
const id = (numero: number) => `40000000-0000-4000-8000-00000000${numero}`;
export const llegada = (numero: number, cambio: object = {}) => ({
  ...{ reservaId: id(numero), numero, huesped: null as string | null, habitacion: '205' },
  ...{ entrada: '2026-12-29', salida: '2026-12-31', conSenales: false },
  noLlego: { penalidad: '48000.00', hastaCuando: '2027-01-05' } as object | null,
  ...cambio,
});
export const ANA = llegada(1006, { huesped: 'Ana Gil' });
export const salida = (numero: number, cambio: object = {}) => ({
  ...{ reservaId: id(numero), numero, huesped: 'Pedro Rojas', habitacion: '202' },
  ...{ entrada: '2026-12-27', salida: '2026-12-29' },
  ...cambio,
});
export const cierreDe = (cambio: object = {}) => ({
  ultimoCerrado: '2026-12-28' as string | null,
  porCerrar: { desde: '2026-12-29', hasta: '2026-12-29' } as object | null,
  ...{ llegadas: [] as object[], hayMasLlegadas: false },
  ...{ salidas: [] as object[], hayMasSalidas: false },
  ...{ cajas: [] as object[], hayMasCajas: false },
  ...cambio,
});
export const AL_DIA = cierreDe({ ultimoCerrado: '2026-12-29', porCerrar: null });

/** Una API con ese cierre; al cerrar queda al día. */
export const abrirCierre = (
  cierre: object = cierreDe(),
  cambio: Manejadores = {},
  permisos: readonly string[] = [],
  ruta = '/cierre-dia',
) =>
  renderizarApp(ruta, {
    ...conReservas(...permisos),
    [VER]: () => exito(cierre),
    [CERRAR]: () => exito(AL_DIA),
    ...cambio,
  });

export const marcar = async (nombre: RegExp) => {
  await userEvent.click(await screen.findByRole('checkbox', { name: nombre }));
};
/** El botón de la barra y, pasado el tiempo del toque que ya venía en camino, el de la pregunta. */
export const pedirCierre = async (boton = 'Cerrar el día') => {
  await tocar(boton);
  return screen.findByRole('dialog');
};
export const confirmar = async (boton = 'Cerrar el día') => {
  const dialogo = await screen.findByRole('dialog');
  const ahora = performance.now();
  const reloj = vi.spyOn(performance, 'now').mockReturnValue(ahora + 1000);
  const suyo = [...dialogo.querySelectorAll('button')].find((b) => b.textContent === boton);
  await waitFor(() => {
    if (!suyo || suyo.disabled) throw new Error(`No está «${boton}»`);
  });
  if (suyo) await userEvent.click(suyo);
  reloj.mockRestore();
};
