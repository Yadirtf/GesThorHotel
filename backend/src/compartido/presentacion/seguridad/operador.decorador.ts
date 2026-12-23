import {
  applyDecorators,
  type CanActivate,
  type ExecutionContext,
  HttpStatus,
  Inject,
  Injectable,
  SetMetadata,
  UseGuards,
} from '@nestjs/common';
import { ApiForbiddenResponse } from '@nestjs/swagger';
import {
  VERIFICADOR_OPERADOR,
  type VerificadorOperador,
} from '../../aplicacion/puertos/verificador-operador';
import { esquemaErrorApi } from '../contrato/esquema-error-api';
import { ExcepcionPublica } from '../filtros/excepcion-publica';
import { SoloSesion } from './autorizacion.decorador';
import type { SesionDePeticion } from './con-sesion.decorador';

export const RUTA_OPERADOR = Symbol('RutaOperador');

/** Corre después de las guardas globales, con la sesión ya puesta. */
@Injectable()
export class OperadorGuard implements CanActivate {
  constructor(@Inject(VERIFICADOR_OPERADOR) private readonly operadores: VerificadorOperador) {}

  async canActivate(contexto: ExecutionContext): Promise<boolean> {
    const { sesion } = contexto.switchToHttp().getRequest<{ sesion?: SesionDePeticion }>();
    if (sesion && (await this.operadores.esOperador(sesion))) return true;
    throw new ExcepcionPublica(
      HttpStatus.FORBIDDEN,
      'Esto es solo para quien administra GesThorHotel',
      { codigo: 'consola.solo_operador' },
    );
  }
}

/** Ruta de la consola de la plataforma (ADR-0020): ningún rol de un hotel alcanza, ni el de dueño. */
export const SoloOperador = () =>
  applyDecorators(
    SoloSesion(),
    SetMetadata(RUTA_OPERADOR, true),
    UseGuards(OperadorGuard),
    ApiForbiddenResponse({
      description: 'No administra la plataforma',
      standardSchema: esquemaErrorApi,
    }),
  );
