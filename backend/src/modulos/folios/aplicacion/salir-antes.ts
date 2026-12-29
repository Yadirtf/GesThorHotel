import { exito, fallo, type Fecha, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { type ErrorFolio, errorFolio } from '../dominio/errores-folio';
import { sumar } from '../dominio/folio';
import { impideSalirAntes } from '../dominio/salida-anticipada';
import type { RepositorioFolios } from './puertos/folios';
import { hoyEnHotel, type VistaFolio, vistaDe } from './vista-folio';

export interface PedidoDeSalirAntes {
  readonly reservaId: string;
  /** La que se le dijo al huésped: si ya no es esa, no se quita nada. */
  readonly salida: Fecha;
  /** Lo que costaría el hospedaje, como se le dijo. */
  readonly totalVisto: string;
  /** La de la cuenta que se miraba: un reintento viejo no quita noches que después se le devolvieron. */
  readonly versionVista: number;
}

/**
 * El huésped se va antes de lo reservado (#102, ADR-0036): las noches que no duerme se quitan de la cuenta y vuelven a la
 * venta. Después se cobra o se devuelve lo que quede y se hace el check-out de siempre.
 */
export class SalirAntes {
  constructor(
    private readonly folios: RepositorioFolios,
    private readonly reloj: Reloj,
  ) {}

  ejecutar(
    solicitante: Solicitante,
    { reservaId, salida, totalVisto, versionVista }: PedidoDeSalirAntes,
  ): Promise<Resultado<VistaFolio, ErrorFolio>> {
    return this.folios.cambiar<VistaFolio>(contextoDe(solicitante), async (cambios) => {
      const leida = await cambios.retener(reservaId);
      if (!leida) return fallo(errorFolio('folio.reserva_no_encontrada'));
      const { cuenta, traslados } = leida;
      const ocurridoEn = this.reloj.ahora();
      const hoy = hoyEnHotel(ocurridoEn);
      const noches = cuenta.noches.filter(({ fecha }) => fecha < salida);
      const [antes, total] = [cuenta.noches, noches].map((n) => sumar(n.map((x) => x.precio)));
      if (!antes || !total) throw new Error('Sin noches que sumar');
      const esElVisto = total.aTexto() === totalVisto;
      // El mismo pedido otra vez, también si ya hizo el check-out.
      const alojado = cuenta.primeraNoche !== null && !cuenta.cancelacion;
      if (alojado && cuenta.salida === salida && esElVisto) {
        return exito(vistaDe(leida, hoy));
      }
      const impide = impideSalirAntes(cuenta, traslados, salida, hoy);
      if (impide) return fallo(errorFolio(impide));
      if (!esElVisto || cuenta.version !== versionVista)
        return fallo(errorFolio('salida.cambio_la_cuenta'));
      await cambios.acortar(reservaId, salida);
      const { numero, huespedId } = cuenta;
      await cambios.registrar({
        tipo: 'folios.salida-anticipada',
        ocurridoEn,
        carga: {
          ...{ reservaId, numero, huespedId },
          anterior: { salida: cuenta.salida, total: antes },
          nueva: { salida, total },
        },
      });
      return exito(
        vistaDe(
          { ...leida, cuenta: { ...cuenta, salida, noches, version: cuenta.version + 1 } },
          hoy,
        ),
      );
    });
  }
}
