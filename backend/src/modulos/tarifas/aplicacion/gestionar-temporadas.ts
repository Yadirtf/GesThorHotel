import { exito, fallo, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import type { HechoDe } from '../../../compartido/dominio/tipos-evento';
import { type ErrorTarifas, errorTarifas } from '../dominio/errores-tarifas';
import {
  type CambiosPedidos,
  type TemporadaPedida,
  validarCambiosTemporada,
  validarTemporadaNueva,
} from '../dominio/politica-temporadas';
import type { Temporada } from '../dominio/tarifario';
import type { RepositorioTarifas } from './puertos/tarifario';

/**
 * Temporadas de la sede activa (#71): noches en las que algunos tipos valen distinto o hay
 * una estancia mínima (#79). Cada cambio deja un evento
 * con lo que había antes; repetir una creación con el mismo id no crea otra.
 */
export class GestionarTemporadas {
  constructor(
    private readonly tarifas: RepositorioTarifas,
    private readonly reloj: Reloj,
  ) {}

  crear(
    solicitante: Solicitante,
    pedida: TemporadaPedida,
  ): Promise<Resultado<Temporada, ErrorTarifas>> {
    return this.tarifas.cambiar(contextoDe(solicitante), async (c, { temporadas, base }) => {
      const valida = validarTemporadaNueva(pedida, temporadas, base);
      if (!valida.ok) return valida;
      const { temporada, repetida } = valida.valor;
      if (repetida) return exito(temporada);
      await c.crearTemporada(temporada);
      await c.registrar(this.evento('creada', temporada));
      return exito(temporada);
    });
  }

  editar(
    solicitante: Solicitante,
    temporadaId: string,
    pedidos: CambiosPedidos,
  ): Promise<Resultado<Temporada, ErrorTarifas>> {
    return this.tarifas.cambiar(contextoDe(solicitante), async (c, { temporadas, base }) => {
      const previa = temporadas.find((t) => t.temporadaId === temporadaId);
      if (!previa) return fallo(errorTarifas('temporada.no_encontrada'));
      const valida = validarCambiosTemporada(previa, pedidos, temporadas, base);
      if (!valida.ok) return valida;
      const { temporada, campos, precios } = valida.valor;
      if (campos.length === 0 && precios.length === 0) return exito(previa);
      if (campos.length > 0) await c.actualizarTemporada(temporada);
      if (precios.length > 0) await c.cambiarPrecios(temporadaId, precios);
      const [anterior, nueva] = [previa, temporada].map(
        ({ nombre, desde, hasta, estanciaMinima }) => ({ nombre, desde, hasta, estanciaMinima }),
      );
      await c.registrar(this.evento('actualizada', { temporadaId, anterior, nueva, precios }));
      return exito(temporada);
    });
  }

  eliminar(solicitante: Solicitante, temporadaId: string): Promise<Resultado<void, ErrorTarifas>> {
    return this.tarifas.cambiar(contextoDe(solicitante), async (c, { temporadas }) => {
      const previa = temporadas.find((t) => t.temporadaId === temporadaId);
      if (!previa) return fallo(errorTarifas('temporada.no_encontrada'));
      await c.eliminarTemporada(temporadaId);
      await c.registrar(this.evento('eliminada', previa));
      return exito(undefined);
    });
  }

  private evento(hecho: HechoDe<'tarifas.temporada-'>, carga: unknown) {
    return { tipo: `tarifas.temporada-${hecho}` as const, ocurridoEn: this.reloj.ahora(), carga };
  }
}
