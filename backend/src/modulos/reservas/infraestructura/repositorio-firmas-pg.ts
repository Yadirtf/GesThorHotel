import type { Resultado } from '@gesthor/dominio';
import { type SQL, sql } from 'drizzle-orm';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import { compartir } from '../../../compartido/infraestructura/base-datos/compartir-transaccion';
import type { EjecutorEmpresa } from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import type { EscriturasPorSede } from '../../../compartido/infraestructura/base-datos/escrituras-por-sede';
import { EN_SEDE, LLAVE_SEDE } from '../../../compartido/infraestructura/base-datos/sede-activa';
import type { Transaccion } from '../../../compartido/infraestructura/base-datos/transaccion';
import { registrarEventos } from '../../../compartido/infraestructura/eventos/registrar-eventos';
import type { SedeVendible } from '../../empresas';
import type { HabitacionesVendibles } from '../../habitaciones';
import type { PermisosDeFirma } from '../../huespedes';
import type {
  ConstanciaDeFirma,
  EscrituraDeFirma,
  FirmaCifrada,
  FirmaGuardada,
  LecturaDeFirma,
  RepositorioFirmas,
  VistaDeFirma,
} from '../aplicacion/puertos/firmas';
import type { ErrorReserva } from '../dominio/errores-reserva';
import { leerQueLlega } from './leer-que-llega-pg';
import { turnoDeReservas } from './turno-de-reservas';

/** De otros módulos, en la misma transacción (ADR-0014). */
export interface DeOtrosModulos {
  readonly habitaciones: Pick<HabitacionesVendibles, 'numero'>;
  readonly sede: Pick<SedeVendible, 'nombre'>;
  readonly permisos: PermisosDeFirma;
}

const EN_UTC = sql`to_char(f.registrada_en AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`;

/** Las firmas en PostgreSQL, ya cifradas (ADR-0032). Comparten el turno con las ventas y el check-in. */
export class RepositorioFirmasPg implements RepositorioFirmas {
  private readonly escrituras: EscriturasPorSede;

  constructor(
    private readonly ejecutor: EjecutorEmpresa,
    private readonly otros: DeOtrosModulos,
  ) {
    this.escrituras = turnoDeReservas(ejecutor);
  }

  leer<T>(contexto: ContextoEmpresa, trabajo: (l: LecturaDeFirma) => Promise<T>): Promise<T> {
    return this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, (tx) =>
      trabajo({
        ...this.lectura(tx),
        quien: (id) => this.otros.permisos.leer(compartir(tx), id),
      }),
    );
  }

  constatar<T>(
    contexto: ContextoEmpresa,
    trabajo: (v: VistaDeFirma) => Promise<Resultado<T, ErrorReserva>>,
  ): Promise<Resultado<T, ErrorReserva>> {
    return this.ejecutor.ejecutar(contexto, (tx) => trabajo(this.vista(tx)));
  }

  cambiar<T>(
    contexto: ContextoEmpresa,
    trabajo: (c: EscrituraDeFirma) => Promise<Resultado<T, ErrorReserva>>,
  ): Promise<Resultado<T, ErrorReserva>> {
    return this.escrituras.ejecutar(contexto, (tx) =>
      trabajo({
        ...this.vista(tx),
        guardar: (llegadaId, autorizacion, cifrada) =>
          guardar(tx, llegadaId, autorizacion, cifrada),
      }),
    );
  }

  /** Nadie cambia el permiso de quien firmó hasta terminar. */
  private vista(tx: Transaccion): VistaDeFirma {
    return {
      ...this.lectura(tx),
      quien: (id) => this.otros.permisos.retener(compartir(tx), id),
      firma: (llegadaId) => leerFirmada<FirmaGuardada>(tx, llegadaId, sql`, f.cifrado, f.llave`),
      registrar: (evento) => registrarEventos(tx, [evento]),
    };
  }

  private lectura(tx: Transaccion): Omit<LecturaDeFirma, 'quien'> {
    return {
      deReserva: (reservaId) => leerQueLlega(tx, reservaId),
      firmada: (llegadaId) => leerFirmada(tx, llegadaId),
      lugar: async (habitacionId) => ({
        sede: await this.otros.sede.nombre(compartir(tx)),
        habitacion: await this.otros.habitaciones.numero(compartir(tx), habitacionId),
      }),
    };
  }
}

/** Lo cifrado se trae solo para abrirlo. */
async function leerFirmada<T extends ConstanciaDeFirma = ConstanciaDeFirma>(
  tx: Transaccion,
  llegadaId: string,
  ademas: SQL = sql``,
): Promise<T | null> {
  const { rows } = await tx.execute<Record<string, unknown> & { registradaEn: string }>(sql`
    SELECT l.reserva_id AS "reservaId", l.huesped_id AS "huespedId", ${EN_UTC} AS "registradaEn"${ademas}
      FROM (SELECT * FROM firmas_llegada WHERE ${EN_SEDE} AND llegada_id = ${llegadaId}) f
      JOIN llegadas l ON l.empresa_id = f.empresa_id AND l.id = f.llegada_id`);
  const [fila] = rows;
  return fila ? ({ ...fila, registradaEn: new Date(fila.registradaEn) } as unknown as T) : null;
}

async function guardar(
  tx: Transaccion,
  llegadaId: string,
  autorizacion: number,
  { cifrado, llave }: FirmaCifrada,
): Promise<Date> {
  const { rows } = await tx.execute<{ en: string }>(sql`
    INSERT INTO firmas_llegada AS f (empresa_id, sede_id, llegada_id, autorizacion, cifrado, llave)
    VALUES (${LLAVE_SEDE}, ${llegadaId}, ${autorizacion}, ${cifrado}, ${llave})
    RETURNING ${EN_UTC} AS en`);
  if (!rows[0]) throw new Error('La firma no se guardó');
  return new Date(rows[0].en);
}
