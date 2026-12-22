import { describe, expectTypeOf, it } from 'vitest';
import type { z } from 'zod';

import type {
  EsquemaDelContrato,
  OpcionesGetDe,
  RespuestaGetDe,
  RutaGetDe,
} from './tipos-contrato';

/** Contrato inventado con la misma forma que genera openapi-typescript. */
interface Contrato {
  '/salud': {
    parameters: { query?: never; path?: never };
    get: {
      parameters: { query?: never; path?: never };
      responses: { 200: { content: { 'application/json': { estado: 'ok' } } } };
    };
    post?: never;
  };
  '/reservas/{id}': {
    parameters: { query?: never; path?: never };
    get: {
      parameters: { query?: { detalle?: boolean }; path: { id: string } };
      responses: {
        200: { content: { 'application/json': { id: string; total: string } } };
        404: { content: { 'application/json': { estado: number; mensaje: string } } };
      };
    };
  };
  '/reservas': {
    parameters: { query?: never; path?: never };
    get?: never;
    post: { parameters: { query?: never; path?: never }; responses: object };
  };
}

// Las aserciones las revisa tsc (typecheck y build).
describe('Tipos del cliente por contrato', () => {
  it('solo ofrece las rutas que aceptan GET', () => {
    expectTypeOf<RutaGetDe<Contrato>>().toEqualTypeOf<'/salud' | '/reservas/{id}'>();
  });

  it('da el cuerpo de cada estado y never para uno que no existe', () => {
    expectTypeOf<RespuestaGetDe<Contrato, '/reservas/{id}'>>().toEqualTypeOf<{
      id: string;
      total: string;
    }>();
    expectTypeOf<RespuestaGetDe<Contrato, '/reservas/{id}', 404>>().toEqualTypeOf<{
      estado: number;
      mensaje: string;
    }>();
    expectTypeOf<RespuestaGetDe<Contrato, '/salud', 404>>().toBeNever();
  });

  it('exige los parámetros de ruta y los prohíbe donde no hay', () => {
    expectTypeOf<OpcionesGetDe<Contrato, '/salud'>>().toEqualTypeOf<
      [opciones?: { readonly conCookie?: boolean }]
    >();
    expectTypeOf<OpcionesGetDe<Contrato, '/reservas/{id}'>>().toEqualTypeOf<
      [
        opciones: {
          readonly conCookie?: boolean;
        } & {
          readonly parametros: { id: string };
          readonly consulta?: { detalle?: boolean };
        },
      ]
    >();
  });

  it('acepta solo esquemas con exactamente el tipo del contrato', () => {
    type Exacto = z.ZodObject<{ estado: z.ZodLiteral<'ok'> }>;
    type Incompleto = z.ZodObject<Record<string, never>>;
    expectTypeOf<EsquemaDelContrato<Exacto, { estado: 'ok' }>>().toEqualTypeOf<unknown>();
    expectTypeOf<EsquemaDelContrato<Incompleto, { estado: 'ok' }>>().not.toEqualTypeOf<unknown>();
  });
});
