import type { AvisoCambio, CanalAvisos } from '../../aplicacion/puertos/avisos';

/** Reparte los avisos dentro de este proceso. Un oyente que falla no detiene a los demás. */
export class CanalLocal implements CanalAvisos {
  private readonly oyentes = new Set<(aviso: AvisoCambio) => void>();

  constructor(private readonly avisar: (mensaje: string) => void) {}

  publicar(aviso: AvisoCambio): void {
    for (const oyente of this.oyentes) {
      try {
        oyente(aviso);
      } catch (error) {
        this.avisar(`Un oyente de avisos falló: ${error instanceof Error ? error.name : 'Error'}`);
      }
    }
  }

  escuchar(oyente: (aviso: AvisoCambio) => void): () => void {
    this.oyentes.add(oyente);
    return () => void this.oyentes.delete(oyente);
  }
}
