import { sql } from 'drizzle-orm';
import type { ConexionBaseDatos } from '../../../src/compartido/infraestructura/base-datos/conexion-base-datos';
import type { EjecutorPlataforma } from '../../../src/compartido/infraestructura/base-datos/ejecutor-plataforma';
import type { TipoEvento } from '../../../src/compartido/dominio/tipos-evento';
import { ejecutarEnEmpresa } from '../../../src/compartido/infraestructura/base-datos/ejecutar-en-empresa';
import { registrarEventos } from '../../../src/compartido/infraestructura/eventos/registrar-eventos';
import { contexto, IDS } from '../rls/conexion-como-app';

/** El ejecutor de plataforma tal como lo arma base-datos.module, sobre una conexión de prueba. */
export const ejecutorSobre = (conexion: ConexionBaseDatos): EjecutorPlataforma => ({
  ejecutar: (trabajo) => conexion.db.transaction(trabajo),
});

export const evento = (tipo = 'reservas.creada', carga: unknown = { reservaId: 'r1' }) => ({
  // Tipos inventados: la outbox los acepta y así ninguna prueba depende de un evento de verdad.
  tipo: tipo as TipoEvento,
  carga,
  ocurridoEn: new Date('2026-12-09T10:00:00.000Z'),
});

/** Registra eventos como lo hará un repositorio: con gesthor_app y dentro de ejecutarEnEmpresa. */
export const registrarComoEmpresa = (
  app: ConexionBaseDatos,
  empresaId: string,
  cuantos = 1,
  tipo = 'reservas.creada',
) =>
  ejecutarEnEmpresa(
    app,
    contexto(empresaId, empresaId === IDS.empresaA ? IDS.sedeA1 : IDS.sedeB1),
    (tx) =>
      registrarEventos(
        tx,
        Array.from({ length: cuantos }, (_, i) => evento(tipo, { n: i })),
      ),
  );

/** Cada prueba arranca con la outbox vacía (lo hace el superusuario: los roles no pueden borrar). */
export const vaciarOutbox = (admin: ConexionBaseDatos) =>
  admin.db.execute(
    sql`TRUNCATE plataforma.intentos_evento, plataforma.entregas, plataforma.outbox`,
  );

export interface FilaOutbox {
  id: string;
  empresa_id: string;
  sede_id: string;
  usuario_id: string;
  version: number;
  carga: unknown;
  publicado_en: Date | null;
  intentos_publicacion: number;
  ultimo_error: string | null;
  espera_s: number;
}

export async function leerOutbox(admin: ConexionBaseDatos): Promise<FilaOutbox[]> {
  const { rows } = await admin.pool.query<FilaOutbox>(`
    SELECT id, empresa_id, sede_id, usuario_id, version, carga, publicado_en, intentos_publicacion, ultimo_error,
           round(extract(epoch FROM siguiente_intento_en - now()))::int AS espera_s
      FROM plataforma.outbox ORDER BY registrado_en, id`);
  return rows;
}

/** Hace vencer la espera de los eventos pospuestos, como si hubiera pasado el tiempo. */
export const adelantarReloj = (admin: ConexionBaseDatos) =>
  admin.pool.query(
    `UPDATE plataforma.outbox SET siguiente_intento_en = now() - interval '1 second'`,
  );

export interface FilaEntrega {
  evento_id: string;
  manejador: string;
  procesada: boolean;
  abandonada: boolean;
}

export async function leerEntregas(admin: ConexionBaseDatos): Promise<FilaEntrega[]> {
  const { rows } = await admin.pool.query<FilaEntrega>(`
    SELECT evento_id, manejador, procesada_en IS NOT NULL AS procesada, abandonada_en IS NOT NULL AS abandonada
      FROM plataforma.entregas ORDER BY encolada_en, evento_id, manejador`);
  return rows;
}

export async function leerIntentos(admin: ConexionBaseDatos) {
  const { rows } = await admin.pool.query<{
    manejador: string;
    intento: number;
    resultado: string;
    error: string | null;
  }>(
    `SELECT manejador, intento, resultado, error FROM plataforma.intentos_evento ORDER BY registrado_en, intento`,
  );
  return rows;
}
