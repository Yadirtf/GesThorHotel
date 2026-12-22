import { exito, fallo, fechaEn, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { ZONA_HOTEL } from '../../../compartido/dominio/zona-hotel';
import { primeraLibre } from '../dominio/disponibilidad';
import { type ErrorDisponibilidad, errorDisponibilidad } from '../dominio/errores-disponibilidad';
import { leerNoches } from '../dominio/noches';
import type { RepositorioEstadias } from './puertos/estadias';

export interface PedidoDeEstadia {
  readonly estadiaId: string;
  readonly tipoId: string;
  readonly entrada: string;
  readonly salida: string;
}

/**
 * Ocupa una habitación libre del tipo pedido (#73). De dos intentos a la vez por la última, uno la
 * recibe y el otro «no quedan». Aún no tiene ruta: la reserva (#80) hará esto mismo con `CambiosEstadias` en su propia
 * transacción, para no dejar noches ocupadas sin reserva (ADR-0014).
 */
export class OcuparHabitacion {
  constructor(
    private readonly estadias: RepositorioEstadias,
    private readonly reloj: Reloj,
  ) {}

  async ejecutar(
    solicitante: Solicitante,
    { estadiaId, tipoId, ...fechas }: PedidoDeEstadia,
  ): Promise<Resultado<{ readonly habitacionId: string }, ErrorDisponibilidad>> {
    const noches = leerNoches(fechas, fechaEn(this.reloj.ahora(), ZONA_HOTEL));
    if (!noches.ok) return noches;
    return this.estadias.cambiar(contextoDe(solicitante), async (cambios) => {
      const activas = await cambios.retenerActivas(tipoId);
      const habitacionId = primeraLibre(activas, await cambios.ocupadas(noches.valor));
      if (!habitacionId) return fallo(errorDisponibilidad('disponibilidad.agotada'));
      await cambios.crear({ estadiaId, habitacionId, ...noches.valor });
      return exito({ habitacionId });
    });
  }
}
