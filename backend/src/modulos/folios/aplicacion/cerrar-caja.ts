import { exito, fallo, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import {
  arquear,
  type Diferencia,
  type DiferenciaExplicada,
  esperadoDe,
  leerConteo,
  mismoCierre,
  type PorMedio,
} from '../dominio/arqueo';
import { type ErrorCaja, errorCaja } from '../dominio/errores-caja';
import type { CambiosCaja, NombresDelEquipo, RepositorioCaja } from './puertos/caja';
import { type Personas, personasDe, type TurnoVisto, turnoVisto } from './vista-caja';

export interface PedidoDeCierre {
  readonly turnoId: string;
  readonly contado: PorMedio;
  /** Las que ya vio la persona, cada una con su motivo. Vacío la primera vez. */
  readonly diferencias: readonly DiferenciaExplicada[];
}
export type ResultadoCierre =
  | { readonly cerrada: true; readonly turno: TurnoVisto }
  | { readonly cerrada: false; readonly diferencias: readonly Diferencia[] };

/**
 * Compara lo contado con lo recibido y cierra (#97). Se cuenta a ciegas: cuánto debía haber solo se sabe después de contar,
 * y si no cuadra queda en la actividad, aunque se vuelva a contar.
 */
export class CerrarCaja {
  constructor(
    private readonly cajas: RepositorioCaja,
    private readonly equipo: NombresDelEquipo,
    private readonly reloj: Reloj,
  ) {}

  async ejecutar(
    solicitante: Solicitante,
    { turnoId, diferencias, ...pedido }: PedidoDeCierre,
    /** También cierra la de otra persona. */
    supervisa: boolean,
  ): Promise<Resultado<ResultadoCierre, ErrorCaja>> {
    const conteo = leerConteo(pedido.contado);
    if (!conteo.ok) return conteo;
    const contexto = contextoDe(solicitante);
    const personas = await personasDe(this.equipo, contexto);
    const { cuentaId } = solicitante;
    return this.cajas.cambiar<ResultadoCierre>(contexto, async (cambios) => {
      const leido = await cambios.turno(turnoId);
      if (!leido || (!supervisa && leido.turno.abiertoPor !== cuentaId)) {
        return fallo(errorCaja('caja.no_encontrada'));
      }
      const { turno, recibido } = leido;
      if (turno.cierre) {
        return mismoCierre(turno.cierre.renglones, conteo.valor, diferencias)
          ? exito({ cerrada: true, turno: turnoVisto(leido, personas, cuentaId) })
          : fallo(errorCaja('caja.ya_cerrada'));
      }
      const arqueo = arquear(esperadoDe(turno.base, recibido), conteo.valor, diferencias);
      if (!arqueo.ok) return arqueo;
      // Lo contado va al registro aunque no se muestre: así se ve si contó de verdad o tanteó hasta cuadrar.
      const quien = {
        ...{ turnoId, miembroId: miembroDe(personas, turno.abiertoPor) },
        contado: conteo.valor,
      };
      if (!arqueo.valor.cierra) {
        const halladas = arqueo.valor.diferencias;
        await this.anotar(cambios, 'folios.caja-descuadrada', { ...quien, diferencias: halladas });
        return exito({ cerrada: false, diferencias: halladas });
      }
      const { renglones } = arqueo.valor;
      await cambios.cerrar(turnoId, renglones);
      await this.anotar(cambios, 'folios.caja-cerrada', {
        ...quien,
        diferencias: renglones.flatMap(({ medio, contado, esperado, motivo }) =>
          motivo ? [{ medio, valor: contado.restar(esperado), motivo }] : [],
        ),
      });
      const cerrado = await cambios.turno(turnoId);
      if (!cerrado) throw new Error('La caja cerrada no se encontró');
      return exito({ cerrada: true, turno: turnoVisto(cerrado, personas, cuentaId) });
    });
  }

  private anotar(
    cambios: CambiosCaja,
    tipo: 'folios.caja-descuadrada' | 'folios.caja-cerrada',
    carga: object,
  ): Promise<void> {
    return cambios.registrar({ tipo, ocurridoEn: this.reloj.ahora(), carga });
  }
}

const miembroDe = (personas: Personas, cuentaId: string): string | null =>
  personas.get(cuentaId)?.miembroId ?? null;
