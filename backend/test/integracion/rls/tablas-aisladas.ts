import { randomInt, randomUUID } from 'node:crypto';
import {
  sembrarHabitacion,
  sembrarHuesped,
  sembrarPolitica,
  sembrarReserva,
  sembrarResponsable,
  sembrarTipo,
} from './semillas';
import { TABLA_ARQUEOS, TABLA_REPARTOS, TABLA_TRASLADOS } from './tablas-folios';
import type { TablaAislada } from './probar-aislamiento';
import { TABLAS_CIERRES } from './tablas-cierres';
import { TABLAS_FIRMAS } from './tablas-firmas';
import { TABLAS_GRUPOS } from './tablas-grupos';
import { TABLAS_COBROS } from './tablas-cobros';
import { TABLAS_HABITACIONES } from './tablas-habitaciones';
import { TABLAS_TARIFAS } from './tablas-tarifas';

const numeroAlAzar = () => randomInt(1000, 2_000_000_000);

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
  // La escribe un disparador y nadie más (ADR-0016): aislamiento-auditoria.test.ts.
  { tabla: 'auditoria', conSede: true, pruebaPropia: 'aislamiento-auditoria.test.ts' },
  ...TABLAS_HABITACIONES,
  ...TABLAS_TARIFAS,
  // Noches ocupadas (#73): se sueltan al cancelar (#95) y se mueven (#85). Las fechas exigen sus noches.
  {
    tabla: 'estadias',
    conSede: true,
    columnas: async (empresaId, sedeId) => ({
      id: randomUUID(),
      habitacion_id: await sembrarHabitacion(empresaId, sedeId),
      entrada: '2027-01-10',
      salida: '2027-01-12',
      reserva_id: await sembrarReserva(empresaId, sedeId),
    }),
    columnaEditable: 'version',
    sinBorrar: true,
  },
  // Reservas y el precio de cada noche (#80). Una noche se quita al cambiar las fechas (#85); su precio no se edita.
  {
    tabla: 'reservas',
    conSede: true,
    columnas: async (empresaId, sedeId) => ({
      id: randomUUID(),
      numero: numeroAlAzar() + 1001,
      tipo_id: await sembrarTipo(empresaId, sedeId),
      personas: 2,
      politica: await sembrarPolitica(empresaId, sedeId),
    }),
    columnaEditable: 'personas',
    sinCambiar: true,
    sinBorrar: true,
  },
  {
    tabla: 'noches_reserva',
    conSede: true,
    columnas: async (empresaId, sedeId) => ({
      reserva_id: await sembrarReserva(empresaId, sedeId),
      fecha: '2027-01-10',
      precio: '120000',
    }),
    columnaId: 'reserva_id',
    columnaEditable: 'precio',
    sinCambiar: true,
  },
  // Cancelaciones (#95): una por reserva, y no se tocan.
  {
    tabla: 'cancelaciones',
    conSede: true,
    columnas: async (empresaId, sedeId) => ({
      reserva_id: await sembrarReserva(empresaId, sedeId),
      motivo: 'huesped',
      penalidad: '24000',
    }),
    columnaId: 'reserva_id',
    columnaEditable: 'penalidad',
    sinCambiar: true,
    sinBorrar: true,
  },
  // Check-in (#98): solo se le puede agregar quién llegó, si faltaba.
  {
    tabla: 'llegadas',
    conSede: true,
    columnas: async (empresaId, sedeId) => ({
      id: randomUUID(),
      reserva_id: await sembrarReserva(empresaId, sedeId),
      primera_noche: '2027-01-10',
    }),
    columnaEditable: 'huesped_id',
    sinBorrar: true,
  },
  // Check-out (#102): solo se agrega; deshacerlo es soltarlo de la estadía.
  {
    tabla: 'salidas',
    conSede: true,
    columnas: async (empresaId, sedeId) => ({
      id: randomUUID(),
      reserva_id: await sembrarReserva(empresaId, sedeId),
    }),
    columnaEditable: 'reserva_id',
    sinCambiar: true,
    sinBorrar: true,
  },
  // Consumos y pagos (#86): se anulan con otro igual en contra, nunca se tocan.
  {
    tabla: 'movimientos_folio',
    conSede: true,
    columnas: async (empresaId, sedeId) => ({
      id: randomUUID(),
      reserva_id: await sembrarReserva(empresaId, sedeId),
      tipo: 'pago',
      monto: '50000',
      medio: 'efectivo',
    }),
    columnaEditable: 'monto',
    sinCambiar: true,
    sinBorrar: true,
  },
  // Empresas y agencias (#92): se archivan, no se borran.
  {
    tabla: 'companias',
    conSede: false,
    columnas: () =>
      Promise.resolve({
        id: randomUUID(),
        nit: String(randomInt(100_000_000, 999_999_999)),
        razon_social: 'Agencia',
        correo: 'pagos@agencia.com',
      }),
    columnaEditable: 'razon_social',
    sinBorrar: true,
  },
  // Políticas de la sede (#70): cada cambio es una fila nueva.
  {
    tabla: 'politicas_sede',
    conSede: true,
    columnas: () =>
      Promise.resolve({
        numero: numeroAlAzar(),
        hora_entrada: '15:00',
        hora_salida: '12:00',
        recibe_ninos: 'true',
        recibe_mascotas: 'false',
      }),
    columnaId: 'numero',
    columnaEditable: 'hora_salida',
    sinCambiar: true,
    sinBorrar: true,
  },
  // Huéspedes de la empresa y su autorización de datos (#72). Nada se borra; una decisión tampoco se cambia.
  {
    tabla: 'responsables_datos',
    conSede: false,
    columnas: () =>
      Promise.resolve({
        numero: numeroAlAzar(),
        razon_social: 'Hotel de prueba',
        nit: '900000001',
        correo: 'datos@hotel.test',
        telefono: '+573001112233',
      }),
    columnaId: 'numero',
    columnaEditable: 'correo',
    sinCambiar: true,
    sinBorrar: true,
  },
  {
    tabla: 'huespedes',
    conSede: false,
    columnas: () =>
      Promise.resolve({ id: randomUUID(), nombres: 'Ana', telefono: '+573001234567' }),
    columnaEditable: 'nombres',
    sinBorrar: true,
  },
  {
    tabla: 'autorizaciones_huesped',
    conSede: false,
    columnas: async (empresaId) => ({
      huesped_id: await sembrarHuesped(empresaId),
      numero: 1,
      decision: 'otorgada',
      version_texto: '2026-12-24',
      responsable: await sembrarResponsable(empresaId, numeroAlAzar()),
      canal: 'presencial',
    }),
    columnaId: 'huesped_id',
    columnaEditable: 'decision',
    sinCambiar: true,
    sinBorrar: true,
  },
  ...[...TABLAS_COBROS, ...TABLAS_GRUPOS, ...TABLAS_FIRMAS, ...TABLAS_CIERRES],
  TABLA_REPARTOS,
  TABLA_TRASLADOS,
  // Una abierta por persona, y cerrarla exige contarla: aislamiento-caja.test.ts.
  { tabla: 'turnos_caja', conSede: true, pruebaPropia: 'aislamiento-caja.test.ts' },
  TABLA_ARQUEOS,
  // Un pago necesita caja y que la empresa deba: aislamiento-pagos-compania.test.ts.
  { tabla: 'pagos_compania', conSede: true, pruebaPropia: 'aislamiento-pagos-compania.test.ts' },
];
