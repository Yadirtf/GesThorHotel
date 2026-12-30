import { type SQL, sql } from 'drizzle-orm';
import type { EjecutorIdentidad } from '../../../compartido/infraestructura/base-datos/ejecutor-identidad';
import type {
  ContextoCuenta,
  EstadoSegundoFactor,
  IntentoReautenticacion,
  PruebaReautenticacion,
  RepositorioGestionSegundoFactor,
  ResultadoRestablecer,
} from '../aplicacion/puertos/gestion-segundo-factor';
import type { SecretoCifrado } from '../aplicacion/puertos/totp';
import { huella } from './huella';
import { huellaCodigo } from './segundo-factor-pg';

const fecha = (valor: Date | string | null): Date | null =>
  valor === null ? null : new Date(valor);

const bytea = (datos: Uint8Array): Buffer => Buffer.from(datos);

/** Los argumentos de la prueba de reautenticación, en el orden de las funciones de 0013. */
export const argumentosPrueba = (ctx: ContextoCuenta, p: PruebaReautenticacion): SQL =>
  sql`${p.hashContrasena}, ${bytea(p.secreto.cifrado)}, ${p.paso}::bigint,
      ${p.codigo === null ? null : huellaCodigo(ctx.cuentaId, p.codigo)}::bytea`;

/**
 * Gestionar la verificación (#176) con las funciones definer de 0013 y la conexión de sesiones. El contexto
 * del token (cuenta y empresa) va en app.usuario_id y app.empresa_id: ninguna función recibe quién actúa.
 */
export class GestionSegundoFactorPg implements RepositorioGestionSegundoFactor {
  constructor(private readonly sesion: EjecutorIdentidad) {}

  async estado(ctx: ContextoCuenta): Promise<EstadoSegundoFactor | null> {
    const fila = await this.fila<{
      activa: boolean;
      activado_en: Date | string | null;
      codigos_restantes: number;
      exigida: boolean;
    }>(
      ctx,
      sql`SELECT activa, activado_en, codigos_restantes, exigida FROM plataforma.mi_segundo_factor()`,
    );
    if (!fila) return null;
    return {
      activa: fila.activa,
      activadaEn: fecha(fila.activado_en),
      codigosRestantes: Number(fila.codigos_restantes),
      exigida: fila.exigida,
    };
  }

  async contarReautenticacion(ctx: ContextoCuenta): Promise<IntentoReautenticacion | null> {
    const fila = await this.fila<{
      secreto_cifrado: Buffer;
      llave: string;
      ultimo_paso: string;
      bloqueado_hasta: Date | string | null;
      hash: string;
    }>(
      ctx,
      sql`SELECT secreto_cifrado, llave, ultimo_paso, bloqueado_hasta, hash
            FROM plataforma.contar_reautenticacion()`,
    );
    if (!fila) return null;
    return {
      secreto: { cifrado: fila.secreto_cifrado, llave: fila.llave },
      ultimoPaso: Number(fila.ultimo_paso),
      bloqueadoHasta: fecha(fila.bloqueado_hasta),
      hashContrasena: fila.hash,
    };
  }

  async registrarFalloReautenticacion(ctx: ContextoCuenta): Promise<Date | null> {
    const fila = await this.fila<{ hasta: Date | string | null }>(
      ctx,
      sql`SELECT plataforma.registrar_fallo_reautenticacion() AS hasta`,
    );
    return fecha(fila?.hasta ?? null);
  }

  async regenerarCodigos(
    ctx: ContextoCuenta,
    prueba: PruebaReautenticacion,
    codigos: readonly string[],
  ): Promise<boolean> {
    const hashes = codigos.map((c) => sql`${huellaCodigo(ctx.cuentaId, c)}`);
    const fila = await this.fila<{ hecho: boolean }>(
      ctx,
      sql`SELECT plataforma.regenerar_codigos(${argumentosPrueba(ctx, prueba)},
            ARRAY[${sql.join(hashes, sql`, `)}]::bytea[]) AS hecho`,
    );
    return fila?.hecho === true;
  }

  async iniciarCambio(
    ctx: ContextoCuenta,
    prueba: PruebaReautenticacion,
    desafio: string,
    nuevo: SecretoCifrado,
  ): Promise<Date | null> {
    const fila = await this.fila<{ vence: Date | string | null }>(
      ctx,
      sql`SELECT plataforma.iniciar_cambio_celular(${argumentosPrueba(ctx, prueba)},
            ${huella(desafio)}, ${bytea(nuevo.cifrado)}, ${nuevo.llave}) AS vence`,
    );
    return fecha(fila?.vence ?? null);
  }

  async contarIntentoCambio(ctx: ContextoCuenta, desafio: string): Promise<SecretoCifrado | null> {
    const fila = await this.fila<{ secreto_cifrado: Buffer; llave: string }>(
      ctx,
      sql`SELECT secreto_cifrado, llave FROM plataforma.contar_intento_reinscripcion(${huella(desafio)})`,
    );
    return fila ? { cifrado: fila.secreto_cifrado, llave: fila.llave } : null;
  }

  async confirmarCambio(
    ctx: ContextoCuenta,
    desafio: string,
    nuevo: SecretoCifrado,
    paso: number,
  ): Promise<boolean> {
    const fila = await this.fila<{ hecho: boolean }>(
      ctx,
      sql`SELECT plataforma.confirmar_cambio_celular(${huella(desafio)}, ${bytea(nuevo.cifrado)},
            ${paso}::bigint, ${ctx.sesionId}::uuid) AS hecho`,
    );
    return fila?.hecho === true;
  }

  async restablecer(
    ctx: ContextoCuenta,
    miembroId: string,
    prueba: PruebaReautenticacion,
  ): Promise<ResultadoRestablecer> {
    const fila = await this.fila<{ resultado: ResultadoRestablecer }>(
      ctx,
      sql`SELECT plataforma.restablecer_segundo_factor(${miembroId}::uuid,
            ${argumentosPrueba(ctx, prueba)}) AS resultado`,
    );
    if (!fila) throw new Error('restablecer_segundo_factor no respondió');
    return fila.resultado;
  }

  private fila<T extends Record<string, unknown>>(
    ctx: ContextoCuenta,
    consulta: SQL,
  ): Promise<T | undefined> {
    return this.sesion.ejecutar(
      { cuentaId: ctx.cuentaId, empresaId: ctx.empresaId },
      async (tx) => (await tx.execute<T>(consulta)).rows[0] as T | undefined,
    );
  }
}
