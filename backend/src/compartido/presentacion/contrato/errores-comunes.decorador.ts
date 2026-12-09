import { applyDecorators } from '@nestjs/common';
import { ApiInternalServerErrorResponse, ApiTooManyRequestsResponse } from '@nestjs/swagger';
import { esquemaErrorApi } from './esquema-error-api';

/** Errores que puede dar cualquier ruta: límite de peticiones y falla interna. Va en la clase. */
export const ApiErroresComunes = (): MethodDecorator & ClassDecorator =>
  applyDecorators(
    ApiTooManyRequestsResponse({
      description: 'Demasiadas peticiones',
      standardSchema: esquemaErrorApi,
    }),
    ApiInternalServerErrorResponse({
      description: 'Error interno',
      standardSchema: esquemaErrorApi,
    }),
  );
