import { exito, fallo, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { type ErrorReserva, errorReserva } from '../dominio/errores-reserva';
import { entraYa } from '../dominio/llegada';
import { nochesEscritas } from '../dominio/noches';
import { type HabitacionParaHoy, libresParaHoy } from './libres-para-hoy';
import { momento } from './momento';
import type { RepositorioLlegadas } from './puertos/llegadas';

/** Las libres para quien llega sin reserva, también las que faltan por limpiar (#103). */
export class HabitacionesParaHoy {
  constructor(
    private readonly llegadas: RepositorioLlegadas,
    private readonly reloj: Reloj,
  ) {}

  async ejecutar(
    solicitante: Solicitante,
    pedidas: { readonly entrada: string; readonly salida: string; readonly personas: number },
  ): Promise<Resultado<readonly HabitacionParaHoy[], ErrorReserva>> {
    const noches = nochesEscritas(pedidas);
    if (!noches.ok) return noches;
    const instante = this.reloj.ahora();
    if (!entraYa(noches.valor.entrada, instante)) {
      return fallo(errorReserva('llegada.entrada_no_es_hoy'));
    }
    const hoy = momento(instante).fecha;
    const estadia = { ...noches.valor, personas: pedidas.personas };
    const habitaciones = await this.llegadas.leer(contextoDe(solicitante), async (lectura) =>
      libresParaHoy(lectura, await lectura.plano(), estadia, hoy),
    );
    return exito(habitaciones);
  }
}
