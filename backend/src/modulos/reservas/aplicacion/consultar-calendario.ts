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
  EstadiaEnCalendario,
  HabitacionDelCalendario,
  PlanoDeLaSede,
  RepositorioCalendario,
} from './puertos/calendario';
import { vistaDeGrupo, type VistaGrupo } from './vista-grupo';
import type { HuespedConocido, NombresDeHuespedes } from './puertos/nombres';

export interface EstadiaVisible extends Noches {
  readonly reservaId: string;
  readonly numero: number;
  readonly version: number;
  readonly huesped: string | null;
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
  })[];
}

/** Cada habitación de la sede activa con quién la ocupa en esos días (#85). */
export class ConsultarCalendario {
  constructor(
    private readonly calendario: RepositorioCalendario,
    private readonly huespedes: NombresDeHuespedes,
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
    const { pisos, tipos, habitaciones, estadias, apartadas } = await this.calendario.leer(
      contexto,
      ventana.valor,
      hoy,
    );
    const ids = new Set(
      [
        ...estadias.flatMap(({ huespedId, grupo }) => [huespedId, grupo?.responsableId]),
        ...apartadas.map(({ grupo }) => grupo.responsableId),
      ].flatMap((id) => id ?? []),
    );
    const huespedes = await this.huespedes.leer(contexto, [...ids]);
    const porHabitacion = agrupar(estadias);
    const suyas = agrupar(apartadas);
    return exito({
      hoy,
      ...ventana.valor,
      pisos,
      tipos,
      habitaciones: habitaciones
        // Una fuera del inventario solo se muestra si alguien la tiene reservada.
        .filter((h) => h.estado !== null || porHabitacion.has(h.habitacionId))
        .map((h) => ({
          ...h,
          estadias: (porHabitacion.get(h.habitacionId) ?? []).map((e) =>
            visible(e, h.tipoId, huespedes, hoy),
          ),
          apartadas: (suyas.get(h.habitacionId) ?? []).map((a) => apartada(a, huespedes, hoy)),
        })),
    });
  }
}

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
  huespedes: ReadonlyMap<string, HuespedConocido>,
  hoy: Fecha,
): ApartadaVisible => ({
  ...{ bloqueoId, entrada, salida, hasta },
  grupo: vistaDeGrupo(grupo, huespedes, { salida, cancelada: false }, hoy),
});

const visible = (
  e: EstadiaEnCalendario,
  tipoDeLaHabitacion: string,
  huespedes: ReadonlyMap<string, HuespedConocido>,
  hoy: Fecha,
): EstadiaVisible => ({
  reservaId: e.reservaId,
  numero: e.numero,
  version: e.version,
  huesped: nombreVisible(huespedes, { ...e, cancelada: false }, hoy),
  grupo: e.grupo && vistaDeGrupo(e.grupo, huespedes, { salida: e.salida, cancelada: false }, hoy),
  entrada: e.entrada,
  salida: e.salida,
  personas: e.personas,
  tipoVendidoId: e.tipoId === tipoDeLaHabitacion ? null : e.tipoId,
});
