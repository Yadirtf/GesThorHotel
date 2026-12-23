import { fallo, type Resultado } from '@gesthor/dominio';
import { sql } from 'drizzle-orm';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import {
  type Choques,
  ChoqueDeBase,
  traducirChoques,
} from '../../../compartido/infraestructura/base-datos/choques';
import { compartir } from '../../../compartido/infraestructura/base-datos/compartir-transaccion';
import type { EjecutorEmpresa } from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import type { EscriturasPorSede } from '../../../compartido/infraestructura/base-datos/escrituras-por-sede';
import { EN_SEDE, LLAVE_SEDE } from '../../../compartido/infraestructura/base-datos/sede-activa';
import type { Transaccion } from '../../../compartido/infraestructura/base-datos/transaccion';
import { registrarEventos } from '../../../compartido/infraestructura/eventos/registrar-eventos';
import type { SedeVendible } from '../../empresas';
import type { HabitacionesVendibles } from '../../habitaciones';
import type {
  CambiosReservas,
  RepositorioReservas,
  ReservaConCondiciones,
  ReservaNueva,
  ReservaPasada,
} from '../aplicacion/puertos/reservas';
import { errorDisponibilidad } from '../dominio/errores-disponibilidad';
import { type ErrorReserva, errorReserva } from '../dominio/errores-reserva';
import type { Reserva } from '../dominio/reserva';
import { cancelar } from './cancelar-pg';
import { leerDeHuesped } from './historial-huesped-pg';
import {
  leerHabitacionDe,
  leerParaCancelar,
  leerPorNumero,
  leerReserva,
  leerUltimas,
} from './leer-reservas-pg';
import { fijarPoliticaVigente } from './politicas-pg';
import { sinOfrecer } from './repositorio-estadias-pg';
import { turnoDeReservas } from './turno-de-reservas';

const PRIMER_NUMERO = 1001;

/** Con el turno tomado casi nunca pasan: son el respaldo de la base. */
type Choque = 'agotada' | 'id_en_uso' | 'huesped';
const RESERVA: Choques<Choque> = { reservas_pkey: 'id_en_uso', reservas_huesped: 'huesped' };
const ESTADIA: Choques<Choque> = { estadias_sin_cruces: 'agotada' };
const ERRORES: Readonly<Record<Choque, ErrorReserva>> = {
  agotada: errorDisponibilidad('disponibilidad.agotada'),
  id_en_uso: errorReserva('reserva.id_en_uso'),
  huesped: errorReserva('reserva.huesped_no_disponible'),
};

/** Reservas de la sede en PostgreSQL, con gesthor_app y RLS (ADR-0005, ADR-0017). */
export class RepositorioReservasPg implements RepositorioReservas {
  private readonly escrituras: EscriturasPorSede;

  constructor(
    private readonly ejecutor: EjecutorEmpresa,
    private readonly habitaciones: HabitacionesVendibles,
    private readonly sede: SedeVendible,
  ) {
    this.escrituras = turnoDeReservas(ejecutor);
  }

  ultimas(
    contexto: ContextoEmpresa,
    antesDe: number | null,
    maximo: number,
  ): Promise<readonly Reserva[]> {
    return this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, (tx) =>
      leerUltimas(tx, antesDe, maximo),
    );
  }

  porNumero(contexto: ContextoEmpresa, numero: number): Promise<Reserva | null> {
    return this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, (tx) =>
      leerPorNumero(tx, numero),
    );
  }

  porId(contexto: ContextoEmpresa, reservaId: string): Promise<Reserva | null> {
    return this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, (tx) =>
      leerReserva(tx, reservaId),
    );
  }

  deHuesped(
    contexto: ContextoEmpresa,
    huespedId: string,
    maximo: number,
  ): Promise<readonly ReservaPasada[]> {
    return this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, (tx) =>
      leerDeHuesped(tx, huespedId, maximo),
    );
  }

  paraCancelar(
    contexto: ContextoEmpresa,
    reservaId: string,
  ): Promise<ReservaConCondiciones | null> {
    return this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, (tx) =>
      leerParaCancelar(tx, reservaId),
    );
  }

  async cambiar<T>(
    contexto: ContextoEmpresa,
    trabajo: (cambios: CambiosReservas) => Promise<Resultado<T, ErrorReserva>>,
  ): Promise<Resultado<T, ErrorReserva>> {
    try {
      return await this.escrituras.ejecutar(contexto, (tx) => trabajo(this.cambiosEn(tx)));
    } catch (causa) {
      if (causa instanceof ChoqueDeBase) return fallo(ERRORES[causa.codigo as Choque]);
      throw causa;
    }
  }

  private cambiosEn(tx: Transaccion): CambiosReservas {
    return {
      leer: (reservaId) => leerReserva(tx, reservaId),
      habitacionDe: (reservaId) => leerHabitacionDe(tx, reservaId),
      paraCancelar: (reservaId) => leerParaCancelar(tx, reservaId),
      cancelar: (reservaId, cancelacion) => cancelar(tx, reservaId, cancelacion),
      retenerSede: () => this.sede.retenerActiva(compartir(tx)),
      retenerActivas: (tipoId) => this.habitaciones.retenerActivas(compartir(tx), tipoId),
      ocupadas: (noches, hoy) => sinOfrecer(tx, this.habitaciones, noches, hoy),
      fueraDeServicio: async () => new Set(await this.habitaciones.fueraDeServicio(compartir(tx))),
      crear: (reserva) => crear(tx, reserva),
      registrar: (evento) => registrarEventos(tx, [evento]),
    };
  }
}

/** Con el turno de reservas tomado: dos ventas no leen el mismo último número (ADR-0017). */
async function crear(
  tx: Transaccion,
  r: ReservaNueva,
): Promise<{ readonly numero: number; readonly politica: number }> {
  const { numero: politica } = await fijarPoliticaVigente(tx);
  const { rows } = await traducirChoques(
    tx.execute<{ numero: number }>(sql`
      INSERT INTO reservas (empresa_id, sede_id, id, numero, tipo_id, personas, huesped_id, politica,
                            plan_id, no_reembolsable_desde)
      SELECT ${LLAVE_SEDE}, ${r.reservaId},
             coalesce((SELECT max(numero) + 1 FROM reservas WHERE ${EN_SEDE}), ${PRIMER_NUMERO}),
             ${r.tipoId}, ${r.personas}, ${r.huespedId}, ${politica},
             ${r.planId}, ${r.noReembolsableDesde}
      RETURNING numero`),
    RESERVA,
  );
  const [fila] = rows;
  if (!fila) throw new Error('La reserva no devolvió su número');
  await traducirChoques(
    tx.execute(sql`
      INSERT INTO estadias (empresa_id, sede_id, id, habitacion_id, entrada, salida, reserva_id)
      VALUES (${LLAVE_SEDE}, gen_random_uuid(), ${r.habitacionId}, ${r.entrada}, ${r.salida}, ${r.reservaId})`),
    ESTADIA,
  );
  await tx.execute(sql`
    INSERT INTO noches_reserva (empresa_id, sede_id, reserva_id, fecha, precio)
    SELECT ${LLAVE_SEDE}, ${r.reservaId}, n.fecha, n.precio
      FROM unnest(${sql.param(r.noches.map((n) => n.fecha))}::date[],
                  ${sql.param(r.noches.map((n) => n.precio.aTexto()))}::numeric[]) AS n (fecha, precio)`);
  return { numero: fila.numero, politica };
}
