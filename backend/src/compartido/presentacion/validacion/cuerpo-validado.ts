import { HttpStatus, type PipeTransform } from '@nestjs/common';
import type { z } from 'zod';
import { ExcepcionPublica } from '../filtros/excepcion-publica';

export const CODIGO_SOLICITUD_INVALIDA = 'solicitud.invalida';

/** zod pone en este mensaje los nombres de las claves que mandó el cliente: se reemplaza por uno fijo. */
const CAMPO_NO_PERMITIDO = 'Hay datos que no esperábamos';

/**
 * Valida el cuerpo con un esquema zod. Si falla, responde 400 con un mensaje por campo (el primero de
 * cada uno), tomado del esquema: nunca copia lo que mandó el cliente.
 */
export class CuerpoValidado<E extends z.ZodType> implements PipeTransform<unknown, z.output<E>> {
  constructor(private readonly esquema: E) {}

  transform(valor: unknown): z.output<E> {
    const resultado = this.esquema.safeParse(valor);
    if (resultado.success) return resultado.data;
    const campos: Record<string, string> = {};
    for (const problema of resultado.error.issues) {
      const ruta = problema.path.map(String).join('.') || 'cuerpo';
      campos[ruta] ??=
        problema.code === 'unrecognized_keys' ? CAMPO_NO_PERMITIDO : problema.message;
    }
    throw new ExcepcionPublica(HttpStatus.BAD_REQUEST, 'Revisa los datos marcados', {
      codigo: CODIGO_SOLICITUD_INVALIDA,
      campos,
    });
  }
}
