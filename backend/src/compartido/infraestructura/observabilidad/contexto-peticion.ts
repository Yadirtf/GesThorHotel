import { AsyncLocalStorage } from 'node:async_hooks';
import type { Dispositivo } from '../../dominio/dispositivo';

/** Lo que identifica una petición en los logs y en los reportes de errores. */
export interface ContextoPeticion {
  readonly idPeticion: string;
  /** Id que mandó el frontend, para cruzar sus reportes con los logs. */
  readonly idCliente?: string;
  /** Desde qué clase de equipo se pide: es el «desde dónde» del registro de actividad (#67). */
  readonly dispositivo?: Dispositivo;
  empresaId?: string;
  sedeId?: string;
  /** El acceso de soporte con el que se pide (#118): la base solo deja leer y no muestra huéspedes. */
  soporteId?: string;
}

const almacen = new AsyncLocalStorage<ContextoPeticion>();

/** Ejecuta `trabajo` (el resto de la cadena de middleware) dentro del contexto de la petición. */
export function ejecutarConContexto<T>(contexto: ContextoPeticion, trabajo: () => T): T {
  return almacen.run(contexto, trabajo);
}

/** Lo que se deja programado para después no lleva la persona ni el equipo de esta petición. */
export const fueraDePeticion = <T>(trabajo: () => T): T => almacen.exit(trabajo);

export function contextoActual(): ContextoPeticion | undefined {
  return almacen.getStore();
}

/** Lo que se le dice a la base en cada transacción; vacío si no se sabe. */
export const dispositivoActual = (): string => almacen.getStore()?.dispositivo ?? '';

/**
 * Lo llama quien comprueba el token de soporte, antes de abrir ninguna otra transacción (ADR-0044). Sin contexto falla: seguir
 * sería abrir transacciones que pueden escribir y ver huéspedes.
 */
export function anotarSoporte(soporteId: string): void {
  const contexto = almacen.getStore();
  if (!contexto) throw new Error('Un acceso de soporte necesita el contexto de la petición');
  contexto.soporteId = soporteId;
}

/** Vacío si no es una petición de soporte. */
export const soporteActual = (): string => almacen.getStore()?.soporteId ?? '';

/** Lo llama ejecutarEnEmpresa: desde ahí cada log de la petición lleva empresa y sede. */
export function anotarEmpresa(empresaId: string, sedeId: string): void {
  const contexto = almacen.getStore();
  if (!contexto) return;
  contexto.empresaId = empresaId;
  contexto.sedeId = sedeId;
}

/** Campos para pino y Sentry, con los nombres de las columnas de la base. */
export function camposDeContexto(contexto: ContextoPeticion | undefined): Record<string, string> {
  if (!contexto) return {};
  return {
    id_peticion: contexto.idPeticion,
    ...(contexto.idCliente ? { id_cliente: contexto.idCliente } : {}),
    ...(contexto.empresaId ? { empresa_id: contexto.empresaId } : {}),
    ...(contexto.sedeId ? { sede_id: contexto.sedeId } : {}),
    ...(contexto.soporteId ? { soporte_id: contexto.soporteId } : {}),
  };
}
