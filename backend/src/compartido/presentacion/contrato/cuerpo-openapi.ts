import type { ApiBody } from '@nestjs/swagger';
import { z } from 'zod';

type EsquemaCuerpo = Extract<Parameters<typeof ApiBody>[0], { schema: unknown }>['schema'];

/**
 * Esquema OpenAPI de un cuerpo de petición a partir del mismo zod que lo valida, así no divergen. ApiBody no
 * acepta standardSchema; el esquema del cuerpo va en línea y sin `.meta({ id })` (un id crearía una
 * referencia que el contrato no resuelve).
 */
export function cuerpoOpenApi(esquema: z.ZodType): EsquemaCuerpo {
  const json = z.toJSONSchema(esquema, { target: 'openapi-3.0', io: 'input' });
  delete json.$schema;
  return json as EsquemaCuerpo;
}
