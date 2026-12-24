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

export interface Calendario extends Ventana, Pick<PlanoDeLaSede, 'pisos' | 'tipos'> {
  readonly hoy: Fecha;
  readonly habitaciones: readonly (HabitacionDelCalendario & {
    readonly estadias: readonly EstadiaVisible[];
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
    const { pisos, tipos, habitaciones, estadias } = await this.calendario.leer(
      contexto,
      ventana.valor,
    );
    const ids = new Set(
      estadias
        .flatMap(({ huespedId, grupo }) => [huespedId, grupo?.responsableId])
        .flatMap((id) => id ?? []),
    );
    const huespedes = await this.huespedes.leer(contexto, [...ids]);
    const porHabitacion = agrupar(estadias);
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
        })),
    });
  }
}

function agrupar(
  estadias: readonly EstadiaEnCalendario[],
): ReadonlyMap<string, readonly EstadiaEnCalendario[]> {
  const grupos = new Map<string, EstadiaEnCalendario[]>();
  for (const estadia of estadias) {
    const grupo = grupos.get(estadia.habitacionId);
    if (grupo) grupo.push(estadia);
    else grupos.set(estadia.habitacionId, [estadia]);
  }
  return grupos;
}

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
