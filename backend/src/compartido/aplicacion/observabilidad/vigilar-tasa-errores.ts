import type { Reloj } from '../puertos/reloj';
import type { ReportadorErrores } from '../puertos/reportador-errores';
import { VentanaConteo } from './ventana-conteo';

export interface OpcionesVigilancia {
  /** Ventana deslizante en la que se cuentan las respuestas (múltiplo de 10 s). */
  readonly ventanaMs: number;
  /** Mínimo de respuestas 5xx en la ventana para alertar por proporción. */
  readonly minimo5xx: number;
  /** Proporción de 5xx sobre las respuestas no 4xx de la ventana, de 0 a 1. */
  readonly proporcion: number;
  /** Con esta cantidad de 5xx se alerta sin importar la proporción. */
  readonly maximo5xx: number;
  /** Tiempo sin repetir la alerta después de enviarla. */
  readonly enfriamientoMs: number;
}

export const VIGILANCIA_POR_DEFECTO: OpcionesVigilancia = {
  ventanaMs: 5 * 60_000,
  minimo5xx: 10,
  proporcion: 0.05,
  maximo5xx: 50,
  enfriamientoMs: 15 * 60_000,
};

/**
 * Alerta cuando la tasa de errores 5xx supera el umbral. Los 4xx no cuentan: un atacante no
 * puede diluir la tasa con 404 o 429 baratos. Memoria y costo por petición constantes.
 */
export class VigilarTasaErrores {
  private readonly ventana: VentanaConteo;
  private ultimaAlerta = Number.NEGATIVE_INFINITY;

  constructor(
    private readonly reloj: Reloj,
    private readonly reportador: ReportadorErrores,
    private readonly opciones: OpcionesVigilancia = VIGILANCIA_POR_DEFECTO,
  ) {
    this.ventana = new VentanaConteo(opciones.ventanaMs);
  }

  registrar(estadoHttp: number): void {
    if (estadoHttp >= 400 && estadoHttp < 500) return;
    const ahora = this.reloj.ahora().getTime();
    const { respuestas, errores } = this.ventana.sumar(ahora, estadoHttp >= 500);
    if (estadoHttp < 500 || ahora - this.ultimaAlerta < this.opciones.enfriamientoMs) return;
    const porProporcion =
      errores >= this.opciones.minimo5xx && errores / respuestas >= this.opciones.proporcion;
    if (!porProporcion && errores < this.opciones.maximo5xx) return;
    this.ultimaAlerta = ahora;
    this.reportador.reportarAlerta('Tasa de errores 5xx sobre el umbral', {
      errores_5xx: errores,
      respuestas,
      ventana_min: Math.round(this.opciones.ventanaMs / 60_000),
    });
  }
}
