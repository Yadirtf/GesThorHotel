import { fallo, type Fecha, type Resultado } from '@gesthor/dominio';
import { sql } from 'drizzle-orm';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import {
  type Choques,
  ChoqueDeBase,
  traducirChoques,
} from '../../../compartido/infraestructura/base-datos/choques';
import { compartir } from '../../../compartido/infraestructura/base-datos/compartir-transaccion';
import type { EjecutorEmpresa } from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import { EN_SEDE, LLAVE_SEDE } from '../../../compartido/infraestructura/base-datos/sede-activa';
import type { Transaccion } from '../../../compartido/infraestructura/base-datos/transaccion';
import { registrarEventos } from '../../../compartido/infraestructura/eventos/registrar-eventos';
import type { SedeVendible } from '../../empresas';
import type { HabitacionesVendibles } from '../../habitaciones';
import type {
  CambiosGrupos,
  GrupoConReservas,
  GrupoPorVender,
  GrupoVigente,
  RepositorioGrupos,
} from '../aplicacion/puertos/grupos';
import type { ErrorReserva } from '../dominio/errores-reserva';
import type { Grupo } from '../dominio/grupo';
import { bloqueosVivos, confirmarApartadas, leerBloqueo } from './bloqueos-vivos';
import { type ChoqueAlVender, crearReservas, ERRORES_AL_VENDER } from './crear-reservas-pg';
import { leerDeGrupo, leerVarias } from './leer-reservas-pg';
import { sinOfrecer } from './repositorio-estadias-pg';
import { turnoDeReservas } from './turno-de-reservas';

const GRUPO: Choques<ChoqueAlVender> = {
  grupos_pkey: 'grupo_en_uso',
  grupos_huesped: 'huesped',
  grupos_compania: 'compania',
};

/** Los grupos de la sede en PostgreSQL, con gesthor_app y RLS (ADR-0005, ADR-0027). */
export class RepositorioGruposPg implements RepositorioGrupos {
  constructor(
    private readonly ejecutor: EjecutorEmpresa,
    private readonly habitaciones: HabitacionesVendibles,
    private readonly sede: SedeVendible,
  ) {}

  leer(contexto: ContextoEmpresa, grupoId: string): Promise<GrupoConReservas | null> {
    return this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, (tx) =>
      leerGrupo(tx, grupoId),
    );
  }

  vigentes(
    contexto: ContextoEmpresa,
    hoy: Fecha,
    maximo: number,
  ): Promise<readonly GrupoVigente[]> {
    return this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, async (tx) => {
      // Primero las estadías que no han terminado: los años de historia no se leen.
      const { rows } = await tx.execute<GrupoVigente & Record<string, unknown>>(sql`
        WITH e AS MATERIALIZED (
          SELECT empresa_id, sede_id, reserva_id, entrada, salida FROM estadias
           WHERE ${EN_SEDE} AND salida >= ${hoy} AND liberada_por IS NULL
        )
        , partes AS (
          SELECT r.empresa_id, r.sede_id, r.grupo_id, e.entrada, e.salida, 1 AS habitaciones, 0 AS apartadas
            FROM e
            JOIN reservas r ON r.empresa_id = e.empresa_id AND r.sede_id = e.sede_id AND r.id = e.reserva_id
           WHERE r.grupo_id IS NOT NULL
          UNION ALL
          SELECT b.empresa_id, b.sede_id, b.grupo_id, b.entrada, b.salida, 0,
                 (SELECT count(*)::integer FROM habitaciones_apartadas a
                   WHERE a.empresa_id = b.empresa_id AND a.sede_id = b.sede_id AND a.bloqueo_id = b.id
                     AND NOT a.confirmada)
            FROM bloqueos b WHERE ${bloqueosVivos(hoy)}
        )
        SELECT g.id AS "grupoId", g.numero, g.huesped_id AS "responsableId", g.compania_id AS "companiaId",
               min(p.entrada)::text AS entrada, max(p.salida)::text AS salida,
               sum(p.habitaciones)::integer AS habitaciones, sum(p.apartadas)::integer AS apartadas
          FROM partes p
          JOIN grupos g ON g.empresa_id = p.empresa_id AND g.sede_id = p.sede_id AND g.id = p.grupo_id
         GROUP BY g.id, g.numero, g.huesped_id, g.compania_id
         ORDER BY min(p.entrada), g.numero
         LIMIT ${maximo}`);
      return rows;
    });
  }

  async cambiar<T>(
    contexto: ContextoEmpresa,
    trabajo: (cambios: CambiosGrupos) => Promise<Resultado<T, ErrorReserva>>,
  ): Promise<Resultado<T, ErrorReserva>> {
    try {
      return await turnoDeReservas(this.ejecutor).ejecutar(contexto, (tx) =>
        trabajo(this.cambiosEn(tx)),
      );
    } catch (causa) {
      if (causa instanceof ChoqueDeBase) {
        return fallo(ERRORES_AL_VENDER[causa.codigo as ChoqueAlVender]);
      }
      throw causa;
    }
  }

  private cambiosEn(tx: Transaccion): CambiosGrupos {
    return {
      leer: (grupoId) => leerPorVender(tx, grupoId),
      leerReservas: (ids) => leerVarias(tx, ids),
      leerBloqueo: (id) => leerBloqueo(tx, id),
      confirmarApartadas: (id, habitacionIds, todas) =>
        confirmarApartadas(tx, id, habitacionIds, todas),
      retenerSede: () => this.sede.retenerActiva(compartir(tx)),
      retenerActivas: (tipoIds) => this.habitaciones.retenerActivas(compartir(tx), tipoIds),
      ocupadas: (noches, hoy) => sinOfrecer(tx, this.habitaciones, noches, hoy),
      fueraDeServicio: async () => new Set(await this.habitaciones.fueraDeServicio(compartir(tx))),
      crearGrupo: (grupo) => crearGrupo(tx, grupo),
      crear: (reservas, grupoId) => crearReservas(tx, reservas, grupoId),
      registrar: (eventos) => registrarEventos(tx, eventos),
    };
  }
}

