import type { Fecha } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { nocheDe } from '../../../compartido/dominio/noche-de-hotel';
import { type DiasPorCerrar, diasPorCerrar } from '../dominio/dias-por-cerrar';
import type {
  CajaSinCerrar,
  Lista,
  LlegadaSinResolver,
  RepositorioCierres,
  SalidaSinCheckOut,
} from './puertos/cierres';
import type { NombresDelCierre, ReservaNombrada } from './puertos/nombres';

export interface VistaDelCierre {
  /** null: la sede nunca ha cerrado un día. */
  readonly ultimoCerrado: Fecha | null;
  /** null: está al día. */
  readonly porCerrar: DiasPorCerrar | null;
  readonly llegadas: Lista<LlegadaSinResolver & ReservaNombrada>;
  readonly salidas: Lista<SalidaSinCheckOut & ReservaNombrada>;
  readonly cajas: Lista<
    Pick<CajaSinCerrar, 'abiertaEn'> & {
      /** null: ya no está en el equipo. */
      readonly persona: string | null;
    }
  >;
}

/** Qué días faltan por cerrar en la sede y qué quedó sin resolver hasta entonces (#109, ADR-0042). */
export class ConsultarCierre {
  constructor(
    private readonly cierres: RepositorioCierres,
    private readonly nombres: NombresDelCierre,
    private readonly reloj: Reloj,
  ) {}

  async ejecutar(solicitante: Solicitante): Promise<VistaDelCierre> {
    const contexto = contextoDe(solicitante);
    const ahora = this.reloj.ahora();
    const noche = nocheDe(ahora);
    const { ultimo, pendientes } = await this.cierres.leer(
      contexto,
      ahora,
      // Al día, lo que quedó sin resolver se sigue viendo.
      (cerrado) => diasPorCerrar(cerrado, noche)?.hasta ?? cerrado ?? noche,
    );
    const { llegadas, salidas, cajas } = pendientes;
    const ids = [...llegadas.primeras, ...salidas.primeras].map((r) => r.reservaId);
    const [reservas, personas] = await Promise.all([
      ids.length > 0 ? this.nombres.reservas(contexto, ids) : [],
      cajas.cuantas > 0 ? this.nombres.personas(contexto) : new Map<string, string>(),
    ]);
    const porId = new Map(reservas.map((r) => [r.reservaId, r]));
    const nombrar = <T extends { readonly reservaId: string }>({
      cuantas,
      primeras,
    }: Lista<T>) => ({
      cuantas,
      primeras: primeras.map((pendiente) => {
        const reserva = porId.get(pendiente.reservaId);
        if (!reserva) throw new Error('Una reserva pendiente no se pudo mostrar');
        return { ...reserva, ...pendiente };
      }),
    });
    return {
      ultimoCerrado: ultimo,
      porCerrar: diasPorCerrar(ultimo, noche),
      llegadas: nombrar(llegadas),
      salidas: nombrar(salidas),
      cajas: {
        cuantas: cajas.cuantas,
        primeras: cajas.primeras.map(({ abiertaPor, abiertaEn }) => ({
          ...{ abiertaEn, persona: personas.get(abiertaPor) ?? null },
        })),
      },
    };
  }
}
