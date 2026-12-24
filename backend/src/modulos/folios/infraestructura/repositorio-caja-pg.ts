import { type Dinero, fallo, type Resultado } from '@gesthor/dominio';
import { sql } from 'drizzle-orm';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import {
  ChoqueDeBase,
  traducirChoques,
} from '../../../compartido/infraestructura/base-datos/choques';
import type { EjecutorEmpresa } from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import type { EscriturasPorSede } from '../../../compartido/infraestructura/base-datos/escrituras-por-sede';
import { EN_SEDE, LLAVE_SEDE } from '../../../compartido/infraestructura/base-datos/sede-activa';
import type { Transaccion } from '../../../compartido/infraestructura/base-datos/transaccion';
import { registrarEventos } from '../../../compartido/infraestructura/eventos/registrar-eventos';
import type { CambiosCaja, FiltroTurnos, RepositorioCaja } from '../aplicacion/puertos/caja';
import type { RenglonArqueo } from '../dominio/arqueo';
import { type ErrorCaja, errorCaja } from '../dominio/errores-caja';
import type { TurnoCaja, TurnoConRecibido } from '../dominio/turno-caja';
import { conRecibido, leerTurnos } from './leer-turnos-caja';
import { turnoDeFolios } from './turno-de-folios';

const CHOQUES = {
  // El id ya existe en otra sede de la empresa, que desde aquí no se ve.
  turnos_caja_pkey: 'caja.id_en_uso',
  turnos_caja_una_abierta: 'caja.ya_abierta',
} as const;
const esChoque = (codigo: unknown): codigo is (typeof CHOQUES)[keyof typeof CHOQUES] =>
  (Object.values(CHOQUES) as unknown[]).includes(codigo);

/** Cajas en PostgreSQL, con gesthor_app y RLS. A qué caja va cada pago lo decide la base (ADR-0030). */
export class RepositorioCajaPg implements RepositorioCaja {
  private readonly escrituras: EscriturasPorSede;

  constructor(private readonly ejecutor: EjecutorEmpresa) {
    this.escrituras = turnoDeFolios(ejecutor);
  }

  abiertos(contexto: ContextoEmpresa, cuantos: number): Promise<readonly TurnoCaja[]> {
    return this.leer(contexto, (tx) =>
      leerTurnos(
        tx,
        sql`AND cerrado_en IS NULL
            ORDER BY (abierto_por = ${contexto.usuarioId}) DESC, abierto_en, id LIMIT ${cuantos}`,
      ),
    );
  }

  listar(
    contexto: ContextoEmpresa,
    { estado, de, despuesDe, cuantos }: FiltroTurnos,
  ): Promise<readonly TurnoConRecibido[]> {
    const condiciones = [
      estado === 'abiertas' ? sql`AND cerrado_en IS NULL` : sql`AND cerrado_en IS NOT NULL`,
      ...(de ? [sql`AND abierto_por = ${de}`] : []),
      ...(despuesDe
        ? [
            sql`AND (abierto_en, id) < (${despuesDe.abiertoEn.toISOString()}::timestamptz, ${despuesDe.id}::uuid)`,
          ]
        : []),
      sql`ORDER BY abierto_en DESC, id DESC LIMIT ${cuantos}`,
    ];
    return this.leer(contexto, async (tx) =>
      conRecibido(tx, await leerTurnos(tx, sql.join(condiciones, sql` `))),
    );
  }

  uno(contexto: ContextoEmpresa, id: string): Promise<TurnoConRecibido | null> {
    return this.leer(contexto, (tx) => leerUno(tx, id));
  }

  async cambiar<T>(
    contexto: ContextoEmpresa,
    trabajo: (cambios: CambiosCaja) => Promise<Resultado<T, ErrorCaja>>,
  ): Promise<Resultado<T, ErrorCaja>> {
    try {
      return await this.escrituras.ejecutar(contexto, (tx) =>
        trabajo({
          turno: (id) => leerUno(tx, id),
          abierto: async (cuentaId) =>
            (await leerTurnos(tx, sql`AND cerrado_en IS NULL AND abierto_por = ${cuentaId}`))[0] ??
            null,
          abrir: (id, base) => abrir(tx, id, base),
          cerrar: (id, renglones) => cerrar(tx, id, renglones),
          registrar: (evento) => registrarEventos(tx, [evento]),
        }),
      );
    } catch (causa) {
      const codigo: unknown = causa instanceof ChoqueDeBase ? causa.codigo : null;
      if (esChoque(codigo)) return fallo(errorCaja(codigo));
      throw causa;
    }
  }

  private leer<T>(contexto: ContextoEmpresa, trabajo: (tx: Transaccion) => Promise<T>): Promise<T> {
    return this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, trabajo);
  }
}

async function leerUno(tx: Transaccion, id: string): Promise<TurnoConRecibido | null> {
  const [leido] = await conRecibido(tx, await leerTurnos(tx, sql`AND id = ${id}`));
  return leido ?? null;
}

async function abrir(tx: Transaccion, id: string, base: Dinero): Promise<void> {
  await traducirChoques(
    tx.execute(sql`
      INSERT INTO turnos_caja (empresa_id, sede_id, id, base)
      VALUES (${LLAVE_SEDE}, ${id}, ${base.aTexto()})`),
    CHOQUES,
  );
}

/** Primero el conteo: sin sus cuatro renglones la base no deja cerrar. */
async function cerrar(
  tx: Transaccion,
  id: string,
  renglones: readonly RenglonArqueo[],
): Promise<void> {
  const filas = renglones.map(
    (r) =>
      sql`(${LLAVE_SEDE}, ${id}, ${r.medio}, ${r.esperado.aTexto()}, ${r.contado.aTexto()}, ${r.motivo})`,
  );
  await tx.execute(sql`
    INSERT INTO arqueos_caja (empresa_id, sede_id, turno_id, medio, esperado, contado, motivo)
    VALUES ${sql.join(filas, sql`, `)}`);
  // Quién y cuándo los pone la base; aquí solo se dice que se cierra.
  const { rowCount } = await tx.execute(sql`
    UPDATE turnos_caja SET cerrado_por = abierto_por WHERE ${EN_SEDE} AND id = ${id}`);
  if (rowCount !== 1) throw new Error('La caja no se cerró');
}
