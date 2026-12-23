import { randomBytes, randomUUID } from 'node:crypto';
import { ESENCIAL } from '../../unitarias/oferta-en-memoria';
import type { TablaAislada } from './probar-aislamiento';
import { ofertaSembrada, sembrarOrden } from './semillas-cobros';

/** Lo que contrata y paga cada empresa (#75): nada se borra y solo avanza el estado. */
export const TABLAS_COBROS: readonly TablaAislada[] = [
  {
    tabla: 'ordenes_plan',
    conSede: false,
    columnas: async () => ({
      id: randomUUID(),
      oferta_numero: await ofertaSembrada(),
      plan_id: ESENCIAL.planId,
      catalogo_version: '2026-12-14',
      subtotal: '120000',
      iva: '22800',
    }),
    columnaEditable: 'estado',
    sinBorrar: true,
  },
  {
    tabla: 'orden_plan_sedes',
    conSede: false,
    columnas: async (empresaId) => ({
      orden_id: await sembrarOrden(empresaId),
      numero: 1,
      habitaciones: 20,
      modulos: '{}',
    }),
    columnaId: 'orden_id',
    columnaEditable: 'habitaciones',
    sinCambiar: true,
    sinBorrar: true,
  },
  {
    tabla: 'pagos_plan',
    conSede: false,
    columnas: async (empresaId) => ({
      referencia: `gta-${randomBytes(16).toString('hex')}`,
      orden_id: await sembrarOrden(empresaId),
      modo: 'prueba',
      creado_en: '2026-12-23T15:00:00Z',
      vence_en: '2026-12-23T15:30:00Z',
    }),
    columnaId: 'referencia',
    columnaEditable: 'estado',
    sinBorrar: true,
  },
];
