import { type SQL, sql } from 'drizzle-orm';
import type {
  ContextoIdentidad,
  EjecutorIdentidad,
} from '../../../compartido/infraestructura/base-datos/ejecutor-identidad';
import type { ContextoCuenta } from '../aplicacion/puertos/gestion-segundo-factor';
import type {
  EntradaConPin,
  IntentoPin,
  MiPin,
  PersonasDelDispositivo,
  RepositorioPines,
  SesionConPin,
} from '../aplicacion/puertos/pines';
import { huella } from './huella';

const SIN_CONTEXTO = { cuentaId: null, empresaId: null } as const;

/** Con las funciones definer de 0024 y la conexión de sesiones. */
export class PinesPg implements RepositorioPines {
  constructor(private readonly sesion: EjecutorIdentidad) {}

  async personas(dispositivo: string): Promise<PersonasDelDispositivo | null> {
    const filas = await this.filas<{
      dispositivo: string;
      sede: string;
      miembro: string | null;
      nombre: string | null;
    }>(
      SIN_CONTEXTO,
      sql`SELECT dispositivo, sede, miembro, nombre
            FROM plataforma.personas_del_dispositivo(${huella(dispositivo)})`,
    );
    const [primera] = filas;
    if (!primera) return null;
    return {
      dispositivo: primera.dispositivo,
      sede: primera.sede,
      personas: filas.flatMap(({ miembro, nombre }) =>
        miembro === null || nombre === null ? [] : [{ miembroId: miembro, nombre }],
      ),
    };
  }

  async contarIntento(dispositivo: string, miembroId: string): Promise<IntentoPin> {
    const [fila] = await this.filas<{
      estado: IntentoPin['estado'];
      hash: string | null;
      hasta: Date | string | null;
    }>(
      SIN_CONTEXTO,
      sql`SELECT estado, hash, hasta
            FROM plataforma.contar_intento_pin(${huella(dispositivo)}, ${miembroId}::uuid)`,
    );
    if (!fila) throw new Error('contar_intento_pin no respondió');
    if (fila.estado === 'admitido') return { estado: 'admitido', hash: fila.hash };
    if (fila.estado !== 'dispositivo-bloqueado') return { estado: fila.estado };
    if (fila.hasta === null) throw new Error('contar_intento_pin no dijo hasta cuándo');
    return { estado: 'dispositivo-bloqueado', hasta: new Date(fila.hasta) };
  }

  async registrarFallo(dispositivo: string, miembroId: string): Promise<boolean> {
    const [fila] = await this.filas<{ bloqueado: boolean }>(
      SIN_CONTEXTO,
      sql`SELECT plataforma.registrar_fallo_pin(${huella(dispositivo)}, ${miembroId}::uuid) AS bloqueado`,
    );
    return fila?.bloqueado === true;
  }

  async abrir(e: EntradaConPin): Promise<SesionConPin | null> {
    const anterior = e.refreshAnterior === null ? null : huella(e.refreshAnterior);
    const [fila] = await this.filas<{ sid: string; cuenta: string; empresa: string }>(
      SIN_CONTEXTO,
      sql`SELECT sid, cuenta, empresa FROM plataforma.abrir_sesion_pin(${huella(e.dispositivo)},
            ${e.miembroId}::uuid, ${e.hashPin}, ${huella(e.refresh)}, ${anterior}::bytea, ${e.ip},
            ${e.agente})`,
    );
    return fila ? { sesionId: fila.sid, cuentaId: fila.cuenta, empresaId: fila.empresa } : null;
  }

  async mio(ctx: ContextoCuenta): Promise<MiPin | null> {
    const [fila] = await this.filas<{
      activo: boolean;
      disponible: boolean;
      hash_contrasena: string;
    }>(ctx, sql`SELECT activo, disponible, hash_contrasena FROM plataforma.mi_pin()`);
    if (!fila) return null;
    const { activo, disponible, hash_contrasena: hashContrasena } = fila;
    return { activo, disponible, hashContrasena };
  }

  async guardar(
    ctx: ContextoCuenta,
    hash: string | null,
    hashContrasena: string | null,
  ): Promise<boolean> {
    const [fila] = await this.filas<{ hecho: boolean }>(
      ctx,
      sql`SELECT plataforma.guardar_mi_pin(${hash}::text, ${hashContrasena}::text) AS hecho`,
    );
    return fila?.hecho === true;
  }

  private filas<T extends Record<string, unknown>>(
    { cuentaId, empresaId }: ContextoIdentidad,
    consulta: SQL,
  ): Promise<T[]> {
    return this.sesion.ejecutar(
      { cuentaId, empresaId },
      async (tx) => (await tx.execute<T>(consulta)).rows as T[],
    );
  }
}
