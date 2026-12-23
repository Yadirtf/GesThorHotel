import { type Resultado, exito, fallo } from '@gesthor/dominio';
import { sql } from 'drizzle-orm';
import type { EjecutorIdentidad } from '../../../compartido/infraestructura/base-datos/ejecutor-identidad';
import type {
  DesafioCreado,
  IntentoDesafio,
  RepositorioSegundoFactor,
  SesionConCodigo,
  SesionPorCodigo,
  TipoDesafio,
} from '../aplicacion/puertos/segundo-factor';
import type { SecretoCifrado } from '../aplicacion/puertos/totp';
import { atarSesion } from './atar-sesion';
import { huella } from './huella';
import { esRechazoDe } from '../../../compartido/infraestructura/base-datos/rechazo';

const SIN_CONTEXTO = { cuentaId: null, empresaId: null } as const;
// Códigos de las funciones de la migración 0012.
const ELEGIR_EMPRESA = 'GT001';
const YA_ACTIVO = 'GT004';

type FilaIntento = {
  cuenta: string;
  secreto_cifrado: Buffer;
  llave: string;
  ultimo_paso: string | null;
  bloqueado_hasta: Date | string | null;
};
type FilaSesion = { sid: string | null; empresa: string; restantes?: number };

/** Huella de un código de recuperación: atada a la cuenta, así dos cuentas nunca comparten una. */
export const huellaCodigo = (cuentaId: string, codigo: string): Buffer =>
  huella(`${cuentaId}:${codigo}`);

const codigoDe = (causa: unknown): unknown => (causa as { cause?: { code?: unknown } }).cause?.code;
const fecha = (valor: Date | string | null): Date | null =>
  valor === null ? null : new Date(valor);

/** Todo por funciones definer de gesthor_identidad con la conexión de sesiones (gesthor_sesion). */
export class SegundoFactorPg implements RepositorioSegundoFactor {
  constructor(private readonly sesion: EjecutorIdentidad) {}

  async crearDesafio(datos: {
    cuentaId: string;
    empresaId: string | null;
    desafio: string;
    secretoNuevo: SecretoCifrado;
  }): Promise<Resultado<DesafioCreado, 'sin-acceso' | 'elegir-empresa'>> {
    try {
      const fila = await this.sesion.ejecutar(
        { cuentaId: datos.cuentaId, empresaId: null },
        async (tx) => {
          const { rows } = await tx.execute<{
            tipo: TipoDesafio;
            empresa: string;
            vence_en: string;
          }>(
            sql`SELECT tipo, empresa, vence_en FROM plataforma.crear_desafio(${datos.cuentaId}::uuid,
              ${datos.empresaId}::uuid, ${huella(datos.desafio)},
              ${Buffer.from(datos.secretoNuevo.cifrado)}, ${datos.secretoNuevo.llave})`,
          );
          return rows[0];
        },
      );
      if (!fila) throw new Error('crear_desafio no devolvió el desafío');
      return exito({ tipo: fila.tipo, empresaId: fila.empresa, venceEn: new Date(fila.vence_en) });
    } catch (causa) {
      if (codigoDe(causa) === ELEGIR_EMPRESA) return fallo('elegir-empresa');
      if (esRechazoDe('crear_desafio', causa)) return fallo('sin-acceso');
      throw causa;
    }
  }

  async contarIntento(desafio: string, tipo: TipoDesafio): Promise<IntentoDesafio | null> {
    const fila = await this.fila<FilaIntento>(
      sql`SELECT cuenta, secreto_cifrado, llave, ultimo_paso, bloqueado_hasta
            FROM plataforma.contar_intento_desafio(${huella(desafio)}, ${tipo})`,
    );
    if (!fila) return null;
    return {
      cuentaId: fila.cuenta,
      secreto: { cifrado: fila.secreto_cifrado, llave: fila.llave },
      ultimoPaso: fila.ultimo_paso === null ? null : Number(fila.ultimo_paso),
      bloqueadoHasta: fecha(fila.bloqueado_hasta),
    };
  }

  async registrarFallo(desafio: string): Promise<Date | null> {
    const fila = await this.fila<{ hasta: Date | string | null }>(
      sql`SELECT plataforma.registrar_fallo_codigo(${huella(desafio)}) AS hasta`,
    );
    return fecha(fila?.hasta ?? null);
  }

  async consumir(
    datos: SesionPorCodigo & { secreto: SecretoCifrado; paso: number },
  ): Promise<SesionConCodigo | null> {
    const fila = await this.abrir(
      datos.dispositivo,
      sql`SELECT sid, empresa FROM plataforma.consumir_desafio(${huella(datos.desafio)},
        ${Buffer.from(datos.secreto.cifrado)}, ${datos.paso}::bigint, ${huella(datos.refresh)},
        ${datos.ip}, ${datos.agente})`,
    );
    return fila ? { sesionId: fila.sid, empresaId: fila.empresa } : null;
  }

  async usarCodigoRecuperacion(
    datos: SesionPorCodigo & { cuentaId: string; codigo: string },
  ): Promise<(SesionConCodigo & { restantes: number }) | null> {
    const fila = await this.abrir(
      datos.dispositivo,
      sql`SELECT sid, empresa, restantes FROM plataforma.usar_codigo_recuperacion(
        ${huella(datos.desafio)}, ${huellaCodigo(datos.cuentaId, datos.codigo)},
        ${huella(datos.refresh)}, ${datos.ip}, ${datos.agente})`,
    );
    if (!fila) return null;
    return { sesionId: fila.sid, empresaId: fila.empresa, restantes: Number(fila.restantes) };
  }

  async activar(
    datos: SesionPorCodigo & {
      cuentaId: string;
      secreto: SecretoCifrado;
      paso: number;
      codigos: readonly string[];
    },
  ): Promise<SesionConCodigo | 'ya-activo' | null> {
    const hashes = datos.codigos.map((codigo) => huellaCodigo(datos.cuentaId, codigo));
    try {
      const fila = await this.abrir(
        datos.dispositivo,
        sql`SELECT sid, empresa FROM plataforma.activar_segundo_factor(${huella(datos.desafio)},
          ${Buffer.from(datos.secreto.cifrado)}, ${datos.paso}::bigint,
          ARRAY[${sql.join(
            hashes.map((h) => sql`${h}`),
            sql`, `,
          )}]::bytea[],
          ${huella(datos.refresh)}, ${datos.ip}, ${datos.agente})`,
      );
      return fila ? { sesionId: fila.sid, empresaId: fila.empresa } : null;
    } catch (causa) {
      if (codigoDe(causa) === YA_ACTIVO) return 'ya-activo';
      throw causa;
    }
  }

  /** La sesión que abre la función, atada en la misma transacción al dispositivo compartido si lo hay. */
  private abrir(
    dispositivo: string | null,
    consulta: ReturnType<typeof sql>,
  ): Promise<FilaSesion | undefined> {
    return this.sesion.ejecutar(SIN_CONTEXTO, async (tx) => {
      const { rows } = await tx.execute<FilaSesion>(consulta);
      await atarSesion(tx, rows[0]?.sid ?? null, dispositivo);
      return rows[0];
    });
  }

  private fila<T extends Record<string, unknown>>(
    consulta: ReturnType<typeof sql>,
  ): Promise<T | undefined> {
    return this.sesion.ejecutar(SIN_CONTEXTO, async (tx) => {
      const { rows } = await tx.execute<T>(consulta);
      return rows[0] as T | undefined;
    });
  }
}
