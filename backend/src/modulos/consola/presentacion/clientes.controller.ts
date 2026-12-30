import { Controller, Get, Header, Inject, Query } from '@nestjs/common';
import { ApiBadRequestResponse, ApiOkResponse, ApiQuery, ApiTags } from '@nestjs/swagger';
import { ApiErroresComunes } from '../../../compartido/presentacion/contrato/errores-comunes.decorador';
import { esquemaErrorApi } from '../../../compartido/presentacion/contrato/esquema-error-api';
import {
  type SesionDePeticion,
  SesionActual,
} from '../../../compartido/presentacion/seguridad/con-sesion.decorador';
import {
  LimitePorCuenta,
  MINUTO,
} from '../../../compartido/presentacion/seguridad/limite-por-cuenta';
import { SoloOperador } from '../../../compartido/presentacion/seguridad/operador.decorador';
import { CuerpoValidado } from '../../../compartido/presentacion/validacion/cuerpo-validado';
import { ListarClientes } from '../aplicacion/listar-clientes';
import { valorDe } from './errores-consola-http';
import {
  aClientes,
  type ConsultaClientes,
  esquemaClientes,
  esquemaConsultaClientes,
  type RespuestaClientes,
} from './esquemas-clientes';

/** Los hoteles que usan GesThorHotel, solo para quien administra la plataforma (#112). */
@ApiTags('consola')
@ApiErroresComunes()
@SoloOperador()
@Controller({ path: 'consola/hoteles', version: '1' })
export class ClientesController {
  constructor(@Inject(ListarClientes) private readonly listar: ListarClientes) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta({ nombre: 'consola-clientes', topes: [[30, MINUTO]] })
  @ApiQuery({
    name: 'cursor',
    type: String,
    format: 'uuid',
    required: false,
    description: 'El `siguiente` de la página anterior',
  })
  @ApiOkResponse({
    description: 'Una página de hoteles, el más nuevo primero, con su plan y sus módulos',
    standardSchema: esquemaClientes,
  })
  @ApiBadRequestResponse({
    description: 'Un parámetro no es válido',
    standardSchema: esquemaErrorApi,
  })
  async lista(
    @SesionActual() sesion: SesionDePeticion,
    @Query(new CuerpoValidado(esquemaConsultaClientes)) { cursor }: ConsultaClientes,
  ): Promise<RespuestaClientes> {
    return aClientes(valorDe(await this.listar.ejecutar(sesion, cursor ?? null)));
  }
}
