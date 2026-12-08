import type { Reloj } from '../puertos/reloj';
import type { ReportadorErrores } from '../puertos/reportador-errores';

export interface OpcionesVigilancia {
  /** Ventana deslizante en la que se cuentan las respuestas. */
  readonly ventanaMs: number;
  /** Mínimo de respuestas 5xx en la ventana para alertar (evita alertas por un solo error). */
  readonly minimo5xx: number;
  /** Proporción de 5xx sobre el total de la ventana, de 0 a 1. */
  readonly proporcion: number;
  /** Tiempo sin repetir la alerta después de enviarla. */
  readonly enfriamientoMs: number;
}

export const VIGILANCIA_POR_DEFECTO: OpcionesVigilancia = {
  ventanaMs: 5 * 60_000,
  minimo5xx: 10,
  proporcion: 0.05,
  enfriamientoMs: 15 * 60_000,
};

/**
 * Cuenta las respuestas por estado y alerta cuando la tasa de errores 5xx supera el umbral.
 * Guarda solo marcas de tiempo (memoria acotada por la ventana), nunca datos de la petición.
 */
export class VigilarTasaErrores {
  private respuestas: number[] = [];
  private errores: number[] = [];
  private ultimaAlerta = Number.NEGATIVE_INFINITY;

  constructor(
    private readonly reloj: Reloj,
    private readonly reportador: ReportadorErrores,
    private readonly opciones: OpcionesVigilancia = VIGILANCIA_POR_DEFECTO,
  ) {}

  registrar(estadoHttp: number): void {
    const ahora = this.reloj.ahora().getTime();
    const desde = ahora - this.opciones.ventanaMs;
    this.respuestas = this.respuestas.filter((t) => t > desde);
    this.errores = this.errores.filter((t) => t > desde);
    this.respuestas.push(ahora);
    if (estadoHttp < 500) return;
    this.errores.push(ahora);
    if (this.superaUmbral() && ahora - this.ultimaAlerta >= this.opciones.enfriamientoMs) {
      this.ultimaAlerta = ahora;
      this.reportador.reportarAlerta('Tasa de errores 5xx sobre el umbral', {
        errores_5xx: this.errores.length,
        respuestas: this.respuestas.length,
        ventana_min: Math.round(this.opciones.ventanaMs / 60_000),
      });
    }
  }

  private superaUmbral(): boolean {
    return (
      this.errores.length >= this.opciones.minimo5xx &&
      this.errores.length / this.respuestas.length >= this.opciones.proporcion
    );
  }
}
