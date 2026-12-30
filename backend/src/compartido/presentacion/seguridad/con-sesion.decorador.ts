import {
  applyDecorators,
  createParamDecorator,
  type ExecutionContext,
  SetMetadata,
} from '@nestjs/common';
import { ApiBearerAuth, ApiUnauthorizedResponse } from '@nestjs/swagger';
import { esquemaErrorApi } from '../contrato/esquema-error-api';

/**
 * Política de cada ruta (ADR-0012): toda ruta exige sesión salvo las marcadas @Publica() o @SoloBorde(). Un
 * olvido da 401, nunca datos expuestos; una prueba recorre las rutas y exige que cada una declare su política.
 */
export const RUTA_CON_SESION = Symbol('RutaConSesion');
export const RUTA_PUBLICA = Symbol('RutaPublica');

/** Ruta que no exige sesión: salud, registro e iniciar, renovar y cerrar sesión. Cada uso se revisa. */
export function Publica(): MethodDecorator & ClassDecorator {
  return SetMetadata(RUTA_PUBLICA, true);
}

/** Quién hace la petición, ya autenticado: lo deja la guarda en la petición. */
export interface SesionDePeticion {
  readonly cuentaId: string;
  readonly empresaId: string;
  readonly sesionId: string;
  /** `soporte`: un operador mira el hotel `empresaId` sin ser de él, y `sesionId` es su acceso (ADR-0044). */
  readonly metodo: 'pwd' | 'otp' | 'pin' | 'soporte';
  /** Nombre del dispositivo compartido en el que está abierta (#203); null si no es compartido. */
  readonly dispositivo: string | null;
  /** La sede de ese dispositivo: una sesión de PIN solo vale en ella (#66). */
  readonly sedeDispositivo: string | null;
}

/** Ruta con sesión (lo es por defecto): lo declara y lo documenta en el contrato. Sin token, 401. */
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
