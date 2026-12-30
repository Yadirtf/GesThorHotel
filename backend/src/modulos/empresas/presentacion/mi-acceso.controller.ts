import { Controller, Get, Header, Inject } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { ApiErroresComunes } from '../../../compartido/presentacion/contrato/errores-comunes.decorador';
import {
  PermitidoConPin,
  SoloSesion,
  PermitidoASoporte,
} from '../../../compartido/presentacion/seguridad/autorizacion.decorador';
import {
  type SesionDePeticion,
  SesionActual,
} from '../../../compartido/presentacion/seguridad/con-sesion.decorador';
import { ConsultarMiAcceso } from '../aplicacion/consultar-mi-acceso';
import { esquemaMiAcceso, type RespuestaMiAcceso } from './esquemas-equipo';

/** A qué sedes entra quien pide y qué puede hacer en cada una (ADR-0013). */
@ApiTags('equipo')
@ApiErroresComunes()
@Controller({ path: 'mi-acceso', version: '1' })
export class MiAccesoController {
  constructor(@Inject(ConsultarMiAcceso) private readonly consultar: ConsultarMiAcceso) {}

  @SoloSesion()
  @PermitidoConPin()
  @PermitidoASoporte()
  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({
    description: 'Sedes, roles, permisos y módulos',
    standardSchema: esquemaMiAcceso,
  })
  async miAcceso(@SesionActual() sesion: SesionDePeticion): Promise<RespuestaMiAcceso> {
    const acceso = await this.consultar.ejecutar(sesion);
    return {
      miembroId: acceso.miembroId,
      esDueno: acceso.esDueno,
      sedes: acceso.sedes.map((s) => ({
        ...s,
        permisos: [...s.permisos],
        modulos: [...s.modulos],
      })),
    };
  }
}
