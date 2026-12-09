import type { EventoPublicado } from '../../aplicacion/puertos/eventos';

/** Fila de plataforma.outbox tal como la lee el registro de entregas. */
export interface FilaOutbox extends Record<string, unknown> {
  readonly id: string;
  readonly empresa_id: string;
  readonly sede_id: string;
  readonly usuario_id: string;
  readonly tipo: string;
  readonly version: number;
  readonly carga: unknown;
  readonly ocurrido_en: Date | string;
}

export const aEvento = (fila: FilaOutbox): EventoPublicado => ({
  id: fila.id,
  empresaId: fila.empresa_id,
  sedeId: fila.sede_id,
  usuarioId: fila.usuario_id,
  tipo: fila.tipo,
  version: fila.version,
  ocurridoEn: new Date(fila.ocurrido_en),
  carga: fila.carga,
});
