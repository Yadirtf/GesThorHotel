import { sql } from 'drizzle-orm';
import { pasoDe } from '../../src/modulos/identidad/dominio/segundo-factor';
import { apoyoGestion } from './apoyo-gestion';
import type { armarSesionesPg } from './apoyo-sesiones';

type Entorno = ReturnType<typeof armarSesionesPg>;
export interface Operador {
  readonly cuentaId: string;
  readonly empresaId: string;
  readonly sesionId: string;
}
export interface Apertura {
  readonly resultado: string;
  readonly acceso: string | null;
  readonly hotel: string | null;
}

/** El acceso de soporte (#118) llamando a sus funciones con los roles de producción. */
export function apoyoSoporte(s: Entorno) {
  const { duena } = apoyoGestion(s);
  const { sesion, app } = s.ejecutores;
  if (!sesion || !app) throw new Error('Sin base');
  const uno = async <T extends Record<string, unknown>>(texto: string, valores: unknown[]) =>
    (await s.admin.pool.query<T>(texto, valores)).rows[0];

  return {
    async hotel() {
      return (await duena()).ctx;
    },
    async operador(): Promise<Operador> {
      const { ctx } = await duena();
      await s.admin.pool.query('INSERT INTO plataforma.operadores (cuenta_id) VALUES ($1)', [
        ctx.cuentaId,
      ]);
      return ctx;
    },
    /** Vuelve a entrar: la misma persona con otra sesión. */
    async otraSesion({ sesionId }: Operador): Promise<string> {
      const fila = await uno<{ id: string }>(
        `INSERT INTO plataforma.sesiones SELECT (jsonb_populate_record(s, jsonb_build_object('id', gen_random_uuid(),
                'revocada_en', NULL, 'motivo_revocacion', NULL,
                'hash_refresh', '\\x' || encode(sha256(random()::text::bytea), 'hex')))).* FROM plataforma.sesiones s WHERE id = $1 RETURNING id`,
        [sesionId],
      );
      return fila?.id ?? '';
    },
    pasoActual: () => pasoDe(new Date()),
    /** `paso`: el del código; cada uno sirve una sola vez. */
    async abrir(
      quien: Operador,
      hotelId: string,
      {
        paso = pasoDe(new Date()),
        motivo = 'La caja no cuadra',
        hash = null as string | null,
      } = {},
    ): Promise<Apertura> {
      const clave = await uno<{ hash: string; cifrado: Buffer }>(
        `SELECT c.hash, f.secreto_cifrado AS cifrado FROM plataforma.cuentas c
           JOIN plataforma.segundos_factores f ON f.cuenta_id = c.id WHERE c.id = $1`,
        [quien.cuentaId],
      );
      return sesion.ejecutar(quien, async (tx) => {
        const { rows } = await tx.execute<Apertura & Record<string, unknown>>(
          sql`SELECT resultado, acceso, hotel FROM plataforma.abrir_soporte(${quien.sesionId}::uuid, ${hotelId}::uuid,
                ${motivo}, ${hash ?? clave?.hash}, ${clave?.cifrado}, ${paso}::bigint, NULL)`,
        );
        const [fila] = rows;
        if (!fila) throw new Error('Sin respuesta');
        return fila;
      });
    },
    /** Sin `acceso`, el que esté abierto. */
    cerrar: (quien: Operador, acceso: string | null = null) =>
      sesion.ejecutar(quien, (tx) =>
        tx.execute(sql`SELECT plataforma.cerrar_soporte(${quien.sesionId}::uuid, ${acceso}::uuid)`),
      ),
    enCurso: (quien: Operador, hotelId: string, acceso: string | null) =>
      app.ejecutar({ cuentaId: quien.cuentaId, empresaId: hotelId }, async (tx) => {
        const { rows } = await tx.execute<{ si: boolean }>(
          sql`SELECT plataforma.soporte_en_curso(${acceso}::uuid) AS si`,
        );
        return rows[0]?.si;
      }),
    /** Lo que el hotel ve en su registro, en orden. */
    async registro(hotelId: string) {
      const { rows } = await s.admin.pool.query<{ que: string; en: Date }>(
        `SELECT replace(tipo, 'identidad.soporte-', '') || coalesce(':' || (carga->>'cierre'), '') AS que, ocurrido_en AS en
           FROM public.auditoria WHERE empresa_id = $1 AND tipo LIKE 'identidad.soporte-%' ORDER BY ocurrido_en, tipo`,
        [hotelId],
      );
      return rows;
    },
    /** Como si se hubiera abierto hace `minutos`. */
    atrasar: (acceso: string | null, minutos: number) =>
      s.admin.pool.query(
        `UPDATE plataforma.accesos_soporte SET abierto_en = abierto_en - make_interval(mins => $2),
                vence_en = vence_en - make_interval(mins => $2) WHERE id = $1`,
        [acceso, minutos],
      ),
  };
}
