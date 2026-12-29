import type { Fecha } from '@gesthor/dominio';
import { sql } from 'drizzle-orm';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import { compartir } from '../../../compartido/infraestructura/base-datos/compartir-transaccion';
import type { EjecutorEmpresa } from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import type { Transaccion } from '../../../compartido/infraestructura/base-datos/transaccion';
import type { HabitacionesVendibles } from '../../habitaciones';
import type {
  ApartadaEnCalendario,
  DejadaEnCalendario,
  EstadiaEnCalendario,
  LecturaCalendario,
  RepositorioCalendario,
} from '../aplicacion/puertos/calendario';
import { apartadasEn } from './bloqueos-vivos';
import { aGrupo, type ColumnasDeGrupo } from './leer-reservas-pg';
import type { Noches } from '../dominio/noches';
import type { Ventana } from '../dominio/ventana-calendario';

type FilaEstadia = Omit<EstadiaEnCalendario, 'grupo'> & ColumnasDeGrupo;

const aEstadia = ({
  grupoId,
  grupoNumero,
  responsableId,
  grupoCompaniaId,
  ...e
}: FilaEstadia): EstadiaEnCalendario => ({
  ...e,
  grupo: aGrupo({ grupoId, grupoNumero, responsableId, grupoCompaniaId }),
});

/** El calendario de la sede en PostgreSQL, con gesthor_app y RLS (ADR-0005). */
export class CalendarioPg implements RepositorioCalendario {
  constructor(
    private readonly ejecutor: EjecutorEmpresa,
    private readonly habitaciones: HabitacionesVendibles,
  ) {}

  leer(
    contexto: ContextoEmpresa,
    { desde, hasta }: Ventana,
    hoy: Fecha,
  ): Promise<LecturaCalendario> {
    return this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, async (tx) => {
      const plano = await this.habitaciones.plano(compartir(tx));
      // También quien sale ese primer día. Primero las estadías de la ventana y solo de esas su reserva: los años de historia no se leen.
      const { rows } = await tx.execute<FilaEstadia>(sql`
        WITH e AS MATERIALIZED (
          SELECT empresa_id, sede_id, reserva_id, habitacion_id, habitacion_desde, entrada, salida, version, llegada_id, salida_id
            FROM estadias
           WHERE empresa_id = public.app_empresa_id() AND sede_id = public.app_sede_id()
             AND salida >= ${desde} AND entrada < ${hasta} AND liberada_por IS NULL
        )
        SELECT e.habitacion_id AS "habitacionId", r.id AS "reservaId", r.numero,
               CASE WHEN l.id IS NULL THEN r.huesped_id ELSE l.huesped_id END AS "huespedId",
               l.id IS NOT NULL AS alojado, e.salida_id IS NOT NULL AS "yaSalio",
               e.habitacion_desde::text AS "habitacionDesde", r.personas, r.tipo_id AS "tipoId",
               g.id AS "grupoId", g.numero AS "grupoNumero", g.huesped_id AS "responsableId",
               g.compania_id AS "grupoCompaniaId",
               e.entrada::text, e.salida::text, e.version
          FROM e
          JOIN reservas r ON r.empresa_id = e.empresa_id AND r.sede_id = e.sede_id AND r.id = e.reserva_id
          LEFT JOIN llegadas l ON l.empresa_id = e.empresa_id AND l.id = e.llegada_id
          LEFT JOIN grupos g ON g.empresa_id = r.empresa_id AND g.sede_id = r.sede_id AND g.id = r.grupo_id
         ORDER BY e.entrada, r.numero`);
      return {
        ...plano,
        estadias: rows.map(aEstadia),
        dejadas: await leerDejadas(tx, { desde, hasta }),
        apartadas: await leerApartadas(tx, { entrada: desde, salida: hasta }, hoy),
      };
    });
  }
}

async function leerDejadas(
  tx: Transaccion,
  { desde, hasta }: Ventana,
): Promise<readonly DejadaEnCalendario[]> {
  const { rows } = await tx.execute<{ [K in keyof DejadaEnCalendario]: DejadaEnCalendario[K] }>(sql`
    SELECT d.habitacion_id AS "habitacionId", d.reserva_id AS "reservaId", d.desde::text, d.hasta::text
      FROM habitaciones_dejadas d
      JOIN estadias e ON e.empresa_id = d.empresa_id AND e.sede_id = d.sede_id AND e.reserva_id = d.reserva_id
     WHERE d.empresa_id = public.app_empresa_id() AND d.sede_id = public.app_sede_id()
       AND d.hasta >= ${desde} AND d.desde < ${hasta} AND e.liberada_por IS NULL
     ORDER BY d.desde`);
  return rows;
}

async function leerApartadas(
  tx: Transaccion,
  noches: Noches,
  hoy: Fecha,
): Promise<readonly ApartadaEnCalendario[]> {
  const { rows } = await tx.execute<ApartadaEnCalendario & Record<string, unknown>>(sql`
    SELECT e.*, json_build_object('grupoId', g.id, 'numero', g.numero, 'responsableId', g.huesped_id,
                                  'companiaId', g.compania_id) AS grupo
      FROM (SELECT a.habitacion_id AS "habitacionId", b.id AS "bloqueoId", b.grupo_id,
                   b.entrada::text, b.salida::text, b.hasta::text ${apartadasEn(noches, hoy)}) e
      JOIN grupos g ON g.empresa_id = public.app_empresa_id() AND g.sede_id = public.app_sede_id()
                   AND g.id = e.grupo_id
     ORDER BY e.entrada, g.numero`);
  return rows.map(({ habitacionId, bloqueoId, grupo, entrada, salida, hasta }) => ({
    ...{ habitacionId, bloqueoId, grupo },
    ...{ entrada, salida, hasta },
  }));
}
