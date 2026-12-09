import { applyDecorators } from '@nestjs/common';
import { ApiInternalServerErrorResponse, ApiTooManyRequestsResponse } from '@nestjs/swagger';
import { z } from 'zod';

/** Cuerpo de todo error HTTP (lo arma FiltroErrores): nunca trae trazas ni SQL. */
export const esquemaErrorApi = z
  .object({
    estado: z.int().min(400).max(599),
    mensaje: z.string(),
  })
  .meta({ id: 'ErrorApi' });

/** Errores que puede dar cualquier ruta: límite de peticiones y falla interna. */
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
