import {
  applyDecorators,
  createParamDecorator,
  type ExecutionContext,
  SetMetadata,
} from '@nestjs/common';
import { ApiBearerAuth, ApiUnauthorizedResponse } from '@nestjs/swagger';
import { esquemaErrorApi } from '../contrato/esquema-error-api';

/** Metadato de las rutas que exigen sesión; lo lee la guarda de autenticación de identidad (ADR-0012). */
export const RUTA_CON_SESION = Symbol('RutaConSesion');

/** Quién hace la petición, ya autenticado: lo deja la guarda en la petición. */
export interface SesionDePeticion {
  readonly cuentaId: string;
  readonly empresaId: string;
  readonly sesionId: string;
  readonly metodo: 'pwd' | 'otp' | 'pin';
}

/** Ruta que exige un token de acceso vigente con su sesión viva. Sin él responde 401. */
export function ConSesion(): MethodDecorator & ClassDecorator {
  return applyDecorators(
    SetMetadata(RUTA_CON_SESION, true),
    ApiBearerAuth(),
    ApiUnauthorizedResponse({
      description: 'Sin sesión o sesión terminada',
      standardSchema: esquemaErrorApi,
    }),
  );
}

/** La sesión de la petición en un controlador marcado con @ConSesion(). */
export const SesionActual = createParamDecorator(
  (_dato: unknown, contexto: ExecutionContext): SesionDePeticion => {
    const sesion = contexto.switchToHttp().getRequest<{ sesion?: SesionDePeticion }>().sesion;
    if (!sesion) throw new Error('SesionActual en una ruta sin @ConSesion()');
    return sesion;
  },
);
