import type { CodigoModulo } from '@gesthor/catalogo';
import { fallo, type Resultado } from '@gesthor/dominio';
import { type SQL, sql } from 'drizzle-orm';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import type { EjecutorEmpresa } from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import { esRechazoDe } from '../../../compartido/infraestructura/base-datos/rechazo';
import type { Transaccion } from '../../../compartido/infraestructura/base-datos/transaccion';
import { registrarEventos } from '../../../compartido/infraestructura/eventos/registrar-eventos';
import type { CambiosDerechos, EscritorDerechos } from '../aplicacion/puertos/escritor-derechos';
import type { LectorDerechos, MovimientoDeSede } from '../aplicacion/puertos/lector-derechos';
import {
  type CodigoErrorDerecho,
  type ErrorDerecho,
  errorDerecho,
} from '../dominio/errores-derecho';
import type { MovimientoNuevo } from '../dominio/movimiento';

type Fila = {
  sede_id: string;
  modulo: string;
  tipo: MovimientoNuevo['tipo'];
  origen: MovimientoNuevo['origen'];
  desde: string | Date;
  vence_en: string | Date | null;
  pago_ref: string | null;
  solicitud_id: string | null;
};

const aMovimiento = (f: Fila): MovimientoDeSede => ({
  sedeId: f.sede_id,
  modulo: f.modulo,
  tipo: f.tipo,
  origen: f.origen,
  desde: new Date(f.desde),
  venceEn: f.vence_en === null ? null : new Date(f.vence_en),
  pagoRef: f.pago_ref,
  solicitudId: f.solicitud_id,
});

/** Bitácora de derechos en PostgreSQL, con gesthor_app y RLS por empresa y sede (ADR-0005, ADR-0011). */
export class RepositorioDerechosPg implements LectorDerechos, EscritorDerechos {
  constructor(private readonly ejecutor: EjecutorEmpresa) {}

  leer(
    contexto: ContextoEmpresa,
    modulos: readonly CodigoModulo[],
  ): Promise<readonly MovimientoDeSede[]> {
    const lista = sql.join(
      modulos.map((modulo) => sql`${modulo}`),
      sql`, `,
    );
    return this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, (tx) =>
      leerDonde(tx, sql`sede_id = ANY (public.app_sedes()) AND modulo IN (${lista})`),
    );
  }

  async cambiar<T>(
    contexto: ContextoEmpresa,
    trabajo: (cambios: CambiosDerechos) => Promise<Resultado<T, ErrorDerecho>>,
  ): Promise<Resultado<T, ErrorDerecho>> {
    try {
      return await this.escribir(contexto, trabajo);
    } catch (causa) {
      const codigo = rechazoDe(causa);
      if (codigo) return fallo(errorDerecho(codigo));
      throw causa;
    }
  }

  private escribir<T>(
    contexto: ContextoEmpresa,
    trabajo: (cambios: CambiosDerechos) => Promise<Resultado<T, ErrorDerecho>>,
  ): Promise<Resultado<T, ErrorDerecho>> {
    return this.ejecutor.ejecutar(contexto, async (tx) => {
      // En su propia sentencia y antes de leer: así el orden de id es el de confirmación dentro de la sede.
      const llave = `movimientos_derecho:${contexto.empresaId}:${contexto.sedeActivaId}`;
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${llave}, 0))`);
      // La hora se toma después de esperar el bloqueo (now() es la del inicio de la transacción).
      const { rows } = await tx.execute<{ ahora: string | Date }>(
        sql`SELECT date_trunc('milliseconds', clock_timestamp()) AS ahora`,
      );
      const ahora = new Date((rows[0] as { ahora: string | Date }).ahora);
      return trabajo({
        ahora,
        movimientos: await leerDonde(tx, sql`sede_id = public.app_sede_id()`),
        agregar: (movimientos) => insertar(tx, contexto, movimientos),
        registrar: (eventos) => registrarEventos(tx, eventos),
      });
    });
  }
}

/** Lo que solo ve la base: otra sede del hotel ya usó la prueba o la solicitud, o la cuenta dejó de ser operador. */
function rechazoDe(causa: unknown): CodigoErrorDerecho | null {
  const { cause } = causa as { cause?: { constraint?: unknown } };
  if (cause?.constraint === 'movimientos_derecho_prueba_unica') return 'derecho.prueba_ya_usada';
  if (cause?.constraint === 'movimientos_derecho_solicitud_en_una_sede') {
    return 'derecho.solicitud_en_conflicto';
  }
  return esRechazoDe('cortesia', causa) ? 'derecho.solo_operador' : null;
}

async function leerDonde(tx: Transaccion, donde: SQL): Promise<readonly MovimientoDeSede[]> {
  const { rows } = await tx.execute<Fila>(sql`
    SELECT sede_id, modulo, tipo, origen, desde, vence_en, pago_ref, solicitud_id
      FROM movimientos_derecho
     WHERE empresa_id = public.app_empresa_id() AND ${donde}
     ORDER BY id`);
  return rows.map(aMovimiento);
}

async function insertar(
  tx: Transaccion,
  { empresaId, sedeActivaId }: ContextoEmpresa,
  movimientos: readonly MovimientoNuevo[],
): Promise<void> {
  const filas = movimientos.map(
    (m) => sql`(${empresaId}, ${sedeActivaId}, ${m.modulo}, ${m.tipo}, ${m.origen},
                ${m.desde.toISOString()}::timestamptz, ${m.venceEn?.toISOString() ?? null}::timestamptz,
                ${m.motivo}, ${m.pagoRef}, ${m.solicitudId}::uuid)`,
  );
  await tx.execute(sql`
    INSERT INTO movimientos_derecho
      (empresa_id, sede_id, modulo, tipo, origen, desde, vence_en, motivo, pago_ref, solicitud_id)
    VALUES ${sql.join(filas, sql`, `)}`);
}
