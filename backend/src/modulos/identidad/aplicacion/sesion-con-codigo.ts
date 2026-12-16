import { type Resultado, exito, fallo } from '@gesthor/dominio';
import { type ErrorSesion, erroresSesion } from './errores-sesion';
import type { SesionIniciada } from './iniciar-sesion';
import type { FirmadorTokens } from './puertos/firmador';
import type { SesionConCodigo } from './puertos/segundo-factor';

/** Firma el token de una sesión abierta con código (amr 'otp'); sin sesión, la cuenta perdió el acceso. */
export async function firmarSesionConCodigo(
  firmador: FirmadorTokens,
  cuentaId: string,
  sesion: SesionConCodigo,
  refresh: string,
): Promise<Resultado<SesionIniciada, ErrorSesion>> {
  if (sesion.sesionId === null) return fallo(erroresSesion.sinAcceso());
  const acceso = await firmador.firmar({
    cuentaId,
    empresaId: sesion.empresaId,
    sesionId: sesion.sesionId,
    metodo: 'otp',
  });
  return exito({ acceso, refresh });
}
