import { Controller, Get, Header, Inject } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import type { AccesoDePeticion } from '../../../compartido/dominio/acceso';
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
import {
  LimitePorCuenta,
  MINUTO,
} from '../../../compartido/presentacion/seguridad/limite-por-cuenta';
import { solicitante } from '../../../compartido/presentacion/seguridad/solicitud';
import type { ReservasNombradas } from '../../reservas';
import { ConsultarSinGarantia } from '../aplicacion/consultar-sin-garantia';
import { esquemaSinGarantia, type RespuestaSinGarantia } from './esquemas-garantias';

type VistaReserva = Awaited<ReturnType<ReservasNombradas['leer']>>[number];

/** Las reservas por llegar que nadie ha asegurado con un pago (#94). Sin PIN: son los nombres de todo lo que viene. */
@ApiTags('folios')
@ApiErroresComunes()
@Requiere('folios.gestionar')
@Controller({ path: 'folios/sin-garantia', version: '1' })
export class GarantiasController {
  constructor(
    @Inject(ConsultarSinGarantia)
    private readonly consultar: ConsultarSinGarantia<VistaReserva>,
  ) {}

  @PermitidoASoporte()
  @Get()
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta({ nombre: 'folios-sin-garantia', topes: [[60, MINUTO]] })
  @ApiOkResponse({
    description:
      'En pie, entran hoy o después, sin pagos en su cuenta ni en su grupo, y sin una empresa a la que se le fía',
    standardSchema: esquemaSinGarantia,
  })
  async ver(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
  ): Promise<RespuestaSinGarantia> {
    const { reservas, hayMas } = await this.consultar.ejecutar(solicitante(sesion, acceso));
    return { reservas: reservas.map(aRespuesta), hayMas };
  }
}

const aRespuesta = (r: VistaReserva): RespuestaSinGarantia['reservas'][number] => ({
  reservaId: r.reservaId,
  numero: r.numero,
  entrada: r.entrada,
  salida: r.salida,
  huesped: r.huesped,
  grupo: r.grupo && {
    grupoId: r.grupo.grupoId,
    numero: r.grupo.numero,
    responsable: r.grupo.responsable,
  },
  total: r.total.aTexto(),
});
