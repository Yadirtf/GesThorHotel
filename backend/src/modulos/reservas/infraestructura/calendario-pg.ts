import { sql } from 'drizzle-orm';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import { compartir } from '../../../compartido/infraestructura/base-datos/compartir-transaccion';
import type { EjecutorEmpresa } from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import type { HabitacionesVendibles } from '../../habitaciones';
import type {
  EstadiaEnCalendario,
  LecturaCalendario,
  RepositorioCalendario,
} from '../aplicacion/puertos/calendario';
import { aGrupo } from './leer-reservas-pg';
import type { Ventana } from '../dominio/ventana-calendario';

interface ColumnasDeGrupo extends Record<string, unknown> {
  readonly grupoId: string | null;
  readonly grupoNumero: number | null;
  readonly responsableId: string | null;
}
type FilaEstadia = Omit<EstadiaEnCalendario, 'grupo'> & ColumnasDeGrupo;

const aEstadia = ({
  grupoId,
  grupoNumero,
  responsableId,
  ...e
}: FilaEstadia): EstadiaEnCalendario => ({
  ...e,
  grupo: aGrupo(grupoId, grupoNumero, responsableId),
});

/** El calendario de la sede en PostgreSQL, con gesthor_app y RLS (ADR-0005). */
export class CalendarioPg implements RepositorioCalendario {
  constructor(
    private readonly ejecutor: EjecutorEmpresa,
    private readonly habitaciones: HabitacionesVendibles,
  ) {}

  leer(contexto: ContextoEmpresa, { desde, hasta }: Ventana): Promise<LecturaCalendario> {
    return this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, async (tx) => {
      const plano = await this.habitaciones.plano(compartir(tx));
      // También quien sale ese primer día. Primero las estadías de la ventana y solo de esas su reserva: los años de historia no se leen.
      const { rows } = await tx.execute<FilaEstadia>(sql`
        WITH e AS MATERIALIZED (
          SELECT empresa_id, sede_id, reserva_id, habitacion_id, entrada, salida, version FROM estadias
           WHERE empresa_id = public.app_empresa_id() AND sede_id = public.app_sede_id()
             AND salida >= ${desde} AND entrada < ${hasta} AND liberada_por IS NULL
        )
        SELECT e.habitacion_id AS "habitacionId", r.id AS "reservaId", r.numero,
               r.huesped_id AS "huespedId", r.personas, r.tipo_id AS "tipoId",
               g.id AS "grupoId", g.numero AS "grupoNumero", g.huesped_id AS "responsableId",
               e.entrada::text, e.salida::text, e.version
          FROM e
          JOIN reservas r ON r.empresa_id = e.empresa_id AND r.sede_id = e.sede_id AND r.id = e.reserva_id
          LEFT JOIN grupos g ON g.empresa_id = r.empresa_id AND g.sede_id = r.sede_id AND g.id = r.grupo_id
         ORDER BY e.entrada, r.numero`);
      return { ...plano, estadias: rows.map(aEstadia) };
    });
  }
}
