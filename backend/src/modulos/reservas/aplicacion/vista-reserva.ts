import { fechaEn } from '@gesthor/dominio';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import { ZONA_HOTEL } from '../../../compartido/dominio/zona-hotel';
import { type Motivo, motivosPosibles } from '../dominio/cancelacion';
import type { Reserva } from '../dominio/reserva';
import { nombreVisible } from './nombre-visible';
import { vistaDeGrupo, type VistaGrupo } from './vista-grupo';
import type { NombresDeHuespedes, NombresDelInventario, NombresDePlanes } from './puertos/nombres';

/** Una reserva con los nombres que la pantalla dice. */
export interface VistaReserva extends Omit<
  Reserva,
  'tipoId' | 'huespedId' | 'planId' | 'noReembolsable' | 'grupo'
> {
  readonly tipo: string;
  /** null: no autorizó sus datos, o retiró el permiso y su estadía ya terminó o se canceló. */
  readonly huesped: string | null;
  /** null: tarifa normal. */
  readonly plan: { readonly nombre: string; readonly noReembolsable: boolean } | null;
  /** null: es una reserva suelta. */
  readonly grupo: VistaGrupo | null;
  /** Con qué motivos se puede cancelar hoy. */
  readonly cancelable: readonly Motivo[];
}

/** Pone los nombres de hoy, todos en una lectura por módulo. */
export class NombrarReservas {
  constructor(
    private readonly inventario: NombresDelInventario,
    private readonly huespedes: NombresDeHuespedes,
    private readonly planes: NombresDePlanes,
    private readonly reloj: Reloj,
  ) {}

  async ejecutar(
    contexto: ContextoEmpresa,
    reservas: readonly Reserva[],
  ): Promise<readonly VistaReserva[]> {
    if (reservas.length === 0) return [];
    const ids = unicos(
      reservas.flatMap(({ huespedId, grupo }) => [huespedId, grupo?.responsableId ?? null]),
    );
    const [inventario, huespedes, planes] = await Promise.all([
      this.inventario.leer(contexto, [contexto.sedeActivaId]),
      this.huespedes.leer(contexto, ids),
      this.planes.leer(contexto, unicos(reservas.map(({ planId }) => planId))),
    ]);
    const hoy = fechaEn(this.reloj.ahora(), ZONA_HOTEL);
    return reservas.map((r) => {
      const estadia = { salida: r.salida, cancelada: r.cancelacion !== null };
      return {
        reservaId: r.reservaId,
        numero: r.numero,
        entrada: r.entrada,
        salida: r.salida,
        personas: r.personas,
        total: r.total,
        plan:
          r.planId === null
            ? null
            : { nombre: planes.get(r.planId) ?? '', noReembolsable: r.noReembolsable },
        cancelacion: r.cancelacion,
        tipo: inventario.get(r.tipoId) ?? '',
        huesped: nombreVisible(huespedes, { huespedId: r.huespedId, ...estadia }, hoy),
        grupo: r.grupo && vistaDeGrupo(r.grupo, huespedes, estadia, hoy),
        cancelable: r.cancelacion ? [] : motivosPosibles(r, hoy),
      };
    });
  }
}

const unicos = (ids: readonly (string | null)[]): readonly string[] => [
  ...new Set(ids.flatMap((id) => id ?? [])),
];
