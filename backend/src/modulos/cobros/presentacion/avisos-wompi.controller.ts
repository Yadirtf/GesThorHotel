import {
  Body,
  Controller,
  Header,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  ServiceUnavailableException,
} from '@nestjs/common';
import { z } from 'zod';
import { Publica } from '../../../compartido/presentacion/seguridad/con-sesion.decorador';
import { SoloBorde } from '../../../compartido/presentacion/seguridad/solo-borde.decorador';
import { CuerpoValidado } from '../../../compartido/presentacion/validacion/cuerpo-validado';
import { AtenderAviso, type ResultadoAviso } from '../aplicacion/atender-aviso';

const esquemaAviso = z.strictObject({ transaccionId: z.string().regex(/^[\w-]{1,64}$/) });

/**
 * Por aquí el Worker `wompi-eventos` avisa que una transacción cambió (#76). Solo él, con su firma (ADR-0010), y solo
 * con el id: nada de lo que diga el evento se da por cierto.
 */
@Publica()
@Controller({ path: 'borde/wompi', version: '1' })
export class AvisosWompiController {
  constructor(@Inject(AtenderAviso) private readonly atender: AtenderAviso) {}

  /** 200: no hay que insistir. 503: Wompi no contestó y el Worker vuelve a intentarlo. */
  @SoloBorde('wompi-eventos')
  @Post('transacciones')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  async transaccion(
    @Body(new CuerpoValidado(esquemaAviso)) { transaccionId }: z.output<typeof esquemaAviso>,
  ): Promise<{ resultado: Exclude<ResultadoAviso, 'sin-respuesta'> }> {
    const resultado = await this.atender.ejecutar(transaccionId);
    if (resultado === 'sin-respuesta') throw new ServiceUnavailableException();
    return { resultado };
  }
}
