import { fechaEn } from '@gesthor/dominio';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import { ZONA_HOTEL } from '../../../compartido/dominio/zona-hotel';
import { type Motivo, motivosPosibles } from '../dominio/cancelacion';
import { quienSeAloja, type Reserva } from '../dominio/reserva';
import { nombreVisible } from './nombre-visible';
import { vistaDeGrupo, type VistaGrupo } from './vista-grupo';
import type {
  NombresDeCompanias,
  NombresDeHuespedes,
  NombresDelInventario,
  NombresDePlanes,
} from './puertos/nombres';

/** Una reserva con los nombres que la pantalla dice. */
export interface VistaReserva extends Omit<
  Reserva,
  'tipoId' | 'huespedId' | 'planId' | 'companiaId' | 'noReembolsable' | 'grupo'
> {
  readonly tipo: string;
  /** null: no autorizó sus datos, o retiró el permiso y su estadía ya terminó o se canceló. */
  readonly huesped: string | null;
  /** La razón social; null: no viene por una empresa, lo dice su grupo, o quien se hospeda no permite decirla. */
  readonly compania: string | null;
  /** null: tarifa normal. */
  readonly plan: {
    readonly nombre: string;
    readonly noReembolsable: boolean;
    readonly convenio: boolean;
  } | null;
  /** null: es una reserva suelta. */
  readonly grupo: VistaGrupo | null;
  /** Con qué motivos se puede cancelar hoy. */
  readonly cancelable: readonly Motivo[];
}

/** En lugar del nombre de un convenio, que suele decir de qué empresa es (ADR-0026). */
export const CONVENIO_SIN_NOMBRE = 'Tarifa acordada';

/** Pone los nombres de hoy, todos en una lectura por módulo. */
export class NombrarReservas {
  constructor(
    private readonly inventario: NombresDelInventario,
    private readonly huespedes: NombresDeHuespedes,
    private readonly planes: NombresDePlanes,
    private readonly companias: NombresDeCompanias,
    private readonly reloj: Reloj,
  ) {}

  async ejecutar(
    contexto: ContextoEmpresa,
    reservas: readonly Reserva[],
  ): Promise<readonly VistaReserva[]> {
    if (reservas.length === 0) return [];
    const ids = unicos(reservas.flatMap((r) => [quienSeAloja(r), r.grupo?.responsableId ?? null]));
    const [inventario, huespedes, planes, companias] = await Promise.all([
      this.inventario.leer(contexto, [contexto.sedeActivaId]),
      this.huespedes.leer(contexto, ids),
      this.planes.leer(contexto, unicos(reservas.map(({ planId }) => planId))),
      this.companias.leer(contexto, unicos(reservas.map(deQueCompania))),
    ]);
    const hoy = fechaEn(this.reloj.ahora(), ZONA_HOTEL);
    return reservas.map((r) => {
      const estadia = { salida: r.salida, cancelada: r.cancelacion !== null };
      const conCompania = puedeDecirse(r, huespedes);
      const plan = planes.get(r.planId ?? '');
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
            : {
                nombre: plan?.convenio && !conCompania ? CONVENIO_SIN_NOMBRE : (plan?.nombre ?? ''),
                noReembolsable: r.noReembolsable,
                convenio: plan?.convenio === true,
              },
        compania: conCompania && r.companiaId !== null ? (companias.get(r.companiaId) ?? '') : null,
        cancelacion: r.cancelacion,
        llegada: r.llegada,
        cierre: r.cierre,
        tipo: inventario.get(r.tipoId) ?? '',
        huesped: nombreVisible(huespedes, { huespedId: quienSeAloja(r), ...estadia }, hoy),
        grupo: r.grupo && vistaDeGrupo(r.grupo, { huespedes, companias }, estadia, hoy),
        cancelable: r.cancelacion ? [] : motivosPosibles(r, hoy),
      };
    });
  }
}

/** Junto a una persona, por cuál empresa viene es un dato suyo: si retiró su permiso no se dice (ADR-0015). */
const puedeDecirse = (
  reserva: Reserva,
  huespedes: Awaited<ReturnType<NombresDeHuespedes['leer']>>,
): boolean => {
  const huespedId = quienSeAloja(reserva);
  return (
    deQueCompania(reserva) !== null &&
    (huespedId === null || huespedes.get(huespedId)?.cubreCompania === true)
  );
};

/** La suya, o la que responde por su grupo: nunca hay dos. */
const deQueCompania = ({ companiaId, grupo }: Reserva) => companiaId ?? grupo?.companiaId ?? null;

const unicos = (ids: readonly (string | null)[]): readonly string[] => [
  ...new Set(ids.flatMap((id) => id ?? [])),
];
