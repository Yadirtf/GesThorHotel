import { Controller, Get, Header, Inject } from '@nestjs/common';
import { ApiNotFoundResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { ApiErroresComunes } from '../../../compartido/presentacion/contrato/errores-comunes.decorador';
import { esquemaErrorApi } from '../../../compartido/presentacion/contrato/esquema-error-api';
import { Publica } from '../../../compartido/presentacion/seguridad/con-sesion.decorador';
import { ConsultarOferta } from '../aplicacion/consultar-oferta';
import { valorDe } from './errores-oferta-http';
import { aOferta, esquemaOferta, type RespuestaOferta } from './esquemas-oferta';

/** Los planes que se venden (#219): los ve cualquiera, sin cuenta. */
@ApiTags('oferta')
@ApiErroresComunes()
@Controller({ path: 'oferta', version: '1' })
export class OfertaController {
  constructor(@Inject(ConsultarOferta) private readonly oferta: ConsultarOferta) {}

  @Get()
  @Publica()
  // Un precio nuevo tarda a lo sumo un minuto en verse.
  @Header('Cache-Control', 'public, max-age=60')
  @ApiOkResponse({ description: 'La última oferta publicada', standardSchema: esquemaOferta })
  @ApiNotFoundResponse({
    description: 'Todavía no se ha publicado',
    standardSchema: esquemaErrorApi,
  })
  async vigente(): Promise<RespuestaOferta> {
    return aOferta(valorDe(await this.oferta.vigente()));
  }
}
