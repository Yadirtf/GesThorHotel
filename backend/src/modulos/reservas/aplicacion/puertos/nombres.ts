import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';

/** Lo que las reservas necesitan de otros módulos para decir nombres; ellos lo cumplen en la composición. */
export interface NombresDelInventario {
  /** Nombre por id de lo que hay en esas sedes. */
  leer(contexto: ContextoEmpresa, sedes: readonly string[]): Promise<ReadonlyMap<string, string>>;
}

export interface NombresDePlanes {
  /** Nombre por id de esos planes, también los archivados. */
  leer(contexto: ContextoEmpresa, ids: readonly string[]): Promise<ReadonlyMap<string, string>>;
}

export interface HuespedConocido {
  readonly nombre: string;
  /** false si retiró su autorización: no se le hace una reserva nueva con sus datos (ADR-0015). */
  readonly autoriza: boolean;
}

export interface NombresDeHuespedes {
  leer(
    contexto: ContextoEmpresa,
    ids: readonly string[],
  ): Promise<ReadonlyMap<string, HuespedConocido>>;
}
