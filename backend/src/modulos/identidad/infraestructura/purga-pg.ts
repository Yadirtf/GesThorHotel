import { sql } from 'drizzle-orm';
import type { EjecutorIdentidad } from '../../../compartido/infraestructura/base-datos/ejecutor-identidad';
import type { RepositorioPurga } from '../aplicacion/puertos/purga';

const SIN_CONTEXTO = { cuentaId: null, empresaId: null } as const;

/**
 * Purga con el rol gesthor_sesion: frenos y topes los borra directo (es su dueño funcional); las sesiones,
 * por plataforma.purgar_sesiones (0006) y los desafíos por purgar_desafios (0012), porque gesthor_sesion no tiene DELETE sobre ellas. Cada lote toma
 * filas con SKIP LOCKED: dos instancias purgando a la vez no se esperan ni chocan. Van en un ARRAY porque con IN el plan puede repetir
 * la subconsulta, y cada vez toma otras filas: borraría más que el lote.
 */
export class PurgaPg implements RepositorioPurga {
  constructor(private readonly ejecutor: EjecutorIdentidad) {}

  frenos(olvidadosAntes: Date, lote: number): Promise<number> {
    const limite = sql`${olvidadosAntes.toISOString()}::timestamptz`;
    return this.borrar(sql`
      DELETE FROM plataforma.frenos_acceso WHERE clave = ANY(ARRAY(
        SELECT clave FROM plataforma.frenos_acceso
         WHERE ultimo_fallo < ${limite} AND coalesce(bloqueado_hasta, ultimo_fallo) < ${limite}
         LIMIT ${lote} FOR UPDATE SKIP LOCKED))`);
  }

  topes(olvidadosAntes: Date, lote: number): Promise<number> {
    const limite = sql`${olvidadosAntes.toISOString()}::timestamptz`;
    return this.borrar(sql`
      DELETE FROM plataforma.topes_correo WHERE clave = ANY(ARRAY(
        SELECT clave FROM plataforma.topes_correo WHERE ultimo_intento < ${limite}
         LIMIT ${lote} FOR UPDATE SKIP LOCKED))`);
  }

  soportes(lote: number): Promise<number> {
    return this.funcion(
      sql`SELECT plataforma.terminar_soportes_vencidos(${lote}::int) AS borradas`,
    );
  }

  sesiones(lote: number): Promise<number> {
    return this.funcion(sql`SELECT plataforma.purgar_sesiones(${lote}::int) AS borradas`);
  }

  desafios(lote: number): Promise<number> {
    return this.funcion(sql`SELECT plataforma.purgar_desafios(${lote}::int) AS borradas`);
  }

  private funcion(consulta: ReturnType<typeof sql>): Promise<number> {
    return this.ejecutor.ejecutar(SIN_CONTEXTO, async (tx) => {
      const { rows } = await tx.execute<{ borradas: number }>(consulta);
      return Number(rows[0]?.borradas ?? 0);
    });
  }

  private borrar(sentencia: ReturnType<typeof sql>): Promise<number> {
    return this.ejecutor.ejecutar(SIN_CONTEXTO, async (tx) => {
      const resultado = await tx.execute(sentencia);
      return resultado.rowCount ?? 0;
    });
  }
}
