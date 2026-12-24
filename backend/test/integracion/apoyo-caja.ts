import { randomUUID } from 'node:crypto';
import { Dinero } from '@gesthor/dominio';
import type { Solicitante } from '../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import { AbrirCaja } from '../../src/modulos/folios/aplicacion/abrir-caja';
import { CerrarCaja } from '../../src/modulos/folios/aplicacion/cerrar-caja';
import { ConsultarCaja } from '../../src/modulos/folios/aplicacion/consultar-caja';
import { type DiferenciaExplicada, porMedio } from '../../src/modulos/folios/dominio/arqueo';
import type { Medio } from '../../src/modulos/folios/dominio/movimiento';
import { RepositorioCajaPg } from '../../src/modulos/folios/infraestructura/repositorio-caja-pg';
import { s } from './apoyo-habitaciones';
import { hotel, otroEjecutor } from './apoyo-reservas';
import { sembrarMiembro } from './rls/semillas';

/** La caja sobre la base real (#97), con dos instancias como dos procesos de la API. */
const reloj = { ahora: () => new Date() };
/** Los nombres los da empresas; aquí basta con el equipo tal cual. */
const equipo = {
  leer: async () => {
    const { rows } = await s.admin.pool.query<{ id: string; cuenta_id: string }>(
      'SELECT id, cuenta_id FROM miembros WHERE empresa_id = $1',
      [hotel.empresaId],
    );
    return {
      personas: rows.map((m) => ({ miembroId: m.id, cuentaId: m.cuenta_id, nombre: 'Alguien' })),
    };
  },
};
const instancia = () => {
  const repositorio = new RepositorioCajaPg(otroEjecutor());
  return {
    abrir: new AbrirCaja(repositorio, reloj),
    cerrar: new CerrarCaja(repositorio, equipo, reloj),
    consultar: new ConsultarCaja(repositorio, equipo),
  };
};
export const [caja, otraCaja] = [instancia(), instancia()];
export type Instancia = typeof caja;

/** Alguien nuevo del equipo, en la misma sede. */
export async function alguien(en: Solicitante = hotel.centro): Promise<Solicitante> {
  return { ...en, cuentaId: await sembrarMiembro(hotel.empresaId) };
}
export async function conCaja(base = 0n, en: Solicitante = hotel.centro) {
  const quien = await alguien(en);
  const turnoId = randomUUID() as string;
  const r = await caja.abrir.ejecutar(quien, { turnoId, base: Dinero.dePesos(base) });
  if (!r.ok) throw new Error(r.error.codigo);
  return { quien, turnoId };
}
export const conteo = (montos: Partial<Record<Medio, bigint>> = {}) =>
  porMedio((medio) => Dinero.dePesos(montos[medio] ?? 0n));
export const explicada = (
  medio: Medio,
  valor: bigint,
  motivo: DiferenciaExplicada['motivo'] = 'sin-explicacion',
): DiferenciaExplicada => ({ medio, valor: Dinero.dePesos(valor), motivo });

type Cierre = Awaited<ReturnType<CerrarCaja['ejecutar']>>;
/** «cerrada», las diferencias («nequi -5000.00») o el código del error. */
export const dicho = (r: Cierre): string => {
  if (!r.ok) return r.error.codigo;
  if (r.valor.cerrada) return 'cerrada';
  return r.valor.diferencias.map((d) => `${d.medio} ${d.valor.aTexto()}`).join(', ');
};
export const eventosDe = async (turnoId: string) =>
  (
    await s.admin.pool.query<{ tipo: string }>(
      `SELECT tipo FROM plataforma.outbox WHERE carga ->> 'turnoId' = $1 AND tipo LIKE 'folios.caja-%'
        ORDER BY registrado_en, ocurrido_en`,
      [turnoId],
    )
  ).rows.map((e) => e.tipo.replace('folios.caja-', ''));
/** La caja a la que fue ese pago. */
export const turnoDe = async (movimientoId: string) =>
  (
    await s.admin.pool.query<{ turno_id: string | null }>(
      'SELECT turno_id FROM movimientos_folio WHERE id = $1',
      [movimientoId],
    )
  ).rows[0]?.turno_id;
