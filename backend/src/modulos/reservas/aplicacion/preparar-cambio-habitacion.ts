import { exito, fallo, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { impideCambiarHabitacion } from '../dominio/cambio-habitacion';
import { type ErrorReserva, errorReserva } from '../dominio/errores-reserva';
import type { Reserva } from '../dominio/reserva';
import { type HabitacionParaHoy, libresParaHoy } from './libres-para-hoy';
import { momento } from './momento';
import type { HabitacionDelCalendario } from './puertos/calendario';
import type { RepositorioLlegadas } from './puertos/llegadas';
import type { NombrarReservas, VistaReserva } from './vista-reserva';

export interface PreparacionDeCambio {
  readonly reserva: VistaReserva;
  readonly version: number;
  /** Donde está ahora. */
  readonly habitacion: Pick<HabitacionDelCalendario, 'habitacionId' | 'numero' | 'tipoId'>;
  /** Libres desde hoy hasta que se va y donde caben, también las que faltan por limpiar. */
  readonly libres: readonly HabitacionParaHoy[];
  readonly tipos: readonly { readonly tipoId: string; readonly nombre: string }[];
}

/** A cuáles se puede pasar a quien ya está adentro (#103). No guarda nada. */
export class PrepararCambioHabitacion {
  constructor(
    private readonly llegadas: RepositorioLlegadas,
    private readonly nombrar: NombrarReservas,
    private readonly reloj: Reloj,
  ) {}

  /** `soloVigentes`: una cancelada o que ya terminó responde igual que si no existiera. */
  async ejecutar(
    solicitante: Solicitante,
    reservaId: string,
    soloVigentes: boolean,
  ): Promise<Resultado<PreparacionDeCambio, ErrorReserva>> {
    const contexto = contextoDe(solicitante);
    const hoy = momento(this.reloj.ahora()).fecha;
    type Leida = Omit<PreparacionDeCambio, 'reserva'> & { readonly reserva: Reserva };
    const leida = await this.llegadas.leer<Resultado<Leida, ErrorReserva>>(contexto, async (l) => {
      const que = await l.deReserva(reservaId);
      if (!que || (soloVigentes && (que.reserva.cancelacion || que.reserva.salida < hoy))) {
        return fallo(errorReserva('reserva.no_encontrada'));
      }
      const { reserva, version, habitacionId } = que;
      const impide = impideCambiarHabitacion(reserva, hoy);
      if (impide) return fallo(errorReserva(impide));
      const plano = await l.plano();
      const suya = plano.habitaciones.find((h) => h.habitacionId === habitacionId);
      if (!suya) throw new Error('La reserva no tiene su habitación');
      const { salida, personas } = reserva;
      const libres = await libresParaHoy(l, plano, { entrada: hoy, salida, personas }, hoy);
      const { numero, tipoId } = suya;
      const habitacion = { habitacionId, numero, tipoId };
      return exito({ reserva, version, habitacion, libres, tipos: plano.tipos });
    });
    if (!leida.ok) return leida;
    const [reserva] = await this.nombrar.ejecutar(contexto, [leida.valor.reserva]);
    if (!reserva) throw new Error('La reserva no se pudo mostrar');
    return exito({ ...leida.valor, reserva });
  }
}
