import { randomBytes, randomUUID } from 'node:crypto';
import { expect, inject } from 'vitest';
import { conectarComoApp } from '../integracion/rls/conexion-como-app';
import { administradoraConSesion } from './apoyo-gestion-segundo-factor';
import { consultar, FUGA } from './apoyo-habitaciones';
import { dejarBorrador, enviar, operador, plan, publicar } from './apoyo-oferta';
import type { Respuesta } from './cliente';

/** Apoyo de los ataques al pago del plan (#75, ADR-0021): publicar, contratar, pagar y mirar la base. */
export const ORDENES = '/api/v1/ordenes-plan';

/** Tablas, funciones y llaves del cobro: ni en una respuesta ni en el registro. */
export const FUGA_COBROS =
  /prv_test|test_integrity|sandbox\.wompi|ordenes_plan|pagos_plan|orden_plan_sedes|cobro_inmutable|plataforma\.|plpgsql|\b42501\b|\b235\d\d\b|22P0/;

export interface Venta {
  readonly oferta: number;
  /** $6.000 por habitación, mínimo $99.000 por sede, solo con el núcleo. */
  readonly planId: string;
  /** Trae un módulo que todavía no se puede contratar. */
  readonly planEnCamino: string;
}
/** Publica como operadora una oferta con dos planes. Al final del archivo hay que quitar los operadores. */
export async function publicarVenta(): Promise<Venta> {
  const { token } = await operador(inject('entorno').hotelB.administrador);
  const simple = plan();
  const enCamino = plan({ modulos: ['motor-reservas'] });
  const r = await publicar(token, await dejarBorrador(token, [simple, enCamino]));
  if (r.estado !== 200) throw new Error(`No se publicó: ${r.estado} ${r.texto}`);
  return {
    oferta: r.json?.numero as number,
    planId: simple.planId,
    planEnCamino: enCamino.planId,
  };
}

const promovidas: string[] = [];
/** Dueña nueva del hotel A: cada una tiene su propio cupo de órdenes, pagos y confirmaciones. */
export async function duenaNueva(): Promise<string> {
  const { cuenta, sesion } = await administradoraConSesion();
  await promover(cuenta.cuentaId);
  return sesion.token;
}
export async function promover(cuentaId: string): Promise<void> {
  promovidas.push(cuentaId);
  await consultar('UPDATE miembros SET es_dueno = true WHERE cuenta_id = $1', [cuentaId]);
}
export const degradar = () =>
  consultar('UPDATE miembros SET es_dueno = false WHERE cuenta_id = ANY($1)', [promovidas]);

/** 20 habitaciones a $6.000 más el IVA del 19 %. */
export const TOTAL = '142800.00';
export const CENTAVOS = '14280000';
export const pedido = (v: Venta, cambios: Record<string, unknown> = {}) => ({
  ordenId: randomUUID() as string,
  oferta: v.oferta,
  planId: v.planId,
  sedes: [{ habitaciones: 20, modulos: [] }] as unknown,
  ...cambios,
});

/** La sede del hotel de quien llama: con varias, la API pide elegir una. */
export const suSede = (token: string | null): Record<string, string> => {
  const { hotelA, hotelB } = inject('entorno');
  const datos = Buffer.from(token?.split('.')[1] ?? '', 'base64url').toString();
  return { 'X-Gesthor-Sede': datos.includes(hotelB.empresaId) ? hotelB.sedeId : hotelA.sedeId };
};
const llamar = (token: string | null, metodo: string, ruta: string, cuerpo?: unknown) =>
  enviar(token, metodo, `${ORDENES}${ruta}`, cuerpo, suSede(token));
export const crear = (token: string | null, cuerpo: unknown) => llamar(token, 'POST', '', cuerpo);
export const ver = (token: string | null, ordenId: string) => llamar(token, 'GET', `/${ordenId}`);
export const pagar = (token: string | null, ordenId: string, cuerpo?: unknown) =>
  llamar(token, 'POST', `/${ordenId}/pagos`, cuerpo);
export const confirmar = (token: string | null, ordenId: string, transaccionId?: unknown) =>
  confirmarCon(token, ordenId, { transaccionId });
export const confirmarCon = (token: string | null, ordenId: string, cuerpo?: unknown) =>
  llamar(token, 'POST', `/${ordenId}/confirmacion`, cuerpo);

/** Los datos del enlace a la página de Wompi. */
export const enlaceDe = (r: Respuesta): URLSearchParams =>
  new URL(r.json?.enlace as string).searchParams;
