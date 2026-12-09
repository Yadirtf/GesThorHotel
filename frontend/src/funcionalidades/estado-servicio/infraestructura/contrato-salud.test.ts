import type { RespuestaGet } from '@/compartido/infraestructura/http/contrato-api';
import { describe, expectTypeOf, it } from 'vitest';
import type { z } from 'zod';

import type { esquemaRespuestaSalud, RUTA_SALUD } from './esquema-respuesta-salud';

// Estas aserciones las revisa `tsc` (typecheck y build): si el contrato del backend cambia y el
// esquema zod no, el build se rompe antes de que la pantalla falle en producción.
describe('Contrato de GET /api/v1/salud', () => {
  it('el esquema zod produce exactamente el tipo del contrato (200 y 503)', () => {
    type Validado = z.output<typeof esquemaRespuestaSalud>;
    expectTypeOf<Validado>().toEqualTypeOf<RespuestaGet<typeof RUTA_SALUD>>();
    expectTypeOf<Validado>().toEqualTypeOf<RespuestaGet<typeof RUTA_SALUD, 503>>();
  });

  it('una ruta o un estado que el contrato no tiene no da un tipo usable', () => {
    expectTypeOf<RespuestaGet<typeof RUTA_SALUD, 418>>().toBeNever();
  });
});
