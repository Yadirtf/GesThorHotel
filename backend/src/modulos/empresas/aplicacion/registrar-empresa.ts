import { type ErrorDominio, type Resultado, errorDominio, fallo } from '@gesthor/dominio';
import type { VerificadorHumano } from '../../../compartido/aplicacion/puertos/verificador-humano';
import {
  type DatosEmpresaYSede,
  type ErrorSolicitud,
  validarEmpresaYSede,
} from '../dominio/solicitud-registro';
import type { DatosDueno, ErrorDueno, PreparadorCuenta } from './puertos/preparador-cuenta';
import type {
  ErrorGuardarRegistro,
  IdsRegistro,
  RepositorioRegistro,
} from './puertos/repositorio-registro';

export interface SolicitudRegistro {
  readonly empresa: DatosEmpresaYSede;
  readonly dueno: DatosDueno;
  /** Token de Turnstile y la IP de quien lo resolvió (#153). */
  readonly verificacion: { readonly token: string | null; readonly ip: string };
}

export type ErrorVerificacion = ErrorDominio<'registro.verificacion_fallida'>;
export type ErrorRegistro = ErrorSolicitud | ErrorVerificacion | ErrorDueno | ErrorGuardarRegistro;

/**
 * Registra una empresa con su primera sede y su dueño (#58, ADR-0012). No abre sesión: eso es #59.
 * Valida los datos y que quien llama es una persona (Turnstile, #153) antes de calcular el hash, que es lo
 * costoso. El reto va después de los datos de la empresa para no gastar el token en un NIT mal escrito.
 */
export class RegistrarEmpresa {
  constructor(
    private readonly prepararCuenta: PreparadorCuenta,
    private readonly repositorio: RepositorioRegistro,
    /** null solo sin Turnstile, que en producción es obligatorio (#170): entonces rechaza todo. */
    private readonly verificador: VerificadorHumano | null,
  ) {}

  async ejecutar(solicitud: SolicitudRegistro): Promise<Resultado<IdsRegistro, ErrorRegistro>> {
    const empresa = validarEmpresaYSede(solicitud.empresa);
    if (!empresa.ok) return empresa;
    const { token, ip } = solicitud.verificacion;
    if (!this.verificador || !(await this.verificador.verificar(token, ip, 'registro'))) {
      return fallo(
        errorDominio(
          'registro.verificacion_fallida',
          'No pudimos confirmar que no eres un robot. Resuelve la verificación otra vez',
        ),
      );
    }
    const cuenta = await this.prepararCuenta.ejecutar(solicitud.dueno);
    if (!cuenta.ok) return cuenta;
    return this.repositorio.guardar(empresa.valor, cuenta.valor);
  }
}
