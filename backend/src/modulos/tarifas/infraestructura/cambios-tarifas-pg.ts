import { type SQL, sql } from 'drizzle-orm';
import {
  type Choques,
  traducirChoques,
} from '../../../compartido/infraestructura/base-datos/choques';
import {
  EN_SEDE,
  LLAVE_SEDE,
} from '../../../compartido/infraestructura/base-datos/escrituras-por-sede';
import type { Transaccion } from '../../../compartido/infraestructura/base-datos/transaccion';
import { registrarEventos } from '../../../compartido/infraestructura/eventos/registrar-eventos';
import type { CambiosTarifas } from '../aplicacion/puertos/tarifario';
import type { CodigoErrorTarifas } from '../dominio/errores-tarifas';
import type { PrecioTipo } from '../dominio/tarifario';

const CHOQUES: Choques<CodigoErrorTarifas> = {
  tarifas_base_tipo: 'tarifa.tipo_invalido',
  precios_temporada_tipo: 'tarifa.tipo_invalido',
  temporadas_sin_cruces: 'temporada.cruzada',
  temporadas_pkey: 'temporada.id_en_uso',
};

/** Escrituras de tarifas (#71) con gesthor_app: la base solo las deja en la sede activa (#187). */
export function cambiosEn(tx: Transaccion): CambiosTarifas {
  /** El dominio ya vio las filas con el bloqueo tomado: si no toca justo esas, algo va mal y no se confirma. */
  const escribir = async (consulta: SQL, filas = 1): Promise<void> => {
    const { rowCount } = await traducirChoques(tx.execute(consulta), CHOQUES);
    if (rowCount !== filas) throw new Error(`Se esperaba cambiar ${filas}, no ${rowCount ?? 0}`);
  };
  const ponerPrecios = async (temporadaId: string, precios: readonly PrecioTipo[]) => {
    if (precios.length === 0) return;
    const valores = precios.map(
      (p) => sql`(${LLAVE_SEDE}, ${temporadaId}, ${p.tipoId}, ${p.precio.aTexto()})`,
    );
    await escribir(
      sql`INSERT INTO precios_temporada (empresa_id, sede_id, temporada_id, tipo_id, precio)
          VALUES ${sql.join(valores, sql`, `)}
          ON CONFLICT (empresa_id, sede_id, temporada_id, tipo_id) DO UPDATE SET precio = excluded.precio`,
      precios.length,
    );
  };
  return {
    async cambiarBase(cambios) {
      const valores = cambios
        .filter((c) => c.precio !== null)
        .map((c) => sql`(${LLAVE_SEDE}, ${c.tipoId}, ${c.precio?.aTexto()})`);
      await escribir(
        sql`INSERT INTO tarifas_base (empresa_id, sede_id, tipo_id, precio)
            VALUES ${sql.join(valores, sql`, `)}
            ON CONFLICT (empresa_id, sede_id, tipo_id) DO UPDATE SET precio = excluded.precio`,
        cambios.length,
      );
    },
    async crearTemporada({ temporadaId, nombre, desde, hasta, precios }) {
      await escribir(
        sql`INSERT INTO temporadas (empresa_id, sede_id, id, nombre, desde, hasta)
            VALUES (${LLAVE_SEDE}, ${temporadaId}, ${nombre}, ${desde}, ${hasta})`,
      );
      await ponerPrecios(temporadaId, precios);
    },
    actualizarTemporada: ({ temporadaId, nombre, desde, hasta }) =>
      escribir(
        sql`UPDATE temporadas SET nombre = ${nombre}, desde = ${desde}, hasta = ${hasta}
             WHERE ${EN_SEDE} AND id = ${temporadaId}`,
      ),
    async cambiarPrecios(temporadaId, cambios) {
      const quitados = cambios.filter((c) => c.precio === null).map((c) => c.tipoId);
      if (quitados.length > 0) {
        // Sin contar filas: si el tipo se eliminó en este instante, su precio ya se fue con él.
        await tx.execute(sql`DELETE FROM precios_temporada
          WHERE ${EN_SEDE} AND temporada_id = ${temporadaId} AND tipo_id = ANY(${sql.param(quitados)}::uuid[])`);
      }
      await ponerPrecios(
        temporadaId,
        cambios.flatMap(({ tipoId, precio }) => (precio ? [{ tipoId, precio }] : [])),
      );
    },
    eliminarTemporada: (temporadaId) =>
      escribir(sql`DELETE FROM temporadas WHERE ${EN_SEDE} AND id = ${temporadaId}`),
    registrar: (evento) => registrarEventos(tx, [evento]),
  };
}
