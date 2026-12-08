/** Cubeta de fichas: hasta `porMinuto` reportes, que se recargan de forma continua. */
export class LimiteReportes {
  private fichas: number;
  private ultimaRecarga = Number.NEGATIVE_INFINITY;

  constructor(private readonly porMinuto: number) {
    this.fichas = porMinuto;
  }

  permitir(ahoraMs: number): boolean {
    if (Number.isFinite(this.ultimaRecarga)) {
      const recarga = ((ahoraMs - this.ultimaRecarga) / 60_000) * this.porMinuto;
      this.fichas = Math.min(this.porMinuto, this.fichas + recarga);
    }
    this.ultimaRecarga = ahoraMs;
    if (this.fichas < 1) return false;
    this.fichas -= 1;
    return true;
  }
}
