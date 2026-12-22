import { type SQL, sql } from 'drizzle-orm';
import type { EjecutorIdentidad } from '../../../compartido/infraestructura/base-datos/ejecutor-identidad';
import type {
  ContextoSede,
  DispositivoNuevo,
  RepositorioDispositivos,
  ResultadoInscribir,
} from '../aplicacion/puertos/dispositivos';
import type { DispositivoInscrito } from '../dominio/dispositivo-inscrito';
import { huella } from './huella';

const huellaDe = (token: string | null): Buffer | null => (token === null ? null : huella(token));

/** Con las funciones definer de 0023 y la conexión de sesiones; la cuenta y la empresa van en el contexto. */
export class DispositivosPg implements RepositorioDispositivos {
  constructor(private readonly sesion: EjecutorIdentidad) {}

  async inscribir(ctx: ContextoSede, nuevo: DispositivoNuevo): Promise<ResultadoInscribir> {
    const [fila] = await this.filas<{
      resultado: ResultadoInscribir['resultado'];
      id: string | null;
      vence_en: Date | string | null;
    }>(
      ctx,
      sql`SELECT resultado, id, vence_en FROM plataforma.inscribir_dispositivo(${ctx.sedeId}::uuid,
            ${nuevo.nombre}, ${huella(nuevo.token)}, ${huellaDe(nuevo.tokenAnterior)}::bytea,
            ${ctx.sesionId}::uuid)`,
    );
    if (!fila) throw new Error('inscribir_dispositivo no respondió');
    if (fila.resultado !== 'ok') return { resultado: fila.resultado };
    if (!fila.id || !fila.vence_en) throw new Error('inscribir_dispositivo no devolvió el id');
    return { resultado: 'ok', id: fila.id, venceEn: new Date(fila.vence_en) };
  }

  async deSede(
    ctx: ContextoSede,
    tokenActual: string | null,
  ): Promise<readonly DispositivoInscrito[]> {
    const filas = await this.filas<{
      id: string;
      nombre: string;
      creado_en: Date | string;
      vence_en: Date | string;
      es_este: boolean;
    }>(
      ctx,
      sql`SELECT id, nombre, creado_en, vence_en, es_este
            FROM plataforma.dispositivos_de_sede(${ctx.sedeId}::uuid, ${huellaDe(tokenActual)}::bytea)`,
    );
    return filas.map((f) => ({
      id: f.id,
      nombre: f.nombre,
      creadoEn: new Date(f.creado_en),
      venceEn: new Date(f.vence_en),
      esEste: f.es_este,
    }));
  }

  async revocar(ctx: ContextoSede, dispositivoId: string): Promise<boolean> {
    const [fila] = await this.filas<{ hecho: boolean }>(
      ctx,
      sql`SELECT plataforma.revocar_dispositivo(${ctx.sedeId}::uuid, ${dispositivoId}::uuid,
            ${ctx.sesionId}::uuid) AS hecho`,
    );
    return fila?.hecho === true;
  }

  private filas<T extends Record<string, unknown>>(ctx: ContextoSede, consulta: SQL): Promise<T[]> {
    return this.sesion.ejecutar(
      { cuentaId: ctx.cuentaId, empresaId: ctx.empresaId },
      async (tx) => (await tx.execute<T>(consulta)).rows as T[],
    );
  }
}
