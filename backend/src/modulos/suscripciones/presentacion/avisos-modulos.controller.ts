import { Controller, Get, Header, Inject } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { contextoDe } from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { AccesoDePeticion } from '../../../compartido/dominio/acceso';
import { ApiErroresComunes } from '../../../compartido/presentacion/contrato/errores-comunes.decorador';
import {
  AccesoActual,
  Requiere,
} from '../../../compartido/presentacion/seguridad/autorizacion.decorador';
import {
  type SesionDePeticion,
  SesionActual,
} from '../../../compartido/presentacion/seguridad/con-sesion.decorador';
import { ConsultarCoberturas } from '../aplicacion/consultar-coberturas';

const esquemaAvisos = z.object({
  avisos: z.array(
    z.object({
      sedeId: z.uuid(),
      modulo: z.string(),
      origen: z.enum(['prueba', 'regalo']),
      tipo: z.enum(['por-vencer', 'vencido']),
      venceEn: z.iso.datetime(),
    }),
  ),
});

/** Lo que se le avisa al dueño del hotel sobre sus módulos de prueba o de regalo (#74). */
@ApiTags('suscripciones')
@ApiErroresComunes()
@Controller({ path: 'avisos-de-modulos', version: '1' })
export class AvisosModulosController {
  constructor(@Inject(ConsultarCoberturas) private readonly coberturas: ConsultarCoberturas) {}

  @Get()
  @Requiere('suscripcion.ver')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({
    description: 'Pruebas y regalos que terminan pronto o terminaron hace poco, en todas sus sedes',
    standardSchema: esquemaAvisos,
  })
  async ver(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
  ): Promise<z.output<typeof esquemaAvisos>> {
    const avisos = await this.coberturas.avisos(contextoDe({ ...sesion, acceso }));
    return {
      avisos: avisos.flatMap(({ sedeId, modulo, origen, tipo, venceEn }) =>
        origen === 'suscripcion'
          ? []
          : [{ sedeId, modulo, origen, tipo, venceEn: venceEn.toISOString() }],
      ),
    };
  }
}
