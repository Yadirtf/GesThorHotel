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

/** La empresa y la sede salen siempre del contexto de la transacción, nunca de lo que llega. */
export const EN_SEDE = sql`empresa_id = public.app_empresa_id() AND sede_id = public.app_sede_id()`;
export const LLAVE_SEDE = sql`public.app_empresa_id(), public.app_sede_id()`;

/** Los cambios de un `recurso` («habitaciones», «tarifas») van de uno en uno por sede. */
export class EscriturasPorSede {
  private readonly turnos = new SemaforoPorLlave(TURNOS_POR_SEDE);

  constructor(
    private readonly ejecutor: EjecutorEmpresa,
    private readonly recurso: string,
  ) {}

  ejecutar<T>(contexto: ContextoEmpresa, trabajo: (tx: Transaccion) => Promise<T>): Promise<T> {
    const llave = `${this.recurso}:${contexto.empresaId}:${contexto.sedeActivaId}`;
    return this.turnos.ejecutar(llave, () =>
      this.ejecutor.ejecutar(contexto, async (tx) => {
        // Entre instancias ordena la base. En su propia sentencia y antes de leer: ve lo ya confirmado.
        await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${llave}, 0))`);
        return trabajo(tx);
      }),
    );
  }
}
