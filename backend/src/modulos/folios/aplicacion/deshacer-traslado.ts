import { exito, fallo, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { type ErrorFolio, errorFolio } from '../dominio/errores-folio';
import { cubreEsaCuenta } from '../dominio/lo-que-paga-una-empresa';
import { deshacerDe, type MotivoDeTraslado } from '../dominio/traslado';
import { eventoDeTraslado } from './evento-de-traslado';
import type { RepositorioFolios } from './puertos/folios';
import { hoyEnHotel, type VistaFolio, vistaDe } from './vista-folio';

/** Devuelve a la cuenta de la reserva lo que se le había pasado a una empresa (#101). Repetirlo no lo deshace dos veces. */
export class DeshacerTraslado {
  constructor(
    private readonly folios: RepositorioFolios,
    private readonly reloj: Reloj,
    private readonly nuevoId: () => string,
  ) {}

  ejecutar(
    solicitante: Solicitante,
    reservaId: string,
    pedido: { readonly trasladoId: string; readonly motivo: MotivoDeTraslado },
  ): Promise<Resultado<VistaFolio, ErrorFolio>> {
    return this.folios.cambiar<VistaFolio>(contextoDe(solicitante), async (cambios) => {
      const leida = await cambios.retener(reservaId);
      if (!leida) return fallo(errorFolio('folio.reserva_no_encontrada'));
      const instante = this.reloj.ahora();
      const hoy = hoyEnHotel(instante);
      const inverso = deshacerDe(leida.traslados, pedido, this.nuevoId());
      if (!inverso.ok) return inverso;
      if (!inverso.valor) return exito(vistaDe(leida, hoy));
      // Lo que debe cambia: nadie la archiva ni le pasa otra cuenta mientras tanto.
      await cambios.retenerCredito(inverso.valor.companiaId);
      // Lo que ya pagó no se le devuelve a la cuenta del huésped: ella quedaría con dinero a favor.
      const posicion = await cambios.posicionEnSede(inverso.valor.companiaId);
      if (cubreEsaCuenta(inverso.valor.monto.negar(), posicion))
        return fallo(errorFolio('folio.traslado_pagado'));
      const hecho = await cambios.trasladar(inverso.valor);
      const despues = vistaDe({ ...leida, traslados: [...leida.traslados, hecho] }, hoy);
      await cambios.registrar(eventoDeTraslado(hecho, despues, instante));
      return exito(despues);
    });
  }
}
