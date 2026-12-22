import { randomUUID } from 'node:crypto';
import { nocheAlAzar, sembrarHabitacion, sembrarTemporada, sembrarTipo } from './semillas';
import type { TablaAislada } from './probar-aislamiento';

const corto = () => randomUUID().slice(0, 8).toUpperCase();

/**
 * Registro de tablas de negocio. Cada tabla nueva se agrega aquí: aislamiento.test.ts le corre
 * probarAislamiento y catalogo.test.ts falla si una tabla de public no está en esta lista.
 */
export const TABLAS_AISLADAS: readonly TablaAislada[] = [
  // Una fila por empresa: la plantilla insertaría varias. La cubre aislamiento-empresas.test.ts.
  { tabla: 'empresas', conSede: false, pruebaPropia: 'aislamiento-empresas.test.ts' },
  {
    tabla: 'sedes',
    conSede: false,
    // El nombre es único por empresa (#63): cada fila de la plantilla lleva uno distinto.
    columnas: () =>
      Promise.resolve({ nombre: `Sede ${randomUUID()}`, ciudad: 'Santa Marta, Magdalena' }),
    columnaEditable: 'nombre',
    sinBorrar: true,
  },
  // Solo el dueño fundador entra por INSERT (registrar_pertenencia): la plantilla no puede insertar
  // miembros a voluntad. La cubre aislamiento-miembros.test.ts.
  { tabla: 'miembros', conSede: false, pruebaPropia: 'aislamiento-miembros.test.ts' },
  // Filtra solo por empresa (ADR-0013): de ella sale app.sedes. La cubre aislamiento-roles-sede.test.ts.
  { tabla: 'roles_sede', conSede: true, pruebaPropia: 'aislamiento-roles-sede.test.ts' },
  // Lleva quién la creó (un miembro) y columnas que gesthor_app no escribe: aislamiento-invitaciones.test.ts.
  { tabla: 'invitaciones', conSede: false, pruebaPropia: 'aislamiento-invitaciones.test.ts' },
  // Solo de inserción: sin UPDATE ni DELETE para nadie (ADR-0011).
  { tabla: 'movimientos_derecho', conSede: true, pruebaPropia: 'aislamiento-derechos.test.ts' },
  // Inventario de la sede (#65).
  {
    tabla: 'pisos',
    conSede: true,
    columnas: () => Promise.resolve({ id: randomUUID(), nombre: `Piso ${corto()}` }),
    columnaEditable: 'nombre',
  },
  {
    tabla: 'tipos_habitacion',
    conSede: true,
    columnas: () =>
      Promise.resolve({
        id: randomUUID(),
        nombre: `Tipo ${corto()}`,
        capacidad: 2,
        camas: '{"doble":1}',
        amenidades: '{}',
      }),
    columnaEditable: 'nombre',
  },
  {
    tabla: 'habitaciones',
    conSede: true,
    columnas: async (empresaId, sedeId) => ({
      id: randomUUID(),
      numero: corto(),
      tipo_id: await sembrarTipo(empresaId, sedeId),
    }),
    columnaEditable: 'numero',
  },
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
  // Noches ocupadas (#73): hoy solo se insertan.
  {
    tabla: 'estadias',
    conSede: true,
    columnas: async (empresaId, sedeId) => ({
      id: randomUUID(),
      habitacion_id: await sembrarHabitacion(empresaId, sedeId),
      entrada: '2027-01-10',
      salida: '2027-01-12',
    }),
    columnaEditable: 'salida',
    sinCambiar: true,
    sinBorrar: true,
  },
];
