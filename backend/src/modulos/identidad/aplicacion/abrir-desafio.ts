import { type Resultado, exito, fallo } from '@gesthor/dominio';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { base32 } from '../dominio/base32';
import { uriInscripcion } from '../dominio/segundo-factor';
import { type ErrorSesion, erroresSesion } from './errores-sesion';
import type { FirmadorTokens } from './puertos/firmador';
import type { GeneradorSecretos } from './puertos/secretos';
import type { RepositorioSegundoFactor } from './puertos/segundo-factor';
import type { CalculadoraTotp, CifradorSecretos } from './puertos/totp';

/** Lo que comparten los casos de uso del segundo factor (#62). */
export interface DependenciasSegundoFactor {
  readonly segundoFactor: RepositorioSegundoFactor;
  readonly totp: CalculadoraTotp;
  /** null sin CLAVE_CIFRADO_IDENTIDAD en producción: entonces responden 503. */
  readonly cifrador: CifradorSecretos | null;
  readonly secretos: GeneradorSecretos;
  readonly firmador: FirmadorTokens | null;
  readonly reloj: Reloj;
}

/** La contraseña sirvió, pero falta el código: el desafío va a la app, que pide el siguiente paso. */
export type PasoSegundoFactor =
  | { readonly tipo: 'segundo-factor'; readonly desafio: string; readonly venceEn: Date }
  | {
      readonly tipo: 'inscribir-segundo-factor';
      readonly desafio: string;
      readonly venceEn: Date;
      /** Secreto en base32 para escribirlo a mano si el QR no se puede escanear. */
      readonly secreto: string;
      /** otpauth:// que la app convierte en QR. */
      readonly uri: string;
    };

/**
 * Tras la contraseña de quien debe dar el código (#62): deja el desafío. Si aún no conectó su app, el
 * secreto nuevo viaja cifrado en el desafío y la persona lo ve una sola vez, en esta respuesta.
 */
export class AbrirDesafio {
  constructor(private readonly d: DependenciasSegundoFactor) {}

  async ejecutar(datos: {
    readonly cuentaId: string;
    readonly empresaId: string | null;
    /** Cómo se llama la cuenta en la app del teléfono: el correo o usuario con que entró. */
    readonly etiqueta: string;
  }): Promise<Resultado<PasoSegundoFactor, ErrorSesion>> {
    const { cifrador } = this.d;
    if (cifrador === null) return fallo(erroresSesion.noConfigurada());
    const secreto = this.d.totp.secretoNuevo();
    const desafio = this.d.secretos.refresh();
    const creado = await this.d.segundoFactor.crearDesafio({
      cuentaId: datos.cuentaId,
      empresaId: datos.empresaId,
      desafio,
      secretoNuevo: cifrador.cifrar(secreto, datos.cuentaId),
    });
    if (!creado.ok) {
      return fallo(
        creado.error === 'elegir-empresa'
          ? erroresSesion.elegirEmpresa()
          : erroresSesion.sinAcceso(),
      );
    }
    const { tipo, venceEn } = creado.valor;
    if (tipo === 'verificar') return exito({ tipo: 'segundo-factor', desafio, venceEn });
    const enTexto = base32(secreto);
    return exito({
      tipo: 'inscribir-segundo-factor',
      desafio,
      venceEn,
      secreto: enTexto,
      uri: uriInscripcion(enTexto, datos.etiqueta),
    });
  }
}
