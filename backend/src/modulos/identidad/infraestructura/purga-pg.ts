import { sql } from 'drizzle-orm';
import type { EjecutorIdentidad } from '../../../compartido/infraestructura/base-datos/ejecutor-identidad';
import type { RepositorioPurga } from '../aplicacion/puertos/purga';

const SIN_CONTEXTO = { cuentaId: null, empresaId: null } as const;

/**
 * Purga con el rol gesthor_sesion: frenos y topes los borra directo (es su dueño funcional); las sesiones,
 * por plataforma.purgar_sesiones (0006), porque gesthor_sesion no tiene DELETE sobre ellas; las invitaciones
 * vencidas, por plataforma.purgar_invitaciones (0011), que entra a cada empresa con su contexto. Cada lote toma
 * filas con SKIP LOCKED: dos instancias purgando a la vez no se esperan ni chocan.
 */
export class PurgaPg implements RepositorioPurga {
  constructor(private readonly ejecutor: EjecutorIdentidad) {}

  frenos(olvidadosAntes: Date, lote: number): Promise<number> {
    const limite = sql`${olvidadosAntes.toISOString()}::timestamptz`;
    return this.borrar(sql`
      DELETE FROM plataforma.frenos_acceso WHERE clave IN (
        SELECT clave FROM plataforma.frenos_acceso
         WHERE ultimo_fallo < ${limite} AND coalesce(bloqueado_hasta, ultimo_fallo) < ${limite}
         LIMIT ${lote} FOR UPDATE SKIP LOCKED)`);
  }

  topes(olvidadosAntes: Date, lote: number): Promise<number> {
    const limite = sql`${olvidadosAntes.toISOString()}::timestamptz`;
    return this.borrar(sql`
      DELETE FROM plataforma.topes_correo WHERE clave IN (
        SELECT clave FROM plataforma.topes_correo WHERE ultimo_intento < ${limite}
         LIMIT ${lote} FOR UPDATE SKIP LOCKED)`);
  }

  sesiones(lote: number): Promise<number> {
    return this.funcion(sql`SELECT plataforma.purgar_sesiones(${lote}::int) AS cantidad`);
  }

  invitaciones(lote: number): Promise<number> {
    return this.funcion(sql`SELECT plataforma.purgar_invitaciones(${lote}::int) AS cantidad`);
  }

  private funcion(llamada: ReturnType<typeof sql>): Promise<number> {
    return this.ejecutor.ejecutar(SIN_CONTEXTO, async (tx) => {
      const { rows } = await tx.execute<{ cantidad: number }>(llamada);
      return Number(rows[0]?.cantidad ?? 0);
    });
  }

  private borrar(sentencia: ReturnType<typeof sql>): Promise<number> {
    return this.ejecutor.ejecutar(SIN_CONTEXTO, async (tx) => {
      const resultado = await tx.execute(sentencia);
      return resultado.rowCount ?? 0;
    });
  }
}
