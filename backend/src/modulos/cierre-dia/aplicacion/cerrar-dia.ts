import { exito, fallo, leerFecha, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { nocheDe } from '../../../compartido/dominio/noche-de-hotel';
import { type DiasPorCerrar, diasPorCerrar } from '../dominio/dias-por-cerrar';
import { type ErrorCierre, errorCierre } from '../dominio/errores-cierre';
import type { CambiosDelCierre, RepositorioCierres } from './puertos/cierres';

export interface PedidoDeCierre {
  /** El primero sin cerrar que se veía. */
  readonly desde: string;
  readonly hasta: string;
  /** Las que la persona confirmó una por una. */
  readonly noLlegaron: readonly {
    readonly reservaId: string;
    readonly penalidadVista: string;
    /** Se le avisó que quizá sí llegó, y aun así la marcó. */
    readonly senalesVistas: boolean;
  }[];
}

/**
 * Cierra uno o varios días seguidos que ya terminaron y marca a quienes no llegaron (#109, ADR-0042). Todo o nada. No crea
 * cargos: las noches ya están en cada cuenta (ADR-0024). Lo que la persona no resolvió queda pendiente, no lo impide.
 */
export class CerrarDia {
  constructor(
    private readonly cierres: RepositorioCierres,
    private readonly reloj: Reloj,
  ) {}

  ejecutar(
    solicitante: Solicitante,
    pedido: PedidoDeCierre,
  ): Promise<Resultado<void, ErrorCierre>> {
    return this.cierres.cambiar(contextoDe(solicitante), async (cambios) => {
      // Con los turnos tomados: la hora y lo cerrado son los de este momento, no los de cuando se pidió.
      const ahora = this.reloj.ahora();
      if (cambios.ultimo !== null && pedido.hasta <= cambios.ultimo) {
        return yaCerrado(cambios, pedido);
      }
      const noche = nocheDe(ahora);
      const abiertos = diasPorCerrar(cambios.ultimo, noche);
      if (!abiertos || pedido.hasta >= noche) return fallo(errorCierre('cierre.nada_por_cerrar'));
      const { desde } = abiertos;
      const hasta = leerFecha(pedido.hasta);
      if (pedido.desde !== desde || !hasta || hasta < desde || hasta > abiertos.hasta) {
        return fallo(errorCierre('cierre.cambio'));
      }
      return cerrar(cambios, { desde, hasta }, pedido.noLlegaron, ahora);
    });
  }
}

/** El mismo pedido otra vez termina bien sin escribir nada, pero nunca se calla una marca que no se aplicó. */
async function yaCerrado(
  cambios: CambiosDelCierre,
  { noLlegaron }: PedidoDeCierre,
): Promise<Resultado<void, ErrorCierre>> {
  return (await cambios.yaMarcadas(noLlegaron.map((m) => m.reservaId)))
    ? exito(undefined)
    : fallo(errorCierre('cierre.ya_cerrado'));
}

async function cerrar(
  cambios: CambiosDelCierre,
  dias: DiasPorCerrar,
  noLlegaron: PedidoDeCierre['noLlegaron'],
  ahora: Date,
): Promise<Resultado<void, ErrorCierre>> {
  const senales = await cambios.conSenales(noLlegaron.map((m) => m.reservaId));
  // Un consumo o un pago que apareció después de mirar: que lo vea antes de soltar la habitación.
  const sorpresa = noLlegaron.some((m) => !m.senalesVistas && senales.has(m.reservaId));
  const marcas = noLlegaron.map(({ reservaId, penalidadVista }) => ({
    ...{ reservaId, penalidadVista, conSenales: senales.has(reservaId) },
  }));
  if (sorpresa || !(await cambios.marcarNoLlegaron(marcas, dias.hasta, ahora))) {
    return fallo(errorCierre('cierre.cambio'));
  }
  await cambios.cerrar(dias);
  await cambios.registrar({
    tipo: 'cierre.dia-cerrado',
    ocurridoEn: ahora,
    carga: { desde: dias.desde, hasta: dias.hasta },
  });
  return exito(undefined);
}
