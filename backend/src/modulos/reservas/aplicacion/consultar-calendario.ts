import { exito, fallo, type Fecha, fechaEn, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { ZONA_HOTEL } from '../../../compartido/dominio/zona-hotel';
import type { Noches } from '../dominio/noches';
import {
  alcanzaConPin,
  type ErrorCalendario,
  leerVentana,
  type Ventana,
  type VentanaPedida,
} from '../dominio/ventana-calendario';
import { nombreVisible } from './nombre-visible';
import type {
  ApartadaEnCalendario,
  DejadaEnCalendario,
  EstadiaEnCalendario,
  HabitacionDelCalendario,
  PlanoDeLaSede,
  RepositorioCalendario,
} from './puertos/calendario';
import { type NombresDeResponsables, vistaDeGrupo, type VistaGrupo } from './vista-grupo';
import type { NombresDeCompanias, NombresDeHuespedes } from './puertos/nombres';

export interface EstadiaVisible extends Noches {
  readonly reservaId: string;
  readonly numero: number;
  readonly version: number;
  readonly huesped: string | null;
  /** Ya se hizo el check-in (#98): solo se alarga. */
  readonly alojado: boolean;
  /** Desde qué día está en esta habitación, si antes estuvo en otra (#103). */
  readonly habitacionDesde: Fecha | null;
  readonly yaSalio: boolean;
  readonly grupo: VistaGrupo | null;
  readonly personas: number;
  /** Solo si no es el de la habitación. */
  readonly tipoVendidoId: string | null;
}

export interface ApartadaVisible extends Noches {
  readonly bloqueoId: string;
  readonly grupo: VistaGrupo;
  readonly hasta: Fecha;
}

export interface Calendario extends Ventana, Pick<PlanoDeLaSede, 'pisos' | 'tipos'> {
  readonly hoy: Fecha;
  readonly habitaciones: readonly (HabitacionDelCalendario & {
    readonly estadias: readonly EstadiaVisible[];
    readonly apartadas: readonly ApartadaVisible[];
    /** Quien durmió ahí y pasó a otra: su estadía está en la habitación de ahora. */
    readonly dejadas: readonly Omit<DejadaEnCalendario, 'habitacionId'>[];
  })[];
}

/** Cada habitación de la sede activa con quién la ocupa en esos días (#85). */
export class ConsultarCalendario {
  constructor(
    private readonly calendario: RepositorioCalendario,
    private readonly huespedes: NombresDeHuespedes,
    private readonly companias: NombresDeCompanias,
    private readonly reloj: Reloj,
  ) {}

  async ejecutar(
    solicitante: Solicitante,
    pedida: VentanaPedida,
    conPin: boolean,
  ): Promise<Resultado<Calendario, ErrorCalendario | 'requiere-contrasena'>> {
    const hoy = fechaEn(this.reloj.ahora(), ZONA_HOTEL);
    const ventana = leerVentana(pedida, hoy);
    if (!ventana.ok) return ventana;
    if (conPin && !alcanzaConPin(ventana.valor, hoy)) return fallo('requiere-contrasena');
    const contexto = contextoDe(solicitante);
    const { pisos, tipos, habitaciones, estadias, apartadas, dejadas } = await this.calendario.leer(
      contexto,
      ventana.valor,
      hoy,
    );
    const grupos = [...estadias, ...apartadas].flatMap(({ grupo }) => grupo ?? []);
    const [huespedes, companias] = await Promise.all([
      this.huespedes.leer(
        contexto,
        unicos([...estadias.map((e) => e.huespedId), ...grupos.map((g) => g.responsableId)]),
      ),
      this.companias.leer(contexto, unicos(grupos.map((g) => g.companiaId))),
    ]);
    const nombres = { huespedes, companias };
    const porHabitacion = agrupar(estadias);
    const suyas = agrupar(apartadas);
    const durmieron = agrupar(dejadas);
    return exito({
      hoy,
      ...ventana.valor,
      pisos,
      tipos,
      habitaciones: habitaciones
        // Una fuera del inventario solo se muestra si alguien la tiene reservada.
        .filter(
          ({ estado, habitacionId: id }) =>
            estado !== null || porHabitacion.has(id) || durmieron.has(id),
        )
        .map((h) => ({
          ...h,
          estadias: (porHabitacion.get(h.habitacionId) ?? []).map((e) =>
            visible(e, h.tipoId, nombres, hoy),
          ),
          apartadas: (suyas.get(h.habitacionId) ?? []).map((a) => apartada(a, nombres, hoy)),
          dejadas: (durmieron.get(h.habitacionId) ?? []).map(({ reservaId, desde, hasta }) => ({
            ...{ reservaId, desde, hasta },
          })),
        })),
    });
  }
}

const unicos = (ids: readonly (string | null)[]): readonly string[] => [
  ...new Set(ids.flatMap((id) => id ?? [])),
];

function agrupar<T extends { readonly habitacionId: string }>(
  lista: readonly T[],
): ReadonlyMap<string, readonly T[]> {
  const grupos = new Map<string, T[]>();
  for (const uno of lista) {
    const grupo = grupos.get(uno.habitacionId);
    if (grupo) grupo.push(uno);
    else grupos.set(uno.habitacionId, [uno]);
  }
  return grupos;
}

const apartada = (
  { bloqueoId, grupo, entrada, salida, hasta }: ApartadaEnCalendario,
  nombres: NombresDeResponsables,
  hoy: Fecha,
): ApartadaVisible => ({
  ...{ bloqueoId, entrada, salida, hasta },
  grupo: vistaDeGrupo(grupo, nombres, { salida, cancelada: false }, hoy),
});

const visible = (
  e: EstadiaEnCalendario,
  tipoDeLaHabitacion: string,
  nombres: NombresDeResponsables,
  hoy: Fecha,
): EstadiaVisible => ({
  reservaId: e.reservaId,
  numero: e.numero,
  version: e.version,
  alojado: e.alojado,
  yaSalio: e.yaSalio,
  habitacionDesde: e.habitacionDesde,
  huesped: nombreVisible(nombres.huespedes, { ...e, cancelada: false }, hoy),
  grupo: e.grupo && vistaDeGrupo(e.grupo, nombres, { salida: e.salida, cancelada: false }, hoy),
  entrada: e.entrada,
  salida: e.salida,
  personas: e.personas,
  tipoVendidoId: e.tipoId === tipoDeLaHabitacion ? null : e.tipoId,
});
