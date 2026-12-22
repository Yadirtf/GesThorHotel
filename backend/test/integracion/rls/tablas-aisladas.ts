import { randomInt, randomUUID } from 'node:crypto';
import {
  nocheAlAzar,
  sembrarHabitacion,
  sembrarHuesped,
  sembrarPolitica,
  sembrarReserva,
  sembrarResponsable,
  sembrarTemporada,
  sembrarTipo,
} from './semillas';
import type { TablaAislada } from './probar-aislamiento';

const corto = () => randomUUID().slice(0, 8).toUpperCase();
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
  // Noches ocupadas (#73): solo cambia `liberada_por`, al cancelar (#95).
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
    columnaEditable: 'salida',
    sinCambiar: true,
    sinBorrar: true,
  },
  // Reservas y el precio de cada noche (#80): hoy solo se insertan.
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
    sinBorrar: true,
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
      version_texto: '2026-12-22',
      responsable: await sembrarResponsable(empresaId, numeroAlAzar()),
      canal: 'presencial',
    }),
    columnaId: 'huesped_id',
    columnaEditable: 'decision',
    sinCambiar: true,
    sinBorrar: true,
  },
];
