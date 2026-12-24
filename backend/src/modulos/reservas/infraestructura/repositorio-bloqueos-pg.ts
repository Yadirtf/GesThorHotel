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
import type { CambiosBloqueos, RepositorioBloqueos } from '../aplicacion/puertos/bloqueos';
import type { BloqueoConHabitaciones, Bloqueo, HabitacionApartada } from '../dominio/bloqueo';
import { type ErrorReserva, errorReserva } from '../dominio/errores-reserva';
import type { Responsable } from '../dominio/grupo';
import { bloqueosVivos, leerBloqueo, leerBloqueos } from './bloqueos-vivos';
import { type ChoqueAlVender, ERRORES_AL_VENDER } from './crear-reservas-pg';
import { sinOfrecer } from './repositorio-estadias-pg';
import { crearGrupo, leerPorVender } from './repositorio-grupos-pg';
import { turnoDeReservas } from './turno-de-reservas';

/** Con el turno tomado casi nunca pasan: son el respaldo de la base. */
type ChoqueAlApartar = ChoqueAlVender | 'bloqueo_en_uso' | 'ya_liberado';
const BLOQUEO: Choques<ChoqueAlApartar> = { bloqueos_pkey: 'bloqueo_en_uso' };
const APARTADAS: Choques<ChoqueAlApartar> = { estadias_sin_cruces: 'agotada' };
const ERRORES: Readonly<Record<ChoqueAlApartar, ErrorReserva>> = {
  ...ERRORES_AL_VENDER,
  bloqueo_en_uso: errorReserva('bloqueo.id_en_uso'),
  ya_liberado: errorReserva('bloqueo.ya_liberado'),
};

/** Lo apartado para los grupos de la sede en PostgreSQL, con gesthor_app y RLS (ADR-0005, ADR-0027). */
export class RepositorioBloqueosPg implements RepositorioBloqueos {
  constructor(
    private readonly ejecutor: EjecutorEmpresa,
    private readonly habitaciones: HabitacionesVendibles,
    private readonly sede: SedeVendible,
  ) {}

  vivosDe(
    contexto: ContextoEmpresa,
    grupoId: string,
    hoy: Fecha,
  ): Promise<readonly BloqueoConHabitaciones[]> {
    return this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, (tx) =>
      leerBloqueos(tx, sql`${bloqueosVivos(hoy)} AND b.grupo_id = ${grupoId}`),
    );
  }

  responsableDe(contexto: ContextoEmpresa, bloqueoId: string): Promise<Responsable | null> {
    return this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, async (tx) => {
      const { rows } = await tx.execute<Responsable & Record<string, unknown>>(sql`
        SELECT g.huesped_id AS "responsableId", g.compania_id AS "companiaId"
          FROM bloqueos b
          JOIN grupos g ON (g.empresa_id, g.sede_id, g.id) = (b.empresa_id, b.sede_id, b.grupo_id)
         WHERE (b.empresa_id, b.sede_id) = (${LLAVE_SEDE}) AND b.id = ${bloqueoId}`);
      return rows[0] ?? null;
    });
  }

  async cambiar<T>(
    contexto: ContextoEmpresa,
    trabajo: (cambios: CambiosBloqueos) => Promise<Resultado<T, ErrorReserva>>,
  ): Promise<Resultado<T, ErrorReserva>> {
    try {
      return await turnoDeReservas(this.ejecutor).ejecutar(contexto, (tx) =>
        trabajo(this.cambiosEn(tx)),
      );
    } catch (causa) {
      if (causa instanceof ChoqueDeBase) return fallo(ERRORES[causa.codigo as ChoqueAlApartar]);
      throw causa;
    }
  }

  private cambiosEn(tx: Transaccion): CambiosBloqueos {
    return {
      leer: (grupoId) => leerPorVender(tx, grupoId),
      leerBloqueo: (id) => leerBloqueo(tx, id),
      contarVivos: (grupoId, hoy) => contarVivos(tx, grupoId, hoy),
      retenerSede: () => this.sede.retenerActiva(compartir(tx)),
      retenerActivas: (tipoIds) => this.habitaciones.retenerActivas(compartir(tx), tipoIds),
      ocupadas: (noches, hoy) => sinOfrecer(tx, this.habitaciones, noches, hoy),
      fueraDeServicio: async () => new Set(await this.habitaciones.fueraDeServicio(compartir(tx))),
      crearGrupo: (grupo) => crearGrupo(tx, grupo),
      crear: (bloqueo, habitaciones) => crearBloqueo(tx, bloqueo, habitaciones),
      cambiar: (id, cambio) => cambiarBloqueo(tx, id, cambio),
      registrar: (eventos) => registrarEventos(tx, eventos),
    };
  }
}

async function contarVivos(tx: Transaccion, grupoId: string, hoy: Fecha) {
  const { rows } = await tx.execute<{ enSede: number; enGrupo: number }>(sql`
    SELECT count(*)::integer AS "enSede",
           (count(*) FILTER (WHERE b.grupo_id = ${grupoId}))::integer AS "enGrupo"
      FROM bloqueos b WHERE ${bloqueosVivos(hoy)}`);
  return rows[0] ?? { enSede: 0, enGrupo: 0 };
}

async function crearBloqueo(
  tx: Transaccion,
  { bloqueoId, grupoId, entrada, salida, hasta }: Omit<Bloqueo, 'soltado'>,
  habitaciones: readonly Omit<HabitacionApartada, 'confirmada'>[],
): Promise<void> {
  await traducirChoques(
    tx.execute(sql`
      INSERT INTO bloqueos (empresa_id, sede_id, id, grupo_id, entrada, salida, hasta)
      VALUES (${LLAVE_SEDE}, ${bloqueoId}, ${grupoId}, ${entrada}, ${salida}, ${hasta})`),
    BLOQUEO,
  );
  await traducirChoques(
    tx.execute(sql`
      INSERT INTO habitaciones_apartadas (empresa_id, sede_id, bloqueo_id, habitacion_id, tipo_id)
      SELECT ${LLAVE_SEDE}, ${bloqueoId}, n.habitacion_id, n.tipo_id
        FROM unnest(${sql.param(habitaciones.map((h) => h.habitacionId))}::uuid[],
                    ${sql.param(habitaciones.map((h) => h.tipoId))}::uuid[]) AS n (habitacion_id, tipo_id)`),
    APARTADAS,
  );
}

async function cambiarBloqueo(
  tx: Transaccion,
  bloqueoId: string,
  { hasta, soltado }: Pick<Bloqueo, 'hasta' | 'soltado'>,
): Promise<void> {
  const { rowCount } = await tx.execute(sql`
    UPDATE bloqueos SET hasta = ${hasta}, soltado = ${soltado}
     WHERE ${EN_SEDE} AND id = ${bloqueoId}`);
  // Solo si venció entre la lectura y este instante: la medianoche en medio.
  if (rowCount !== 1) throw new ChoqueDeBase<ChoqueAlApartar>('ya_liberado');
}
