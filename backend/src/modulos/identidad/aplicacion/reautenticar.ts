import { type Resultado, exito, fallo } from '@gesthor/dominio';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { leerCodigoApp, leerCodigoRecuperacion } from '../dominio/segundo-factor';
import { pasoDelCodigo } from './comprobar-codigo';
import { type ErrorGestion, erroresGestion } from './errores-gestion';
import type {
  ContextoCuenta,
  PruebaReautenticacion,
  RepositorioGestionSegundoFactor,
} from './puertos/gestion-segundo-factor';
import type { Hasheador } from './puertos/hasheador';
import type { GeneradorSecretos } from './puertos/secretos';
import type { CalculadoraTotp, CifradorSecretos } from './puertos/totp';
import { segundosHasta } from './verificar-credencial';
import type { CodigoDado } from './verificar-segundo-factor';

/** Lo que comparten los casos de gestionar la verificación (#176). */
export interface DependenciasGestion {
  readonly gestion: RepositorioGestionSegundoFactor;
  readonly totp: CalculadoraTotp;
  /** null sin CLAVE_CIFRADO_IDENTIDAD: entonces responden 503. */
  readonly cifrador: CifradorSecretos | null;
  readonly hasheador: Hasheador;
  readonly secretos: GeneradorSecretos;
  readonly reloj: Reloj;
}

/** Contraseña y código (de la app o de recuperación) de quien tiene la sesión. */
export interface Credenciales {
  readonly contrasena: string;
  readonly codigo: CodigoDado;
}

/**
 * Confirma que quien tiene la sesión es la persona (#176) antes de algo que debilita o cambia su verificación:
 * una sesión robada no basta. El intento se cuenta primero en el freno de la cuenta (el mismo de entrar), así
 * que probar contraseñas o códigos desde una sesión robada se frena igual. Devuelve la prueba que la base
 * vuelve a confirmar bajo bloqueo en la misma operación.
 */
export async function reautenticar(
  d: DependenciasGestion,
  ctx: ContextoCuenta,
  credenciales: Credenciales,
): Promise<Resultado<PruebaReautenticacion, ErrorGestion>> {
  if (d.cifrador === null) return fallo(erroresGestion.noConfigurada());
  const intento = await d.gestion.contarReautenticacion(ctx);
  if (intento === null) return fallo(erroresGestion.sinVerificacion());
  const ahora = d.reloj.ahora();
  if (intento.bloqueadoHasta && intento.bloqueadoHasta > ahora) {
    return fallo(erroresGestion.bloqueada(segundosHasta(intento.bloqueadoHasta, ahora)));
  }
  const contrasenaValida = await d.hasheador.verificar(
    intento.hashContrasena,
    credenciales.contrasena,
  );
  const base = { hashContrasena: intento.hashContrasena, secreto: intento.secreto };
  const prueba: PruebaReautenticacion | null = !contrasenaValida
    ? null
    : credenciales.codigo.tipo === 'recuperacion'
      ? conRecuperacion(base, credenciales.codigo.codigo)
      : conApp(d, ctx, intento, credenciales.codigo.codigo, ahora);
  if (prueba === null) return fallarReautenticacion(d, ctx);
  return exito(prueba);
}

function conRecuperacion(
  base: Pick<PruebaReautenticacion, 'hashContrasena' | 'secreto'>,
  texto: string,
): PruebaReautenticacion | null {
  const codigo = leerCodigoRecuperacion(texto);
  return codigo === null ? null : { ...base, paso: null, codigo };
}

function conApp(
  d: DependenciasGestion,
  ctx: ContextoCuenta,
  intento: {
    secreto: PruebaReautenticacion['secreto'];
    ultimoPaso: number;
    hashContrasena: string;
  },
  texto: string,
  ahora: Date,
): PruebaReautenticacion | null {
  const secreto = d.cifrador?.descifrar(intento.secreto, ctx.cuentaId) ?? null;
  const codigo = leerCodigoApp(texto);
  if (secreto === null || codigo === null) return null;
  const paso = pasoDelCodigo(d.totp, secreto, codigo, ahora, intento.ultimoPaso);
  if (paso === null) return null;
  return { hashContrasena: intento.hashContrasena, secreto: intento.secreto, paso, codigo: null };
}

/** El intento ya se contó; si con él se cerró el freno, lo dice ya. */
export async function fallarReautenticacion(
  d: DependenciasGestion,
  ctx: ContextoCuenta,
): Promise<Resultado<never, ErrorGestion>> {
  const hasta = await d.gestion.registrarFalloReautenticacion(ctx);
  const ahora = d.reloj.ahora();
  if (hasta && hasta > ahora) return fallo(erroresGestion.bloqueada(segundosHasta(hasta, ahora)));
  return fallo(erroresGestion.reautenticacionInvalida());
}
