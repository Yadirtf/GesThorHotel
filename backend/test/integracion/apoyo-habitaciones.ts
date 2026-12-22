import { randomUUID } from 'node:crypto';
import { afterAll } from 'vitest';
import type { Solicitante } from '../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import type { EjecutorEmpresa } from '../../src/compartido/infraestructura/base-datos/ejecutor-empresa';
import { ejecutarEnEmpresa } from '../../src/compartido/infraestructura/base-datos/ejecutar-en-empresa';
import { ConsultarInventario } from '../../src/modulos/habitaciones/aplicacion/consultar-inventario';
import { GestionarHabitaciones } from '../../src/modulos/habitaciones/aplicacion/gestionar-habitaciones';
import { GestionarPisos } from '../../src/modulos/habitaciones/aplicacion/gestionar-pisos';
import { GestionarTipos } from '../../src/modulos/habitaciones/aplicacion/gestionar-tipos';
import { type Camas } from '../../src/modulos/habitaciones/dominio/inventario';
import { RepositorioInventarioPg } from '../../src/modulos/habitaciones/infraestructura/repositorio-inventario-pg';
import { armarSesionesPg } from './apoyo-sesiones';

/** Casos de uso del inventario (#65) sobre la base real: gesthor_app con RLS, bloqueo por sede y choques traducidos. */
export const s = armarSesionesPg();
afterAll(s.cerrarConexiones);
const ejecutor: EjecutorEmpresa = { ejecutar: (ctx, t) => ejecutarEnEmpresa(s.app, ctx, t) };
const repositorio = new RepositorioInventarioPg(ejecutor);
const reloj = { ahora: () => new Date() };
export const consultar = new ConsultarInventario(repositorio);
export const habitaciones = new GestionarHabitaciones(repositorio, reloj);
export const pisos = new GestionarPisos(repositorio, reloj);
export const tipos = new GestionarTipos(repositorio, reloj);
export const codigo = (r: { ok: boolean; error?: { codigo: string } }) =>
  r.ok ? 'ok' : r.error?.codigo;

/** Dueño de un hotel recién registrado con dos sedes, parado en la que se indique. */
export interface Hotel {
  readonly empresaId: string;
  readonly centro: Solicitante;
  readonly playa: Solicitante;
}
export async function hotelNuevo(): Promise<Hotel> {
  const { empresaId, sedeId, cuentaId } = await s.registrarCuenta();
  const playa = randomUUID();
  await s.admin.pool.query(
    "INSERT INTO sedes (empresa_id, id, nombre, ciudad) VALUES ($1, $2, 'Playa', 'Santa Marta')",
    [empresaId, playa],
  );
  const en = (sedeActivaId: string) =>
    ({
      empresaId,
      cuentaId,
      acceso: { sedeActivaId, sedes: [{ sedeId }, { sedeId: playa }] },
    }) as unknown as Solicitante;
  return { empresaId, centro: en(sedeId), playa: en(playa) };
}
export const tipoNuevo = (
  nombre = `Tipo ${randomUUID().slice(0, 8)}`,
  camas: Camas = { doble: 1 },
) => ({
  tipoId: randomUUID(),
  nombre,
  capacidad: 2,
  camas,
  amenidades: [] as const,
});
export const lote = (
  tipoId: string,
  numeros: string[],
  piso: { pisoId: string; nombre?: string } | null = null,
) => ({
  tipoId,
  piso,
  habitaciones: numeros.map((numero) => ({ habitacionId: randomUUID(), numero })),
});
export const eventos = async (empresaId: string) =>
  (
    await s.admin.pool.query<{ tipo: string }>(
      `SELECT tipo FROM plataforma.outbox WHERE empresa_id = $1 AND tipo LIKE 'habitaciones.%'`,
      [empresaId],
    )
  ).rows.map((r) => r.tipo);
