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
import type { HabitacionesVendibles } from '../../habitaciones';
import type { CambiosEstadias, RepositorioEstadias } from '../aplicacion/puertos/estadias';
import {
  type CodigoErrorDisponibilidad,
  type ErrorDisponibilidad,
  errorDisponibilidad,
} from '../dominio/errores-disponibilidad';
import type { Noches } from '../dominio/noches';
import { turnoDeReservas } from './turno-de-reservas';

const ESTADIA: Choques<CodigoErrorDisponibilidad> = {
  estadias_sin_cruces: 'disponibilidad.agotada',
  estadias_pkey: 'estadia.id_en_uso',
};

/** Estadías de la sede en PostgreSQL, con gesthor_app y RLS (ADR-0005). La restricción de exclusión es el respaldo. */
export class RepositorioEstadiasPg implements RepositorioEstadias {
  private readonly escrituras: EscriturasPorSede;

  constructor(
    private readonly ejecutor: EjecutorEmpresa,
    private readonly habitaciones: HabitacionesVendibles,
  ) {
    this.escrituras = turnoDeReservas(ejecutor);
  }

  leer(contexto: ContextoEmpresa, noches: Noches) {
    return this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, async (tx) => ({
      tipos: await this.habitaciones.activas(compartir(tx)),
      ocupadas: await ocupadasEn(tx, noches),
    }));
  }

  async cambiar<T>(
    contexto: ContextoEmpresa,
    trabajo: (cambios: CambiosEstadias) => Promise<Resultado<T, ErrorDisponibilidad>>,
  ): Promise<Resultado<T, ErrorDisponibilidad>> {
    try {
      return await this.escrituras.ejecutar(contexto, (tx) => trabajo(this.cambiosEn(tx)));
    } catch (causa) {
      if (causa instanceof ChoqueDeBase) {
        return fallo(errorDisponibilidad(causa.codigo as CodigoErrorDisponibilidad));
      }
      throw causa;
    }
  }

  private cambiosEn(tx: Transaccion): CambiosEstadias {
    return {
      retenerActivas: (tipoId) => this.habitaciones.retenerActivas(compartir(tx), tipoId),
      ocupadas: (noches) => ocupadasEn(tx, noches),
      async crear({ estadiaId, habitacionId, entrada, salida }) {
        await traducirChoques(
          tx.execute(sql`INSERT INTO estadias (empresa_id, sede_id, id, habitacion_id, entrada, salida)
                         VALUES (${LLAVE_SEDE}, ${estadiaId}, ${habitacionId}, ${entrada}, ${salida})`),
          ESTADIA,
        );
      },
    };
  }
}

/** Sin el operador &&: con RLS no usaría el índice (ver la migración 0018). */
async function ocupadasEn(
  tx: Transaccion,
  { entrada, salida }: Noches,
): Promise<ReadonlySet<string>> {
  const { rows } = await tx.execute<{ id: string }>(sql`
    SELECT DISTINCT habitacion_id AS id FROM estadias
     WHERE ${EN_SEDE} AND salida > ${entrada} AND entrada < ${salida}`);
  return new Set(rows.map((e) => e.id));
}