export const pagoDe = (r: Respuesta) =>
  r.json?.pago as { referencia: string; estado: string } | null;

/** Crea la orden (falla la prueba si no da 200) y devuelve su id. */
export async function orden(token: string, v: Venta): Promise<string> {
  const p = pedido(v);
  const r = await crear(token, p);
  expect(r.estado, r.texto).toBe(200);
  return p.ordenId;
}
/** Una orden con su primer pago abierto. */
export async function ordenConPago(token: string, v: Venta) {
  const ordenId = await orden(token, v);
  return { ordenId, referencia: await abrir(token, ordenId) };
}
export async function abrir(token: string, ordenId: string): Promise<string> {
  const r = await pagar(token, ordenId);
  expect(r.estado, r.texto).toBe(200);
  return enlaceDe(r).get('reference')!;
}

/** El id que hace responder a wompi-falso.ts con ese estado, monto y referencia. */
export const transaccion = (estado: string, referencia: string, centavos = CENTAVOS): string =>
  `${estado}_${centavos}_${referencia}`;

/** Un pago que se abrió hace esos minutos: el tiempo no se puede adelantar por HTTP. */
export async function pagoDeHace(empresaId: string, ordenId: string, minutos: number) {
  const referencia = `gta-${randomBytes(16).toString('hex')}`;
  await consultar(
    `INSERT INTO pagos_plan (empresa_id, referencia, orden_id, modo, creado_en, vence_en)
     SELECT $1, $2, $3, 'prueba', t, t + interval '30 minutes' FROM (SELECT now() - make_interval(mins => $4) AS t) x,
       (SELECT set_config('app.sede_id', $5, true), set_config('app.usuario_id', $5, true)) contexto`,
    [empresaId, referencia, ordenId, minutos, randomUUID()],
  );
  return referencia;
}

/** La orden con ese id en todas las empresas, sin RLS, para comparar antes y después de atacar. */
export const fotoOrden = (ordenId: string): Promise<object[]> =>
  consultar(
    `SELECT to_jsonb(o)::text AS orden,
            (SELECT jsonb_agg(to_jsonb(s) ORDER BY s.numero)::text FROM orden_plan_sedes s
              WHERE (s.empresa_id, s.orden_id) = (o.empresa_id, o.id)) AS sedes,
            (SELECT jsonb_agg(to_jsonb(p) ORDER BY p.creado_en)::text FROM pagos_plan p
              WHERE (p.empresa_id, p.orden_id) = (o.empresa_id, o.id)) AS pagos
       FROM ordenes_plan o WHERE o.id = $1 ORDER BY o.empresa_id`,
    [ordenId],
  );
export const cuantasOrdenes = async (): Promise<number> =>
  (await consultar<{ n: number }>('SELECT count(*)::int AS n FROM ordenes_plan', []))[0]!.n;
export const hechosDe = async (ordenId: string): Promise<string[]> =>
  (
    await consultar<{ tipo: string }>(
      `SELECT tipo FROM plataforma.outbox WHERE carga->>'ordenId' = $1 ORDER BY ocurrido_en`,
      [ordenId],
    )
  ).map((f) => f.tipo);

/** Rechazo con ese estado (y código), sin nada interno. */
export function rechaza(r: Respuesta, estado: number, muestra: string, codigo?: string): void {
  expect(r.estado, `${muestra} → ${r.texto.slice(0, 200)}`).toBe(estado);
  if (codigo) expect(r.json?.codigo, muestra).toBe(codigo);
  expect(r.texto, muestra).not.toMatch(FUGA);
  expect(r.texto, muestra).not.toMatch(FUGA_COBROS);
}

/** SQL como un rol de la API y con la empresa que elija el atacante, siempre deshecho: filas o el código del rechazo. */
export async function comoRol(rol: string, empresaId: string, ...sentencias: string[]) {
  const conexion = conectarComoApp(rol);
  const cliente = await conexion.pool.connect();
  try {
    await cliente.query('BEGIN');
    await cliente.query(`SELECT set_config('app.empresa_id', $1, true)`, [empresaId]);
    let filas: unknown[] = [];
    for (const sql of sentencias) {
      const r = await cliente.query<Record<string, unknown>>(sql);
      filas = r.rows.length > 0 ? r.rows : Array(r.rowCount ?? 0).fill('fila');
    }
    return filas;
  } catch (error) {
    return (error as { code?: string }).code ?? 'sin código';
  } finally {
    await cliente.query('ROLLBACK');
    cliente.release();
    await conexion.pool.end();
  }
}
