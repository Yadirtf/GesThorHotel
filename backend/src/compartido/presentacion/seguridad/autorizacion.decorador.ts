import {
  applyDecorators,
  createParamDecorator,
  type ExecutionContext,
  SetMetadata,
  UseInterceptors,
} from '@nestjs/common';
import { ApiConflictResponse, ApiForbiddenResponse, ApiHeader } from '@nestjs/swagger';
import type { AccesoDePeticion } from '../../dominio/acceso';
import type { Permiso } from '../../dominio/permisos';
import { esquemaErrorApi } from '../contrato/esquema-error-api';
import { ConSesion } from './con-sesion.decorador';
import { SinGuardarParaSoporte } from './sin-guardar-para-soporte';

/**
 * Política de autorización de cada ruta con sesión (ADR-0013): o pide un permiso en la sede activa
 * (@Requiere) o solo necesita la sesión (@SoloSesion). Una ruta con sesión que no declara ninguna responde
 * 403, y una prueba recorre las rutas para que no quede ninguna sin declarar.
 */
export const RUTA_PERMISO = Symbol('RutaPermiso');
export const RUTA_SOLO_SESION = Symbol('RutaSoloSesion');
export const RUTA_CON_PIN = Symbol('RutaConPin');
export const RUTA_A_SOPORTE = Symbol('RutaASoporte');

/** Sede en la que se actúa. Sin ella sirve solo si la persona tiene una sede. */
export const CABECERA_SEDE = 'x-gesthor-sede';

export function Requiere(permiso: Permiso): MethodDecorator & ClassDecorator {
  return applyDecorators(
    ConSesion(),
    SetMetadata(RUTA_PERMISO, permiso),
    ApiHeader({ name: CABECERA_SEDE, required: false, description: 'Sede en la que se actúa' }),
    ApiForbiddenResponse({
      description: 'Su rol en esa sede no lo permite',
      standardSchema: esquemaErrorApi,
    }),
    ApiConflictResponse({
      description: 'Tiene varias sedes: debe elegir una',
      standardSchema: esquemaErrorApi,
    }),
  );
}

/** Ruta que solo necesita la sesión, sin sede ni permiso (p. ej. quién soy y a qué sedes entro). */
export function SoloSesion(): MethodDecorator & ClassDecorator {
  return applyDecorators(ConSesion(), SetMetadata(RUTA_SOLO_SESION, true));
}

/**
 * También vale con una sesión abierta con PIN (#66). Sin esto, la ruta pide entrar con contraseña: 403
 * cuenta.requiere_contrasena. Cada uso se revisa: 6 cifras solo bastan para lo que recepción consulta a diario.
 */
export function PermitidoConPin(): MethodDecorator {
  return SetMetadata(RUTA_CON_PIN, true);
}

/**
 * También la puede leer quien entró a dar soporte (#118, ADR-0044). Sin esto, 403 soporte.no_permitido. Solo en GET que no
 * muestren a un huésped, correos, celulares ni documentos: una prueba fija la lista exacta.
 */
export function PermitidoASoporte(): MethodDecorator {
  return applyDecorators(SetMetadata(RUTA_A_SOPORTE, true), UseInterceptors(SinGuardarParaSoporte));
}

/** El acceso resuelto por la guarda, en una ruta marcada con @Requiere(). */
export const AccesoActual = createParamDecorator(
  (_dato: unknown, contexto: ExecutionContext): AccesoDePeticion => {
    const acceso = contexto.switchToHttp().getRequest<{ acceso?: AccesoDePeticion }>().acceso;
    if (!acceso) throw new Error('AccesoActual en una ruta sin @Requiere()');
    return acceso;
  },
);
