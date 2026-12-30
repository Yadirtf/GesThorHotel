import { fallo } from '@gesthor/dominio';
import { Controller, Get, Header, Inject, Param, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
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
import { idDeRuta } from '../../../compartido/presentacion/seguridad/solicitud';
import { SoloOperador } from '../../../compartido/presentacion/seguridad/operador.decorador';
import { CuerpoValidado } from '../../../compartido/presentacion/validacion/cuerpo-validado';
import { ListarClientes } from '../aplicacion/listar-clientes';
import { VerFicha } from '../aplicacion/ver-ficha';
import { errorConsola } from '../dominio/errores-consola';
import { valorDe } from './errores-consola-http';
import {
  aClientes,
  aFicha,
  type ConsultaClientes,
  esquemaClientes,
  esquemaConsultaClientes,
  esquemaFicha,
  type RespuestaClientes,
  type RespuestaFicha,
} from './esquemas-clientes';

const noExiste = (): never => valorDe<never>(fallo(errorConsola('consola.hotel_inexistente')));

/** Los hoteles que usan GesThorHotel, solo para quien administra la plataforma (#112). */
@ApiTags('consola')
@ApiErroresComunes()
@SoloOperador()
@Controller({ path: 'consola/hoteles', version: '1' })
export class ClientesController {
  constructor(
    @Inject(ListarClientes) private readonly listar: ListarClientes,
    @Inject(VerFicha) private readonly ficha: VerFicha,
  ) {}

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

  @Get(':hotelId')
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta({
    nombre: 'consola-ficha',
    topes: [
      [60, MINUTO],
      [300, HORA],
    ],
  })
  @ApiOkResponse({
    description: 'El hotel con su NIT, su plan y lo que tiene o tuvo cada sede activa',
    standardSchema: esquemaFicha,
  })
  @ApiNotFoundResponse({ description: 'Ese hotel no existe', standardSchema: esquemaErrorApi })
  async ver(
    @SesionActual() sesion: SesionDePeticion,
    @Param('hotelId') hotelId: string,
  ): Promise<RespuestaFicha> {
    const id = idDeRuta(hotelId, noExiste);
    return aFicha(valorDe(await this.ficha.ejecutar(sesion, id)));
  }
}
