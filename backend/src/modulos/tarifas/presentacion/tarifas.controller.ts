import { Body, Controller, Get, Header, Inject, Patch } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConflictResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { AccesoDePeticion } from '../../../compartido/dominio/acceso';
import { cuerpoOpenApi } from '../../../compartido/presentacion/contrato/cuerpo-openapi';
import { ApiErroresComunes } from '../../../compartido/presentacion/contrato/errores-comunes.decorador';
import {
  AccesoActual,
  Requiere,
  PermitidoASoporte,
} from '../../../compartido/presentacion/seguridad/autorizacion.decorador';
import {
  type SesionDePeticion,
  SesionActual,
} from '../../../compartido/presentacion/seguridad/con-sesion.decorador';
import { solicitante } from '../../../compartido/presentacion/seguridad/solicitud';
import { CuerpoValidado } from '../../../compartido/presentacion/validacion/cuerpo-validado';
import { CambiarTarifasBase } from '../aplicacion/cambiar-tarifas-base';
import { ConsultarTarifas } from '../aplicacion/consultar-tarifas';
import { respuestaError, valorDe } from './errores-tarifas-http';
import { aPlan } from './esquemas-planes';
import {
  aPrecios,
  aTemporada,
  type CuerpoCambiarBase,
  esquemaBase,
  esquemaCambiarBase,
  esquemaTarifas,
  type RespuestaBase,
  type RespuestaTarifas,
} from './esquemas-tarifas';

/** Lo que vale la noche en la sede activa (#71). Lo definen el dueño y el administrador de esa sede. */
@ApiTags('tarifas')
@ApiErroresComunes()
@Requiere('tarifas.gestionar')
@Controller({ path: 'tarifas', version: '1' })
export class TarifasController {
  constructor(
    @Inject(ConsultarTarifas) private readonly consultar: ConsultarTarifas,
    @Inject(CambiarTarifasBase) private readonly cambiar: CambiarTarifasBase,
  ) {}

  @PermitidoASoporte()
  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({
    description:
      'Precio base por tipo y temporadas en orden de fecha y planes activos. Un tipo que no está no tiene precio',
    standardSchema: esquemaTarifas,
  })
  async tarifas(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
  ): Promise<RespuestaTarifas> {
    const { hoy, base, temporadas, planes } = await this.consultar.ejecutar(
      solicitante(sesion, acceso),
    );
    return {
      hoy,
      base: aPrecios(base),
      temporadas: temporadas.map(aTemporada),
      planes: planes.map(aPlan),
    };
  }

  @Patch()
  @ApiBody({ schema: cuerpoOpenApi(esquemaCambiarBase) })
  @ApiOkResponse({
    description: 'Los precios base de toda la sede, como quedaron',
    standardSchema: esquemaBase,
  })
  @ApiBadRequestResponse(respuestaError('Precio o tipo inválidos'))
  @ApiConflictResponse(respuestaError('Cobra según las personas y la petición no lo dice'))
  async cambiarBase(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Body(new CuerpoValidado(esquemaCambiarBase)) cuerpo: CuerpoCambiarBase,
  ): Promise<RespuestaBase> {
    const base = valorDe(await this.cambiar.ejecutar(solicitante(sesion, acceso), cuerpo.precios));
    return { base: aPrecios(base) };
  }
}
