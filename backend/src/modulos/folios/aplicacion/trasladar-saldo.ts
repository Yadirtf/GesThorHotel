import { Dinero, exito, fallo, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { type ErrorFolio, errorFolio } from '../dominio/errores-folio';
import {
  empresaQuePaga,
  MAXIMO_TRASLADOS,
  mismoTraslado,
  type PedidoDeEmpresa,
  plazoPara,
  vivos,
} from '../dominio/traslado';
import { eventoDeTraslado } from './evento-de-traslado';
import type { PermisosDeHuespedes } from './puertos/empresas';
import type { RepositorioFolios } from './puertos/folios';
import { seDiceLaEmpresa } from './se-dice-la-empresa';
import { hoyEnHotel, type VistaFolio, vistaDe } from './vista-folio';

/** La cuenta pasa entera, y la empresa es la que la pantalla decía: se compara con la de la reserva. */
export interface PedidoDeTraslado extends PedidoDeEmpresa {
  readonly trasladoId: string;
  /** Lo que faltaba en la pantalla: pasa eso o nada. */
  readonly saldoVisto: Dinero;
}

/**
 * Pasa lo que falta de una cuenta a la empresa que la paga (#101, ADR-0033). Solo cuando ya no puede bajar: si no, la
 * empresa quedaría debiendo de más.
 */
export class TrasladarSaldo {
  constructor(
    private readonly folios: RepositorioFolios,
    private readonly huespedes: PermisosDeHuespedes,
    private readonly reloj: Reloj,
  ) {}

  async ejecutar(
    solicitante: Solicitante,
    { trasladoId: id, saldoVisto, ...pedido }: PedidoDeTraslado,
    /** También puede anular pagos: elige la empresa si la reserva no la dice. */
    autoriza: boolean,
  ): Promise<Resultado<VistaFolio, ErrorFolio>> {
    const contexto = contextoDe(solicitante);
    // Antes de retener la reserva: adentro ocuparía otra conexión.
    const huesped = (await this.folios.leer(contexto, pedido.reservaId))?.cuenta.huespedId ?? null;
    const loDice = await seDiceLaEmpresa(this.huespedes, contexto, huesped);
    return this.folios.cambiar<VistaFolio>(contexto, async (cambios) => {
      const { reservaId, cuenta } = pedido;
      const leida = await cambios.retener(reservaId);
      if (!leida) return fallo(errorFolio('folio.reserva_no_encontrada'));
      const seDice = loDice && leida.cuenta.huespedId === huesped;
      const instante = this.reloj.ahora();
      const hoy = hoyEnHotel(instante);
      const antes = vistaDe(leida, hoy);
      const previo = await cambios.traslado(id);
      if (previo) {
        if (!mismoTraslado(previo, pedido, seDice)) return fallo(errorFolio('folio.id_en_uso'));
        // Ya deshecho, decir que quedó haría que nadie se lo cobre al huésped.
        return vivos(leida.traslados).some((t) => t.id === id)
          ? exito(antes)
          : fallo(errorFolio('folio.ya_anulado'));
      }
      const { firmeDesde } = leida.cuenta;
      if (firmeDesde && hoy < firmeDesde) return fallo(errorFolio('folio.aun_puede_cambiar'));
      const puede = { autoriza, seDice };
      const paga = empresaQuePaga(leida.cuenta.companiaId, leida.traslados, pedido, puede);
      if (!paga.ok) return paga;
      const companiaId = paga.valor;
      const saldo = antes.subcuentas.find((s) => s.numero === cuenta)?.saldo ?? Dinero.cero();
      if (!saldo.esMayorQue(Dinero.cero())) return fallo(errorFolio('folio.nada_por_pasar'));
      if (!saldo.esIgualA(saldoVisto)) return fallo(errorFolio('folio.saldo_cambio'));
      if (leida.traslados.filter((t) => !t.anulacion).length >= MAXIMO_TRASLADOS) {
        return fallo(errorFolio('folio.lleno'));
      }
      const credito = await cambios.retenerCredito(companiaId);
      if (!credito) return fallo(errorFolio('folio.empresa_no_encontrada'));
      const plazoDias = plazoPara(saldo, credito);
      if (!plazoDias.ok) return plazoDias;
      const hecho = await cambios.trasladar({
        ...{ id, reservaId, cuenta, companiaId, monto: saldo, plazoDias: plazoDias.valor },
        anulacion: null,
      });
      const despues = vistaDe({ ...leida, traslados: [...leida.traslados, hecho] }, hoy);
      await cambios.registrar(eventoDeTraslado(hecho, despues, instante));
      return exito(despues);
    });
  }
}
