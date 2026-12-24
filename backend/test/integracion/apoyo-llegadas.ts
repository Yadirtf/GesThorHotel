import { randomUUID } from 'node:crypto';
import { expect } from 'vitest';
import type { Solicitante } from '../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import type { Permiso } from '../../src/compartido/dominio/permisos';
import { CambiarEstadoDelDia } from '../../src/modulos/habitaciones/aplicacion/cambiar-estado-del-dia';
import { EstadosDelDiaPg } from '../../src/modulos/habitaciones/infraestructura/estados-del-dia-pg';
import { habitacionesVendiblesPg } from '../../src/modulos/habitaciones/infraestructura/habitaciones-vendibles-pg';
import { NombresHuespedesPg } from '../../src/modulos/huespedes/infraestructura/nombres-huespedes-pg';
import { DeshacerLlegada } from '../../src/modulos/reservas/aplicacion/deshacer-llegada';
import { PrepararLlegada } from '../../src/modulos/reservas/aplicacion/preparar-llegada';
import {
  type PedidoDeLlegada,
  RegistrarLlegada,
} from '../../src/modulos/reservas/aplicacion/registrar-llegada';
import { RepositorioLlegadasPg } from '../../src/modulos/reservas/infraestructura/repositorio-llegadas-pg';
import type { MotivoDeDeshacer } from '../../src/modulos/reservas/dominio/llegada';
import { codigo, s } from './apoyo-habitaciones';
import { crear, ejecutor, hotel, nombrar, otroEjecutor, pedido, tipoCon } from './apoyo-reservas';

/** El check-in sobre la base real (#98). */
const reloj = { ahora: () => new Date() };
const repositorio = () => new RepositorioLlegadasPg(otroEjecutor(), habitacionesVendiblesPg);
/** Con sus propios turnos, como otro proceso de la API. */
export const registrarEn = () =>
  new RegistrarLlegada(repositorio(), new NombresHuespedesPg(ejecutor), nombrar, reloj);
const registrar = registrarEn();
export const preparar = new PrepararLlegada(repositorio(), nombrar, reloj);
const deshacedor = new DeshacerLlegada(repositorio(), nombrar, reloj);
const estados = new CambiarEstadoDelDia(new EstadosDelDiaPg(ejecutor), reloj);

const como = (quien: Solicitante, ...permisos: Permiso[]): Solicitante => ({
  ...quien,
  acceso: { ...quien.acceso, permisos },
});

export async function limpiar(habitacionId: string, en = hotel.centro) {
  const { rows } = await s.admin.pool.query<{ estado: 'sucia' }>(
    'SELECT estado FROM estados_habitacion WHERE habitacion_id = $1',
    [habitacionId],
  );
  const cambio = { estado: 'limpia', estadoVisto: rows[0]?.estado ?? 'sucia' } as const;
  expect(codigo(await estados.ejecutar(como(en, 'estados.limpiar'), habitacionId, cambio))).toBe(
    'ok',
  );
}

/** Una reserva con su habitación limpia, lista para recibir. */
export async function alojable(desde = 0, hasta = 2, en = hotel.centro, cuantas = 1) {
  const { tipoId, ids } = await tipoCon(cuantas, en);
  const p = { ...pedido(tipoId, desde, hasta), habitacionId: ids[0]! };
  expect(codigo(await crear.ejecutar(en, p))).toBe('ok');
  await limpiar(ids[0]!, en);
  return { id: p.reservaId, habitacionId: ids[0]!, otras: ids.slice(1) };
}
export const llegar = (
  reservaId: string,
  cambios: Partial<PedidoDeLlegada> = {},
  en: Solicitante = hotel.centro,
) =>
  registrar.ejecutar(en, {
    ...{ reservaId, llegadaId: randomUUID(), huespedId: null },
    ...{ versionVista: 1, yaEstaba: false, ...cambios },
  });
export const deshacer = (
  reservaId: string,
  llegadaId: string,
  en = hotel.centro,
  motivo: MotivoDeDeshacer = 'reserva-equivocada',
) => deshacedor.ejecutar(como(en), { reservaId, llegadaId, motivo });
