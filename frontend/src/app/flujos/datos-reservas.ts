import { exito, fechaEn, sumarDias } from '@gesthor/dominio';

import { type Manejadores } from './app-falsa';
import { acceso, BUSCAR, conHuespedes, encontrada } from './datos-huespedes';

// Datos de ejemplo de los flujos de reservas (solo pruebas).
export const COTIZAR = 'GET /api/v1/disponibilidad';
export const RESERVAR = 'POST /api/v1/reservas';
export const ULTIMAS = 'GET /api/v1/reservas';
export const DOBLE = '30000000-0000-4000-8000-000000000001';
export const FAMILIAR = '30000000-0000-4000-8000-000000000002';

export const POR_NUMERO = 'GET /api/v1/reservas/numero/{numero}';
export const COSTO = 'GET /api/v1/reservas/{reservaId}/cancelacion';
export const CANCELAR = 'POST /api/v1/reservas/{reservaId}/cancelacion';

export const HOY = fechaEn(new Date(), 'America/Bogota');
export const MANANA = sumarDias(HOY, 1);

export const tipoDe = (cambio: object = {}) => ({
  tipoId: DOBLE,
  nombre: 'Doble',
  capacidad: 2,
  libres: 3,
  problema: null,
  total: '180000.00',
  tramos: [{ desde: HOY, noches: 1, precio: '180000.00' }],
  planes: [] as readonly object[],
  ...cambio,
});
export const familiar = (cambio: object = {}) =>
  tipoDe({
    tipoId: FAMILIAR,
    nombre: 'Familiar',
    capacidad: 5,
    libres: 1,
    total: '320000.00',
    tramos: [{ desde: HOY, noches: 1, precio: '320000.00' }],
    ...cambio,
  });

/** Responde con las fechas por las que se pregunta. */
export const cotiza =
  (
    tipos: readonly object[],
    otrasFechas: readonly object[] = [],
    estanciaMinima: number | null = null,
    planes: readonly object[] = [],
  ) =>
  (_cuerpo: unknown, _parametros: unknown, consulta?: Readonly<Record<string, string>>) =>
    exito({
      hoy: HOY,
      entrada: consulta?.['entrada'] ?? HOY,
      salida: consulta?.['salida'] ?? MANANA,
      estanciaMinima,
      tipos,
      planes,
      otrasFechas,
    });

export const reservaDe = (cambio: object = {}) => ({
  reservaId: '40000000-0000-4000-8000-000000000001',
  numero: 1042,
  entrada: HOY,
  salida: MANANA,
  personas: 2,
  tipo: 'Doble',
  huesped: 'Luz Marina Pérez',
  compania: null as string | null,
  plan: null,
  total: '180000.00',
  cancelacion: null,
  cancelable: ['huesped', 'hotel'],
  grupo: null as object | null,
  llegada: null as object | null,
  cierre: null as object | null,
  ...cambio,
});

/** La API guarda lo que le pidan. */
export const reserva =
  (cambio: object = {}) =>
  (cuerpo: unknown) => {
    const { reservaId, entrada, salida, personas, huespedId } = cuerpo as Record<string, unknown>;
    const huesped = huespedId ? 'Luz Marina Pérez' : null;
    return exito(reservaDe({ reservaId, entrada, salida, personas, huesped, ...cambio }));
  };

export const conReservas = (...permisos: string[]): Manejadores => ({
  ...conHuespedes(),
  'GET /api/v1/mi-acceso': () =>
    exito(acceso('reservas.gestionar', 'huespedes.gestionar', ...permisos)),
  'GET /api/v1/politicas': () =>
    exito({
      horaEntrada: '15:00',
      horaSalida: '12:00',
      diasCancelacionGratis: null,
      recibeNinos: true,
      recibeMascotas: false,
      version: 1,
    }),
  [COTIZAR]: cotiza([familiar(), tipoDe()]),
  [ULTIMAS]: () => exito({ reservas: [], siguiente: null }),
  [RESERVAR]: reserva(),
  [BUSCAR]: () => exito({ huespedes: [encontrada], hayMas: false }),
});
