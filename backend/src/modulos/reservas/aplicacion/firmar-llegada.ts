import { exito, fallo, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { type CodigoPropio, type ErrorReserva, errorReserva } from '../dominio/errores-reserva';
import { type Firma, leerFirma, mismaFirma } from '../dominio/firma';
import { hojaPorFirmar } from './consultar-hoja';
import { momento } from './momento';
import type { ProtectorFirmas, RepositorioFirmas } from './puertos/firmas';

export interface PedidoDeFirma {
  readonly reservaId: string;
  readonly llegadaId: string;
  /** La huella de la hoja que tuvo a la vista. */
  readonly huella: string;
  readonly firma: Firma;
}
type Hecho = Resultado<Date, ErrorReserva>;
const no = (codigo: CodigoPropio) => fallo(errorReserva(codigo));

/** Quien llegó firma su hoja (#98, ADR-0032). Una vez: si firmó otra persona, se deshace la llegada. */
export class FirmarLlegada {
  constructor(
    private readonly firmas: RepositorioFirmas,
    private readonly protector: ProtectorFirmas | null,
    private readonly reloj: Reloj,
  ) {}

  async ejecutar(
    solicitante: Solicitante,
    { reservaId, llegadaId, huella, firma: escrita }: PedidoDeFirma,
    soloVigentes: boolean,
  ): Promise<Hecho> {
    const { protector } = this;
    if (!protector) return no('firma.no_disponible');
    const leida = leerFirma(escrita);
    if (!leida.ok) return leida;
    const firma = leida.valor;
    const contexto = contextoDe(solicitante);
    const dueno = { empresaId: contexto.empresaId, sedeId: contexto.sedeActivaId, llegadaId };
    return this.firmas.cambiar<Date>(contexto, async (c): Promise<Hecho> => {
      const que = await c.deReserva(reservaId);
      const ocurridoEn = this.reloj.ahora();
      const hoy = momento(ocurridoEn).fecha;
      if (!que || (soloVigentes && (que.reserva.salida < hoy || que.reserva.cancelacion))) {
        return no('reserva.no_encontrada');
      }
      const { llegada, numero } = que.reserva;
      if (llegada?.llegadaId !== llegadaId) return no('llegada.no_registrada');
      const guardada = await c.firma(llegadaId);
      if (guardada) {
        // Un reintento, aunque entretanto cambiara la reserva: ya quedó.
        const suya = protector.descubrir(guardada, { ...dueno, huespedId: guardada.huespedId });
        if (!suya) return no('firma.no_disponible');
        return mismaFirma(suya.firma, firma) && protector.huella(suya.hoja) === huella
          ? exito(guardada.registradaEn)
          : no('firma.ya_registrada');
      }
      const lista = await hojaPorFirmar(c, que, llegada, hoy);
      if (typeof lista === 'string') return no(lista);
      const { hoja, huespedId, quien } = lista;
      if (protector.huella(hoja) !== huella) return no('firma.hoja_cambio');
      const cifrada = protector.proteger({ hoja, firma }, { ...dueno, huespedId });
      const registradaEn = await c.guardar(llegadaId, quien.numeroAutorizacion, cifrada);
      await c.registrar({
        tipo: 'reservas.hoja-firmada',
        ocurridoEn,
        carga: { reservaId, numero, llegadaId },
      });
      return exito(registradaEn);
    });
  }
}
