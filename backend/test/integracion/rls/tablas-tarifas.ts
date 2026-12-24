import { randomUUID } from 'node:crypto';
import type { TablaAislada } from './probar-aislamiento';
import { nocheAlAzar, sembrarTemporada, sembrarTipo } from './semillas';
import { sembrarCompania, sembrarConvenio } from './semillas-convenios';

const corto = () => randomUUID().slice(0, 8).toUpperCase();

/** Las tablas del módulo de tarifas, para el registro de tablas-aisladas.ts. */
export const TABLAS_TARIFAS: readonly TablaAislada[] = [
  // Tarifas de la sede (#71). El precio base se cambia, no se quita.
  {
    tabla: 'tarifas_base',
    conSede: true,
    columnas: async (empresaId, sedeId) => ({
      tipo_id: await sembrarTipo(empresaId, sedeId),
      precio: '120000',
    }),
    columnaId: 'tipo_id',
    columnaEditable: 'precio',
    sinBorrar: true,
  },
  {
    tabla: 'temporadas',
    conSede: true,
    columnas: () => {
      const noche = nocheAlAzar();
      return Promise.resolve({ id: randomUUID(), nombre: 'Puente', desde: noche, hasta: noche });
    },
    columnaEditable: 'nombre',
  },
  // Planes de precio (#79). Se archivan, no se borran.
  {
    tabla: 'planes',
    conSede: true,
    columnas: () =>
      Promise.resolve({
        id: randomUUID(),
        nombre: `Plan ${corto()}`,
        descuento: 10,
        no_reembolsable: 'false',
      }),
    columnaEditable: 'descuento',
    sinBorrar: true,
  },
  // La tarifa de convenio de una empresa en la sede (#92).
  {
    tabla: 'convenios',
    conSede: true,
    columnas: async (empresaId, sedeId) => ({
      compania_id: await sembrarCompania(empresaId),
      plan_id: await sembrarConvenio(empresaId, sedeId),
    }),
    columnaId: 'compania_id',
    columnaEditable: 'plan_id',
  },
  {
    tabla: 'precios_temporada',
    conSede: true,
    columnas: async (empresaId, sedeId) => ({
      temporada_id: await sembrarTemporada(empresaId, sedeId),
      tipo_id: await sembrarTipo(empresaId, sedeId),
      precio: '180000',
    }),
    columnaId: 'tipo_id',
    columnaEditable: 'precio',
  },
];
