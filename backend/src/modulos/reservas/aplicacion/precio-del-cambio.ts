import { Dinero, exito, fallo, type Fecha, type Resultado } from '@gesthor/dominio';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import { minimaDelCambio, nochesQueCambian, tramosDe } from '../dominio/cambio-estadia';
import { type ErrorReserva, errorEstanciaMinima, errorReserva } from '../dominio/errores-reserva';
import type { Noches } from '../dominio/noches';
import type { NocheVendida } from '../dominio/reserva';
import type { ReservaParaCambiar } from './puertos/cambio-de-estadia';
import type { PreciosDeEstadia } from './puertos/precios-de-estadia';

export interface PrecioDelCambio {
  readonly agregadas: readonly NocheVendida[];
  readonly quitadas: readonly Fecha[];
}

/**
 * Lo que valen las noches que se agregan: a la tarifa de hoy del tipo que se vendió, con su plan y sus personas. Pasar
 * a una habitación de otro tipo no cambia el precio.
 */
export class PrecioDeLasNoches {
  constructor(private readonly precios: PreciosDeEstadia) {}

  async calcular(
    contexto: ContextoEmpresa,
    { reserva, lugar }: ReservaParaCambiar,
    despues: Noches,
    hoy: Fecha,
  ): Promise<Resultado<PrecioDelCambio, ErrorReserva>> {
    const { agregadas, quitadas } = nochesQueCambian(lugar, despues);
    if (agregadas.length + quitadas.length === 0) return exito({ agregadas: [], quitadas });
    const { tipoId, personas, planId } = reserva;
    const cotizadas = await this.precios.cotizar(
      contexto,
      // Cupieron al vender. Si caben en la habitación a la que pasan se mira aparte.
      (agregadas.length > 0 ? tramosDe(agregadas) : [despues]).map((rango) => ({
        ...{ tipoId, personas, capacidad: personas },
        ...{ entrada: rango.entrada, salida: rango.salida },
      })),
      { planId },
    );
    const minima = minimaDelCambio(lugar, despues, hoy, cotizadas.minimos);
    if (minima !== null) return fallo(errorEstanciaMinima(minima));
    if (agregadas.length === 0) return exito({ agregadas: [], quitadas });
    const plan = cotizadas.planes.find((p) => p.planId === planId) ?? null;
    if (planId !== null && !plan) return fallo(errorReserva('reserva.plan_archivado'));
    const conPrecio: NocheVendida[] = [];
    for (const tramo of cotizadas.precios) {
      if (!tramo.ok) return tramo;
      for (const { fecha, precio } of tramo.valor.noches) {
        conPrecio.push({
          fecha,
          precio: plan ? this.precios.conPlan(precio, plan, personas) : precio,
        });
      }
    }
    return exito({ quitadas, agregadas: conPrecio });
  }
}

export const sumar = (noches: readonly NocheVendida[]): Dinero =>
  noches.reduce((t, { precio }) => t.sumar(precio), Dinero.cero());
