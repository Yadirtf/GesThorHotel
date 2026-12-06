export type EstadoDependencia = 'ok' | 'caido' | 'no-configurado';

export type EstadoGeneral = 'ok' | 'degradado';

export interface SaludDependencia {
  readonly nombre: string;
  readonly estado: EstadoDependencia;
}

export interface InformeSalud {
  readonly estado: EstadoGeneral;
  readonly version: string;
  readonly dependencias: readonly SaludDependencia[];
  readonly fecha: Date;
}

/** Regla: el servicio está degradado si alguna dependencia configurada está caída. */
export function resumirEstado(dependencias: readonly SaludDependencia[]): EstadoGeneral {
  return dependencias.some((dependencia) => dependencia.estado === 'caido') ? 'degradado' : 'ok';
}
