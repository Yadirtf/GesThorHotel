import type { InformeSalud } from '../dominio/estado-salud';

/** Forma pública del informe de salud (contrato con el frontend). */
export interface RespuestaSalud {
  readonly estado: InformeSalud['estado'];
  readonly version: string;
  readonly dependencias: InformeSalud['dependencias'];
  readonly fecha: string;
}

export const aRespuestaSalud = (informe: InformeSalud): RespuestaSalud => ({
  estado: informe.estado,
  version: informe.version,
  dependencias: informe.dependencias,
  fecha: informe.fecha.toISOString(),
});
