import { exito, fallo, type Fecha, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { type ErrorReserva, errorReserva } from '../dominio/errores-reserva';
import { quienSeAloja } from '../dominio/reserva';
import { listasDe } from './habitaciones-listas';
import { momento } from './momento';
import type { HabitacionDelCalendario, PlanoDeLaSede } from './puertos/calendario';
import type { LecturaParaPreparar, RepositorioLlegadas, ReservaQueLlega } from './puertos/llegadas';
import type { NombrarReservas, VistaReserva } from './vista-reserva';

const MAXIMO_OTRAS = 20;

export interface OtraHabitacion {
  readonly habitacionId: string;
  readonly numero: string;
  readonly tipo: string;
}

export interface PreparacionDeLlegada {
  readonly reserva: VistaReserva;
  readonly version: number;
  /** Quien se aloja o, si no ha llegado, a nombre de quién está. */
  readonly huespedId: string | null;
  readonly habitacion: Pick<HabitacionDelCalendario, 'habitacionId' | 'numero' | 'estado'> & {
    /** Limpia y sin que nadie la usara después. */
    readonly lista: boolean;
  };
  /** Listas y libres para esas noches; primero las del tipo vendido. Vacía si ya no se puede cambiar. */
  readonly otras: readonly OtraHabitacion[];
  readonly hayMas: boolean;
}

/** Lo que recepción mira antes de entregar la llave (#98). No guarda nada. */
export class PrepararLlegada {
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
  ): Promise<Resultado<PreparacionDeLlegada, ErrorReserva>> {
    const contexto = contextoDe(solicitante);
    const hoy = momento(this.reloj.ahora()).fecha;
    const leida = await this.llegadas.leer(contexto, async (l) => {
      const que = await l.deReserva(reservaId);
      if (!que) return null;
      const vigente = !que.reserva.cancelacion && que.reserva.salida >= hoy;
      return vigente || !soloVigentes ? { que, ...(await habitaciones(l, que, hoy)) } : null;
    });
    if (!leida) return fallo(errorReserva('reserva.no_encontrada'));
    const { que, ...resto } = leida;
    const [reserva] = await this.nombrar.ejecutar(contexto, [que.reserva]);
    if (!reserva) throw new Error('La reserva que llega no se pudo mostrar');
    // Sin el nombre a la vista tampoco se dice de quién es: retiró su permiso y ya se fue.
    const huespedId = reserva.huesped === null ? null : quienSeAloja(que.reserva);
    return exito({ reserva, version: que.version, huespedId, ...resto });
  }
}

async function habitaciones(
  lectura: LecturaParaPreparar,
  { reserva, habitacionId }: ReservaQueLlega,
  hoy: Fecha,
): Promise<Pick<PreparacionDeLlegada, 'habitacion' | 'otras' | 'hayMas'>> {
  const plano = await lectura.plano();
  const suya = plano.habitaciones.find((h) => h.habitacionId === habitacionId);
  if (!suya) throw new Error('La reserva no tiene su habitación');
  // Desde el día siguiente ya no se mueve de habitación: es de #103.
  const cambiable = reserva.entrada === hoy && !reserva.llegada && !reserva.cancelacion;
  const libres = cambiable ? await dondeCaben(lectura, plano, reserva, hoy) : [];
  const listas = await listasDe(
    lectura,
    [habitacionId, ...libres.map((h) => h.habitacionId)],
    reserva.reservaId,
    hoy,
  );
  const otras = libres.filter((h) => listas.has(h.habitacionId) && h.habitacionId !== habitacionId);
  const tipos = new Map(plano.tipos.map((t) => [t.tipoId, t.nombre]));
  const { numero, estado } = suya;
  return {
    habitacion: {
      ...{ habitacionId, numero, estado },
      lista: estado !== null && listas.has(habitacionId),
    },
    otras: otras.slice(0, MAXIMO_OTRAS).map((h) => ({
      ...{ habitacionId: h.habitacionId, numero: h.numero },
      tipo: tipos.get(h.tipoId) ?? '',
    })),
    hayMas: otras.length > MAXIMO_OTRAS,
  };
}

async function dondeCaben(
  lectura: LecturaParaPreparar,
  { tipos, habitaciones: todas }: PlanoDeLaSede,
  reserva: ReservaQueLlega['reserva'],
  hoy: Fecha,
): Promise<readonly HabitacionDelCalendario[]> {
  const ocupadas = await lectura.ocupadas(reserva, hoy);
  const caben = new Set(tipos.filter((t) => t.capacidad >= reserva.personas).map((t) => t.tipoId));
  const libres = todas.filter(
    (h) => h.estado !== null && caben.has(h.tipoId) && !ocupadas.has(h.habitacionId),
  );
  const delTipo = (h: HabitacionDelCalendario) => h.tipoId === reserva.tipoId;
  return [...libres.filter(delTipo), ...libres.filter((h) => !delTipo(h))];
}
