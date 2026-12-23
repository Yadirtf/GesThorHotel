import { exito } from '@gesthor/dominio';

import { CON_SESION, type Manejadores, PERFIL } from './app-falsa';
import { ANA, SEDE_A, SEDE_B } from './datos-equipo';

export const ORDEN_ID = '44444444-4444-4444-8444-444444444444';
export const RUTA_ORDEN = `/pagar/${ORDEN_ID}`;

export const orden = (estado = 'pendiente', pago: string | null = null) => ({
  ordenId: ORDEN_ID,
  oferta: 1,
  planId: '11111111-1111-4111-8111-111111111111',
  planNombre: 'Esencial',
  sedes: [{ sedeId: SEDE_A, habitaciones: 20, modulos: ['facturacion-electronica'] }],
  subtotal: '159000.00',
  iva: '30210.00',
  total: '189210.00',
  estado,
  modo: 'prueba',
  vigencia: null as { desde: string; ultimoDia: string } | null,
  motivoRechazo: null as string | null,
  pago: pago && { referencia: 'gta-abc', estado: pago, venceEn: '2026-12-23T12:30:00.000Z' },
});

export const VER = 'GET /api/v1/ordenes-plan/{ordenId}';
export const CREAR = 'POST /api/v1/ordenes-plan';
export const PAGAR = 'POST /api/v1/ordenes-plan/{ordenId}/pagos';
export const CONFIRMAR = 'POST /api/v1/ordenes-plan/{ordenId}/confirmacion';

export const MI_PLAN = 'GET /api/v1/mi-plan';

/** El dueño de un hotel con esas sedes: ve y paga su plan. */
export const duenoDe = (...nombres: readonly string[]) => ({
  miembroId: ANA,
  esDueno: true,
  sedes: nombres.map((nombre, i) => ({
    sedeId: [SEDE_A, SEDE_B][i],
    nombre,
    rol: 'dueno',
    permisos: ['suscripcion.ver', 'suscripcion.pagar', 'sedes.gestionar'],
    modulos: [],
  })),
});

export const COMO_OPERADOR: Manejadores = {
  ...CON_SESION,
  'GET /api/v1/sesion/yo': () => exito({ ...PERFIL, operador: true }),
  'GET /api/v1/mi-acceso': () => exito(duenoDe('Centro')),
};
