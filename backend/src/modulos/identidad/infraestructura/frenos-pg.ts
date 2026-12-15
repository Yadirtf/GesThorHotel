import { sql } from 'drizzle-orm';
import type { EjecutorIdentidad } from '../../../compartido/infraestructura/base-datos/ejecutor-identidad';
import type { RepositorioFrenos } from '../aplicacion/puertos/frenos';
import {
  BLOQUEO_MAXIMO_MS,
  type EstadoFreno,
  FALLOS_ANTES_DE_FRENAR,
  FALLOS_MAXIMOS,
  type IntentoContado,
  OLVIDO_MS,
} from '../dominio/freno-acceso';
import { huella } from './huella';

const SIN_CONTEXTO = { cuentaId: null, empresaId: null } as const;
/** La clave une correo e IP sin guardar ninguno de los dos en claro. */
const fecha = (valor: Date | string | null): Date | null =>
  valor === null ? null : new Date(valor);
const clave = (correo: string, ip: string): Buffer => huella(`${correo}\n${ip}`);

/** Frenos en plataforma.frenos_acceso, con el rol gesthor_sesion (EJECUTOR_SESION). */
export class FrenosPg implements RepositorioFrenos {
  constructor(private readonly ejecutor: EjecutorIdentidad) {}

  leer(correo: string, ip: string): Promise<EstadoFreno | null> {
    return this.ejecutor.ejecutar(SIN_CONTEXTO, async (tx) => {
      const { rows } = await tx.execute<{
        fallos: number;
        ultimo_fallo: Date | string;
        bloqueado_hasta: Date | string | null;
      }>(sql`SELECT fallos, ultimo_fallo, bloqueado_hasta FROM plataforma.frenos_acceso
             WHERE clave = ${clave(correo, ip)}`);
      const fila = rows[0];
      if (!fila) return null;
      return {
        fallos: fila.fallos,
        ultimoFallo: new Date(fila.ultimo_fallo),
        bloqueadoHasta: fecha(fila.bloqueado_hasta),
      };
    });
  }

  /**
   * `contarIntento` del dominio en una sola sentencia: el upsert solo toca la fila si no hay un bloqueo
   * vigente, y en ese mismo paso suma el fallo y abre el bloqueo que toque. Dos intentos simultáneos nunca
   * leen el mismo contador, y los que llegan bloqueados no cuentan ni comprueban la contraseña.
   */
  contarIntento(correo: string, ip: string, ahora: Date): Promise<IntentoContado> {
    const momento = sql`${ahora.toISOString()}::timestamptz`;
    const llave = clave(correo, ip);
    const desde = sql`greatest(f.ultimo_fallo, coalesce(f.bloqueado_hasta, f.ultimo_fallo))`;
    const nuevos = sql`(CASE WHEN ${desde} < ${momento} - make_interval(secs => ${OLVIDO_MS / 1000})
                        THEN 1 ELSE least(f.fallos + 1, ${FALLOS_MAXIMOS}) END)`;
    // Igual que bloqueoTrasFallos: 1, 2, 4, 8 y como máximo 15 minutos desde el 5.º fallo.
    const bloqueo = sql`(CASE WHEN ${nuevos} >= ${FALLOS_ANTES_DE_FRENAR} THEN ${momento} + make_interval(
                        mins => least(power(2, least(${nuevos} - ${FALLOS_ANTES_DE_FRENAR}, 4))::int,
                                      ${BLOQUEO_MAXIMO_MS / 60_000})) END)`;
    return this.ejecutor.ejecutar(SIN_CONTEXTO, async (tx) => {
      const { rows } = await tx.execute<{ bloqueado_hasta: Date | string | null }>(sql`
        INSERT INTO plataforma.frenos_acceso AS f (clave, fallos, ultimo_fallo)
        VALUES (${llave}, 1, ${momento})
        ON CONFLICT (clave) DO UPDATE SET fallos = ${nuevos}, ultimo_fallo = ${momento}, bloqueado_hasta = ${bloqueo}
        WHERE f.bloqueado_hasta IS NULL OR f.bloqueado_hasta <= ${momento}
        RETURNING bloqueado_hasta`);
      const contado = rows[0];
      if (contado) return { yaBloqueado: false, bloqueadoHasta: fecha(contado.bloqueado_hasta) };
      // La fila quedó bloqueada por el upsert; nadie la cambió entre medias.
      const { rows: vigente } = await tx.execute<{ bloqueado_hasta: Date | string | null }>(sql`
        SELECT bloqueado_hasta FROM plataforma.frenos_acceso WHERE clave = ${llave}`);
      const hasta = fecha(vigente[0]?.bloqueado_hasta ?? null);
      return { yaBloqueado: true, bloqueadoHasta: hasta ?? new Date(ahora.getTime() + 60_000) };
    });
  }

  async limpiar(correo: string, ip: string): Promise<void> {
    await this.ejecutor.ejecutar(SIN_CONTEXTO, (tx) =>
      tx.execute(sql`DELETE FROM plataforma.frenos_acceso WHERE clave = ${clave(correo, ip)}`),
    );
  }
}
