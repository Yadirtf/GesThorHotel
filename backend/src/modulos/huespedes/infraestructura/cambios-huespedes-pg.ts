import { type SQL, sql } from 'drizzle-orm';
import {
  type Choques,
  traducirChoques,
} from '../../../compartido/infraestructura/base-datos/choques';
import type { Transaccion } from '../../../compartido/infraestructura/base-datos/transaccion';
import { registrarEventos } from '../../../compartido/infraestructura/eventos/registrar-eventos';
import type { CambiosHuespedes } from '../aplicacion/puertos/huespedes';
import type { CodigoErrorHuespedes } from '../dominio/errores-huespedes';
import { EN_EMPRESA, leerHuesped, leerResponsable } from './leer-huespedes-pg';

const CHOQUES: Choques<CodigoErrorHuespedes> = {
  huespedes_documento_unico: 'huesped.documento_en_uso',
  // Dos personas cambiaron el contacto a la vez: la segunda debe verlo antes de reemplazarlo.
  responsables_datos_pkey: 'contacto.cambio_reciente',
};

/** Escrituras de huéspedes (#72) con gesthor_app: RLS por empresa. */
export function cambiosEn(tx: Transaccion): CambiosHuespedes {
  const escribirUna = async (consulta: SQL): Promise<void> => {
    const { rowCount } = await traducirChoques(tx.execute(consulta), CHOQUES);
    if (rowCount !== 1) throw new Error(`Se esperaba cambiar 1 fila, no ${rowCount ?? 0}`);
  };
  return {
    responsable: () => leerResponsable(tx),
    definirResponsable: ({ numero, razonSocial, nit, correo, telefono }) =>
      escribirUna(sql`INSERT INTO responsables_datos (empresa_id, numero, razon_social, nit, correo, telefono)
        VALUES (public.app_empresa_id(), ${numero}, ${razonSocial}, ${nit}, ${correo}, ${telefono})`),
    async leer(huespedId) {
      // En dos pasos: tras esperar el bloqueo hay que ver la autorización que dejó el otro cambio.
      await tx.execute(
        sql`SELECT 1 FROM huespedes WHERE ${EN_EMPRESA} AND id = ${huespedId} FOR UPDATE`,
      );
      return leerHuesped(tx, huespedId);
    },
    async esDeOtro(indices, huespedId) {
      // Un turno por documento, siempre en el mismo orden: mientras se rota la llave hay dos huellas del mismo número y
      // la restricción única no ve que son iguales; además, dos fichas que se cruzan el documento no se traban.
      const turnos = indices.map((i) => Buffer.from(i).readBigInt64BE().toString()).sort();
      for (const turno of turnos) {
        await tx.execute(sql`SELECT pg_advisory_xact_lock(${turno}::bigint)`);
      }
      const { rows } = await tx.execute(sql`SELECT 1 FROM huespedes
        WHERE ${EN_EMPRESA} AND documento_indice = ANY(${sql.param(indices)}::bytea[]) AND id <> ${huespedId} LIMIT 1`);
      return rows.length > 0;
    },
    async crear({ huespedId, nombres, apellidos, telefono, documento: d }) {
      const { rowCount } = await tx.execute(sql`
        INSERT INTO huespedes (empresa_id, id, nombres, apellidos, telefono, documento_tipo, documento_cifrado,
                               documento_indice, documento_llave)
        VALUES (public.app_empresa_id(), ${huespedId}, ${nombres}, ${apellidos}, ${telefono}, ${d?.tipo ?? null},
                ${d?.cifrado ?? null}, ${d?.indice ?? null}, ${d?.llave ?? null})
        ON CONFLICT DO NOTHING`);
      return rowCount === 1;
    },
    autorizar: (huespedId, { numero, decision, versionTexto, responsable, canal, telefono }) =>
      escribirUna(sql`INSERT INTO autorizaciones_huesped
          (empresa_id, huesped_id, numero, decision, version_texto, responsable, canal, telefono)
        VALUES (public.app_empresa_id(), ${huespedId}, ${numero}, ${decision}, ${versionTexto}, ${responsable},
                ${canal}, ${telefono})`),
    actualizar: ({ huespedId, nombres, apellidos, telefono, documento: d }) =>
      escribirUna(sql`UPDATE huespedes
          SET nombres = ${nombres}, apellidos = ${apellidos}, telefono = ${telefono},
              documento_tipo = ${d?.tipo ?? null}, documento_cifrado = ${d?.cifrado ?? null},
              documento_indice = ${d?.indice ?? null}, documento_llave = ${d?.llave ?? null},
              version = version + 1
        WHERE ${EN_EMPRESA} AND id = ${huespedId}`),
    asociar: (huespedId, companiaId) =>
      escribirUna(sql`UPDATE huespedes SET compania_id = ${companiaId}, version = version + 1
        WHERE ${EN_EMPRESA} AND id = ${huespedId}`),
    registrar: (evento) => registrarEventos(tx, [evento]),
  };
}
