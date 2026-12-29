import { exito, fallo, type Resultado, sumarDias } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { type ErrorReserva, errorReserva } from '../dominio/errores-reserva';
import { DIAS_PARA_ANOTARLA, entraYa } from '../dominio/llegada';
import { nochesEscritas } from '../dominio/noches';
import { dondeCaben } from './donde-caben';
import { listasDe } from './habitaciones-listas';
import { momento } from './momento';
import type { HabitacionDelCalendario } from './puertos/calendario';
import type { RepositorioLlegadas } from './puertos/llegadas';

export type HabitacionParaHoy = Pick<
  HabitacionDelCalendario,
  'habitacionId' | 'numero' | 'tipoId' | 'estado'
> & {
  /** Limpia y sin que nadie la usara después: se puede entregar ya. */
  readonly lista: boolean;
  /** Quien ya debía salir no tiene check-out: puede seguir adentro. Avisa, no impide: pudo irse sin anotarse. */
  readonly porSalir: boolean;
};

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
    const habitaciones = await this.llegadas.leer(contextoDe(solicitante), async (lectura) => {
      const adentro = await lectura.adentro(sumarDias(hoy, -DIAS_PARA_ANOTARLA), hoy);
      const caben = await dondeCaben(lectura, await lectura.plano(), estadia, hoy);
      // De madrugada puede haber entrado alguien con la noche de hoy: la de ayer se ve libre y no lo está.
      const libres = caben.filter((h) => (adentro.get(h.habitacionId) ?? hoy) <= hoy);
      const ids = libres.map((h) => h.habitacionId);
      const listas = await listasDe(lectura, ids, null, hoy);
      return libres.map(({ habitacionId, numero, tipoId, estado }) => ({
        ...{ habitacionId, numero, tipoId, estado },
        lista: listas.has(habitacionId),
        porSalir: adentro.has(habitacionId),
      }));
    });
    return exito(habitaciones);
  }
}
