import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Put,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConflictResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import { cuerpoOpenApi } from '../../../compartido/presentacion/contrato/cuerpo-openapi';
import { ApiErroresComunes } from '../../../compartido/presentacion/contrato/errores-comunes.decorador';
import { esquemaErrorApi } from '../../../compartido/presentacion/contrato/esquema-error-api';
import {
  type SesionDePeticion,
  SesionActual,
} from '../../../compartido/presentacion/seguridad/con-sesion.decorador';
import {
  HORA,
  LimitePorCuenta,
  MINUTO,
} from '../../../compartido/presentacion/seguridad/limite-por-cuenta';
import { SoloOperador } from '../../../compartido/presentacion/seguridad/operador.decorador';
import { CuerpoValidado } from '../../../compartido/presentacion/validacion/cuerpo-validado';
import { ConsultarOferta } from '../aplicacion/consultar-oferta';
import { EditarOferta } from '../aplicacion/editar-oferta';
import { valorDe } from './errores-oferta-http';
import {
  aConsola,
  type CuerpoGuardarOferta,
  type CuerpoPublicarOferta,
  esquemaGuardarOferta,
  esquemaOfertaConsola,
  esquemaPublicacion,
  esquemaPublicarOferta,
  esquemaRevision,
  type RespuestaOfertaConsola,
} from './esquemas-oferta';

const error = (description: string) => ({ description, standardSchema: esquemaErrorApi });

/** Planes y precios que edita quien administra la plataforma (#219, ADR-0020). */
@ApiTags('consola')
@ApiErroresComunes()
@SoloOperador()
@Controller({ path: 'consola/oferta', version: '1' })
export class ConsolaOfertaController {
  constructor(
    @Inject(ConsultarOferta) private readonly oferta: ConsultarOferta,
    @Inject(EditarOferta) private readonly edicion: EditarOferta,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({
    description: 'El borrador y lo que está publicado',
    standardSchema: esquemaOfertaConsola,
  })
  async ver(): Promise<RespuestaOfertaConsola> {
    return aConsola(await this.oferta.paraEditar());
  }

  @Put('borrador')
  @LimitePorCuenta({ nombre: 'oferta-guardar', topes: [[60, MINUTO]] })
  @ApiBody({ schema: cuerpoOpenApi(esquemaGuardarOferta) })
  @ApiOkResponse({
    description: 'Guardado. Nadie lo ve hasta que se publique',
    standardSchema: esquemaRevision,
  })
  @ApiBadRequestResponse(error('Un plan o un precio no sirve: dice cuál'))
  @ApiConflictResponse(error('El borrador cambió en otra pestaña'))
  async guardar(
    @SesionActual() sesion: SesionDePeticion,
    @Body(new CuerpoValidado(esquemaGuardarOferta)) { revision, ...oferta }: CuerpoGuardarOferta,
  ): Promise<{ revision: number }> {
    return { revision: valorDe(await this.edicion.guardar(sesion, revision, oferta)) };
  }

  @Post('publicaciones')
  @HttpCode(HttpStatus.OK)
  // Cada publicación queda para siempre.
  @LimitePorCuenta({ nombre: 'oferta-publicar', topes: [[20, HORA]] })
  @ApiBody({ schema: cuerpoOpenApi(esquemaPublicarOferta) })
  @ApiOkResponse({
    description: 'Publicada (o la misma, si se repite). Ya no cambia',
    standardSchema: esquemaPublicacion,
  })
  @ApiBadRequestResponse(error('La revisión no es un número entero'))
  @ApiConflictResponse(error('El borrador cambió o todavía no se puede publicar'))
  async publicar(
    @SesionActual() sesion: SesionDePeticion,
    @Body(new CuerpoValidado(esquemaPublicarOferta)) { revision }: CuerpoPublicarOferta,
  ): Promise<{ numero: number }> {
    return { numero: valorDe(await this.edicion.publicar(sesion, revision)) };
  }
}
