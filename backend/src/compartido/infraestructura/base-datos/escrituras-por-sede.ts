import { sql } from 'drizzle-orm';
import type { ContextoEmpresa } from '../../dominio/contexto-empresa';
import { SemaforoPorLlave } from '../concurrencia/semaforo-por-llave';
import type { EjecutorEmpresa } from './ejecutor-empresa';
import type { Transaccion } from './transaccion';

/**
 * Una escritura por sede a la vez en esta instancia; las demás esperan aquí, sin conexión. El tope de espera acota
 * también cuánto puede envejecer el permiso que leyó la guarda.
 */
const TURNOS_POR_SEDE = { maximo: 1, enEspera: 20, esperaMs: 3_000 };

const llaveDe = (recurso: string, { empresaId, sedeActivaId }: ContextoEmpresa): string =>
  `${recurso}:${empresaId}:${sedeActivaId}`;

/** Entre instancias ordena la base. En su propia sentencia y antes de leer: ve lo ya confirmado. */
export async function tomarTurno(
  tx: Transaccion,
  recurso: string,
  contexto: ContextoEmpresa,
): Promise<void> {
  const llave = llaveDe(recurso, contexto);
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${llave}, 0))`);
}

/** Los cambios de un `recurso` («habitaciones», «tarifas») van de uno en uno por sede. */
export class EscriturasPorSede {
  private readonly turnos = new SemaforoPorLlave(TURNOS_POR_SEDE);

  constructor(
    private readonly ejecutor: EjecutorEmpresa,
    private readonly recurso: string,
  ) {}

  ejecutar<T>(contexto: ContextoEmpresa, trabajo: (tx: Transaccion) => Promise<T>): Promise<T> {
    return this.turnos.ejecutar(llaveDe(this.recurso, contexto), () =>
      this.ejecutor.ejecutar(contexto, async (tx) => {
        await tomarTurno(tx, this.recurso, contexto);
        return trabajo(tx);
      }),
    );
  }
}
