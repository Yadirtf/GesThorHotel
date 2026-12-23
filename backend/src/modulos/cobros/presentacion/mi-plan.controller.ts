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
import { ConsultarMiPlan } from '../aplicacion/consultar-mi-plan';

const esquemaMiPlan = z
  .object({
    plan: z
      .object({
        nombre: z.string(),
        estado: z.enum(['vigente', 'vencido']),
        desde: z.iso.date(),
        ultimoDia: z.iso.date(),
        total: z.string().meta({ description: 'Pesos, en texto exacto', example: '117810.00' }),
        sedes: z.array(
          z.object({
            sedeId: z.uuid().nullable(),
            habitaciones: z.int(),
            modulos: z.array(z.string()).describe('Los del plan y los que se sumaron'),
          }),
        ),
      })
      .nullable()
      .describe('El último que se pagó. null si nunca hubo uno'),
    ordenEnProceso: z.object({ ordenId: z.uuid() }).nullable(),
    ultimoPago: z
      .object({ ordenId: z.uuid(), resultado: z.enum(['rechazado', 'devuelto', 'sin-usar']) })
      .nullable()
      .describe('El último pago del mes, si no dejó ningún plan'),
  })
  .meta({ id: 'MiPlan' });

/** Lo que el hotel tiene contratado con GesThorHotel (#82). */
@ApiTags('cobros')
@ApiErroresComunes()
@Controller({ path: 'mi-plan', version: '1' })
export class MiPlanController {
  constructor(@Inject(ConsultarMiPlan) private readonly miPlan: ConsultarMiPlan) {}

  @Get()
  @Requiere('suscripcion.ver')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({
    description: 'El plan de la empresa y la orden que se está pagando, si hay',
    standardSchema: esquemaMiPlan,
  })
  async ver(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
  ): Promise<z.output<typeof esquemaMiPlan>> {
    const { plan, ordenEnProceso, ultimoPago } = await this.miPlan.ejecutar(
      contextoDe({ ...sesion, acceso }),
    );
    return {
      plan: plan && {
        ...plan,
        total: plan.total.aTexto(),
        sedes: plan.sedes.map((s) => ({ ...s, modulos: [...s.modulos] })),
      },
      ordenEnProceso: ordenEnProceso === null ? null : { ordenId: ordenEnProceso },
      ultimoPago,
    };
  }
}
