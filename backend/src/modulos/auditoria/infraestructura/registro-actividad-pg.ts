import { sql } from 'drizzle-orm';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import type { Dispositivo } from '../../../compartido/dominio/dispositivo';
import type { EjecutorEmpresa } from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import type { ConsultaHechos, RegistroActividad } from '../aplicacion/puertos/registro-actividad';
import { TIPOS_DE_SOPORTE } from '../dominio/describir-soporte';
import type { Hecho } from '../dominio/movimiento';

type Fila = {
  id: string;
  ocurrido_en: string | Date;
  tipo: string;
  carga: unknown;
  usuario_id: string;
  sede_id: string | null;
  dispositivo: Dispositivo | null;
};

/** El registro en PostgreSQL, con gesthor_app y RLS por empresa. Recorre el índice por fecha o por usuario. */
export class RegistroActividadPg implements RegistroActividad {
  constructor(private readonly ejecutor: EjecutorEmpresa) {}

  leer(
    contexto: ContextoEmpresa,
    { periodo, usuarioId, tipos, despuesDe, cuantos }: ConsultaHechos,
  ): Promise<readonly Hecho[]> {
    // Al filtrar por alguien, lo que hizo como soporte no sale: diría qué persona de GesThorHotel entró (#118).
    const deUsuario = usuarioId
      ? sql`AND usuario_id = ${usuarioId} AND tipo NOT IN ${TIPOS_DE_SOPORTE}`
      : sql``;
    const deTipos = tipos ? sql`AND tipo IN ${tipos}` : sql``;
    const siguiente = despuesDe
      ? sql`AND (ocurrido_en, id) < (${despuesDe.ocurridoEn.toISOString()}::timestamptz, ${despuesDe.id}::uuid)`
      : sql``;
    return this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, async (tx) => {
      const { rows } = await tx.execute<Fila>(sql`
        SELECT id, ocurrido_en, tipo, carga, usuario_id, sede_id, dispositivo
          FROM auditoria
         WHERE empresa_id = public.app_empresa_id()
           AND ocurrido_en >= ${periodo.inicio.toISOString()}::timestamptz
           AND ocurrido_en < ${periodo.fin.toISOString()}::timestamptz
           ${deUsuario} ${deTipos} ${siguiente}
         ORDER BY ocurrido_en DESC, id DESC LIMIT ${cuantos}`);
      return rows.map((f) => ({
        id: f.id,
        ocurridoEn: new Date(f.ocurrido_en),
        tipo: f.tipo,
        carga: f.carga,
        usuarioId: f.usuario_id,
        sedeId: f.sede_id,
        dispositivo: f.dispositivo,
      }));
    });
  }
}
