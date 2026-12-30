import { Body, Controller, Header, HttpCode, HttpStatus, Inject, Post } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConflictResponse,
  ApiNotFoundResponse,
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
import { CortesiasDeHotel } from '../aplicacion/cortesias-de-hotel';
import { valorDe } from './errores-consola-http';
import {
  aHotel,
  aRetiro,
  type CuerpoBuscarHotel,
  type CuerpoDarCortesia,
  type CuerpoRetirarCortesia,
  esquemaBuscarHotel,
  esquemaDarCortesia,
  esquemaHotel,
  esquemaRetirarCortesia,
  type RespuestaHotel,
} from './esquemas-cortesias';

const error = (description: string) => ({ description, standardSchema: esquemaErrorApi });

/** Pruebas y regalos de módulos, solo para quien administra la plataforma (#74, ADR-0011). */
@ApiTags('consola')
@ApiErroresComunes()
@SoloOperador()
@Controller({ path: 'consola', version: '1' })
export class CortesiasController {
  constructor(@Inject(CortesiasDeHotel) private readonly cortesias: CortesiasDeHotel) {}

  // POST: el NIT de una persona natural es su cédula y no va en la dirección ni en los registros.
  @Post('hoteles/consultas')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta({ nombre: 'consola-hotel', topes: [[30, MINUTO]] })
  @ApiBody({ schema: cuerpoOpenApi(esquemaBuscarHotel) })
  @ApiOkResponse({
    description: 'El hotel, sus sedes activas y sus módulos',
    standardSchema: esquemaHotel,
  })
  @ApiBadRequestResponse(error('El NIT no es válido'))
  @ApiNotFoundResponse(error('Ningún hotel se ha registrado con ese NIT'))
  async consultar(
    @SesionActual() sesion: SesionDePeticion,
    @Body(new CuerpoValidado(esquemaBuscarHotel)) { nit }: CuerpoBuscarHotel,
  ): Promise<RespuestaHotel> {
    return aHotel(valorDe(await this.cortesias.consultar(sesion, nit)));
  }

  @Post('cortesias')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta({ nombre: 'consola-cortesia', topes: [[20, HORA]] })
  @ApiBody({ schema: cuerpoOpenApi(esquemaDarCortesia) })
  @ApiOkResponse({
    description: 'Dado (o ya estaba, si se repite la solicitud). El hotel como quedó',
    standardSchema: esquemaHotel,
  })
  @ApiBadRequestResponse(error('Un dato no sirve: dice cuál'))
  @ApiNotFoundResponse(error('El hotel o la sede no existen'))
  @ApiConflictResponse(error('Ese módulo no se le puede dar a esa sede: dice por qué'))
  async otorgar(
    @SesionActual() sesion: SesionDePeticion,
    @Body(new CuerpoValidado(esquemaDarCortesia))
    { hotelId, sedeId, ...cortesia }: CuerpoDarCortesia,
  ): Promise<RespuestaHotel> {
    return aHotel(valorDe(await this.cortesias.otorgar(sesion, { hotelId, sedeId }, cortesia)));
  }

  @Post('cortesias/retiros')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta({ nombre: 'consola-retiro', topes: [[20, HORA]] })
  @ApiBody({ schema: cuerpoOpenApi(esquemaRetirarCortesia) })
  @ApiOkResponse({
    description: 'Retirado (o ya lo estaba). El hotel como quedó',
    standardSchema: esquemaHotel,
  })
  @ApiBadRequestResponse(error('Un dato no sirve: dice cuál'))
  @ApiNotFoundResponse(error('El hotel o la sede no existen'))
  @ApiConflictResponse(
    error('Está pagado, otro módulo lo necesita o cambió entretanto: dice cuál de las tres'),
  )
  async retirar(
    @SesionActual() sesion: SesionDePeticion,
    @Body(new CuerpoValidado(esquemaRetirarCortesia)) cuerpo: CuerpoRetirarCortesia,
  ): Promise<RespuestaHotel> {
    return aHotel(valorDe(await this.cortesias.retirar(sesion, cuerpo, aRetiro(cuerpo))));
  }
}
