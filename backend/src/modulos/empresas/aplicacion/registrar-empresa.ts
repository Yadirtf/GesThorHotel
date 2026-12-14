import type { Resultado } from '@gesthor/dominio';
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
}

export type ErrorRegistro = ErrorSolicitud | ErrorDueno | ErrorGuardarRegistro;

/**
 * Registra una empresa con su primera sede y su dueño (#58, ADR-0012). No abre sesión: eso es #59.
 * Valida todo antes de calcular el hash, que es lo costoso.
 */
export class RegistrarEmpresa {
  constructor(
    private readonly prepararCuenta: PreparadorCuenta,
    private readonly repositorio: RepositorioRegistro,
  ) {}

  async ejecutar(solicitud: SolicitudRegistro): Promise<Resultado<IdsRegistro, ErrorRegistro>> {
    const empresa = validarEmpresaYSede(solicitud.empresa);
    if (!empresa.ok) return empresa;
    const cuenta = await this.prepararCuenta.ejecutar(solicitud.dueno);
    if (!cuenta.ok) return cuenta;
    return this.repositorio.guardar(empresa.valor, cuenta.valor);
  }
}
