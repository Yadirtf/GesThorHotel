import { type SQL, sql } from 'drizzle-orm';
import {
  type Choques,
  traducirChoques,
} from '../../../compartido/infraestructura/base-datos/choques';
import { LLAVE_SEDE as LLAVE } from '../../../compartido/infraestructura/base-datos/sede-activa';
import { EN_SEDE } from '../../../compartido/infraestructura/base-datos/sede-activa';
import type { Transaccion } from '../../../compartido/infraestructura/base-datos/transaccion';
import { registrarEventos } from '../../../compartido/infraestructura/eventos/registrar-eventos';
import type { CambiosInventario } from '../aplicacion/puertos/inventario';
import type { CodigoErrorInventario } from '../dominio/errores-inventario';
import { ESTADO_INICIAL } from '../dominio/estado-del-dia';
import type { TipoHabitacion } from '../dominio/inventario';

const PISO: Choques<CodigoErrorInventario> = {
  pisos_nombre_unico: 'piso.nombre_repetido',
  pisos_pkey: 'piso.id_en_uso',
};
const TIPO: Choques<CodigoErrorInventario> = {
  tipos_habitacion_nombre_unico: 'tipo_habitacion.nombre_repetido',
  tipos_habitacion_pkey: 'tipo_habitacion.id_en_uso',
};
const HABITACION: Choques<CodigoErrorInventario> = {
  habitaciones_numero_unico: 'habitacion.numero_repetido',
  habitaciones_pkey: 'habitacion.id_en_uso',
  habitaciones_tipo: 'habitacion.tipo_invalido',
  habitaciones_piso: 'habitacion.piso_invalido',
  // Disparador del módulo de reservas (0045, ADR-0014): conserva el tipo que se le prometió al grupo.
  habitaciones_apartada_conserva_tipo: 'habitacion.apartada',
};

/** Llaves de `reservas` (migraciones 0025 y 0044): el tipo que se prometió no se elimina. */
const TIPO_VENDIDO: Choques<CodigoErrorInventario> = {
  reservas_tipo: 'tipo_habitacion.con_reservas',
  habitaciones_apartadas_tipo: 'tipo_habitacion.con_reservas',
};

/** Disparador que pone el módulo de reservas (migración 0018, ADR-0014): no se desactiva lo ya vendido. */
const ESTADO: Choques<CodigoErrorInventario> = {
  habitaciones_con_noches_vendidas: 'habitacion.con_reservas',
};

const datosTipo = (t: TipoHabitacion): SQL =>
  sql`${t.nombre}, ${t.capacidad}, ${JSON.stringify(t.camas)}::jsonb, ${sql.param([...t.amenidades])}::text[]`;

/** El dominio ya vio la fila con el bloqueo tomado: si no toca exactamente una, algo va mal y no se confirma. */
const escribirUna =
  (tx: Transaccion) =>
  async (
    consulta: SQL,
    choques: Choques<CodigoErrorInventario> = {},
    porHistoria?: CodigoErrorInventario,
  ): Promise<void> => {
    const { rowCount } = await traducirChoques(tx.execute(consulta), choques, porHistoria);
    if (rowCount !== 1) throw new Error(`Se esperaba cambiar una fila, no ${rowCount ?? 0}`);
  };

/** Escrituras del inventario (#65) con gesthor_app: la base solo las deja en la sede activa (#187). */
export const cambiosEn = (tx: Transaccion): CambiosInventario => ({
  ...enPisosYTipos(tx),
  ...enHabitaciones(tx),
  registrar: (evento) => registrarEventos(tx, [evento]),
});

function enPisosYTipos(tx: Transaccion) {
  const unaFila = escribirUna(tx);
  return {
    async crearPisos(pisos) {
      if (pisos.length === 0) return;
      const filas = pisos.map(({ pisoId, nombre }) => sql`(${LLAVE}, ${pisoId}, ${nombre})`);
      await traducirChoques(
        tx.execute(sql`INSERT INTO pisos (empresa_id, sede_id, id, nombre)
                       VALUES ${sql.join(filas, sql`, `)}`),
        PISO,
      );
    },
    renombrarPiso: ({ pisoId, nombre }) =>
      unaFila(sql`UPDATE pisos SET nombre = ${nombre} WHERE ${EN_SEDE} AND id = ${pisoId}`, PISO),
    eliminarPiso: (pisoId) =>
      unaFila(
        sql`DELETE FROM pisos WHERE ${EN_SEDE} AND id = ${pisoId}`,
        {},
        'piso.con_habitaciones',
      ),
    crearTipo: (tipo) =>
      unaFila(
        sql`INSERT INTO tipos_habitacion (empresa_id, sede_id, id, nombre, capacidad, camas, amenidades)
            VALUES (${LLAVE}, ${tipo.tipoId}, ${datosTipo(tipo)})`,
        TIPO,
      ),
    actualizarTipo: (tipo) =>
      unaFila(
        sql`UPDATE tipos_habitacion SET (nombre, capacidad, camas, amenidades) = ROW(${datosTipo(tipo)})
             WHERE ${EN_SEDE} AND id = ${tipo.tipoId}`,
        TIPO,
      ),
    eliminarTipo: (tipoId) =>
      unaFila(
        sql`DELETE FROM tipos_habitacion WHERE ${EN_SEDE} AND id = ${tipoId}`,
        TIPO_VENDIDO,
        'tipo_habitacion.con_habitaciones',
      ),
  } satisfies Partial<CambiosInventario>;
}

function enHabitaciones(tx: Transaccion) {
  const unaFila = escribirUna(tx);
  return {
    async crearHabitaciones(habitaciones) {
      const filas = habitaciones.map(
        (h) => sql`(${LLAVE}, ${h.habitacionId}, ${h.numero}, ${h.tipoId}, ${h.pisoId})`,
      );
      await traducirChoques(
        tx.execute(sql`INSERT INTO habitaciones (empresa_id, sede_id, id, numero, tipo_id, piso_id)
                       VALUES ${sql.join(filas, sql`, `)}`),
        HABITACION,
      );
    },
    actualizarHabitacion: (h) =>
      unaFila(
        sql`UPDATE habitaciones SET numero = ${h.numero}, tipo_id = ${h.tipoId}, piso_id = ${h.pisoId}
             WHERE ${EN_SEDE} AND id = ${h.habitacionId}`,
        HABITACION,
      ),
    cambiarEstado: (habitacionId, estado) =>
      unaFila(
        sql`UPDATE habitaciones SET estado = ${estado} WHERE ${EN_SEDE} AND id = ${habitacionId}`,
        ESTADO,
      ),
    olvidarLimpieza: async (habitacionId) => {
      // También si ya estaba sucia o nadie la había marcado: al escribir estrena el cambio.
      await tx.execute(sql`
        INSERT INTO estados_habitacion AS e (empresa_id, sede_id, habitacion_id, estado)
        VALUES (${LLAVE}, ${habitacionId}, ${ESTADO_INICIAL})
        ON CONFLICT ON CONSTRAINT estados_habitacion_pkey DO UPDATE
          SET estado = CASE WHEN e.estado = 'fuera-de-servicio' THEN e.estado ELSE excluded.estado END`);
    },
    eliminarHabitacion: (habitacionId) =>
      unaFila(
        sql`DELETE FROM habitaciones WHERE ${EN_SEDE} AND id = ${habitacionId}`,
        {},
        'habitacion.con_historia',
      ),
  } satisfies Partial<CambiosInventario>;
}
