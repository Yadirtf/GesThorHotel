import { sql } from 'drizzle-orm';
import type { EjecutorIdentidad } from '../../../compartido/infraestructura/base-datos/ejecutor-identidad';
import type { RepositorioTopes } from '../aplicacion/puertos/topes';
import { INTENTOS_MAXIMOS_CORREO, OLVIDO_TOPE_MS } from '../dominio/tope-correo';
import { huella } from './huella';

const SIN_CONTEXTO = { cuentaId: null, empresaId: null } as const;
/** Prefijo distinto al de los frenos: la clave de un correo nunca coincide con la de una pareja. */
const clave = (correo: string): Buffer => huella(`tope-correo\n${correo}`);

/** Topes por correo en plataforma.topes_correo, con el rol gesthor_sesion (EJECUTOR_SESION). */
export class TopesPg implements RepositorioTopes {
  constructor(private readonly ejecutor: EjecutorIdentidad) {}

  /** `sumarIntento` del dominio en un upsert: intentos simultáneos nunca leen el mismo contador. */
  contar(correo: string, ahora: Date): Promise<number> {
    const momento = sql`${ahora.toISOString()}::timestamptz`;
    return this.ejecutor.ejecutar(SIN_CONTEXTO, async (tx) => {
      const { rows } = await tx.execute<{ intentos: number }>(sql`
        INSERT INTO plataforma.topes_correo AS t (clave, intentos, ultimo_intento)
        VALUES (${clave(correo)}, 1, ${momento})
        ON CONFLICT (clave) DO UPDATE SET
          intentos = CASE WHEN t.ultimo_intento < ${momento} - make_interval(secs => ${OLVIDO_TOPE_MS / 1000})
                          THEN 1 ELSE least(t.intentos + 1, ${INTENTOS_MAXIMOS_CORREO}) END,
          ultimo_intento = greatest(t.ultimo_intento, ${momento})
        RETURNING intentos`);
      return rows[0]?.intentos ?? 1;
    });
  }

  async descontar(correo: string): Promise<void> {
    await this.ejecutor.ejecutar(SIN_CONTEXTO, (tx) =>
      tx.execute(sql`UPDATE plataforma.topes_correo SET intentos = intentos - 1
                     WHERE clave = ${clave(correo)} AND intentos > 1`),
    );
  }
}
