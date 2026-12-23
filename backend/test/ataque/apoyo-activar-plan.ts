import { randomBytes, randomUUID } from 'node:crypto';
import { CATALOGO_VIGENTE } from '@gesthor/catalogo';
import { contextoDeEvento } from '../../src/compartido/aplicacion/eventos/contexto-de-evento';
import type {
  EventoPublicado,
  ManejadorEvento,
} from '../../src/compartido/aplicacion/puertos/eventos';
import { ejecutarEnEmpresa } from '../../src/compartido/infraestructura/base-datos/ejecutar-en-empresa';
import type { EjecutorEmpresa } from '../../src/compartido/infraestructura/base-datos/ejecutor-empresa';
import { aEvento, type FilaOutbox } from '../../src/compartido/infraestructura/eventos/fila-outbox';
import { ActivarPlan } from '../../src/modulos/cobros/aplicacion/activar-plan';
import { manejadorActivacion } from '../../src/modulos/cobros/infraestructura/manejador-activacion';
import { RepositorioOrdenesPg } from '../../src/modulos/cobros/infraestructura/repositorio-ordenes-pg';
import { CambiarDerechos } from '../../src/modulos/suscripciones/aplicacion/cambiar-derechos';
import { DerechosDePago } from '../../src/modulos/suscripciones/aplicacion/derechos-de-pago';
import { estadoEn, tramosDe, unir } from '../../src/modulos/suscripciones/dominio/vigencia';
import type { Movimiento } from '../../src/modulos/suscripciones/dominio/movimiento';
import { RepositorioDerechosPg } from '../../src/modulos/suscripciones/infraestructura/repositorio-derechos-pg';
import { conectarBasePrueba } from '../integracion/base-datos-prueba';
import { conectarComoApp } from '../integracion/rls/conexion-como-app';
import { FUENTE } from '../unitarias/suscripciones/derechos-en-memoria';
import { consultar } from './apoyo-habitaciones';
import type { Hotel } from './apoyo-hotel-nuevo';
import type { Venta } from './apoyo-ordenes-plan';

/** Apoyo de los ataques a la activación del plan (#82): pagos reales, la cola y los módulos que quedan encendidos. */
interface OrdenReal {
  readonly ordenId: string;
  readonly referencia: string;
}

/**
 * Una orden del hotel con un pago REAL abierto, puesta por el administrador de la base: con las llaves de hoy la API
 * solo abre pagos de prueba. Lleva módulos que aún no se venden, para ver qué enciende. Vale lo mismo que `TOTAL`.
 */
export async function ordenReal(
  hotel: Hotel,
  venta: Venta,
  { modulos = ['servicios'], sedes = [hotel.sedeId] } = {},
): Promise<OrdenReal> {
  const o = { ordenId: randomUUID(), referencia: `gta-${randomBytes(16).toString('hex')}` };
  const { empresaId, sedeId } = hotel;
  const admin = conectarBasePrueba();
  const c = await admin.pool.connect();
  try {
    await c.query('BEGIN');
    await c.query(
      `SELECT set_config('app.sede_id', $1, true), set_config('app.usuario_id', $2, true)`,
      [sedeId, randomUUID()],
    );
    await c.query(
      `INSERT INTO ordenes_plan (empresa_id, id, oferta_numero, plan_id, catalogo_version, subtotal, iva)
       VALUES ($1, $2, $3, $4, $5, 120000, 22800)`,
      [empresaId, o.ordenId, venta.oferta, venta.planId, CATALOGO_VIGENTE.version],
    );
    for (const [i, sede] of sedes.entries())
      await c.query(
        `INSERT INTO orden_plan_sedes (empresa_id, orden_id, numero, habitaciones, modulos, sede_id)
         VALUES ($1, $2, $3, 20, $4, $5)`,
        [empresaId, o.ordenId, i + 1, modulos, sede],
      );
    await c.query(
      `INSERT INTO pagos_plan (empresa_id, referencia, orden_id, modo, creado_en, vence_en)
       VALUES ($1, $2, $3, 'real', now(), now() + interval '30 minutes')`,
      [empresaId, o.referencia, o.ordenId],
    );
    await c.query('COMMIT');
    return o;
  } finally {
    c.release();
    await admin.pool.end();
  }
}

/** El manejador de la cola como en producción (gesthor_app y RLS), con el catálogo de cuando todo esté a la venta. */
export async function conActivacion<T>(trabajo: (m: ManejadorEvento) => Promise<T>): Promise<T> {
  const app = conectarComoApp();
  const ejecutor: EjecutorEmpresa = { ejecutar: (ctx, t) => ejecutarEnEmpresa(app, ctx, t) };
  const derechos = new DerechosDePago(
    new CambiarDerechos(new RepositorioDerechosPg(ejecutor), FUENTE),
  );
  const activar = new ActivarPlan(
    new RepositorioOrdenesPg(ejecutor),
    derechos,
    ({ empresaId, usuarioId }, sedeId) => contextoDeEvento({ empresaId, usuarioId, sedeId }),
  );
  try {
    return await trabajo(manejadorActivacion(activar));
  } finally {
    await app.pool.end();
  }
}

/** Los hechos que la API dejó por contar de esa orden, en orden. */
export const hechosReales = async (ordenId: string): Promise<EventoPublicado[]> =>
  (
    await consultar<FilaOutbox>(
      `SELECT * FROM plataforma.outbox WHERE carga->>'ordenId' = $1 ORDER BY ocurrido_en`,
      [ordenId],
    )
  ).map(aEvento);
export const entregar = (...eventos: EventoPublicado[]): Promise<void> =>
  conActivacion(async (m) => {
    for (const e of eventos) await m.manejar(e);
  });
/** Un evento inventado, con la empresa y la orden que elija el atacante. */
export const inventado = (
  { empresaId, sedeId }: Hotel,
  carga: unknown,
  tipo = 'cobros.orden-pagada',
): EventoPublicado => ({
  id: randomUUID(),
  empresaId,
  sedeId,
  usuarioId: randomUUID(),
  tipo,
  version: 1,
  carga,
  ocurridoEn: new Date(),
});

interface FilaDerecho extends Omit<Movimiento, 'desde' | 'venceEn'> {
  readonly desde: Date;
  readonly venceEn: Date | null;
}
export const movimientosDe = (sedeId: string): Promise<FilaDerecho[]> =>
  consultar<FilaDerecho>(
    `SELECT modulo, tipo, origen, desde, vence_en AS "venceEn", pago_ref AS "pagoRef", solicitud_id AS "solicitudId"
       FROM movimientos_derecho WHERE sede_id = $1 ORDER BY id`,
    [sedeId],
  );
/** Cómo queda el módulo ahora mismo, según el mismo dominio que lo decide en la API. */
export const estadoDe = async (sedeId: string, modulo = 'servicios'): Promise<string> =>
  estadoEn(unir(tramosDe(await movimientosDe(sedeId), modulo)), new Date());

export const vigenciaDe = async (ordenId: string): Promise<unknown> =>
  (
    await consultar(
      `SELECT estado, vigente_desde::text AS desde, vigente_hasta::text AS hasta FROM ordenes_plan WHERE id = $1`,
      [ordenId],
    )
  )[0];
/** Hoy en Colombia y el mismo día del mes que viene, según PostgreSQL. */
export const esteMes = async (): Promise<unknown> =>
  (
    await consultar(
      `SELECT h::date::text AS desde, (h::date + interval '1 month')::date::text AS hasta
         FROM (SELECT now() AT TIME ZONE 'America/Bogota' AS h) x`,
      [],
    )
  )[0];
