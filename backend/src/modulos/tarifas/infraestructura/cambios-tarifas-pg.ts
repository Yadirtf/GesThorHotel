import { type SQL, sql } from 'drizzle-orm';
import {
  type Choques,
  traducirChoques,
} from '../../../compartido/infraestructura/base-datos/choques';
import { EN_SEDE, LLAVE_SEDE } from '../../../compartido/infraestructura/base-datos/sede-activa';
import type { Transaccion } from '../../../compartido/infraestructura/base-datos/transaccion';
import { registrarEventos } from '../../../compartido/infraestructura/eventos/registrar-eventos';
import type { CambiosTarifas } from '../aplicacion/puertos/tarifario';
import type { CodigoErrorTarifas } from '../dominio/errores-tarifas';
import { preciosPuestos } from '../dominio/politica-precios';
import type { PrecioTipo } from '../dominio/tarifario';
import { cambiosDePlanes, type Escribir } from './cambios-planes-pg';

const CHOQUES: Choques<CodigoErrorTarifas> = {
  tarifas_base_tipo: 'tarifa.tipo_invalido',
  precios_temporada_tipo: 'tarifa.tipo_invalido',
  temporadas_sin_cruces: 'temporada.cruzada',
  temporadas_pkey: 'temporada.id_en_uso',
  planes_nombre_unico: 'plan.nombre_en_uso',
  planes_pkey: 'plan.id_en_uso',
  convenios_compania: 'convenio.compania_no_disponible',
};

const COLUMNAS = sql`tipo_id, precio, precio_una, personas_incluidas, precio_adicional`;
const valoresDe = ({ tipoId, precio, porPersonas }: PrecioTipo): SQL =>
  sql`${tipoId}, ${precio.aTexto()}, ${porPersonas?.una?.aTexto() ?? null},
      ${porPersonas?.adicional?.incluidas ?? null}, ${porPersonas?.adicional?.precio.aTexto() ?? null}`;
/** Las cuatro: al volver a precio fijo, lo de por personas queda en NULL. */
const REEMPLAZAR = sql`SET precio = excluded.precio, precio_una = excluded.precio_una,
  personas_incluidas = excluded.personas_incluidas, precio_adicional = excluded.precio_adicional`;

/** Escrituras de tarifas (#71) con gesthor_app: la base solo las deja en la sede activa (#187). */
export function cambiosEn(tx: Transaccion): CambiosTarifas {
  /** El dominio ya vio las filas con el bloqueo tomado: si no toca justo esas, algo va mal y no se confirma. */
  const escribir: Escribir = async (consulta, filas = 1) => {
    const { rowCount } = await traducirChoques(tx.execute(consulta), CHOQUES);
    if (rowCount !== filas) throw new Error(`Se esperaba cambiar ${filas}, no ${rowCount ?? 0}`);
  };
  const ponerPrecios = async (temporadaId: string, precios: readonly PrecioTipo[]) => {
    if (precios.length === 0) return;
    const valores = precios.map((p) => sql`(${LLAVE_SEDE}, ${temporadaId}, ${valoresDe(p)})`);
    await escribir(
      sql`INSERT INTO precios_temporada (empresa_id, sede_id, temporada_id, ${COLUMNAS})
          VALUES ${sql.join(valores, sql`, `)}
          ON CONFLICT (empresa_id, sede_id, temporada_id, tipo_id) DO UPDATE ${REEMPLAZAR}`,
      precios.length,
    );
  };
  return {
    async cambiarBase(cambios) {
      const valores = preciosPuestos(cambios).map((p) => sql`(${LLAVE_SEDE}, ${valoresDe(p)})`);
      await escribir(
        sql`INSERT INTO tarifas_base (empresa_id, sede_id, ${COLUMNAS})
            VALUES ${sql.join(valores, sql`, `)}
            ON CONFLICT (empresa_id, sede_id, tipo_id) DO UPDATE ${REEMPLAZAR}`,
        cambios.length,
      );
    },
    async crearTemporada({ temporadaId, nombre, desde, hasta, estanciaMinima, precios }) {
      await escribir(
        sql`INSERT INTO temporadas (empresa_id, sede_id, id, nombre, desde, hasta, estancia_minima)
            VALUES (${LLAVE_SEDE}, ${temporadaId}, ${nombre}, ${desde}, ${hasta}, ${estanciaMinima})`,
      );
      await ponerPrecios(temporadaId, precios);
    },
    actualizarTemporada: ({ temporadaId, nombre, desde, hasta, estanciaMinima }) =>
      escribir(
        sql`UPDATE temporadas SET nombre = ${nombre}, desde = ${desde}, hasta = ${hasta},
                                  estancia_minima = ${estanciaMinima}
             WHERE ${EN_SEDE} AND id = ${temporadaId}`,
      ),
    async cambiarPrecios(temporadaId, cambios) {
      const quitados = cambios.filter((c) => c.precio === null).map((c) => c.tipoId);
      if (quitados.length > 0) {
        // Sin contar filas: si el tipo se eliminó en este instante, su precio ya se fue con él.
        await tx.execute(sql`DELETE FROM precios_temporada
          WHERE ${EN_SEDE} AND temporada_id = ${temporadaId} AND tipo_id = ANY(${sql.param(quitados)}::uuid[])`);
      }
      await ponerPrecios(temporadaId, preciosPuestos(cambios));
    },
    eliminarTemporada: (temporadaId) =>
      escribir(sql`DELETE FROM temporadas WHERE ${EN_SEDE} AND id = ${temporadaId}`),
    ...cambiosDePlanes(tx, escribir),
    registrar: (evento) => registrarEventos(tx, [evento]),
  };
}
