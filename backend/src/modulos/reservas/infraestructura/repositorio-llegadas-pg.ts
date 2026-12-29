import { fallo, type Resultado } from '@gesthor/dominio';
import { sql } from 'drizzle-orm';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import {
  ChoqueDeBase,
  traducirChoques,
} from '../../../compartido/infraestructura/base-datos/choques';
import { compartir } from '../../../compartido/infraestructura/base-datos/compartir-transaccion';
import type { EjecutorEmpresa } from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import type { EscriturasPorSede } from '../../../compartido/infraestructura/base-datos/escrituras-por-sede';
import { EN_SEDE, LLAVE_SEDE } from '../../../compartido/infraestructura/base-datos/sede-activa';
import type { Transaccion } from '../../../compartido/infraestructura/base-datos/transaccion';
import { registrarEventos } from '../../../compartido/infraestructura/eventos/registrar-eventos';
import type { HabitacionesVendibles } from '../../habitaciones';
import type {
  EscrituraDeLlegada,
  LecturaDeLlegada,
  LecturaParaPreparar,
  LlegadaNueva,
  RepositorioLlegadas,
} from '../aplicacion/puertos/llegadas';
import { errorReserva, type ErrorReserva } from '../dominio/errores-reserva';
import type { Llegada } from '../dominio/llegada';
import { leerQueLlega } from './leer-que-llega-pg';
import { leerAdentro, leerUsadas } from './quien-esta-adentro-pg';
import { sinOfrecer } from './repositorio-estadias-pg';
import { turnoDeReservas } from './turno-de-reservas';

/** El check-in en PostgreSQL, con gesthor_app y RLS. Comparte el turno con las ventas y los cambios (ADR-0014). */
export class RepositorioLlegadasPg implements RepositorioLlegadas {
  private readonly escrituras: EscriturasPorSede;

  constructor(
    private readonly ejecutor: EjecutorEmpresa,
    private readonly habitaciones: HabitacionesVendibles,
  ) {
    this.escrituras = turnoDeReservas(ejecutor);
  }

  leer<T>(contexto: ContextoEmpresa, trabajo: (l: LecturaParaPreparar) => Promise<T>): Promise<T> {
    return this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, (tx) =>
      trabajo({
        ...lecturaEn(tx, this.habitaciones),
        plano: () => this.habitaciones.plano(compartir(tx)),
        ocupadas: (noches, hoy) => sinOfrecer(tx, this.habitaciones, noches, hoy),
        adentro: (desde, hoy) => leerAdentro(tx, desde, hoy),
      }),
    );
  }

  async cambiar<T, E>(
    contexto: ContextoEmpresa,
    trabajo: (c: EscrituraDeLlegada) => Promise<Resultado<T, E>>,
  ): Promise<Resultado<T, E | ErrorReserva>> {
    try {
      return await this.escrituras.ejecutar(contexto, (tx) =>
        trabajo(llegadasEn(tx, this.habitaciones)),
      );
    } catch (causa) {
      const error = errorAlLlegar(causa);
      if (error) return fallo(error);
      throw causa;
    }
  }
}

const lecturaEn = (tx: Transaccion, habitaciones: HabitacionesVendibles): LecturaDeLlegada => ({
  deReserva: (reservaId) => leerQueLlega(tx, reservaId),
  marcas: (ids) => habitaciones.marcas(compartir(tx), ids),
  usadas: (cuales, reservaId, hoy) => leerUsadas(tx, cuales, reservaId, hoy),
});

/** Lo que se puede hacer con el turno de reservas tomado. */
export const llegadasEn = (
  tx: Transaccion,
  habitaciones: HabitacionesVendibles,
): EscrituraDeLlegada => ({
  ...lecturaEn(tx, habitaciones),
  reservaDe: (llegadaId) => leerReservaDe(tx, llegadaId),
  retenerHabitacion: (id) => habitaciones.retenerActiva(compartir(tx), id),
  registrarLlegada: (id, version, llegada) => registrarLlegada(tx, id, version, llegada),
  completarHuesped: (llegadaId, huespedId) => completarHuesped(tx, llegadaId, huespedId),
  deshacer: (reservaId, version) => senalar(tx, reservaId, version, null),
  ensuciar: (id) => habitaciones.ensuciar(compartir(tx), id),
  registrar: (evento) => registrarEventos(tx, [evento]),
});

const CHOQUES = [
  'llegada.id_en_uso',
  'llegada.saldo_trasladado',
  'llegada.con_noches_quitadas',
] as const;
const esChoque = (codigo: unknown): codigo is (typeof CHOQUES)[number] =>
  (CHOQUES as readonly unknown[]).includes(codigo);

/** null: no es un choque del check-in. */
export function errorAlLlegar(causa: unknown): ErrorReserva | null {
  // El id es de otra sede del hotel: desde esta no se ve.
  const codigo: unknown = causa instanceof ChoqueDeBase ? causa.codigo : null;
  return esChoque(codigo) ? errorReserva(codigo) : null;
}

async function leerReservaDe(tx: Transaccion, llegadaId: string): Promise<string | null> {
  const { rows } = await tx.execute<{ id: string }>(
    sql`SELECT reserva_id AS id FROM llegadas WHERE ${EN_SEDE} AND id = ${llegadaId}`,
  );
  return rows[0]?.id ?? null;
}

async function registrarLlegada(
  tx: Transaccion,
  reservaId: string,
  version: number,
  { llegadaId, huespedId, primeraNoche }: LlegadaNueva,
): Promise<Llegada> {
  const { rows } = await traducirChoques(
    tx.execute<{ registradaEn: string }>(sql`
      INSERT INTO llegadas (empresa_id, sede_id, id, reserva_id, huesped_id, primera_noche)
      VALUES (${LLAVE_SEDE}, ${llegadaId}, ${reservaId}, ${huespedId}, ${primeraNoche})
      RETURNING to_char(registrada_en AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "registradaEn"`),
    { llegadas_pkey: 'llegada.id_en_uso' },
  );
  const [fila] = rows;
  if (!fila) throw new Error('La llegada no se registró');
  await senalar(tx, reservaId, version, llegadaId);
  return { llegadaId, huespedId, primeraNoche, registradaEn: new Date(fila.registradaEn) };
}

async function senalar(
  tx: Transaccion,
  reservaId: string,
  version: number,
  llegadaId: string | null,
): Promise<void> {
  // Si ya la debe una empresa (ADR-0033) o se le quitaron noches (ADR-0036), la base no deja soltar la llegada.
  const actualizar = tx.execute(sql`
    UPDATE estadias SET llegada_id = ${llegadaId}, version = version + 1
     WHERE ${EN_SEDE} AND reserva_id = ${reservaId} AND version = ${version}`);
  const { rowCount } = await traducirChoques(actualizar, {
    estadias_con_traslado: 'llegada.saldo_trasladado',
    estadia_acortada: 'llegada.con_noches_quitadas',
  });
  if (rowCount !== 1) throw new Error('La estadía no guardó la llegada');
}

async function completarHuesped(
  tx: Transaccion,
  llegadaId: string,
  huespedId: string,
): Promise<void> {
  const { rowCount } = await tx.execute(sql`
    UPDATE llegadas SET huesped_id = ${huespedId} WHERE ${EN_SEDE} AND id = ${llegadaId}`);
  if (rowCount !== 1) throw new Error('La llegada no guardó a su huésped');
}