async function leerGrupo(tx: Transaccion, grupoId: string): Promise<GrupoConReservas | null> {
  const { rows } = await tx.execute<Grupo & Record<string, unknown>>(sql`
    SELECT id AS "grupoId", numero, huesped_id AS "responsableId", compania_id AS "companiaId"
      FROM grupos
     WHERE ${EN_SEDE} AND id = ${grupoId}`);
  const [grupo] = rows;
  return grupo ? { ...grupo, reservas: await leerDeGrupo(tx, grupoId) } : null;
}

export async function leerPorVender(
  tx: Transaccion,
  grupoId: string,
): Promise<GrupoPorVender | null> {
  const { rows } = await tx.execute<GrupoPorVender & Record<string, unknown>>(sql`
    SELECT g.id AS "grupoId", g.numero, g.huesped_id AS "responsableId", g.compania_id AS "companiaId",
           (SELECT count(*)::integer FROM reservas r
             WHERE r.empresa_id = g.empresa_id AND r.sede_id = g.sede_id AND r.grupo_id = g.id
               AND NOT EXISTS (SELECT 1 FROM cancelaciones c
                                WHERE c.empresa_id = r.empresa_id AND c.sede_id = r.sede_id
                                  AND c.reserva_id = r.id)) AS "enPie"
      FROM grupos g
     WHERE ${EN_SEDE} AND g.id = ${grupoId}`);
  return rows[0] ?? null;
}

/** El número lo asigna quien tiene el turno de reservas. */
export async function crearGrupo(
  tx: Transaccion,
  { grupoId, responsableId, companiaId }: Omit<Grupo, 'numero'>,
): Promise<Grupo> {
  const { rows } = await traducirChoques(
    tx.execute<{ numero: number }>(sql`
      INSERT INTO grupos (empresa_id, sede_id, id, numero, huesped_id, compania_id)
      SELECT ${LLAVE_SEDE}, ${grupoId},
             coalesce((SELECT max(numero) + 1 FROM grupos WHERE ${EN_SEDE}), 1), ${responsableId}, ${companiaId}
      RETURNING numero`),
    GRUPO,
  );
  const [fila] = rows;
  if (!fila) throw new Error('El grupo no devolvió su número');
  return { grupoId, responsableId, companiaId, numero: fila.numero };
}
