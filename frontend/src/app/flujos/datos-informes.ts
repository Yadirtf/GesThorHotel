import { screen } from '@testing-library/react';
import { vi } from 'vitest';

import { exito, type Fecha, leerFecha, sumarDias } from '@gesthor/dominio';

import { CON_SESION, type Manejadores, renderizarApp } from './app-falsa';
import { ANA, SEDE_A } from './datos-equipo';

// Datos de ejemplo de los informes (solo pruebas). En el hotel es miércoles 30 de diciembre de 2026.
export const OCUPACION = 'GET /api/v1/informes/ocupacion';
export const ponerHora = (cuando = '2026-12-30T10:00:00-05:00') => {
  vi.useFakeTimers({ now: new Date(cuando), toFake: ['Date'] });
};

const HOY = '2026-12-30';
const NADA = {
  ...{ habitaciones: 0, vendidas: 0, sinLlegada: 0, ingreso: '0.00' },
  ...{ ocupacion: null as string | null, adr: null as string | null },
  revpar: null as string | null,
};
export const cifras = (cambio: object = {}) => ({ ...NADA, ...cambio });
/** Diez habitaciones; los sábados se llenan 8 y los demás días 4, a $ 100.000. */
const diaDe = (fecha: Fecha, desdeCuando: string) => {
  if (fecha < desdeCuando) return { fecha, estado: 'sin-datos', ...NADA };
  const vendidas = new Date(`${fecha}T00:00:00Z`).getUTCDay() === 6 ? 8 : 4;
  return {
    ...{ fecha, estado: fecha >= HOY ? 'por-venir' : 'cerrado' },
    ...cifras({
      ...{ habitaciones: 10, vendidas, ingreso: `${vendidas}00000.00` },
      ...{ ocupacion: `${vendidas}0.0`, adr: '100000.00', revpar: `${vendidas}0000.00` },
    }),
  };
};
const fecha = (texto: string): Fecha => {
  const leida = leerFecha(texto);
  if (!leida) throw new Error(texto);
  return leida;
};
export function informeDe(desde: string, hasta: string, cambio: object = {}, desdeCuando = desde) {
  const dias = [];
  for (let d = fecha(desde); d <= hasta; d = sumarDias(d, 1)) dias.push(diaDe(d, desdeCuando));
  return {
    ...{ desde, hasta, primerCierre: desde, sinCerrar: 0, cobrosPorCancelar: '0.00' },
    cumplido: cifras({
      ...{ habitaciones: 290, vendidas: 132, ingreso: '13200000.00' },
      ...{ ocupacion: '45.5', adr: '100000.00', revpar: '45517.00' },
    }),
    porVenir: cifras({
      ...{ habitaciones: 20, vendidas: 8, ingreso: '800000.00' },
      ...{ ocupacion: '40.0', adr: '100000.00', revpar: '40000.00' },
    }),
    dias,
    ...cambio,
  };
}

/** La sede con ese permiso y una API que responde el informe de los días que le pidan. */
export const conInformes = (
  cambio: Manejadores = {},
  permisos: readonly string[] = ['informes.ver'],
): Manejadores => ({
  ...CON_SESION,
  'GET /api/v1/mi-acceso': () =>
    exito({
      ...{ miembroId: ANA, esDueno: false },
      sedes: [{ sedeId: SEDE_A, nombre: 'Centro', rol: 'contador', permisos, modulos: [] }],
    }),
  [OCUPACION]: (_c, _p, consulta) =>
    exito(informeDe(String(consulta?.desde), String(consulta?.hasta))),
  ...cambio,
});
export const abrirInformes = (ruta = '/informes', cambio?: Manejadores) =>
  renderizarApp(ruta, conInformes(cambio));
export const fechas = () => screen.findByLabelText('Fechas');
