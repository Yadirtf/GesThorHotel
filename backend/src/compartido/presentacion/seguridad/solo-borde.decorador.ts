import { applyDecorators, SetMetadata, UseGuards } from '@nestjs/common';
import { ApiExcludeEndpoint } from '@nestjs/swagger';
import { SERVICIO_VALIDO } from '@gesthor/firma-borde';
import { EMISORES_BORDE, FirmaBordeGuard } from './firma-borde.guard';

/**
 * Ruta solo para los Workers de borde nombrados (ADR-0010): exige su firma y queda fuera del contrato
 * público. Ejemplo: `@SoloBorde('salud-borde')`. Una ruta que toque datos de negocio además recibe la
 * empresa en el cuerpo firmado y abre su transacción con el contexto de RLS, nunca con gesthor_worker.
 */
export function SoloBorde(...emisores: [string, ...string[]]): MethodDecorator {
  // `nucleo` es la API misma: ningún Worker puede llamarse así.
  const invalidos = emisores.filter((e) => !SERVICIO_VALIDO.test(e) || e === 'nucleo');
  if (invalidos.length > 0) throw new Error(`Emisores de borde inválidos: ${invalidos.join(', ')}`);
  return applyDecorators(
    SetMetadata(EMISORES_BORDE, emisores),
    UseGuards(FirmaBordeGuard),
    ApiExcludeEndpoint(),
  );
}
