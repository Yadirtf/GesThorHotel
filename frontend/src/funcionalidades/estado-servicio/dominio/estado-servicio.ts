/** Estado general que reporta el backend. */
export type EstadoGeneral = 'ok' | 'degradado';

/** Estado de cada dependencia del backend (base de datos, colas, DIAN...). */
export type EstadoDependencia = 'ok' | 'caido' | 'no-configurado';

export interface DependenciaServicio {
  readonly nombre: string;
  readonly estado: EstadoDependencia;
}

export interface EstadoServicio {
  readonly estado: EstadoGeneral;
  readonly version: string;
  readonly dependencias: readonly DependenciaServicio[];
  readonly fecha: Date;
}

/** Lectura que la recepción necesita: ¿se puede trabajar con normalidad o no? */
export type NivelServicio = 'operativo' | 'degradado';

export interface ResumenEstadoServicio {
  readonly nivel: NivelServicio;
  readonly dependenciasCaidas: readonly string[];
  readonly dependenciasSinConfigurar: readonly string[];
}

const nombresConEstado = (estado: EstadoServicio, buscado: EstadoDependencia): string[] =>
  estado.dependencias.filter((d) => d.estado === buscado).map((d) => d.nombre);

/**
 * Regla pura: el servicio está operativo solo si el backend dice "ok" y ninguna
 * dependencia está caída. Una dependencia "no-configurada" no degrada el servicio
 * (puede ser opcional en este ambiente), pero se informa.
 */
export function resumirEstadoServicio(estado: EstadoServicio): ResumenEstadoServicio {
  const dependenciasCaidas = nombresConEstado(estado, 'caido');
  const nivel =
    estado.estado === 'ok' && dependenciasCaidas.length === 0 ? 'operativo' : 'degradado';
  return {
    nivel,
    dependenciasCaidas,
    dependenciasSinConfigurar: nombresConEstado(estado, 'no-configurado'),
  };
}
