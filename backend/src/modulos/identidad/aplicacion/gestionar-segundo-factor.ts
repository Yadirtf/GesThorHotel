import { type Resultado, exito, fallo } from '@gesthor/dominio';
import { formatearCodigoRecuperacion } from '../dominio/segundo-factor';
import { type ErrorGestion, erroresGestion } from './errores-gestion';
import type {
  ContextoCuenta,
  EstadoSegundoFactor,
  ResultadoRestablecer,
} from './puertos/gestion-segundo-factor';
import {
  type Credenciales,
  type DependenciasGestion,
  fallarReautenticacion,
  reautenticar,
} from './reautenticar';

const ERRORES_RESTABLECER: Readonly<
  Record<Exclude<ResultadoRestablecer, 'ok' | 'reautenticacion'>, () => ErrorGestion>
> = {
  'sin-permiso': erroresGestion.sinPermiso,
  'no-encontrado': erroresGestion.noEncontrado,
  'a-si-mismo': erroresGestion.aSiMismo,
  compartida: erroresGestion.cuentaCompartida,
  'sin-verificacion': erroresGestion.objetivoSinVerificacion,
};

/**
 * Ver la verificación propia, generar códigos de recuperación nuevos y que un dueño la restablezca a alguien
 * de su hotel (#176). Lo que cambia algo pide contraseña y código otra vez.
 */
export class GestionarSegundoFactor {
  constructor(private readonly d: DependenciasGestion) {}

  estado(ctx: ContextoCuenta): Promise<EstadoSegundoFactor | null> {
    return this.d.gestion.estado(ctx);
  }

  /** Diez códigos nuevos, formateados: la persona los ve esta única vez. Los anteriores dejan de servir. */
  async regenerarCodigos(
    ctx: ContextoCuenta,
    credenciales: Credenciales,
  ): Promise<Resultado<readonly string[], ErrorGestion>> {
    const prueba = await reautenticar(this.d, ctx, credenciales);
    if (!prueba.ok) return prueba;
    const codigos = this.d.secretos.codigosRecuperacion();
    const hecho = await this.d.gestion.regenerarCodigos(ctx, prueba.valor, codigos);
    if (!hecho) return fallarReautenticacion(this.d, ctx);
    return exito(codigos.map(formatearCodigoRecuperacion));
  }

  /** Un dueño restablece la verificación de un miembro: la conectará de nuevo al entrar. */
  async restablecer(
    ctx: ContextoCuenta,
    miembroId: string,
    credenciales: Credenciales,
  ): Promise<Resultado<void, ErrorGestion>> {
    const prueba = await reautenticar(this.d, ctx, credenciales);
    if (!prueba.ok) return prueba;
    const r = await this.d.gestion.restablecer(ctx, miembroId, prueba.valor);
    if (r === 'ok') return exito(undefined);
    if (r === 'reautenticacion') return fallarReautenticacion(this.d, ctx);
    return fallo(ERRORES_RESTABLECER[r]());
  }
}
