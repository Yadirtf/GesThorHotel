import { sql } from 'drizzle-orm';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import type { Tramo } from '../../../compartido/dominio/periodo-de-informe';
import type { EjecutorEmpresa } from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import { EN_SEDE } from '../../../compartido/infraestructura/base-datos/sede-activa';
import type { Transaccion } from '../../../compartido/infraestructura/base-datos/transaccion';
import { conCupoDeInformes } from '../../../compartido/infraestructura/concurrencia/cupo-de-informes';
import type { PosicionTurno } from '../aplicacion/puertos/caja';
import type { LectorInformeCaja, ResumenDeCajas } from '../aplicacion/puertos/informe-caja';
import { leerAnulaciones, leerAnuladoDeAntes, leerDevoluciones } from './leer-sucesos-caja';
import { leerRecaudos, leerRetenciones, leerSenales } from './leer-recaudos';
import { conRecibido, despuesDeTurno, leerTurnos } from './leer-turnos-caja';

const SIN_SENALES = { devolucionesDeQuienCobro: 0, anulaciones: 0 };
const enTramo = ({ inicio, fin }: Tramo) =>
  sql`abierto_en >= ${inicio.toISOString()}::timestamptz AND abierto_en < ${fin.toISOString()}::timestamptz`;

type FilaCaja = Record<string, unknown> & {
  readonly id: string;
  readonly cuentaId: string;
  /** null: ya se cerró. */
  readonly abiertaDesde: string | null;
};

/** El informe de caja en PostgreSQL (#110), con RLS. Cada lectura ve la misma instantánea de principio a fin. */
export class LectorInformeCajaPg implements LectorInformeCaja {
  constructor(private readonly ejecutor: EjecutorEmpresa) {}

  resumen(contexto: ContextoEmpresa, tramo: Tramo, maximoRetenciones: number) {
    return this.leer(contexto, async (tx): Promise<ResumenDeCajas> => {
      const { rows } = await tx.execute<FilaCaja>(sql`
        SELECT id, abierto_por AS "cuentaId",
               CASE WHEN cerrado_en IS NULL
                    THEN to_char(abierto_en AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') END AS "abiertaDesde"
          FROM turnos_caja
         WHERE ${EN_SEDE} AND (cerrado_en IS NULL OR abierto_en >= ${tramo.inicio.toISOString()}::timestamptz)
           AND abierto_en < ${tramo.fin.toISOString()}::timestamptz
         ORDER BY abierto_en`);
      const cerradas = rows.filter((t) => t.abiertaDesde === null);
      const turnos = new Map<string, number>();
      for (const { cuentaId } of cerradas) turnos.set(cuentaId, (turnos.get(cuentaId) ?? 0) + 1);
      const desde = rows.find((t) => t.abiertaDesde)?.abiertaDesde;
      return {
        abiertas: { cuantas: rows.length - cerradas.length, desde: desde ? new Date(desde) : null },
        cajas: [...turnos].map(([cuentaId, n]) => ({ cuentaId, turnos: n })),
        anotado: await leerRecaudos(
          tx,
          cerradas.map((t) => t.id),
        ),
        retenciones: await leerRetenciones(tx, tramo, maximoRetenciones),
        anuladoDeAntes: await leerAnuladoDeAntes(tx, tramo),
      };
    });
  }

  turnos(
    contexto: ContextoEmpresa,
    tramo: Tramo,
    { despuesDe, cuantos }: { despuesDe: PosicionTurno | null; cuantos: number },
  ) {
    return this.leer(contexto, async (tx) => {
      const leidos = await conRecibido(
        tx,
        await leerTurnos(
          tx,
          sql`AND cerrado_en IS NOT NULL AND ${enTramo(tramo)} ${despuesDeTurno(despuesDe)}
              ORDER BY abierto_en DESC, id DESC LIMIT ${cuantos}`,
        ),
      );
      const senales = await leerSenales(
        tx,
        leidos.map((l) => l.turno.id),
      );
      return leidos.map((l) => ({ ...l, senales: senales.get(l.turno.id) ?? SIN_SENALES }));
    });
  }

  detalle(contexto: ContextoEmpresa, turnoId: string, maximo: number) {
    return this.leer(contexto, async (tx) => {
      const [leido] = await conRecibido(
        tx,
        await leerTurnos(tx, sql`AND id = ${turnoId} AND cerrado_en IS NOT NULL`),
      );
      if (!leido) return null;
      return {
        leido,
        anotado: await leerRecaudos(tx, [turnoId]),
        devoluciones: await leerDevoluciones(tx, turnoId, maximo),
        anulaciones: await leerAnulaciones(tx, turnoId, maximo),
      };
    });
  }

  private leer<T>(contexto: ContextoEmpresa, trabajo: (tx: Transaccion) => Promise<T>): Promise<T> {
    return conCupoDeInformes(contexto.empresaId, () =>
      this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, trabajo),
    );
  }
}
