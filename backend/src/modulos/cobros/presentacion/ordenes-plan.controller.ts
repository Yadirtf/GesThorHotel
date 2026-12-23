import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConflictResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { contextoDe } from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { AccesoDePeticion } from '../../../compartido/dominio/acceso';
import { cuerpoOpenApi } from '../../../compartido/presentacion/contrato/cuerpo-openapi';
import { ApiErroresComunes } from '../../../compartido/presentacion/contrato/errores-comunes.decorador';
import { esquemaErrorApi } from '../../../compartido/presentacion/contrato/esquema-error-api';
import {
  AccesoActual,
  Requiere,
} from '../../../compartido/presentacion/seguridad/autorizacion.decorador';
import {
  type SesionDePeticion,
  SesionActual,
} from '../../../compartido/presentacion/seguridad/con-sesion.decorador';
import {
  HORA,
  LimitePorCuenta,
  MINUTO,
} from '../../../compartido/presentacion/seguridad/limite-por-cuenta';
import { CuerpoValidado } from '../../../compartido/presentacion/validacion/cuerpo-validado';
import { AbrirPago } from '../aplicacion/abrir-pago';
import { ConfirmarPago } from '../aplicacion/confirmar-pago';
import { CrearOrden } from '../aplicacion/crear-orden';
import { REPOSITORIO_ORDENES, type RepositorioOrdenes } from '../aplicacion/puertos/ordenes';
import { PASARELA, type Pasarela } from '../aplicacion/puertos/pasarela';
import { errorCobro } from '../dominio/errores-cobro';
import { valorDe } from './errores-cobro-http';
import {
  aOrden,
  aEnlace,
  type CuerpoConfirmarPago,
  type CuerpoCrearOrden,
  esquemaConfirmarPago,
  esquemaCrearOrden,
  esquemaOrden,
  esquemaOrdenId,
  esquemaEnlacePago,
  type RespuestaOrden,
  type RespuestaEnlacePago,
} from './esquemas-ordenes';

const error = (description: string) => ({ description, standardSchema: esquemaErrorApi });
const OrdenId = () => Param('ordenId', new CuerpoValidado(esquemaOrdenId));
const ORDEN_ID = { name: 'ordenId', type: String, format: 'uuid' };

/** El dueño contrata su plan y lo paga (#75, ADR-0021). */
@ApiTags('cobros')
@ApiErroresComunes()
@Requiere('suscripcion.pagar')
@Controller({ path: 'ordenes-plan', version: '1' })
export class OrdenesPlanController {
  constructor(
    @Inject(CrearOrden) private readonly crearOrden: CrearOrden,
    @Inject(AbrirPago) private readonly abrirPago: AbrirPago,
    @Inject(ConfirmarPago) private readonly confirmarPago: ConfirmarPago,
    @Inject(REPOSITORIO_ORDENES) private readonly ordenes: RepositorioOrdenes,
    @Inject(PASARELA) private readonly pasarela: Pasarela | null,
  ) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta({ nombre: 'orden-crear', topes: [[30, HORA]] })
  @ApiBody({ schema: cuerpoOpenApi(esquemaCrearOrden) })
  @ApiOkResponse({
    description: 'La orden con su precio. El mismo pedido repetido devuelve la misma',
    standardSchema: esquemaOrden,
  })
  @ApiBadRequestResponse(error('El plan no se puede contratar así: dice por qué'))
  @ApiConflictResponse(
    error('Cambiaron los precios o las sedes, el pago está cerrado o el id es de otra orden'),
  )
  async crear(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Body(new CuerpoValidado(esquemaCrearOrden)) cuerpo: CuerpoCrearOrden,
  ): Promise<RespuestaOrden> {
    return aOrden(
      valorDe(await this.crearOrden.ejecutar(contextoDe({ ...sesion, acceso }), cuerpo)),
      { modo: this.modo },
    );
  }

  @Get(':ordenId')
  @Header('Cache-Control', 'no-store')
  @ApiParam(ORDEN_ID)
  @ApiOkResponse({ description: 'Como está guardada', standardSchema: esquemaOrden })
  @ApiNotFoundResponse(error('No es una orden de esta empresa'))
  async ver(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @OrdenId() ordenId: string,
  ): Promise<RespuestaOrden> {
    const orden = await this.ordenes.leer(contextoDe({ ...sesion, acceso }), ordenId);
    return aOrden(
      valorDe(
        orden
          ? { ok: true, valor: orden }
          : { ok: false, error: errorCobro('orden.no_encontrada') },
      ),
      { modo: this.modo },
    );
  }

  @Post(':ordenId/pagos')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta({ nombre: 'orden-pagar', topes: [[60, HORA]] })
  @ApiParam(ORDEN_ID)
  @ApiOkResponse({
    description: 'A dónde ir a pagar. Vence a los 30 minutos',
    standardSchema: esquemaEnlacePago,
  })
  @ApiNotFoundResponse(error('No es una orden de esta empresa'))
  @ApiConflictResponse(
    error('Ya se pagó, hay otro plan activo o en proceso, o cambiaron los precios o las sedes'),
  )
  async pagar(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @OrdenId() ordenId: string,
  ): Promise<RespuestaEnlacePago> {
    return aEnlace(
      valorDe(await this.abrirPago.ejecutar(contextoDe({ ...sesion, acceso }), ordenId)),
    );
  }

  @Post(':ordenId/confirmacion')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  // La pantalla pregunta cada 3 segundos el primer minuto.
  @LimitePorCuenta({ nombre: 'orden-confirmar', topes: [[40, MINUTO]] })
  @ApiParam(ORDEN_ID)
  @ApiBody({ schema: cuerpoOpenApi(esquemaConfirmarPago) })
  @ApiOkResponse({
    description: 'La orden, después de preguntarle a la pasarela. Si no contesta, como estaba',
    standardSchema: esquemaOrden,
  })
  @ApiBadRequestResponse(error('La transacción no tiene la forma esperada'))
  @ApiNotFoundResponse(error('No es una orden de esta empresa'))
  @ApiConflictResponse(error('Esa transacción es de otra orden'))
  async confirmar(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @OrdenId() ordenId: string,
    @Body(new CuerpoValidado(esquemaConfirmarPago)) { transaccionId }: CuerpoConfirmarPago,
  ): Promise<RespuestaOrden> {
    const contexto = contextoDe({ ...sesion, acceso });
    const { orden, motivoRechazo } = valorDe(
      await this.confirmarPago.ejecutar(contexto, ordenId, transaccionId ?? null),
    );
    return aOrden(orden, { modo: this.modo, motivoRechazo });
  }

  private get modo() {
    return this.pasarela?.modo ?? null;
  }
}
