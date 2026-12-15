import { sql } from 'drizzle-orm';
import type { EjecutorIdentidad } from '../../../compartido/infraestructura/base-datos/ejecutor-identidad';
import type { RepositorioFrenos } from '../aplicacion/puertos/frenos';
import type { EstadoFreno } from '../dominio/freno-acceso';
import { huella } from './huella';

const SIN_CONTEXTO = { cuentaId: null, empresaId: null } as const;
/** La clave une correo e IP sin guardar ninguno de los dos en claro. */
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
        bloqueadoHasta: fila.bloqueado_hasta === null ? null : new Date(fila.bloqueado_hasta),
      };
    });
  }

  /** Una sola sentencia: dos intentos simultáneos nunca leen el mismo contador (registrarFallo, en SQL). */
  contarIntento(correo: string, ip: string, ahora: Date, olvidoMs: number): Promise<number> {
    const momento = ahora.toISOString();
    return this.ejecutor.ejecutar(SIN_CONTEXTO, async (tx) => {
      const { rows } = await tx.execute<{ fallos: number }>(sql`
        INSERT INTO plataforma.frenos_acceso AS f (clave, fallos, ultimo_fallo)
        VALUES (${clave(correo, ip)}, 1, ${momento})
        ON CONFLICT (clave) DO UPDATE SET
          fallos = CASE WHEN f.ultimo_fallo < ${momento}::timestamptz - make_interval(secs => ${olvidoMs / 1000})
                        THEN 1 ELSE least(f.fallos + 1, 1000) END,
          ultimo_fallo = ${momento}
        RETURNING fallos`);
      return rows[0]?.fallos ?? 1;
    });
  }

  async bloquear(correo: string, ip: string, hasta: Date): Promise<void> {
    const momento = hasta.toISOString();
    await this.ejecutor.ejecutar(SIN_CONTEXTO, (tx) =>
      tx.execute(sql`
        UPDATE plataforma.frenos_acceso
           SET bloqueado_hasta = greatest(coalesce(bloqueado_hasta, ${momento}), ${momento}::timestamptz)
         WHERE clave = ${clave(correo, ip)}`),
    );
  }

  async limpiar(correo: string, ip: string): Promise<void> {
    await this.ejecutor.ejecutar(SIN_CONTEXTO, (tx) =>
      tx.execute(sql`DELETE FROM plataforma.frenos_acceso WHERE clave = ${clave(correo, ip)}`),
    );
  }
}
